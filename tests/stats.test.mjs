import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { event, update, projection, usage } = require('../stats/model.js');
const { owner } = require('../api/shared/owner.js');
const catalog = { deadvan:'x' };
const data = {game:'deadvan',build:'a'.repeat(40),type:'start',touch:true,back:false,bytes:1234,requests:6};
test('accept bounded anonymous events only, no identifiers or arbitrary games', () => {
  assert.deepEqual(event(data,catalog), data);
  for(const extra of [{game:'other'},{game:'__proto__'},{ip:'x'},{back:1},{bytes:-1},{requests:1e8},{type:'click'},{build:'abc'},{seconds:20}]) assert.equal(event({...data,...extra},catalog),null);
  const end={game:data.game,build:data.build,type:'end',seconds:58};assert.ok(event(end,catalog));assert.equal(event({...end,seconds:9999999},catalog),null);
});
test('starts and foreground samples have independent denominators',()=>{
  const a=update(update({},data),{...data,touch:false,back:true});const b=update(a,{type:'end',seconds:22});
  assert.deepEqual([b.plays,b.touch,b.back,b.bytes,b.requests,b.seconds,b.samples],[2,1,1,2468,12,22,1]);
});
test('billing uses posted days inclusively even across a year boundary',()=>{
  assert.equal(projection(12,'2026-12-05','2027-01-04','2026-12-07'),124);
  assert.equal(projection(12,'2026-12-05','2027-01-04','2026-12-04'),null);
  const u=usage([{properties:{date:'2026-12-07T00:00:00Z',cost:12,billingCurrency:'USD',resourceId:'redacted'}}],'2026-12-05','2027-01-04');
  assert.equal(u.total,12);assert.equal(u.forecast,124);assert.ok(!JSON.stringify(u).includes('redacted'));
  assert.throws(()=>usage([], '2026-12-05','2027-01-04'));
});
test('reject anonymous, malformed, wrong provider and non-owner principals',()=>{
  const principal={identityProvider:'github',userRoles:['authenticated'],userDetails:'nkhoit',userId:'test'};
  const enc=p=>Buffer.from(JSON.stringify(p)).toString('base64');assert.ok(owner(enc(principal)));
  for(const p of [{userRoles:[]},{userDetails:'other'},{identityProvider:'aad'},{userId:null}]) assert.ok(!owner(enc({...principal,...p})));
  assert.ok(!owner('bad'));assert.ok(!owner());
});
test('no report reaches the private service for anonymous or non-owner requests',async()=>{
  const report=require('../api/report/index.js');
  for(const headers of [{},{'x-ms-client-principal': Buffer.from(JSON.stringify({identityProvider:'github',userId:'other',userDetails:'someone',userRoles:['authenticated']})).toString('base64')}]){
    const c={};await report(c,{headers});assert.equal(c.res.status,403);assert.equal(c.res.body,'{}');assert.match(c.res.headers['Cache-Control'],/no-store/);
  }
});
test('intake rejects cross-site and opt-out requests before forwarding',async()=>{
  const play=require('../api/play/index.js');
  for(const extra of [{origin:'https://example.com'},{dnt:'1'},{'sec-gpc':'1'}]){
    const c={};await play(c,{headers:{origin:'https://games.khoit.dev','content-type':'application/json',...extra},body:data});assert.equal(c.res.status,400);
  }
});
