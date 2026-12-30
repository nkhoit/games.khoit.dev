import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const script = readFileSync('public/play-stats.js','utf8');
function run(pref={}, prior=false, frame=null){
  const events=[],listeners={};
  const ctx={location:{origin:'https://games.khoit.dev',pathname:'/deadvan/play/'},localStorage:{getItem:()=>prior?'1':null,setItem:()=>{}},
    performance:{now:()=>12500,getEntriesByType:type=>type==='resource'?[{name:'https://games.khoit.dev/deadvan/play/a.js',transferSize:123},{name:'https://third.party',transferSize:47}]:[]},
    navigator:pref,document:{currentScript:{dataset:{build:'a'.repeat(40)}},visibilityState:'visible',addEventListener:(k,fn)=>listeners[k]=fn},
    matchMedia:()=>({matches:true}), addEventListener:(k,fn)=>listeners[k]=fn,
    fetch:(url,o)=>{events.push([url,JSON.parse(o.body)]);return Promise.resolve()}};
  if (frame) {
    ctx.window = {};
    ctx.parent = frame.direct ? ctx.window : {location:{origin:frame.origin ?? ctx.location.origin, pathname:frame.launch ?? '/deadvan/play/'}};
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
