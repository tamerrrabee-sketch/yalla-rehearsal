"""H6 regression (browser): "Ready for offline" only when Cache Storage holds the files; without a worker it says it is
not available; a partial save says so; a screen file that fails to load leaves Loading for Try again / Reload, and
Try again recovers. Worker lifecycle (update, two tabs, rollback) is covered by tests/repair_h6_sw_sim.mjs."""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
FAILS = []
HELD = []
TIMES = []   # seconds each offline save took to give its result
def check(ok, msg):
    if not ok: FAILS.append(msg)
STATE = ("sessionStorage.setItem('yalla-splash','1');if(!localStorage.getItem('yalla-demo-v1'))localStorage.setItem('yalla-demo-v1', JSON.stringify({lang:'en',langChosen:true,onboarded:true,"
         "itin:[[{id:'pyramids',time:'08:00'}]],profile:{name:'T',nationality:'DE',purpose:'ancient',who:'solo',budget:'mid',access:false,arrive:'',days:3,interests:['history']}}))")
async def page(b, sw, block=(), hold=(), pre=''):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='allow' if sw else 'block'); pg = await ctx.new_page()
    if os.environ.get('H6_CPU_THROTTLE'):   # simulate a slower runner (Chromium CPU throttling)
        cdp = await ctx.new_cdp_session(pg); await cdp.send('Emulation.setCPUThrottlingRate', {'rate': float(os.environ['H6_CPU_THROTTLE'])})
    async def route(r):
        u = r.request.url
        if u.endswith('/config.js'): return await r.fulfill(body='window.YALLA_CONFIG={}', content_type='application/javascript')
        if any(x in u for x in block): return await r.abort()
        if any(x in u for x in hold): HELD.append(r); return   # never answered
        if u.startswith(BASE.rstrip('/')): return await r.continue_()
        return await r.abort()
    await ctx.route('**/*', route)
    await pg.add_init_script(STATE + pre)
    await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(800)
    return ctx, pg
async def offline_save(pg, wait=7000):
    await pg.evaluate("window.__toasts=[];new MutationObserver(m=>m.forEach(x=>x.addedNodes.forEach(n=>{if(n.nodeType===1&&/toast/.test(n.className))__toasts.push(n.innerText)}))).observe(document.body,{childList:true,subtree:true});"
                      "document.body.insertAdjacentHTML('beforeend','<button data-act=\"xOffline\" id=\"t-off\">save</button>')")
    await pg.click('#t-off')
    # retest 2: wait for the result message itself (bounded), not a fixed time: a slower machine may need longer than
    # the old 6-7 s observation. The bound is the product's own: download deadline + an 8 s readiness wait + margin.
    bound = max(wait, 45000); t0 = asyncio.get_event_loop().time()
    while (asyncio.get_event_loop().time() - t0) * 1000 < bound:
        ts = await pg.evaluate("__toasts")
        if any('Loading' not in x for x in ts): break
        await pg.wait_for_timeout(200)
    TIMES.append(round(asyncio.get_event_loop().time() - t0, 1))
    return ' | '.join(await pg.evaluate("__toasts"))
async def controlled(pg):
    for _ in range(40):
        if await pg.evaluate("!!(navigator.serviceWorker && navigator.serviceWorker.controller)"): return True
        await pg.wait_for_timeout(250)
    return False
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # 1 no worker: never "Ready"
        ctx, pg = await page(b, False)
        t = await offline_save(pg, 2500)
        check('Ready for offline' not in t and 'not available here' in t, f'no worker: not reported as saved ({t!r})')
        await ctx.close()
        # 2 worker in control: Ready, and the files are really in Cache Storage
        ctx, pg = await page(b, True)
        if await controlled(pg):
            t = await offline_save(pg)
            held = await pg.evaluate("caches.match(new URL('icons/og.jpg',location.href).href).then(Boolean)")
            check('Ready for offline' in t and held, f'worker: ready and files held ({t!r}, og.jpg held={held})')
        else: FAILS.append('worker never took control')
        await ctx.close()
        # 3 partial: two files cannot be fetched
        ctx, pg = await page(b, True, block=('icons/og.jpg', 'icons/qr.png'), pre=';window.__yOffMs=3000')   # a blocked request that hangs instead of failing ends at this deadline
        if await controlled(pg):
            t = await offline_save(pg)
            check('Ready for offline' not in t and 'Tap again to finish' in t, f'partial save says so ({t!r})')
        else: FAILS.append('worker never took control (partial)')
        await ctx.close()
        # 4 a screen file that does not load: no endless Loading; Try again recovers
        dist = pathlib.Path(os.environ.get('DIST', pathlib.Path(__file__).resolve().parent.parent / 'web' / 'dist'))
        chunk = next((f.name for f in dist.glob('trips-*.js')), 'trips-')
        ctx, pg = await page(b, False, block=(chunk,))
        await pg.evaluate("YallaApp.go('trips')"); await pg.wait_for_timeout(1500)
        t = await pg.evaluate("document.querySelector('main') ? document.querySelector('main').innerText : ''")
        busy = await pg.evaluate("!!document.querySelector('main[aria-busy=true]')")
        check(not busy and 'did not open' in (await pg.evaluate("document.body.innerText")), f'failed screen leaves Loading ({t[:100]!r}, busy={busy})')
        if await pg.locator('[data-act=xLazyRetry]').count():
            await ctx.unroute('**/*')
            async def ok(r):
                u = r.request.url
                if u.endswith('/config.js'): return await r.fulfill(body='window.YALLA_CONFIG={}', content_type='application/javascript')
                return await (r.continue_() if u.startswith(BASE.rstrip('/')) else r.abort())
            await ctx.route('**/*', ok)
            await pg.click('[data-act=xLazyRetry]'); await pg.wait_for_timeout(1500)
            check('did not open' not in await pg.evaluate("document.body.innerText") and await pg.evaluate("document.body.dataset.view") == 'trips', 'Try again opens the screen')
            check(await pg.locator('[data-act=xLazyReload]').count() == 0, 'error state gone after recovery')
        else: FAILS.append('missing control [data-act=xLazyRetry]')
        await ctx.close()
        # 5 (retest) readiness is asked of the serving worker: files that sit only in an unrelated cache do not count
        ctx, pg = await page(b, True, block=('icons/og.jpg', 'icons/qr.png'), pre=';window.__yOffMs=3000')   # a blocked request that hangs instead of failing ends at this deadline
        if await controlled(pg):
            await pg.evaluate("caches.open('someone-else').then(c=>Promise.all(['icons/og.jpg','icons/qr.png'].map(f=>c.put(new URL(f,location.href).href,new Response('x'))))).then(()=>1)")
            t = await offline_save(pg)
            check('Ready for offline' not in t and 'Tap again to finish' in t, f'files only in an unrelated cache do not make it Ready ({t!r})')
        else: FAILS.append('worker never took control (unrelated cache)')
        await ctx.close()
        # 6 (retest) a download that never answers: the result comes after the deadline and the button works again
        ctx, pg = await page(b, True, hold=('icons/og.jpg',), pre=';window.__yOffMs=1500')
        if await controlled(pg):
            t = await offline_save(pg, 6000)
            check('Tap again to finish' in t and 'Ready for offline' not in t, f'hung download ends as partial after the deadline ({t!r})')
            await pg.evaluate("window.__toasts=[]"); await pg.click('#t-off')
            for _ in range(100):
                if await pg.evaluate("__toasts.length"): break
                await pg.wait_for_timeout(200)
            check(len(await pg.evaluate("__toasts")) > 0, 'the button works again after a hung download')
        else: FAILS.append('worker never took control (hung download)')
        await ctx.close()
        # 7 (retest) a screen file that never answers: Try again / Reload after the deadline, and Try again recovers
        dist = pathlib.Path(os.environ.get('DIST', pathlib.Path(__file__).resolve().parent.parent / 'web' / 'dist'))
        chunk = next((f.name for f in dist.glob('qibla-*.js')), 'qibla-')
        ctx, pg = await page(b, False, hold=(chunk,), pre=';window.__yLazyMs=1500')
        await pg.evaluate("YallaApp.go('qibla')"); await pg.wait_for_timeout(2500)
        check(await pg.locator('[data-act=xLazyRetry]').count() == 1 and not await pg.evaluate("!!document.querySelector('main[aria-busy=true]')"), 'hung screen file: retry offered after the deadline')
        for r in HELD:
            try: await r.continue_()
            except Exception: pass
        HELD.clear()
        await pg.wait_for_timeout(800)
        if await pg.locator('[data-act=xLazyRetry]').count(): await pg.click('[data-act=xLazyRetry]'); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("document.body.dataset.view") == 'qibla' and not await pg.locator('[data-act=xLazyRetry]').count(), 'the screen opens once its file arrives')
        await ctx.close(); await b.close()
    if FAILS:
        print('H6 CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('H6 browser checks OK (no worker: not available; worker: ready only when held; partial; failed screen file: retry/reload, recovery); result times s:', TIMES)
def _run():
    try: asyncio.run(main())
    except SystemExit: raise
    except Exception as e:
        print('CHECK FAILED (stopped early: %s: %s)' % (type(e).__name__, str(e).splitlines()[0][:160])); [print(' -', f) for f in FAILS]; sys.exit(1)
_run()
