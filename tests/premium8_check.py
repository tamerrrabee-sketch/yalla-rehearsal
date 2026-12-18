"""Phase 8 premium design checks: Home, Explore and the Luxor destination page at 360/390/820/1366/1600 px,
English and Arabic, light and dark: no horizontal scroll, no page errors, axe (WCAG A/AA) clean, and the new
interactions work (travel themes filter real places, gallery buttons, section tabs, desktop side menu and top bar)."""
import asyncio, glob, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
AXE = open((glob.glob('web/node_modules/axe-core/axe.min.js') + glob.glob('node_modules/axe-core/axe.min.js'))[0]).read()
FAILS, N = [], [0]
def check(ok, msg):
    if not ok: FAILS.append(msg)
STATE = "sessionStorage.setItem('yalla-splash','1');localStorage.setItem('yalla-demo-v1', JSON.stringify({lang:'%s',theme:'%s',langChosen:true,onboarded:true,currency:'EUR',bookings:[],reports:[],visa:{},depart:{},care:{step:0,hospital:null},itin:[[{id:'pyramids',time:'08:00'}]],profile:{name:'Test',nationality:'DE',purpose:'ancient',who:'solo',budget:'mid',access:false,arrive:'',days:3,interests:['history']}}))"
SCREENS = [('home', '{}'), ('explore', '{}'), ('city', "{id:'luxor'}")]
async def settle(pg):
    for _ in range(30):
        if not await pg.evaluate("!!document.getElementById('app') && document.getElementById('app').classList.contains('enter')"): break
        await pg.wait_for_timeout(100)
async def axe(pg, tag):
    await settle(pg)
    if not await pg.evaluate('!!window.axe'): await pg.evaluate(AXE)
    v = await pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}).then(r=>r.violations.map(v=>v.id+' x'+v.nodes.length+' '+v.nodes[0].target.join(' ')))")
    N[0] += 1
    check(not v, f'{tag}: axe {v}')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w, lang, theme in [(360, 'en', 'light'), (390, 'ar', 'light'), (820, 'en', 'dark'), (1366, 'en', 'light'), (1366, 'ar', 'dark'), (1600, 'en', 'light')]:
            ctx = await b.new_context(viewport={'width': w, 'height': 900}); pg = await ctx.new_page()
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script(STATE % (lang, theme))
            await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1200)
            for v, q in SCREENS:
                tag = f'{v} {w} {lang} {theme}'
                await pg.evaluate(f"YallaApp.go('{v}',{q})"); await pg.wait_for_timeout(1400)
                check(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'{tag}: horizontal scroll')
                await axe(pg, tag)
            desk = w >= 1024
            check(await pg.evaluate("getComputedStyle(document.querySelector('.dbar')).display") == ('flex' if desk else 'none'), f'{w}: top bar visibility')
            check(await pg.evaluate("getComputedStyle(document.querySelector('.nav .nav-word')).display") == ('flex' if desk else 'none'), f'{w}: side-menu wordmark visibility')
            check(not errs, f'{w} {lang}: errors {errs}')
            await ctx.close()
        # interactions (390, en)
        ctx = await b.new_context(viewport={'width': 1366, 'height': 900}); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script(STATE % ('en', 'light'))
        await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1200)
        await pg.locator('[data-home-more] summary').click()
        await pg.click('.th8t[data-id=history]'); await pg.wait_for_timeout(900)
        st = await pg.evaluate("[document.body.dataset.view, document.querySelectorAll('.pgrid .pcard, .pgrid > *').length, !!document.querySelector('.ex8th')]")
        check(st[0] == 'explore' and st[1] == 12 and st[2], f'theme Historical sites shows its 12 real places {st}')
        await pg.click('.th8t[data-id=more]'); await pg.wait_for_timeout(900)
        check(await pg.evaluate("document.body.dataset.view") == 'tools', 'More to do opens Travel tools')
        await pg.evaluate("YallaApp.go('city',{id:'luxor'})"); await pg.wait_for_timeout(1400)
        n = await pg.evaluate("document.querySelector('.cd8gn').textContent")
        await pg.click('.cd8gb[data-id="1"]'); await pg.wait_for_timeout(900)
        n2 = await pg.evaluate("document.querySelector('.cd8gn').textContent")
        check(n.startswith('1 /') and n2.startswith('2 /'), f'gallery next: {n} -> {n2}')
        await pg.click('.cd8tabs [data-id=tips]'); await pg.wait_for_timeout(900)
        check(await pg.evaluate("document.getElementById('cd8-tips').getBoundingClientRect().top < 300"), 'Travel tips tab scrolls to tips')
        check(await pg.evaluate("[...document.querySelectorAll('.cd8more .dc8c')].every(b=>b.dataset.id!=='luxor')"), 'Luxor not in its own More destinations')
        await pg.click('.dbar .davatar'); await pg.wait_for_timeout(800)
        check(await pg.evaluate("document.body.dataset.view") == 'settings', 'profile button opens settings')
        check(not errs, f'interactions: errors {errs}')
        await b.close()
    print(f'premium8: {N[0]} axe checks')
    if FAILS: print('PREMIUM 8 CHECK FAILED:'); [print(' -', f) for f in FAILS[:40]]; sys.exit(1)
    print('premium8: ALL CHECKS PASSED (Home, Explore, Luxor at 360/390/820/1366/1600, en/ar, light/dark)')
asyncio.run(main())
