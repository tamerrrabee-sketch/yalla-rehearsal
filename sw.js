// Yalla service worker: the app opens instantly and works offline.
const VERSION = 'yalla-v85';
const CACHE_PREFIX = 'yalla-web:' + self.registration.scope + ':';
const CACHE = CACHE_PREFIX + VERSION;
const SHELL = ['./', 'index.html', 'config.js', 'js/cloud.js', 'manifest.webmanifest',
  'icons/logo.webp', 'icons/logo.png', 'icons/mark.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/icon-180.png', 'icons/icon-32.png',
  ...['pyramids','gem','khan','azhar','coptic','tahrir','felucca','citadel','karnak','luxortemple','kings','hatshepsut','philae','abusimbel','nubia','bibalex','qaitbay','alexmuseum','saqqara','rasmohammed','bluehole','stcatherine'].map(k => `photos/${k}-t.webp`),
  ...['pyramids','karnak','abusimbel','philae'].map(k => `photos/${k}.webp`),
  ...['pyramids','karnak','philae','qaitbay','hurghada'].flatMap(k => [`photos/${k}-hero-s.webp`, `photos/${k}-hero.webp`]),
  ...['fr','de','ru','zh'].flatMap(k => [`lang/${k}.json`, `lang/${k}-x.json`])];
// Libraries and fonts from these hosts are cached after first use; live data (Supabase, rates, weather, map tiles) is not.
const CDN = ['esm.sh', 'unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
// H6: an open page from the previous version still needs its own screen files after an update. Keep the cache of the
// version that was active before this one (by activation order, so a rollback keeps the newer one too); delete older.
const META = CACHE_PREFIX + 'meta';
const KEEP = 2;   // this version and the one active before it
async function activationOrder() {
  const m = await caches.open(META), hit = await m.match('order');
  let order = []; try { order = hit ? await hit.json() : []; } catch (_) { order = []; }
  order = order.filter(v => typeof v === 'string' && v !== VERSION).concat(VERSION).slice(-KEEP);
  await m.put('order', new Response(JSON.stringify(order), { headers: { 'content-type': 'application/json' } }));
  return order;
}
self.addEventListener('activate', e => {
  e.waitUntil(activationOrder().then(order => caches.keys().then(keys => Promise.all(keys
    .filter(k => k.startsWith(CACHE_PREFIX) && k !== META && !order.includes(k.slice(CACHE_PREFIX.length)))
    .map(k => caches.delete(k))))).then(() => self.clients.claim()));
});
// Content-addressed files: this version's cache first, then the kept previous version's (an older page's own chunks).
async function fromKept(req) {
  const own = await (await caches.open(CACHE)).match(req, { ignoreSearch: true }); if (own) return own;
  for (const k of (await caches.keys()).filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE && k !== META)) {
    const hit = await (await caches.open(k)).match(req, { ignoreSearch: true }); if (hit) return hit;
  }
  return null;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && !CDN.includes(url.hostname)) return; // network only
  // Pair the navigation shell with the worker version; runtime assets use the strategy below.
  if (req.mode === 'navigate') {
    const scope = new URL(self.registration.scope).pathname;
    if (!same || (url.pathname !== scope && url.pathname !== scope + 'index.html')) return;
    // Serve the HTML paired with this worker's precached assets. Never cache a portal/error as index.html.
    e.respondWith(caches.open(CACHE).then(c => c.match('index.html')).then(hit => hit || fetch(req)));
    return;
  }
  // Build bundles are content-addressed and precached. Do not wait for a failed network request offline.
  if (same && /-[\w-]{8}\.(js|css)$/.test(url.pathname)) {
    e.respondWith(fromKept(req).then(hit => hit || fetch(req)));
    return;
  }
  // Photos and icons never change once published: serve them from the cache first.
  if (same && /\/(photos|icons)\//.test(url.pathname)) {
    e.respondWith(caches.open(CACHE).then(c => c.match(req)).then(hit => hit || fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; })));
    return;
  }
  if (same) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; })
      .catch(() => caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true }))));
    return;
  }
  // Libraries and fonts: cache first, refreshed in the background.
  e.respondWith(caches.open(CACHE).then(c => c.match(req)).then(hit => {
    const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
