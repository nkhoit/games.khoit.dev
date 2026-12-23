import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const [sha, url] = process.argv.slice(2);
const browser = await chromium.launch({channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 810}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 250)); });
  await page.goto(url);
  await page.locator('.title .build').waitFor({timeout: 30000}).catch(e => { throw Error(errors.join('; ') || e.message); });
  assert.equal(await page.innerText('.title .build'), `Build ${sha.slice(0, 7)}`);
  await page.getByRole('button', {name: 'Go in', exact: true}).click();
  await page.locator('[data-slip]').first().click();
  await page.locator('.sheet[data-doc]').first().waitFor();
  await page.reload();
  await page.getByRole('button', {name: 'Continue', exact: true}).click();
  await page.locator('[data-slip]').first().waitFor();
  assert.deepEqual(errors, []);
  console.log(`Verified ${sha} under ${url}`);
} finally { await browser.close(); }
