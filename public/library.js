export function updatedAt(header, releaseTime) {
  const release = Date.parse(releaseTime);
  if (Number.isFinite(release)) return release;
  const time = Date.parse(header);
  return Number.isFinite(time) ? time : null;
}

// Only cache positions, never builds or timestamps. A changed roster starts fresh.
export function cachedOrder(raw, ids) {
  try {
    const order = JSON.parse(raw);
    if (!Array.isArray(order) || order.length !== ids.length) return null;
    const remaining = new Set(ids);
    return order.every(id => remaining.delete(id)) ? order : null;
  } catch { return null; }
}

export function ordering(sort) {
  return (a, b) => {
    const title = a.title.localeCompare(b.title, 'en');
    if (sort === 'title') return title;
    const published = b.published - a.published || title;
    if (sort === 'published') return published;
    return (b.updated ?? -1) - (a.updated ?? -1) || published;
  };
}

export function matches(game, { genre, mechanic, q = '' }) {
  return (!genre || game.genres.includes(genre)) && (!mechanic || game.mechanics.includes(mechanic)) &&
    [game.title, game.genre, ...game.genres, ...game.mechanics].join(' ').toLowerCase().includes(q.trim().toLowerCase());
}
