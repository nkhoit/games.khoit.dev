import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function card(game, index) {
  const { id, title, genre, status, controls, url, repo, description, notes, credits, prompt, duration } = game;
  if (!/^[a-z0-9-]+$/.test(id) || !/^nkhoit\/[\w.-]+$/.test(repo) || new URL(url).protocol !== 'https:') {
    throw Error('Invalid game: ' + id);
  }
  return `<article class="game" id="${id}">
    <div class="media">
      <a href="${esc(url)}" aria-label="Play ${esc(title)}" tabindex="-1">
        <img src="/covers/${id}.webp" alt="" width="1104" height="621">
        <video muted playsinline loop preload="none" aria-hidden="true" data-src="/clips/${id}.mp4"></video>
      </a>
      <button hidden type="button" aria-label="Preview ${esc(title)}" aria-pressed="false">▶ Preview</button>
    </div>
    <div class="copy">
      <div class="meta"><span>${esc(genre)}</span><b>${String(index+1).padStart(2,'0')}</b></div>
      <h2>${esc(title)}</h2>
      <p>${esc(description)}</p>
      <div class="row"><a class="play" href="${esc(url)}" aria-label="Play ${esc(title)}">Play ↗</a><span>${esc(controls)}</span></div>
    </div>
    <details>
      <summary>Behind the game</summary>
      <div class="notes">
        <p>${esc(notes)}</p>
        ${duration ? `<p>Development time: ${esc(duration)}</p>` : ''}
        ${prompt ? `<h3>Original prompt</h3><blockquote>${esc(prompt)}</blockquote>` : ''}
        <h3>How it was made</h3>
        <ul>${credits.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      </div>
    </details>
    <div class="links"><span>${esc(status)}</span><a class="source" href="https://github.com/${repo}">Source ↗</a></div>
  </article>`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const games = JSON.parse(readFileSync('games.json', 'utf8'));
  const cards = games.map(card).join('\n');
  const html = readFileSync('template.html', 'utf8').replace('<!-- games -->', () => cards);
  mkdirSync('dist', { recursive: true });
  cpSync('public', 'dist', { recursive: true });
  writeFileSync('dist/index.html', html);
  writeFileSync('api/catalog.json', JSON.stringify(games.map(({ id, url, deployment }) => ({ id, url: deployment ?? url }))));
}
