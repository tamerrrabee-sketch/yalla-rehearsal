// H6 regression: the service worker's install / activate / fetch run in Node against an in-memory Cache Storage and
// a fake network (no browser, no real worker). Covers first install, an interrupted precache, an update while an older
// page is still open (its own screen files must still load offline), two tabs on different versions, a rollback, and
// clean-up of versions older than the one before. Usage: node tests/repair_h6_sw_sim.mjs [path/to/sw.js]
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const SRC = readFileSync(process.argv[2] || new URL('../sw.js', import.meta.url), 'utf8');
const SCOPE = 'https://fixture.invalid/yalla/';
const fails = []; const check = (ok, m) => { if (!ok) fails.push(m); };
const url = r => (typeof r === 'string' ? new URL(r, SCOPE).href : r.url);
const strip = u => u.split('?')[0];
class FakeCache {
  constructor() { this.m = new Map(); }
  async match(r, o = {}) { const u = url(r); for (const [k, v] of this.m) if (k === u || (o.ignoreSearch && strip(k) === strip(u))) return v.clone(); return undefined; }
  async put(r, res) { this.m.set(url(r), res.clone()); }
  async addAll(list) { const got = []; for (const f of list) { const res = await net(url(f)); if (!res.ok) throw new TypeError('addAll: ' + f + ' ' + res.status); got.push([url(f), res]); } got.forEach(([u, r]) => this.m.set(u, r)); }
}
const store = new Map();
const caches = { async open(n) { if (!store.has(n)) store.set(n, new FakeCache()); return store.get(n); }, async keys() { return [...store.keys()]; },
  async delete(n) { return store.delete(n); }, async match(r, o) { for (const c of store.values()) { const h = await c.match(r, o); if (h) return h; } } };
let online = true, deployed = new Set();
async function net(u) { if (!online) throw new TypeError('Failed to fetch'); return deployed.has(strip(u)) ? new Response('ok ' + u, { status: 200 }) : new Response('missing', { status: 404 }); }
const FILES = v => ['./', 'index.html', 'config.js', `index-${v}AAAA.js`, `index-${v}AAAA.css`, `arrival-${v}HASH1.js`];
function worker(version) {   // one installed copy of sw.js, as a given build would ship it
  const code = SRC.replace(/const VERSION = '[^']*'/, `const VERSION = '${version}'`)
    .replace("const SHELL = ['./', 'index.html', ", "const SHELL = ['./', 'index.html', " + FILES(version).slice(2).map(x => JSON.stringify(x)).join(', ') + ', ')
    .replace(/\.\.\.\[[^\]]*\]\.map\(k => `photos\/[^`]*`\),?/g, '').replace(/\.\.\.\[[^\]]*\]\.flatMap\(k => \[[^\]]*\]\),?/g, '').replace(/'icons\/[^']*',?\s*/g, '').replace(/'manifest\.webmanifest',?\s*/g, '').replace(/'js\/cloud\.js',?\s*/g, '');
  const H = {}; const self = { registration: { scope: SCOPE }, location: { origin: 'https://fixture.invalid' }, addEventListener: (n, f) => { H[n] = f; },
    skipWaiting: async () => {}, clients: { claim: async () => {} } };
  vm.runInNewContext(code, { self, caches, fetch: u => net(url(u)), Response, URL, console, Promise, JSON });
  const run = async (n, ev) => { const w = []; let r; await H[n]({ ...ev, waitUntil: p => w.push(p), respondWith: p => { r = Promise.resolve(p); r.catch(() => {}); } }); await Promise.all(w); return r; };
  return { version,
    install: () => run('install', {}), activate: () => run('activate', {}),
    get: async path => { try { const r = await run('fetch', { request: { url: new URL(path, SCOPE).href, method: 'GET', mode: 'cors' } }); return r ? await r : await net(new URL(path, SCOPE).href); } catch (_) { return null; } } };
}
const has = async (name, path) => !!(await (await caches.open(name)).match(new URL(path, SCOPE).href));
const P = 'yalla-web:' + SCOPE + ':';
const text = async r => { try { return r ? await r.text() : ''; } catch (_) { return ''; } };
// 1 first install
deployed = new Set(FILES('v84').map(f => new URL(f, SCOPE).href)); store.set('unrelated-cache', new FakeCache());
const w84 = worker('v84'); await w84.install(); await w84.activate();
check(await has(P + 'v84', 'arrival-v84HASH1.js'), 'first install precaches the screen files');
// 2 interrupted precache: one file of the new version is missing on the server; the old version stays in charge
deployed = new Set(FILES('v85').map(f => new URL(f, SCOPE).href)); deployed.delete(new URL('arrival-v85HASH1.js', SCOPE).href);
let rejected = false; try { await worker('v85').install(); } catch (_) { rejected = true; }
check(rejected, 'an incomplete precache fails the install');
check(await has(P + 'v84', 'arrival-v84HASH1.js'), 'the old version cache is untouched by a failed install');
// 3 update with an old page still open: the old page's own chunk still loads offline after activation
store.delete(P + 'v85');
deployed = new Set(FILES('v85').map(f => new URL(f, SCOPE).href));   // the server now has only v85 files
store.set(P + 'v80-ancient', new FakeCache());                        // an older generation from long ago
const w85 = worker('v85'); await w85.install(); await w85.activate();
check(store.has(P + 'v84'), 'previous version cache kept after the update');
check(!store.has(P + 'v80-ancient'), 'versions older than the previous one are deleted');
check(store.has('unrelated-cache'), 'caches of other apps untouched');
online = false;
check((await text(await w85.get('arrival-v84HASH1.js'))).startsWith('ok'), 'old page (tab 1) loads its own chunk offline after the update');
check((await text(await w85.get('arrival-v85HASH1.js'))).startsWith('ok'), 'new page (tab 2) loads its chunk offline');
online = true;
// 4 rollback to v84 (published again): both stay, the newer one is not deleted
deployed = new Set(FILES('v84').map(f => new URL(f, SCOPE).href));
const back = worker('v84'); await back.install(); await back.activate();
check(store.has(P + 'v84') && store.has(P + 'v85'), 'rollback keeps the version that was active before it');
online = false;
check((await text(await back.get('arrival-v85HASH1.js'))).startsWith('ok'), 'after rollback a v85 page still loads its chunk offline');
online = true;
// 5 next update: only the one before is kept
deployed = new Set(FILES('v86').map(f => new URL(f, SCOPE).href));
const w86 = worker('v86'); await w86.install(); await w86.activate();
check(store.has(P + 'v86') && store.has(P + 'v84') && !store.has(P + 'v85'), `after the next update only the previous version is kept (${[...store.keys()].join(', ')})`);
// 6 (retest) legacy first upgrade without activation metadata: a v83-style cache ('yalla-v83', unscoped) and an
// a8b1dfb-style prefixed cache with no order are kept on the first activation and serve their old pages' chunks
for (const legacy of ['yalla-v83', P + 'v84-a8b1dfb']) {
  store.clear(); store.set('unrelated-cache', new FakeCache());
  const lc = new FakeCache(); await lc.put(new URL('arrival-OLDLEGA1.js', SCOPE).href, new Response('ok legacy')); store.set(legacy, lc);
  deployed = new Set(FILES('v90').map(f => new URL(f, SCOPE).href));
  const w = worker('v90'); await w.install(); await w.activate();
  check(store.has(legacy) && store.has('unrelated-cache'), `first upgrade from ${legacy} keeps it and unrelated caches (${[...store.keys()].join(', ')})`);
  online = false;
  check((await text(await w.get('arrival-OLDLEGA1.js'))).startsWith('ok'), `old page of ${legacy} loads its chunk offline after the first upgrade`);
  online = true;
  deployed = new Set(FILES('v91').map(f => new URL(f, SCOPE).href));
  const w2 = worker('v91'); await w2.install(); await w2.activate();
  check(!store.has(legacy) && store.has(P + 'v90') && store.has('unrelated-cache'), `the next upgrade trims ${legacy} and keeps unrelated caches (${[...store.keys()].join(', ')})`);
}
if (fails.length) { console.log('H6 WORKER CHECK FAILED:'); fails.forEach(f => console.log(' -', f)); process.exit(1); }
console.log('H6 worker checks OK (first install, interrupted precache, update with an old page open, two tabs, rollback, clean-up, legacy v83/a8b1dfb first upgrade without metadata)');
