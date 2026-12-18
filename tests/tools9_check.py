"""Travel Tools redesign checks: every tool from v83 is still on the screen (tests/tools9_expected.json, recorded from
v83), the four quick-start shortcuts open their screens, tool-only search finds tools by meaning ("currency", Arabic
"عملة"), pinned and recent tools show, open categories are remembered, Help and SOS stay visible, offline works,
no horizontal scroll, axe clean at 390 and 1366 in English and Arabic, light and dark."""
import asyncio, glob, json, os, sys
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
AXE = open((glob.glob('web/node_modules/axe-core/axe.min.js') + glob.glob('node_modules/axe-core/axe.min.js'))[0]).read()
EXPECTED = sorted(json.load(open('tests/tools9_expected.json')))
STATE = "sessionStorage.setItem('yalla-splash','1');if(!localStorage.getItem('yalla-demo-v1'))localStorage.setItem('yalla-demo-v1', JSON.stringify({lang:'%s',theme:'%s',langChosen:true,onboarded:true,currency:'EUR',bookings:[],reports:[],visa:{},depart:{},care:{step:0,hospital:null},recentTools:['metro','cash','qibla'],pins:['rates','embassy'],itin:[[{id:'pyramids',time:'08:00'}]],profile:{name:'Test',nationality:'DE',purpose:'ancient',who:'couple',budget:'mid',access:false,arrive:'2027-01-20',days:7,interests:['history']}}))"
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
async def axe(pg, tag):
    if not await pg.evaluate('!!window.axe'): await pg.evaluate(AXE)
    v = await pg.evaluate("axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}).then(r=>r.violations.map(v=>v.id+' '+v.nodes[0].target.join(' ')))")
    check(not v, f'{tag}: axe {v}')
async def open_tools(pg):
    await pg.evaluate("YallaApp.go('tools',{})"); await pg.wait_for_timeout(1200)
    for _ in range(30):
        if not await pg.evaluate("document.getElementById('app').classList.contains('enter')"): break
        await pg.wait_for_timeout(100)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w, lang, theme in [(390, 'en', 'light'), (390, 'ar', 'dark'), (1366, 'en', 'light'), (1366, 'ar', 'light')]:
            tag = f'{w} {lang} {theme}'
            ctx = await b.new_context(viewport={'width': w, 'height': 900}); pg = await ctx.new_page()
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script(STATE % (lang, theme))
            await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1500)
            await open_tools(pg)
            got = sorted(await pg.evaluate("[...document.querySelectorAll('.tl9d .tgrid button[data-act]')].map(b=>b.dataset.act+'|'+(b.dataset.v||'')+'|'+(b.dataset.id||''))"))
            check(got == EXPECTED, f'{tag}: tool set differs from v83: missing {sorted(set(EXPECTED)-set(got))} extra {sorted(set(got)-set(EXPECTED))}')
            check(await pg.evaluate("document.querySelectorAll('.tl9qb').length") == 4, f'{tag}: four shortcuts')
            check(await pg.evaluate("document.querySelectorAll('.tl9row .tl9c').length") >= 4, f'{tag}: pinned and recent chips shown')
            check(await pg.evaluate("document.querySelector('.tl9help').getBoundingClientRect().top < 700"), f'{tag}: Help link near the top')
            check(await pg.evaluate("(()=>{const s=document.getElementById('sos');return !!s&&s.getBoundingClientRect().height>0})()"), f'{tag}: SOS visible')
            check(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'{tag}: horizontal scroll')
            await axe(pg, tag + ' closed')
            await pg.click('.tl9d summary >> nth=0'); await pg.wait_for_timeout(300)
            await axe(pg, tag + ' open category')
            for q, want in [('currency', {'cash', 'rates'}), ('عملة', {'cash', 'rates'}), ('metro', {'metro'}), ('qibla', {'qibla'})]:
                await pg.fill('#tl9-q', q); await pg.wait_for_timeout(200)
                vis = set(await pg.evaluate("[...document.querySelectorAll('.tl9d .tgrid>button')].filter(b=>!b.hidden&&b.offsetParent).map(b=>b.dataset.v)"))
                check(want <= vis, f'{tag}: search {q!r} shows {sorted(vis)}')
            await pg.fill('#tl9-q', 'zzzz'); await pg.wait_for_timeout(200)
            check(await pg.evaluate("!document.querySelector('.tl9none').hidden"), f'{tag}: no-result message')
            await axe(pg, tag + ' no results')
            await pg.fill('#tl9-q', ''); await pg.wait_for_timeout(200)
            check(not errs, f'{tag}: page errors {errs}')
            await ctx.close()
        # behaviour (390, en): remembered categories, shortcuts, offline
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await ctx.new_page()
        await pg.add_init_script(STATE % ('en', 'light'))
        await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1500); await open_tools(pg)
        await pg.click('.tl9d summary >> nth=2'); await pg.wait_for_timeout(300)
        cat = await pg.evaluate("document.querySelectorAll('.tl9d')[2].dataset.cat")
        await pg.reload(); await pg.wait_for_timeout(1500); await open_tools(pg)
        check(await pg.evaluate("[...document.querySelectorAll('.tl9d[open]')].map(d=>d.dataset.cat)") == [cat], 'open category remembered after reload')
        check(await pg.evaluate("JSON.parse(localStorage.getItem('yalla-demo-v1')).pins") == ['rates', 'embassy'], 'pins kept')
        await ctx.set_offline(True); await pg.reload(); await pg.wait_for_timeout(2000)
        for v in ['arrival', 'move', 'rates', 'phrases']:
            await open_tools(pg); await pg.click(f'.tl9qb[data-v={v}]'); await pg.wait_for_timeout(1200)
            st = await pg.evaluate("[document.body.dataset.view,(document.querySelector('main')||{}).innerText?.length||0]")
            check(st[0] == v and st[1] > 50, f'offline shortcut {v}: {st}')
        await ctx.close(); await b.close()
    if FAILS:
        print('TRAVEL TOOLS CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print(f'Travel Tools checks OK ({len(EXPECTED)} tools as in v83, shortcuts, search, pins/recent, remembered categories, Help/SOS, offline, axe 0)')
asyncio.run(main())
