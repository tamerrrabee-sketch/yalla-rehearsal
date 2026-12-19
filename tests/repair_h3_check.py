"""H3 regression (team dashboard): each SOS event shows what happened to the team alert, from the stored dispatch_state.
'Queued' is labelled "not proof of delivery"; disabled / not set up / failed say nobody was notified; an event without the
column (database not updated) says Unknown; nothing claims delivery. Uses the fake Supabase of tests/admin_check.py."""
import asyncio, pathlib, sys
SRC = (pathlib.Path(__file__).resolve().parent / 'admin_check.py').read_text()
exec(SRC.split('async def main():')[0])          # SEED, open_page, check, fails, leaks ... without running admin_check
H = lambda h: _ISO(h)
SOS = [
    {'id': 's1000000-0000-4000-8000-000000000001', 'status': 'new', 'language': 'en', 'created_at': H(1), 'escalations': 0, 'dispatch_state': 'disabled', 'last_alert_at': None},
    {'id': 's1000000-0000-4000-8000-000000000002', 'status': 'new', 'language': 'ar', 'created_at': H(2), 'escalations': 0, 'dispatch_state': 'not_configured', 'last_alert_at': None},
    {'id': 's1000000-0000-4000-8000-000000000003', 'status': 'new', 'language': 'fr', 'created_at': H(3), 'escalations': 2, 'dispatch_state': 'queue_failed', 'last_alert_at': None},
    {'id': 's1000000-0000-4000-8000-000000000004', 'status': 'new', 'language': 'de', 'created_at': H(4), 'escalations': 1, 'dispatch_state': 'queued', 'last_alert_at': H(4)},
    {'id': 's1000000-0000-4000-8000-000000000005', 'status': 'closed', 'language': 'en', 'created_at': H(5), 'escalations': 0},
    # retest: queued first, a later escalation failed — earlier queue evidence must stay visible
    {'id': 's1000000-0000-4000-8000-000000000006', 'status': 'new', 'language': 'ru', 'created_at': H(6), 'escalations': 1, 'dispatch_state': 'queue_failed', 'alert_history': 'known', 'last_queued_at': H(6), 'last_alert_at': H(6)},
    # retest: no attempt records (history unknown) with an old unverifiable time
    {'id': 's1000000-0000-4000-8000-000000000007', 'status': 'new', 'language': 'zh', 'created_at': H(7), 'escalations': 0, 'dispatch_state': 'not_attempted', 'alert_history': 'unknown', 'unverified_alert_at': H(7), 'last_alert_at': None},
]
async def main():
    from playwright.async_api import async_playwright
    seed = dict(SEED); seed['sos_events'] = SOS
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx, pg = await open_page(b, 1280, seed); await pg.wait_for_timeout(800)
        await tabto(pg, 'sos')
        rows = await pg.evaluate("[...document.querySelectorAll('table tr')].slice(1).map(r=>r.innerText.replace(/\\s+/g,' '))")
        want = ['Latest attempt: alerts are off, no alert queued', 'Latest attempt: alerts not set up, no alert queued', 'Latest attempt could not be queued',
                'Alert queued (not proof of delivery)', 'Unknown (database not updated)', 'earlier alert queued', 'Alert history unknown (no attempt records)', 'unverified']
        check(len(rows) == 7, f'seven SOS rows ({len(rows)})')
        r6 = next((r for r in rows if 'earlier alert queued' in r), '')
        check('Latest attempt could not be queued' in r6 and 'nobody' not in r6.lower(), f'queued-then-failed keeps earlier queue evidence ({r6[:160]!r})')
        for w in want: check(any(w in r for r in rows), f'dashboard shows "{w}"')
        txt = ' '.join(rows).lower()
        check('delivered' not in txt and 'alert sent' not in txt and 'nobody was notified' not in txt, 'no row claims delivery or non-delivery')
        check('(attempts, not deliveries)' in txt, 'escalation count labelled as attempts')
        await axe(pg, 'sos tab')
        await b.close()
    if leaks: fails.append(f'network leaks {leaks}')
    if fails:
        print('H3 DASHBOARD CHECK FAILED:'); [print(' -', f) for f in fails]; sys.exit(1)
    print('H3 dashboard checks OK (latest attempt per SOS event; earlier queue evidence kept; unknown history labelled; queued is not delivery; axe 0)')
asyncio.run(main())
