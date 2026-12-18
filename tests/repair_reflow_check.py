"""P2 narrow layouts: no horizontal page overflow at 320 CSS px on the audit's flagged screens (city pages, trip,
Travel Tools, settings, privacy, help, medication plan) plus guides, bookings and home, in all 6 languages at normal and
large text. Scroll rails (overflow-x auto/scroll) are allowed; hidden overflow is not used to pass.
FULL=1 sweeps every route instead (slow)."""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
VIEWS = [('city', {'id': c}) for c in ('cairo', 'alex', 'aswan', 'sinai', 'luxor')] + [(v, {}) for v in ('trip', 'tools', 'settings', 'privacy', 'help', 'medplan', 'guides', 'bookings', 'home', 'qibla')]
FAILS = []
PROBE = """()=>{const base=document.documentElement.scrollWidth;if(base<=document.documentElement.clientWidth)return [base,''];let best=null;
 for(const e of document.body.querySelectorAll('main *, .top *')){if(!e.getClientRects().length)continue;const d=e.style.display;e.style.display='none';const w=document.documentElement.scrollWidth;e.style.display=d;if(w<base)best=e}
 return [base,best?(best.tagName+'.'+(typeof best.className==='string'?best.className:'')+' '+(best.innerText||'').slice(0,40)):'']}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for size in ('normal', 'big'):
            for lang in ('en', 'ar', 'fr', 'de', 'ru', 'zh'):
                ctx = await b.new_context(viewport={'width': 320, 'height': 700}, service_workers='block'); pg = await ctx.new_page()
                await ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.rstrip('/')) else r.abort())
                await pg.add_init_script("sessionStorage.setItem('yalla-splash','1');localStorage.setItem('yalla-demo-v1',JSON.stringify({lang:%s,langChosen:true,onboarded:true,textSize:%s,"
                    "profile:{name:'Traveller',nationality:'DE',purpose:'ancient',who:'solo',budget:'mid',access:false,arrive:'2027-01-20',days:3,interests:['history']},itin:[[{id:'pyramids',time:'08:00'}],[{id:'karnak',time:'09:00'}]]}))" % (json.dumps(lang), json.dumps(size)))
                await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1200)
                views = VIEWS
                if os.environ.get('FULL'):
                    views = [(v, {}) for v in json.loads(os.environ.get('ROUTES', '[]'))] or VIEWS
                for v, prm in views:
                    await pg.evaluate(f"YallaApp.go({json.dumps(v)},{json.dumps(prm)})"); await pg.wait_for_timeout(500)
                    w, who = await pg.evaluate(PROBE)
                    if w > 320: FAILS.append(f'{lang} {size} {v} {prm.get("id", "")}: {w}px ({who})')
                await ctx.close()
        await b.close()
    if FAILS:
        print('REFLOW CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print(f'Reflow OK: {len(VIEWS)} screens × 6 languages × normal/large text fit 320 px with no page overflow')
asyncio.run(main())
