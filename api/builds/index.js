// Only the fixed catalog is queried. Never take a destination from a request.
async function revision(game, get = fetch) {
  try {
    const res = await get(new URL('build.txt', game.url).href, {
      redirect: 'error', signal: AbortSignal.timeout(4500)
    });
    if (!res.ok) return null;
    const text = (await res.text()).trim();
    return /^[a-f0-9]{40}$/.test(text) ? text : null;
  } catch { return null; }
}

let cached, expires = 0;
module.exports = async function (context) {
  if (!cached || Date.now() >= expires) {
    const games = require('../catalog.json');
    cached = Promise.all(games.map(async g => [g.id, await revision(g)]));
    expires = Date.now() + 60000;
  }
  context.res = {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' },
    body: JSON.stringify(Object.fromEntries(await cached))
  };
};
module.exports.revision = revision;
