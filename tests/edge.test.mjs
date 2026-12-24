import test from 'node:test';
import { validOrigin } from '../tools/build.mjs';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const load = createRequire(import.meta.url);

test('catalog builds without game bundles; landing and play URLs are independent', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arcade-check-'));
  try {
    for (const file of ['games.json','template.html','api','public','tools']) cpSync(file, join(dir,file), {recursive:true});
    execFileSync(process.execPath, ['tools/build.mjs'], {cwd:dir});
    const home = readFileSync(join(dir,'dist/index.html'),'utf8');
    for (const {id} of JSON.parse(readFileSync('games.json'))) {
      const landing = readFileSync(join(dir,'dist',id,'index.html'),'utf8');
      for (const page of [home,landing]) {
        assert.ok(page.includes(`href="/${id}/play/"`));
        assert.ok(page.includes(`data-build="${id}"`));
        assert.ok(page.includes('src="/arcade.js"'));
        assert.equal(page.match(/role="switch"/g)?.length, 1, 'one theme switch per page');
        assert.ok(page.includes('aria-label="Dark mode"'));
      }
      assert.equal(existsSync(join(dir,'dist',id,'play')),false);
    }
    assert.equal(existsSync(join(dir,'dist/builds.json')),false);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('build API reads fixed deployment markers without falling back to stale commits', async () => {
  const { revisions } = load('../api/builds/index.js');
  const entries = {race:'https://race.azurestaticapps.net/', hunt:'https://hunt.azurestaticapps.net/'};
  const seen=[];
  const ids = await revisions(entries, async (url, options) => {
    seen.push(String(url));
    assert.equal(options.redirect,'error');
    return new Response(String(url).includes('race.') ? 'f'.repeat(40) : 'offline');
  });
  assert.deepEqual(seen.sort(),['https://hunt.azurestaticapps.net/build.txt','https://race.azurestaticapps.net/build.txt']);
  assert.deepEqual(ids, {race:'f'.repeat(40), hunt:null});
});

test('catalog emits the public origin allowlist and canonical play slashes', () => {
  const config = JSON.parse(readFileSync('public/staticwebapp.config.json'));
  assert.equal(config.routes.find(r => r.route === '/builds.json')?.rewrite, '/api/builds');
  for (const {id, deployment} of JSON.parse(readFileSync('games.json'))) {
    assert.equal(config.routes.find(r => r.route === `/${id}/play`)?.redirect, `/${id}/play/`);
    assert.ok(validOrigin(id, deployment));
  }
});

test('release workflow does not fetch game source, poll or import deployment bundles', () => {
  const yaml = readFileSync('.github/workflows/deploy.yml','utf8');
  assert.doesNotMatch(yaml, /schedule:|download-artifact|game\.yml|repository:|fetch-package|ARCADE_DISPATCH_TOKEN/);
  assert.match(yaml, /node tools\/build.mjs/);
  assert.match(yaml, /refs\/heads\/main/);
});
