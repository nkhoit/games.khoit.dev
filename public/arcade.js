const hover = matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)');
for (const card of document.querySelectorAll('.game')) {
  const video = card.querySelector('video');
  const button = card.querySelector('button');
  button.hidden = false;
  const show = active => {
    if (active) {
      if (!video.src) video.src = video.dataset.src;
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
  card.addEventListener('pointerenter', e => { if (hover.matches && e.pointerType === 'mouse') show(true); });
  card.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') show(false); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) show(false); });
  new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) show(false); }).observe(card);
}
// Use the same URL prefix as the player. A failed game must not block the others.
for (const slot of document.querySelectorAll('[data-build]')) {
  const { build: id, repo } = slot.dataset;
  fetch(`/${id}/play/build.txt`, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) })
    .then(async response => {
      if (!response.ok) return;
      const sha = (await response.text()).trim();
      if (!/^[a-f0-9]{40}$/.test(sha)) return;
      const badge = document.createElement(repo ? 'a' : 'small');
      if (repo) badge.href = `https://github.com/${repo}/commit/${sha}`;
      badge.textContent = `Build ${sha.slice(0, 7)}`;
      badge.title = sha;
      slot.replaceWith(badge);
    }).catch(() => {});
}
