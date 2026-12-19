"""Retest H6 with REAL browser service workers (Chromium) and the real legacy builds:
for each old build (v83 and a8b1dfb):
  forward  - two tabs open on the old build; the candidate's worker installs and takes over; offline, both old tabs
             open screens they never opened before (their own chunks come from the old cache that is now kept);
             a new tab opens the candidate offline; an unrelated cache and the visitor's data survive;
  rollback - a candidate tab stays open; the ROLLBACK build of the old version (tools/make_rollback.mjs: old app +
             current worker policy) takes over; offline, the open candidate tab still opens unvisited screens, a
             reloaded tab gets the matching OLD app shell and assets and opens unvisited screens; unrelated cache and
             data survive.
Paths: V83_DIST, A8B_DIST, HEAD_DIST, RB_V83_DIST, RB_A8B_DIST (tests/repair_h6_real.sh builds them)."""
import asyncio, json, os, socket, sys, threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parent.parent
D = {'v83': os.environ.get('V83_DIST', '/tmp/wt-v83/web/dist'), 'a8b1dfb': os.environ.get('A8B_DIST', '/tmp/wt-a8b/web/dist'),
     'head': os.environ.get('HEAD_DIST', str(ROOT / 'web/dist')), 'rb-v83': os.environ.get('RB_V83_DIST', '/tmp/p9/rb-v83'), 'rb-a8b1dfb': os.environ.get('RB_A8B_DIST', '/tmp/p9/rb-a8b')}
ONLY = os.environ.get('ONLY_FORWARD')   # fails-before runs: forward only (an older candidate has no rollback tool)
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
INIT = """(()=>{sessionStorage.setItem('yalla-splash','1');if(!localStorage.getItem('yalla-demo-v1'))localStorage.setItem('yalla-demo-v1',JSON.stringify({lang:'en',langChosen:true,onboarded:true,profile:{},itin:[[{id:'pyramids',time:'09:15'}]],pins:['rates','embassy'],bookings:[],reports:[],visa:{},depart:{},care:{step:0,hospital:null}}));
window.__cc=0;navigator.serviceWorker&&navigator.serviceWorker.addEventListener('controllerchange',()=>window.__cc++)})()"""
async def until(pg, expr, ms=20000):
    for _ in range(ms // 200):
        try:
            if await pg.evaluate(expr): return True
        except Exception: pass
        await pg.wait_for_timeout(200)
    return False
async def scenario(b, base):
    active, wire = [base], [True]
    class H(SimpleHTTPRequestHandler):
        def __init__(s, *a, **k): super().__init__(*a, directory=D[active[0]], **k)
        def log_message(s, *a): pass
        def end_headers(s): s.send_header('Cache-Control', 'no-store'); super().end_headers()
        def do_GET(s):
            if not wire[0]:
                try: s.connection.shutdown(socket.SHUT_RDWR)
                except Exception: pass
                s.close_connection = True; return
            if s.path.split('?', 1)[0] == '/config.js':
                raw = b'window.YALLA_CONFIG={};\n'; s.send_response(200); s.send_header('Content-Type', 'application/javascript'); s.send_header('Content-Length', str(len(raw))); s.end_headers(); s.wfile.write(raw); return
            return super().do_GET()
    class Srv(ThreadingHTTPServer): request_queue_size = 96; daemon_threads = True
    http = Srv(('127.0.0.1', 0), H); threading.Thread(target=http.serve_forever, daemon=True).start()
    url = f'http://localhost:{http.server_port}/'
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    await ctx.add_init_script(INIT)
    async def boot(pg, reload=False):
        await (pg.reload(wait_until='domcontentloaded') if reload else pg.goto(url, wait_until='domcontentloaded'))
        await until(pg, '!!window.YallaApp', 15000)
        return await pg.evaluate("(document.querySelector('script[type=module][src*=\"index-\"]')||{}).getAttribute ? document.querySelector('script[type=module][src*=\"index-\"]').getAttribute('src') : null")
    async def probe(pg, v):
        await pg.evaluate(f"YallaApp.go('{v}',{{}})")
        await until(pg, "document.querySelector('main') && !document.querySelector('main[aria-busy=true]')", 6000)
        return await pg.evaluate("({route:document.body.dataset.view,busy:!!document.querySelector('main[aria-busy=true]'),retry:!!document.querySelector('[data-act=xLazyRetry]'),text:(document.querySelector('main')||{innerText:''}).innerText.slice(0,80)})")
    async def install(pg, target):
        active[0] = target
        n = await pg.evaluate('window.__cc')
        await pg.evaluate("navigator.serviceWorker.getRegistration().then(r=>r&&r.update()).then(()=>1,()=>1)")
        return await until(pg, f"window.__cc>{n} && navigator.serviceWorker.controller && navigator.serviceWorker.controller.state==='activated'", 30000)
    async def offline(v): wire[0] = not v; await ctx.set_offline(v)
    data = "JSON.stringify([YallaApp.state().itin,YallaApp.state().pins])"
    tag = base
    try:
        t1, t2 = await ctx.new_page(), await ctx.new_page()
        if os.environ.get('H6DBG'):
            for nm, pg in (('t1', t1), ('t2', t2)):
                pg.on('requestfailed', lambda r, nm=nm: print('FAILED', nm, r.url[-40:], r.failure))
                pg.on('response', lambda r, nm=nm: print('RESP', nm, r.url[-30:], r.status, r.from_service_worker) if ('arrival' in r.url or 'qibla' in r.url) else None)
                pg.on('console', lambda m, nm=nm: print('CONSOLE', nm, m.type, m.text[:200])); pg.on('pageerror', lambda e, nm=nm: print('PAGEERR', nm, str(e)[:300]))
        e_old = await boot(t1)
        await t1.evaluate("navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>1)")
        await until(t1, '!!navigator.serviceWorker.controller', 15000)
        await boot(t2)
        await t1.evaluate("caches.open('audit-unrelated').then(c=>c.put('marker',new Response('keep'))).then(()=>1)")
        before = await t1.evaluate(data)
        ok = await install(t1, 'head'); check(ok, f'[{tag}] candidate worker takes over')
        await until(t2, "navigator.serviceWorker.controller && navigator.serviceWorker.controller.state==='activated'", 10000)
        await offline(True)
        for pg, v, name in ((t1, 'arrival', 'tab 1'), (t2, 'qibla', 'tab 2')):
            r = await probe(pg, v)
            if os.environ.get('H6DBG') and r['busy']:
                await pg.wait_for_timeout(8000); print('LATER', name, await pg.evaluate("[document.body.dataset.view,(document.querySelector('main')||{}).outerHTML?.slice(0,300)]"))
                print('REQS', await pg.evaluate("performance.getEntriesByType('resource').filter(e=>/arrival|qibla|chunk/.test(e.name)).map(e=>[e.name.slice(-30),e.responseStatus,Math.round(e.duration)])"))
            check(r['route'] == v and not r['busy'] and not r['retry'] and r['text'].strip(), f'[{tag}] forward: old {name} opens unvisited {v} offline {r}')
        t3 = await ctx.new_page(); e_new = await boot(t3)
        check(e_new and e_new != e_old, f'[{tag}] forward: a new tab gets the candidate shell offline ({e_old} -> {e_new})')
        r = await probe(t3, 'arrival'); check(not r['busy'] and r['text'].strip(), f'[{tag}] forward: candidate opens arrival offline {r}')
        check(await t3.evaluate("caches.has('audit-unrelated')"), f'[{tag}] forward: unrelated cache kept')
        check(await t3.evaluate(data) == before, f'[{tag}] forward: visitor data kept')
        await offline(False)
        if not ONLY:
            keep = await ctx.new_page(); await boot(keep)            # candidate tab left open through the rollback
            ok = await install(t3, 'rb-' + base); check(ok, f'[{tag}] rollback worker takes over')
            await offline(True)
            r = await probe(keep, 'qibla')
            check(r['route'] == 'qibla' and not r['busy'] and r['text'].strip(), f'[{tag}] rollback: open candidate tab opens unvisited qibla offline {r}')
            e_rb = await boot(t3, reload=True)
            check(e_rb == e_old, f'[{tag}] rollback: reloaded tab gets the matching old app shell offline ({e_rb} want {e_old})')
            r = await probe(t3, 'arrival'); check(r['route'] == 'arrival' and not r['busy'] and r['text'].strip(), f'[{tag}] rollback: old shell opens unvisited arrival offline {r}')
            check(await t3.evaluate("caches.has('audit-unrelated')"), f'[{tag}] rollback: unrelated cache kept')
            check(await t3.evaluate(data) == before, f'[{tag}] rollback: visitor data kept')
            await offline(False)
    except Exception as e:
        FAILS.append(f'[{tag}] stopped: {type(e).__name__}: {str(e)[:160]}')
    finally:
        await ctx.close(); http.shutdown(); http.server_close()
async def main():
    for k, v in D.items():
        if ONLY and k.startswith('rb-'): continue
        if not Path(v, 'index.html').exists(): print(f'missing build {k}: {v}'); sys.exit(2)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for base in ('v83', 'a8b1dfb'): await scenario(b, base)
        await b.close()
    if FAILS:
        print('H6 REAL-WORKER CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('H6 real workers OK: v83 and a8b1dfb -> candidate with two old tabs (unvisited screens offline), new tab offline, rollback build (open candidate tab + matching old shell offline), unrelated cache and data kept')
asyncio.run(main())
