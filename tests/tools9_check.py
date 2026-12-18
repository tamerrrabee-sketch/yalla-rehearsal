"""Travel Tools redesign checks (+ follow-up regressions: shortcut search in EN/AR, typing kept through a re-render,
categories open across a language switch): every tool from v83 is still on the screen (tests/tools9_expected.json, recorded from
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
        await ctx.close()

        # Regression 1: Airport arrival and Getting around are found by search (English and Arabic) and open the right tool
        for lang, cases in [('en', [('airport arrival', 'arrival'), ('arrival', 'arrival'), ('airport', 'arrival'), ('getting around', 'move'), ('taxi', 'move')]),
                            ('ar', [('مطار', 'arrival'), ('الوصول', 'arrival'), ('التنقل', 'move'), ('مواصلات', 'move'), ('airport', 'arrival')])]:
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await ctx.new_page()
            errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script(STATE % (lang, 'light'))
            await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1500)
            for q, want in cases:
                await open_tools(pg); await pg.fill('#tl9-q', q); await pg.wait_for_timeout(250)
                vis = await pg.evaluate("[...document.querySelectorAll('.tl9qb')].filter(b=>b.offsetParent).map(b=>b.dataset.v)")
                check(want in vis, f'{lang}: search {q!r} shows {want} (visible shortcuts {vis})')
                check(await pg.evaluate("document.querySelector('.tl9none').hidden"), f'{lang}: search {q!r} not reported as no result')
                if want in vis:
                    await pg.click(f'.tl9qb[data-v={want}]'); await pg.wait_for_timeout(1000)
                    check(await pg.evaluate("document.body.dataset.view") == want, f'{lang}: result for {q!r} opens {want}')
            check(not errs, f'{lang} shortcut search: errors {errs}')
            await ctx.close()
        # Regression 2: a re-render while typing (what happens when Cairo time/weather/sunrise data arrives) keeps the text, caret and focus
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await ctx.new_page()
        await pg.add_init_script(STATE % ('en', 'light'))
        await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1500); await open_tools(pg)
        await pg.click('#tl9-q'); await pg.keyboard.type('cur')
        await pg.evaluate("YallaApp.render()"); await pg.wait_for_timeout(50)
        await pg.keyboard.type('rency'); await pg.wait_for_timeout(250)
        st = await pg.evaluate("[document.activeElement&&document.activeElement.id, document.getElementById('tl9-q').value, [...document.querySelectorAll('.tl9d .tgrid>button')].filter(b=>!b.hidden&&b.offsetParent).map(b=>b.dataset.v)]")
        check(st[0] == 'tl9-q' and st[1] == 'currency' and {'cash', 'rates'} <= set(st[2]), f'typing kept through re-render: {st}')
        await pg.evaluate("(()=>{const i=document.getElementById('tl9-q');i.setSelectionRange(3,3)})()")
        await pg.evaluate("YallaApp.render()"); await pg.wait_for_timeout(50)
        st = await pg.evaluate("[document.activeElement&&document.activeElement.id, document.getElementById('tl9-q').selectionStart, document.getElementById('tl9-q').value]")
        check(st == ['tl9-q', 3, 'currency'], f'caret kept through re-render: {st}')
        await pg.keyboard.type('X'); await pg.wait_for_timeout(100)
        check(await pg.evaluate("document.getElementById('tl9-q').value") == 'curXrency', 'typing continues at the caret after re-render')
        # a re-render while the visitor is NOT in the search box must not steal focus
        await pg.fill('#tl9-q', ''); await pg.evaluate("document.activeElement.blur()")
        await pg.evaluate("YallaApp.render()"); await pg.wait_for_timeout(50)
        check(await pg.evaluate("!(document.activeElement&&document.activeElement.id==='tl9-q')"), 're-render does not grab focus when not typing')
        await ctx.close()
        # Regression 3: categories are saved by a stable id, so they stay open after switching English <-> Arabic (and after reload)
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await ctx.new_page()
        await pg.add_init_script(STATE % ('en', 'light'))
        await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1500); await open_tools(pg)
        await pg.click('.tl9d >> nth=2 >> summary'); await pg.wait_for_timeout(300)  # Money, the third category
        check(await pg.evaluate("JSON.parse(localStorage.getItem('yalla-demo-v1')).tl9Cats") == ['grpMoney'], 'saved by id grpMoney')
        for lang in ['ar', 'en', 'ar']:
            await pg.evaluate(f"(()=>{{const s=YallaApp.state();s.lang='{lang}';YallaApp.save();YallaApp.render()}})()"); await pg.wait_for_timeout(600)
            st = await pg.evaluate("[document.documentElement.lang,[...document.querySelectorAll('.tl9d[open]')].map(d=>d.dataset.cat+':'+d.querySelector('summary span').textContent)]")
            check(st[0] == lang and len(st[1]) == 1 and st[1][0].startswith('grpMoney:'), f'after switching to {lang}: open {st}')
        await pg.reload(); await pg.wait_for_timeout(1500); await open_tools(pg)
        check(await pg.evaluate("[...document.querySelectorAll('.tl9d[open]')].map(d=>d.dataset.cat)") == ['grpMoney'], 'open category kept after reload in Arabic')
        await ctx.close()
        # Regression 4: the search-mode rule must not depend on :has() (older iPhones drop the whole selector list), and the
        # quick-start row is shown only when one of its own shortcuts matches, driven by the data-hit attribute
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}); pg = await ctx.new_page()
        await pg.add_init_script(STATE % ('en', 'light'))
        await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1500); await open_tools(pg)
        css_has = await pg.evaluate("""[...document.styleSheets].flatMap(s=>{try{return [...s.cssRules]}catch(_){return []}}).map(r=>r.cssText).filter(t=>t.includes('.tl9')&&t.includes(':has(')).length""")
        check(css_has == 0, f'no :has() in Travel Tools rules ({css_has})')
        for q, row_shown, quick in [('airport', True, ['arrival']), ('taxi', True, ['move']), ('currency', False, []), ('zzzz', False, []), ('', None, None)]:
            await pg.fill('#tl9-q', q); await pg.wait_for_timeout(200)
            st = await pg.evaluate("[document.querySelector('.tl9q').hasAttribute('data-hit'), !!document.querySelector('.tl9q').offsetParent, [...document.querySelectorAll('.tl9qb')].filter(b=>b.offsetParent).map(b=>b.dataset.v), !!document.querySelector('.tl9help').offsetParent, !document.querySelector('.tl9none').hidden]")
            if q:
                check(st[0] == row_shown and st[1] == row_shown and st[2] == quick and not st[3], f'search {q!r}: data-hit/row/shortcuts/help {st}')
                check(st[4] == (q == 'zzzz'), f'search {q!r}: no-results message {st[4]}')
            else:
                check(not st[0] and st[1] and len(st[2]) == 4 and st[3] and not st[4], f'cleared search restores the top section {st}')
        await ctx.close()
        await b.close()
    if FAILS:
        print('TRAVEL TOOLS CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print(f'Travel Tools checks OK ({len(EXPECTED)} tools as in v83, shortcuts, search, pins/recent, remembered categories, Help/SOS, offline, axe 0; regressions: shortcut search EN/AR opens arrival/move, typing+caret+focus kept through re-render, categories open across EN/AR switch, search rules without :has())')
asyncio.run(main())
