import { cachedOrder, matches, ordering, updatedAt } from './library.js';

const hover = matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)');
for (const card of document.querySelectorAll('.game')) {
  const video = card.querySelector('video');
  const button = card.querySelector('button');
  button.hidden = false;
  let hoverTimer;
  const cancelHover = () => clearTimeout(hoverTimer);
  const show = active => {
    cancelHover();
    if (active) {
      if (!video.src) {
        const compact = matchMedia('(max-width: 575px)').matches || navigator.connection?.saveData;
        video.src = compact && video.dataset.small ? video.dataset.small : video.dataset.src;
      }
      video.play().catch(() => { if (video.paused) show(false); });
    } else {
      video.pause();
      video.classList.remove('playing');
    }
    button.setAttribute('aria-pressed', String(active));
    button.textContent = active ? 'Ⅱ Pause' : '▶ Preview';
  };
  video.addEventListener('playing', () => { if (!video.paused) video.classList.add('playing'); });
  video.addEventListener('error', () => { show(false); button.hidden = true; });
  button.addEventListener('click', () => show(video.paused));
  card.addEventListener('pointerenter', e => {
    cancelHover();
    if (!hover.matches || e.pointerType !== 'mouse' || navigator.connection?.saveData) return;
    hoverTimer = setTimeout(() => {
      if (card.matches(':hover') && hover.matches && !document.hidden && video.paused) show(true);
    }, 250);
  });
  card.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') show(false); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) show(false); });
  new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) show(false); }).observe(card);
}
// The playable build and its timestamp must come from the same response.
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });
const clock = new Intl.DateTimeFormat('en-US', { timeStyle: 'short' });
async function releaseList() {
  try {
    const r = await fetch('/api/builds?details=1', {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5500),
    });
    if (r.ok) return await r.json();
  } catch { /* A failed service need not hide independently published markers. */ }
  return null;
}
async function loadRelease(slot, rows) {
  const { build: id, repo } = slot.dataset;
  let {sha,updated:stamp} = rows?.[id] || {};
  if (!/^[a-f0-9]{40}$/.test(sha)) {
    const r = await fetch(`/${id}/play/build.txt`, {
      cache: 'no-store', redirect:'error', signal:AbortSignal.timeout(4000),
    });
    if (!r.ok) return;
    sha = (await r.text()).trim();
    if (!/^[a-f0-9]{40}$/.test(sha)) return;
    const value = updatedAt(r.headers.get('Last-Modified'),r.headers.get('x-ms-meta-gameupdated'));
    stamp = value === null ? null : new Date(value).toISOString();
  }
  const badge = document.createElement(repo ? 'a' : 'small');
  if (repo) badge.href = `https://github.com/${repo}/commit/${sha}`;
  badge.textContent = `Build ${sha.slice(0, 7)}`;
  badge.title = sha;
  const updated = updatedAt(stamp);
  if (updated !== null) {
    const time = slot.closest('.game, .hero').querySelector('.updated time');
    time.dateTime = new Date(updated).toISOString();
    time.textContent = `${date.format(updated)} · ${clock.format(updated)}`;
    time.title = `Game deployed ${new Date(updated).toLocaleString()}`;
    time.parentElement.hidden = false;
  }
  slot.replaceWith(badge);
}

const slots = [...document.querySelectorAll('[data-build]')];
// A landing page needs only its own current marker, not every game.
const releases = (slots.length > 1 ? releaseList() : Promise.resolve(null))
  .then(rows => Promise.allSettled(slots.map(slot => loadRelease(slot, rows))));
const browse = document.querySelector('.browse');
if (browse) setupLibrary(browse);

function setupLibrary(panel) {
  const grid = document.querySelector('#games');
  const sort = panel.querySelector('#sort');
  const genre = panel.querySelector('#genre');
  const mechanic = panel.querySelector('#mechanic');
  const search = panel.querySelector('#search');
  const clear = panel.querySelector('#clear');
  const count = panel.querySelector('#count');
  const empty = document.querySelector('#empty');
  const rows = [...grid.children].map(el => {
    const labels = field => [...el.querySelectorAll(`[data-tag="${field}"]`)].map(a => a.textContent);
    return {
      el, title: el.querySelector('h2').textContent, genre: el.querySelector('.meta').textContent,
      genres: labels('genre'), mechanics: labels('mechanic'),
      published: Date.parse(el.querySelector('.published').dateTime), updated: null,
    };
  });
  function options(select, field) {
    const tags = new Set(rows.flatMap(row => row[field]));
    for (const label of [...tags].sort()) select.add(new Option(label, label));
  }
  options(genre, 'genres');
  options(mechanic, 'mechanics');

  const cacheKey = 'khoit.arcade.updatedOrder';
  const latest = panel.querySelector('#latest');
  const byId = new Map(rows.map(row => [row.el.id, row.el]));
  const root = document.documentElement;
  let updatedOrder;
  try { updatedOrder = cachedOrder(localStorage.getItem(cacheKey), [...byId.keys()]); }
  catch { /* Storage is optional. */ }

  function sorted(key) {
    return [...rows].sort(ordering(key)).map(row => row.el.id);
  }
  function reorder() {
    const order = sort.value === 'updated' && updatedOrder ? updatedOrder : sorted(sort.value);
    for (const [i, id] of order.entries()) {
      const el = byId.get(id);
      if (grid.children[i] !== el) grid.insertBefore(el, grid.children[i]);
    }
    latest.hidden = true;
    root.classList.remove('ordering');
  }
  function filter() {
    const fields = { genre: genre.value, mechanic: mechanic.value, q: search.value };
    let total = 0;
    for (const row of rows) {
      row.el.hidden = !matches(row, fields);
      if (!row.el.hidden) total++;
    }
    empty.hidden = total !== 0;
    clear.hidden = !Object.values(fields).some(Boolean);
    count.textContent = clear.hidden ? `${total} games` : `${total} of ${rows.length} games`;
    for (const a of grid.querySelectorAll('[data-tag]')) {
      a.classList.toggle('active', fields[a.dataset.tag] === a.textContent);
    }
  }
  function change() {
    filter();
    const url = new URL(location.href);
    const state = {q: search.value, genre: genre.value, mechanic: mechanic.value, sort: sort.value === 'updated' ? '' : sort.value};
    for (const [key, value] of Object.entries(state)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.protocol !== 'file:') history.replaceState(null, '', url);
  }
  function restore() {
    const params = new URLSearchParams(location.search);
    search.value = params.get('q') || '';
    for (const field of [genre, mechanic, sort]) {
      field.value = params.get(field.id) || '';
      if (field.selectedIndex < 0) field.selectedIndex = 0;
    }
    filter();
  }
  latest.addEventListener('click', () => {
    reorder();
    sort.focus({ preventScroll: true });
  });
  search.addEventListener('input', change);
  for (const field of [genre, mechanic]) field.addEventListener('change', change);
  sort.addEventListener('change', () => { reorder(); change(); });
  clear.addEventListener('click', () => {
    search.value = genre.value = mechanic.value = '';
    change();
    search.focus({preventScroll:true});
  });
  grid.addEventListener('click', e => {
    const tag = e.target.closest('[data-tag]');
    if (!tag || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const field = tag.dataset.tag === 'genre' ? genre : mechanic;
    field.value = field.value === tag.textContent ? '' : tag.textContent;
    change();
    field.focus({preventScroll:true});
    panel.scrollIntoView({block:'nearest'});
  });
  restore();
  panel.hidden = false;
  window.addEventListener('pageshow', e => { if (e.persisted) restore(); });
  if (sort.value !== 'updated' || (updatedOrder && root.classList.contains('ordering'))) {
    reorder();
  } else {
    // Cold visit: let the first response settle, but never wait for slow fallbacks.
    setTimeout(() => {
      if (root.classList.contains('ordering')) reorder();
    }, 750);
  }
  releases.then(() => {
    for (const row of rows) row.updated = updatedAt(row.el.querySelector('.updated time').dateTime);
    if (rows.every(row => row.updated !== null)) {
      updatedOrder = sorted('updated');
      try { localStorage.setItem(cacheKey, JSON.stringify(updatedOrder)); }
      catch { /* Keep the in-memory order. */ }
    } else if (!updatedOrder) {
      updatedOrder = sorted('updated');
    }
    if (sort.value !== 'updated') return;
    if (root.classList.contains('ordering')) reorder();
    else latest.hidden = updatedOrder.every((id, i) => grid.children[i].id === id);
  });
}
