import { cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { pack, checkSize } from './pack.mjs';

const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function card(game, index, sha) {
  const { id, title, genre, status, controls, url, repo, description } = game;
  if (!/^[a-z0-9-]+$/.test(id) || (!game.packaged && !/^nkhoit\/[\w.-]+$/.test(repo)) || (url && new URL(url).protocol !== 'https:')) {
    throw Error('Invalid game: ' + id);
  }
  return `<article class="game" id="${id}">
    <div class="media">
      <a href="/${id}/" aria-label="About ${esc(title)}" tabindex="-1">
        <img src="/covers/${id}.webp" alt="" width="1104" height="621">
        <video muted playsinline loop preload="none" aria-hidden="true" data-src="/clips/${id}.mp4"></video>
      </a>
      <button hidden type="button" aria-label="Preview ${esc(title)}" aria-pressed="false">▶ Preview</button>
    </div>
    <div class="copy">
      <div class="meta"><span>${esc(genre)}</span><b>${String(index+1).padStart(2,'0')}</b></div>
      <h2><a href="/${id}/">${esc(title)}</a></h2>
      <p>${esc(description)}</p>
      <div class="row"><a class="play" href="/${id}/play/" aria-label="Play ${esc(title)}">Play ▸</a><span>${esc(controls)}</span></div>
    </div>
    <a class="more" href="/${id}/">Game details &amp; controls →</a>
    <details>
      <summary>Behind the game</summary>
      ${notesBlock(game)}
    </details>
    <div class="links"><span>${esc(status)}</span>${buildLink(repo, sha)}${repo ? `<a class="source" href="https://github.com/${repo}">Source ↗</a>` : ''}</div>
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

function buildLink(repo, sha) {
  if (!repo && sha) return `<small>Build ${sha.slice(0, 7)}</small>`;
  return sha ? `<a href="https://github.com/${repo}/commit/${sha}">Build ${sha.slice(0, 7)}</a>` : '';
}

export function landing(game, sha) {
  const { id, repo, title, genre, description, controls, url, keys = [] } = game;
  return `<!doctype html>
<html lang="en"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(title)} · Khoi’s Arcade</title>
  <meta name="description" content="${esc(description)}">
  <link rel="icon" href="/pad.svg"><link rel="stylesheet" href="/style.css">
</head><body><main class="detail">
  <header><a href="/">← Khoi’s Arcade</a>${repo ? `<a href="https://github.com/${repo}">Source ↗</a>` : ''}</header>
  <div class="hero">
    <video controls muted playsinline loop preload="none" poster="/covers/${id}.webp" src="/clips/${id}.mp4" aria-label="${esc(title)} gameplay"></video>
    <section>
      <div class="meta">${esc(genre)} · ${esc(game.status)}</div>
      <h1>${esc(title)}<i>.</i></h1>
      <p class="intro">${esc(description)}</p>
      <div class="row"><a class="play" href="/${id}/play/">Play now ▸</a>${buildLink(repo, sha)}</div>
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

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const games = JSON.parse(readFileSync('games.json', 'utf8'));
  const builds = {};
  rmSync('dist', { recursive: true, force: true });
  cpSync('public', 'dist', { recursive: true });
  const cards = games.map((game, i) => {
    const { id } = game;
    const sha = pack(id);
    builds[id] = sha;
    writeFileSync(`dist/${id}/index.html`, landing(game, sha));
    return card(game, i, sha);
  });
  const html = readFileSync('template.html', 'utf8').replace('<!-- games -->', () => cards.join('\n'));
  writeFileSync('dist/index.html', html);
  writeFileSync('dist/builds.json', JSON.stringify(builds));
  writeFileSync('api/catalog.json', JSON.stringify(builds));
  checkSize('dist');
}
