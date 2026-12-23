// Import a public runtime without checking out its source or executing package scripts.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

export function validate(manifest, sha) {
  const { files } = manifest;
  if (!/^[a-f0-9]{40}$/.test(sha) || manifest.sha !== sha || !Array.isArray(files) || files.length > 1000) {
    throw Error('Unexpected revision or invalid catalog');
  }
  const seen = new Set();
  let bytes = 0;
  for (const { path, sha256, size } of files) {
    if (typeof path !== 'string' || !/^(index\.html|(?:assets|audio|art)\/[\w-][\w.-]*\.(?:js|css|woff2?|webp|mp3)|assets\/(?:models\/[\w-]+\.glb|audio\/[\w-]+\.ogg|img\/[\w-]+\.(?:webp|png)))$/.test(path) ||
        seen.has(path) || !/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(size) || size <= 0) {
      throw Error('Invalid runtime entry');
    }
    seen.add(path);
    bytes += size;
  }
  if (!seen.has('index.html') || bytes > 100_000_000) throw Error('Invalid runtime size or missing index');
}

async function download(url, limit) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw Error(`${url}: HTTP ${response.status}`);
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > limit) throw Error('Response exceeds allowed size');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [id, sha] = process.argv.slice(2);
  const game = JSON.parse(readFileSync('games.json')).find(g => g.id === id && g.packaged);
  if (!game || !/^https:\/\/[a-z0-9.-]+\.azurestaticapps\.net\/$/.test(game.deployment)) throw Error('Unknown package');
  const manifest = JSON.parse(await download(`${game.deployment}arcade.json?rev=${sha}`, 500000));
  validate(manifest, sha);
  const queue = [...manifest.files];
  async function worker() {
    while (queue.length) {
      const file = queue.pop();
      const bytes = await download(`${game.deployment}${file.path}?rev=${sha}`, file.size);
      if (bytes.length !== file.size || createHash('sha256').update(bytes).digest('hex') !== file.sha256) {
        throw Error(`Runtime changed during download: ${file.path}`);
      }
      const target = `game/dist/${file.path}`;
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes, { flag: 'wx' });
    }
  }
  await Promise.all(Array.from({length: 6}, worker));
  writeFileSync('game/dist/build.txt', `${sha}\n`, { flag: 'wx' });
  console.log(`Verified ${manifest.files.length} runtime files at ${sha}`);
}
