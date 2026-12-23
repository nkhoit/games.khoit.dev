import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const manifest = readFileSync('dist/builds.json', 'utf8');
const files = ['index.html', 'builds.json', 'build.txt', ...Object.keys(JSON.parse(manifest)).flatMap(id => [
  `${id}/index.html`, `${id}/play/index.html`, `${id}/play/build.txt`
])];
const expected = new Map(files.map(f => [f.replace(/index\.html$/, ''), readFileSync(`dist/${f}`, 'utf8')]));
expected.set('api/builds', manifest);
for (let attempt = 0; attempt < 15; attempt++) {
  try {
    await Promise.all([...expected].map(async ([path, value]) => {
      const url = new URL(path, process.env.SITE_URL);
      url.searchParams.set('check', process.env.GITHUB_RUN_ID ?? 'local');
      const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!r.ok || (await r.text()).trim() !== value.trim()) throw Error(`${path || '/'}: ${r.status} or unexpected contents`);
    }));
    console.log(`Verified ${expected.size} live paths`, manifest);
    process.exit(0);
  } catch (e) {
    console.warn(e.message);
    if (attempt < 14) await delay(5000);
  }
}
process.exitCode = 1;
