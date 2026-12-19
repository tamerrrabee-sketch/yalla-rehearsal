"""H6 follow-up: a lazy screen opened while the app is still starting (deep links such as #fill-passport or a shared
plan) must open, not show "Try again" because the screen-file deadline was read before it was set."""
import asyncio, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
SEED = "sessionStorage.setItem('yalla-splash','1');localStorage.setItem('yalla-demo-v1', JSON.stringify({lang:'en',langChosen:true,onboarded:true,currency:'EGP',itin:[[]],bookings:[],reports:[],profile:{name:'',days:3,purpose:'ancient',who:'solo',budget:'mid',interests:['history']}}))"
async def main():
    fails = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for hash_, want, sel in (('#fill-passport=Test', 'citypass', '[data-act=cpFill]'),):
            pg = await b.new_page(); await pg.add_init_script(SEED)
            await pg.goto(BASE + hash_, wait_until='load'); await pg.wait_for_timeout(1500)
            v = await pg.evaluate("document.body.dataset.view")
            ok = v == want and await pg.locator(sel).count() == 1 and await pg.locator('[data-act=xLazyRetry]').count() == 0
            if not ok: fails.append(f'{hash_}: screen {v!r} did not open at startup')
            await pg.close()
        await b.close()
    if fails: print('H6 STARTUP CHECK FAILED:'); [print(' -', f) for f in fails]; sys.exit(1)
    print('H6 startup OK: lazy screens opened by a deep link during startup open normally')
asyncio.run(main())
