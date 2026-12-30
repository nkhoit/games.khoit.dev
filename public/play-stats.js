// A game requests this once after it enters play, never just for viewing the menu.
(() => {
  try {
    const path = /^\/([a-z0-9-]+)\/play\/(?:releases\/([a-f0-9]{40})\/index\.html)?$/.exec(location.pathname);
    const game = path?.[1];
    const build = document.currentScript?.dataset.build;
    if (!game || !/^[a-f0-9]{40}$/.test(build) || location.origin !== 'https://games.khoit.dev' ||
        navigator.webdriver || navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
    // Unreal runs in a same-origin release frame. Measure resources there,
    // and never count a direct visit to an old release or an unrelated embed.
    if (path[2] && (path[2] !== build || parent === window || parent.location.origin !== location.origin ||
        parent.location.pathname !== '/' + game + '/play/')) return;
    const started = performance.now();
    const key = `khoit.arcade.played.${game}`;
    let back = false;
    try { back = localStorage.getItem(key) === '1'; localStorage.setItem(key, '1'); } catch { /* optional */ }
    const send = values => fetch('/api/play', {
      method:'POST', credentials:'omit', referrerPolicy:'no-referrer', keepalive:true,
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({game,build,...values})
    }).catch(() => {});
    const files = [...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
      .filter(x => x.name.startsWith(location.origin + '/' + game + '/play/') && x.transferSize > 0);
    send({type:'start', back, touch:matchMedia('(pointer: coarse)').matches,
      requests:files.length, bytes:files.reduce((sum,x)=>sum+x.transferSize,0)});
    let sent = false;
    function finish() {
      if (sent) return;
      sent = true;
      send({type:'end', seconds:Math.min(86400,Math.floor((performance.now()-started)/1000))});
    }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') finish(); });
    addEventListener('pagehide', finish, {once:true});
  } catch { /* Stats never block play. */ }
})();
