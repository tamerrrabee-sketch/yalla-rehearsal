"""H2 regression: a report says "received" only after the (fake) server accepted it. Real js/cloud.js runs against
tests/fake_supabase_visitor.js (no network). Covers: reason change keeps text and focus, offline, server failure then
retry with the same reference, lost answer then retry (stored once), slow send (pending, no receipt), not connected,
another account, refused, no photo field, booking status untouched. Set SHOTS=dir for screenshots."""
import asyncio, json, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = os.environ.get('BASE', 'http://localhost:8765/')
FAKE = (ROOT / 'tests' / 'fake_supabase_visitor.js').read_text()
SHOTS = os.environ.get('SHOTS')
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
STATE = ("sessionStorage.setItem('yalla-splash','1');if(!localStorage.getItem('yalla-demo-v1'))localStorage.setItem('yalla-demo-v1', JSON.stringify({lang:'en',langChosen:true,onboarded:true,currency:'EUR',"
         "bookings:[{id:'bk1',kind:'guide',pid:'mona',title:'Pyramids walk',sub:'Mona',total:1400,status:'accepted',cloudId:'c-1',cloudOwner:'u-visitor-a',code:'',when:''}],reports:[],visa:{},depart:{},care:{step:0,hospital:null},"
         "itin:[[{id:'pyramids',time:'08:00'}]],profile:{name:'T',nationality:'DE',purpose:'ancient',who:'couple',budget:'mid',access:false,arrive:'2027-01-20',days:3,interests:['history']}}))")
async def page(b, cloud=True):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = await ctx.new_page()
    leaks = []
    async def route(r):
        u = r.request.url
        if u.endswith('/config.js'):
            body = 'window.YALLA_CONFIG={supabaseUrl:"https://fixture.invalid",supabaseAnonKey:"fixture-key"}' if cloud else 'window.YALLA_CONFIG={}'
            return await r.fulfill(body=body, content_type='application/javascript')
        if u.startswith('https://esm.sh/@supabase/supabase-js'): return await r.fulfill(body=FAKE, content_type='application/javascript')
        if u.startswith(BASE.rstrip('/')): return await r.continue_()
        leaks.append(u); return await r.abort()
    await ctx.route('**/*', route)
    await pg.add_init_script(STATE)
    await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1500)
    return ctx, pg, leaks
async def open_report(pg):
    await pg.evaluate("YallaApp.go('report',{id:'bk1'})"); await pg.wait_for_timeout(900)
async def shot(pg, name):
    if SHOTS: pathlib.Path(SHOTS).mkdir(parents=True, exist_ok=True); await pg.screenshot(path=f'{SHOTS}/{name}.png', full_page=True)
async def click(pg, sel):
    if await pg.locator(sel).count(): await pg.click(sel)
    else: FAILS.append(f'missing control {sel}')
async def body(pg): return await pg.evaluate("document.querySelector('main').innerText")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # 1 draft: reason change keeps text and focus; no photo field
        ctx, pg, leaks = await page(b)
        await open_report(pg)
        check(await pg.evaluate("!document.querySelector('main input[type=file]')"), 'no photo field')
        await pg.fill('#r-txt', 'Asked for 500 more at the gate'); await click(pg, '[data-act=rsel][data-v=r_noshow]'); await pg.wait_for_timeout(200)
        st = await pg.evaluate("[(document.getElementById('r-txt')||{}).value, document.activeElement.dataset.v, document.querySelector('[data-v=r_noshow]').getAttribute('aria-pressed')]")
        check(st == ['Asked for 500 more at the gate', 'r_noshow', 'true'], f'reason change keeps text and focus {st}')
        await pg.evaluate("YallaApp.render()"); await pg.wait_for_timeout(100)
        check(await pg.evaluate("(document.getElementById('r-txt')||{}).value") == 'Asked for 500 more at the gate', 'text kept through a redraw')
        await shot(pg, 'h2-1-draft')
        # 2 offline
        await ctx.set_offline(True); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(500)
        t = await body(pg)
        check('Report not sent' in t and 'offline' in t and 'Report received' not in t, f'offline: not sent ({t[:120]!r})')
        check(await pg.evaluate("(document.getElementById('r-txt')||{}).value") == 'Asked for 500 more at the gate', 'offline keeps text')
        check(not [c for c in await pg.evaluate("__fake.calls") if c.get('op') == 'insert'], 'offline: no insert')
        await shot(pg, 'h2-2-offline')
        await ctx.set_offline(False)
        # 3 server failure, then retry with the same reference
        await pg.evaluate("__fake.mode='fail'"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(600)
        t = await body(pg); ref = await pg.evaluate("(YallaApp.state().reports[0]||{}).id||'none'")
        check('Report not sent' in t and 'could not confirm' in t and ref in t and 'Report received' not in t, f'failure shown with reference ({t[:160]!r})')
        await shot(pg, 'h2-3-failed')
        await pg.evaluate("__fake.mode='ok'"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(700)
        t = await body(pg)
        ins = [c['payload'].get('case_no') for c in await pg.evaluate("__fake.calls") if c.get('op') == 'insert']
        check('Report received' in t and ref in t, 'retry received')
        check(ins == [ref, ref], f'both attempts used the same reference {ins}')
        check(await pg.evaluate("__fake.rows.reports.length") == 1, 'stored once')
        check(await pg.evaluate("YallaApp.state().bookings[0].status") == 'accepted', 'booking status unchanged by the report')
        check(await pg.evaluate("YallaApp.state().reports.length") == 1, 'one local report')
        await shot(pg, 'h2-4-received')
        await ctx.close()
        # 4 lost answer: the server stored it but the reply was lost -> not received; retry -> received, stored once
        ctx, pg, leaks = await page(b)
        await open_report(pg); await pg.fill('#r-txt', 'Guide did not come')
        await pg.evaluate("__fake.mode='lost'"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(600)
        t = await body(pg)
        check('Report not sent' in t and 'Report received' not in t, 'lost answer is not shown as received')
        await pg.evaluate("__fake.mode='ok'"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(700)
        check('Report received' in await body(pg), 'retry after lost answer is received (same reference already stored)')
        check(await pg.evaluate("__fake.rows.reports.length") == 1, 'lost + retry stored once')
        await ctx.close()
        # 5 slow: pending, button disabled, no receipt until the server answers
        ctx, pg, leaks = await page(b)
        await open_report(pg); await pg.fill('#r-txt', 'Price changed')
        await pg.evaluate("__fake.mode='slow';__fake.slowMs=1500"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(300)
        t = await body(pg); dis = await pg.evaluate("(document.querySelector('[data-act=sendReport]')||{}).disabled")
        check('Sending your report' in t and 'Report received' not in t and dis, f'pending state ({t[:80]!r}, disabled={dis})')
        await shot(pg, 'h2-5-pending')
        await pg.wait_for_timeout(1800)
        check('Report received' in await body(pg), 'slow send received after the server answered')
        await ctx.close()
        # 6 another account: started as A, retried as B -> not sent, no insert as B
        ctx, pg, leaks = await page(b)
        await open_report(pg); await pg.fill('#r-txt', 'x')
        await pg.evaluate("__fake.mode='fail'"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(500)
        await pg.evaluate("__fake.user={id:'u-visitor-b',is_anonymous:true};__fake.mode='ok'"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(600)
        t = await body(pg)
        check('different account' in t and 'Report received' not in t, 'another account cannot send it')
        check(not [c for c in await pg.evaluate("__fake.calls") if c.get('op') == 'insert' and c['uid'] == 'u-visitor-b'], 'no insert as account B')
        await ctx.close()
        # 7 refused by the server
        ctx, pg, leaks = await page(b)
        await open_report(pg); await pg.evaluate("__fake.mode='rls'"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(500)
        check('refused' in await body(pg), 'refusal shown')
        await ctx.close()
        # 8 not connected (no cloud config)
        ctx, pg, leaks = await page(b, cloud=False)
        await open_report(pg); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(500)
        t = await body(pg)
        check('not connected' in t and 'Report received' not in t, 'not connected: nothing sent')
        await shot(pg, 'h2-6-not-connected')
        check(not [u for u in leaks if 'supabase' in u or 'fixture.invalid' in u], f'database requests left the browser {leaks}')   # public info APIs are blocked, not counted
        await ctx.close()
        # 9–14 (retest) uncertain report continuity and content truth
        async def reopen(pg):   # the normal way back: My bookings -> Report on the same booking
            await pg.evaluate("YallaApp.go('bookings')"); await pg.wait_for_timeout(600)
            await pg.click('[data-act=go][data-v=report][data-id=bk1]'); await pg.wait_for_timeout(700)
        refs = lambda pg: pg.evaluate("__fake.rows.reports.map(r=>r.case_no)")
        for how in ('leave', 'reload'):
            ctx, pg, leaks = await page(b)
            await open_report(pg); await pg.fill('#r-txt', 'Driver asked for double')
            await pg.evaluate("__fake.mode='lost'"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(600)
            ref = await pg.evaluate("YallaApp.state().reports[0].id")
            if how == 'reload': await pg.reload(); await pg.wait_for_timeout(1500)
            await reopen(pg)
            t = await body(pg)
            check(ref in t and 'Report not sent' in t and await pg.input_value('#r-txt') == 'Driver asked for double', f'[{how}] reopening shows the same report, text and reference ({t[:120]!r})')
            await pg.evaluate("__fake.mode='ok'"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(700)
            check('Report received' in await body(pg) and await refs(pg) == [ref], f'[{how}] retry reconciles to one stored case {await refs(pg)}')
            # a received case reopens its receipt; another problem is a separate new report
            await reopen(pg)
            t = await body(pg)
            check('Report received' in t and ref in t, f'[{how}] a received case reopens its receipt')
            await ctx.close()
        # edited retry after a lost answer: never a receipt for text the server does not hold
        ctx, pg, leaks = await page(b)
        await open_report(pg); await pg.fill('#r-txt', 'Version A')
        await pg.evaluate("__fake.mode='lost'"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(600)
        ro = await pg.evaluate("document.getElementById('r-txt').readOnly")
        await pg.evaluate("(()=>{const t=document.getElementById('r-txt');t.value='Version B';t.dispatchEvent(new Event('input',{bubbles:true}))})()")
        await pg.evaluate("__fake.mode='ok'"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(700)
        shown = await pg.evaluate("(document.querySelector('[data-stored]')||{}).textContent||''")
        stored = await pg.evaluate("__fake.rows.reports.map(r=>r.details)")
        check(ro, 'an uncertain report is locked (retried exactly as first sent)')
        check(stored == ['Version A'] and shown == 'Version A' and 'Version B' not in await body(pg), f'receipt shows what the server stored (stored={stored}, shown={shown!r})')
        await click(pg, '[data-act=rpNew]')
        check(await pg.evaluate("!!document.getElementById('r-txt') && !document.getElementById('r-txt').readOnly") and 'Report received' not in await body(pg), 'Report another problem opens a fresh form')
        await ctx.close()
        # definitely not sent (offline): edits are allowed and the edited text is what gets stored
        ctx, pg, leaks = await page(b)
        await open_report(pg); await pg.fill('#r-txt', 'First draft')
        await pg.context.set_offline(True); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(500); await pg.context.set_offline(False)
        await pg.fill('#r-txt', 'Better draft'); await pg.evaluate("__fake.mode='ok'"); await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(700)
        check(await pg.evaluate("__fake.rows.reports.map(r=>r.details)") == ['Better draft'], 'offline (never sent): the edited text is sent')
        await ctx.close()
        # storage refuses: the reference cannot be kept, so nothing is sent
        ctx, pg, leaks = await page(b)
        await open_report(pg); await pg.fill('#r-txt', 'x')
        await pg.evaluate("(()=>{const o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='yalla-demo-v1')throw new DOMException('full','QuotaExceededError');return o.call(this,k,v)}})()")
        await click(pg, '[data-act=sendReport]'); await pg.wait_for_timeout(600)
        check(not await pg.evaluate("__fake.rows.reports.length") and 'could not save' in await body(pg), 'storage refused: not sent, said so')
        await ctx.close(); await b.close()
    if FAILS:
        print('H2 CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('H2 checks OK (draft kept, offline, failure + same-reference retry, lost answer stored once, pending, other account, refused, not connected, no photo, booking untouched; retest: reopen and reload resume one case, receipt reopens, uncertain report locked, receipt shows stored content, storage refusal)')
def _run():
    try: asyncio.run(main())
    except SystemExit: raise
    except Exception as e:   # an older build can break a later step; report what failed so far
        print('CHECK FAILED (stopped early: %s: %s)' % (type(e).__name__, str(e).splitlines()[0][:160])); [print(' -', f) for f in FAILS]; sys.exit(1)
_run()
