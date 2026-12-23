// Run a game's own browser test against its real subdirectory and deployment headers.
import { createServer } from 'node:http';
import { readFileSync, createReadStream, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const [id, sha, checkout] = process.argv.slice(2);
const prefix = `/${id}/play/`;
const root = resolve(checkout, 'dist');
const config = JSON.parse(readFileSync('public/staticwebapp.config.json'));
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml',
  '.woff':'font/woff', '.woff2':'font/woff2', '.json':'application/json', '.wasm':'application/wasm', ...config.mimeTypes };
const server = createServer((req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (!path.startsWith(prefix)) throw Error('outside mount');
    const file = resolve(root, path.slice(prefix.length) || 'index.html');
    if (!file.startsWith(root + sep) || !statSync(file).isFile()) throw Error('not a file');
    const headers = config.routes?.find(r => r.route === `${prefix}*`)?.headers;
    res.writeHead(200, { ...config.globalHeaders, ...headers, 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  } catch { res.writeHead(404); res.end(); }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const url = `http://127.0.0.1:${server.address().port}${prefix}`;
  const child = spawn(process.execPath, ['tools/check-build.mjs', sha, url], { cwd: checkout, stdio: 'inherit' });
  const [status] = await once(child, 'exit');
  if (status !== 0) throw Error(`${id} failed under ${prefix}`);
} finally { server.close(); }
