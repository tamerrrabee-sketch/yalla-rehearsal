"""Phase 3 step 6: checks for lazily loaded screens on the Vite build (web/dist served on BASE, default 8765).

1. Slow chunk: a lazy screen opened before its chunk has arrived shows the page shell with "Loading…" (accessible:
   axe-core 0 violations), then renders the real screen by itself once the chunk is in, and later visits are instant.
2. Offline: after one online visit (service worker installed), every lazy screen opens with the network off.

  python3 tests/lazy_check.py
"""
import asyncio, json, os, pathlib, re, sys
from playwright.async_api import async_playwright
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from smoke import VIEWS  # screen list with arguments

BASE = os.environ.get('BASE', 'http://localhost:8765/')
ROOT = pathlib.Path(__file__).resolve().parent.parent
AXE = (ROOT / 'web' / 'node_modules' / 'axe-core' / 'axe.min.js').read_text()


def lazy_screens():
    js = (ROOT / 'web' / 'src' / 'legacy' / 'app.js').read_text()
    return re.findall(r"V\.(\w+)=__lazyView\('\1'", js)


async def fresh(b, offline_ok=False, gate=None):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='allow' if offline_ok else 'block')
    host = BASE.rstrip('/')
    async def route(r):
        u = r.request.url
        if u.endswith('/config.js'):
            return await r.fulfill(body='window.YALLA_CONFIG={}', content_type='application/javascript')
        if gate is not None and re.search(r'/bargain-[\w-]+\.js$', u):
            await gate.wait()
        if u.startswith(host) or 'fonts.g' in u:
            return await r.continue_()
        return await r.abort()
    if not offline_ok: await ctx.route('**/*', route)  # (routing would bypass the service worker under test)
    await ctx.add_init_script("sessionStorage.setItem('yalla-splash','1');")
    pg = await ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    return ctx, pg, errors


async def main():
    names = lazy_screens()
    problems = []
    if len(names) < 30: problems.append(f'only {len(names)} lazy screens found')
    async with async_playwright() as p:
        chrome = pathlib.Path('/usr/bin/google-chrome')
        kwargs = {'executable_path': str(chrome), 'args': ['--no-sandbox']} if chrome.exists() and not os.environ.get('CI') else {}
        b = await p.chromium.launch(**kwargs)
        # 1. slow chunk
        gate = asyncio.Event()
        ctx, pg, errors = await fresh(b, gate=gate)
        await pg.goto(BASE, wait_until='load')
        await pg.evaluate("YallaApp.go('bargain')"); await pg.wait_for_timeout(300)
        html = await pg.inner_html('#app')
        if 'aria-busy="true"' not in html or await pg.evaluate("YallaApp.t('loading')") not in html: problems.append('no Loading shell while chunk is slow')
        await pg.evaluate(AXE)  # (an injected inline <script> would be refused by the CSP)
        res = await pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice']}).then(r=>r.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]))")
        if res: problems.append(f'axe on Loading shell: {res}')
        gate.set(); await pg.locator('#bg-ask').wait_for(timeout=5000)
        if 'bg-ask' not in await pg.inner_html('#app'): problems.append('screen did not render after its chunk arrived')
        await pg.evaluate("YallaApp.go('home')"); await pg.evaluate("YallaApp.go('bargain')")
        if 'bg-ask' not in await pg.inner_html('#app'): problems.append('second visit not instant')
        if errors: problems.append(f'page errors: {errors}')
        await ctx.close()
        # 2. offline after one visit
        ctx, pg, errors = await fresh(b, offline_ok=True)
        await pg.goto(BASE, wait_until='domcontentloaded')
        await pg.evaluate("navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>1)")
        await pg.wait_for_function('() => !!navigator.serviceWorker.controller')
        await ctx.set_offline(True)
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_function('() => !!window.YallaApp')
        args = {}
        for v in VIEWS:
            n, a = (v if isinstance(v, list) else [v, {}]); args.setdefault(n, a)
        bad = []
        for n in [n for n in names if n in args]:
            # open each screen before the idle prefetch could matter: the chunk must come from the SW cache
            await pg.evaluate(f"YallaApp.go({json.dumps(n)},{json.dumps(args[n])})")
            try:
                await pg.locator('main[aria-busy="true"]').wait_for(state='detached', timeout=3500)
            except Exception:
                bad.append(n)
        if bad: problems.append(f'offline, still Loading: {bad}')
        opened = len([n for n in names if n in args])
        # screens that need booking state (checkout, confirmed) are not opened directly: check every chunk is cached
        chunks = sorted(set(re.findall(r'"([\w-]+-[\w-]{8}\.js)"', (ROOT / 'web' / 'dist' / 'sw.js').read_text())))
        missing = await pg.evaluate("names=>Promise.all(names.map(n=>caches.match(n).then(r=>r?null:n))).then(a=>a.filter(Boolean))", chunks)
        if len(chunks) < len(names): problems.append(f'sw.js lists {len(chunks)} chunks for {len(names)} lazy screens')
        if missing: problems.append(f'not in offline cache: {missing}')
        # js/cloud.js (unchanged) imports supabase-js from esm.sh; offline that import fails by design (cloud sync off)
        errors = [e for e in errors if 'esm.sh/@supabase' not in e]
        if errors: problems.append(f'offline page errors: {errors[:3]}')
        await ctx.close(); await b.close()
    globals().update(opened=opened, chunks=chunks)
    if problems:
        print('\n'.join(problems)); return 1
    print(f'Lazy screens OK: {len(names)} screens load on first use; Loading shell accessible; offline after one visit: {opened} opened, {len(chunks)} chunks cached.')
    return 0

sys.exit(asyncio.run(main()))
