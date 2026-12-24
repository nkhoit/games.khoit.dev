import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarize } from '../public/admin/rollup.js';
const games=[{id:'a',title:'Alpha'},{id:'b',title:'Beta'}];
test('separate estimated transfers from live totals, compare releases, ignore older rows',()=>{
  const row={game:'a',plays:3,seconds:42,samples:2,back:1,touch:2,bytes:15000,requests:9,build:'abc'};
  const src={asOf:'2026-12-30T12:00:00Z',rows:[{...row,date:'2026-12-30'},{...row,build:'old',date:'2026-12-29'},{...row,date:'2026-12-01'}],edge:{data:{'2026-12-30':{ResponseSize:98765,RequestCount:200,RequestSize:123}}}};
  const a=summarize(src,games,7);assert.equal(a.list[0].plays,6);assert.equal(a.list[1].plays,0);assert.equal(a.totals.seconds/a.totals.samples,21);assert.equal(a.totals.bytes,30000);assert.equal(a.bandwidth,98765);assert.equal(a.list[0].releases.abc,3);
  const b=summarize(src,games,1);assert.equal(b.totals.plays,3);assert.equal(b.days.length,1);
  const c=summarize({...src,rows:[],edge:null},games,7);assert.equal(c.bandwidth,null);assert.equal(c.totals.plays,0);
});
test('only authenticated requests reach the owner check; ingestion is POST only',()=>{
  const cfg=JSON.parse(readFileSync('public/staticwebapp.config.json'));
  assert.deepEqual(cfg.routes.find(r=>r.route==='/api/report')?.allowedRoles,['authenticated']);
  assert.deepEqual(JSON.parse(readFileSync('api/play/function.json')).bindings[0].methods,['post']);
});
