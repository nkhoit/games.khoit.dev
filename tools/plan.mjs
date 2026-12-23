import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

// Only the fixed catalog is queried. Never take a destination from a request.
export async function revision(game, get = fetch) {
  try {
    const res = await get(new URL('build.txt', game.url).href, {
      redirect: 'error', signal: AbortSignal.timeout(4500)
    });
    if (!res.ok) return null;
    const text = (await res.text()).trim();
    return /^[a-f0-9]{40}$/.test(text) ? text : null;
  } catch { return null; }
}

export function needsDeploy(next, live) {
  for (const sha of Object.values(next)) {
    if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Invalid game SHA');
  }
  return Object.keys(next).length !== Object.keys(live).length || Object.keys(next).some(id => next[id] !== live[id]);
}

async function resolve({ id, repo, deployment, pin, packaged }) {
  if (packaged) {
    if (!/^[a-z][a-z0-9-]*$/.test(id) || !/^https:\/\/[a-z0-9.-]+\.azurestaticapps\.net\/$/.test(deployment) || repo || pin) {
      throw Error('Invalid standalone game');
    }
    const sha = await revision({ url: deployment });
    if (!sha) throw Error(`Missing build marker: ${id}`);
    return { id, repo: 'runtime', sha };
  }
  if (!/^[a-z][a-z0-9-]*$/.test(id) || !/^nkhoit\/[a-zA-Z0-9_-]+$/.test(repo)) throw Error('Unexpected game');
  let sha = pin;
  if (!sha && deployment) {
    // Follow the last successful standalone publication, never a failed build.
    sha = await revision({ url: deployment });
    if (!sha) throw Error(`Missing build marker: ${id}`);
  }
  if (!sha) {
    // New arcade-only games need no standalone hosting or deployment credentials.
    sha = execFileSync('gh', ['api', `repos/${repo}/commits/main`, '--jq', '.sha'], {encoding:'utf8'}).trim();
  }
  return { id, repo, sha };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const games = JSON.parse(readFileSync('games.json', 'utf8'));
  const matrix = await Promise.all(games.map(resolve));
  const builds = Object.fromEntries(matrix.map(g => [g.id, g.sha]));
  let live = {};
  if (process.env.GITHUB_EVENT_NAME === 'schedule') {
    const res = await fetch(new URL('/builds.json', process.env.SITE_URL), { signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw Error(`Cannot compare published versions: ${res.status}`);
    const arcade = await revision({ url: process.env.SITE_URL });
    if (arcade === process.env.GITHUB_SHA) live = await res.json();
  }
  console.log(`changed=${needsDeploy(builds, live)}`);
  console.log(`matrix=${JSON.stringify(matrix)}`);
}
