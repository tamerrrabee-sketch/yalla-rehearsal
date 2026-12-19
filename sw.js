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
// H6 (retest): an open page from the previous version still needs its own files after an update, and so does a page
// of the newer version after a rollback. Keep the cache that was active before this one, by activation order, and
// delete only this app's older caches. Caches of other apps are never touched.
//   ours:   'yalla-web:<scope>:<version>' (a8b1dfb and later)        legacy: 'yalla-v83' style (v83 and earlier)
// The first activation after a version that kept no order (v83, a8b1dfb) keeps every existing cache of this app as
// "previous" once, so tabs still open on that version keep working; the next activation trims to KEEP.
const META = CACHE_PREFIX + 'meta';
const KEEP = 2;   // this version and the one active before it
const LEGACY = k => /^yalla-v\d+$/.test(k);
const OURS = k => (k.startsWith(CACHE_PREFIX) && k !== META) || LEGACY(k);
async function readOrder() {
  const hit = await (await caches.open(META)).match('order');
  let order = null; try { order = hit ? await hit.json() : null; } catch (_) { order = null; }
  // 48b264e stored versions; now full cache names
  return Array.isArray(order) ? order.filter(x => typeof x === 'string').map(x => (OURS(x) ? x : CACHE_PREFIX + x)) : null;
}
async function activationOrder(keys) {
  const prev = await readOrder();
  const order = prev ? prev.filter(k => k !== CACHE).concat(CACHE).slice(-KEEP)
    : keys.filter(k => OURS(k) && k !== CACHE).concat(CACHE);   // no order yet: keep everything this app had, once
  await (await caches.open(META)).put('order', new Response(JSON.stringify(order), { headers: { 'content-type': 'application/json' } }));
  return order;
}
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => activationOrder(keys).then(order => Promise.all(keys
    .filter(k => OURS(k) && !order.includes(k)).map(k => caches.delete(k))))).then(() => self.clients.claim()));
});
// One lookup for everything served from cache: this version's cache first, then the kept caches, newest first.
// The page's "ready for offline" check asks the worker through this same lookup (message 'yalla-has').
async function keptNames() { const o = (await readOrder()) || []; return o.filter(k => k !== CACHE).reverse(); }
async function lookup(req) {
  const own = await (await caches.open(CACHE)).match(req, { ignoreSearch: true }); if (own) return own;
  const have = new Set(await caches.keys());
  for (const k of await keptNames()) {
    if (!have.has(k)) continue;
    const hit = await (await caches.open(k)).match(req, { ignoreSearch: true }); if (hit) return hit;
  }
  return null;
}
self.addEventListener('message', e => {
  const d = e.data || {}, port = e.ports && e.ports[0];
  if (d.type !== 'yalla-has' || !port || !Array.isArray(d.urls)) return;
  e.waitUntil(Promise.all(d.urls.slice(0, 500).map(u => lookup(new Request(new URL(u, self.registration.scope).href)).then(Boolean, () => false)))
    .then(held => port.postMessage({ version: VERSION, held })));
});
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
    e.respondWith(lookup(req).then(hit => hit || fetch(req)));
    return;
  }
  // Photos and icons never change once published: serve them from the cache first.
  if (same && /\/(photos|icons)\//.test(url.pathname)) {
    e.respondWith(lookup(req).then(hit => hit || fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; })));
    return;
  }
  if (same) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; })
      .catch(() => lookup(req)));
    return;
  }
  // Libraries and fonts: cache first, refreshed in the background.
  e.respondWith(caches.open(CACHE).then(c => c.match(req)).then(hit => {
    const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
