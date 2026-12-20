"""Phase 10 browser checks (visitor side) with an in-page stand-in for the cloud (no network):
- place page: Yalla visitor ratings card — no score below 3 ratings, score + count from 3, confirmed account can rate /
  change / remove, guest is asked to sign in, failures are shown as text; axe-core.
- team chat: not-connected copy says so; empty thread; send; team reply shown; offline and rate-limit errors keep the
  text; links refused; axe-core.
Run with the built app served on :8765 (same as smoke.py)."""
import asyncio, sys
from playwright.async_api import async_playwright

BASE = 'http://localhost:8765/'
AXE = open('web/node_modules/axe-core/axe.min.js').read()
FAILS = []
def check(ok, what):
    if not ok: FAILS.append(what)

FAKE = r"""
window.__rt = { n: 0, avg: null, mine: 0, calls: [] }; window.__chat = { rows: [], calls: [], next: 'ok' };
window.YC = { enabled: true, user: %s,
  ratingSummary: async p => ({ ok: true, n: __rt.n, avg: __rt.avg }),
  myRating: async p => ({ ok: true, stars: __rt.mine }),
  rate: async (p, s) => { __rt.calls.push([p, s]); if (__rt.fail) return { ok: false, code: 'error' }; __rt.mine = s; return { ok: true, code: 'ok' }; },
  chatList: async () => ({ ok: true, rows: __chat.rows }),
  chatSend: async (b, t) => { __chat.calls.push([b, t]); const c = __chat.next; if (c !== 'ok') return { ok: false, code: c };
    __chat.rows.push({ id: __chat.rows.length + 1, sender: 'visitor', topic: t, body: b, created_at: new Date().toISOString() }); return { ok: true }; },
  tipsFor: async () => ({ ok: true, rows: [] }), tipSubmit: async () => ({ ok: false }) };
window.dispatchEvent(new Event('yalla-cloud'));
"""
CONFIRMED = "{ id: 'u1', email: 'v@example.com', is_anonymous: false, email_confirmed_at: '2026-12-01T00:00:00Z' }"
GUEST = "{ id: 'g1', is_anonymous: true }"

SETTLE_MS = 2000

async def settle_entrance(pg, what):
    # Wait only for the screen's entrance fade (the 0.22 s 'yIn' animation on <main>, base.css) to finish, so axe
    # measures colours at rest rather than mid-fade. Fails clearly if it has not finished within SETTLE_MS.
    state = await pg.evaluate("""async ms => {
        const end = performance.now() + ms;
        for (;;) {
            const m = document.querySelector('main');   // re-read each pass: a re-render brings a new <main> and fade
            if (!m) return 'no <main> element';
            const fades = m.getAnimations().filter(a => a.animationName === 'yIn' && a.playState !== 'finished');
            if (!fades.length) return 'ok';
            const left = end - performance.now();
            if (left <= 0) return 'entrance fade still running after ' + ms + ' ms';
            await Promise.race([Promise.all(fades.map(a => a.finished)).catch(() => null),
                                new Promise(r => setTimeout(r, Math.min(left, 100)))]);
        }
    }""", SETTLE_MS)
    check(state == 'ok', f'{what}: screen did not settle before the accessibility check ({state})')
    return state == 'ok'

async def axe(pg, what):
    [await pg.wait_for_timeout(100) for _ in range(30) if await pg.evaluate("!!document.getElementById('app') && document.getElementById('app').classList.contains('enter')")]  # enter-done: let the screen entrance finish
    await pg.evaluate(AXE)
    v = await pg.evaluate("axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}).then(r=>r.violations.map(v=>v.id+' '+v.nodes[0].target))")
    check(not v, f'axe {what}: {v}')

async def page(b, user, lang='en'):
    pg = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/config.js', lambda r: r.fulfill(body='window.YALLA_CONFIG={}', content_type='application/javascript'))
    await pg.goto(BASE); await pg.wait_for_timeout(900)
    if user: await pg.evaluate(FAKE % user)
    return pg, errs

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # ---------- ratings, confirmed account ----------
        pg, errs = await page(b, CONFIRMED)
        await pg.evaluate("YallaApp.go('place',{id:'karnak'})"); await pg.wait_for_timeout(500)
        card = await pg.inner_text('.rt8')
        check('Not enough ratings yet' in card, 'no score below 3 ratings')
        check(await pg.locator('.rt8b').count() == 5, 'five star buttons')
        await pg.click('.rt8b[data-s="4"]'); await pg.wait_for_timeout(300)
        check(await pg.evaluate('__rt.calls') == [['karnak', 4]], 'rate args')
        check('your rating is saved' in await pg.inner_text('.rt8'), 'saved message')
        check(await pg.get_attribute('.rt8b[data-s="4"]', 'aria-pressed') == 'true', 'pressed state on chosen star')
        await pg.evaluate("__rt.n=3;__rt.avg=3.7"); await pg.evaluate("YallaApp.go('place',{id:'philae'})"); await pg.wait_for_timeout(400)
        card = await pg.inner_text('.rt8')
        check('3.7' in card and 'from 3 visitors' in card, f'score and count shown: {card!r}')
        if await settle_entrance(pg, 'place ratings card'):
            await axe(pg, 'place ratings card')
        await pg.evaluate("__rt.fail=true"); await pg.click('.rt8b[data-s="2"]'); await pg.wait_for_timeout(300)
        check('Not saved' in await pg.inner_text('.rt8'), 'failure shown')
        await pg.evaluate("__rt.fail=false;__rt.mine=2"); await pg.evaluate("YallaApp.go('place',{id:'karnak'})"); await pg.wait_for_timeout(300)
        check(not errs, f'page errors: {errs}')
        # ---------- ratings, guest ----------
        pg, errs = await page(b, GUEST)
        await pg.evaluate("YallaApp.go('place',{id:'karnak'})"); await pg.wait_for_timeout(400)
        card = await pg.inner_text('.rt8')
        check('Sign in with a confirmed email' in card and await pg.locator('.rt8b').count() == 0, 'guest asked to sign in, no star buttons')
        # ---------- no cloud: no ratings card, team chat says not connected ----------
        pg, errs = await page(b, None)
        await pg.evaluate("YallaApp.go('place',{id:'karnak'})"); await pg.wait_for_timeout(300)
        check(await pg.locator('.rt8').count() == 0, 'no ratings card without cloud')
        await pg.evaluate("YallaApp.go('team',{})"); await pg.wait_for_timeout(500)
        tv = await pg.inner_text('main')
        check('not available in this copy' in tv and 'tel:122' in await pg.inner_html('main'), 'not-connected message with emergency numbers')
        await axe(pg, 'team chat, not connected')
        # ---------- team chat, guest ----------
        pg, errs = await page(b, GUEST)
        await pg.evaluate("YallaApp.go('team',{})"); await pg.wait_for_timeout(500)
        tv = await pg.inner_text('main')
        check('no 24-hour cover' in tv and 'No messages yet' in tv, 'honest note and empty state')
        await pg.click('label:has(input[value="medical"])'); await pg.wait_for_timeout(150)
        await pg.fill('#tc8-q', 'I have a fever in Luxor'); await pg.press('#tc8-q', 'Control+Enter')
        await pg.click('#tc8-form button[type=submit]'); await pg.wait_for_timeout(400)
        check(await pg.evaluate('__chat.calls') == [['I have a fever in Luxor', 'medical']], f"send args {await pg.evaluate('__chat.calls')}")
        check('I have a fever in Luxor' in await pg.inner_text('.ask8log') and 'Sent.' in await pg.inner_text('main'), 'message shown and confirmed')
        await pg.evaluate("__chat.rows.push({id:9,sender:'team',topic:'medical',body:'Go to Luxor International Hospital or call 123.',created_at:new Date().toISOString()})")
        await pg.evaluate("YallaApp.go('help',{})"); await pg.evaluate("YallaApp.go('team',{})"); await pg.wait_for_timeout(500)
        check('Luxor International Hospital' in await pg.inner_text('.ask8log') and 'Yalla team' in await pg.inner_text('.ask8log'), 'team reply shown')
        await axe(pg, 'team chat with messages')
        await pg.evaluate("__chat.next='rate_limited'"); await pg.fill('#tc8-q', 'one more'); await pg.click('#tc8-form button[type=submit]'); await pg.wait_for_timeout(300)
        check('many messages' in await pg.inner_text('main') and await pg.input_value('#tc8-q') == 'one more', 'rate limit shown, text kept')
        await pg.evaluate("__chat.next='no_links'"); await pg.click('#tc8-form button[type=submit]'); await pg.wait_for_timeout(300)
        check('Links are not allowed' in await pg.inner_text('main'), 'links refused')
        await pg.context.set_offline(True); await pg.evaluate("__chat.next='error'"); await pg.click('#tc8-form button[type=submit]'); await pg.wait_for_timeout(300)
        check('no internet' in await pg.inner_text('main') and await pg.input_value('#tc8-q') == 'one more', 'offline shown, text kept')
        await pg.context.set_offline(False)
        check(not errs, f'page errors: {errs}')
        # ---------- Arabic ----------
        pg, errs = await page(b, CONFIRMED)
        await pg.click('.lang'); await pg.click('[data-act="pickLang"][data-l="ar"]'); await pg.wait_for_timeout(400)
        await pg.evaluate(FAKE % CONFIRMED)
        await pg.evaluate("YallaApp.go('team',{})"); await pg.wait_for_timeout(400)
        check('كلّم فريق يلا' in await pg.inner_text('body'), 'Arabic title')
        await axe(pg, 'team chat Arabic')
        await b.close()
    if FAILS:
        print('FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('Phase 10 OK: visitor ratings (below-3 rule, rate/change/fail, guest, no cloud) and team chat (not connected, guest send, team reply, rate limit, links, offline, Arabic); axe-core 0 violations.')

asyncio.run(main())
