import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {card} from '../tools/build.mjs';
import {summarize} from '../public/admin/rollup.js';
import builds from '../api/builds/index.js';
const games=JSON.parse(readFileSync('games.json'));

test('narrow media derivatives are smaller; offscreen cards defer loading',()=>{
  games.forEach((game,i)=>{
    const html=card(game,i);
    for(const width of [480,768]) {
      const name=`covers/${game.id}-${width}.webp`;
      assert.ok(html.includes(`/${name} ${width}w`));
      assert.ok(statSync(`public/${name}`).size<statSync(`public/covers/${game.id}.webp`).size);
    }
    assert.ok(html.includes(`/clips/${game.id}-small.mp4`));
    assert.ok(statSync(`public/clips/${game.id}-small.mp4`).size<statSync(`public/clips/${game.id}.mp4`).size);
    assert.equal(html.includes('loading="lazy"'),i>=2);
  });
});

test('one request shares marker reads, retains actual release dates and drops old builds on expiry', async()=>{
  const stamp='2026-11-02T17:00:00Z';let now=0,n=0,sha='a'.repeat(40);
  const origins={race:'https://race.example/',lost:'https://gone.example/'};
  const api=builds.cacheFor(origins,async url=>{
    n++;if(url.includes('gone'))throw Error('offline');
    return new Response(sha,{headers:{'x-ms-meta-gameupdated':stamp,'last-modified':'Tue, 03 Nov 2026 17:00:00 GMT'}});
  },()=>now);
  const [a,b]=await Promise.all([api(),api()]);assert.deepEqual(a,b);assert.equal(n,2);
  assert.equal(a.race.sha,sha);assert.equal(Date.parse(a.race.updated),Date.parse(stamp));assert.equal(a.lost,null);
  now=1000;assert.deepEqual(await api(),a);assert.equal(n,2);
  sha='c'.repeat(40);now=16000;assert.equal((await api()).race.sha,sha);assert.equal(n,4);
  sha='d'.repeat(40);assert.equal((await api(true)).race.sha,sha);assert.equal((await api()).race.sha,sha);
});

test('download averages are weighted by starts, not samples; releases and missing data remain distinct',()=>{
  const row={date:'2026-12-24',game:'x',plays:2,seconds:1,samples:1,bytes:6000,requests:3,touch:0,back:0,build:'a'};
  const report={asOf:'2026-12-24T20:00:00Z',rows:[row,{...row,plays:1,build:'b',bytes:9000},{...row,plays:1,bytes:0}]};
  const {list,totals}=summarize(report,[{id:'x',title:'X'},{id:'y',title:'Y'}],7);
  assert.equal(list[0].avgBytes,3750);assert.equal(totals.avgBytes,3750);assert.equal(list[1].avgBytes,null);
  assert.equal(list[0].byBuild.a.avgBytes,2000);assert.equal(list[0].byBuild.b.avgBytes,9000);
});
