"""Provider page (provider.html) in the browser, against an in-browser fake Supabase (tests/fake_supabase.js; no network).

  python3 tests/provider_check.py [SHOTS_DIR]     # BASE defaults to http://localhost:8765/

Checks, in all 6 languages: sign-in screen, requests / services & prices / free times / documents views render translated texts
with the right direction; a signed-in account without a provider sees the application form, and with an application its status,
the documents still needed and the upload form; axe-core (WCAG 2.1 A/AA) 0 violations on each view (and on the forms with an error showing); flows: add and
edit a service (right RPC arguments, client-side validation stops a bad price), add free times for 3 days in Egypt time while
the browser is in another time zone, overlap error shown, a booked time shows its places and cannot be deleted, close and
delete a free time; send an application (form checked first), upload a document to the private bucket in the caller's own
folder (type/size/no-file checked before any upload), withdraw it; a rejected application shows the reason and no upload. Fails if any request leaves for a real server. Screenshots at 390 and 1280 px when SHOTS_DIR is given.
Needs: (cd web && npm ci) for axe-core, Playwright with Chromium.
"""
import asyncio, json, os, pathlib, re, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = os.environ.get('BASE', 'http://localhost:8765/')
FAKE = (ROOT / 'tests' / 'fake_supabase.js').read_text()
AXE = (ROOT / 'web' / 'node_modules' / 'axe-core' / 'axe.min.js').read_text()
LANGS = ['en', 'ar', 'fr', 'de', 'ru', 'zh']
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
PROVIDER = {'id': 'p_test', 'name': 'Test Guide', 'name_ar': 'مرشد تجربة', 'service_en': 'Private guide', 'service_ar': 'مرشد خاص',
            'rating': None, 'reviews_count': 0, 'active': False, 'verified': True, 'ntfy_topic': None}
# 14 Dec 2026 10:00 Cairo. One booked slot (2 places, 1 booked) on 16 Dec 09:00-13:00 Cairo.
SEED = {'signedIn': True, 'provider': PROVIDER,
        'services': [{'id': 'sv1', 'title_en': 'Pyramids half day', 'title_ar': 'نص يوم الأهرامات', 'duration_min': 240, 'price_egp': 1500, 'active': True, 'sort': 0, 'created_at': '2026-12-01T00:00:00Z'}],
        'slots': [{'id': 'sl1', 'starts_at': '2026-12-16T07:00:00.000Z', 'ends_at': '2026-12-16T11:00:00.000Z', 'capacity': 2, 'open': True}],
        'bookings': [{'id': 'b1', 'title': 'Pyramids half day', 'subtitle': 'Test Guide', 'scheduled_for': '2026-12-16T07:00:00Z', 'total_egp': 1500,
                      'status': 'confirmed', 'visitor_name': 'Ana', 'meeting_point': 'Gate', 'provider_note': None, 'created_at': '2026-12-14T07:00:00Z', 'slot_id': 'sl1'}],
        'documents': [{'id': 'd1', 'kind': 'passport', 'status': 'accepted', 'review_note': None, 'file_name': 'passport.pdf', 'storage_path': 'u1/passport-a.pdf', 'created_at': '2026-12-02T08:00:00Z'},
                      {'id': 'd2', 'kind': 'guide_licence', 'status': 'rejected', 'review_note': 'Photo is blurred, please upload a clearer scan.', 'file_name': 'licence.jpg', 'storage_path': 'u1/guide_licence-b.jpg', 'created_at': '2026-12-03T08:00:00Z'},
                      {'id': 'd3', 'kind': 'insurance', 'status': 'pending', 'review_note': None, 'file_name': 'a-very-long-insurance-certificate-file-name-2026.pdf', 'storage_path': 'u1/insurance-c.pdf', 'created_at': '2026-12-04T08:00:00Z'}]}
APPLICANT = {**SEED, 'provider': None, 'documents': [SEED['documents'][0], SEED['documents'][1]],
             'applications': [{'id': 'a1', 'name': 'Test Guide', 'phone': '+20 100 000 0000', 'kind': 'guide', 'status': 'vetting', 'created_at': '2026-12-01T08:00:00Z'}]}
TX = None
fails, leaks = [], []

def check(cond, msg):
    if not cond: fails.append(msg)

async def open_page(b, lang, width=390, seed=SEED, tz='Asia/Riyadh'):
    ctx = await b.new_context(viewport={'width': width, 'height': 900}, timezone_id=tz, service_workers='block', reduced_motion='reduce')
    pg = await ctx.new_page()
    await pg.clock.set_fixed_time('2026-12-14T10:00:00+02:00')
    host = BASE.rstrip('/')
    async def route(r):
        u = r.request.url
        if u == BASE + 'config.js':
            return await r.fulfill(body='window.YALLA_CONFIG={supabaseUrl:"https://fixture.invalid",supabaseAnonKey:"fixture-key"}', content_type='application/javascript')
        if u.startswith('https://esm.sh/@supabase/supabase-js'):
            return await r.fulfill(body=FAKE, content_type='application/javascript', headers={'access-control-allow-origin': '*'})
        if 'fonts.g' in u:
            return await r.abort()
        if u.startswith(host):
            return await r.continue_()
        leaks.append(u); return await r.abort()
    await pg.route('**/*', route)
    await pg.add_init_script(f"window.__fakeDb={json.dumps(seed)};try{{localStorage.setItem('yalla-prov-lang',{json.dumps(lang)})}}catch(e){{}}")
    await pg.goto(BASE + 'provider.html', wait_until='load'); await pg.wait_for_timeout(500)
    return ctx, pg

async def axe(pg, label):
    if not await pg.evaluate('!!window.axe'): await pg.evaluate(AXE)
    v = await pg.evaluate("axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}).then(r=>r.violations.map(v=>v.id+' x'+v.nodes.length+' '+(v.nodes[0]||{}).target))")
    check(not v, f'axe {label}: {v}')
    return 1

async def tx(pg):
    return await pg.evaluate("import('./js/provider-lib.js').then(m=>m.TX)")

async def main():
    global TX
    n_axe = 0
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for i, lang in enumerate(LANGS):
            T = lambda k: TX[k][i]
            # sign-in screen
            ctx, pg = await open_page(b, lang, seed={**SEED, 'signedIn': False})
            TX = TX or await tx(pg)
            check(await pg.inner_text('h1') == T('ttl'), f'{lang}: title')
            check(await pg.evaluate('document.documentElement.dir') == ('rtl' if lang == 'ar' else 'ltr'), f'{lang}: dir')
            check(await pg.locator('#go').inner_text() == T('signIn'), f'{lang}: sign-in button')
            n_axe += await axe(pg, f'{lang} sign-in')
            await ctx.close()
            for width in ([390, 1280] if lang in ('en', 'ar') or SHOTS else [390]):
                ctx, pg = await open_page(b, lang, width)
                check(T('s_req') in await pg.inner_text('nav.sect'), f'{lang}: sections')
                check(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{lang} {width}: no horizontal scroll on requests')
                check(await pg.locator('.card .tag.confirmed').count() == 1, f'{lang}: new request listed')
                if width == 390: n_axe += await axe(pg, f'{lang} requests')
                if SHOTS: await pg.screenshot(path=str(SHOTS / f'prov-{lang}-req-{width}.png'), full_page=True)
                await pg.click('[data-sect=svc]')
                check(T('svcIntro') in await pg.inner_text('#root'), f'{lang}: services intro')
                check(await pg.evaluate("(l)=>Number(1500).toLocaleString({en:'en-GB',ar:'ar-EG',fr:'fr-FR',de:'de-DE',ru:'ru-RU',zh:'zh-CN'}[l])", lang) in await pg.inner_text('.item'), f'{lang}: service price shown')
                if width == 390: n_axe += await axe(pg, f'{lang} services')
                if SHOTS: await pg.screenshot(path=str(SHOTS / f'prov-{lang}-svc-{width}.png'), full_page=True)
                await pg.click('[data-sect=slot]')
                txt = await pg.inner_text('#root')
                check(T('slotIntro') in txt, f'{lang}: slots intro')
                check(await pg.locator('[data-dslot=sl1]').count() == 0, f'{lang}: booked slot has no delete button')
                check(await pg.locator('[data-eslot=sl1]').count() == 1, f'{lang}: booked slot can be edited')
                check(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{lang} {width}: no horizontal scroll on free times')
                if width == 390: n_axe += await axe(pg, f'{lang} free times')
                if SHOTS: await pg.screenshot(path=str(SHOTS / f'prov-{lang}-slot-{width}.png'), full_page=True)
                await ctx.close()

            # documents section of a provider
            ctx, pg = await open_page(b, lang)
            await pg.click('[data-sect=docs]')
            txt = await pg.inner_text('#root')
            check(T('docsT') in txt and T('docsPrivate') in txt, f'{lang}: documents section')
            check(T('ds_accepted') in txt and T('ds_rejected') in txt and T('ds_pending') in txt, f'{lang}: document states')
            check('Photo is blurred' in txt, f'{lang}: rejection note shown')
            check(await pg.locator('[data-wdoc]').count() == 1, f'{lang}: only the pending document can be withdrawn')
            check(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{lang}: no horizontal scroll on documents')
            n_axe += await axe(pg, f'{lang} documents')
            if SHOTS: await pg.screenshot(path=str(SHOTS / f'prov-{lang}-docs-390.png'), full_page=True)
            await ctx.close()
            # signed in, no provider, no application -> application form
            ctx, pg = await open_page(b, lang, seed={**SEED, 'provider': None, 'documents': []})
            check(await pg.locator('#appf').count() == 1 and T('appT') in await pg.inner_text('#root'), f'{lang}: application form')
            check(await pg.locator('#ap-k option').count() == 7, f'{lang}: 7 kinds')
            check(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{lang}: no horizontal scroll on application form')
            n_axe += await axe(pg, f'{lang} application form')
            if SHOTS: await pg.screenshot(path=str(SHOTS / f'prov-{lang}-apply-390.png'), full_page=True)
            await ctx.close()
            # applicant with an open application
            ctx, pg = await open_page(b, lang, seed=APPLICANT)
            txt = await pg.inner_text('#root')
            check(T('appStatusT') in txt and T('ast_vetting') in txt, f'{lang}: application status')
            check(T('rq_identity') in txt and T('dk_guide_licence') in txt and T('rqMissing') in txt and T('rqDone') in txt, f'{lang}: required documents with state')
            check(await pg.locator('#docf').count() == 1, f'{lang}: applicant can upload')
            check(await pg.locator('nav.sect').count() == 0, f'{lang}: applicant has no provider sections')
            n_axe += await axe(pg, f'{lang} application status')
            if SHOTS:
                for w in (390, 1280):
                    await pg.set_viewport_size({'width': w, 'height': 900}); await pg.screenshot(path=str(SHOTS / f'prov-{lang}-applicant-{w}.png'), full_page=True)
            await ctx.close()

        # Flows (English labels; Arabic once for the error path)
        ctx, pg = await open_page(b, 'en')
        T = lambda k: TX[k][0]
        await pg.click('[data-sect=svc]')
        await pg.fill('#sv-en', 'Khan el-Khalili evening walk'); await pg.fill('#sv-ar', 'تمشية خان الخليلي')
        await pg.fill('#sv-min', '120'); await pg.fill('#sv-egp', '0')
        await pg.click('#svcf [type=submit]'); await pg.wait_for_timeout(150)
        check(await pg.inner_text('#sv-msg') == T('e_bad_price'), 'bad price message')
        check(not [c for c in await pg.evaluate('__calls') if c[0] == 'rpc' and c[1] == 'provider_save_service'], 'bad price must not call the server')
        n_axe += await axe(pg, 'en services form with error')
        await pg.fill('#sv-egp', '800'); await pg.click('#svcf [type=submit]'); await pg.wait_for_timeout(300)
        c = [x for x in await pg.evaluate('__calls') if x[0] == 'rpc' and x[1] == 'provider_save_service']
        check(c and c[-1][2] == {'p_id': None, 'p_title_en': 'Khan el-Khalili evening walk', 'p_title_ar': 'تمشية خان الخليلي', 'p_duration_min': 120, 'p_price_egp': 800, 'p_active': True, 'p_sort': 1}, f'add service args {c[-1:] }')
        check(await pg.locator('.item').count() == 2, 'new service listed')
        await pg.click('[data-esvc=sv1]'); await pg.fill('#sv-egp', '1650'); await pg.uncheck('#sv-on'); await pg.click('#svcf [type=submit]'); await pg.wait_for_timeout(300)
        c = [x for x in await pg.evaluate('__calls') if x[0] == 'rpc' and x[1] == 'provider_save_service']
        check(c[-1][2]['p_id'] == 'sv1' and c[-1][2]['p_price_egp'] == 1650 and c[-1][2]['p_active'] is False and c[-1][2]['p_sort'] == 0, f'edit service args {c[-1]}')
        check(T('notShown') in await pg.inner_text('#root'), 'hidden service tagged')

        await pg.click('[data-sect=slot]')
        await pg.fill('#sl-d', '2026-12-20'); await pg.fill('#sl-f', '09:00'); await pg.fill('#sl-t', '12:30'); await pg.fill('#sl-c', '3'); await pg.fill('#sl-r', '3')
        await pg.click('#slotf [type=submit]'); await pg.wait_for_timeout(400)
        c = [x[2] for x in await pg.evaluate('__calls') if x[0] == 'rpc' and x[1] == 'provider_save_slot']
        exp = [{'p_id': None, 'p_starts_at': f'2026-12-{d}T07:00:00.000Z', 'p_ends_at': f'2026-12-{d}T10:30:00.000Z', 'p_capacity': 3, 'p_open': True} for d in (20, 21, 22)]
        check(c == exp, f'3 free times in Cairo time (browser in Riyadh): {c}')
        check(await pg.locator('.day').count() == 4, 'free times grouped by day')
        # same again -> overlap on every day
        await pg.fill('#sl-d', '2026-12-20'); await pg.fill('#sl-f', '10:00'); await pg.fill('#sl-t', '11:00'); await pg.fill('#sl-r', '1')
        await pg.click('#slotf [type=submit]'); await pg.wait_for_timeout(300)
        check(await pg.inner_text('#sl-msg') == T('e_overlap'), 'overlap message')
        n_axe += await axe(pg, 'en free times form with error')
        # booked slot: hours locked, places not below booked
        await pg.click('[data-eslot=sl1]')
        check(await pg.locator('#sl-d').is_disabled() and await pg.locator('#sl-f').is_disabled(), 'booked time keeps its hours')
        check(T('keepBooked') in await pg.inner_text('#root'), 'booked explanation')
        await pg.fill('#sl-c', '5'); await pg.click('#slotf [type=submit]'); await pg.wait_for_timeout(300)
        c = [x[2] for x in await pg.evaluate('__calls') if x[0] == 'rpc' and x[1] == 'provider_save_slot']
        check(c[-1] == {'p_id': 'sl1', 'p_starts_at': '2026-12-16T07:00:00.000Z', 'p_ends_at': '2026-12-16T11:00:00.000Z', 'p_capacity': 5, 'p_open': True}, f'edit booked slot args {c[-1]}')
        check('1/5' in await pg.inner_text('#root'), 'places booked/total shown')
        # close then delete an empty slot
        first = await pg.locator('[data-dslot]').first.get_attribute('data-dslot')
        await pg.click(f'[data-tslot="{first}"]'); await pg.wait_for_timeout(300)
        check(await pg.evaluate(f"__fakeDb.slots.find(s=>s.id==={json.dumps(first)}).open") is False, 'close a free time')
        await pg.click(f'[data-dslot="{first}"]'); await pg.wait_for_timeout(300)
        check(await pg.evaluate(f"!__fakeDb.slots.some(s=>s.id==={json.dumps(first)})"), 'delete an empty free time')
        await ctx.close()

        # Application + documents flow (English)
        ctx, pg = await open_page(b, 'en', seed={**SEED, 'provider': None, 'documents': []})
        await pg.fill('#ap-n', 'Mona Driver'); await pg.fill('#ap-p', '12-34')
        await pg.click('#appf [type=submit]'); await pg.wait_for_timeout(150)
        check(await pg.inner_text('#ap-msg') == T('e_app_missing'), 'application: short phone refused')
        check(not [c for c in await pg.evaluate('__calls') if c[0] == 'insert'], 'application: nothing sent when invalid')
        n_axe += await axe(pg, 'en application form with error')
        await pg.fill('#ap-p', '+20 100 123 4567'); await pg.select_option('#ap-k', 'driver'); await pg.fill('#ap-c', 'Luxor'); await pg.fill('#ap-l', 'Arabic, English')
        await pg.click('#appf [type=submit]'); await pg.wait_for_timeout(300)
        c = [x for x in await pg.evaluate('__calls') if x[0] == 'insert']
        check(c and c[-1][1] == 'provider_applications' and c[-1][2] == {'name': 'Mona Driver', 'phone': '+20 100 123 4567', 'kind': 'driver', 'city': 'Luxor', 'languages': 'Arabic, English', 'licence_no': None, 'language': 'en', 'user_id': 'u1'}, f'application insert {c[-1:]}')
        txt = await pg.inner_text('#root')
        check(T('ast_new') in txt and T('dk_driving_licence') in txt and T('docsNone') in txt, 'after sending: status new, driving licence needed, no documents')
        # upload: no file, wrong type, too big -> refused before any upload
        await pg.click('#docf [type=submit]'); await pg.wait_for_timeout(100)
        check(await pg.inner_text('#dc-msg') == T('e_doc_none'), 'upload: no file')
        await pg.set_input_files('#dc-f', files=[{'name': 'notes.txt', 'mimeType': 'text/plain', 'buffer': b'hello'}])
        await pg.click('#docf [type=submit]'); await pg.wait_for_timeout(100)
        check(await pg.inner_text('#dc-msg') == T('e_doc_type'), 'upload: wrong type')
        await pg.set_input_files('#dc-f', files=[{'name': 'big.pdf', 'mimeType': 'application/pdf', 'buffer': b'0' * (10485760 + 1)}])
        await pg.click('#docf [type=submit]'); await pg.wait_for_timeout(100)
        check(await pg.inner_text('#dc-msg') == T('e_doc_big'), 'upload: too big')
        check(not [x for x in await pg.evaluate('__calls') if x[0] == 'upload'], 'upload: nothing sent for refused files')
        n_axe += await axe(pg, 'en upload form with error')
        await pg.select_option('#dc-k', 'national_id')
        await pg.set_input_files('#dc-f', files=[{'name': 'my id card.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4 test'}])
        await pg.click('#docf [type=submit]'); await pg.wait_for_timeout(400)
        calls = await pg.evaluate('__calls')
        up = [x for x in calls if x[0] == 'upload']
        check(len(up) == 1 and up[0][1] == 'provider-docs' and re.fullmatch(r'u1/national_id-[0-9a-f]{24}[.]pdf', up[0][2] or '') and up[0][4].get('upsert') is False and up[0][4].get('contentType') == 'application/pdf', f'upload call {up}')
        reg = [x[2] for x in calls if x[0] == 'rpc' and x[1] == 'register_provider_document']
        check(reg and up and reg[-1] == {'p_kind': 'national_id', 'p_path': up[0][2], 'p_file_name': 'my id card.pdf'}, f'register call {reg}')
        txt = await pg.inner_text('#root')
        check(T('dk_national_id') in txt and T('ds_pending') in txt and 'my id card.pdf' in txt, 'uploaded document listed as waiting')
        await pg.click('[data-wdoc]'); await pg.wait_for_timeout(300)
        check(await pg.evaluate("__fakeDb.documents[0].status") == 'withdrawn' and T('ds_withdrawn') in await pg.inner_text('#root'), 'withdraw a waiting document')
        check(await pg.locator('[data-wdoc]').count() == 0, 'withdrawn document has no withdraw button')
        await ctx.close()
        # rejected application: reason shown, no upload form, no required list
        rej = {**APPLICANT, 'applications': [{**APPLICANT['applications'][0], 'status': 'rejected', 'reason': 'Licence number could not be confirmed.'}]}
        ctx, pg = await open_page(b, 'en', seed=rej)
        txt = await pg.inner_text('#root')
        check(T('ast_rejected') in txt and 'Licence number could not be confirmed.' in txt and T('appClosedD') in txt, 'rejected: reason and closed text')
        check(await pg.locator('#docf').count() == 0 and T('reqT') not in txt, 'rejected: no upload, no required list')
        n_axe += await axe(pg, 'en rejected application')
        await ctx.close()
        # provider uploads from the documents section; a server refusal is shown as text in the page language
        ctx, pg = await open_page(b, 'fr')
        await pg.click('[data-sect=docs]')
        await pg.set_input_files('#dc-f', files=[{'name': 'permis.png', 'mimeType': 'image/png', 'buffer': b'PNG test'}])
        await pg.evaluate("window.__fakeDb.provider = null")  # registration now refused: neither provider nor applicant
        await pg.click('#docf [type=submit]'); await pg.wait_for_timeout(300)
        check(await pg.inner_text('#dc-msg') == TX['e_doc_closed'][2], 'fr: server refusal shown in French')
        await ctx.close()

        # Arabic: services list shows the Arabic name, error in Arabic
        ctx, pg = await open_page(b, 'ar')
        await pg.click('[data-sect=svc]')
        check('نص يوم الأهرامات' in await pg.inner_text('.item'), 'ar: Arabic service name')
        await pg.fill('#sv-en', 'x'); await pg.click('#svcf [type=submit]'); await pg.wait_for_timeout(150)
        check(await pg.inner_text('#sv-msg') == TX['e_bad_title'][1], 'ar: bad title message')
        n_axe += await axe(pg, 'ar services form with error')
        await ctx.close()
        await b.close()
    check(not leaks, f'requests left for real servers: {leaks[:5]}')
    if fails:
        print('\n'.join('FAIL ' + f for f in fails)); sys.exit(1)
    print(f'Provider page OK in 6 languages: sign-in, requests, services & prices, free times, documents, application; flows OK; axe-core 0 violations on {n_axe} checks; no network.')

asyncio.run(main())
