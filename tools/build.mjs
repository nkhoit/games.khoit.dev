import { cpSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

function metadata(game) {
  if (!game.published) return '';
  const tag = (field, name) => `<a data-tag="${field}" href="/?${field}=${encodeURIComponent(name)}">${esc(name)}</a>`;
  return `<div class="tags">${game.genres.map(name => tag('genre', name)).join('')}${game.mechanics.map(name => tag('mechanic', name)).join('')}</div>
    <div class="dates">
      <span class="updated" hidden>Updated <time></time></span>
      <span>Published <time class="published" datetime="${esc(game.published)}" title="First listed on the arcade · ${esc(game.published)}">${day.format(new Date(game.published))}</time></span>
    </div>`;
}

export function card(game, index, sha) {
  const { id, title, genre, status, controls, url, repo, description } = game;
  if (!/^[a-z0-9-]+$/.test(id) || ((repo || !game.packaged) && !/^nkhoit\/[\w.-]+$/.test(repo)) || (url && new URL(url).protocol !== 'https:')) {
    throw Error('Invalid game: ' + id);
  }
  return `<article class="game" id="${id}">
    <div class="media">
      <a href="/${id}/" aria-label="About ${esc(title)}" tabindex="-1">
        <img src="/covers/${id}.webp" alt="" width="1104" height="621" decoding="async"${index >= 2 ? ' loading="lazy"' : ''}
             srcset="/covers/${id}-480.webp 480w, /covers/${id}-768.webp 768w, /covers/${id}.webp 1104w"
             sizes="(max-width: 730px) 90vw, (max-width: 1319px) 45vw, (max-width: 1536px) 23vw, 335px">
        <video muted playsinline loop preload="none" aria-hidden="true" data-src="/clips/${id}.mp4" data-small="/clips/${id}-small.mp4"></video>
      </a>
      <button hidden type="button" aria-label="Preview ${esc(title)}" aria-pressed="false">▶ Preview</button>
    </div>
    <div class="copy">
      <div class="meta"><span>${esc(genre)}</span></div>
      <h2><a href="/${id}/">${esc(title)}</a></h2>
      <p>${esc(description)}</p>
      ${metadata(game)}
      <div class="row"><a class="play" href="/${id}/play/" aria-label="Play ${esc(title)}">Play ▸</a><span>${esc(controls)}</span></div>
    </div>
    <a class="more" href="/${id}/">Game details &amp; controls →</a>
    <details>
      <summary>Behind the game</summary>
      ${notesBlock(game)}
    </details>
    <div class="links"><span>${esc(status)}</span>${buildLink(id, repo, sha)}${repo ? `<a class="source" href="https://github.com/${repo}">Source ↗</a>` : ''}</div>
  </article>`;
}

function notesBlock({ notes, duration, prompt, credits }) {
  return `<div class="notes">
        <p>${esc(notes)}</p>
        ${duration ? `<p>Development time: ${esc(duration)}</p>` : ''}
        ${prompt ? `<h3>Original prompt</h3><blockquote>${esc(prompt)}</blockquote>` : ''}
        <h3>How it was made</h3>
        <ul>${credits.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      </div>`;
}

function buildLink(id, repo, sha) {
  if (!sha) return `<span hidden data-build="${id}"${repo ? ` data-repo="${esc(repo)}"` : ''}></span>`;
  if (!repo && sha) return `<small>Build ${sha.slice(0, 7)}</small>`;
  return sha ? `<a href="https://github.com/${repo}/commit/${sha}">Build ${sha.slice(0, 7)}</a>` : '';
}

const themeSwitch = `<button type="button" class="theme" role="switch" aria-label="Dark mode" aria-checked="false" hidden>
  <svg aria-hidden="true" viewBox="0 0 20 20"><circle cx="10" cy="10" r="4"/><path d="M10 1v2m0 14v2M1 10h2m14 0h2M3.6 3.6 5 5m10 10 1.4 1.4M3.6 16.4 5 15M15 5l1.4-1.4"/></svg>
  <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M17.8 12A8 8 0 0 1 8 2.2 8 8 0 1 0 17.8 12Z"/></svg>
</button>`;

export function landing(game, sha) {
  const { id, repo, title, genre, description, controls, url, keys = [] } = game;
  return `<!doctype html>
<html lang="en"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(title)} · Khoi’s Arcade</title>
  <meta name="description" content="${esc(description)}">
  <link rel="icon" href="/pad.svg"><link rel="stylesheet" href="/style.css">
  <script src="/theme.js"></script>
  <script type="module" src="/arcade.js"></script>
</head><body><main class="detail">
  <header>
    <a href="/">← Khoi’s Arcade</a>
    <div class="actions">${repo ? `<a href="https://github.com/${repo}">Source ↗</a>` : ''}${themeSwitch}</div>
  </header>
  <div class="hero">
    <video controls muted playsinline loop preload="none" poster="/covers/${id}.webp" src="/clips/${id}.mp4" aria-label="${esc(title)} gameplay"></video>
    <section>
      <div class="meta">${esc(genre)} · ${esc(game.status)}</div>
      <h1>${esc(title)}<i>.</i></h1>
      <p class="intro">${esc(description)}</p>
      ${metadata(game)}
      <div class="row"><a class="play" href="/${id}/play/">Play now ▸</a>${buildLink(id, repo, sha)}</div>
    </section>
  </div>
  <div class="grid">
    <section><h2>Controls</h2><p>${esc(controls)}</p><dl>${keys.map(([key, action]) => `<div><dt>${esc(key)}</dt><dd>${esc(action)}</dd></div>`).join('')}</dl></section>
    <section><h2>Behind the game</h2>${notesBlock(game)}</section>
  </div>
  ${url ? `<aside>Played on the original site? Browser saves and settings stay there. <a href="${esc(url)}">Open the original version ↗</a></aside>` : ''}
  <footer><a href="/">← All games</a><a href="https://khoit.dev/">khoit.dev ↗</a></footer>
</main></body></html>`;
}

export function validOrigin(id, url) {
  return /^[a-z][a-z0-9-]*$/.test(id) && url === `https://khoitgamesprod.blob.core.windows.net/${id}/`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const games = JSON.parse(readFileSync('games.json', 'utf8'));
  const origins = {};
  rmSync('dist', { recursive: true, force: true });
  cpSync('public', 'dist', { recursive: true });
  const cards = games.toSorted((a, b) => b.published.localeCompare(a.published)).map((game, i) => {
    const { id } = game;
    if (!/^[a-z][a-z0-9-]*$/.test(id) || id in origins || id === 'api' ||
        !validOrigin(id, game.deployment)) throw Error(`Invalid route: ${id}`);
    origins[id] = game.deployment;
    mkdirSync(`dist/${id}`);
    writeFileSync(`dist/${id}/index.html`, landing(game));
    return card(game, i);
  });
  const admin = readFileSync('public/admin/index.html','utf8').replace('<!-- theme -->', themeSwitch);
  writeFileSync('dist/admin/index.html', admin);
  writeFileSync('dist/admin/games.json', JSON.stringify(games.map(({id,title})=>({id,title}))));
  const html = readFileSync('template.html', 'utf8').replace('<!-- theme -->', themeSwitch)
    .replace('<!-- games -->', () => cards.join('\n'));
  writeFileSync('dist/index.html', html);
  writeFileSync('api/catalog.json', JSON.stringify(origins));
}
