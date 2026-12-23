import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { revision } from '../tools/plan.mjs';
const fixture = { id: 'test', title: 'Race & Run', genre: 'Racing', controls: 'Keys', status: 'Playable', description: 'Launch!', url: 'https://example.com/', repo: 'nkhoit/test', notes: 'Hello', credits: ['Sound: Test'] };

test('optional prompts are absent until supplied and HTML is escaped', async () => {
  const { card } = await import('../tools/build.mjs');
  const html = card(fixture, 0);
  assert.match(html, /Race &amp; Run/);
  assert.doesNotMatch(html, /Original prompt/);
  const later = card({ ...fixture, prompt: '<img src=x>' }, 1);
  assert.match(later, /Original prompt/);
  assert.match(later, /&lt;img src=x&gt;/);
  assert.throws(() => card({ ...fixture, url: 'javascript:alert(1)' }, 0));
});

test('catalog has unique IDs, playable links and real local media', async () => {
  const games = JSON.parse(readFileSync('games.json'));
  assert.ok(games.length >= 2);
  assert.equal(new Set(games.map(g => g.id)).size, games.length);
  for (const { id, url, repo, deployment, packaged } of games) {
    assert.match(id, /^[a-z0-9-]+$/);
    if (url) assert.equal(new URL(url).protocol, 'https:');
    if (deployment) assert.match(deployment, /^https:\/\/[a-z0-9.-]+\.(?:azurestaticapps\.net|khoit\.dev)\/$/);
    if (packaged) { assert.ok(deployment); assert.equal(repo, undefined); }
    else assert.match(repo, /^nkhoit\/[\w.-]+$/);
    for (const path of [`public/covers/${id}.webp`, `public/clips/${id}.mp4`]) assert.ok(statSync(path).size > 1024);
  }
});

test('one offline game or malformed response never supplies a false revision', async () => {
  const sha = 'a'.repeat(40);
  assert.equal(await revision(fixture, async u => { assert.equal(u, 'https://example.com/build.txt'); return new Response(sha + '\n'); }), sha);
  assert.equal(await revision(fixture, async () => new Response('Not a build')), null);
  assert.equal(await revision(fixture, async () => { throw Error('offline'); }), null);
});

test('the catalog sends players to the arcade, not the legacy origin', async () => {
  const { card } = await import('../tools/build.mjs');
  const html = card(fixture, 0, 'e'.repeat(40));
  assert.match(html, /href="\/test\/"/);
  assert.match(html, /class="play" href="\/test\/play\/"/);
  assert.match(html, /Build eeeeeee/);
  assert.doesNotMatch(html, /class="play" href="https:/);
});

test('a standalone game page preserves the old save link and includes the real build', async () => {
  const { landing } = await import('../tools/build.mjs');
  const html = landing(fixture, 'c'.repeat(40));
  assert.match(html, /href="\/test\/play\/"/);
  assert.match(html, /href="https:\/\/example.com\/"/);
  assert.match(html, /commit\/c{40}/);
  assert.match(html, /Race &amp; Run/);
  assert.doesNotMatch(html, /Original prompt/);
});

test('only production files are accepted, never source maps or nested host configs', async () => {
  const { checkFile } = await import('../tools/pack.mjs');
  for (const name of ['.env','src/main.ts','app.js.map','foo/staticwebapp.config.json','../other.js','.git/data.json']) {
    assert.throws(() => checkFile(name), name);
  }
  for (const name of ['models/test.glb','index.html','assets/app.js','audio/game.ogg']) checkFile(name);
});

test('sync skips equal manifests, updates on a single change and rejects invalid revisions', async () => {
  const { needsDeploy } = await import('../tools/plan.mjs');
  const builds = { race: 'a'.repeat(40), hunt: 'b'.repeat(40) };
  assert.equal(needsDeploy(builds, { ...builds }), false);
  assert.equal(needsDeploy(builds, { ...builds, race: 'd'.repeat(40) }), true);
  assert.throws(() => needsDeploy({ race: null }, builds));
});
test('a packaged deployment has a local play link but never links to a private repository', async () => {
  const { card, landing } = await import('../tools/build.mjs');
  const g = { ...fixture, repo: undefined, packaged: true, deployment: 'https://example.com/' };
  const sha = 'b'.repeat(40);
  for (const html of [card(g, 2, sha), landing(g, sha)]) {
    assert.match(html, /href="\/test\/play\/"/);
    assert.match(html, /Build bbbbbbb/);
    assert.doesNotMatch(html, /github.com|undefined|Source ↗/);
  }
});

test('package rejects mismatched revisions, escaping names and duplicate files', async () => {
  const { validate } = await import('../tools/fetch-package.mjs');
  const sha = 'b'.repeat(40);
  const file = { path: 'index.html', sha256: 'c'.repeat(64), size: 130 };
  validate({ sha, files: [file] }, sha);
  assert.throws(() => validate({sha: 'a'.repeat(40), files: [file]}, sha));
  for (const path of ['../bad.js', 'https://other/site.js', 'config.json', 'assets/a.ts', 'art/../../../app.js']) {
    assert.throws(() => validate({sha, files:[file, {...file,path}]}, sha));
  }
  assert.throws(() => validate({sha, files:[file, file]}, sha));
});

test('Dead Van accepts nested runtime assets only in designated directories', async () => {
  const { validate } = await import('../tools/fetch-package.mjs');
  const sha = 'b'.repeat(40);
  const entry = path => ({path, sha256:'c'.repeat(64), size:123});
  const bundle = paths => validate({sha, files:['index.html', ...paths].map(entry)}, sha);
  bundle(['assets/models/vans.glb', 'assets/img/icon.png', 'assets/audio/m-day.ogg', 'assets/img/logo.webp']);
  for (const name of ['assets/models/../../game.js','assets/audio/test.js','assets/img/.env','assets/img/photo.png.map','assets/other/a.glb','assets//foo.png']) {
    assert.throws(() => bundle([name]));
  }
});
