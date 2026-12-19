"""P2 Travel Tools correctness: Split rejects bad bills and people counts; live rates are only used when plausible and
an amount of 0 stays 0; Qibla follows the location fix and labels the Cairo fallback; Getting around keeps the chosen
pair; Save hotel never saves a stale position."""
import asyncio, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
async def page(b, **kw):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', **kw); pg = await ctx.new_page()
    await ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.rstrip('/')) else r.abort())
    await pg.add_init_script("sessionStorage.setItem('yalla-splash','1');localStorage.setItem('yalla-demo-v1',JSON.stringify({lang:'en',langChosen:true,onboarded:true,itin:[[{id:'pyramids',time:'08:00'}]]}));"
                             "window.__toasts=[];new MutationObserver(m=>m.forEach(x=>x.addedNodes.forEach(n=>{if(n.nodeType===1&&/toast/.test(n.className))__toasts.push(n.textContent)}))).observe(document,{childList:true,subtree:true})")
    await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1200)
    return ctx, pg
async def go(pg, v): await pg.evaluate(f"YallaApp.go('{v}')"); await pg.wait_for_timeout(700)
async def txt(pg, sel): return await pg.evaluate(f"(document.querySelector({sel!r})||{{}}).textContent||''")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx, pg = await page(b)
        # Split
        await go(pg, 'split')
        await pg.fill('#sp-total', '-50'); await pg.wait_for_timeout(150)
        check('above 0' in await txt(pg, '#sp-msg') and (await txt(pg, '#sp-out')).strip() == '—', 'split: negative bill refused')
        await pg.fill('#sp-total', '300'); await pg.fill('#sp-n', '2.5'); await pg.wait_for_timeout(150)
        check('whole number' in await txt(pg, '#sp-msg') and (await txt(pg, '#sp-out')).strip() == '—', 'split: fractional people refused')
        await pg.fill('#sp-n', '3'); await pg.select_option('#sp-tip', '0'); await pg.wait_for_timeout(150)
        out = await txt(pg, '#sp-out'); check('100' in out and not (await txt(pg, '#sp-msg')), f'split: 300 / 3 = 100 ({out!r})')
        # Rates
        n = await pg.evaluate("YallaApp.setRates({USD:0,EUR:-1,GBP:'x',SAR:999,AED:NaN})")
        check(n == 0, f'implausible live rates ignored ({n})')
        await go(pg, 'rates'); await pg.fill('#cv-amt', '0'); await pg.wait_for_timeout(150); await pg.evaluate("YallaApp.render()"); await pg.wait_for_timeout(200)
        check(await pg.input_value('#cv-amt') == '0', f'amount 0 stays 0 after a redraw ({await pg.input_value("#cv-amt")})')
        # Getting around keeps the pair
        await go(pg, 'move'); await pg.select_option('#r-from', 'airport'); await pg.select_option('#r-to', 'khan')
        await pg.click('[data-act=searchRides]'); await pg.wait_for_timeout(2500)
        pair = await pg.evaluate("[document.getElementById('r-from').value, document.getElementById('r-to').value]")
        check(pair == ['airport', 'khan'], f'Getting around keeps the chosen pair {pair}')
        await ctx.close()
        # Qibla: Cairo fallback labelled, then follows the fix (London)
        ctx, pg = await page(b, geolocation={'latitude': 51.5072, 'longitude': -0.1276}, permissions=['geolocation'])
        await go(pg, 'qibla')
        before = await txt(pg, 'main .b'); check('from Cairo' in await pg.evaluate("document.querySelector('main').innerText"), 'Qibla: Cairo fallback labelled')
        await pg.click('[data-act=xQibla]'); await pg.wait_for_timeout(1500)
        after = await txt(pg, 'main .b')
        check(after != before and 'from Cairo' not in await pg.evaluate("document.querySelector('main').innerText"), f'Qibla follows the location fix ({before!r} → {after!r})')
        # Save hotel: a fix is known, then location becomes unavailable → nothing saved
        await ctx.clear_permissions(); await go(pg, 'hotelloc')
        if await pg.locator('[data-act=xHotelSave]').count():
            await pg.click('[data-act=xHotelSave]'); await pg.wait_for_timeout(1500)
            check(await pg.evaluate("YallaApp.state().hotelPos") is None and 'nothing was saved' in ' '.join(await pg.evaluate("__toasts")), 'Save hotel: no stale position saved')
        else: FAILS.append('missing control [data-act=xHotelSave]')
        await ctx.close(); await b.close()
    if FAILS:
        print('TOOLS CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('Travel Tools OK: split validation, plausible rates, 0 kept, Getting around pair kept, Qibla fix + fallback label, no stale hotel position')
def _run():
    try: asyncio.run(main())
    except SystemExit: raise
    except Exception as e:
        print('CHECK FAILED (stopped early: %s: %s)' % (type(e).__name__, str(e).splitlines()[0][:160])); [print(' -', f) for f in FAILS]; sys.exit(1)
_run()
