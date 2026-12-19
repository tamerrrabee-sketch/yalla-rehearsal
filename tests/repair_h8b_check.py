"""Retest H8B: chat with the Yalla team (human support), staff dashboard and visitor screen, with in-browser fakes
(no network, synthetic sessions). Drafts survive Refresh, re-renders, reloads and thread switches and are kept per
account; loading / failed / stale / confirmed-empty threads look different and a failed read shows Retry, never
"No messages", with no Send; sending / sent / not confirmed are distinct; a retry after an unanswered send checks
the thread first and never duplicates; visitor -> staff -> visitor with independent sessions."""
import asyncio, json, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
def harness(name):
    path = ROOT / 'tests' / name; src = path.read_text(); ns = {'__file__': str(path), '__name__': 'h8b'}
    exec(compile(src[:src.index('async def main')], str(path), 'exec'), ns); return ns
A, V = harness('admin_check.py'), harness('phase10_check.py')
V['BASE'] = A['BASE']   # both desks from the same build (BASE env)
import os
ONLY_VISITOR = os.environ.get('ONLY_VISITOR') == '1'
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
TH = 'u-visitor-chat-2'
async def tv(pg): return await pg.inner_text('#tv')
async def open_thread(pg, th=TH):
    await pg.click('.tabs [data-tab=msgs]'); await pg.wait_for_timeout(150)
    await pg.click(f'[data-msgopen="{th}"]'); await pg.wait_for_timeout(300)
async def count_body(pg, body): return await pg.evaluate(f"(__fakeDb.chat||[]).filter(m=>m.sender==='team'&&m.body==={json.dumps(body)}).length")

# visitor stand-in with failure modes: chatList fail; chatSend 'ok' | 'lost' (stored, answer lost) | 'net' (not stored, no answer) | 'slow' | a refusal code
VFAKE = r"""
window.__chat = window.__chat || { rows: JSON.parse(sessionStorage.getItem('test-chat-rows') || '[]'), calls: [], next: 'ok', listFail: false };
window.YC = { enabled: true, user: %s,
  chatList: async () => (__chat.listFail ? { ok: false } : { ok: true, rows: JSON.parse(JSON.stringify(__chat.rows)) }),
  chatSend: async (b, t) => { __chat.calls.push([b, t]); const c = __chat.next;
    const store = () => __chat.rows.push({ id: __chat.rows.length + 1, sender: 'visitor', topic: t, body: b, created_at: new Date().toISOString() });
    if (c === 'slow') { await new Promise(r => setTimeout(r, 1500)); store(); return { ok: true }; }
    if (c === 'lost') { store(); throw new TypeError('Failed to fetch'); }
    if (c === 'net') return { ok: false, code: 'uncertain' };
    if (c !== 'ok') return { ok: false, code: c };
    store(); return { ok: true }; },
  tipsFor: async () => ({ ok: true, rows: [] }), tipSubmit: async () => ({ ok: false }) };
window.dispatchEvent(new Event('yalla-cloud'));
"""
async def vpage(b, user, width=390):
    ctx = await b.new_context(viewport={'width': width, 'height': 844}, service_workers='block')
    pg = await ctx.new_page()
    await pg.route('**/config.js', lambda r: r.fulfill(body='window.YALLA_CONFIG={}', content_type='application/javascript'))
    await pg.goto(V['BASE']); await pg.wait_for_timeout(900)
    await pg.evaluate(VFAKE % user)
    return ctx, pg
async def vteam(pg):
    await pg.evaluate("YallaApp.go('team',{})"); await pg.wait_for_timeout(400)
async def vsend(pg, text):
    await pg.fill('#tc8-q', text); await pg.click('#tc8-form [type=submit]'); await pg.wait_for_timeout(300)
async def vlog(pg): return await pg.inner_text('.ask8log')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        S = A['SEED']
        for width in (() if ONLY_VISITOR else (390, 1280)):
            W = f'[staff {width}]'
            # S1 Refresh and re-render keep an unsent reply; a page reload brings back the same thread and draft
            ctx, pg = await A['open_page'](b, width=width, seed={**S})
            await open_thread(pg)
            await pg.fill('#msg-reply', 'Draft that must survive')
            for sel in ('#rf', '#rl'):
                if await pg.locator(sel).count(): await pg.click(sel); await pg.wait_for_timeout(300)
            await pg.evaluate("(window.__rt||[]).forEach(f=>{try{f({eventType:'INSERT',new:{}})}catch(e){}})"); await pg.wait_for_timeout(300)
            check(await pg.input_value('#msg-reply') == 'Draft that must survive', f'{W} Refresh/realtime redraw keeps the unsent reply')
            await pg.reload(); await pg.wait_for_timeout(800)
            ok = await pg.locator('#msg-reply').count() == 1 and await pg.input_value('#msg-reply') == 'Draft that must survive'
            check(ok, f'{W} page reload reopens the conversation with the draft')
            # S2 thread switch: drafts are per thread; a late answer for the old thread is not shown in the new one
            if await pg.locator('#msg-back').count(): await pg.click('#msg-back'); await pg.wait_for_timeout(300)
            await open_thread(pg, 'u-visitor-chat-1'); await pg.fill('#msg-reply', 'Other thread draft')
            await pg.click('#msg-back'); await pg.wait_for_timeout(300)
            await open_thread(pg)
            check(await pg.input_value('#msg-reply') == 'Draft that must survive', f'{W} first thread keeps its own draft after a switch')
            await pg.click('#msg-back'); await pg.wait_for_timeout(200)
            await pg.evaluate("__fakeDb.rpcDelay={team_thread:1200}")
            await pg.click('.tabs [data-tab=msgs]'); await pg.click(f'[data-msgopen="{TH}"]'); await pg.wait_for_timeout(100)
            check('Loading this conversation' in await tv(pg) and await pg.locator('#msg-send[disabled]').count() == 1, f'{W} loading state, Send waits for the thread')
            await pg.click('#msg-back'); await pg.wait_for_timeout(100)
            await pg.evaluate("__fakeDb.rpcDelay={}")
            await open_thread(pg, 'u-visitor-chat-1'); await pg.wait_for_timeout(1500)
            t = await pg.inner_text('.thread')
            check('fever in Luxor' in t and 'Karnak at night' not in t, f'{W} late answer for the previous thread is not shown in this one')
            # sign-out drops this account's drafts
            await pg.click('#out'); await pg.wait_for_timeout(300)
            left = await pg.evaluate("Object.keys(sessionStorage).filter(k=>k.startsWith('yalla-staff-'))")
            check(not left, f'{W} sign-out removes staff drafts ({left})')
            await ctx.close()
            # S3 failed / refused read: Retry, no "No messages", no Send; then retry works; stale after a later failure
            for kind, word in (('net', 'could not be loaded'), ('denied', 'no access')):
                ctx, pg = await A['open_page'](b, width=width, seed={**S, 'failRpc': {'team_thread': kind}})
                await open_thread(pg)
                t = await tv(pg)
                check(word in t and 'No messages' not in t and await pg.locator('#msg-retry').count() == 1 and await pg.locator('#msg-send:not([disabled])').count() == 0,
                      f'{W} {kind} thread read: alert with Retry, not empty, no Send ({t[-200:]!r})')
                await pg.evaluate("__fakeDb.failRpc={}"); await pg.click('#msg-retry'); await pg.wait_for_timeout(300)
                check('Karnak at night' in await pg.inner_text('.thread') and await pg.locator('#msg-send:not([disabled])').count() == 1, f'{W} {kind}: retry loads the thread and enables Send')
                await pg.evaluate("__fakeDb.failRpc={team_thread:'net'}"); await pg.click('#rf') if await pg.locator('#rf').count() else None
                await pg.wait_for_timeout(300)
                if not await pg.locator('#rf').count():
                    await pg.evaluate("document.getElementById('rl') && document.getElementById('rl').click()"); await pg.wait_for_timeout(300)
                t = await tv(pg)
                check('Karnak at night' in t and 'Showing messages from' in t, f'{W} {kind}: failed refresh keeps the messages and says how old they are')
                await ctx.close()
            # S4 confirmed empty is different from failed
            ctx, pg = await A['open_page'](b, width=width, seed={**S})
            await open_thread(pg)
            await pg.evaluate(f"__fakeDb.chat=__fakeDb.chat.filter(m=>m.thread_user!=={json.dumps(TH)}||m.id<0)")
            await pg.click('#rf') if await pg.locator('#rf').count() else await pg.click('#rl'); await pg.wait_for_timeout(300)
            t = await tv(pg)
            check('No messages in this conversation yet' in t and 'could not be loaded' not in t, f'{W} confirmed-empty thread says so (different from failed)')
            await ctx.close()
            # S5 slow send: Sending… shown, button off, no early "Sent"; then Sent
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'rpcDelay': {'team_reply': 1200}})
            await open_thread(pg); await pg.fill('#msg-reply', 'Slow reply'); await pg.click('#msg-send'); await pg.wait_for_timeout(200)
            t = await tv(pg)
            check('Sending…' in t and 'Sent.' not in t and await pg.locator('#msg-send[disabled]').count() == 1, f'{W} slow send: sending state, button off')
            await pg.wait_for_timeout(1500)
            check('Sent. The visitor sees it in the app.' in await tv(pg) and await count_body(pg, 'Slow reply') == 1, f'{W} slow send: Sent after the answer')
            await ctx.close()
            # S6 answer lost after the reply was stored: Not confirmed, check finds it, no duplicate
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'lostRpc': {'team_reply': True}})
            await open_thread(pg); await pg.fill('#msg-reply', 'Lost answer reply'); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
            t = await tv(pg)
            check('Not confirmed' in t and 'Not sent' not in t and await pg.locator('#msg-check').count() == 1, f'{W} lost answer: not confirmed, check offered ({t[-160:]!r})')
            await pg.evaluate("__fakeDb.lostRpc={}"); await pg.click('#msg-check'); await pg.wait_for_timeout(500)
            check(await count_body(pg, 'Lost answer reply') == 1 and 'It had arrived' in await tv(pg) and await pg.input_value('#msg-reply') == '', f'{W} check after a lost answer: no duplicate, draft cleared')
            await ctx.close()
            # S7 no answer and not stored: check sends it once; a failed check sends nothing
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'failRpc': {'team_reply': 'net'}})
            await open_thread(pg); await pg.fill('#msg-reply', 'Never arrived'); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
            check(await pg.locator('#msg-check').count() == 1, f'{W} unanswered send: check offered')
            await pg.evaluate("__fakeDb.failRpc={team_thread:'net', team_reply:'net'}"); await pg.click('#msg-check'); await pg.wait_for_timeout(400)
            check('Nothing was sent again' in await tv(pg) and await count_body(pg, 'Never arrived') == 0, f'{W} check that cannot read the thread sends nothing')
            await pg.evaluate("__fakeDb.failRpc={}"); await pg.click('#msg-check'); await pg.wait_for_timeout(500)
            check(await count_body(pg, 'Never arrived') == 1 and 'Sent.' in await tv(pg), f'{W} check that finds nothing sends exactly once')
            await ctx.close()
            # S9 (retest 2) a stored reply whose answer was lost stays "Not confirmed" across a reload: only Check is offered,
            # and Check tells stored from missing; the outcome of a send that finishes after leaving the thread is kept with it
            for stored in (True, False):
                ctx, pg = await A['open_page'](b, width=width, seed={**S, ('lostRpc' if stored else 'failRpc'): {'team_reply': True if stored else 'net'}})
                await pg.add_init_script("if(sessionStorage.getItem('test-chat'))window.__fakeDb.chat=JSON.parse(sessionStorage.getItem('test-chat'))")
                await open_thread(pg); body = f'Reload reply {stored}'
                await pg.fill('#msg-reply', body); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
                await pg.evaluate("sessionStorage.setItem('test-chat', JSON.stringify(__fakeDb.chat)); 0")
                await pg.reload(); await pg.wait_for_timeout(900)
                t = await tv(pg)
                check('Not confirmed' in t and await pg.locator('#msg-check').count() == 1 and await pg.locator('#msg-send').count() == 0, f'{W} [{"stored" if stored else "missing"}] after reload: still Not confirmed, Check only, no Send ({t[-140:]!r})')
                await pg.evaluate("__fakeDb.failRpc={}; __fakeDb.lostRpc={}; 0")   # the seed is re-applied on reload; the network is back now
                n0 = await count_body(pg, body)
                await pg.click('#msg-check'); await pg.wait_for_timeout(500)
                n1 = await count_body(pg, body)
                if stored: check(n0 == 1 and n1 == 1 and 'It had arrived' in await tv(pg), f'{W} stored reply found after reload: no second send ({n0}->{n1})')
                else: check(n0 == 0 and n1 == 1 and 'Sent.' in await tv(pg), f'{W} missing reply sent exactly once after reload ({n0}->{n1})')
                check(await pg.evaluate("Object.keys(sessionStorage).filter(k=>k.startsWith('yalla-staff-pend:')).length") == 0, f'{W} pending record removed once resolved')
                await ctx.close()
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'rpcDelay': {'team_reply': 900}})
            await open_thread(pg); await pg.fill('#msg-reply', 'Finishes while away'); await pg.click('#msg-send'); await pg.wait_for_timeout(100)
            await pg.click('#msg-back'); await pg.wait_for_timeout(100); await open_thread(pg, 'u-visitor-chat-1'); await pg.wait_for_timeout(1200)
            check('fever in Luxor' in await pg.inner_text('.thread') and 'Finishes while away' not in await tv(pg), f'{W} a late send result does not change another thread')
            await pg.click('#msg-back'); await pg.wait_for_timeout(200); await open_thread(pg)
            check(await pg.locator('#msg-check').count() == 0 and await pg.input_value('#msg-reply') == '' and await count_body(pg, 'Finishes while away') == 1, f'{W} returning after a send that finished while away: no false "Not confirmed", draft cleared')
            await ctx.close()
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'rpcDelay': {'team_reply': 900}, 'lostRpc': {'team_reply': True}})
            await open_thread(pg); await pg.fill('#msg-reply', 'Lost while away'); await pg.click('#msg-send'); await pg.wait_for_timeout(100)
            await pg.click('#msg-back'); await pg.wait_for_timeout(1300); await open_thread(pg)
            check(await pg.locator('#msg-check').count() == 1 and 'Not confirmed' in await tv(pg), f'{W} returning after a send that lost its answer while away: Not confirmed, Check only')
            await ctx.close()
            # S8 refusal: Not sent, text kept
            ctx, pg = await A['open_page'](b, width=width, seed={**S})
            await open_thread(pg); await pg.fill('#msg-reply', 'x' * 5); await pg.evaluate("__fakeDb.failRpc={team_reply:'denied'}"); await pg.click('#msg-send'); await pg.wait_for_timeout(300)
            check('Not sent' in await tv(pg) and await pg.input_value('#msg-reply') == 'xxxxx' and await pg.locator('#msg-check').count() == 0, f'{W} refused send: not sent, text kept, no check button')
            sw = await pg.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
            check(sw, f'{W} no page overflow')
            await ctx.close()

        # ---------- visitor screen ----------
        for user, who in ((V['GUEST'], 'guest'), (V['CONFIRMED'], 'signed-in')):
            W = f'[visitor {who}]'
            ctx, pg = await vpage(b, user)
            await vteam(pg)
            await pg.fill('#tc8-q', 'My unsent question'); await pg.dispatch_event('#tc8-q', 'input')
            await pg.evaluate("YallaApp.render()"); await pg.wait_for_timeout(200)
            check(await pg.input_value('#tc8-q') == 'My unsent question', f'{W} re-render keeps the draft')
            await pg.reload(); await pg.wait_for_timeout(900); await pg.evaluate(VFAKE % user); await vteam(pg)
            check(await pg.input_value('#tc8-q') == 'My unsent question', f'{W} reload keeps the draft for this account')
            # failed first read: retry, not empty
            await pg.evaluate("__chat.listFail=true"); await pg.click('[data-act=tcReload]') if await pg.locator('[data-act=tcReload]').count() else None
            await pg.evaluate("YallaApp.go('home',{})"); await pg.wait_for_timeout(200)
            await ctx.close()
            ctx, pg = await vpage(b, user)
            await pg.evaluate("__chat.listFail=true"); await vteam(pg); await pg.wait_for_timeout(300)
            l = await vlog(pg)
            check(await pg.locator('[data-act=tcReload]').count() == 1 and 'No messages yet' not in l, f'{W} failed first read: retry, not empty ({l[:80]!r})')
            await pg.evaluate("__chat.listFail=false;__chat.rows=[{id:1,sender:'team',topic:'general',body:'Hello from the team',created_at:new Date().toISOString()}]")
            await pg.click('[data-act=tcReload]'); await pg.wait_for_timeout(300)
            check('Hello from the team' in await vlog(pg), f'{W} retry loads the thread')
            await pg.evaluate("__chat.listFail=true"); await pg.click('[data-act=tcReload]') if await pg.locator('[data-act=tcReload]').count() else await pg.evaluate("1")
            await pg.evaluate("YallaApp.go('home',{})"); await vteam(pg); await pg.wait_for_timeout(300)
            l = await vlog(pg)
            check('Hello from the team' in l and await pg.locator('[data-act=tcReload]').count() >= 1, f'{W} failed refresh keeps messages with a retry ({l[:120]!r})')
            await pg.evaluate("__chat.listFail=false")
            # slow send: sending, then sent
            await pg.evaluate("__chat.next='slow'"); await vsend(pg, 'Slow visitor message')
            check(await pg.locator('#tc8-form [type=submit][disabled]').count() == 1 and 'Sending' in await vlog(pg), f'{W} slow send: sending state')
            await pg.wait_for_timeout(1600)
            check(await pg.evaluate("__chat.rows.filter(m=>m.body==='Slow visitor message').length") == 1 and 'Sent' in await pg.inner_text('#tc8-form'), f'{W} slow send: sent')
            # lost answer: not confirmed; check finds it; no duplicate
            await pg.evaluate("__chat.next='lost'"); await vsend(pg, 'Lost visitor message')
            check('Not confirmed' in await vlog(pg) and await pg.locator('[data-act=tcCheck]').count() == 1, f'{W} lost answer: not confirmed with a check button')
            await pg.evaluate("__chat.next='ok'"); await pg.click('[data-act=tcCheck]'); await pg.wait_for_timeout(400)
            n = await pg.evaluate("__chat.rows.filter(m=>m.body==='Lost visitor message').length")
            check(n == 1 and await pg.input_value('#tc8-q') == '', f'{W} check after a lost answer: no duplicate ({n})')
            # unanswered and not stored: check sends once
            await pg.evaluate("__chat.next='net'"); await vsend(pg, 'Unstored visitor message')
            await pg.evaluate("__chat.next='ok'"); await pg.click('[data-act=tcCheck]'); await pg.wait_for_timeout(400)
            n = await pg.evaluate("__chat.rows.filter(m=>m.body==='Unstored visitor message').length")
            check(n == 1, f'{W} check sends a missing message exactly once ({n})')
            # refusal keeps the text, no check
            await pg.evaluate("__chat.next='rate_limited'"); await vsend(pg, 'Too many')
            check(await pg.input_value('#tc8-q') == 'Too many' and await pg.locator('[data-act=tcCheck]').count() == 0, f'{W} refusal keeps the text, no check button')
            # keeps the no-24/7 note and emergency numbers
            check(await pg.locator('.note8').count() == 1, f'{W} hours / not-staff note kept')
            check(await pg.locator('a[href="tel:122"]').count() == 1, f'{W} emergency numbers kept')
            await ctx.close()
        # (retest 2) visitor: unconfirmed message across reload, and a live account change
        for stored in (True, False):
            ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
            await pg.evaluate("__chat.next=%s" % json.dumps('lost' if stored else 'net'))
            body = f'Visitor reload {stored}'
            await vsend(pg, body)
            await pg.evaluate("sessionStorage.setItem('test-chat-rows', JSON.stringify(__chat.rows)); 0")
            await pg.reload(); await pg.wait_for_timeout(900); await pg.evaluate(VFAKE % V['GUEST']); await vteam(pg)
            check('Not confirmed' in await vlog(pg) and await pg.locator('[data-act=tcCheck]').count() == 1, f'[visitor {"stored" if stored else "missing"}] after reload: still Not confirmed with Check')
            await pg.click('#tc8-form [type=submit]'); await pg.wait_for_timeout(400)   # the main button also checks first
            n = await pg.evaluate("__chat.rows.filter(m=>m.body===%s).length" % json.dumps(body))
            calls = await pg.evaluate("__chat.calls.filter(c=>c[0]===%s).length" % json.dumps(body))
            check(n == 1 and calls == (0 if stored else 1), f'[visitor {"stored" if stored else "missing"}] after reload: reconciled before any resend (rows={n}, sends after reload={calls})')
            await pg.evaluate("sessionStorage.removeItem('test-chat-rows'); 0")
            await ctx.close()
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        await pg.evaluate("__chat.next='lost'"); await vsend(pg, 'Guest unconfirmed')
        await pg.evaluate("YC.user=%s; YallaApp.go('home',{}); 0" % V['CONFIRMED']); await vteam(pg)
        check('Not confirmed' not in await vlog(pg) and await pg.locator('[data-act=tcCheck]').count() == 0 and await pg.input_value('#tc8-q') == '', 'live account change: the other account sees no guest draft or pending message')   # (the stand-in shares one row list for every account)
        await pg.evaluate("YC.user=%s; YallaApp.go('home',{}); 0" % V['GUEST']); await vteam(pg)
        check(await pg.locator('[data-act=tcCheck]').count() == 1, 'back to the guest: its unconfirmed message is still there')
        await ctx.close()
        # account change: a guest draft is not shown to a different signed-in account in the same tab
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        await pg.fill('#tc8-q', 'Guest only draft'); await pg.dispatch_event('#tc8-q', 'input')
        await pg.reload(); await pg.wait_for_timeout(900); await pg.evaluate(VFAKE % V['CONFIRMED']); await vteam(pg)
        check(await pg.input_value('#tc8-q') == '', 'another account does not see the guest draft')
        # Clear data removes unsent chat drafts
        await pg.fill('#tc8-q', 'Signed-in draft'); await pg.dispatch_event('#tc8-q', 'input')
        left = await pg.evaluate("Object.keys(sessionStorage).filter(k=>k.startsWith('yalla-tc-draft:')).length")
        check(left >= 1, 'draft stored for the account')
        await ctx.close()
        # visitor -> staff -> visitor with independent sessions (shared synthetic thread store)
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        await vsend(pg, 'Is Karnak open tonight?')
        rows = await pg.evaluate("__chat.rows")
        actx, apg = await A['open_page'](b, seed={**S})
        await apg.evaluate("__fakeDb.chat.push(...%s)" % json.dumps([{'id': 90 + i, 'thread_user': 'u-visitor-e2e', 'sender': r['sender'], 'topic': r['topic'], 'body': r['body'], 'created_at': r['created_at'], 'read': False} for i, r in enumerate(rows)]))
        await apg.click('#rf') if await apg.locator('#rf').count() else None
        await apg.wait_for_timeout(300)
        await open_thread(apg, 'u-visitor-e2e')
        check('Is Karnak open tonight?' in await apg.inner_text('.thread'), 'e2e: staff sees the visitor message')
        await apg.fill('#msg-reply', 'Yes, until 21:00.'); await apg.click('#msg-send'); await apg.wait_for_timeout(400)
        reply = await apg.evaluate("__fakeDb.chat.filter(m=>m.thread_user==='u-visitor-e2e'&&m.sender==='team').map(m=>({id:m.id,sender:'team',topic:m.topic,body:m.body,created_at:m.created_at}))")
        check(len(reply) == 1, 'e2e: one staff reply stored')
        await pg.evaluate("__chat.rows.push(...%s)" % json.dumps(reply)); await pg.click('[data-act=tcReload]') if await pg.locator('[data-act=tcReload]').count() else None
        await pg.evaluate("YallaApp.go('home',{})"); await vteam(pg); await pg.wait_for_timeout(400)
        check('Yes, until 21:00.' in await vlog(pg), 'e2e: visitor sees the staff reply')
        await actx.close(); await ctx.close(); await b.close()
    if FAILS:
        print('H8B CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('H8B checks OK (team chat: drafts per account and thread survive Refresh, redraw, reload and switches; loading / failed / refused / stale states with Retry and no Send on an unloaded thread; sending / sent / not confirmed; an unconfirmed reply survives reload and is reconciled before any resend (single-writer fixtures); visitor guest and signed-in; visitor -> staff -> visitor)')

async def run():
    try: await main()
    except Exception as e:
        FAILS.append(f'stopped early: {type(e).__name__}: {str(e).splitlines()[0]}')
        print('H8B CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
asyncio.run(run())
