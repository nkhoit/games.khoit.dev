import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const [sha, url] = process.argv.slice(2);
assert.match(sha, /^[a-f0-9]{40}$/);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  // Keep desktop controls but reduce WebGL fill cost for software rendering.
  const page = await browser.newPage({ deviceScaleFactor: 0.5, viewport: { width: 1104, height: 621 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 230)); });
  await page.goto(url);
  await page.waitForFunction(() => window.game?.state === 'title' || document.querySelector('#load p'), null, { timeout: 90000 });
  assert.deepEqual(errors.slice(0, 5), []);
  assert.equal(await page.locator('.title .build').count(), 1, 'missing build badge');
  assert.equal(await page.locator('.title .build').innerText(), `Build ${sha.slice(0, 7)}`);
  const click = name => page.getByRole('button', {name}).click();
  await click(/^hit the road$/i);
  await click(/^start the engine$/i);
  await page.waitForFunction(() => window.game.state === 'day' && !window.game.busy && localStorage.getItem('deadvan.run'));
  await click(/^let night fall$/i);
  await page.waitForFunction(() => window.game.state === 'night');
  // The game caps each update at 50 ms, so the countdown takes at least 52 rendered frames.
  await page.waitForFunction(() => window.game.preroll <= 0 && window.game.battle.zombies.length > 0, null, {timeout: 120000})
    .catch(async e => {
      const state = await page.evaluate(() => [window.game.state, window.game.preroll, window.game.battle?.zombies.length]);
      throw Error(`Night did not advance: ${state}; ${errors.slice(0, 3).join('; ') || e.message}`);
    });
  assert.deepEqual(errors.slice(0, 5), []);
  console.log(`Dead Van ${sha.slice(0, 7)}: garage, day, local save and first night passed.`);
} finally { await browser.close(); }