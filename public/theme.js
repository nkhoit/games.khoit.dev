// Apply the saved palette before the first paint, including on detail pages.
(() => {
  // This script already runs before paint. Fail open if the library module never loads.
  if (document.currentScript?.hasAttribute('data-library')) {
    const root = document.documentElement;
    root.classList.add('ordering');
    setTimeout(() => root.classList.remove('ordering'), 2000);
  }
  const key = 'khoit.arcade.theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  let choice;
  let button;
  function apply() {
    const dark = choice === 'dark' || (choice !== 'light' && system.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    button?.setAttribute('aria-checked', String(dark));
  }
  function restore() {
    try { choice = localStorage.getItem(key); } catch { /* Storage is optional. */ }
    apply();
  }
  restore();
  system.addEventListener('change', apply);
  window.addEventListener('storage', e => { if (e.key === key || !e.key) restore(); });
  window.addEventListener('pageshow', e => { if (e.persisted) restore(); });
  document.addEventListener('DOMContentLoaded', () => {
    button = document.querySelector('.theme');
    apply();
    button.hidden = false;
    let start;
    button.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      start = e.clientX;
      button.setPointerCapture(e.pointerId);
    });
    button.addEventListener('pointercancel', () => { start = undefined; });
    button.addEventListener('click', e => {
      const delta = e.detail && start !== undefined ? e.clientX - start : 0;
      start = undefined;
      const dark = Math.abs(delta) > 8 ? delta > 0 : button.getAttribute('aria-checked') !== 'true';
      choice = dark ? 'dark' : 'light';
      apply();
      try { localStorage.setItem(key, choice); } catch { /* Keep this page usable. */ }
    });
  });
})();
