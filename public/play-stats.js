// A game requests this once after it enters play, never just for viewing the menu.
(() => {
  try {
    const path = /^\/([a-z0-9-]+)\/play\/(?:releases\/([a-f0-9]{40}|current)\/index\.html)?$/.exec(location.pathname);
    const game = path?.[1];
    const build = document.currentScript?.dataset.build;
    if (!game || !/^[a-f0-9]{40}$/.test(build) || location.origin !== 'https://games.khoit.dev' ||
        navigator.webdriver || navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
    // Only a game launched by its own same-origin parent can report a frame.
    // Breakwater pins its build in the frame itself. During a publish the
    // library's build.txt can legitimately describe a different session.
    if (path[2]) {
      if (parent === window || parent.location.origin !== location.origin ||
          parent.location.pathname !== '/' + game + '/play/') return;
      if (path[2] === 'current') {
        if (game !== 'breakwater' || document.querySelector('meta[name="breakwater-build"]')?.content !== build) return;
      } else if (path[2] !== build) return;
    }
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
    let bytes = files.reduce((sum,x)=>sum+x.transferSize,0);
    // Unreal's worker fetches the game outside the frame's resource timeline.
    // Its wire counter excludes cache hits. The two measurements can overlap.
    if (game === 'breakwater' && path[2]) {
      const boot = window.ueBootDownload;
      if (Number.isSafeInteger(boot?.total) && boot.total > 0 && boot.total <= 512000000 &&
          Number.isFinite(boot.netBytes) && boot.netBytes > 0 && boot.netBytes <= boot.total + 1) {
        bytes = Math.max(bytes, Math.min(boot.total, Math.round(boot.netBytes)));
      }
    }
    send({type:'start', back, touch:matchMedia('(pointer: coarse)').matches,
      requests:files.length, bytes});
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
