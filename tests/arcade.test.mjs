import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
const load = createRequire(import.meta.url);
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
  for (const { id, url, repo, deployment } of games) {
    assert.match(id, /^[a-z0-9-]+$/);
    assert.equal(new URL(url).protocol, 'https:');
    assert.match(deployment ?? url, /^https:\/\/[a-z0-9.-]+\.(?:azurestaticapps\.net|khoit\.dev)\/$/);
    assert.match(repo, /^nkhoit\/[\w.-]+$/);
    for (const path of [`public/covers/${id}.webp`, `public/clips/${id}.mp4`]) assert.ok(statSync(path).size > 1024);
  }
});

test('one offline game or malformed response never supplies a false revision', async () => {
  const { revision } = load('../api/builds/index.js');
  const sha = 'a'.repeat(40);
  assert.equal(await revision(fixture, async u => { assert.equal(u, 'https://example.com/build.txt'); return new Response(sha + '\n'); }), sha);
  assert.equal(await revision(fixture, async () => new Response('Not a build')), null);
  assert.equal(await revision(fixture, async () => { throw Error('offline'); }), null);
});
