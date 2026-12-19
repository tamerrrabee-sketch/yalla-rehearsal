"""H1 regression: private queued jobs (profile, review) are sent only by the account that queued them.
Real js/cloud.js runs against tests/fake_supabase_visitor.js (in-memory identities, fake writers, no network).
Covers: sign-out / sign-in to another account, a switch in the middle of a send, legacy jobs without an owner,
jobs queued before any account, same-ID guest upgrade, a refused job dropped, and Clear data on this phone."""
import asyncio, json, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = os.environ.get('BASE', 'http://localhost:8765/')
FAKE = (ROOT / 'tests' / 'fake_supabase_visitor.js').read_text()
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
A = {'id': 'u-a', 'email': 'a@example.test', 'is_anonymous': False, 'email_confirmed_at': '2026-01-01'}
B = {'id': 'u-b', 'email': 'b@example.test', 'is_anonymous': False, 'email_confirmed_at': '2026-01-01'}
STATE = ("sessionStorage.setItem('yalla-splash','1');if(!localStorage.getItem('yalla-demo-v1'))localStorage.setItem('yalla-demo-v1', JSON.stringify({lang:'en',langChosen:true,onboarded:true,"
         "itin:[[{id:'pyramids',time:'08:00'}]],profile:{name:'Alice',nationality:'DE',purpose:'ancient',who:'solo',budget:'mid',access:false,arrive:'',days:3,interests:['history']}}))")
async def page(b, fake, pre=''):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = await ctx.new_page()
    async def route(r):
        u = r.request.url
        if u.endswith('/config.js'):
            return await r.fulfill(body='window.YALLA_CONFIG={supabaseUrl:"https://fixture.invalid",supabaseAnonKey:"fixture-key"}', content_type='application/javascript')
        if u.startswith('https://esm.sh/@supabase/supabase-js'): return await r.fulfill(body=FAKE, content_type='application/javascript')
        if u.startswith(BASE.rstrip('/')): return await r.continue_()
        return await r.abort()
    await ctx.route('**/*', route)
    await pg.add_init_script('window.__fake=' + json.dumps(fake) + ';' + pre + STATE)
    await pg.goto(BASE, wait_until='load')
    for _ in range(60):
        if await pg.evaluate('!!(window.YC && YC.ready)'): break
        await pg.wait_for_timeout(250)
    else: FAILS.append('cloud layer never became ready')
    return ctx, pg
async def flush(pg):
    await pg.evaluate("window.dispatchEvent(new Event('online'))"); await pg.wait_for_timeout(400)
async def rows(pg, k): return await pg.evaluate(f"(__fake.rows.{k}||[])")
async def queued(pg): return await pg.evaluate("JSON.parse(localStorage.getItem('yalla-outbox')||'[]')")
PROFILE = "YC.saveProfile({name:'Alice',nationality:'DE',purpose:'ancient',who:'solo',budget:'mid'},'en')"
STEP = lambda m: os.environ.get("H1DBG") and print("..", m, flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        STEP("1"); # 1 A queues a profile while offline, signs out, B signs in: B never sends A's profile; A later does.
        ctx, pg = await page(b, {'user': A, 'accounts': {'a@example.test': A, 'b@example.test': B}})
        await pg.evaluate("__fake.netDown=true"); await pg.evaluate(PROFILE); await pg.evaluate("__fake.netDown=false")
        q = await queued(pg); check(len(q) == 1 and q[0].get('owner') == 'u-a', f'queued job carries its account {q}')
        await pg.evaluate("YC.signOut()"); await pg.wait_for_timeout(300); await flush(pg)
        check(not await rows(pg, 'profiles'), 'after sign-out the guest does not send A\'s profile')
        await pg.evaluate("YC.signIn('b@example.test','pw')"); await pg.wait_for_timeout(300); await flush(pg)
        pr = await rows(pg, 'profiles')
        check(not [r for r in pr if r.get('by') == 'u-b'], f'B never sends A\'s profile {pr}')
        await pg.evaluate("YC.signIn('a@example.test','pw')"); await pg.wait_for_timeout(300); await flush(pg)
        pr = await rows(pg, 'profiles')
        check([r.get('by') for r in pr] == ['u-a'] and pr[0].get('name') == 'Alice', f'A sends its own profile once back {pr}')
        check(not await queued(pg), 'queue empty after A\'s send')
        await ctx.close()
        STEP("2"); # 2 account switch in the middle of a send: the next write stops, the rest stay A's
        ctx, pg = await page(b, {'user': A, 'accounts': {'b@example.test': B}, 'ownBookings': {'u-a': ['b1']}})
        await pg.evaluate("__fake.netDown=true"); await pg.evaluate("YC.saveReview({booking_id:'b1',stars:5,comment:'Great'})"); await pg.evaluate(PROFILE)
        await pg.evaluate("__fake.netDown=false; window.__rel=null; __fake.gate=new Promise(r=>window.__rel=r); 0")
        await pg.evaluate("window.dispatchEvent(new Event('online'))"); await pg.wait_for_timeout(200)
        await pg.evaluate("YC.signIn('b@example.test','pw')"); await pg.wait_for_timeout(200)
        await pg.evaluate("__fake.gate=null; window.__rel()"); await pg.wait_for_timeout(500)
        rv, pr = await rows(pg, 'reviews'), await rows(pg, 'profiles')
        check([r.get('by') for r in rv] == ['u-a'], f'write already under way finishes as A {rv}')
        check(not [r for r in pr if r.get('by') == 'u-b'], f'no write under B after the switch {pr}')
        q = await queued(pg); check([j.get('owner') for j in q] == ['u-a'] and q[0].get('t') == 'profile', f'rest stays queued for A {q}')
        await ctx.close()
        STEP("3"); # 3 legacy jobs without an owner (older version): profile dropped, review bound to the phone's signed-in account
        legacy = "localStorage.setItem('yalla-auth',JSON.stringify({user:{id:'u-a'}}));if(!sessionStorage.getItem('h1l')){sessionStorage.setItem('h1l','1');localStorage.setItem('yalla-outbox',JSON.stringify([{t:'profile',data:{name:'Old'}},{t:'review',data:{booking_id:'b1',stars:4}}]))}"
        ctx, pg = await page(b, {'user': B, 'accounts': {'a@example.test': A}, 'ownBookings': {'u-a': ['b1']}}, legacy)
        await flush(pg)
        check(not await rows(pg, 'profiles'), 'legacy profile never sent')
        calls = await pg.evaluate("__fake.calls.filter(c=>c.rpc==='submit_review'&&c.uid==='u-b')")
        check(not calls, f'legacy review not sent under another account {calls}')
        await pg.evaluate("YC.signIn('a@example.test','pw')"); await pg.wait_for_timeout(300); await flush(pg)
        rv = await rows(pg, 'reviews'); check([r.get('by') for r in rv] == ['u-a'], f'legacy review sent by its account {rv}')
        await ctx.close()
        STEP("4"); # 4 queued before any account: adopted by the first guest; dropped if someone signs in instead
        ctx, pg = await page(b, {'user': None, 'netDown': True, 'accounts': {'b@example.test': B}})
        await pg.evaluate(PROFILE)
        q = await queued(pg); check(len(q) == 1 and q[0].get('owner') == '@next', f'queued before any account {q}')
        await pg.evaluate("__fake.netDown=false"); await flush(pg)
        pr = await rows(pg, 'profiles'); check([r.get('by') for r in pr] == ['u-guest-1'], f'first guest sends it {pr}')
        await ctx.close()
        ctx, pg = await page(b, {'user': None, 'netDown': True, 'accounts': {'b@example.test': B}})
        await pg.evaluate(PROFILE); await pg.evaluate("__fake.netDown=false")
        await pg.evaluate("YC.signIn('b@example.test','pw')"); await pg.wait_for_timeout(300); await flush(pg)
        pr = await rows(pg, 'profiles'); check(not [r for r in pr if r.get('by') == 'u-b'], f'pre-account job not sent by a signed-in account {pr}')
        await ctx.close()
        STEP("5"); # 5 guest upgraded in place keeps its queued job (same id)
        ctx, pg = await page(b, {'user': {'id': 'u-g', 'is_anonymous': True}})
        await pg.evaluate("__fake.netDown=true"); await pg.evaluate(PROFILE); await pg.evaluate("__fake.netDown=false")
        await pg.evaluate("YC.signUp('g@example.test','secret12')"); await pg.wait_for_timeout(300); await flush(pg)
        pr = await rows(pg, 'profiles'); check([r.get('by') for r in pr] == ['u-g'], f'upgraded guest sends its job {pr}')
        await ctx.close()
        STEP("6"); # 6 a refused job is dropped, not retried forever
        ctx, pg = await page(b, {'user': A, 'ownBookings': {}})
        await pg.evaluate("YC.saveReview({booking_id:'not-mine',stars:1})"); await pg.wait_for_timeout(300)
        check(not await queued(pg), 'refused review not queued')
        await ctx.close()
        STEP("7"); # 7 Clear data on this phone: asks first, then removes queued sends, and says the sign-in stays
        ctx, pg = await page(b, {'user': A})
        await pg.evaluate("__fake.netDown=true"); await pg.evaluate(PROFILE); await pg.evaluate("__fake.netDown=false")
        await pg.evaluate("YallaApp.go('settings')"); await pg.wait_for_timeout(700)
        if await pg.locator('[data-act=resetAll]').count():
            await pg.click('[data-act=resetAll]'); await pg.wait_for_timeout(300)
            check(len(await queued(pg)) == 1 and await pg.evaluate("!!localStorage.getItem('yalla-demo-v1')") and 'Tap again' in await pg.evaluate("document.querySelector('main').innerText"), 'first tap only asks')
            await pg.click('[data-act=resetAll]'); await pg.wait_for_timeout(500)
            check(not await queued(pg), 'queued sends removed')
            toast = await pg.evaluate("[...document.querySelectorAll('.toast,[role=status]')].map(e=>e.innerText).join(' ')")
            check('still signed in as a@example.test' in toast, f'says the sign-in stays ({toast[:160]!r})')
            await flush(pg); check(not await rows(pg, 'profiles'), 'nothing sent after clearing')
        else: FAILS.append('missing control [data-act=resetAll]')
        await ctx.close()
        # 8–11 (retest) clearing while work is in flight: a held send is distinguished, a late answer re-queues nothing,
        # jobs not yet sent are never sent; reload and reconnect replay nothing
        async def clear(pg):
            await pg.evaluate("YallaApp.go('settings')"); await pg.wait_for_timeout(500)
            await pg.click('[data-act=resetAll]'); await pg.wait_for_timeout(200); await pg.click('[data-act=resetAll]'); await pg.wait_for_timeout(400)
            return ' '.join(await pg.evaluate("[...document.querySelectorAll('.toast')].map(e=>e.textContent)"))
        HOLD = "__fake.gate=new Promise(r=>window.__rel=r); 0"
        for outcome in ('fail', 'ok'):
            # direct send held on the wire, then cleared
            ctx, pg = await page(b, {'user': A})
            await pg.evaluate(HOLD); await pg.evaluate("window.__p=" + PROFILE + "; 0"); await pg.wait_for_timeout(300)
            msg = await clear(pg)
            check('already being sent' in msg, f'[{outcome}] clear says a send was already on its way ({msg[:120]!r})')
            await pg.evaluate(("__fake.netDown=true;" if outcome == 'fail' else "") + "__fake.gate=null; window.__rel(); 0"); await pg.wait_for_timeout(500)
            await pg.evaluate("__fake.netDown=false")
            check(not await queued(pg), f'[{outcome}] late answer to a held send does not re-queue it after clear')
            pr = await rows(pg, 'profiles')
            check(len(pr) == (1 if outcome == 'ok' else 0), f'[{outcome}] the send already on the wire is the only one that can land ({pr})')
            await pg.reload(); await pg.wait_for_timeout(1500); await flush(pg)   # the in-page fake starts empty: any row now is a replay
            check(not await rows(pg, 'profiles') and not await queued(pg), f'[{outcome}] reload + reconnect replays nothing')
            await ctx.close()
            # flush of two queued jobs: first held on the wire, then cleared; the second is never sent
            ctx, pg = await page(b, {'user': A, 'ownBookings': {'u-a': ['b1']}})
            await pg.evaluate("__fake.netDown=true"); await pg.evaluate("YC.saveReview({booking_id:'b1',stars:5})"); await pg.evaluate(PROFILE)
            await pg.evaluate("__fake.netDown=false;" + HOLD); await pg.evaluate("window.dispatchEvent(new Event('online'))"); await pg.wait_for_timeout(300)
            await clear(pg)
            base = await pg.evaluate("__fake.calls.filter(c=>c.rpc==='submit_review').length")   # the offline attempt + the held one
            await pg.evaluate(("__fake.netDown=true;" if outcome == 'fail' else "") + "__fake.gate=null; window.__rel(); 0"); await pg.wait_for_timeout(600)
            await pg.evaluate("__fake.netDown=false")
            calls = await pg.evaluate("__fake.calls.filter(c=>c.rpc==='submit_review').length") - base
            check(not await rows(pg, 'profiles') and calls <= 1, f'[{outcome}] the job not yet sent is never sent after clear (profiles={await rows(pg, "profiles")}, review calls={calls})')
            check(not await queued(pg), f'[{outcome}] nothing put back after clear during a flush')
            await pg.reload(); await pg.wait_for_timeout(1500); await flush(pg)
            check(not await rows(pg, 'profiles') and not await queued(pg), f'[{outcome}] reload + reconnect after clear during a flush replays nothing')
            await ctx.close()
        # 12 storage refuses removal: no "cleared", data and queue stay, retry works once storage recovers
        ctx, pg = await page(b, {'user': A})
        await pg.evaluate("__fake.netDown=true"); await pg.evaluate(PROFILE); await pg.evaluate("__fake.netDown=false")
        await pg.evaluate("(()=>{const r=Storage.prototype.removeItem;window.__rmOrig=r;Storage.prototype.removeItem=function(k){if(String(k).startsWith('yalla-'))throw new DOMException('denied','SecurityError');return r.call(this,k)}})()")
        msg = await clear(pg)
        check('could not be fully cleared' in msg and 'Cleared from this phone' not in msg, f'refused storage: not reported as cleared ({msg[:120]!r})')
        check(len(await queued(pg)) == 1 and await pg.evaluate("!!localStorage.getItem('yalla-demo-v1')"), 'refused storage: queue and data still there (truthfully)')
        await pg.evaluate("Storage.prototype.removeItem=window.__rmOrig; 0")
        msg = await clear(pg)
        check('Cleared from this phone' in msg and not await queued(pg), f'clear works once storage recovers ({msg[:80]!r})')
        await pg.reload(); await pg.wait_for_timeout(1500); await flush(pg)
        check(not await rows(pg, 'profiles') and not await queued(pg), 'acknowledged clear survives reload and reconnect')
        await ctx.close()
        # 13 (retest 2) unsent team-chat text is part of the verified clear: a refused removal is never "cleared"
        ctx, pg = await page(b, {'user': A})
        DRAFTS = "sessionStorage.setItem('yalla-tc-draft:u-a','Synthetic unsent text'); sessionStorage.setItem('yalla-tc-pend:u-a', JSON.stringify({body:'Synthetic unconfirmed',before:0,lastId:3,at:1})); 0"
        await pg.evaluate(DRAFTS)
        await pg.evaluate("(()=>{const r=Storage.prototype.removeItem;window.__rmOrig=r;Storage.prototype.removeItem=function(k){if(this===sessionStorage&&String(k).startsWith('yalla-tc-'))throw new DOMException('denied','SecurityError');return r.call(this,k)}})(); 0")
        msg = await clear(pg)
        left = await pg.evaluate("Object.keys(sessionStorage).filter(k=>k.startsWith('yalla-tc-')).length")
        check('could not be fully cleared' in msg and 'Cleared from this phone' not in msg and left == 2, f'refused chat-draft removal: not reported as cleared ({msg[:100]!r}, left={left})')
        check(await pg.evaluate("!!localStorage.getItem('yalla-demo-v1')"), 'refused chat-draft removal: nothing else cleared, so Try again is possible')
        await pg.reload(); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("sessionStorage.getItem('yalla-tc-draft:u-a')") == 'Synthetic unsent text', 'after reload the app still treats the draft as present (it was never called cleared)')
        msg = await clear(pg)   # the refusal stub is gone after reload: storage works again
        left = await pg.evaluate("Object.keys(sessionStorage).filter(k=>k.startsWith('yalla-tc-')).length")
        check('Cleared from this phone' in msg and left == 0, f'retry clears the chat text and only then says cleared ({msg[:80]!r}, left={left})')
        await pg.reload(); await pg.wait_for_timeout(1200)
        check(await pg.evaluate("Object.keys(sessionStorage).filter(k=>k.startsWith('yalla-tc-')).length") == 0, 'cleared chat text stays gone after reload')
        await ctx.close(); await b.close()
    if FAILS:
        print('H1 CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('H1 checks OK (jobs bound to their account: sign-out/in, mid-send switch, legacy, pre-account, guest upgrade, refusal dropped, clear this phone)')
def _run():
    try: asyncio.run(main())
    except SystemExit: raise
    except Exception as e:
        print('CHECK FAILED (stopped early: %s: %s)' % (type(e).__name__, str(e).splitlines()[0][:160])); [print(' -', f) for f in FAILS]; sys.exit(1)
_run()
