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
