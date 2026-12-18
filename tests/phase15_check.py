"""Phase 15 browser checks: 3D icon tiles, screen entrance, press ripple, bell icon; all motion off with reduced motion."""
import asyncio, sys, os
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
STATE = "sessionStorage.setItem('yalla-splash','1');localStorage.setItem('yalla-demo-v1', JSON.stringify({lang:'en',langChosen:true,onboarded:true,currency:'EUR',bookings:[],reports:[],visa:{},depart:{},care:{step:0,hospital:null},itin:[],profile:{name:'',nationality:'DE',purpose:'ancient',who:'solo',budget:'mid',access:false,arrive:'',days:3,interests:['history']}}))"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for motion in ['no-preference', 'reduce']:
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion=motion)
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script(STATE)
            await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1200)
            await pg.evaluate("YallaApp.go('tools',{})"); await pg.wait_for_timeout(60)
            check(await pg.evaluate("document.getElementById('app').classList.contains('enter')"), f'{motion}: entrance class set on screen change')
            await pg.wait_for_timeout(1100)
            check(not await pg.evaluate("document.getElementById('app').classList.contains('enter')"), f'{motion}: entrance class removed')
            anim = await pg.evaluate("getComputedStyle(document.querySelector('main>*')).animationName")
            tile = await pg.evaluate("(()=>{const s=getComputedStyle(document.querySelector('.tgrid .qa>svg'));return [s.backgroundImage.includes('gradient'), s.boxShadow.split('inset').length>2, s.width]})()")
            check(tile[0] and tile[1] and tile[2] == '48px', f'{motion}: 3D tile style {tile}')
            tone = await pg.evaluate("getComputedStyle(document.querySelector('.tgrid .qa>svg[data-i=shield]')).getPropertyValue('--ta').trim()")
            check(tone.lower() == '#ff8a66', f'{motion}: safety tiles are coral ({tone})')
            await pg.evaluate("YallaApp.go('help',{})"); await pg.wait_for_timeout(1100)
            check(await pg.evaluate("document.querySelector('.in8bar svg[data-i=bell]').innerHTML.length>20"), f'{motion}: inbox bell icon drawn')
            await pg.locator('.ask8bar').first.scroll_into_view_if_needed(); await pg.wait_for_timeout(200)  # Help now opens with emergency numbers, so this bar starts below the fold
            box = await pg.locator('.ask8bar').first.bounding_box()
            await pg.mouse.move(box['x'] + 30, box['y'] + 20); await pg.mouse.down()
            rip = await pg.evaluate("!!document.querySelector('.rip')")
            await pg.mouse.up()
            check(rip == (motion != 'reduce'), f'{motion}: press ripple shown={rip}')
            check(await pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'{motion}: no horizontal scroll')
            check(not errs, f'{motion}: errors {errs}')
            await ctx.close()
        await b.close()
    if FAILS: print('PHASE 15 CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('Phase 15 checks OK (3D icon tiles and colours, bell icon, screen entrance, press ripple, reduced motion)')
asyncio.run(main())
