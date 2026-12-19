"""P2 navigation: Home → Explore → place adds browser history entries; Back/Forward move inside the app, the in-app
back button and browser Back agree, a finished onboarding is never re-entered by Back, and Back from the first screen
leaves the app as usual."""
import asyncio, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
async def view(pg): return await pg.evaluate("document.body.dataset.view")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = await ctx.new_page()
        await ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.rstrip('/')) or r.request.url.startswith('data:') else r.abort())
        await pg.goto('data:text/html,<title>before</title>start')
        await pg.add_init_script("sessionStorage.setItem('yalla-splash','1');if(!localStorage.getItem('yalla-demo-v1'))localStorage.setItem('yalla-demo-v1',JSON.stringify({lang:'en',langChosen:true,onboarded:true,itin:[[{id:'pyramids',time:'08:00'}]]}))")
        await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1200)
        check(await view(pg) == 'home', 'starts on Home')
        await pg.click('.nav [data-act=nav][data-v=explore]'); await pg.wait_for_timeout(900)
        check(await view(pg) == 'explore', 'Explore opened')
        card = pg.locator('main [data-act=place]').first
        if await card.count():
            await card.click(); await pg.wait_for_timeout(900)
        else: FAILS.append('no place card on Explore')
        check(await view(pg) == 'place', 'place opened')
        await pg.go_back(); await pg.wait_for_timeout(700)
        check(await view(pg) == 'explore', f'Back from place returns to Explore ({await view(pg)})')
        await pg.go_back(); await pg.wait_for_timeout(700)
        check(await view(pg) == 'home', f'Back again returns to Home ({await view(pg)})')
        await pg.go_forward(); await pg.wait_for_timeout(700)
        check(await view(pg) == 'explore', f'Forward returns to Explore ({await view(pg)})')
        await pg.go_forward(); await pg.wait_for_timeout(700)
        check(await view(pg) == 'place', f'Forward again returns to the place ({await view(pg)})')
        # the in-app back button goes through the same history
        await pg.click('.top [data-act=back]'); await pg.wait_for_timeout(700)
        check(await view(pg) == 'explore', f'in-app back returns to Explore ({await view(pg)})')
        await pg.go_forward(); await pg.wait_for_timeout(700)
        check(await view(pg) == 'place', f'Forward after in-app back reopens the place ({await view(pg)})')
        # onboarding finished: Back never returns into it
        await pg.evaluate("history.pushState({yh:1,prev:true,v:{name:'ob2',p:{}},s:[]},'');history.pushState({yh:2,prev:true,v:{name:'home',p:{}},s:[]},'')")
        await pg.go_back(); await pg.wait_for_timeout(600)
        check(await view(pg) == 'home', f'finished onboarding is not re-entered ({await view(pg)})')
        # Back from the first app entry leaves the app
        for _ in range(8):
            if 'before' in (await pg.title()): break
            await pg.go_back(); await pg.wait_for_timeout(400)
        check('before' in await pg.title(), 'Back from the first screen leaves the app')
        await b.close()
    if FAILS:
        print('HISTORY CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('History OK: Home → Explore → place Back/Forward, in-app back agrees, no return into onboarding, leaves at the start')
def _run():
    try: asyncio.run(main())
    except SystemExit: raise
    except Exception as e:
        print('CHECK FAILED (stopped early: %s: %s)' % (type(e).__name__, str(e).splitlines()[0][:160])); [print(' -', f) for f in FAILS]; sys.exit(1)
_run()
