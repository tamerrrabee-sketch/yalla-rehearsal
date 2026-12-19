"""Retest H8A: Ask Yalla in a real browser (loopback only, blank cloud config, other hosts blocked).
Greetings in six languages by Send and by Enter, at 390 and 1280 px; train is not rain; emergencies first and
explicit; places; unsupported questions; offline; Home/Help/Tools entries; named controls, live log, RTL, no overflow;
no request carries what was typed."""
import asyncio, json, os, sys
from urllib.parse import urlsplit
from playwright.async_api import async_playwright

BASE = os.environ.get('BASE', 'http://localhost:8765/')
HOST = urlsplit(BASE).netloc
GREET = {'en': ['hi', 'Hello!'], 'ar': ['مرحبا', 'السلام عليكم'], 'fr': ['bonjour', 'Salut !'], 'de': ['hallo', 'Guten Tag'], 'ru': ['привет', 'Здравствуйте'], 'zh': ['你好', '您好！']}
TRAIN = {'en': 'Can I book a train ticket?', 'ar': 'ممكن أحجز تذكرة قطار؟', 'fr': 'Puis-je réserver un billet de train ?', 'de': 'Kann ich ein Zugticket buchen?', 'ru': 'Можно купить билет на поезд?', 'zh': '可以订火车票吗'}
ASK = 'button[data-act=go][data-v=ask]'
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)

async def new_page(b, lang, width):
    ctx = await b.new_context(viewport={'width': width, 'height': 844}, service_workers='block', is_mobile=width <= 390, has_touch=width <= 390)
    reqs = []
    async def route(r):
        u = urlsplit(r.request.url)
        if u.netloc != HOST: return await r.abort()
        if u.path.endswith('/config.js'): return await r.fulfill(body='window.YALLA_CONFIG={};', content_type='application/javascript')
        return await r.continue_()
    await ctx.route('**/*', route)
    ctx.on('request', lambda r: reqs.append((r.url, r.post_data or '')))
    pg = await ctx.new_page(); pg.set_default_timeout(8000)
    await pg.add_init_script('sessionStorage.setItem("yalla-splash","1");localStorage.setItem("yalla-demo-v1",' + json.dumps(json.dumps({
        'lang': lang, 'langChosen': True, 'onboarded': True, 'currency': 'EGP', 'itin': [[]], 'bookings': [], 'reports': [],
        'profile': {'name': 'Synthetic visitor', 'days': 3, 'purpose': 'ancient', 'who': 'couple', 'budget': 'mid', 'interests': ['history']}})) + ');')
    await pg.goto(BASE, wait_until='load')
    for _ in range(80):
        if await pg.evaluate(f"document.documentElement.lang.startsWith({json.dumps(lang)}) && !!window.YallaApp && !!document.querySelector({json.dumps(ASK)})"): break
        await pg.wait_for_timeout(100)
    return ctx, pg, reqs

async def open_ask(pg):
    await pg.locator(ASK).first.click(); await pg.locator('#ask8-q').wait_for()

async def send(pg, text, click=False):
    log = pg.locator('.ask8log'); n = await log.locator('.bot').count()
    await pg.locator('#ask8-q').fill(text)
    if click: await pg.locator('#ask8-form [type=submit]').click()
    else: await pg.locator('#ask8-q').press('Enter')
    await log.locator('.bot').nth(n).wait_for()
    return log.locator('.bot').nth(n)

# Retest 2: a request "carries" a question if it leaves this origin, or if the question appears in its query, fragment,
# body or a non-static path (all percent-decoded). Content-hashed static files (compare-Bmhi9YzC.js) are not
# searched by name: their hashes can contain short words like "hi" by chance.
STATIC = ('.js', '.mjs', '.css', '.webp', '.avif', '.png', '.jpg', '.jpeg', '.svg', '.ico', '.woff', '.woff2', '.json', '.webmanifest', '.map')
def carries(u, d, typed):
    from urllib.parse import unquote_plus
    x = urlsplit(u)
    if x.netloc != HOST: return True
    hay = [unquote_plus(x.query), unquote_plus(x.fragment), unquote_plus(d or '')]
    if not x.path.lower().endswith(STATIC): hay.append(unquote_plus(x.path))
    return any(q.lower() in h.lower() for q in typed for h in hay)
async def tr(pg, k): return await pg.evaluate(f"YallaApp.t({json.dumps(k)})")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-proxy-server'])
        for lang, words in GREET.items():
            for width in (390, 1280):
                ctx, pg, reqs = await new_page(b, lang, width)
                await open_ask(pg)
                none = await tr(pg, 'ask8None'); start = len(reqs)
                for i, w in enumerate(words):
                    bot = await send(pg, w, click=(i == 0))
                    txt = await bot.inner_text()
                    tag = f'[{lang} {width}px {"Send" if i == 0 else "Enter"}] {w!r}'
                    check(none not in txt, f'{tag}: greeting gets the no-answer fallback')
                    nav = await bot.locator('[data-act=go]').evaluate_all('els=>els.map(e=>e.dataset.v)')
                    check(all(v in nav for v in ('explore', 'transit', 'planner')), f'{tag}: next actions for places, getting around and plans ({nav})')
                    check(await bot.locator('.ask9who').count() == 1, f'{tag}: reply labelled as the app guide')
                    check('team' in nav and await bot.locator('a[href^="tel:"]').count() == 0, f'{tag}: staff chat offered separately, no call link')
                foc = None
                for _ in range(10):
                    foc = await pg.evaluate("document.activeElement && document.activeElement.id")
                    if foc == 'ask8-q': break
                    await pg.wait_for_timeout(50)
                check(foc == 'ask8-q', f'[{lang} {width}] input refocused after reply ({foc})')
                bot = await send(pg, TRAIN[lang])
                nav = await bot.locator('[data-act=go]').evaluate_all('els=>els.map(e=>e.dataset.v)')
                txt = await bot.inner_text()
                check('transit' in nav and 'guides' not in nav and await tr(pg, 'src8WxOff') not in txt, f'[{lang} {width}] train question: rail guidance, not weather or a guide booking ({txt[:80]!r})')
                lay = await pg.evaluate("""() => ({dir: document.documentElement.dir, w: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth,
                    role: document.querySelector('.ask8log').getAttribute('role'), live: document.querySelector('.ask8log').getAttribute('aria-live'),
                    send: document.querySelector('#ask8-form button').getAttribute('aria-label'), label: !!document.querySelector('label[for=ask8-q]')})""")
                check(lay['sw'] <= lay['w'] and lay['role'] == 'log' and lay['live'] == 'polite' and lay['send'] and lay['label'] and (lay['dir'] == 'rtl') == (lang == 'ar'), f'[{lang} {width}] layout/semantics {lay}')
                typed = words + [TRAIN[lang]]
                leaked = [u for u, d in reqs[start:] if carries(u, d, typed)]
                check(not leaked, f'[{lang} {width}] a request carried the question or left the device: {leaked[:3]}')
                await ctx.close()
        # functional (en, phone)
        ctx, pg, reqs = await new_page(b, 'en', 390)
        await open_ask(pg)
        bot = await send(pg, 'hi, is Karnak open now?')
        check(await bot.locator('[data-act=addAct][data-id=karnak]').count() == 1, 'greeting + place question answers the place')
        bot = await send(pg, 'My passport was stolen on the train')
        check(await bot.locator('a[href^="tel:"]').count() == 3 and await tr(pg, 'ask9Train') not in await bot.inner_text(), 'mixed train + theft: emergency numbers first')
        check(await pg.evaluate("location.protocol") != 'tel:', 'emergency action not started automatically')
        bot = await send(pg, 'HOTEL near Luxor???')
        check(await tr(pg, 'src8WxOff') not in await bot.inner_text(), 'hotel is not hot (no weather)')
        await ctx.set_offline(True); start = len(reqs)
        bot = await send(pg, 'Is the metro open?')
        check(await bot.locator('[data-act=go][data-v=metro]').count() == 1, 'offline: metro answer still given')
        bot = await send(pg, 'hello')
        check(await bot.locator('[data-act=go][data-v=explore]').count() == 1, 'offline: greeting still answered')
        check(len(reqs) == start, f'offline answers made {len(reqs) - start} requests')
        bot = await send(pg, 'What is the meaning of life?')
        check(await bot.locator('[data-act=x8Find]').count() == 1, 'unsupported question: honest fallback with search')
        await ctx.set_offline(False)
        for route in ('help', 'tools'):
            await pg.evaluate('(n)=>YallaApp.go(n,{})', route)
            if route == 'tools':
                f = pg.locator('#toolSearch9')
                if not await f.count(): f = pg.locator('input[type=search]').first
                await f.fill('Ask Yalla')
            await open_ask(pg)
            check(await pg.locator('#ask8-q').is_visible(), f'{route}: entry opens Ask Yalla')
        await ctx.close(); await b.close()
    if FAILS:
        print('H8A CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('H8A checks OK (Ask Yalla: greetings in 6 languages by Send and Enter at 390/1280, next actions, app-guide label, staff separate, train not weather, emergency first and explicit, places, offline, fallback, Home/Help/Tools entries, live log, RTL, no overflow, nothing typed leaves the device)')

asyncio.run(main())
