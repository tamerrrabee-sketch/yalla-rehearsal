"""P2 language packs: a slow pack shows 'Loading', then switches; a failing pack changes nothing and says so; the
latest choice wins when two packs are loading; a stored language whose pack fails at start shows English honestly
(page language 'en'), keeps the choice, and switches back when the pack loads."""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
async def page(b, lang, rule):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = await ctx.new_page()
    async def route(r):
        u = r.request.url
        if '/lang/' in u:
            act = rule(u)
            if act == 'fail': return await r.fulfill(status=503, body='down')
            if isinstance(act, (int, float)): await asyncio.sleep(act)
        if u.startswith(BASE.rstrip('/')): return await r.continue_()
        return await r.abort()
    await ctx.route('**/*', route)
    await pg.add_init_script("sessionStorage.setItem('yalla-splash','1');if(!localStorage.getItem('yalla-demo-v1'))localStorage.setItem('yalla-demo-v1',JSON.stringify({lang:%s,langChosen:true,onboarded:true,itin:[[{id:'pyramids',time:'08:00'}]]}));"
                             "window.__toasts=[];new MutationObserver(m=>m.forEach(x=>x.addedNodes.forEach(n=>{if(n.nodeType===1&&/toast/.test(n.className))__toasts.push(n.textContent)}))).observe(document,{childList:true,subtree:true})" % json.dumps(lang))
    await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1500)
    return ctx, pg
async def pick(pg, l):
    await pg.click('.top .lang, .lang'); await pg.wait_for_timeout(200); await pg.click(f'[data-act="pickLang"][data-l="{l}"]')
async def state(pg): return await pg.evaluate("[YallaApp.state().lang, document.documentElement.lang, YallaApp.state().langPref||null]")
async def toasts(pg): return ' | '.join(await pg.evaluate("__toasts"))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # 1 slow pack
        ctx, pg = await page(b, 'en', lambda u: 2.0 if '/fr' in u else None)
        await pick(pg, 'fr'); await pg.wait_for_timeout(900)
        check('Loading Français' in await toasts(pg) and (await state(pg))[0] == 'en', 'slow pack: Loading shown, not switched yet')
        await pg.wait_for_timeout(2500)
        check((await state(pg))[:2] == ['fr', 'fr'], f'slow pack: switched when loaded {await state(pg)}')
        await ctx.close()
        # 2 failing pack: nothing changes
        ctx, pg = await page(b, 'en', lambda u: 'fail' if '/de' in u else None)
        await pick(pg, 'de'); await pg.wait_for_timeout(1200)
        check((await state(pg))[:2] == ['en', 'en'] and 'Deutsch could not load. Nothing changed' in await toasts(pg), f'failing pack: unchanged and said ({await toasts(pg)!r})')
        await ctx.close()
        # 3 latest choice wins
        ctx, pg = await page(b, 'en', lambda u: 2.0 if '/fr' in u else None)
        await pick(pg, 'fr'); await pg.wait_for_timeout(200); await pick(pg, 'ru'); await pg.wait_for_timeout(3500)
        check((await state(pg))[:2] == ['ru', 'ru'], f'latest choice wins {await state(pg)}')
        await ctx.close()
        # 4 stored language, pack fails at start: honest English, choice kept, switches back when it loads
        down = {'v': True}
        ctx, pg = await page(b, 'ru', lambda u: 'fail' if ('/ru' in u and down['v']) else None)
        st = await state(pg)
        check(st == ['en', 'en', 'ru'] and 'Русский could not load' in await toasts(pg), f'start failure: English shown honestly, choice kept {st} {await toasts(pg)!r}')
        down['v'] = False
        await pg.evaluate("window.dispatchEvent(new Event('online'))"); await pg.wait_for_timeout(1500)
        check((await state(pg)) == ['ru', 'ru', None], f'switches back to the chosen language when it loads {await state(pg)}')
        await ctx.close(); await b.close()
    if FAILS:
        print('LANGUAGE PACK CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('Language packs OK: slow (Loading, then switch), failing (unchanged, said), latest wins, start failure honest and recovers')
def _run():
    try: asyncio.run(main())
    except SystemExit: raise
    except Exception as e:
        print('CHECK FAILED (stopped early: %s: %s)' % (type(e).__name__, str(e).splitlines()[0][:160])); [print(' -', f) for f in FAILS]; sys.exit(1)
_run()
