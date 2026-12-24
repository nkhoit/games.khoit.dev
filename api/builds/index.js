// Only the generated origin allowlist is read. Never take a deployment URL from a visitor.
async function marker(origin, get = fetch) {
  try {
    const res = await get(new URL('build.txt', origin).href, {
      redirect: 'error', signal: AbortSignal.timeout(4500), cache: 'no-store'
    });
    if (!res.ok) return null;
    const sha = (await res.text()).trim();
    if (!/^[a-f0-9]{40}$/.test(sha)) return null;
    const release = Date.parse(res.headers.get('x-ms-meta-gameupdated'));
    const stamp = Number.isFinite(release) ? release : Date.parse(res.headers.get('last-modified'));
    return {sha, updated: Number.isFinite(stamp) ? new Date(stamp).toISOString() : null};
  } catch { return null; }
}

// Single-flight per warm worker. The legacy feed always revalidates, also replacing
// the short-lived library snapshot. Expired markers are never served on error.
function cacheFor(origins, get = fetch, now = Date.now) {
  let snapshot, expires = 0, pending;
  return function read(fresh = false) {
    if (pending) return pending;
    if (!fresh && now() < expires) return Promise.resolve(snapshot);
    const start = now();
    pending = Promise.all(Object.entries(origins).map(async ([id, url]) => [id, await marker(url, get)]))
      .then(rows => {
        expires = start + 15000;
        snapshot = Object.fromEntries(rows);
        return snapshot;
      }).finally(() => { pending = undefined; });
    return pending;
  };
}
const idsOnly = rows => Object.fromEntries(Object.entries(rows).map(([id,row])=>[id,row?.sha ?? null]));
let read;
module.exports = async function (context, req) {
  read ??= cacheFor(require('../catalog.json'));
  const detailed = req?.query?.details === '1';
  const rows = await read(!detailed);
  context.res = {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(detailed ? rows : idsOnly(rows))
  };
};
module.exports.cacheFor = cacheFor;
module.exports.revisions = async (origins,get) => idsOnly(await cacheFor(origins,get)());
module.exports.revision = async (origin,get) => (await marker(origin,get))?.sha ?? null;
