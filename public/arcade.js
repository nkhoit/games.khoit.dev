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

// A game can still be played if the deployment metadata is unavailable.
fetch('/api/builds').then(r => r.json()).then(builds => {
  for (const card of document.querySelectorAll('.game')) {
    const sha = builds[card.id];
    if (!/^[a-f0-9]{40}$/.test(sha)) continue;
    const source = card.querySelector('.source');
    const link = document.createElement('a');
    link.href = `${source.href}/commit/${sha}`;
    link.textContent = `Build ${sha.slice(0, 7)}`;
    link.title = `Deployed version of ${card.querySelector('h2').textContent}`;
    source.before(link);
  }
}).catch(() => {});
