import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const games = JSON.parse(readFileSync('games.json', 'utf8'));
const files = ['index.html', 'build.txt', ...games.map(({id}) => `${id}/index.html`)];
const expected = new Map(files.map(f => [f.replace(/index\.html$/, ''), readFileSync(`dist/${f}`, 'utf8')]));
for (let attempt = 0; attempt < 15; attempt++) {
  try {
    await Promise.all([...expected].map(async ([path, value]) => {
      const url = new URL(path, process.env.SITE_URL);
      url.searchParams.set('check', process.env.GITHUB_RUN_ID ?? 'local');
      const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!r.ok || (await r.text()).trim() !== value.trim()) throw Error(`${path || '/'}: ${r.status} or unexpected contents`);
    }));
    console.log(`Verified ${expected.size} live catalog paths`);
    process.exit(0);
  } catch (e) {
    console.warn(e.message);
    if (attempt < 14) await delay(5000);
  }
}
process.exitCode = 1;