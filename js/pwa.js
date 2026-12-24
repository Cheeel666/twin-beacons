'use strict';
/* =====================================================================
   The game as an app: install it, and open it without internet (see sw.js)
   ===================================================================== */
// Not for a file opened from the disk: browsers allow service workers only on a web address.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { /* the game works without it */ }));
}

// Chrome and Edge tell us when the game can be installed. Other browsers have this only in their own menu, so the button stays hidden.
let installEvent = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; el.installBtn.hidden = false; });
window.addEventListener('appinstalled', () => { installEvent = null; el.installBtn.hidden = true; });
press('installBtn', () => {
  if (!installEvent) return;
  installEvent.prompt(); installEvent = null; el.installBtn.hidden = true;      // the browser lets us ask only once. It sends a new event if we may ask again
}, true);
