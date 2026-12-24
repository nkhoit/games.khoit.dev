import { summarize } from './rollup.js';
const $ = id => document.getElementById(id);
const int = n => n == null ? '—' : n.toLocaleString('en-US');
const date = t => new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const stamp = t => new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC';
const percent = (x,n) => n ? Math.round(x/n*100)+'%' : '—';
const money = x => x==null ? '—' : x>0 && x<.01 ? '<$0.01' : '$'+x.toFixed(2);
const bytes = x => x==null?'—':x>=1e9?(x/1e9).toFixed(2)+' GB':x>=1e6?(x/1e6).toFixed(1)+' MB':x>=1e3?(x/1e3).toFixed(1)+' KB':int(x)+' B';
function el(tag,text,cls) {
  const e=document.createElement(tag); if (text!=null) e.textContent=text;if(cls)e.className=cls;return e;
}
const starts = n => `${int(n)} ${n===1?'start':'starts'}`;
const avg = g => g.samples ? Math.round(g.seconds/g.samples)+'s' : '—';
let data,games,builds;
function display() {
  const {days,list,totals,bandwidth,requests}=summarize(data,games,Number($('range').value));
  const note=(text,warn=false)=>$('notices').append(el('div',text,'notice'+(warn?' warn':'')));
  $('notices').replaceChildren();
  $('stamp').textContent='Updated '+stamp(data.asOf);
  if(!totals.plays) note('No recorded launches in this period. Opening a title screen doesn’t count.');
  if(!data.edge)note('Traffic readings are not available yet.',true);
  else if(Date.now()-Date.parse(data.edge.updated)>7200000)note('Traffic last synced '+stamp(data.edge.updated)+'.',true);
  const week=Object.entries(data.edge?.data||{}).sort().slice(-8,-1).map(([,d])=>d.ResponseSize).filter(Number.isFinite);
  const baseline=week.reduce((a,b)=>a+b,0)/week.length;
  if(week.length>=3 && baseline>0 && days.at(-1).bytes>baseline*2)note('Traffic spike: today’s transfer is more than twice the recent daily average.',true);
  $('kpis').replaceChildren();
  for(const [label,value,detail] of [
    ['LAUNCHES',int(totals.plays),`${int(totals.back)} returning starts`],
    ['AVG. VISIBLE',avg(totals),`${int(totals.samples)} samples`],
    ['TOUCH',percent(totals.touch,totals.plays),`${int(totals.touch)} starts`],
    ['FRONT DOOR',bytes(bandwidth),`${int(requests)} requests`]
  ]) {
    const card=el('div',null,'panel');card.append(el('div',label,'mono'),el('b',value,'big'),el('small',detail));$('kpis').append(card);
  }
  const metric=$('metric').value, format=metric==='bytes'?bytes:int;
  const ceiling=Math.max(1,...days.map(d=>d[metric]||0));$('trend').replaceChildren();
  const intro=metric==='plays'?'Recorded starts · UTC':'Entire arcade · UTC'+(data.edge?' · '+stamp(data.edge.updated).slice(11,16):'');
  $('status').textContent=intro;
  for(const d of days){
    const col=el('div'),v=d[metric];col.tabIndex=0;
    col.title=`${date(d.date)} · ${v===null?'No reading':format(v)}`;col.setAttribute('aria-label',col.title);
    const bar=el('meter');bar.max=ceiling;bar.value=v||0;bar.setAttribute('aria-label',col.title);col.append(bar);
    const show=()=>$('status').textContent=col.title;
    col.onfocus=col.onpointerenter=col.onclick=show;col.onblur=col.onpointerleave=()=>$('status').textContent=intro;
    $('trend').append(col);
  }
  document.querySelector('.axis')?.remove();const axis=el('div',null,'axis');axis.append(el('span',date(days[0].date)),el('span','Today'));$('trend').after(axis);
  const bill=$('bill'),b=data.bill?.data;bill.replaceChildren();
  if(b){
    const budget=150, meter=el('meter',null,'budget');meter.max=budget;meter.value=Math.max(0,b.total);meter.setAttribute('aria-label','Posted spend against $150 budget');
    bill.append(el('div',money(b.total),'big'),el('small',`Posted through ${date(b.last)} · USD`),meter,
      el('div',`${percent(b.total,budget)} of $150 budget`),el('strong',`${money(b.forecast)} projected`),el('p',`${date(b.start)} – ${date(b.end)} · All Azure services`));
    if(b.total>=budget*.8||b.forecast>=budget)note(`Budget watch: ${money(b.total)} posted, ${money(b.forecast)} projected against $150.`,true);
    if(Date.now()-Date.parse(data.bill.updated)>86400000)note('Billing sync delayed since '+stamp(data.bill.updated)+'.',true);
  }else bill.append(el('p','No billing snapshot yet.'));
  const link=el('a','Azure Cost Management ↗');link.href='https://portal.azure.com/#view/Microsoft_Azure_CostManagement/Menu/~/costanalysis';bill.append(link);
  $('downloads').textContent=totals.plays ? `${bytes(totals.avgBytes)} per start · ${bytes(totals.bytes)} across ${starts(totals.plays)}` : 'No launch downloads recorded yet.';
  const rank=$('sort').value;list.sort((a,b)=>(b[rank]??-1)-(a[rank]??-1));$('table').replaceChildren();
  for(const g of list){
    const details=el('details'),head=el('summary'),pic=el('img');pic.src=g.cover || '/covers/'+g.id+'.webp';pic.alt='';head.append(pic);
    const live=builds[g.id];
    for(const [value,label] of [[g.title,live?.slice(0,7)||'No marker'],[int(g.plays),g.plays===1?'Start':'Starts'],[bytes(g.avgBytes),'Per start'],[money(g.estimate),'Est. cost']]){
      const cell=el('span');cell.append(el('b',value),el('small',label));head.append(cell);
    }
    const extra=el('div',null,'extra');
    extra.append(el('p',`${int(g.back)} returning starts · ${int(g.touch)} touch · ${int(g.plays-g.touch)} other · ${avg(g)} avg. visible (${int(g.samples)} ${g.samples===1?'sample':'samples'})`),
      el('p',`${bytes(g.avgBytes)} per start · ${bytes(g.bytes)} observed at launch · ${int(g.requests)} requests · ${money(g.estimate)} estimated variable cost`));
    const revs=new Set([live,...Object.keys(g.releases)]);for(const sha of revs)if(sha)extra.append(el('div',`${sha.slice(0,7)}${sha===live?' · LIVE':''} — ${starts(g.releases[sha]||0)} · ${bytes(g.byBuild[sha]?.avgBytes)} / start`,'mono'));
    details.append(head,extra);$('table').append(details);
  }
}
async function load(){
  $('reload').disabled=true;
  try {
    const r=await fetch('/api/report',{cache:'no-store',redirect:'error'});
    if(!r.ok)throw Error(r.status===403?'This dashboard is restricted to the arcade owner.':r.status===401?'Sign in with the owner’s GitHub account.':'Report unavailable. Refresh to retry.');
    [data,games,builds]=await Promise.all([r.json(),fetch('/admin/games.json').then(r=>r.json()),fetch('/builds.json',{cache:'no-store'}).then(r=>r.json()).catch(()=>({}))]);
    display();$('lock').hidden=true;$('dashboard').hidden=false;
    const sha=(await (await fetch('/build.txt')).text()).trim();if(/^[a-f0-9]{40}$/.test(sha)){
      $('build').href='https://github.com/nkhoit/games.khoit.dev/commit/'+sha;$('build').textContent='Catalog '+sha.slice(0,7);
    }
  } catch(e) {
    $('dashboard').hidden=true;$('lock').hidden=false;$('message').textContent=e.message;$('login').hidden=false;
  } finally {$('reload').disabled=false;}
}
for(const id of ['sort','range','metric'])$(id).onchange=display;
$('reload').onclick=load;
window.addEventListener('pageshow',e=>{if(e.persisted){$('dashboard').hidden=true;load();}});
if(location.hostname==='games.khoit.dev') {
  $('message').textContent='Sign in on the private Azure host to see gameplay, traffic and spending.';$('login').hidden=false;
} else await load();
