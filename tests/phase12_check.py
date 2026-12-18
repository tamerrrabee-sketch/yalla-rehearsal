"""Phase 12 browser checks: Discover band on Home and the four guide screens.
390 and 1280 px, English and Arabic, light and dark; axe-core; no page-wide horizontal scroll; cards open the right
screen; no Content Security Policy violations from the app. Run with the built app served on :8765."""
import asyncio, sys
from playwright.async_api import async_playwright

BASE = 'http://localhost:8765/'
AXE = open('web/node_modules/axe-core/axe.min.js').read()
FAILS = []; N = [0]
def check(ok, what):
    if not ok: FAILS.append(what)

CSP_SEEN = {}
async def axe(pg, what, seen):
    n = len(seen)
    [await pg.wait_for_timeout(100) for _ in range(30) if await pg.evaluate("!!document.getElementById('app') && document.getElementById('app').classList.contains('enter')")]  # enter-done: let the screen entrance finish
    await pg.evaluate(AXE)
    v = await pg.evaluate("axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}).then(r=>r.violations.map(v=>v.id+' '+v.nodes[0].target))")
    check(not v, f'axe {what}: {v}'); N[0] += 1
    await pg.wait_for_timeout(400); del seen[n:]   # axe-core adds its own <style>; not the app's

async def page(b, lang, width, theme='light'):
    ctx = await b.new_context(viewport={'width': width, 'height': 900})
    pg = await ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    csp = []; CSP_SEEN[id(pg)] = csp
    pg.on('console', lambda m: csp.append(m.text[5:]) if m.text.startswith('VIOL ') else None)
    # only violations raised by the app's own files count; test tools injected with evaluate() have no source file
    await pg.add_init_script("document.addEventListener('securitypolicyviolation',e=>{if(e.sourceFile)console.log('VIOL '+e.violatedDirective+' '+e.sourceFile+':'+e.lineNumber)})")
    await pg.route('**/config.js', lambda r: r.fulfill(body='window.YALLA_CONFIG={}', content_type='application/javascript'))
    await pg.add_init_script("localStorage.setItem('yalla-demo-v1', JSON.stringify({lang:'%s',theme:'%s',langChosen:true,onboarded:true,currency:'EUR',bookings:[],reports:[],visa:{},depart:{},care:{step:0,hospital:null},itin:[],profile:{name:'T',nationality:'DE',purpose:'ancient',who:'solo',budget:'mid',access:false,arrive:'',days:3,interests:['history']}})); sessionStorage.setItem('yalla-splash','1');" % (lang, theme))
    await pg.goto(BASE); await pg.wait_for_timeout(1200)
    return pg, errs, csp

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang, width, theme in [('en', 390, 'light'), ('ar', 390, 'light'), ('en', 1280, 'light'), ('en', 390, 'dark')]:
            tag = f'{lang} {width} {theme}'
            pg, errs, csp = await page(b, lang, width, theme)
            await pg.locator('[data-home-more] summary').click()
            check(await pg.locator('.dsc12c').count() == 8, f'{tag}: 8 discover cards')
            await pg.evaluate("document.querySelector('.dsc12').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(500)
            check(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'{tag}: home no horizontal scroll')
            await axe(pg, f'home {tag}', csp)
            if len(sys.argv) > 1: await pg.screenshot(path=f'{sys.argv[1]}/home-band-{lang}-{width}-{theme}.png')
            # a guide card opens its guide; a city card opens the city
            await pg.click('.dsc12c[data-id="reef"]'); await pg.wait_for_timeout(700)
            check(await pg.locator('.st12t').count() == 1, f'{tag}: reef card opens the guide')
            for sid in ['reef', 'siwa', 'cruise', 'dishes']:
                await pg.evaluate(f"YallaApp.go('story',{{id:'{sid}'}})"); await pg.wait_for_timeout(600)
                check(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'{tag}: {sid} no horizontal scroll')
                check(await pg.locator('.st12cr').count() == 1, f'{tag}: {sid} credit line')
                await axe(pg, f'{sid} {tag}', csp)
                if len(sys.argv) > 1: await pg.screenshot(path=f'{sys.argv[1]}/story-{sid}-{lang}-{width}-{theme}.png', full_page=True)
            await pg.evaluate("YallaApp.go('home',{})"); await pg.wait_for_timeout(500)
            await pg.locator('[data-home-more] summary').click()
            await pg.click('.dsc12c[data-id="alex"]'); await pg.wait_for_timeout(700)
            check(await pg.locator('.cd8h, .chero').count() == 1, f'{tag}: city card opens Alexandria')
            # keyboard: cards are focusable buttons with a visible focus style
            await pg.evaluate("YallaApp.go('home',{})"); await pg.wait_for_timeout(500)
            await pg.locator('[data-home-more] summary').click()
            await pg.focus('.dsc12c[data-id="siwa"]')
            check('3px' in await pg.evaluate("getComputedStyle(document.activeElement).outlineWidth"), f'{tag}: visible focus on card')
            check(not errs, f'{tag}: page errors {errs}')
            check(not csp, f'{tag}: CSP violations {csp[:2]}')
        await b.close()
    if FAILS:
        print('PHASE 12 CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print(f'Phase 12 checks OK (Discover band + 4 guides; 390/1280, Arabic, dark; axe-core 0 violations on {N[0]} checks; no CSP violations)')

asyncio.run(main())
