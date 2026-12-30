import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const script = readFileSync('public/play-stats.js','utf8');
function run(pref={}, prior=false, frame=null){
  const events=[],listeners={};
  const launch='/' + (frame?.game ?? 'deadvan') + '/play/';
  const ctx={location:{origin:'https://games.khoit.dev',pathname:launch},localStorage:{getItem:()=>prior?'1':null,setItem:()=>{}},
    performance:{now:()=>12500,getEntriesByType:type=>type==='resource'?[{name:'https://games.khoit.dev'+launch+'a.js',transferSize:123},{name:'https://third.party',transferSize:47}]:[]},
    navigator:pref,document:{currentScript:{dataset:{build:'a'.repeat(40)}},visibilityState:'visible',addEventListener:(k,fn)=>listeners[k]=fn},
    matchMedia:()=>({matches:true}), addEventListener:(k,fn)=>listeners[k]=fn,
    fetch:(url,o)=>{events.push([url,JSON.parse(o.body)]);return Promise.resolve()}};
  if (frame) {
    ctx.window = {ueBootDownload:frame.boot};
    ctx.document.querySelector = name => name === 'meta[name="breakwater-build"]' && frame.meta
      ? {content:frame.meta} : null;
    ctx.parent = frame.direct ? ctx.window : {location:{origin:frame.origin ?? ctx.location.origin, pathname:frame.launch ?? launch}};
    ctx.location.pathname += 'releases/' + (frame.sha ?? 'a'.repeat(40)) + '/index.html';
  }
  vm.runInNewContext(script,ctx);ctx.performance.now=()=>33500;ctx.document.visibilityState='hidden';listeners.visibilitychange?.();listeners.pagehide?.();return events;
}
test('record one start and one visible duration, never a visitor ID',()=>{
  const r=run({},true);assert.equal(r.length,2);assert.deepEqual(r[0],['/api/play',{type:'start',game:'deadvan',build:'a'.repeat(40),bytes:123,requests:1,touch:true,back:true}]);assert.equal(r[1][1].seconds,21);assert.equal(run()[0][1].back,false);
});
test('no collection on opt-out or automated checks',()=>{
  for (const p of [{doNotTrack:'1'},{globalPrivacyControl:true},{webdriver:true}]) assert.deepEqual(run(p),[]);
});
test('a versioned frame reports its actual transfers only inside its own launch page',()=>{
  assert.deepEqual(run({},true,{}),run({},true));
  for (const frame of [{direct:true},{origin:'https://unrelated.invalid'},{launch:'/other/play/'},{sha:'b'.repeat(40)}])
    assert.deepEqual(run({},false,frame),[]);
  for (const pref of [{doNotTrack:'1'},{globalPrivacyControl:true},{webdriver:true}])
    assert.deepEqual(run(pref,false,{}),[]);
});
test('only the fixed Breakwater frame can report its own embedded revision',()=>{
  const base={game:'breakwater',sha:'current',meta:'a'.repeat(40),boot:{netBytes:1048576,total:110000000}};
  const valid=run({},false,base);
  assert.equal(valid.length,2);
  assert.equal(valid[0][1].bytes,1048576);
  assert.equal(valid[0][1].build,base.meta);
  assert.deepEqual(valid,run({},false,{...base,sha:base.meta}));
  for(const change of [{direct:true},{origin:'https://other.invalid'},{launch:'/elsewhere/play/'},
    {game:'deadvan'},{sha:'latest'},{meta:undefined},{meta:'bad'},{meta:'b'.repeat(40)}])
    assert.deepEqual(run({},false,{...base,...change}),[]);
  for(const pref of [{doNotTrack:'1'},{globalPrivacyControl:true},{webdriver:true}])
    assert.deepEqual(run(pref,false,base),[]);
});
test('Breakwater includes cold worker downloads without adding them twice or charging a cached visit',()=>{
  const frame = {game:'breakwater',launch:'/breakwater/play/',boot:{netBytes:113000000.3,total:114000000}};
  const sample = run({},false,frame)[0][1];
  assert.equal(sample.bytes,113000000);
  assert.equal(sample.requests,1);
  assert.equal(run({},false,{boot:frame.boot})[0][1].bytes,123);
  for (const boot of [undefined,{netBytes:0,total:114000000},{netBytes:121,total:140},
    {netBytes:300,total:125},{netBytes:700000000,total:700000000},{netBytes:NaN,total:123}]) {
    assert.equal(run({},false,{...frame,boot})[0][1].bytes,123);
  }
  for (const pref of [{doNotTrack:'1'},{globalPrivacyControl:true},{webdriver:true}])
    assert.deepEqual(run(pref,false,frame),[]);
});
