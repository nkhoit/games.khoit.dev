import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { card, landing } from '../tools/build.mjs';

const games = JSON.parse(readFileSync('games.json'));

test('every arcade entry has a fixed UTC publication time and reusable tags on both pages', () => {
  for (const game of games) {
    assert.match(game.published ?? '', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/, game.id);
    assert.equal(new Date(game.published).toISOString(), game.published.replace('Z', '.000Z'));
    for (const group of [game.genres, game.mechanics]) {
      assert.ok(group.length && new Set(group).size === group.length);
      assert.ok(group.every(t => t.trim() === t && t.length > 0));
    }
    for (const page of [card(game, 0), landing(game)]) {
      assert.ok(page.includes(`datetime="${game.published}"`));
      for (const label of [...game.genres, ...game.mechanics]) assert.ok(page.includes(`>${label}</a>`));
    }
  }
});

test('browser library orders live releases independently of first publication and keeps missing dates last', async () => {
  const { ordering, updatedAt } = await import('../public/library.js');
  const old = { title: 'Apple', published: 2, updated: 15 };
  const recent = { title: 'Zebra', published: 5, updated: 8 };
  const offline = { title: 'Bird', published: 10, updated: null };
  const rows = [recent, offline, old];
  assert.deepEqual(rows.toSorted(ordering('updated')), [old, recent, offline]);
  assert.deepEqual(rows.toSorted(ordering('published')), [offline, recent, old]);
  assert.deepEqual(rows.toSorted(ordering('title')), [old, offline, recent]);
  assert.equal(updatedAt('Wed, 23 Dec 2026 15:02:17 GMT'), Date.UTC(2026, 11, 23, 15, 2, 17));
  for (const stamp of [null, '', 'bogus']) assert.equal(updatedAt(stamp), null);
});

test('genre and mechanic intersect with free text and can be cleared', async () => {
  const { matches } = await import('../public/library.js');
  const game = {title:'The Last Summoner', genre:'Real-time deckbuilder', genres:['Strategy', 'Roguelike'], mechanics:['Auto-battle', 'Deckbuilding']};
  assert.ok(matches(game, {}));
  assert.ok(matches(game, {genre:'Roguelike', mechanic:'Auto-battle', q:' SUMMoner  '}));
  assert.ok(matches(game, {q:'deckbuilder'}));
  assert.ok(!matches(game, {genre:'Survival', mechanic:'Auto-battle'}));
  assert.ok(!matches(game, {genre:'Strategy', mechanic:'Pinball'}));
});
