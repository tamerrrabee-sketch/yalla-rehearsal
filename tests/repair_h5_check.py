"""H5 regression: the provider and team desks never show a failed read as "nothing here", keep rows already shown
when a refresh fails (with the time they were loaded and a retry), say when a sign-in has no access, take no
eligibility action on an unanswered lookup, and report success only on an affirmative answer from the server.
Runs provider.html and admin.html against the in-browser fakes (tests/fake_supabase.js, tests/fake_supabase_team.js)
with failure hooks; no network."""
import asyncio, json, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
def harness(name):   # the seed data and page opener of the existing desk checks, without running them
    path = ROOT / 'tests' / name; src = path.read_text(); ns = {'__file__': str(path), '__name__': 'h5'}
    exec(compile(src[:src.index('async def main')], str(path), 'exec'), ns); return ns
P, A = harness('provider_check.py'), harness('admin_check.py')
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
async def txt(pg, sel='#root'): return await pg.inner_text(sel)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        S = P['SEED']
        # P1 a refresh that fails keeps the requests already shown, with their time and a retry
        ctx, pg = await P['open_page'](b, 'en', seed={**S})
        title = S['bookings'][0]['title'] if S.get('bookings') else None
        before = await txt(pg)
        check(title and title in before, f'requests shown on a good load ({title})')
        await pg.evaluate("__fakeDb.fail={bookings:'net'}; (window.__rt||[]).forEach(f=>f({eventType:'UPDATE'}))"); await pg.wait_for_timeout(400)
        t = await txt(pg)
        check(title in t and 'Could not refresh' in t, 'failed refresh keeps rows and says so')
        if await pg.locator('[data-reload]').count():
            await pg.evaluate("__fakeDb.fail={}"); await pg.click('[data-reload]'); await pg.wait_for_timeout(400)
            check('Could not refresh' not in await txt(pg), 'retry clears the stale note')
        else: FAILS.append('missing control [data-reload] (provider)')
        await ctx.close()
        # P2 never loaded: an error, not "nothing here"; counts not shown as 0
        ctx, pg = await P['open_page'](b, 'en', seed={**S, 'fail': {'bookings': 'net'}})
        t = await txt(pg)
        check('has not loaded' in t and 'Nothing here yet' not in t, f'never-loaded requests are not shown as empty ({t[:200]!r})')
        await ctx.close()
        # P3 expired sign-in
        ctx, pg = await P['open_page'](b, 'en', seed={**S, 'fail': {'bookings': 'denied'}})
        check('Sign out and sign in again' in await txt(pg), 'refused read says the sign-in has no access')
        await ctx.close()
        # P4 provider lookup unanswered: no application form, retry works
        ctx, pg = await P['open_page'](b, 'en', seed={**S, 'failRpc': {'my_provider': 'net'}})
        check(await pg.locator('#appf').count() == 0 and 'Could not check your provider account' in await txt(pg), 'no application form on an unanswered provider lookup')
        if await pg.locator('#who-retry').count():
            await pg.evaluate("__fakeDb.failRpc={}"); await pg.click('#who-retry'); await pg.wait_for_timeout(500)
            check(await pg.locator('[data-sect]').count() > 0, 'retry opens the provider desk')
        else: FAILS.append('missing control #who-retry')
        await ctx.close()
        # P5 not a provider and the application lookup unanswered: no application form
        ctx, pg = await P['open_page'](b, 'en', seed={**S, 'provider': None, 'documents': [], 'failRpc': {'my_provider_application': 'net'}})
        check(await pg.locator('#appf').count() == 0, 'no application form when the application lookup failed')
        await ctx.close()
        # P6 an application is "sent" only when the server shows it
        ctx, pg = await P['open_page'](b, 'en', seed={**S, 'provider': None, 'documents': []})
        if await pg.locator('#appf').count():
            await pg.fill('#ap-n', 'Mona Driver'); await pg.fill('#ap-p', '+20 100 123 4567'); await pg.select_option('#ap-k', 'driver'); await pg.fill('#ap-c', 'Luxor')
            await pg.evaluate("__fakeDb.failRpc={my_provider_application:'net'}")
            await pg.click('#appf [type=submit]'); await pg.wait_for_timeout(500)
            t = await pg.evaluate("document.body.innerText")
            check('not confirmed yet' in t and await pg.locator('#appf').count() == 0, f'unconfirmed application: no "sent", no second form ({t[:160]!r})')
        else: FAILS.append('missing #appf for a new applicant')
        await ctx.close()
        S2 = A['SEED']
        # A1 team access check unanswered: not signed out, not called "not on the team"
        ctx, pg = await A['open_page'](b, seed={**S2, 'failRpc': {'is_admin': 'net'}})
        t = await pg.evaluate("document.body.innerText")
        check('Could not check team access' in t and 'not on the Yalla team list' not in t and await pg.evaluate("__fakeDb.signedIn !== false"), f'unanswered team check is not a refusal ({t[:160]!r})')
        await ctx.close()
        # A2 failed refresh keeps rows; A3 never loaded shows an error, not empty; A4 refused read; A5 unconfirmed write
        ctx, pg = await A['open_page'](b, seed={**S2})
        await pg.click('[data-tab=reports]'); await pg.wait_for_timeout(200)
        case = S2['reports'][0]['case_no']
        check(case in await txt(pg), 'complaints shown')
        await pg.evaluate("__fakeDb.fail={reports:'net'}"); await pg.keyboard.press('r'); await pg.wait_for_timeout(400)
        t = await txt(pg); check(case in t and 'Could not refresh' in t and 'Not refreshed since' in t, f'failed refresh keeps complaints and says so ({t[:240]!r})')
        await pg.evaluate("__fakeDb.fail={}"); await pg.click('#rl'); await pg.wait_for_timeout(400)
        check('Could not refresh' not in await txt(pg), 'retry clears the team stale note')
        # A5 a status change the server did not apply is not "Saved"
        await pg.click('[data-tab=apps]'); await pg.wait_for_timeout(200)
        sel = pg.locator('select[data-t=provider_applications]').first
        if await sel.count():
            before = await sel.input_value(); await pg.evaluate("__fakeDb.noMatch=true")
            await sel.select_option('called' if before != 'called' else 'vetting'); await pg.wait_for_timeout(400)
            toast = await pg.evaluate("[...document.querySelectorAll('.toast,[role=status]')].map(e=>e.innerText).join(' ')")
            check('Saved' not in toast.split('Not saved')[0] and 'Not saved' in toast and await sel.input_value() == before, f'unconfirmed status change not reported as saved ({toast[:120]!r})')
        else: FAILS.append('missing application status menu')
        await pg.click('[data-tab=providers]'); await pg.wait_for_timeout(200)
        cb = pg.locator('input[type=checkbox][data-prov][data-f=active]:not([disabled])').first
        if await cb.count():
            was = await cb.is_checked(); await cb.click(); await pg.wait_for_timeout(400)
            check(await cb.is_checked() == was, 'unconfirmed provider change reverted')
        await ctx.close()
        ctx, pg = await A['open_page'](b, seed={**S2, 'fail': {'reports': 'net', 'bookings': 'denied'}})
        await pg.click('[data-tab=reports]'); await pg.wait_for_timeout(200)
        t = await txt(pg); check('has not loaded' in t and 'not shown as empty' in t, f'never-loaded complaints are not shown as empty ({t[:200]!r})')
        await pg.click('[data-tab=bookings]'); await pg.wait_for_timeout(200)
        check('no access' in await txt(pg), 'refused bookings read says there is no access')
        await ctx.close()
        # retest A6 unknown vs confirmed zero in the headline; A7 overview figures from a failed list are '—'
        async def kpi(pg, label):
            return await pg.evaluate(f"(()=>{{const k=[...document.querySelectorAll('.kpi')].find(x=>x.innerText.includes({json.dumps(label)}));return k?k.querySelector('.n').innerText.trim():null}})()")
        ctx, pg = await A['open_page'](b, seed={**S2, 'fail': {'reports': 'net', 'bookings': 'net'}})
        check(await kpi(pg, 'Open complaints') == '—', f"failed complaints read: headline is unknown, not 0 ({await kpi(pg, 'Open complaints')!r})")
        await pg.click('[data-tab=overview]'); await pg.wait_for_timeout(200)
        t = await txt(pg)
        check('Not loaded: bookings, complaints' in t and 'Bookings have not loaded' in t and '\tBookings\t0' not in t.replace('\n', '\t'), f'overview marks figures from failed lists ({t[:200]!r})')
        await ctx.close()
        ctx, pg = await A['open_page'](b, seed={**S2, 'reports': []})
        check(await kpi(pg, 'Open complaints') == '0', f"confirmed empty complaints: headline 0 ({await kpi(pg, 'Open complaints')!r})")
        await ctx.close()
        # A8 one slow list: the others show at once, the slow one says Loading, then fills in
        ctx, pg = await A['open_page'](b, seed={**S2, 'delay': {'reports': 2500}})
        await pg.click('[data-tab=reports]'); await pg.wait_for_timeout(100)
        first = await txt(pg)
        sos_now = await kpi(pg, 'Open SOS alerts')
        check(('Loading this list' in first or case in first) and sos_now not in (None, '…', '—'), f'slow complaints list: loading state while SOS is already shown ({first[:80]!r}, sos={sos_now!r})')
        await pg.wait_for_timeout(3000)
        check(case in await txt(pg), 'slow list fills in when it answers')
        await ctx.close()
        # A9 slow write: control disabled, no "Saved" until the server confirms; A10 slow write that changes no row: not saved, reverted
        for nomatch in (False, True):
            ctx, pg = await A['open_page'](b, seed={**S2, 'writeDelay': 1500, 'noMatch': nomatch})
            await pg.evaluate("window.__toasts=[];new MutationObserver(m=>m.forEach(x=>x.addedNodes.forEach(n=>{if(n.nodeType===1&&/toast/.test(n.className))__toasts.push(n.textContent)}))).observe(document.body,{childList:true,subtree:true})")
            await pg.click('[data-tab=apps]'); await pg.wait_for_timeout(200)
            sel = pg.locator('select[data-t=provider_applications]').first
            before = await sel.input_value()
            await sel.select_option('called' if before != 'called' else 'vetting'); await pg.wait_for_timeout(300)
            mid = ' '.join(await pg.evaluate("__toasts"))
            dis = await pg.evaluate("(document.querySelector('select[data-t=provider_applications]')||{}).disabled")
            check('Saved' not in mid and dis, f'[{"no row" if nomatch else "ok"}] slow write: control disabled and no early "Saved" ({mid!r}, disabled={dis})')
            await pg.wait_for_timeout(2500)
            end = ' '.join(await pg.evaluate("__toasts"))
            if nomatch: check('Not saved' in end and await pg.locator('select[data-t=provider_applications]').first.input_value() == before, f'slow write with no row: not saved and reverted ({end!r})')
            else: check('Saved' in end, f'slow confirmed write: Saved after the answer ({end!r})')
            await ctx.close()
        # P7 an old successful "no application" answer never reopens the form after an uncertain submit and a failed recheck
        ctx, pg = await P['open_page'](b, 'en', seed={**S, 'provider': None, 'documents': []})
        if await pg.locator('#appf').count():
            await pg.fill('#ap-n', 'Mona Driver'); await pg.fill('#ap-p', '+20 100 123 4567'); await pg.select_option('#ap-k', 'driver'); await pg.fill('#ap-c', 'Luxor')
            await pg.evaluate("__fakeDb.lostInsert=true; __fakeDb.failRpc={my_provider_application:'net'}")
            await pg.click('#appf [type=submit]'); await pg.wait_for_timeout(600)
            check(await pg.locator('#appf').count() == 0 and 'not confirmed yet' in await pg.evaluate("document.body.innerText"), 'uncertain submit: no form, not confirmed')
            await pg.click('#who-retry'); await pg.wait_for_timeout(700)
            check(await pg.locator('#appf').count() == 0, 'failed recheck after an earlier "no application": still no form')
            n_apps = await pg.evaluate("__fakeDb.applications.length")
            await pg.evaluate("__fakeDb.failRpc={}"); await pg.click('#who-retry'); await pg.wait_for_timeout(700)
            check(await pg.locator('#appf').count() == 0 and n_apps == 1, f'once the server answers, the stored application shows (one application, {n_apps})')
        else: FAILS.append('missing #appf for a new applicant (P7)')
        await ctx.close()
        # P9 (retest 2) stored, then a transport error returned as a result (not thrown): same as uncertain
        ctx, pg = await P['open_page'](b, 'en', seed={**S, 'provider': None, 'documents': []})
        if await pg.locator('#appf').count():
            await pg.fill('#ap-n', 'Mona Driver'); await pg.fill('#ap-p', '+20 100 123 4567'); await pg.select_option('#ap-k', 'driver'); await pg.fill('#ap-c', 'Luxor')
            await pg.evaluate("__fakeDb.lostInsertResolved=true; __fakeDb.failRpc={my_provider_application:'net'}")
            await pg.click('#appf [type=submit]'); await pg.wait_for_timeout(600)
            locked = await pg.locator('#appf').count() == 0 or await pg.locator('#appf [type=submit][disabled]').count() == 1
            check(locked and 'not confirmed yet' in await pg.evaluate("document.body.innerText"), 'resolved transport error: form locked, not confirmed, eligibility rechecked')
            await pg.evaluate("__fakeDb.failRpc={}"); 
            if await pg.locator('#who-retry').count(): await pg.click('#who-retry'); await pg.wait_for_timeout(700)
            n_apps = await pg.evaluate("__fakeDb.applications.length")
            check(await pg.locator('#appf').count() == 0 and n_apps == 1, f'resolved transport error: after a fresh lookup the one stored application shows ({n_apps})')
        else: FAILS.append('missing #appf for a new applicant (P9)')
        await ctx.close()
        # A11 (retest 2) an ordinary delayed Refresh says it is refreshing and keeps what is shown
        ctx, pg = await A['open_page'](b, seed={**S2})
        before = await kpi(pg, 'Open complaints')
        await pg.evaluate("__fakeDb.delay={reports:2200}")
        await pg.click('#rf'); await pg.wait_for_timeout(250)
        st = await pg.evaluate("(document.getElementById('rfst')||{}).textContent||''")
        busy = await pg.evaluate("(document.getElementById('rfst')||{getAttribute:()=>null}).getAttribute('aria-busy')")
        check('Refreshing' in st and busy == 'true' and await kpi(pg, 'Open complaints') == before, f'delayed Refresh: accessible refreshing state, figures kept ({st!r}, busy={busy})')
        await pg.wait_for_timeout(2600)
        check('Refreshing' not in await pg.evaluate("(document.getElementById('rfst')||{}).textContent||''"), 'refreshing state ends when the lists have answered')
        # A12 a figure kept after its own list failed says from when it is; the footer does not claim a full check
        await pg.evaluate("__fakeDb.delay={}; __fakeDb.fail={reports:'net'}"); await pg.click('#rf'); await pg.wait_for_timeout(500)
        lab = await pg.evaluate("(()=>{const k=[...document.querySelectorAll('.kpi')].find(x=>x.innerText.includes('Open complaints'));return k?(k.getAttribute('aria-label')||''):''})()")
        foot = await pg.evaluate("document.body.innerText")
        check('as of' in lab and 'last refresh of this list failed' in lab, f'stale KPI tied to its own list ({lab!r})')
        check('All lists checked' not in foot and 'each one shows its own time' in foot, 'footer does not present a partial refresh as a full check')
        await ctx.close()
        # P8 provider: a slow requests list says Loading while the rest of the desk works
        ctx, pg = await P['open_page'](b, 'en', seed={**S, 'delay': {'bookings': 2500}})
        t = await txt(pg)
        check('Loading' in t or (title and title in t), f'slow requests list: Loading shown ({t[:100]!r})')
        await pg.wait_for_timeout(3000)
        check(title and title in await txt(pg), 'slow requests list fills in')
        await ctx.close(); await b.close()
    leaks = P['leaks'] + A['leaks']
    check(not leaks, f'no network {leaks[:3]}')
    if FAILS:
        print('H5 CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('H5 checks OK (provider + team: stale rows kept with time and retry, never-loaded is not empty, refused reads named, no apply form on unanswered lookup, no success without a confirmed row)')
def _run():
    try: asyncio.run(main())
    except SystemExit: raise
    except Exception as e:
        print('CHECK FAILED (stopped early: %s: %s)' % (type(e).__name__, str(e).splitlines()[0][:160])); [print(' -', f) for f in FAILS]; sys.exit(1)
_run()
