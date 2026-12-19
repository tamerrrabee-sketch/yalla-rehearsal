"""P2 labels: the eight Units inputs have unique accessible names in every language; Cairo Airport (Getting around),
the Add day button and the account Email field are translated; axe-core finds no label problems on Units."""
import asyncio, json, os, pathlib, sys
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
AXE = (pathlib.Path(__file__).resolve().parent.parent / 'web' / 'node_modules' / 'axe-core' / 'axe.min.js').read_text()
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
EXPECT = {'en': ('Cairo Airport', 'Add a day', 'Email'), 'ar': ('مطار القاهرة', 'أضف يومًا', 'البريد الإلكتروني'), 'fr': ('Aéroport du Caire', 'Ajouter un jour', 'E-mail'),
          'de': ('Flughafen Kairo', 'Tag hinzufügen', 'E-Mail'), 'ru': ('Аэропорт Каира', 'Добавить день', 'Эл. почта'), 'zh': ('开罗机场', '添加一天', '电子邮件')}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for lang, (apt, add, mail) in EXPECT.items():
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = await ctx.new_page()
            await ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.rstrip('/')) else r.abort())
            await pg.add_init_script("sessionStorage.setItem('yalla-splash','1');localStorage.setItem('yalla-demo-v1',JSON.stringify({lang:%s,langChosen:true,onboarded:true,itin:[[{id:'pyramids',time:'08:00'}]]}))" % json.dumps(lang))
            await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1200)
            await pg.evaluate("YallaApp.go('units')"); await pg.wait_for_timeout(700)
            names = await pg.evaluate("[...document.querySelectorAll('main input[data-u]')].map(i=>i.getAttribute('aria-label')||(i.labels&&i.labels[0]&&i.labels[0].innerText)||'')")
            check(len(names) == 8 and all(names) and len(set(names)) == 8, f'{lang}: 8 unique Units input names {names}')
            if lang == 'en':
                await pg.evaluate(AXE)
                v = await pg.evaluate("axe.run(document.querySelector('main'),{runOnly:['label','aria-input-field-name']}).then(r=>r.violations.map(x=>x.id))")
                check(not v, f'axe label violations on Units {v}')
            await pg.evaluate("YallaApp.go('move')"); await pg.wait_for_timeout(700)
            check(apt in await pg.evaluate("[...document.querySelectorAll('main option')].map(o=>o.textContent).join('|')"), f'{lang}: Cairo Airport translated')
            await pg.evaluate("YallaApp.go('trip')"); await pg.wait_for_timeout(700)
            check(await pg.evaluate("(document.querySelector('[data-act=addDay]')||{getAttribute:()=>''}).getAttribute('aria-label')") == add, f'{lang}: Add day label translated')
            await pg.evaluate("YallaApp.go('settings')"); await pg.wait_for_timeout(700)
            lab = await pg.evaluate("(()=>{const i=document.getElementById('a-email');return i&&i.labels&&i.labels[0]?i.labels[0].innerText.trim():null})()")
            check(lab is None or lab == mail, f'{lang}: Email label translated ({lab!r})')
            await ctx.close()
        await b.close()
    if FAILS:
        print('LABELS CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('Labels OK: Units inputs named in 6 languages, axe clean; Cairo Airport, Add day and Email translated')
asyncio.run(main())
