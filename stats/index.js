// Server-only. The public website calls these endpoints through its managed API.
const { app } = require('@azure/functions');
const { ManagedIdentityCredential } = require('@azure/identity');
const { TableClient } = require('@azure/data-tables');
const { randomInt } = require('node:crypto');
const { event, update, usage } = require('./model');
const catalog = require('./catalog.json');
const identity = new ManagedIdentityCredential();
const db = new TableClient(`https://${process.env.ARCADE_STORAGE}.table.core.windows.net`, 'ArcadeDaily', identity);
const root = `https://management.azure.com/subscriptions/${process.env.ARCADE_SUBSCRIPTION}`;
const day = ms => new Date(ms).toISOString().slice(0,10);
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function row(pk,rk) {
  try { return await db.getEntity(pk,rk); } catch(e) { if(e.statusCode!==404) throw e; }
}
async function count(e) {
  const partitionKey=day(Date.now()), rowKey=`${e.game}_${e.build}_${randomInt(8)}`;
  for(let i=0;i<6;i++) {
    const before=await row(partitionKey,rowKey);
    const record=update(before || {partitionKey,rowKey,game:e.game,build:e.build},e);
    delete record.etag;delete record.timestamp;
    try {
      if(before) await db.updateEntity(record,'Replace',{etag:before.etag});
      else await db.createEntity(record);
      return;
    } catch(err) {
      if(![409,412].includes(err.statusCode)) throw err;
      await sleep(randomInt(10,35)*(i+1));
    }
  }
  throw Error('busy');
}
const markers=new Map();
app.http('play',{authLevel:'function',methods:['POST'],handler:async req=>{
  const e=event(await req.json().catch(()=>null),catalog);
  if(!e) return {status:400};
  // Bound the key space to deployed revisions, not arbitrary input from browsers.
  const cached=markers.get(e.game);
  if(!cached||cached.until<Date.now()) {
    const url=`https://khoitgamesprod.blob.core.windows.net/${e.game}/build.txt`;
    const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(3500)});
    if(!r.ok)return {status:503};
    const sha=(await r.text()).trim();
    markers.set(e.game,{sha,until:Date.now()+30000,previous:cached?.sha!==sha?cached?.sha:cached?.previous});
  }
  const live=markers.get(e.game);
  if(e.build!==live.sha && e.build!==live.previous)return {status:400};
  await count(e);return {status:204};
}});
async function arm(url) {
  if (!url.toLowerCase().startsWith(root.toLowerCase()+'/providers/') && !url.startsWith(root+'/resourceGroups/')) throw Error('Unexpected page');
  const {token}=await identity.getToken('https://management.azure.com/.default');
  const response=await fetch(url,{headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(22000)});
  if(!response.ok) throw Error(`Azure status ${response.status}`);
  return response.json();
}
async function billing() {
  const now=day(Date.now());
  const periods=await arm(root+'/providers/Microsoft.Billing/billingPeriods?api-version=2018-03-01-preview&$top=3');
  const period=periods.value.map(x=>x.properties).find(p=>p.billingPeriodStartDate<=now && p.billingPeriodEndDate>=now);
  if(!period) throw Error('No current period');
  const start=period.billingPeriodStartDate.slice(0,10),end=period.billingPeriodEndDate.slice(0,10);
  const q=new URLSearchParams({'api-version':'2023-05-01','$filter':`properties/usageStart ge '${start}' and properties/usageEnd le '${now}'`});
  let url=root+'/providers/Microsoft.Consumption/usageDetails?'+q;
  const seen=new Set(),costs=[];
  while(url) {
    if(seen.has(url)||seen.size>=100) throw Error('Invalid billing pagination');
    seen.add(url);
    const page=await arm(url);
    for(const {properties:p} of page.value) costs.push({properties:{date:p.date||p.usageStart,cost:p.cost??p.pretaxCost??p.preTaxCost,billingCurrency:p.billingCurrency||p.currency}});
    url=page.nextLink;
  }
  return usage(costs,start,end);
}
const trafficStore=new TableClient(`https://${process.env.ARCADE_STORAGE}.table.core.windows.net`, 'ArcadeTraffic', identity);
async function traffic() {
  try { return await trafficStore.getEntity('snapshot','edge'); }
  catch { return null; }
}
async function refresh(key,loader) {
  try {
    const result=await loader();
    await db.upsertEntity({partitionKey:'snapshot',rowKey:key,updated:new Date().toISOString(),payload:JSON.stringify(result)},'Replace');
  } catch(err) {
    // Preserve the last good snapshot. Never log row contents or subscription data.
    console.warn(key, /^Azure status \d+$/.test(err.message)?err.message:'unavailable');
    throw err;
  }
}
async function collect() {
  const prior=await row('snapshot','bill');
  if(!prior || Date.now()-Date.parse(prior.updated)>=6*3600000) await refresh('bill',billing);
}
app.timer('sample',{schedule:'0 */30 * * * *',handler:collect});
app.http('refresh',{authLevel:'function',methods:['POST'],handler:async()=>{
  const result=await Promise.allSettled([refresh('bill',billing)]);
  return {jsonBody:result.map(x=>{
    if(x.status==='fulfilled')return 'ok';
    const err=x.reason;
    if(/^Azure status \d+$/.test(err.message)||['No current period','Invalid billing pagination','No posted costs','Unexpected usage record','No metrics','Unexpected page'].includes(err.message)) return err.message;
    return {error:err.name,code:String(err.code||'').replace(/[^a-z0-9]/gi,'').slice(0,34),status:err.statusCode||0};
  })};
}});
app.http('report',{authLevel:'function',methods:['GET'],handler:async()=>{
  const first=day(Date.now()-30*86400000),last=day(Date.now());
  const [edge,bill]=await Promise.all([traffic(),row('snapshot','bill')]);
  const totals=new Map();
  for await (const e of db.listEntities({queryOptions:{filter:`PartitionKey ge '${first}' and PartitionKey le '${last}'`}})) {
    const key=`${e.partitionKey}:${e.game}:${e.build}`;
    const r=totals.get(key)||{date:e.partitionKey,game:e.game,build:e.build};
    for(const field of ['plays','seconds','samples','back','touch','bytes','requests']) r[field]=(r[field]||0)+e[field];
    totals.set(key,r);
  }
  const read=r=>r?{updated:r.updated,data:JSON.parse(r.payload)}:null;
  return {jsonBody:{edge:read(edge),bill:read(bill),rows:[...totals.values()],asOf:new Date().toISOString()},headers:{'Cache-Control':'private, no-store'}};
}});
