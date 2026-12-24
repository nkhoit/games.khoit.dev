import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const games = JSON.parse(readFileSync('games.json', 'utf8'));
const edge = 'https://games.khoit.dev/';
const service = process.env.SITE_URL;
const sha = readFileSync('catalog-blob/build.txt','utf8').trim();
if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Invalid catalog marker');
const checks = [];
function add(base, file, directory, source) {
  const path = file.replace(/index\.html$/, '');
  const expected = readFileSync(`${directory}/${file}`);
  checks.push(async () => {
    const url = new URL(path, base);
    const r = await fetch(url, { redirect:'error',signal:AbortSignal.timeout(15000) });
    if (!r.ok || (source && r.headers.get('x-arcade-origin') !== source) ||
        !expected.equals(Buffer.from(await r.arrayBuffer()))) throw Error(`Wrong deployment: ${url.pathname} (${r.status})`);
    if (source === 'catalog-blob' && !r.headers.get('cache-control')?.includes(
      path.startsWith('catalog-assets/') ? 'immutable' : 'no-cache')) throw Error(`Wrong cache policy: ${path}`);
  });
}
for (const file of ['index.html','build.txt','privacy/index.html',...games.map(g=>`${g.id}/index.html`),
                    ...['theme.js','arcade.js','library.js','style.css','pad.svg'].map(f=>`catalog-assets/${sha}/${f}`)]) {
  add(edge,file,'catalog-blob','catalog-blob');
}
for (const file of ['admin/index.html','admin/games.json','play-stats.js']) {
  add(edge,file,'catalog-service','catalog-services');
}
add(service,'build.txt','catalog-service');
checks.push(async () => {
  const report = await fetch(new URL('api/report',edge),{redirect:'manual',signal:AbortSignal.timeout(15000)});
  if (report.status !== 401 || report.headers.get('x-cache') !== 'CONFIG_NOCACHE') throw Error('Private report protection');
  const r = await fetch(new URL('builds.json',edge),{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok || r.headers.get('x-arcade-origin') !== 'catalog-services') throw Error('Build API origin');
  const builds = await r.json();
  if (!games.every(g => Object.hasOwn(builds,g.id))) throw Error('Build API listing incomplete');
});
for (let attempt=0; attempt<15; attempt++) {
  try {
    await Promise.all(checks.map(check=>check()));
    console.log(`Verified ${checks.length} public catalog and service checks at ${sha}`);
    process.exit(0);
  } catch(e) {
    console.warn(e.message);
    if(attempt<14)await delay(5000);
  }
}
process.exitCode=1;
