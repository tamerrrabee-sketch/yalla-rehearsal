# Diagnostic only: exercises settle_entrance() from tests/phase10_check.py (the real function, loaded without
# running the suite) on the Philae screen: (1) normal fade -> 'ok'; (2) the same fade restarted at 10 s -> clear timeout message.
import asyncio, sys
src = open('tests/phase10_check.py').read().replace('asyncio.run(main())', '')
ns = {'__name__': 'phase10_selftest'}; exec(compile(src, 'tests/phase10_check.py', 'exec'), ns)
from playwright.async_api import async_playwright
async def run():
    out = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page()
        await pg.route('**/config.js', lambda r: r.fulfill(body='window.YALLA_CONFIG={}', content_type='application/javascript'))
        await pg.goto(ns['BASE']); await pg.wait_for_timeout(900)
        await pg.evaluate("YallaApp.go('place',{id:'philae'})")
        running = await pg.evaluate("document.querySelector('main').getAnimations().filter(a=>a.animationName==='yIn').length")
        ns['FAILS'].clear(); ok = await ns['settle_entrance'](pg, 'normal fade')
        rest = await pg.evaluate("document.querySelector('main').getAnimations().filter(a=>a.animationName==='yIn' && a.playState!=='finished').length")
        out.append((f'normal fade settles (fades on <main> before: {running}, after: {rest})', ok and not ns['FAILS'] and rest == 0, list(ns['FAILS'])))
        # Restart the same CSS fade on the current <main>, 10 s long (CSSOM, allowed by the CSP; no navigation race).
        await pg.wait_for_timeout(1500)  # let the screen finish any late re-render first
        before = await pg.evaluate("(window.__m = document.querySelector('main'), 1)")
        slowed = await pg.evaluate("(() => { const m = document.querySelector('main'); m.style.animation = 'none'; void m.offsetWidth; m.style.animation = ''; m.style.animationDuration = '10s'; return m.getAnimations().filter(a => a.animationName === 'yIn' && a.playState === 'running').length; })()")
        print('slowed fades running:', slowed)
        ns['FAILS'].clear(); ok = await ns['settle_entrance'](pg, 'forced 10 s fade')
        print('same <main> after:', await pg.evaluate("document.querySelector('main') === window.__m"))
        out.append(('forced 10 s fade times out with a clear message', (not ok) and bool(ns['FAILS']), list(ns['FAILS'])))
        await b.close()
    bad = 0
    for name, passed, fails in out:
        print(('PASS ' if passed else 'FAIL ') + name, fails); bad += not passed
    sys.exit(1 if bad else 0)
asyncio.run(run())
