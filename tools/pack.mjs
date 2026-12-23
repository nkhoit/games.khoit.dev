import { cpSync, lstatSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export function checkFile(name) {
  if (/\\|(^|\/)\.|(^|\/)staticwebapp\.config\.json$/i.test(name) || name.startsWith('/') ||
      !/\.(?:html|svg|png|jpe?g|webp|js|css|woff2?|mp3|ogg|glb|json|wasm|ico|webmanifest)$/.test(name) && name !== 'build.txt') {
    throw Error(`Unexpected runtime file: ${name}`);
  }
}

function files(dir) {
  if (!lstatSync(dir).isDirectory()) throw Error(`Expected directory: ${dir}`);
  return readdirSync(dir, { recursive: true }).filter(name => {
    const st = lstatSync(join(dir, name));
    if (st.isDirectory()) return false;
    if (!st.isFile()) throw Error(`Not a regular file: ${name}`);
    return true;
  });
}

export function pack(id) {
  if (!/^[a-z][a-z0-9-]*$/.test(id) || id === 'api' || existsSync(`dist/${id}`)) throw Error(`Invalid or duplicate ID: ${id}`);
  const src = `bundles/${id}`;
  const list = files(src);
  list.forEach(checkFile);
  if (!list.includes('index.html')) throw Error(`No index for ${id}`);
  const sha = readFileSync(`${src}/build.txt`, 'utf8').trim();
  if (!/^[0-9a-f]{40}$/.test(sha)) throw Error(`Invalid revision for ${id}`);
  cpSync(src, `dist/${id}/play`, { recursive: true });
  return sha;
}

export function checkSize(dir) {
  const list = files(dir);
  const bytes = list.reduce((sum, f) => sum + lstatSync(join(dir, f)).size, 0);
  console.log(`${bytes} bytes in ${list.length} files`);
  if (bytes >= 250000000 || list.length >= 15000) throw Error('Arcade exceeds Azure Free limits');
}
