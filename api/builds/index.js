// Fetch only the public build markers from the allowlist generated at build time.
async function revision(origin, get = fetch) {
  try {
    const res = await get(new URL('build.txt', origin).href, {
      redirect: 'error', signal: AbortSignal.timeout(4500), cache: 'no-store'
    });
    if (!res.ok) return null;
    const text = (await res.text()).trim();
    return /^[a-f0-9]{40}$/.test(text) ? text : null;
  } catch { return null; }
}

async function revisions(origins, get = fetch) {
  const rows = await Promise.all(Object.entries(origins).map(async ([id, url]) => [id, await revision(url, get)]));
  return Object.fromEntries(rows);
}

module.exports = async function (context) {
  context.res = {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(await revisions(require('../catalog.json')))
  };
};
module.exports.revisions = revisions;
module.exports.revision = revision;
