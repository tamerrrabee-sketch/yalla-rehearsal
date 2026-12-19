"""Retest H3 (visitor side): the SOS panel and every recording outcome are shown in the selected language for all six
languages (no English fallback), opening the panel sends nothing, and the stored SOS carries the selected language.
Outcomes: pending, recorded with location, recorded without location, offline (not recorded), sign-in unavailable
(not recorded), uncertain failure (unverified). Fake Supabase in the page; nothing leaves the machine."""
import asyncio, json, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = os.environ.get('BASE', 'http://localhost:8765/')
FAKE = (ROOT / 'tests' / 'fake_supabase_visitor.js').read_text()
KEYS = ['sosTools', 'sosToolsD', 'sosRecording', 'sosRecordedWithLocation', 'sosRecordedNoLocation', 'sosNotRecorded', 'sosUnverified']
T = json.loads((ROOT / 'web/src/data/T.json').read_text())
TXT = {'en': T['en'], 'ar': T['ar']}
for l in ('fr', 'de', 'ru', 'zh'): TXT[l] = json.loads((ROOT / f'lang/{l}.json').read_text())['t']
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
A = {'id': 'u-a', 'email': 'a@example.test', 'is_anonymous': False}
async def page(b, lang, fake, geo):
    kw = {'geolocation': {'latitude': 25.7, 'longitude': 32.6}, 'permissions': ['geolocation']} if geo else {}
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block', **kw); pg = await ctx.new_page()
    async def route(r):
        u = r.request.url
        if u.endswith('/config.js'): return await r.fulfill(body='window.YALLA_CONFIG={supabaseUrl:"https://fixture.invalid",supabaseAnonKey:"fixture-key"}', content_type='application/javascript')
        if u.startswith('https://esm.sh/@supabase/supabase-js'): return await r.fulfill(body=FAKE, content_type='application/javascript')
        if u.startswith(BASE.rstrip('/')): return await r.continue_()
        return await r.abort()
    await ctx.route('**/*', route)
    await pg.add_init_script('window.__fake=' + json.dumps(fake) + ";sessionStorage.setItem('yalla-splash','1');localStorage.setItem('yalla-demo-v1',JSON.stringify({lang:%s,langChosen:true,onboarded:true,itin:[[{id:'pyramids',time:'08:00'}]]}))" % json.dumps(lang))
    await pg.goto(BASE, wait_until='load')
    for _ in range(60):
        if await pg.evaluate('!!(window.YC && YC.ready)'): break
        await pg.wait_for_timeout(250)
    return ctx, pg
async def panel(pg):
    if await pg.locator('#sos').count(): await pg.focus('#sos'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)   # keyboard opens the panel
    return await pg.locator('#sos-dialog').count() > 0
async def status(pg): return (await pg.inner_text('#sos-d')).strip()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang in ('en', 'ar', 'fr', 'de', 'ru', 'zh'):
            W = TXT[lang]
            for k in KEYS:
                check(k in W and (lang == 'en' or W[k] != TXT['en'][k]), f'{lang}: {k} translated')
            # opening sends nothing; pending; recorded with location; stored language
            ctx, pg = await page(b, lang, {'user': A}, True)
            if not await panel(pg): FAILS.append(f'{lang}: SOS panel did not open'); await ctx.close(); continue
            check((await pg.inner_text('#sos-h')).strip() == W['sosTools'] and await status(pg) == W['sosToolsD'], f'{lang}: panel title and note')
            check(not await pg.evaluate("(__fake.rows.sos||[]).length"), f'{lang}: opening the panel sends nothing')
            await pg.evaluate("__fake.gate=new Promise(r=>window.__rel=r); 0")
            await pg.click('#sos-dialog [data-record]'); await pg.wait_for_timeout(1200)
            check(await status(pg) == W['sosRecording'], f'{lang}: pending text ({await status(pg)!r})')
            await pg.evaluate("__fake.gate=null; window.__rel(); 0"); await pg.wait_for_timeout(800)
            check(await status(pg) == W['sosRecordedWithLocation'], f'{lang}: recorded with location ({await status(pg)!r})')
            stored = await pg.evaluate("(__fake.rows.sos||[]).map(r=>r.language)")
            check(stored == [lang], f'{lang}: stored SOS language {stored}')
            await ctx.close()
            # without location; offline; uncertain failure; sign-in unavailable
            for name, fake, geo, prep, want in (
                    ('no location', {'user': A}, False, None, 'sosRecordedNoLocation'),
                    ('uncertain', {'user': A, 'sosMode': 'net'}, True, None, 'sosUnverified'),
                    ('refused', {'user': A, 'sosMode': 'rls'}, True, None, 'sosUnverified'),
                    ('sign-in unavailable', {'user': None, 'netDown': True}, True, None, 'sosNotRecorded'),
                    ('offline', {'user': A}, True, 'offline', 'sosNotRecorded')):
                ctx, pg = await page(b, lang, fake, geo)
                if prep == 'offline': await ctx.set_offline(True)
                if not await panel(pg): FAILS.append(f'{lang} {name}: panel'); await ctx.close(); continue
                await pg.click('#sos-dialog [data-record]'); await pg.wait_for_timeout(2500 if not geo else 1500)
                check(await status(pg) == W[want], f'{lang} {name}: {want} ({await status(pg)!r})')
                await ctx.close()
        await b.close()
    if FAILS:
        print('H3 LOCALE CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('H3 SOS panel OK in 6 languages: title, note, pending, with/without location, offline, sign-in unavailable, refused, uncertain; opening sends nothing; stored language matches')
def _run():
    try: asyncio.run(main())
    except SystemExit: raise
    except Exception as e:
        print('CHECK FAILED (stopped early: %s: %s)' % (type(e).__name__, str(e).splitlines()[0][:160])); [print(' -', f) for f in FAILS]; sys.exit(1)
_run()
