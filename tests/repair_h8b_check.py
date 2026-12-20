"""Retest H8B: chat with the Yalla team (human support), staff dashboard and visitor screen, with in-browser fakes
(no network, synthetic sessions). Drafts survive Refresh, re-renders, reloads and thread switches and are kept per
account; loading / failed / stale / confirmed-empty threads look different and a failed read shows Retry, never
"No messages", with no Send; sending / sent / not confirmed are distinct; a retry after an unanswered send checks
the thread first and never duplicates; visitor -> staff -> visitor with independent sessions."""
import asyncio, json, pathlib, re, sys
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
  // sprint 4: __chat.paged = newest-first pages of 100 (20261221_02); __chat.legacyCap = older server: oldest 200 only
  chatList: async (before) => { if (before != null && __chat.olderDelay) await new Promise(r => setTimeout(r, __chat.olderDelay)); __chat.listCalls = (__chat.listCalls || 0) + 1; if (__chat.listFail) return { ok: false };
    const all = JSON.parse(JSON.stringify(__chat.rows)).sort((x, y) => x.id - y.id);
    if (__chat.paged) { const below = all.filter(m => before == null || m.id < before).reverse(); return { ok: true, rows: below.slice(0, 100).reverse(), more: below.length > 100, complete: true }; }
    if (__chat.legacyCap) return before ? { ok: true, rows: [], more: false, complete: false } : { ok: true, rows: all.slice(0, 200), more: false, complete: all.length < 200 };
    return { ok: true, rows: all, more: false, complete: true }; },
  // retest 3: per-attempt references like migration 20261221_01; __chat.noIds = backend without it; __chat.statusFail = lookup fails
  chatSend: async (b, t, cid) => { __chat.calls.push([b, t, cid || null]); const c = __chat.next;
    const legacy = !cid || !!__chat.noIds;
    if (!legacy) { const had = __chat.rows.find(m => m.client_id === cid); if (had) return { ok: true, id: had.id }; }
    const store = () => __chat.rows.push({ id: __chat.rows.length + 1, sender: 'visitor', topic: t, body: b, created_at: new Date().toISOString(), client_id: legacy ? null : cid });
    if (legacy) { const r0 = await (async () => {
      if (c === 'slow') { await new Promise(r => setTimeout(r, 1500)); store(); return { ok: true }; }
      if (c === 'lost') { store(); return { ok: false, code: 'uncertain' }; }
      if (c === 'net') return { ok: false, code: 'uncertain' };
      if (c !== 'ok') return { ok: false, code: c };
      store(); return { ok: true }; })(); return { ...r0, legacy: true }; }
    if (c === 'slow') { await new Promise(r => setTimeout(r, 1500)); store(); return { ok: true }; }
    if (c === 'lost') { store(); throw new TypeError('Failed to fetch'); }
    if (c === 'net') return { ok: false, code: 'uncertain' };
    if (c !== 'ok') return { ok: false, code: c };
    store(); return { ok: true }; },
  chatStatus: async cid => { __chat.statusCalls = (__chat.statusCalls || 0) + 1; if (__chat.noIds) return { ok: false, legacy: true }; if (__chat.statusFail) return { ok: false }; if (__chat.unknown) return { ok: false, unknown: true };
    const m = __chat.rows.find(x => x.client_id === cid && x.sender === 'visitor'); return m ? { ok: true, stored: true, id: m.id } : { ok: true, stored: false }; },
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

async def h1_same_tab(b, S):
    # H1 (retest 3) Clear data covers the team dashboard's text in the same tab too
    ctx, pg = await A['open_page'](b, seed={**S, 'lostRpc': {'team_reply': True}})
    await open_thread(pg); await pg.fill('#msg-reply', 'Staff unconfirmed'); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
    await pg.click('#msg-back'); await pg.wait_for_timeout(200); await open_thread(pg, 'u-visitor-chat-1'); await pg.fill('#msg-reply', 'Staff draft text'); await pg.wait_for_timeout(100)
    staff = await pg.evaluate("Object.keys(sessionStorage).filter(k=>k.startsWith('yalla-staff-')).sort()")
    check(len(staff) >= 3, f'H1 setup: staff draft, unconfirmed reply and open thread stored ({staff})')
    async def blank(r): await r.fulfill(body='window.YALLA_CONFIG={};', content_type='application/javascript')
    await ctx.route('**/config.js', blank)
    await pg.goto(A['BASE']); await pg.wait_for_timeout(500)
    await pg.evaluate("localStorage.setItem('yalla-demo-v1', JSON.stringify({lang:'en',langChosen:true,onboarded:true,currency:'EGP',itin:[[]],bookings:[],reports:[],profile:{name:'T',days:3,purpose:'ancient',who:'solo',budget:'mid',interests:['history']}})); sessionStorage.setItem('yalla-splash','1'); sessionStorage.setItem('yalla-tc-draft:guest','Visitor text'); 0")
    await pg.reload(); await pg.wait_for_timeout(900)
    async def vclear(pg):
        await pg.evaluate("window.__toasts=[];new MutationObserver(m=>m.forEach(x=>x.addedNodes.forEach(n=>{if(n.nodeType===1&&/toast/.test(n.className))__toasts.push(n.textContent)}))).observe(document.body,{childList:true,subtree:true}); YallaApp.go('settings'); 0")
        await pg.wait_for_timeout(400); await pg.click('[data-act=resetAll]'); await pg.wait_for_timeout(200); await pg.click('[data-act=resetAll]'); await pg.wait_for_timeout(500)
        return ' '.join(await pg.evaluate("__toasts"))
    await pg.evaluate("(()=>{const r=Storage.prototype.removeItem;Storage.prototype.removeItem=function(k){if(this===sessionStorage&&String(k).startsWith('yalla-staff-pend:'))throw new DOMException('denied','SecurityError');return r.call(this,k)}})(); 0")
    msg = await vclear(pg)
    left = await pg.evaluate("Object.keys(sessionStorage).filter(k=>k.startsWith('yalla-staff-pend:')).length")
    check('could not be fully cleared' in msg and 'Cleared from this phone' not in msg and left == 1, f'H1 refused staff-key removal: partial, not "cleared" ({msg[:90]!r}, pending left={left})')
    await pg.reload(); await pg.wait_for_timeout(900)
    msg = await vclear(pg)
    left = await pg.evaluate("Object.keys(sessionStorage).filter(k=>k.startsWith('yalla-staff-')||k.startsWith('yalla-tc-'))")
    check('Cleared from this phone' in msg and 'Other open Yalla tabs' in msg and not left, f'H1 retry: visitor and staff text gone, then "cleared" with the other-tabs limit ({msg[-120:]!r}, left={left})')
    await ctx.unroute('**/config.js', blank)
    await pg.goto(A['BASE'] + 'admin.html'); await pg.wait_for_timeout(900)
    reopened = await pg.locator('#msg-reply').count()
    await open_thread(pg)
    t = await tv(pg)
    check(reopened == 0 and await pg.input_value('#msg-reply') == '' and 'Not confirmed' not in t and await pg.locator('#msg-check').count() == 0, 'H1 admin reopened after clear: no open thread, draft or pending reply')
    await open_thread(pg, 'u-visitor-chat-1') if await pg.locator('#msg-back').count() == 0 else None
    if await pg.locator('#msg-back').count(): await pg.click('#msg-back'); await pg.wait_for_timeout(200); await open_thread(pg, 'u-visitor-chat-1')
    check(await pg.input_value('#msg-reply') == '', 'H1 the other thread\'s staff draft is gone too')
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        S = A['SEED']
        if os.environ.get('ONLY_H1') == '1':
            await h1_same_tab(b, S); await b.close()
            if FAILS: print('H8B CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
            print('H1 same-tab staff+visitor clear OK'); return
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
            await pg.evaluate("__fakeDb.failRpc={team_reply_status:'net', team_reply:'net'}"); await pg.click('#msg-check'); await pg.wait_for_timeout(400)
            check('Nothing was sent again' in await tv(pg) and await count_body(pg, 'Never arrived') == 0, f'{W} a check that cannot ask about the attempt sends nothing')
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
            # S10 (retest 3) the recovery note is written before sending; text is never proof of delivery
            async def rpc_n(pg, name): return len(await A['rpcs'](pg, name))
            REFUSE = "(()=>{const s=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(this===sessionStorage&&String(k).startsWith('yalla-staff-pend:'))throw new DOMException('quota','QuotaExceededError');return s.call(this,k,v)}})(); 0"
            ctx, pg = await A['open_page'](b, width=width, seed={**S})
            await open_thread(pg); await pg.evaluate(REFUSE); n0 = await rpc_n(pg, 'team_reply')
            await pg.fill('#msg-reply', 'Note refused'); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
            check('could not keep a recovery note' in await tv(pg) and await rpc_n(pg, 'team_reply') == n0 and await count_body(pg, 'Note refused') == 0 and await pg.input_value('#msg-reply') == 'Note refused',
                  f'{W} note refused: not sent, no write request, text kept')
            await pg.reload(); await pg.wait_for_timeout(900)
            check(await pg.locator('#msg-check').count() == 0 and 'Not confirmed' not in await tv(pg) and await count_body(pg, 'Note refused') == 0, f'{W} note refused: after reload nothing pending and nothing stored')
            await ctx.close()
            # failed status lookup: still Not confirmed, no write
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'lostRpc': {'team_reply': True}})
            await open_thread(pg); await pg.fill('#msg-reply', 'Lookup fails'); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
            await pg.evaluate("__fakeDb.lostRpc={}; __fakeDb.failRpc={team_reply_status:'net'}"); n0 = await rpc_n(pg, 'team_reply')
            await pg.click('#msg-check'); await pg.wait_for_timeout(400)
            check(await rpc_n(pg, 'team_reply') == n0 and await pg.locator('#msg-check').count() == 1 and await count_body(pg, 'Lookup fails') == 1, f'{W} failed lookup: still unconfirmed, no write request')
            await ctx.close()
            # same text from another writer while this attempt is missing: the attempt is still treated as missing (sent once)
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'failRpc': {'team_reply': 'net'}})
            await open_thread(pg); await pg.fill('#msg-reply', 'Same words'); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
            await pg.evaluate(f"__fakeDb.failRpc={{}}; __fakeDb.chat.push({{id:900,thread_user:{json.dumps(TH)},sender:'team',topic:'booking',body:'Same words',team_member:'other',created_at:new Date().toISOString(),read:false,client_id:null}}); 0")
            await pg.click('#msg-check'); await pg.wait_for_timeout(500)
            check(await count_body(pg, 'Same words') == 2 and 'Sent.' in await tv(pg), f'{W} same text by another writer is not taken as this attempt ({await count_body(pg, "Same words")} rows)')
            await ctx.close()
            # long history: the stored attempt is found by its reference, not by scanning the thread
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'lostRpc': {'team_reply': True}})
            await open_thread(pg)
            await pg.evaluate(f"for(let i=0;i<700;i++)__fakeDb.chat.unshift({{id:-1-i,thread_user:{json.dumps(TH)},sender:'visitor',topic:'trip',body:'old '+i,created_at:'2026-01-01T00:00:00Z',read:true}}); 0")
            await pg.fill('#msg-reply', 'Deep in history'); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
            await pg.evaluate("__fakeDb.lostRpc={}; 0"); await pg.click('#msg-check'); await pg.wait_for_timeout(500)
            check(await count_body(pg, 'Deep in history') == 1 and 'It had arrived' in await tv(pg), f'{W} long history (700+ rows): found by reference, no resend')
            await ctx.close()
            # backend without references: never resolved automatically; the person decides
            for stored in (True, False):
                ctx, pg = await A['open_page'](b, width=width, seed={**S, 'clientIds': False, ('lostRpc' if stored else 'failRpc'): {'team_reply': True if stored else 'net'}})
                await pg.add_init_script("if(sessionStorage.getItem('test-chat'))window.__fakeDb.chat=JSON.parse(sessionStorage.getItem('test-chat'))")
                await open_thread(pg); body = f'Legacy {stored}'
                await pg.fill('#msg-reply', body); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
                await pg.evaluate("sessionStorage.setItem('test-chat', JSON.stringify(__fakeDb.chat)); 0")
                await pg.reload(); await pg.wait_for_timeout(900)
                await pg.evaluate("__fakeDb.failRpc={}; __fakeDb.lostRpc={}; 0"); n0 = await rpc_n(pg, 'team_reply'); c0 = await count_body(pg, body)
                await pg.click('#msg-check'); await pg.wait_for_timeout(500)
                check(await pg.locator('#msg-mine').count() == 1 and await pg.locator('#msg-again').count() == 1 and await rpc_n(pg, 'team_reply') == n0 and await count_body(pg, body) == c0,
                      f'{W} [legacy {"stored" if stored else "missing"}] Check asks the person; no automatic resend')
                await pg.click('#msg-mine' if stored else '#msg-again'); await pg.wait_for_timeout(500)
                check(await count_body(pg, body) == 1 and await pg.locator('#msg-check, #msg-mine').count() == 0, f'{W} [legacy {"stored" if stored else "missing"}] the person\'s choice leaves exactly one reply')
                await pg.evaluate("sessionStorage.removeItem('test-chat'); 0")
                await ctx.close()
            # S11 (sprint 4) honest fallback history (staff)
            def fill(n, extra=''): return f"for(let i=1;i<={n};i++)__fakeDb.chat.push({{id:1000+i,thread_user:{json.dumps(TH)},sender:i%3?'visitor':'team',topic:'trip',body:'hist '+i,created_at:new Date(Date.now()-86400000+i*1000).toISOString(),read:true}}); {extra} 0"
            # failed refresh in legacy mode: stays unconfirmed, nothing to decide on, nothing sent
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'clientIds': False, 'lostRpc': {'team_reply': True}})
            await open_thread(pg); await pg.fill('#msg-reply', 'Legacy refresh fails'); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
            await pg.evaluate("__fakeDb.lostRpc={}; __fakeDb.failRpc={team_thread:'net'}; 0"); n0 = await rpc_n(pg, 'team_reply')
            await pg.click('#msg-check'); await pg.wait_for_timeout(400)
            check(await pg.locator('#msg-mine, #msg-again, #msg-keep').count() == 0 and await pg.locator('#msg-check').count() == 1 and await rpc_n(pg, 'team_reply') == n0 and 'Nothing was sent again' in await tv(pg), f'{W} legacy + failed refresh: still Not confirmed, no choice offered, nothing sent')
            await ctx.close()
            # older server, history beyond its 500-row cap: marked incomplete; no "send again" on a missing row
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'clientIds': False, 'pages': False, 'lostRpc': {'team_reply': True}})
            await pg.evaluate(fill(600)); await open_thread(pg)
            check('only shows its first 500 messages' in await tv(pg), f'{W} capped legacy history is labelled incomplete')
            await pg.fill('#msg-reply', 'Beyond the cap'); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
            await pg.evaluate("__fakeDb.lostRpc={}; 0"); n0 = await rpc_n(pg, 'team_reply')
            await pg.click('#msg-check'); await pg.wait_for_timeout(400)
            check(await pg.locator('#msg-keep').count() == 1 and await pg.locator('#msg-again').count() == 0 and await rpc_n(pg, 'team_reply') == n0, f'{W} capped list: no "send again", nothing sent')
            await pg.click('#msg-keep'); await pg.wait_for_timeout(300)
            check(await pg.input_value('#msg-reply') == 'Beyond the cap' and await count_body(pg, 'Beyond the cap') == 1 and await pg.locator('#msg-check, #msg-keep').count() == 0, f'{W} "keep as draft": text kept, nothing sent')
            await ctx.close()
            # paged server: the newest messages are shown and earlier ones are reachable
            ctx, pg = await A['open_page'](b, width=width, seed={**S})
            await pg.evaluate(fill(600)); await open_thread(pg)
            t = await pg.inner_text('.thread'); n_before = t.count('hist ')
            check('hist 600' in t and await pg.locator('#msg-older').count() == 1, f'{W} paged: newest message shown, earlier ones offered')
            await pg.click('#msg-older'); await pg.wait_for_timeout(300)
            check((await pg.inner_text('.thread')).count('hist ') > n_before, f'{W} paged: earlier messages load')
            await ctx.close()
            # identical text from someone else on an older server: still asks the person, never auto-resolved
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'clientIds': False, 'failRpc': {'team_reply': 'net'}})
            await open_thread(pg); await pg.fill('#msg-reply', 'Twin words'); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
            await pg.evaluate(f"__fakeDb.failRpc={{}}; __fakeDb.chat.push({{id:2001,thread_user:{json.dumps(TH)},sender:'team',topic:'trip',body:'Twin words',team_member:'other',created_at:new Date().toISOString(),read:false}}); 0"); n0 = await rpc_n(pg, 'team_reply')
            await pg.click('#msg-check'); await pg.wait_for_timeout(400)
            check(await pg.locator('#msg-mine').count() == 1 and 'It had arrived' not in await tv(pg) and await rpc_n(pg, 'team_reply') == n0, f'{W} identical text on an older server: the person decides, nothing automatic')
            await ctx.close()
            # references not intact on the server ('unknown'): unresolved, nothing sent
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'failRpc': {'team_reply': 'net'}})
            await open_thread(pg); await pg.fill('#msg-reply', 'Identity unknown'); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
            await pg.evaluate("__fakeDb.failRpc={}; __fakeDb.idsLost=true; 0"); n0 = await rpc_n(pg, 'team_reply')
            await pg.click('#msg-check'); await pg.wait_for_timeout(400)
            check('being restored' in await tv(pg) and await pg.locator('#msg-check').count() == 1 and await rpc_n(pg, 'team_reply') == n0, f'{W} status unknown: stays unresolved, nothing sent')
            await ctx.close()
            # S12 (sprint 5) the displayed history is authoritative for manual choices; earlier pages never duplicate or leave gaps
            async def ids_shown(pg): return [int(x) for x in __import__('re').findall(r'hist (\d+)', await pg.inner_text('.thread'))]
            async def refresh(pg): await pg.click('#rf'); await pg.wait_for_timeout(500)
            async def manual_full(pg, body):   # an unstored attempt on an older server, then Check on a complete view
                await open_thread(pg); await pg.fill('#msg-reply', body); await pg.click('#msg-send'); await pg.wait_for_timeout(400)
                await pg.evaluate("__fakeDb.failRpc={}; 0"); await pg.click('#msg-check'); await pg.wait_for_timeout(400)
                return await pg.locator('#msg-again').count() == 1
            # complete-view choice, then the history becomes capped -> only no-write choices remain
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'clientIds': False, 'pages': False, 'failRpc': {'team_reply': 'net'}})
            check(await manual_full(pg, 'Cap later'), f'{W} setup: complete-view choice offered')
            await pg.evaluate(fill(600)); n0 = await rpc_n(pg, 'team_reply'); await refresh(pg)
            check(await pg.locator('#msg-again').count() == 0 and await pg.locator('#msg-keep').count() == 1 and await rpc_n(pg, 'team_reply') == n0, f'{W} capped after the choice: "send again" withdrawn, nothing sent')
            await pg.reload(); await pg.wait_for_timeout(900)
            check(await pg.locator('#msg-again').count() == 0, f'{W} capped choice stays withdrawn after reload')
            await ctx.close()
            # complete-view choice, then a failed read -> back to Not confirmed (Check again), text kept
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'clientIds': False, 'failRpc': {'team_reply': 'net'}})
            check(await manual_full(pg, 'Read fails later'), f'{W} setup: complete-view choice offered')
            await pg.evaluate("__fakeDb.failRpc={team_thread:'net'}; 0"); n0 = await rpc_n(pg, 'team_reply'); await refresh(pg)
            check(await pg.locator('#msg-again, #msg-mine').count() == 0 and await pg.locator('#msg-check').count() == 1 and 'Read fails later' in await tv(pg) and await rpc_n(pg, 'team_reply') == n0, f'{W} failed read after the choice: back to Check, text kept, nothing sent')
            await ctx.close()
            # "send again" re-reads first: if the view is now capped, nothing is sent
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'clientIds': False, 'pages': False, 'failRpc': {'team_reply': 'net'}})
            check(await manual_full(pg, 'Recheck before resend'), f'{W} setup: complete-view choice offered')
            await pg.evaluate(fill(600)); n0 = await rpc_n(pg, 'team_reply')
            await pg.click('#msg-again'); await pg.wait_for_timeout(500)
            check(await rpc_n(pg, 'team_reply') == n0 and await count_body(pg, 'Recheck before resend') == 0 and await pg.locator('#msg-keep').count() == 1, f'{W} "send again" on a view that became capped: re-read, nothing sent')
            await ctx.close()
            # ... and if still complete, it sends exactly once
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'clientIds': False, 'failRpc': {'team_reply': 'net'}})
            check(await manual_full(pg, 'Still complete'), f'{W} setup: complete-view choice offered')
            n0 = await rpc_n(pg, 'team_reply'); await pg.click('#msg-again'); await pg.wait_for_timeout(500)
            check(await rpc_n(pg, 'team_reply') == n0 + 1 and await count_body(pg, 'Still complete') == 1, f'{W} "send again" on a still-complete view: exactly one send')
            await ctx.close()
            # a delayed earlier page that comes back after a refresh is dropped; every row stays reachable exactly once
            ctx, pg = await A['open_page'](b, width=width, seed={**S})
            await pg.evaluate(fill(650)); await open_thread(pg)
            await pg.evaluate("__fakeDb.olderDelay=1500; 0"); await pg.click('#msg-older'); await pg.wait_for_timeout(150)
            await pg.evaluate(f"__fakeDb.chat.push({{id:1651,thread_user:{json.dumps(TH)},sender:'visitor',topic:'trip',body:'hist 651',created_at:new Date().toISOString(),read:false}}); 0")
            await refresh(pg); await pg.wait_for_timeout(1700); await pg.evaluate("__fakeDb.olderDelay=0; 0")
            for _ in range(10):
                if not await pg.locator('#msg-older').count(): break
                await pg.click('#msg-older'); await pg.wait_for_timeout(250)
            shown = await ids_shown(pg)
            check(len(shown) == len(set(shown)) and set(range(1, 652)) <= set(shown), f'{W} delayed earlier page + refresh: all 651 rows reachable, none twice (shown {len(shown)}, unique {len(set(shown))}, missing {sorted(set(range(1,652))-set(shown))[:5]})')
            await ctx.close()
            # an earlier page pending while switching threads never lands in the other thread
            ctx, pg = await A['open_page'](b, width=width, seed={**S})
            await pg.evaluate(fill(650)); await open_thread(pg)
            await pg.evaluate("__fakeDb.olderDelay=1200; 0"); await pg.click('#msg-older'); await pg.wait_for_timeout(100)
            await pg.click('#msg-back'); await pg.wait_for_timeout(100); await open_thread(pg, 'u-visitor-chat-1'); await pg.wait_for_timeout(1500)
            check('hist ' not in await pg.inner_text('.thread'), f'{W} pending earlier page dropped after a thread switch')
            await ctx.close()
            # S13 (sprint 6) references removed (20261221_01 taken out) while pages (20261221_02) remain: a newest page is not
            # the whole thread. The committed reply is older than the newest page -> no "send again", nothing written,
            # until earlier pages cover the time of the attempt; then an explicit resend writes exactly once.
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'lostRpc': {'team_reply': True}})
            await open_thread(pg); await pg.fill('#msg-reply', 'Old committed reply'); await pg.click('#msg-send'); await pg.wait_for_timeout(500)
            check(await count_body(pg, 'Old committed reply') == 1 and await pg.locator('#msg-check').count() == 1, f'{W} S13 setup: reply stored, answer lost, Not confirmed')
            await pg.evaluate(f"__fakeDb.lostRpc={{}}; __fakeDb.clientIds=false; __fakeDb.chat.forEach(m=>{{m.client_id=null}}); for(let i=1;i<=650;i++)__fakeDb.chat.push({{id:2000+i,thread_user:{json.dumps(TH)},sender:i%3?'visitor':'team',topic:'trip',body:'newer '+i,created_at:new Date(Date.now()+i*1000).toISOString(),read:true}}); 0")
            n0 = await rpc_n(pg, 'team_reply'); await pg.click('#msg-check'); await pg.wait_for_timeout(600)
            th_text = await pg.inner_text('.thread')
            check(await pg.locator('#msg-again').count() == 0 and await pg.locator('#msg-keep').count() == 1 and await pg.locator('#msg-older').count() == 1
                  and await rpc_n(pg, 'team_reply') == n0 and 'Earlier messages are not all shown' in await tv(pg),
                  f'{W} S13 newest page only: no "send again", no-write choices and Show earlier offered, nothing written (again={await pg.locator("#msg-again").count()} keep={await pg.locator("#msg-keep").count()} older={await pg.locator("#msg-older").count()} writes={await rpc_n(pg, "team_reply") - n0})')
            again_early = False
            for _ in range(6):
                if await pg.locator('#msg-again').count() or not await pg.locator('#msg-older').count(): break
                await pg.click('#msg-older'); await pg.wait_for_timeout(300)
                if await pg.locator('#msg-again').count() and len(set(re.findall(r'newer (\d+)', await pg.inner_text('.thread')))) < 650: again_early = True
            th_text = await pg.inner_text('.thread')
            check(await pg.locator('#msg-again').count() == 1 and len(set(re.findall(r'newer (\d+)', th_text))) == 650 and await rpc_n(pg, 'team_reply') == n0 and not again_early,
                  f'{W} S13 "send again" appears only once earlier pages cover the attempt (the committed reply is then visible); still nothing written')
            await pg.click('#msg-again'); await pg.wait_for_timeout(600)
            check(await rpc_n(pg, 'team_reply') == n0 + 1 and await count_body(pg, 'Old committed reply') == 2, f'{W} S13 deliberate resend on a covered view: exactly one write')
            await ctx.close()
            # S13b the earlier pages a person opened stay shown across refreshes, so coverage is not lost by a poll
            ctx, pg = await A['open_page'](b, width=width, seed={**S})
            await pg.evaluate(fill(650)); await open_thread(pg); await pg.click('#msg-older'); await pg.wait_for_timeout(300)
            before = len(await ids_shown(pg)); await refresh(pg); after = await ids_shown(pg)
            check(before == 400 and len(after) == 400 and len(set(after)) == 400, f'{W} S13b earlier pages kept after a refresh ({before} -> {len(after)})')
            await ctx.close()
            # S14 (sprint 6) references not intact on the server: a reply is not stored ('unknown'); text kept, unresolved
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'idsLost': True})
            await open_thread(pg); await pg.fill('#msg-reply', 'While lost'); await pg.click('#msg-send'); await pg.wait_for_timeout(500)
            check(await count_body(pg, 'While lost') == 0 and await pg.locator('#msg-check').count() == 1 and 'replies are paused' in await tv(pg), f'{W} S14 server references lost: nothing stored, Not confirmed, text kept')
            await pg.click('#msg-check'); await pg.wait_for_timeout(500)
            check(await count_body(pg, 'While lost') == 0 and await pg.locator('#msg-again, #msg-mine').count() == 0 and await pg.locator('#msg-check').count() == 1, f'{W} S14 Check while lost: still unresolved, nothing sent')
            await ctx.close()
            # S15 (sprint 7) the original arrives during the final check (delayed commit, lost answer): the choice is withdrawn,
            # the fresh history is shown, nothing is written until the person decides again
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'clientIds': False, 'failRpc': {'team_reply': 'net'}})
            check(await manual_full(pg, 'Delayed commit reply'), f'{W} S15 setup: complete-view choice offered')
            n0 = await rpc_n(pg, 'team_reply')
            await pg.evaluate(f"__fakeDb.chat.push({{id:__fakeDb.chat.reduce((x,y)=>Math.max(x,y.id),0)+1,thread_user:{json.dumps(TH)},sender:'team',topic:'trip',body:'Delayed commit reply',team_member:'team',created_at:new Date().toISOString(),read:false,client_id:null}}); 0")
            await pg.click('#msg-again'); await pg.wait_for_timeout(600)
            check(await rpc_n(pg, 'team_reply') == n0 and await count_body(pg, 'Delayed commit reply') == 1 and 'New messages appeared' in await tv(pg) and await pg.locator('#msg-mine').count() == 1,
                  f'{W} S15 the original appeared in the final read: choice withdrawn, fresh history shown, nothing written')
            await pg.click('#msg-mine'); await pg.wait_for_timeout(300)
            check(await rpc_n(pg, 'team_reply') == n0 and await count_body(pg, 'Delayed commit reply') == 1 and await pg.locator('#msg-again, #msg-check').count() == 0, f'{W} S15 then "Yes, it is there": still one message, nothing written')
            await ctx.close()
            ctx, pg = await A['open_page'](b, width=width, seed={**S, 'clientIds': False, 'failRpc': {'team_reply': 'net'}})
            check(await manual_full(pg, 'Unrelated arrival'), f'{W} S15b setup: complete-view choice offered')
            n0 = await rpc_n(pg, 'team_reply')
            await pg.evaluate(f"__fakeDb.chat.push({{id:__fakeDb.chat.reduce((x,y)=>Math.max(x,y.id),0)+1,thread_user:{json.dumps(TH)},sender:'visitor',topic:'trip',body:'Visitor writes meanwhile',created_at:new Date().toISOString(),read:false}}); 0")
            await pg.click('#msg-again'); await pg.wait_for_timeout(600); n1 = await rpc_n(pg, 'team_reply')
            await pg.click('#msg-again'); await pg.wait_for_timeout(600)
            check(n1 == n0 and await rpc_n(pg, 'team_reply') == n0 + 1 and await count_body(pg, 'Unrelated arrival') == 1, f'{W} S15b any change withdraws the first click; a second deliberate click on the unchanged view writes once')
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
        # (retest 3) visitor: note written before sending; references, failed lookup, same text, backend without references
        sends = lambda body: "__chat.calls.filter(c=>c[0]===%s).length" % json.dumps(body)
        rowsn = lambda body: "__chat.rows.filter(m=>m.body===%s).length" % json.dumps(body)
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        await pg.evaluate("(()=>{const s=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(this===sessionStorage&&String(k).startsWith('yalla-tc-pend:'))throw new DOMException('quota','QuotaExceededError');return s.call(this,k,v)}})(); 0")
        await vsend(pg, 'Visitor note refused')
        check(await pg.evaluate(sends('Visitor note refused')) == 0 and await pg.input_value('#tc8-q') == 'Visitor note refused' and 'safety note' in await pg.inner_text('#tc8-form'), '[visitor] note refused: not sent, no write request, text kept')
        await ctx.close()
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        await pg.evaluate("__chat.next='lost'"); await vsend(pg, 'Visitor lookup fails')
        await pg.evaluate("__chat.next='ok'; __chat.statusFail=true; 0"); await pg.click('[data-act=tcCheck]'); await pg.wait_for_timeout(400)
        check(await pg.evaluate(sends('Visitor lookup fails')) == 1 and await pg.locator('[data-act=tcCheck]').count() == 1 and await pg.evaluate(rowsn('Visitor lookup fails')) == 1, '[visitor] failed lookup: still unconfirmed, no second write request')
        await ctx.close()
        # the observed case: a different-topic row with the same text must not count as this attempt
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        await pg.evaluate("__chat.next='net'"); await vsend(pg, 'Same visitor words')
        await pg.evaluate("__chat.next='ok'; __chat.rows.push({id:500,sender:'visitor',topic:'booking',body:'Same visitor words',created_at:new Date().toISOString(),client_id:null}); 0")
        await pg.click('[data-act=tcCheck]'); await pg.wait_for_timeout(400)
        check(await pg.evaluate(rowsn('Same visitor words')) == 2 and await pg.evaluate(sends('Same visitor words')) == 2, f'[visitor] same text in another row is not proof: the missing attempt is sent once (rows={await pg.evaluate(rowsn("Same visitor words"))})')
        await ctx.close()
        # backend without references: Check asks the person, never resends on its own
        for stored in (True, False):
            ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
            await pg.evaluate("__chat.noIds=true; __chat.next=%s; 0" % json.dumps('lost' if stored else 'net'))
            body = f'Visitor legacy {stored}'; await vsend(pg, body)
            await pg.evaluate("__chat.next='ok'; 0"); n0 = await pg.evaluate(sends(body))
            await pg.click('[data-act=tcCheck]'); await pg.wait_for_timeout(400)
            check(await pg.locator('[data-act=tcMine]').count() == 1 and await pg.evaluate(sends(body)) == n0, f'[visitor legacy {"stored" if stored else "missing"}] Check asks the person; no automatic resend')
            await pg.click('[data-act=tcMine]' if stored else '[data-act=tcAgain]'); await pg.wait_for_timeout(400)
            check(await pg.evaluate(rowsn(body)) == 1 and await pg.locator('[data-act=tcCheck],[data-act=tcMine]').count() == 0, f'[visitor legacy {"stored" if stored else "missing"}] one message after the person\'s choice')
            await ctx.close()
        # a send still in flight when this phone is cleared writes nothing back
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        await pg.evaluate("localStorage.setItem('yalla-demo-v1', localStorage.getItem('yalla-demo-v1')||JSON.stringify({lang:'en',onboarded:true})); __chat.next='slow'; 0")
        await pg.fill('#tc8-q', 'In flight at clear'); await pg.click('#tc8-form [type=submit]'); await pg.wait_for_timeout(150)
        await pg.evaluate("YallaApp.go('settings')"); await pg.wait_for_timeout(300)
        await pg.click('[data-act=resetAll]'); await pg.wait_for_timeout(150); await pg.click('[data-act=resetAll]'); await pg.wait_for_timeout(1800)
        left = await pg.evaluate("Object.keys(sessionStorage).filter(k=>k.startsWith('yalla-tc-'))")
        check(not left, f'[visitor] a late answer after Clear data recreates no chat text ({left})')
        await ctx.close()
        # (sprint 4) honest fallback history (visitor)
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        await pg.evaluate("__chat.noIds=true; __chat.next='lost'; 0"); await vsend(pg, 'V legacy refresh fails')
        await pg.evaluate("__chat.next='ok'; __chat.listFail=true; 0"); n0 = await pg.evaluate(sends('V legacy refresh fails'))
        await pg.click('[data-act=tcCheck]'); await pg.wait_for_timeout(400)
        check(await pg.locator('[data-act=tcMine],[data-act=tcAgain],[data-act=tcKeep]').count() == 0 and await pg.locator('[data-act=tcCheck]').count() == 1 and await pg.evaluate(sends('V legacy refresh fails')) == n0, '[visitor] legacy + failed refresh: still Not confirmed, no choice, nothing sent')
        await ctx.close()
        ctx, pg = await vpage(b, V['GUEST'])
        await pg.evaluate("for(let i=1;i<=250;i++)__chat.rows.push({id:i,sender:i%3?'visitor':'team',topic:'trip',body:'vh '+i,created_at:new Date().toISOString(),client_id:null}); __chat.noIds=true; __chat.legacyCap=true; 0"); await vteam(pg)
        check('first 200 messages' in await vlog(pg), '[visitor] capped legacy history is labelled incomplete')
        await pg.evaluate("__chat.next='lost'; 0"); await vsend(pg, 'V beyond cap')
        await pg.evaluate("__chat.next='ok'; 0"); n0 = await pg.evaluate(sends('V beyond cap'))
        await pg.click('[data-act=tcCheck]'); await pg.wait_for_timeout(400)
        check(await pg.locator('[data-act=tcKeep]').count() == 1 and await pg.locator('[data-act=tcAgain]').count() == 0 and await pg.evaluate(sends('V beyond cap')) == n0, '[visitor] capped list: no "send again", nothing sent')
        await pg.click('[data-act=tcKeep]'); await pg.wait_for_timeout(300)
        check(await pg.input_value('#tc8-q') == 'V beyond cap' and await pg.evaluate(rowsn('V beyond cap')) == 1, '[visitor] "keep as draft": text kept, nothing sent')
        await ctx.close()
        ctx, pg = await vpage(b, V['GUEST'])
        await pg.evaluate("for(let i=1;i<=250;i++)__chat.rows.push({id:i,sender:i%3?'visitor':'team',topic:'trip',body:'vp '+i,created_at:new Date().toISOString(),client_id:null}); __chat.paged=true; 0"); await vteam(pg)
        l = await vlog(pg)
        check('vp 250' in l and await pg.locator('[data-act=tcOlder]').count() == 1, '[visitor] paged: newest shown, earlier offered')
        await pg.click('[data-act=tcOlder]'); await pg.wait_for_timeout(300)
        check((await vlog(pg)).count('vp ') > l.count('vp '), '[visitor] paged: earlier messages load')
        await ctx.close()
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        await pg.evaluate("__chat.next='net'; 0"); await vsend(pg, 'V identity unknown')
        await pg.evaluate("__chat.next='ok'; __chat.unknown=true; 0"); n0 = await pg.evaluate(sends('V identity unknown'))
        await pg.click('[data-act=tcCheck]'); await pg.wait_for_timeout(400)
        check('being restored' in await pg.inner_text('#tc8-form') and await pg.locator('[data-act=tcCheck]').count() == 1 and await pg.evaluate(sends('V identity unknown')) == n0, '[visitor] status unknown: unresolved, nothing sent')
        await ctx.close()
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        await pg.evaluate("__chat.noIds=true; __chat.next='net'; 0"); await vsend(pg, 'V twin words')
        await pg.evaluate("__chat.next='ok'; __chat.rows.push({id:900,sender:'visitor',topic:'trip',body:'V twin words',created_at:new Date().toISOString(),client_id:null}); 0"); n0 = await pg.evaluate(sends('V twin words'))
        await pg.click('[data-act=tcCheck]'); await pg.wait_for_timeout(400)
        check(await pg.locator('[data-act=tcMine]').count() == 1 and await pg.evaluate(sends('V twin words')) == n0, '[visitor] identical text on an older server: the person decides, nothing automatic')
        await ctx.close()
        # (sprint 5) visitor: displayed history authoritative for manual choices; paging without duplicates or gaps
        import re as _re
        async def vids(pg, tag): return [int(x) for x in _re.findall(tag + r' (\d+)', await vlog(pg))]
        async def revisit(pg): await pg.evaluate("YallaApp.go('home',{})"); await pg.wait_for_timeout(150); await vteam(pg); await pg.wait_for_timeout(300)
        async def vmanual(pg, body):
            await pg.evaluate("__chat.noIds=true; __chat.next='net'; 0"); await vsend(pg, body)
            await pg.evaluate("__chat.next='ok'; 0"); await pg.click('[data-act=tcCheck]'); await pg.wait_for_timeout(400)
            return await pg.locator('[data-act=tcAgain]').count() == 1
        ctx, pg = await vpage(b, V['GUEST'])
        await pg.evaluate("for(let i=1;i<=10;i++)__chat.rows.push({id:i,sender:'visitor',topic:'trip',body:'vc '+i,created_at:new Date().toISOString(),client_id:null}); __chat.legacyCap=true; 0"); await vteam(pg)
        check(await vmanual(pg, 'V cap later'), '[visitor] setup: complete-view choice offered')
        await pg.evaluate("for(let i=11;i<=260;i++)__chat.rows.push({id:i,sender:'visitor',topic:'trip',body:'vc '+i,created_at:new Date().toISOString(),client_id:null}); 0"); n0 = await pg.evaluate(sends('V cap later'))
        await revisit(pg)
        check(await pg.locator('[data-act=tcAgain]').count() == 0 and await pg.locator('[data-act=tcKeep]').count() == 1 and await pg.evaluate(sends('V cap later')) == n0, '[visitor] capped after the choice: "send again" withdrawn, nothing sent')
        await ctx.close()
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        check(await vmanual(pg, 'V read fails later'), '[visitor] setup: complete-view choice offered')
        await pg.evaluate("__chat.listFail=true; 0"); n0 = await pg.evaluate(sends('V read fails later')); await revisit(pg)
        check(await pg.locator('[data-act=tcAgain],[data-act=tcMine]').count() == 0 and await pg.locator('[data-act=tcCheck]').count() == 1 and await pg.evaluate(sends('V read fails later')) == n0, '[visitor] failed read after the choice: back to Check, nothing sent')
        await ctx.close()
        ctx, pg = await vpage(b, V['GUEST'])
        await pg.evaluate("for(let i=1;i<=10;i++)__chat.rows.push({id:i,sender:'visitor',topic:'trip',body:'vr '+i,created_at:new Date().toISOString(),client_id:null}); __chat.legacyCap=true; 0"); await vteam(pg)
        check(await vmanual(pg, 'V recheck'), '[visitor] setup: complete-view choice offered')
        await pg.evaluate("for(let i=11;i<=260;i++)__chat.rows.push({id:i,sender:'visitor',topic:'trip',body:'vr '+i,created_at:new Date().toISOString(),client_id:null}); 0"); n0 = await pg.evaluate(sends('V recheck'))
        await pg.click('[data-act=tcAgain]'); await pg.wait_for_timeout(500)
        check(await pg.evaluate(sends('V recheck')) == n0 and await pg.locator('[data-act=tcKeep]').count() == 1, '[visitor] "send again" on a view that became capped: re-read, nothing sent')
        await ctx.close()
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        check(await vmanual(pg, 'V still complete'), '[visitor] setup: complete-view choice offered')
        n0 = await pg.evaluate(sends('V still complete')); await pg.click('[data-act=tcAgain]'); await pg.wait_for_timeout(500)
        check(await pg.evaluate(sends('V still complete')) == n0 + 1 and await pg.evaluate(rowsn('V still complete')) == 1, '[visitor] "send again" on a still-complete view: exactly one send')
        await ctx.close()
        # delayed earlier page + a new message + revisit: everything reachable once
        ctx, pg = await vpage(b, V['GUEST'])
        await pg.evaluate("for(let i=1;i<=650;i++)__chat.rows.push({id:i,sender:i%3?'visitor':'team',topic:'trip',body:'vg '+i,created_at:new Date().toISOString(),client_id:null}); __chat.paged=true; 0"); await vteam(pg)
        await pg.evaluate("__chat.olderDelay=1500; 0"); await pg.click('[data-act=tcOlder]'); await pg.wait_for_timeout(150)
        await pg.evaluate("__chat.rows.push({id:651,sender:'team',topic:'trip',body:'vg 651',created_at:new Date().toISOString(),client_id:null}); 0")
        await revisit(pg); await pg.wait_for_timeout(1700); await pg.evaluate("__chat.olderDelay=0; 0")
        for _ in range(12):
            if not await pg.locator('[data-act=tcOlder]').count(): break
            await pg.click('[data-act=tcOlder]'); await pg.wait_for_timeout(200)
        shown = await vids(pg, 'vg')
        check(len(shown) == len(set(shown)) and set(range(1, 652)) <= set(shown), f'[visitor] delayed earlier page + revisit: all 651 reachable, none twice (shown {len(shown)}, unique {len(set(shown))})')
        await ctx.close()
        # two quick clicks on "Show earlier messages": one request, no duplicate rows
        ctx, pg = await vpage(b, V['GUEST'])
        await pg.evaluate("for(let i=1;i<=650;i++)__chat.rows.push({id:i,sender:'visitor',topic:'trip',body:'vd '+i,created_at:new Date().toISOString(),client_id:null}); __chat.paged=true; 0"); await vteam(pg)
        await pg.evaluate("__chat.olderDelay=800; __chat.listCalls=0; 0")
        await pg.evaluate("(()=>{const b=document.querySelector('[data-act=tcOlder]'); b.click(); b.click(); const c=document.querySelector('[data-act=tcOlder]'); if(c) c.click();})(); 0")
        await pg.wait_for_timeout(1200)
        calls = await pg.evaluate("__chat.listCalls"); await pg.evaluate("__chat.olderDelay=0; 0")
        for _ in range(12):
            if not await pg.locator('[data-act=tcOlder]').count(): break
            await pg.click('[data-act=tcOlder]'); await pg.wait_for_timeout(200)
        shown = await vids(pg, 'vd')
        check(calls == 1 and len(shown) == 650 and len(set(shown)) == 650, f'[visitor] quick double click: one request ({calls}), 650 rows shown once ({len(shown)} / {len(set(shown))})')
        await ctx.close()
        # (sprint 6) references removed while pages remain: the newest page does not cover the committed attempt
        ctx, pg = await vpage(b, V['GUEST'])
        await pg.evaluate("for(let i=1;i<=10;i++)__chat.rows.push({id:i,sender:'team',topic:'trip',body:'vp '+i,created_at:new Date().toISOString(),client_id:null}); __chat.paged=true; 0"); await vteam(pg)
        await pg.evaluate("__chat.next='lost'; 0"); await vsend(pg, 'V old committed')
        check(await pg.evaluate(rowsn('V old committed')) == 1 and await pg.locator('[data-act=tcCheck]').count() == 1, '[visitor] S13 setup: stored, answer lost, Not confirmed')
        await pg.evaluate("__chat.next='ok'; __chat.noIds=true; __chat.rows.forEach(m=>{m.client_id=null}); for(let i=12;i<=661;i++)__chat.rows.push({id:i,sender:i%3?'visitor':'team',topic:'trip',body:'vp '+i,created_at:new Date().toISOString(),client_id:null}); 0")
        await revisit(pg); n0 = await pg.evaluate(sends('V old committed'))
        await pg.click('[data-act=tcCheck]'); await pg.wait_for_timeout(500)
        log = await vlog(pg)
        check(await pg.locator('[data-act=tcAgain]').count() == 0 and await pg.locator('[data-act=tcKeep]').count() == 1 and await pg.locator('[data-act=tcOlder]').count() == 1
              and await pg.evaluate(sends('V old committed')) == n0 and "aren't all shown" in log, '[visitor] S13 newest page only: no "send again", no-write choices and Show earlier offered, nothing sent')
        early = False
        for i in range(8):
            if await pg.locator('[data-act=tcAgain]').count(): break
            if not await pg.locator('[data-act=tcOlder]').count(): break
            await pg.click('[data-act=tcOlder]'); await pg.wait_for_timeout(250)
            if await pg.locator('[data-act=tcAgain]').count() and 'vp 1\n' not in (await vlog(pg)) and min(await vids(pg, 'vp')) > 10: early = True
        check(await pg.locator('[data-act=tcAgain]').count() == 1 and min(await vids(pg, 'vp')) <= 10 and not early and await pg.evaluate(sends('V old committed')) == n0,
              '[visitor] S13 "send again" appears only once earlier pages cover the attempt; nothing sent')
        await pg.click('[data-act=tcAgain]'); await pg.wait_for_timeout(600)
        check(await pg.evaluate(sends('V old committed')) == n0 + 1, '[visitor] S13 deliberate resend on a covered view: exactly one send')
        await ctx.close()
        # (sprint 6) earlier pages stay shown across a revisit (coverage survives the 30-second poll)
        ctx, pg = await vpage(b, V['GUEST'])
        await pg.evaluate("for(let i=1;i<=650;i++)__chat.rows.push({id:i,sender:'visitor',topic:'trip',body:'vk '+i,created_at:new Date().toISOString(),client_id:null}); __chat.paged=true; 0"); await vteam(pg)
        await pg.click('[data-act=tcOlder]'); await pg.wait_for_timeout(300); n1 = len(await vids(pg, 'vk')); await revisit(pg); k = await vids(pg, 'vk')
        check(n1 == 200 and len(k) == 200 and len(set(k)) == 200, f'[visitor] S13b earlier pages kept across a revisit ({n1} -> {len(k)})')
        await ctx.close()
        # (sprint 6) references not intact on the server: the send stores nothing ('unknown'); text kept, unresolved
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        await pg.evaluate("__chat.next='unknown'; __chat.unknown=true; 0"); await vsend(pg, 'V while lost')
        check(await pg.evaluate(rowsn('V while lost')) == 0 and await pg.locator('[data-act=tcCheck]').count() == 1 and 'V while lost' in await vlog(pg), '[visitor] S14 server references lost: nothing stored, Not confirmed, text kept')
        n0 = await pg.evaluate(sends('V while lost')); await pg.click('[data-act=tcCheck]'); await pg.wait_for_timeout(400)
        check(await pg.evaluate(sends('V while lost')) == n0 and await pg.locator('[data-act=tcAgain],[data-act=tcMine]').count() == 0 and await pg.locator('[data-act=tcCheck]').count() == 1, '[visitor] S14 Check while lost: still unresolved, nothing sent')
        await ctx.close()
        # (sprint 7) the original arrives during the final check: withdrawn, fresh history shown, nothing sent
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        check(await vmanual(pg, 'V delayed commit'), '[visitor] S15 setup: complete-view choice offered')
        n0 = await pg.evaluate(sends('V delayed commit'))
        await pg.evaluate("__chat.rows.push({id:__chat.rows.length+1,sender:'visitor',topic:'general',body:'V delayed commit',created_at:new Date().toISOString(),client_id:null}); 0")
        await pg.click('[data-act=tcAgain]'); await pg.wait_for_timeout(500)
        check(await pg.evaluate(sends('V delayed commit')) == n0 and await pg.evaluate(rowsn('V delayed commit')) == 1 and 'New messages appeared' in await vlog(pg) + await pg.inner_text('#tc8-form'),
              '[visitor] S15 the original appeared in the final read: choice withdrawn, nothing sent')
        await pg.click('[data-act=tcMine]'); await pg.wait_for_timeout(300)
        check(await pg.evaluate(sends('V delayed commit')) == n0 and await pg.evaluate(rowsn('V delayed commit')) == 1, '[visitor] S15 then "Yes, it is there": still one message, nothing sent')
        await ctx.close()
        ctx, pg = await vpage(b, V['GUEST']); await vteam(pg)
        check(await vmanual(pg, 'V unrelated arrival'), '[visitor] S15b setup: complete-view choice offered')
        n0 = await pg.evaluate(sends('V unrelated arrival'))
        await pg.evaluate("__chat.rows.push({id:__chat.rows.length+1,sender:'team',topic:'general',body:'Team writes meanwhile',created_at:new Date().toISOString(),client_id:null}); 0")
        await pg.click('[data-act=tcAgain]'); await pg.wait_for_timeout(500); n1 = await pg.evaluate(sends('V unrelated arrival'))
        await pg.click('[data-act=tcAgain]'); await pg.wait_for_timeout(500)
        check(n1 == n0 and await pg.evaluate(sends('V unrelated arrival')) == n0 + 1, '[visitor] S15b any change withdraws the first click; a second deliberate click writes once')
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
        await h1_same_tab(b, S)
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
    print('H8B checks OK (team chat: drafts per account and thread survive Refresh, redraw, reload and switches; loading / failed / refused / stale states with Retry and no Send on an unloaded thread; sending / sent / not confirmed; recovery note written and verified before any send; newest history reachable (pages) or labelled incomplete (capped legacy lists), with no "send again" on a partial or failed view and "unknown" kept unresolved; unconfirmed attempts survive reload and are resolved by their own reference (never by text), or by the person on a backend without references; failed lookups send nothing; Clear data covers staff and visitor text in the same tab; visitor guest and signed-in; visitor -> staff -> visitor)')

async def run():
    try: await main()
    except Exception as e:
        FAILS.append(f'stopped early: {type(e).__name__}: {str(e).splitlines()[0]}')
        print('H8B CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
asyncio.run(run())
