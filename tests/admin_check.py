"""Team dashboard (admin.html) in the browser, against an in-browser fake Supabase (tests/fake_supabase_team.js; no network).

  python3 tests/admin_check.py [SHOTS_DIR]     # BASE defaults to http://localhost:8765/

Checks (Phase 4 step 8): document review queue (pending oldest first, checked list, private file opened through a 60-second
signed link, accept, not-accept needs a reason and sends it), provider applications (required documents shown as accepted /
missing, approve form checked before sending and the right arguments sent, server refusals shown as text, not-approve needs a
reason, decided applications have no status menu), providers (verified tick goes through admin_set_provider_verified, removing
it needs a reason, commission percent checked then sent, empty clears it, samples cannot get one), bookings show the commission
as not charged, visitor tips (Phase 6 step 5b: pending oldest first, approve, not-approve and hide need a reason, author
never shown by name or email, tip text escaped), loyalty points (Phase 6 step 6b: exact look-up only, balance and history
with who corrected, correction checked before sending — reason, not 0, not below 0 — and the right arguments sent), app health
(Phase 7 step 3: client_errors of 14 days counted per hour/day/week, spike, grouped problems, version/screen/browser, text escaped), a non-team account is refused. axe-core (WCAG 2.1 A/AA) 0 violations on every tab at 390 and 1280 px and on
each open form. Fails if any request leaves for a real server. Screenshots at 390 and 1280 px when SHOTS_DIR is given.
Needs: (cd web && npm ci) for axe-core, Playwright with Chromium.
"""
import asyncio, json, os, pathlib, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = os.environ.get('BASE', 'http://localhost:8765/')
FAKE = (ROOT / 'tests' / 'fake_supabase_team.js').read_text()
AXE = (ROOT / 'web' / 'node_modules' / 'axe-core' / 'axe.min.js').read_text()
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
T0 = '2026-12-1'
import datetime as _dt
_NOW = _dt.datetime(2026, 12, 14, 8, 0, tzinfo=_dt.timezone.utc)  # the page clock (set_fixed_time 10:00+02:00)
_ISO = lambda h: (_NOW - _dt.timedelta(hours=h)).strftime('%Y-%m-%dT%H:%M:%SZ')
SEED = {
    'care_requests': [{'id': 'c1aa0000-0000-4000-8000-000000000001', 'status': 'new', 'hospital': 'As-Salam', 'treatment': 'Dental implants', 'preferred_when': 'March', 'contact': '+201001112222', 'created_at': _ISO(30)}],
    'reports': [{'id': 'r1aa0000-0000-4000-8000-000000000001', 'case_no': 'YL-1001', 'type': 'r_over', 'details': 'Asked for more', 'status': 'open', 'created_at': _ISO(2)}],
    'providers': [
        {'id': 'p-sample', 'name': 'Sample Guide', 'kind': 'guide', 'languages': ['EN'], 'price_egp': 900, 'verified': False, 'active': True, 'is_demo': True, 'rating': 0, 'reviews_count': 0},
        {'id': 'mona-guide', 'name': 'Mona Guide', 'kind': 'guide', 'languages': ['EN', 'AR'], 'price_egp': 1200, 'verified': False, 'active': False, 'is_demo': False, 'rating': 0, 'reviews_count': 0},
        {'id': 'omar-driver', 'name': 'Omar Driver', 'kind': 'driver', 'languages': ['AR'], 'price_egp': 600, 'verified': True, 'active': True, 'is_demo': False, 'rating': 0, 'reviews_count': 0},
        {'id': 'nile-clinic', 'name': 'Nile Clinic', 'kind': 'clinic', 'languages': ['EN'], 'price_egp': 800, 'verified': True, 'active': False, 'is_demo': False, 'rating': 0, 'reviews_count': 0}],
    'provider_private': [{'provider_id': 'omar-driver', 'login_email': 'omar@example.com', 'commission_pct': 10}],
    'provider_applications': [
        {'id': 'a1aa0000', 'name': 'Sara Hassan', 'phone': '+20 100 111 2222', 'kind': 'guide', 'city': 'Luxor', 'languages': 'English, French', 'licence_no': 'G-123', 'status': 'vetting', 'user_id': 'u-sara', 'created_at': T0 + '1T08:00:00Z'},
        {'id': 'a2bb0000', 'name': 'Karim Nile', 'phone': '+20 100 333 4444', 'kind': 'felucca', 'city': 'Aswan', 'languages': 'Arabic', 'status': 'new', 'user_id': None, 'created_at': T0 + '2T08:00:00Z'},
        {'id': 'a3cc0000', 'name': 'Hany Taxi', 'phone': '+20 100 555 6666', 'kind': 'driver', 'city': 'Cairo', 'languages': 'Arabic, English', 'status': 'called', 'user_id': 'u-hany', 'created_at': T0 + '2T09:00:00Z'},
        {'id': 'a4dd0000', 'name': 'Old Applicant', 'phone': '+20 100 777 8888', 'kind': 'guide', 'city': 'Giza', 'status': 'rejected', 'decision_note': 'Licence expired in 2024.', 'user_id': 'u-old', 'reviewed_by': 'team@example.com', 'reviewed_at': T0 + '0T08:00:00Z', 'created_at': T0 + '0T07:00:00Z'},
        {'id': 'a5ee0000', 'name': 'Laila Cook', 'phone': '+20 100 999 0000', 'kind': 'hotel', 'city': 'Dahab', 'status': 'new', 'user_id': 'u-laila', 'created_at': T0 + '3T09:00:00Z'}],
    'provider_documents': [
        {'id': 'd1', 'user_id': 'u-sara', 'application_id': 'a1aa0000', 'kind': 'passport', 'status': 'accepted', 'file_name': 'passport.pdf', 'storage_path': 'u-sara/passport-1.pdf', 'size_bytes': 812000, 'reviewed_by': 'team@example.com', 'reviewed_at': T0 + '2T10:00:00Z', 'created_at': T0 + '1T09:00:00Z'},
        {'id': 'd2', 'user_id': 'u-sara', 'application_id': 'a1aa0000', 'kind': 'guide_licence', 'status': 'pending', 'file_name': 'licence-scan.jpg', 'storage_path': 'u-sara/guide_licence-2.jpg', 'size_bytes': 2400000, 'created_at': T0 + '1T09:05:00Z'},
        {'id': 'd3', 'user_id': 'u-sara', 'application_id': 'a1aa0000', 'kind': 'insurance', 'status': 'pending', 'file_name': 'شهادة-تأمين.pdf', 'storage_path': 'u-sara/insurance-3.pdf', 'size_bytes': 51000, 'created_at': T0 + '3T09:05:00Z'},
        {'id': 'd4', 'user_id': 'u-hany', 'application_id': 'a3cc0000', 'kind': 'national_id', 'status': 'accepted', 'file_name': 'id.png', 'storage_path': 'u-hany/national_id-4.png', 'size_bytes': 400000, 'created_at': T0 + '2T09:30:00Z'},
        {'id': 'd5', 'user_id': 'u-mona', 'provider_id': 'mona-guide', 'kind': 'passport', 'status': 'accepted', 'file_name': 'p.pdf', 'storage_path': 'u-mona/passport-5.pdf', 'size_bytes': 300000, 'created_at': T0 + '0T09:30:00Z'},
        {'id': 'd6', 'user_id': 'u-mona', 'provider_id': 'mona-guide', 'kind': 'guide_licence', 'status': 'accepted', 'file_name': 'l.pdf', 'storage_path': 'u-mona/guide_licence-6.pdf', 'size_bytes': 300000, 'created_at': T0 + '0T09:31:00Z'}],
    'bookings': [{'id': 'b1', 'title': 'Airport ride', 'subtitle': 'Omar Driver', 'total_egp': 1500, 'status': 'confirmed', 'provider_id': 'omar-driver', 'scheduled_for': T0 + '6T07:00:00Z', 'created_at': T0 + '4T07:00:00Z'},
                 {'id': 'b2', 'title': 'Pyramids walk', 'subtitle': 'Sample Guide', 'total_egp': 900, 'status': 'cancelled', 'provider_id': 'p-sample', 'scheduled_for': None, 'created_at': T0 + '4T06:00:00Z'}],
    'community_tips': [
        {'id': 11, 'user_id': 'u-tourist-1', 'place_id': 'karnak', 'lang': 'en', 'body': 'Go at 6 am, the light on the columns is lovely and it is cool.', 'status': 'pending', 'created_at': T0 + '3T08:00:00Z'},
        {'id': 12, 'user_id': 'u-tourist-2', 'place_id': None, 'lang': 'ar', 'body': 'احمل نقودًا صغيرة للحمامات <b>bold</b>', 'status': 'pending', 'created_at': T0 + '2T08:00:00Z'},
        {'id': 13, 'user_id': 'u-tourist-3', 'place_id': 'giza', 'lang': 'fr', 'body': 'Prenez de l’eau, il y a peu d’ombre sur le plateau.', 'status': 'approved', 'reviewed_by': 'team@example.com', 'reviewed_at': T0 + '2T09:00:00Z', 'created_at': T0 + '1T08:00:00Z'},
        {'id': 14, 'user_id': 'u-tourist-4', 'place_id': 'giza', 'lang': 'en', 'body': 'Call my cousin for cheap camels +20100', 'status': 'rejected', 'review_note': 'Advertising and a phone number.', 'reviewed_by': 'team@example.com', 'reviewed_at': T0 + '1T09:00:00Z', 'created_at': T0 + '0T08:00:00Z'}],
    'client_errors': [
        *[{'id': 100 + i, 'msg': f"Cannot read properties of undefined (reading 'name{i}')", 'src': 'index-AbCd1234.js:1:' + str(900 + i), 'version': 'v54', 'view': 'guide', 'ua': 'Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0 Mobile Safari/537.36', 'created_at': f'2026-12-14T07:{10 + 7 * i:02d}:00Z'} for i in range(6)],
        {'id': 90, 'msg': 'Failed to fetch', 'src': 'promise', 'version': 'v53', 'view': 'home', 'ua': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', 'created_at': '2026-12-11T09:00:00Z'},
        {'id': 91, 'msg': 'Failed to fetch', 'src': 'promise', 'version': 'v53', 'view': 'trip', 'ua': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', 'created_at': '2026-12-11T10:00:00Z'},
        {'id': 92, 'msg': '<img src=x onerror="window.__xss=1">', 'src': 'index-ZzZz9876.js:1:5', 'version': 'v53', 'view': 'checkout', 'ua': '', 'created_at': '2026-12-04T09:00:00Z'},
        {'id': 93, 'msg': 'Old error outside the 14 days', 'src': 'app.js:3', 'version': 'v40', 'view': 'home', 'ua': '', 'created_at': '2026-11-20T09:00:00Z'}],
    'users': [{'id': 'u-tourist-1', 'email': 'Anna.Visitor@example.com'}, {'id': 'u-tourist-2', 'email': 'karim@example.com'}],
    'loyalty_ledger': [
        {'id': 1, 'user_id': 'u-tourist-1', 'booking_id': 'b7c3d2e1-0000-4000-8000-000000000001', 'points': 120, 'reason': 'booking_completed', 'note': None, 'created_by': 'system', 'created_at': T0 + '2T12:00:00Z'},
        {'id': 2, 'user_id': 'u-tourist-1', 'booking_id': None, 'points': -20, 'reason': 'team_adjust', 'note': 'Booking was <b>refunded</b> in cash.', 'created_by': 'mona@yalla.example', 'created_at': T0 + '3T12:00:00Z'}],
    'booking_commissions': [{'booking_id': 'b1', 'provider_id': 'omar-driver', 'commission_pct': 10, 'base_egp': 1500, 'commission_egp': 150, 'charged': False, 'created_at': T0 + '4T07:00:00Z'}],
}
TABS = ['overview', 'sos', 'reports', 'care', 'bookings', 'apps', 'docs', 'tips', 'msgs', 'alerts', 'points', 'providers', 'reviews', 'errors']
fails, leaks = [], []

def check(cond, msg):
    if not cond: fails.append(msg)

async def open_page(b, width=1280, seed=None):
    ctx = await b.new_context(viewport={'width': width, 'height': 900}, timezone_id='Asia/Riyadh', service_workers='block', reduced_motion='reduce')
    pg = await ctx.new_page()
    await pg.clock.set_fixed_time('2026-12-14T10:00:00+02:00')
    host = BASE.rstrip('/')
    async def route(r):
        u = r.request.url
        if u == BASE + 'config.js':
            return await r.fulfill(body='window.YALLA_CONFIG={supabaseUrl:"https://fixture.invalid",supabaseAnonKey:"fixture-key"}', content_type='application/javascript')
        if u.startswith('https://esm.sh/@supabase/supabase-js'):
            return await r.fulfill(body=FAKE, content_type='application/javascript', headers={'access-control-allow-origin': '*'})
        if u.startswith('https://unpkg.com/leaflet'):
            return await r.fulfill(body='', content_type='text/css' if u.endswith('.css') else 'application/javascript')
        if 'fonts.g' in u: return await r.abort()
        if u.startswith(host) or u.startswith('about:'): return await r.continue_()
        leaks.append(u); return await r.abort()
    await ctx.route('**/*', route)
    await pg.add_init_script(f"window.__fakeDb={json.dumps(seed or SEED)};")
    await pg.goto(BASE + 'admin.html', wait_until='load'); await pg.wait_for_timeout(400)
    return ctx, pg

async def axe(pg, label):
    if not await pg.evaluate('!!window.axe'): await pg.evaluate(AXE)
    v = await pg.evaluate("axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}).then(r=>r.violations.map(v=>v.id+' x'+v.nodes.length+' '+(v.nodes[0]||{}).target))")
    check(not v, f'axe {label}: {v}')
    return 1

async def rpcs(pg, name):
    return [c[2] for c in await pg.evaluate('__calls') if c[0] == 'rpc' and c[1] == name]

async def tabto(pg, t):
    await pg.click(f'.tabs [data-tab={t}]'); await pg.wait_for_timeout(100)

async def main():
    n_axe = 0
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # every tab, both widths
        for w in (390, 1280):
            ctx, pg = await open_page(b, w)
            for t in TABS:
                await tabto(pg, t)
                n_axe += await axe(pg, f'{t} {w}')
                check(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1') or t in ('providers',), f'{t} {w}: no horizontal scroll')
                if SHOTS: await pg.screenshot(path=str(SHOTS / f'admin-{t}-{w}.png'), full_page=True)
            if w == 390:
                await tabto(pg, 'docs')
                check(await pg.locator('[data-accept=d2]').is_visible() and await pg.locator('[data-open=d2]').is_visible(), 'docs 390: actions visible on a phone')
                await tabto(pg, 'apps')
                check(await pg.locator('[data-approve=a1aa0000]').is_visible(), 'apps 390: approve visible on a phone')
                await tabto(pg, 'tips')
                check(await pg.locator('[data-tipok="11"]').is_visible() and await pg.locator('[data-hidetip="13"]').is_visible(), 'tips 390: actions visible on a phone')
                await tabto(pg, 'points'); await pg.fill('#lq', 'anna.visitor@example.com'); await pg.press('#lq', 'Enter'); await pg.wait_for_timeout(200)
                check(await pg.locator('[data-adjust]').is_visible() and 'Booking was <b>refunded</b> in cash.' in await pg.inner_text('#tv'), 'points 390: account, history and correction visible on a phone')
                check(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'points 390: no horizontal scroll')
                n_axe += await axe(pg, 'points account 390')
                if SHOTS: await pg.screenshot(path=str(SHOTS / 'admin-points-account-390.png'), full_page=True)
            await ctx.close()

        ctx, pg = await open_page(b)
        txt = await pg.inner_text('.kpis')
        check('Documents to check 2' in ' '.join(txt.split()), f'KPI documents to check = 2: {txt!r}')
        # ---------- documents ----------
        await tabto(pg, 'docs')
        tv = await pg.inner_text('#tv')
        check('Waiting for review (2)' in tv, 'two pending documents')
        ids = await pg.evaluate("[...document.querySelectorAll('[data-accept]')].map(b=>b.dataset.accept)")
        check(ids == ['d2', 'd3'], f'pending oldest first: {ids}')
        check('Sara Hassan' in tv and 'applicant · guide' in tv and 'Mona Guide' in tv and 'provider mona-guide' in tv, 'document owner shown (applicant / provider)')
        check('2.3 MB' in tv and '50 KB' in tv, 'file sizes shown')
        async with ctx.expect_page() as pop:
            await pg.click('[data-open=d2]')
        popup = await pop.value; await popup.wait_for_url('**/signed-file**'); await popup.wait_for_load_state()
        check(popup.url.startswith(BASE.rstrip('/') + '/signed-file?path=u-sara%2Fguide_licence-2.jpg'), f'file opened through the signed link: {popup.url}')
        check(await popup.evaluate('window.opener === null'), 'file tab has no opener')
        await popup.close()
        su = [c for c in await pg.evaluate('__calls') if c[0] == 'signedUrl']
        check(su == [['signedUrl', 'provider-docs', 'u-sara/guide_licence-2.jpg', 60]], f'signed link for 60 s on the private bucket: {su}')
        await pg.click('[data-accept=d2]'); await pg.wait_for_timeout(250)
        check((await rpcs(pg, 'review_provider_document'))[-1:] == [{'p_id': 'd2', 'p_decision': 'accepted', 'p_note': None}], 'accept args')
        check(await pg.locator('[data-accept=d2]').count() == 0 and 'Waiting for review (1)' in await pg.inner_text('#tv'), 'accepted leaves the queue')
        await pg.click('[data-rejdoc=d3]'); await pg.wait_for_timeout(100)
        check(await pg.evaluate("document.activeElement.id") == 'rn', 'reason box focused')
        n_axe += await axe(pg, 'docs reject form')
        await pg.fill('#rn', ' x '); await pg.click('#rn-ok'); await pg.wait_for_timeout(100)
        check('at least 3 characters' in await pg.inner_text('#pn-msg'), 'reason required message')
        check(len(await rpcs(pg, 'review_provider_document')) == 1, 'no rejection sent without a reason')
        n_axe += await axe(pg, 'docs reject form with error')
        if SHOTS: await pg.screenshot(path=str(SHOTS / 'admin-docs-reject-1280.png'), full_page=True)
        await pg.fill('#rn', 'Insurance certificate is not readable.'); await pg.click('#rn-ok'); await pg.wait_for_timeout(250)
        check((await rpcs(pg, 'review_provider_document'))[-1] == {'p_id': 'd3', 'p_decision': 'rejected', 'p_note': 'Insurance certificate is not readable.'}, 'reject args')
        tv = await pg.inner_text('#tv')
        check('No documents waiting.' in tv and 'Insurance certificate is not readable.' in tv, 'queue empty, reason shown in checked list')
        # Escape closes a panel
        await tabto(pg, 'apps'); await pg.click('[data-rejapp=a3cc0000]'); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        check(await pg.locator('.panel').count() == 0 and await pg.evaluate("document.activeElement.dataset.rejapp") == 'a3cc0000', 'Escape closes the form and returns focus')

        # ---------- applications ----------
        tv = await pg.inner_text('#tv')
        check(await pg.locator('select[data-id=a4dd0000]').count() == 0 and 'Licence expired in 2024.' in tv, 'decided application: no status menu, reason shown')
        opts = await pg.evaluate("[...document.querySelectorAll('select[data-id=a1aa0000] option')].map(o=>o.value)")
        check(opts == ['new', 'called', 'vetting'], f'status menu has only working states: {opts}')
        sara = await pg.inner_text('tr:has([data-approve=a1aa0000])')
        check('✓ ID or passport' in sara and '✓ Guide licence' in sara, f'Sara: documents complete after accept: {sara!r}')
        hany = await pg.inner_text('tr:has([data-approve=a3cc0000])')
        check('✓ ID or passport' in hany and '✗ Driving licence' in hany and 'Documents still needed' in hany, 'Hany: driving licence missing')
        laila = await pg.inner_text('tr:has([data-approve=a5ee0000])')
        check('hotel' in laila and 'treated as' not in laila and 'can’t be listed in the app yet' in laila and '✗ Guide licence' not in laila, f'hotel application kept as hotel, identity only, not listable: {laila!r}')
        check('No sign-in account' in await pg.inner_text('tr:has([data-approve=a2bb0000])'), 'application without account flagged')
        await pg.click('[data-approve=a1aa0000]'); await pg.wait_for_timeout(100)
        check(await pg.input_value('#ap-id') == 'sara-hassan-a1aa', 'suggested provider id')
        check(await pg.input_value('#ap-egp') == '', 'no invented price')
        check(await pg.evaluate("document.activeElement.id") == 'ap-egp', 'price field focused')
        n_axe += await axe(pg, 'approve form')
        await pg.click('#ap-ok'); await pg.wait_for_timeout(100)
        check('Price:' in await pg.inner_text('#pn-msg') and not await rpcs(pg, 'approve_provider_application'), 'price required, nothing sent')
        await pg.fill('#ap-id', 'Sara!'); await pg.fill('#ap-egp', '1400'); await pg.click('#ap-ok'); await pg.wait_for_timeout(100)
        check('Provider id' in await pg.inner_text('#pn-msg') and not await rpcs(pg, 'approve_provider_application'), 'bad id refused before sending')
        n_axe += await axe(pg, 'approve form with error')
        if SHOTS: await pg.screenshot(path=str(SHOTS / 'admin-approve-1280.png'), full_page=True)
        await pg.fill('#ap-id', 'mona-guide'); await pg.click('#ap-ok'); await pg.wait_for_timeout(200)
        check('already used' in await pg.inner_text('#pn-msg'), 'server refusal id_taken shown as text')
        await pg.fill('#ap-id', 'sara-luxor'); await pg.fill('#ap-ar', 'مرشدة في الأقصر'); await pg.click('#ap-ok'); await pg.wait_for_timeout(300)
        check((await rpcs(pg, 'approve_provider_application'))[-1] == {'p_app': 'a1aa0000', 'p_provider_id': 'sara-luxor', 'p_price_egp': 1400, 'p_service_en': 'Guide · Luxor', 'p_service_ar': 'مرشدة في الأقصر'}, 'approve args')
        row = await pg.inner_text('tr:has(b:text-is("Sara Hassan"))')
        check('approved' in row and 'sara-luxor' in row and await pg.locator('[data-approve=a1aa0000]').count() == 0, f'approved row: {row!r}')
        # approve Hany (driving licence missing) -> server refusal shown
        await pg.click('[data-approve=a3cc0000]'); await pg.fill('#ap-egp', '700'); await pg.click('#ap-ok'); await pg.wait_for_timeout(200)
        check('Documents still needed (accepted): driving licence.' in await pg.inner_text('#pn-msg'), 'documents_incomplete shown')
        await pg.click('#pn-no')
        await pg.click('[data-approve=a2bb0000]'); await pg.fill('#ap-egp', '500'); await pg.click('#ap-ok'); await pg.wait_for_timeout(200)
        check('no sign-in account' in await pg.inner_text('#pn-msg'), 'no_account shown')
        await pg.click('#pn-no')
        await pg.click('[data-rejapp=a3cc0000]'); await pg.click('#rn-ok'); await pg.wait_for_timeout(100)
        check(not await rpcs(pg, 'reject_provider_application'), 'no rejection without reason')
        await pg.fill('#rn', 'We need a valid driving licence first.'); await pg.click('#rn-ok'); await pg.wait_for_timeout(250)
        check((await rpcs(pg, 'reject_provider_application'))[-1] == {'p_app': 'a3cc0000', 'p_reason': 'We need a valid driving licence first.'}, 'reject application args')
        check(await pg.locator('select[data-id=a3cc0000]').count() == 0, 'rejected application has no status menu')
        await pg.select_option('select[data-id=a5ee0000]', 'called'); await pg.wait_for_timeout(250)
        up = [c for c in await pg.evaluate('__calls') if c[0] == 'update' and c[1] == 'provider_applications']
        check(up[-1:] == [['update', 'provider_applications', {'status': 'called'}, 'a5ee0000']], f'working state saved: {up}')

        # ---------- providers ----------
        await tabto(pg, 'providers')
        check(await pg.locator('[data-verify=p-sample]').is_disabled() and await pg.locator('[data-comm=p-sample]').count() == 0, 'sample: no verify, no commission')
        check(await pg.locator('[data-verify=sara-luxor]').is_checked(), 'approved provider verified')
        check(await pg.locator('[data-prov=nile-clinic][data-f=active]').is_disabled() and 'not yet for clinic' in await pg.inner_text('tr:has([data-verify=nile-clinic])'), 'clinic provider cannot be listed in the app')
        check(not await pg.locator('[data-prov=omar-driver][data-f=active]').is_disabled(), 'driver listing still editable')
        await pg.check('[data-verify=mona-guide]'); await pg.wait_for_timeout(250)
        check((await rpcs(pg, 'admin_set_provider_verified'))[-1] == {'p_provider': 'mona-guide', 'p_verified': True, 'p_note': None}, 'verify args')
        check(await pg.locator('[data-verify=mona-guide]').is_checked(), 'verified ticked')
        check(not [c for c in await pg.evaluate('__calls') if c[0] == 'update' and c[1] == 'providers' and 'verified' in c[2]], 'verified never written directly')
        await pg.click('[data-verify=omar-driver]'); await pg.wait_for_timeout(150)
        check(await pg.locator('.panel').count() == 1 and len(await rpcs(pg, 'admin_set_provider_verified')) == 1, 'unverify asks for a reason first')
        n_axe += await axe(pg, 'unverify form')
        await pg.fill('#rn', 'Licence suspended by the ministry.'); await pg.click('#rn-ok'); await pg.wait_for_timeout(250)
        check((await rpcs(pg, 'admin_set_provider_verified'))[-1] == {'p_provider': 'omar-driver', 'p_verified': False, 'p_note': 'Licence suspended by the ministry.'}, 'unverify args')
        check(not await pg.locator('[data-verify=omar-driver]').is_checked(), 'unverified')
        check(await pg.input_value('[data-comm=omar-driver]') == '10', 'existing commission shown')
        await pg.fill('[data-comm=mona-guide]', '60'); await pg.press('[data-comm=mona-guide]', 'Tab'); await pg.wait_for_timeout(200)
        check(not await rpcs(pg, 'admin_set_commission') and await pg.input_value('[data-comm=mona-guide]') == '', 'commission over 50 refused before sending')
        await pg.fill('[data-comm=mona-guide]', '12.5'); await pg.press('[data-comm=mona-guide]', 'Tab'); await pg.wait_for_timeout(200)
        check((await rpcs(pg, 'admin_set_commission'))[-1] == {'p_provider': 'mona-guide', 'p_pct': 12.5}, 'commission args')
        await pg.fill('[data-comm=omar-driver]', ''); await pg.press('[data-comm=omar-driver]', 'Tab'); await pg.wait_for_timeout(200)
        check((await rpcs(pg, 'admin_set_commission'))[-1] == {'p_provider': 'omar-driver', 'p_pct': None}, 'empty clears the rate')
        await pg.check('[data-prov=mona-guide][data-f=active]'); await pg.wait_for_timeout(200)
        up = [c for c in await pg.evaluate('__calls') if c[0] == 'update' and c[1] == 'providers']
        check(up[-1:] == [['update', 'providers', {'active': True}, 'mona-guide']], f'listing saved: {up}')
        if SHOTS: await pg.screenshot(path=str(SHOTS / 'admin-providers-after-1280.png'), full_page=True)
        # ---------- visitor tips ----------
        check('Tips to check 2' in ' '.join((await pg.inner_text('.kpis')).split()), 'KPI tips to check = 2')
        await tabto(pg, 'tips')
        tv = await pg.inner_text('#tv')
        ids = await pg.evaluate("[...document.querySelectorAll('[data-tipok]')].map(b=>b.dataset.tipok)")
        check(ids == ['12', '11'], f'pending tips oldest first: {ids}')
        check('Waiting for review (2)' in tv and 'Shown to visitors (1)' in tv and 'Advertising and a phone number.' in tv, 'tip queues and reason shown')
        check(await pg.locator('#tv b:text-is("bold")').count() == 0 and '<b>bold</b>' in tv, 'tip text escaped')
        check('u-tourist-1' not in tv and 'account u-touris' in tv and '@' not in tv.replace('team@example.com', ''), 'author not shown by name or email')
        check(await pg.locator('[data-rejtip="14"], [data-hidetip="14"], [data-tipok="14"]').count() == 0, 'rejected tip has no actions')
        check(await pg.get_attribute('[lang=ar][dir=auto]', 'dir') == 'auto', 'Arabic tip has its language and direction')
        await pg.click('[data-tipok="11"]'); await pg.wait_for_timeout(250)
        check((await rpcs(pg, 'review_tip'))[-1:] == [{'p_id': 11, 'p_decision': 'approve', 'p_note': None}], 'approve tip args (numeric id)')
        check('Shown to visitors (2)' in await pg.inner_text('#tv'), 'approved tip moves to shown')
        await pg.click('[data-rejtip="12"]'); await pg.wait_for_timeout(100)
        check(await pg.evaluate("document.activeElement.id") == 'rn', 'tip reason box focused')
        await pg.fill('#rn', 'no'); await pg.click('#rn-ok'); await pg.wait_for_timeout(100)
        check('at least 3 characters' in await pg.inner_text('#pn-msg') and len(await rpcs(pg, 'review_tip')) == 1, 'tip rejection needs a reason, nothing sent')
        n_axe += await axe(pg, 'tip reject form with error')
        if SHOTS: await pg.screenshot(path=str(SHOTS / 'admin-tips-reject-1280.png'), full_page=True)
        await pg.fill('#rn', 'Please write about a place or practical advice.'); await pg.click('#rn-ok'); await pg.wait_for_timeout(250)
        check((await rpcs(pg, 'review_tip'))[-1] == {'p_id': 12, 'p_decision': 'reject', 'p_note': 'Please write about a place or practical advice.'}, 'reject tip args')
        check('No tips waiting.' in await pg.inner_text('#tv'), 'tip queue empty')
        await pg.click('[data-hidetip="13"]'); await pg.wait_for_timeout(100)
        n_axe += await axe(pg, 'tip hide form')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        check(await pg.locator('.panel').count() == 0 and await pg.evaluate("document.activeElement.dataset.hidetip") == '13', 'Escape closes the hide form and returns focus')
        # someone else hid it meanwhile -> server refusal as text
        await pg.evaluate("__fakeDb.community_tips.find(t=>t.id===13).status='hidden'")
        await pg.click('[data-hidetip="13"]'); await pg.fill('#rn', 'Outdated: the ticket office moved.'); await pg.click('#rn-ok'); await pg.wait_for_timeout(200)
        check('Only a tip shown' in await pg.inner_text('#pn-msg'), 'not_approved shown as text')
        await pg.evaluate("__fakeDb.community_tips.find(t=>t.id===13).status='approved'")
        await pg.click('#rn-ok'); await pg.wait_for_timeout(250)
        check((await rpcs(pg, 'review_tip'))[-1] == {'p_id': 13, 'p_decision': 'hide', 'p_note': 'Outdated: the ticket office moved.'}, 'hide tip args')
        tv = await pg.inner_text('#tv')
        check('Shown to visitors (1)' in tv and 'Outdated: the ticket office moved.' in tv, 'hidden tip moves to closed list with reason')
        # ---------- Phase 11: owners, reply-by, alerts ----------
        check('past the reply-by time' in await pg.inner_text('main'), 'late warning shown (care request from 30 h ago)')
        await tabto(pg, 'care')
        tv = await pg.inner_text('#tv')
        check('Late by' in tv, 'care request shows late')
        await pg.fill('[data-owner="care"]', 'Mona'); await pg.press('[data-owner="care"]', 'Tab'); await pg.wait_for_timeout(250)
        check((await rpcs(pg, 'team_assign_case'))[-1] == {'p_kind': 'care', 'p_ref': 'c1aa0000-0000-4000-8000-000000000001', 'p_owner': 'Mona'}, 'assign owner args')
        await tabto(pg, 'reports')
        check('Reply by' in await pg.inner_text('#tv'), 'fresh complaint shows reply-by time')
        await tabto(pg, 'alerts')
        await pg.fill('#al-te', 'x'); await pg.fill('#al-be', 'Closed for an event today.'); await pg.click('#al-ok'); await pg.wait_for_timeout(250)
        check('Title: 3 to 90' in await pg.inner_text('#al-st'), 'alert title validation message')
        await pg.fill('#al-te', 'Egyptian Museum closed today'); await pg.select_option('#al-lv', 'closure'); await pg.fill('#al-pl', 'tahrir'); await pg.select_option('#al-ci', 'cairo')
        await pg.click('#al-ok'); await pg.wait_for_timeout(300)
        args = (await rpcs(pg, 'team_post_alert'))[-1]
        check(args['p_level'] == 'closure' and args['p_place'] == 'tahrir' and args['p_city'] == 'cairo' and args['p_hours'] == 24, f'post alert args {args}')
        tv = await pg.inner_text('#tv')
        check('Posted.' in tv and 'Showing' in tv and 'Egyptian Museum closed today' in tv, 'alert listed as showing')
        n_axe += await axe(pg, 'alerts tab after posting')
        await pg.click('[data-alwd="1"]'); await pg.wait_for_timeout(300)
        check('Withdrawn' in await pg.inner_text('#tv'), 'alert withdrawn')
        if SHOTS: await pg.screenshot(path=str(SHOTS / 'admin-alerts-1280.png'), full_page=True)
        # ---------- visitor messages (Phase 10 team chat) ----------
        check('Unread visitor messages 1' in ' '.join((await pg.inner_text('.kpis')).split()), 'KPI unread messages = 1')
        await tabto(pg, 'msgs')
        tv = await pg.inner_text('#tv')
        check('Visitor messages (2)' in tv and 'u-visito' in tv and 'guest' in tv, 'thread list with short ref and guest tag')
        check('@' not in tv, 'no email in thread list')
        await pg.click('[data-msgopen="u-visitor-chat-2"]'); await pg.wait_for_timeout(250)
        tv = await pg.inner_text('#tv')
        check('<b>Can</b> I see Karnak at night?' in tv and await pg.locator('#tv b:text-is("Can")').count() == 0, 'message text escaped')
        check(await pg.evaluate("document.activeElement.id") == 'msg-reply', 'reply box focused')
        n_axe += await axe(pg, 'open conversation')
        await pg.fill('#msg-reply', 'You are welcome. Enjoy Luxor!'); await pg.click('#msg-send'); await pg.wait_for_timeout(300)
        ra = (await rpcs(pg, 'team_reply'))[-1]   # retest 3: each reply also carries its own reference (p_client_id, a UUID)
        check({k: ra.get(k) for k in ('p_user', 'p_body')} == {'p_user': 'u-visitor-chat-2', 'p_body': 'You are welcome. Enjoy Luxor!'} and __import__('re').fullmatch(r'[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}', str(ra.get('p_client_id'))), f'reply args {ra}')
        check('Sent. The visitor sees it in the app.' in await pg.inner_text('#tv') and 'Enjoy Luxor!' in await pg.inner_text('.thread'), 'reply shown')
        if SHOTS: await pg.screenshot(path=str(SHOTS / 'admin-messages-1280.png'), full_page=True)
        await pg.click('#msg-back'); await pg.wait_for_timeout(250)
        check('Visitor messages (2)' in await pg.inner_text('#tv'), 'back to the list')
        # ---------- loyalty points ----------
        await tabto(pg, 'points')
        await pg.click('#lf button[type=submit]'); await pg.wait_for_timeout(100)
        check('Type the visitor' in await pg.inner_text('#tv') and not await rpcs(pg, 'admin_find_loyalty'), 'empty look-up refused, nothing sent')
        await pg.fill('#lq', 'anna'); await pg.press('#lq', 'Enter'); await pg.wait_for_timeout(200)
        check('No account with exactly that email or id.' in await pg.inner_text('#tv') and await pg.locator('[data-adjust]').count() == 0, 'partial text finds nothing')
        check(await pg.evaluate("document.activeElement.id") == 'lq', 'focus back on the look-up box after no result')
        await pg.fill('#lq', '  Anna.Visitor@EXAMPLE.com '); await pg.press('#lq', 'Enter'); await pg.wait_for_timeout(200)
        check((await rpcs(pg, 'admin_find_loyalty'))[-1] == {'p_query': 'Anna.Visitor@EXAMPLE.com'}, 'look-up sends the trimmed text')
        check((await rpcs(pg, 'admin_loyalty_history'))[-1:] == [{'p_user': 'u-tourist-1'}], 'history asked for the found account')
        tv = await pg.inner_text('#tv')
        check('Anna.Visitor@example.com' in tv and 'u-tourist-1' in tv, 'account shown')
        sm = ' '.join((await pg.inner_text('table.sum')).split())
        check('100 120 2' in sm, f'balance / earned / rows: {sm}')
        check(await pg.evaluate("document.activeElement.id") == 'acct-h', 'focus on the account heading')
        hist = await pg.evaluate("[...document.querySelectorAll('#tv table.docs tr')].slice(1).map(r=>r.innerText.replace(/\\s+/g,' ').trim())")
        check(len(hist) == 2 and '-20' in hist[0] and 'Team correction: Booking was <b>refunded</b> in cash.' in hist[0] and 'mona@yalla.example' in hist[0], f'newest first, reason escaped, who: {hist[:1]}')
        check('+120' in hist[1] and 'Completed booking b7c3d2e1' in hist[1] and 'automatic' in hist[1], f'earn row: {hist[1:]}')
        check(await pg.locator('#tv b:text-is("refunded")').count() == 0, 'ledger note escaped')
        n_axe += await axe(pg, 'points account')
        await pg.click('[data-adjust]'); await pg.wait_for_timeout(100)
        check(await pg.evaluate("document.activeElement.id") == 'lp', 'points box focused')
        await pg.click('#lp-ok'); await pg.wait_for_timeout(100)
        check('whole number' in await pg.inner_text('#pn-msg'), 'empty points refused')
        await pg.fill('#lp', '25'); await pg.click('#lp-ok'); await pg.wait_for_timeout(100)
        check('at least 3 characters' in await pg.inner_text('#pn-msg'), 'correction needs a reason')
        await pg.fill('#lp', '-101'); await pg.fill('#rn', 'Too many points'); await pg.click('#lp-ok'); await pg.wait_for_timeout(100)
        check('below 0' in await pg.inner_text('#pn-msg') and not await rpcs(pg, 'admin_adjust_loyalty'), 'below zero refused before sending, nothing sent')
        n_axe += await axe(pg, 'points correction form with error')
        if SHOTS: await pg.screenshot(path=str(SHOTS / 'admin-points-adjust-1280.png'), full_page=True)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        check(await pg.locator('.panel').count() == 0 and await pg.evaluate("document.activeElement.dataset.adjust") == 'u-tourist-1', 'Escape closes the correction form and returns focus')
        await pg.click('[data-adjust]'); await pg.fill('#lp', '25'); await pg.fill('#rn', '  Guide was late, goodwill.  '); await pg.click('#lp-ok'); await pg.wait_for_timeout(300)
        check((await rpcs(pg, 'admin_adjust_loyalty')) == [{'p_user': 'u-tourist-1', 'p_points': 25, 'p_note': 'Guide was late, goodwill.'}], 'correction args')
        sm = ' '.join((await pg.inner_text('table.sum')).split())
        check('125 120 3' in sm and 'Guide was late, goodwill.' in await pg.inner_text('#tv') and await pg.locator('.panel').count() == 0, f'new balance and row shown: {sm}')
        await pg.evaluate("__fakeDb.users = __fakeDb.users.filter(u => u.id !== 'u-tourist-1')")
        await pg.click('[data-adjust]'); await pg.fill('#lp', '5'); await pg.fill('#rn', 'Another try'); await pg.click('#lp-ok'); await pg.wait_for_timeout(200)
        check('no longer exists' in await pg.inner_text('#pn-msg'), 'not_found shown as text')
        await pg.keyboard.press('Escape')
        # ---------- app health (Phase 7 step 3) ----------
        await tabto(pg, 'errors')
        tv = ' '.join((await pg.inner_text('#tv')).split())
        sm = ' '.join((await pg.inner_text('table.sum')).split())
        check('Last hour 6' in sm and 'Last 24 hours 6' in sm and 'Last 7 days 8' in sm and 'Last 14 days 9' in sm and 'Different problems (14 days) 3' in sm, f'health counts: {sm}')
        check('More errors than usual: 6 in the last hour' in tv, 'spike shown')
        check('Old error outside the 14 days' not in tv, 'rows older than 14 days not read')
        check([c for c in await pg.evaluate('__calls') if c[0] == 'gte' and c[1] == 'client_errors' and c[2] == 'created_at' and c[3].startswith('2026-11-30T08:00')], 'errors read from 14 days back')
        first = ' '.join((await pg.inner_text('#tv table.docs tr:nth-child(2)')).split())
        check(first.startswith("Cannot read properties of undefined (reading 'name5')") and 'only in newest version' in first and 'index.js' in first and ' 6 6 ' in first and 'guide' in first, f'grouped problem first: {first}')
        check(await pg.evaluate('window.__xss') is None and await pg.locator('#tv img').count() == 0 and '<img src=x' in tv, 'error text escaped')
        check('Samsung Internet · Android' in tv and 'Safari · iOS' in tv and 'v54 newest' in tv, 'by browser and version')
        aria = await pg.get_attribute('#tv svg', 'aria-label')
        check('12-14 6' in aria and '12-11 2' in aria and '12-04 1' in aria, f'chart label: {aria}')
        n_axe += await axe(pg, 'app health')
        if SHOTS: await pg.screenshot(path=str(SHOTS / 'admin-health-1280.png'), full_page=True)
        # ---------- bookings ----------
        await tabto(pg, 'bookings')
        tv = await pg.inner_text('#tv')
        check('EGP 150' in tv and '(10 %)' in tv and 'never charged' in tv, 'commission shown as not charged')
        await ctx.close()

        # not on the team
        ctx, pg = await open_page(b, 1280, {**SEED, 'admin': False})
        # no errors
        ctx2, pg2 = await open_page(b, 390, {**SEED, 'client_errors': []})
        await tabto(pg2, 'errors')
        check('No app errors reported in the last 14 days.' in await pg2.inner_text('#tv'), 'empty health view')
        n_axe += await axe(pg2, 'app health empty 390')
        if SHOTS: await pg2.screenshot(path=str(SHOTS / 'admin-health-empty-390.png'), full_page=True)
        await ctx2.close()
        check('not on the Yalla team list' in await pg.inner_text('#root') and await pg.locator('.kpis').count() == 0, 'non-team account refused')
        n_axe += await axe(pg, 'refused sign-in')
        await ctx.close()
        await b.close()
    if leaks: fails.append(f'network requests left the test: {leaks[:5]}')
    if fails:
        print('FAILED:'); [print(' -', f) for f in fails]; sys.exit(1)
    print(f'Team dashboard OK: documents review, approvals, verification, commission, bookings, visitor tips, visitor messages, loyalty points, app health; axe-core 0 violations on {n_axe} checks; no network.')

asyncio.run(main())
