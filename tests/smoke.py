"""Open every listed screen in six languages and test key flows against a local Vite build.
Serve web/dist on the loopback address before running this test."""
import asyncio, json, os, sys
from urllib.parse import urlsplit
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
VIEWS = ['welcome', 'ob1', 'ob2', 'ob3', 'home', 'visa', 'arrival', 'trip', 'explore', ['place', {'id': 'pyramids'}], 'guides', ['guide', {'id': 'mona'}],
         'move', 'bookings', 'price', 'eat', 'stay', 'care', ['careReq', {'i': 0}], 'help', 'settings', 'join', 'privacy',
         'tools', 'saferide', 'fakecall', 'embassy', 'plans', 'before', 'packing', 'ramadan', 'metro', 'transit', 'shopping', 'passport', 'journal', 'mytips', 'points', 'mydata', 'meds', ['receipt', {'id': 'none'}],
         'excards', 'alarm', 'ecard', 'split', 'budget', 'bargain', 'tripprint', 'favs', 'distance', 'hotelloc', 'nearby', 'units', 'numbers', 'bigtext',
         'water', 'stats', 'data', 'display', 'keys', 'search',
         'daymap', 'planqr', 'trips', 'areas', 'compare', 'cash', 'rates', 'phrases', 'quiz', 'days', 'signs', 'holidays', 'qibla', 'timer', 'timeconv', 'pins', 'whatsnew', 'terms', 'planner', 'ask', 'team'] + [['g', {'id': g}] for g in ['sc', 'lp', 'hl', 'mn', 'cs', 'fd', 'wm', 'ag', 'nt', 'dh', 'nl', 'pg', 'kf', 'su', 'mc', 'mq', 'tp', 'qf', 'bp', 'tx']] + [['city', {'id': c}] for c in ['cairo', 'luxor', 'aswan', 'alex', 'sinai']]

# Stand-ins for the database answers (the real rules are proven by the SQL tests in supabase/tests).
FREE_NONE = "() => { window.YC.freeTimes=async()=>({slots:[],services:[]}); }"
FREE_SOME = """() => { window.YC.freeTimes=async()=>({services:[{id:'sv1',title_en:'Short walk',title_ar:'جولة قصيرة',duration_min:60,price_egp:900,sort:0},
  {id:'sv2',title_en:'Half day',title_ar:'نص يوم',duration_min:180,price_egp:1500,sort:1}],
  slots:[{slot_id:'s1',starts_at:'2030-01-10T07:00:00Z',ends_at:'2030-01-10T08:00:00Z',places_left:1},
  {slot_id:'s2',starts_at:'2030-01-10T09:00:00Z',ends_at:'2030-01-10T13:00:00Z',places_left:2},
  {slot_id:'s3',starts_at:'2030-01-11T07:00:00Z',ends_at:'2030-01-11T11:00:00Z',places_left:3}]}); }"""


async def local_only(route):
    url = urlsplit(route.request.url)
    if url.netloc != urlsplit(BASE).netloc:
        return await route.abort()
    if url.path.endswith('/config.js'):
        return await route.fulfill(body='window.YALLA_CONFIG={}', content_type='application/javascript')
    await route.continue_()

async def main():
    problems = []
    async with async_playwright() as p:
        b = await p.chromium.launch(**({"executable_path": "/usr/bin/google-chrome", "args": ["--no-sandbox"]} if os.path.exists("/usr/bin/google-chrome") and not os.environ.get("CI") else {}))
        for lang in ['en', 'ar', 'fr', 'de', 'ru', 'zh']:
            print(f'Checking {lang}', flush=True)
            ctx = await b.new_context(viewport={'width': 360, 'height': 780}, geolocation={'latitude': 29.98, 'longitude': 31.13}, permissions=['geolocation'], service_workers='block')
            # CSP (C16): every refused script/style/connection is recorded and fails the test.
            await ctx.add_init_script("sessionStorage.setItem('yalla-splash','1');window.__csp=[];document.addEventListener('securitypolicyviolation',e=>window.__csp.push(e.effectiveDirective+' '+(e.blockedURI||'inline')+' @'+(e.sourceFile||'')+':'+e.lineNumber))")
            pg = await ctx.new_page()
            pg.set_default_timeout(5000)
            pg.on('pageerror', lambda e, l=lang: problems.append(f'[{l}] page error: {e}'))
            await pg.route('**/*', local_only)
            await pg.goto(BASE, wait_until='load')
            await pg.wait_for_function('() => !!window.YallaApp && !!window.YC')
            await pg.click('.lang'); await pg.click(f'[data-act="pickLang"][data-l="{lang}"]')
            for _ in range(60):   # wait for the selected language itself, not a fixed delay (packs load over the network)
                if await pg.evaluate('YallaApp.state().lang') == lang and await pg.evaluate('document.documentElement.lang') == lang: break
                await pg.wait_for_timeout(250)
            if await pg.evaluate('YallaApp.state().lang') != lang: problems.append(f'[{lang}] language did not switch')
            for v in VIEWS:
                name, arg = (v if isinstance(v, list) else [v, {}])
                await pg.evaluate(f'YallaApp.go({json.dumps(name)},{json.dumps(arg)})')
                await pg.locator('main[aria-busy="true"]').wait_for(state='detached')
                if not (await pg.inner_text('#app')).strip(): problems.append(f'[{lang}] {name}: empty screen')
            # booking flow
            # sample guides are labelled examples and cannot be booked
            await pg.evaluate("YallaApp.go('guide',{id:'mona'})"); await pg.wait_for_timeout(200)
            if await pg.locator('[data-act="bookGuide"]').count():
                problems.append(f'[{lang}] sample guide could be booked')
            # a real (non-sample) guide can be booked
            await pg.evaluate("""YallaApp.setGuides([{id:'t_real',name:'Test',ar:'تست',f:false,langs:['EN'],rating:0,n:0,price:1200,
                svc:{en:'Test tour',ar:'جولة'},bio:{en:'',ar:''}}])""")
            # Phase 4: without the cloud there are no free times, so nothing can be booked (no invented availability)
            await pg.evaluate("YallaApp.go('guide',{id:'t_real'})"); await pg.click('[data-act="bookGuide"]'); await pg.wait_for_timeout(300)
            if await pg.locator('[data-act="pay"]').count() or not await pg.locator('[data-act="ckRetry"]').count():
                problems.append(f'[{lang}] checkout without free times offered to pay or no retry')
            # a provider with no free times: "no free times yet", no pay button
            await pg.evaluate(FREE_NONE); await pg.click('[data-act="ckRetry"]'); await pg.wait_for_timeout(300)
            if await pg.locator('[data-act="pay"]').count():
                problems.append(f'[{lang}] provider without free times could be booked')
            if await pg.evaluate("!document.querySelector('main').textContent.includes(YallaApp.t('ckNone'))"):
                problems.append(f'[{lang}] "no free times yet" not shown')
            # free times + services: pay needs a picked time; the chosen service sets the price; the booking keeps the slot
            await pg.evaluate(FREE_SOME); await pg.evaluate("Object.assign(YC,{enabled:true,saveBooking:async()=>({ok:true,id:'fixture-confirmed-booking',status:'confirmed',total:1500,code:'1428'})})"); await pg.evaluate("YallaApp.go('guide',{id:'t_real'})"); await pg.click('[data-act="bookGuide"]'); await pg.wait_for_timeout(300)
            if await pg.locator('input[name="c-sl"]').count() != 3: problems.append(f'[{lang}] free times not listed')
            await pg.click('[data-act="pay"]'); await pg.wait_for_timeout(100)
            if await pg.evaluate('YallaApp.state().bookings.length'): problems.append(f'[{lang}] booked without a free time')
            await pg.check('input[name="c-sv"][value="sv2"]')
            if not await pg.locator('input[name="c-sl"][value="s1"]').is_disabled(): problems.append(f'[{lang}] too-short time not disabled')
            await pg.check('input[name="c-sl"][value="s2"]'); await pg.click('[data-act="pay"]'); await pg.wait_for_timeout(300)
            bk = await pg.evaluate('YallaApp.state().bookings.slice(-1)[0]||null')
            if not bk or bk.get('slotId') != 's2' or bk.get('serviceId') != 'sv2' or bk.get('total') != 1500 or bk.get('cloudId') != 'fixture-confirmed-booking':
                problems.append(f'[{lang}] booking failed or lost the free time/service: {bk}')
            # SOS hold
            await pg.evaluate("YallaApp.go('home')"); await pg.wait_for_timeout(200)
            box = await pg.locator('#sos').bounding_box(); await pg.mouse.move(box['x'] + 30, box['y'] + 30)
            await pg.mouse.down(); await pg.wait_for_timeout(3300); await pg.mouse.up(); await pg.wait_for_timeout(300)
            if not await pg.locator('.overlay a[href="tel:126"]').count(): problems.append(f'[{lang}] SOS screen did not open')
            await pg.wait_for_timeout(300)
            # without the cloud, SOS must not claim it was sent
            if await pg.evaluate("document.querySelector('#sos-d').textContent!==YallaApp.t('sosToolsD')"): problems.append(f'[{lang}] SOS claims sent while offline from Yalla')
            for v in await pg.evaluate('window.__csp||[]'): problems.append(f'[{lang}] CSP refused: {v}')
            # the async web-font stylesheet (src/fonts.ts, no inline onload) is switched on once it has loaded
            if await pg.evaluate("(l=>!!(l&&l.sheet&&l.media!=='all'))(document.querySelector('link[data-async-font]'))"):
                problems.append(f'[{lang}] web fonts loaded but not applied')
            await ctx.close()
        await b.close()
    print('\n'.join(problems) or 'All screens and flows OK in 6 languages.')
    sys.exit(1 if problems else 0)

if __name__ == '__main__':
    asyncio.run(main())
