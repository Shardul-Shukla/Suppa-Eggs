/* Offline support: always try the network first so updates arrive at once, fall back to the saved copy when offline, or when the website has trouble. */
const CACHE = 'supeggs-v47', BELL = 'supeggs-bell';          // BELL holds the pass for notifications, see js/bell.js
const FILES = ['./', 'index.html', 'privacy.html', 'manifest.webmanifest', 'css/style.css', 'js/home.js', 'js/config.js', 'js/characters.js', 'js/outfits.js', 'js/rules.js', 'js/cafe.js', 'js/duel.js', 'js/wheel.js', 'js/voice.js', 'js/friends.js', 'js/bell.js', 'js/online.js', 'js/minigames.js', 'js/game.js', 'vendor/three.min.js',
  'fonts/lilita-one.woff2', 'fonts/nunito.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];
const saved = q => caches.match(q, { ignoreSearch: true });
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== BELL).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || /^\/(admin|delete|api)\b/.test(new URL(e.request.url).pathname)) return;          // the admin panel, the page for deleting an ID and the server only work online, so they are never kept on the phone
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request.url.split('?')[0], copy))); }
    return r.status < 400 || r.headers.get('x-vercel-mitigated') === 'challenge' ? r : saved(e.request).then(c => c || r);          // an error instead of the game: the one on this phone goes on. challenge: the check of our host, that page has to be seen
  }).catch(() => saved(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
/* Notifications. The push is empty, our own server says what it is about. */
const SAYS = { say: 'sent you a message', ask: 'wants to be your friend', duel: 'wants to duel you! The invitation stands for 5 minutes.', gift: 'sent you a gift!', call: 'is calling you!', report: 'was reported. Tap to look at it.' };          // report: only Ary and Takku get this one
const isGame = t => { const home = new URL(self.registration.scope).pathname, at = new URL(t.url).pathname; return at === home || at === home + 'index.html'; }, pass = async () => { const c = await (await caches.open(BELL)).match('/bell'); return c ? c.json() : null; };          // isGame: the pages for privacy and for deleting an ID, and the admin panel, do not listen
async function rang() {
  const tabs = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(t => isGame(t) && t.visibilityState === 'visible'); tabs.forEach(t => t.postMessage('news'));
  const sub = await self.registration.pushManager.getSubscription().catch(() => null); if (tabs.length && !(sub && sub.endpoint.includes('.push.apple.com/'))) return;          // the open game shows it by itself
  let n = {}; try { const p = await pass(), r = p && await (await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ op: 'bell' }, p)) })).json(), q = await pass(); if (p && q && q.id === p.id) n = r; } catch (_) {}          // q: somebody may have logged out in the meantime. Then this phone does not show the name of a friend any more
  const known = n.ok && SAYS[n.kind]; await self.registration.showNotification(known ? n.name : 'SuppaEggs', { body: known || 'Something new is waiting for you.', tag: 'supeggs-' + (known ? n.kind + n.from : 'news'), data: known ? n.kind : '', renotify: n.kind === 'duel' || n.kind === 'call', icon: 'icons/icon-192.png', badge: 'icons/badge.png' });          // badge: Android paints everything in this picture white, so it is only the shape of an egg
}
self.addEventListener('push', e => e.waitUntil(rang()));
self.addEventListener('notificationclick', e => { e.notification.close(); if (e.notification.data === 'report') { e.waitUntil(self.clients.openWindow('/admin/')); return; } e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ts => { const t = ts.find(isGame); if (!t) return self.clients.openWindow('./#friends'); t.postMessage('open'); return t.focus(); })); });
