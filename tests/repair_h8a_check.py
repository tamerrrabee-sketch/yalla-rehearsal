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
# Distinctive synthetic markers for the privacy check (never real data)
MARK_PRE, MARK_OFF = 'ZQXM-7340-PRE', 'ZQXM-7341-OFF'
FAILS = []
TRANSITION, SUBMIT, STOPPED = [], [], []   # evidence printed at the end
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
    net = Net(); net.attach(ctx)
    pg = await ctx.new_page(); pg.set_default_timeout(8000); pg.h8a_net = net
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
# searched for typed words by name: their hashes can contain short words like "hi" by chance. Distinctive synthetic
# markers are searched in every decoded component, static-looking paths included.
STATIC = ('.js', '.mjs', '.css', '.webp', '.avif', '.png', '.jpg', '.jpeg', '.svg', '.ico', '.woff', '.woff2', '.json', '.webmanifest', '.map')
def carries(u, d, typed, markers=()):
    from urllib.parse import unquote_plus
    x = urlsplit(u)
    if x.netloc != HOST: return True
    dec = lambda v: unquote_plus(unquote_plus(v or ''))   # twice: also catches a double-encoded marker
    every = [dec(x.path), dec(x.query), dec(x.fragment), dec(d)]
    if any(m.lower() in h.lower() for m in markers for h in every): return True
    hay = [dec(x.query), dec(x.fragment), dec(d)]
    if not x.path.lower().endswith(STATIC): hay.append(dec(x.path))
    return any(q.lower() in h.lower() for q in typed for h in hay)
async def tr(pg, k): return await pg.evaluate(f"YallaApp.t({json.dumps(k)})")

SETTLE_S = 2.0   # bound for the offline transition and for closing the submission window
OBSERVE_S = 1.5  # after the last reply the window stays open this long, so a late attempt is still counted

class Net:
    """Every request attempt in a context, in order, with its outcome (finished / failed / pending). Attempts that the
    browser blocks or that fail offline are counted too. Only sanitized fields are ever printed (see Net.show)."""
    def __init__(self): self.items, self.ev = [], asyncio.Event()
    def attach(self, ctx):
        ctx.on('request', lambda r: self._add(r))
        ctx.on('requestfinished', lambda r: self._end(r, 'finished'))
        ctx.on('requestfailed', lambda r: self._end(r, 'failed'))
    def _add(self, r):
        self.items.append({'req': r, 'url': r.url, 'body': r.post_data or '', 'type': r.resource_type, 'out': 'pending'}); self.ev.set()
    def _end(self, r, out):
        for it in self.items:
            if it['req'] is r: it['out'] = out
        self.ev.set()
    def pending(self, frm): return [it for it in self.items[frm:] if it['out'] == 'pending']
    async def until_terminal(self, frm, deadline):
        loop = asyncio.get_running_loop()
        while self.pending(frm):
            left = deadline - loop.time()
            if left <= 0: return False
            self.ev.clear()
            try: await asyncio.wait_for(self.ev.wait(), left)
            except asyncio.TimeoutError: return False
        return True
    @staticmethod
    def show(it):   # path and category only: no query values, fragment or body
        x = urlsplit(it['url'])
        return f"{it['type']} {'loopback' if x.netloc == HOST else 'other-host'} {x.path} -> {it['out']}"

async def offline_transition(pg, ctx):
    """Switch offline and wait (at most SETTLE_S) until the app has really redrawn for it: a new <main> replaced the old
    one, navigator.onLine is false, the offline bar is visible, every image is complete and every request attempt that
    started in the switch has finished or failed. Returns (ok, evidence, index where the transition ended)."""
    net = pg.h8a_net
    await pg.evaluate("window.__h8aOldMain = document.querySelector('main')")
    t0 = len(net.items); loop = asyncio.get_running_loop(); deadline = loop.time() + SETTLE_S
    await ctx.set_offline(True)
    state = """{ const m = document.querySelector('main'), o = document.querySelector('.offbar');
        return { replaced: !!m && m !== window.__h8aOldMain, offline: navigator.onLine === false,
                 bar: !!o && o.getClientRects().length > 0, images: [...document.images].filter(i => !i.complete).length }; }"""
    ready_js = "() => { const s = (() => " + state + ")(); return s.replaced && s.offline && s.bar && s.images === 0; }"
    try:
        await pg.wait_for_function(ready_js, timeout=max(1, (deadline - loop.time()) * 1000))
        ok = await net.until_terminal(t0, deadline)
    except Exception:
        ok = False
    st = await pg.evaluate('() => ' + state)
    evidence = {'state': st, 'attempts': [Net.show(it) for it in net.items[t0:]], 'pending': [Net.show(it) for it in net.pending(t0)]}
    return ok, evidence, len(net.items)

async def offline_submissions(pg, questions, send_fn=None):
    """Submit the questions on the settled offline screen. The observation window runs from the first submission until
    OBSERVE_S after the last reply is rendered, and then until every image is complete and no request attempt in the
    window is outstanding (bounded by SETTLE_S). Returns (replies, attempts in the window, window closed in time,
    stable-DOM report)."""
    send_fn = send_fn or send
    net = pg.h8a_net
    await pg.evaluate("""() => { const q = s => document.querySelector(s);
        window.__h8aKeep = { main: q('main'), header: q('main .pg8 img'), form: q('#ask8-form'), input: q('#ask8-q'), log: q('.ask8log'),
                             first: q('.ask8log') && q('.ask8log').firstElementChild };
        window.__h8aMut = []; window.__h8aObs = new MutationObserver(rs => rs.forEach(r => window.__h8aMut.push({ add: r.addedNodes.length, rem: r.removedNodes.length })));
        window.__h8aObs.observe(q('.ask8log'), { childList: true }); }""")
    s0 = len(net.items); replies = []
    for q in questions: replies.append(await send_fn(pg, q))
    loop = asyncio.get_running_loop()
    # Observation after the last reply: watch request events for OBSERVE_S (any attempt that starts then is counted),
    # then require every attempt in the window to have finished or failed, bounded by SETTLE_S more.
    obs_end = loop.time() + OBSERVE_S
    while (left := obs_end - loop.time()) > 0:
        net.ev.clear()
        try: await asyncio.wait_for(net.ev.wait(), left)
        except asyncio.TimeoutError: break
    try:
        await pg.wait_for_function("() => [...document.images].every(i => i.complete)", timeout=SETTLE_S * 1000)
        closed = await net.until_terminal(s0, loop.time() + SETTLE_S)
    except Exception:
        closed = False
    dom = await pg.evaluate("""() => { const k = window.__h8aKeep, q = s => document.querySelector(s); window.__h8aObs.disconnect();
        const same = { main: k.main === q('main') && k.main.isConnected, header: k.header === q('main .pg8 img') && (!k.header || k.header.isConnected),
                       form: k.form === q('#ask8-form'), input: k.input === q('#ask8-q'), log: k.log === q('.ask8log'),
                       earlier_messages: !k.first || k.first.isConnected };
        return { same, mutations: window.__h8aMut }; }""")
    return replies, net.items[s0:], closed, dom

async def offline_checks(pg, ctx, fn_start, typed_before, send_fn=None):
    """Transition: the app redraws for the switch (offline bar); its attempts are kept as evidence, not gated.
    Submission: on the settled offline screen, answering must make no request attempt of any kind, must add to the log
    without redrawing the screen, and nothing from the first question before the switch through both offline answers
    may carry a question or marker or leave the device. Returns the two reply locators, or None if the
    switch never settled (the scenario stops there; the failure is already recorded)."""
    ok, ev, _ = await offline_transition(pg, ctx)
    check(ok, f'offline: the screen did not settle within {SETTLE_S:.0f} s of going offline: {ev}')
    TRANSITION.append(ev)
    if not ok: return None   # stop the scenario: submissions on an unsettled screen would prove nothing
    off_q = [f'Is the metro open? {MARK_OFF}', 'hello']
    replies, win, closed, dom = await offline_submissions(pg, off_q, send_fn)
    check(closed, f'offline: submission window did not close within {SETTLE_S:.0f} s (outstanding: {[Net.show(i) for i in win if i["out"] == "pending"]})')
    check(not win, f'offline answers made {len(win)} request attempt(s): {[Net.show(i) for i in win]}')
    check(all(dom['same'].values()), f'offline answers redrew the screen instead of adding to the log: {dom["same"]}')
    check([m['add'] for m in dom['mutations']] == [2] * len(off_q) and not any(m['rem'] for m in dom['mutations']),
          f'live log: each answer should add exactly its question and reply, without re-adding earlier messages ({dom["mutations"]})')
    typed_all = typed_before + off_q
    egress = [Net.show(i) for i in pg.h8a_net.items[fn_start:] if carries(i['url'], i['body'], typed_all, (MARK_PRE, MARK_OFF))]
    check(not egress, f'a request from before the switch through both offline answers carried a question or marker, or left the device: {egress[:3]}')
    SUBMIT.append({'attempts': len(win), 'window_attempts': [Net.show(i) for i in win], 'closed': closed, 'dom': dom, 'privacy_window_attempts': len(pg.h8a_net.items) - fn_start})
    return replies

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
        fn_start = len(pg.h8a_net.items)   # privacy window: first question here, before the switch, through both offline answers
        bot = await send(pg, 'hi, is Karnak open now?')
        check(await bot.locator('[data-act=addAct][data-id=karnak]').count() == 1, 'greeting + place question answers the place')
        bot = await send(pg, 'My passport was stolen on the train')
        check(await bot.locator('a[href^="tel:"]').count() == 3 and await tr(pg, 'ask9Train') not in await bot.inner_text(), 'mixed train + theft: emergency numbers first')
        check(await pg.evaluate("location.protocol") != 'tel:', 'emergency action not started automatically')
        bot = await send(pg, f'HOTEL near Luxor??? {MARK_PRE}')
        check(await tr(pg, 'src8WxOff') not in await bot.inner_text(), 'hotel is not hot (no weather)')
        # Offline, in two separately marked windows (see offline_checks).
        replies = await offline_checks(pg, ctx, fn_start, ['hi, is Karnak open now?', 'My passport was stolen on the train', f'HOTEL near Luxor??? {MARK_PRE}'])
        if replies is None:   # readiness timed out: stop this flow, submit nothing more (failure already recorded)
            STOPPED.append('functional flow stopped after the offline readiness timeout; no further question submitted')
        else:
            b1, b2 = replies
            check(await b1.locator('[data-act=go][data-v=metro]').count() == 1, 'offline: metro answer still given')
            check(await b2.locator('[data-act=go][data-v=explore]').count() == 1, 'offline: greeting still answered')
            bot = await send(pg, 'What is the meaning of life?')
            check(await bot.locator('[data-act=x8Find]').count() == 1, 'unsupported question: honest fallback with search')
            await ctx.set_offline(False)
            log = pg.locator('.ask8log'); n0 = await log.locator('.ask8m').count()
            await pg.locator('#ask8-q').fill('   '); await pg.locator('#ask8-q').press('Enter')
            check(await log.locator('.ask8m').count() == n0, 'empty input adds nothing to the log')
            bot = await send(pg, '<img src=x onerror="window.__h8aXss=1"> <b>bold</b>')
            mine = log.locator('.ask8m.me').last
            check(await mine.locator('img,b').count() == 0 and '<b>bold</b>' in await mine.inner_text()
                  and not await pg.evaluate('!!window.__h8aXss'), 'typed markup is shown as text, never run')
            for i in range(22):   # past the cap the number of replies stays at 20, so wait for this question's own entry
                q = f'question {i + 1} about Aswan'
                await pg.locator('#ask8-q').fill(q); await pg.locator('#ask8-q').press('Enter')
                await pg.wait_for_function("(q) => { const l = document.querySelector('.ask8log').lastElementChild; return l && l.classList.contains('bot') && l.previousElementSibling.textContent === q; }", arg=q)
            st = await pg.evaluate("() => { const l = document.querySelector('.ask8log'); return { n: l.children.length, last: l.lastElementChild.previousElementSibling.textContent }; }")
            check(st['n'] == 40 and st['last'] == 'question 22 about Aswan', f'log keeps the newest 40 entries past the cap ({st})')
            try:   # focus is restored in the next animation frame; wait for it (bounded) instead of reading it once
                await pg.wait_for_function("() => document.activeElement && document.activeElement.id === 'ask8-q'", timeout=1000); foc = 'ask8-q'
            except Exception:
                foc = await pg.evaluate("document.activeElement && document.activeElement.id")
            check(foc == 'ask8-q', f'input keeps focus after replies past the cap ({foc})')
            check(await pg.evaluate("document.body.dataset.view") == 'ask' and await pg.evaluate("location.protocol") != 'tel:', 'Ask stays on its own screen (no automatic chat or call)')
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
        for ev in TRANSITION: print(f"H8A offline transition evidence: state={ev['state']} attempts={ev['attempts']} pending={ev['pending']}")
        for m in STOPPED: print('H8A ' + m)
        print('H8A CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    for ev in TRANSITION: print(f"H8A offline transition (kept as evidence, not gated): state={ev['state']} attempts={len(ev['attempts'])} {ev['attempts']}")
    for sb in SUBMIT: print(f"H8A offline submission window (first submission -> last reply + {OBSERVE_S} s observation, images complete, no outstanding attempt): attempts={sb['attempts']} closed={sb['closed']} mutations={sb['dom']['mutations']}; privacy window (first question before the switch -> end of the submission window, URL path/query/fragment and bodies, incl. failed/blocked attempts): {sb['privacy_window_attempts']} attempt(s) checked")
    print('H8A checks OK (Ask Yalla: greetings in 6 languages by Send and Enter at 390/1280, next actions, app-guide label, staff separate, train not weather, emergency first and explicit, places, offline, fallback, Home/Help/Tools entries, live log, RTL, no overflow, nothing typed leaves the device)')

asyncio.run(main())
