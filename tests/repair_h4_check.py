"""H4 regression: trips, days and notes are not lost or mixed up. Synthetic data only.
1 save 11 trips + reload: all 11 kept (no silent eviction); the limit refuses with a message instead.
2 delete -> Recently deleted -> restore; delete for good needs a second tap.
3 duplicate a day: names and journal notes stay on the right days.
4 switch trips A -> B -> A: each trip's notes and day names come back with it; the unsaved active trip is kept.
5 shared link: same tab (hashchange) and fresh tab both open the import preview at once; "Save as a new trip" keeps the
  active trip; "Replace" needs a second tap, keeps the old trip and Undo brings it back.
6 storage failure (quota / denied): a visible alert, data kept in memory, Retry works once storage is back."""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
def st(itin, extra=''):
    return ("sessionStorage.setItem('yalla-splash','1');if(!localStorage.getItem('yalla-demo-v1'))localStorage.setItem('yalla-demo-v1', JSON.stringify({lang:'en',langChosen:true,onboarded:true,currency:'EUR',bookings:[],reports:[],visa:{},depart:{},care:{step:0,hospital:null},"
            f"itin:{json.dumps(itin)},{extra}profile:{{name:'T',nationality:'DE',purpose:'ancient',who:'couple',budget:'mid',access:false,arrive:'2027-01-20',days:3,interests:['history']}}}}))")
A = [[{'id': 'pyramids', 'time': '08:00'}], [{'id': 'khan', 'time': '19:00'}]]
async def page(b, itin=A, extra=''):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = await ctx.new_page()
    async def route(r):
        u = r.request.url
        if u.endswith('/config.js'): return await r.fulfill(body='window.YALLA_CONFIG={}', content_type='application/javascript')
        return await (r.continue_() if u.startswith(BASE.rstrip('/')) else r.abort())
    await ctx.route('**/*', route)
    await pg.add_init_script(st(itin, extra))
    await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1200)
    return ctx, pg
S = lambda pg, expr: pg.evaluate(f"(()=>{{const S=YallaApp.state();return {expr}}})()")
async def act(pg, sel):
    if await pg.locator(sel).count(): await pg.locator(sel).first.click(); await pg.wait_for_timeout(250); return True
    FAILS.append(f'missing control {sel}'); return False
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # 1 + 2
        ctx, pg = await page(b)
        await pg.evaluate("YallaApp.go('trips',{})"); await pg.wait_for_timeout(800)
        for i in range(11):
            await pg.fill('#trip-name', f'Trip {i + 1}'); await act(pg, '[data-act=xTripSave]')
        await pg.reload(); await pg.wait_for_timeout(1200)
        names = await S(pg, "S.trips.map(x=>x.name)")
        check(len(names) == 11 and 'Trip 1' in names, f'11 trips kept after reload ({len(names)}: {names[-2:]})')
        await pg.evaluate("YallaApp.go('trips',{})"); await pg.wait_for_timeout(700)
        await act(pg, '[data-act=xTripDel][data-i="0"]')
        check(await S(pg, "S.trips.length") == 10 and await S(pg, "(S.tripsBin||[]).length") == 1, 'delete moves to Recently deleted')
        check('Recently deleted' in await pg.evaluate("document.querySelector('main').innerText"), 'Recently deleted shown')
        await act(pg, '[data-act=xTripRestore][data-i="0"]')
        check(await S(pg, "S.trips.length") == 11 and await S(pg, "(S.tripsBin||[]).length") == 0, 'restore brings it back')
        await act(pg, '[data-act=xTripDel][data-i="0"]'); await act(pg, '[data-act=xTripPurge][data-i="0"]')
        check(await S(pg, "(S.tripsBin||[]).length") == 1, 'first tap on delete for good only asks')
        await act(pg, '[data-act=xTripPurge][data-i="0"]')
        check(await S(pg, "(S.tripsBin||[]).length") == 0, 'second tap deletes for good')
        await ctx.close()
        # 3 duplicate day keeps names/notes on the right day
        ctx, pg = await page(b, A, "dayNames:{0:'Giza day',1:'Market night'},journal:{0:'Hot but amazing',1:'Bought a lamp'},")
        await pg.evaluate("YallaApp.go('trip',{day:0})"); await pg.wait_for_timeout(800)
        await act(pg, '[data-act=xDup][data-d="0"]')
        r = await S(pg, "[S.itin.length,S.dayNames,S.journal]")
        check(r[0] == 3, f'three days after duplicate ({r[0]})')
        check(r[1].get('0') == 'Giza day' and r[1].get('1') == 'Giza day' and r[1].get('2') == 'Market night', f'day names follow their days {r[1]}')
        check(r[2].get('0') == 'Hot but amazing' and not r[2].get('1') and r[2].get('2') == 'Bought a lamp', f'notes stay on their days {r[2]}')
        # retest: Undo of the duplicate restores the whole trip (stops, day names, notes), not only the stops
        await act(pg, '[data-act=xUndo]')
        r = await S(pg, "[S.itin.length,S.dayNames,S.journal]")
        check(r[0] == 2 and r[1] == {'0': 'Giza day', '1': 'Market night'} and r[2] == {'0': 'Hot but amazing', '1': 'Bought a lamp'}, f'undo restores names and notes with the days {r}')
        await ctx.close()
        # 4 A -> B -> A
        B = [[{'id': 'karnak', 'time': '07:00'}]]
        ctx, pg = await page(b, A, "dayNames:{0:'A day 1'},journal:{0:'A note'},trips:[{name:'Trip B',itin:%s,dayNames:{0:'B day 1'},journal:{0:'B note'},at:1}]," % json.dumps(B))
        await pg.evaluate("YallaApp.go('trips',{})"); await pg.wait_for_timeout(700)
        await act(pg, '[data-act=xTripOpen][data-i="0"]')
        r = await S(pg, "[S.itin[0][0].id,S.journal[0],S.dayNames[0],S.trips.map(x=>x.name)]")
        check(r[0] == 'karnak' and r[1] == 'B note' and r[2] == 'B day 1', f'B opened with its notes {r[:3]}')
        check(any('before switching' in n for n in r[3]), f'unsaved trip A kept in Saved trips {r[3]}')
        await pg.evaluate("YallaApp.go('trips',{})"); await pg.wait_for_timeout(700)
        i = await S(pg, "S.trips.findIndex(x=>x.name.includes('before switching'))")
        await act(pg, f'[data-act=xTripOpen][data-i="{i}"]')
        r = await S(pg, "[S.itin[0][0].id,S.journal[0],S.dayNames[0]]")
        check(r == ['pyramids', 'A note', 'A day 1'], f'back to A with its notes {r}')
        await ctx.close()
        # 5 shared link: same tab and fresh tab
        code = 'karnak%400700%3Bluxortemple%401800'
        ctx, pg = await page(b)
        await pg.evaluate(f"location.hash='#plan={code}'"); await pg.wait_for_timeout(900)
        check(await pg.evaluate("document.body.dataset.view") == 'importplan', 'same-tab link opens the preview')
        t = await pg.evaluate("document.querySelector('main').innerText")
        check('Karnak' in t and 'Save as a new trip' in t and 'places and times only' in t, 'preview lists the plan and says it is a template')
        await act(pg, '[data-act=xImpNew]')
        r = await S(pg, "[S.itin[0][0].id,S.trips.length,S.trips[0].itin[0][0].id]")
        check(r == ['pyramids', 1, 'karnak'], f'save as new keeps the active trip {r}')
        await pg.evaluate(f"location.hash='#plan={code}'"); await pg.wait_for_timeout(900)
        await act(pg, '[data-act=xImpReplace]')
        check(await S(pg, "S.itin[0][0].id") == 'pyramids', 'first tap on replace changes nothing')
        await act(pg, '[data-act=xImpReplace]')
        r = await S(pg, "[S.itin[0][0].id,S.trips.some(x=>x.name.includes('before import'))]")
        check(r == ['karnak', True], f'replace: plan applied and old trip kept {r}')
        await pg.evaluate("YallaApp.go('trip',{})"); await pg.wait_for_timeout(600)
        await act(pg, '[data-act=xUndoDoc]')
        r = await S(pg, "[S.itin[0][0].id,S.trips.some(x=>x.name.includes('before import'))]")
        check(r == ['pyramids', False], f'undo restores the previous trip {r}')
        await ctx.close()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = await ctx.new_page()
        await ctx.route('**/*', lambda r: r.fulfill(body='window.YALLA_CONFIG={}', content_type='application/javascript') if r.request.url.endswith('/config.js') else (r.continue_() if r.request.url.startswith(BASE.rstrip('/')) else r.abort()))
        await pg.add_init_script(st(A))
        await pg.goto(BASE + f'#plan={code}', wait_until='load'); await pg.wait_for_timeout(1500)
        check(await pg.evaluate("document.body.dataset.view") == 'importplan', 'fresh-tab link opens the preview first')
        try: await pg.wait_for_selector('[data-act=xImpNew]', timeout=5000)
        except Exception: pass
        check(await pg.evaluate("(()=>{const b=document.querySelector('[data-act=xImpNew]');return !!b&&b.getBoundingClientRect().bottom < innerHeight})()"), 'import button visible without scrolling')
        await ctx.close()
        # 6 storage failure
        ctx, pg = await page(b)
        await pg.evaluate("(()=>{window.__realSet=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError')}})()")
        await pg.evaluate("YallaApp.go('trips',{})"); await pg.wait_for_timeout(600)
        await pg.evaluate("window.__toasts=[];new MutationObserver(m=>m.forEach(x=>x.addedNodes.forEach(n=>{if(n.nodeType===1&&/toast/.test(n.className))__toasts.push(n.textContent)}))).observe(document.body,{childList:true,subtree:true})")
        await pg.fill('#trip-name', 'Quota trip'); await act(pg, '[data-act=xTripSave]')
        check(await pg.evaluate("!!document.getElementById('save9') && document.getElementById('save9').innerText.includes('could not save')"), 'save failure shown')
        tt = ' | '.join(await pg.evaluate("__toasts"))
        check('NOT saved' in tt and 'Plan saved' not in tt and 'Trip saved' not in tt, f'no success message when storage refuses ({tt!r})')
        check(await S(pg, "S.trips.some(x=>x.name==='Quota trip')"), 'trip kept in memory')
        await pg.evaluate("(()=>{Storage.prototype.setItem=window.__realSet})()")
        await act(pg, '#save9 [data-act=xSaveRetry]')
        check(await pg.evaluate("!document.getElementById('save9')") and 'Quota trip' in await pg.evaluate("localStorage.getItem('yalla-demo-v1')"), 'retry saves and clears the alert')
        await ctx.close()
        # 7 (retest) a labels-only / notes-only trip is content: switching keeps a saved copy (survives reload); import asks first
        for meta, key in (("dayNames:{0:'Arrival day'},", 'dayNames'), ("journal:{0:'Hotel is near the bridge'},", 'journal')):
            ctx, pg = await page(b, [[]], meta + "trips:[{name:'Trip B',itin:%s,dayNames:{},journal:{},at:1}]," % json.dumps([[{'id': 'karnak', 'time': '07:00'}]]))
            await pg.evaluate("YallaApp.go('trips',{})"); await pg.wait_for_timeout(600)
            await act(pg, '[data-act=xTripOpen][data-i="0"]')
            await pg.reload(); await pg.wait_for_timeout(1500)
            kept = await S(pg, f"S.trips.filter(x=>x.auto&&Object.values(x.{key}||{{}}).some(Boolean)).length")
            check(kept == 1, f'{key}-only trip kept as a saved copy across reload when switching ({kept})')
            await ctx.close()
            ctx, pg = await page(b, [[]], meta)
            await pg.evaluate("location.hash='#plan=karnak%400700'"); await pg.wait_for_timeout(900)
            await act(pg, '[data-act=xImpReplace]')
            check(await S(pg, f"Object.values(S.{key}||{{}}).some(Boolean)") and await pg.evaluate("!!document.querySelector('[role=alert]')"), f'{key}-only trip: replacing asks first')
            await ctx.close()
        await b.close()
    if FAILS:
        print('H4 CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('H4 checks OK (no eviction, recoverable delete, day names/notes stay with days and trips, import preview same/fresh tab, safe default, confirmed replace + undo, storage failure shown + retry)')
def _run():
    try: asyncio.run(main())
    except SystemExit: raise
    except Exception as e:   # an older build can break a later step; report what failed so far
        print('CHECK FAILED (stopped early: %s: %s)' % (type(e).__name__, str(e).splitlines()[0][:160])); [print(' -', f) for f in FAILS]; sys.exit(1)
_run()
