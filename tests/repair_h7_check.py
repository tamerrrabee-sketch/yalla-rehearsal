"""H7 regression: the plan QR is made on the phone. Opening the QR screen makes no outside request; after "Show QR code"
the code decodes (OpenCV) to the expected share link, also with the network off; copy/share failures are reported;
empty and long plans are handled. Test-only share origin https://staging.yalla-app.example.org/app/ is served through config.js."""
import asyncio, base64, os, sys, numpy as np, cv2
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
ORIGIN = 'https://staging.yalla-app.example.org/app/'
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
def state(itin):
    import json
    return "sessionStorage.setItem('yalla-splash','1');localStorage.setItem('yalla-demo-v1', JSON.stringify({lang:'en',langChosen:true,onboarded:true,currency:'EUR',bookings:[],reports:[],visa:{},depart:{},care:{step:0,hospital:null},itin:%s,profile:{name:'T',nationality:'DE',purpose:'ancient',who:'couple',budget:'mid',access:false,arrive:'2027-01-20',days:3,interests:['history']}}))" % json.dumps(itin)
async def setup(b, itin, offline_after_load=False):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3); pg = await ctx.new_page()
    ext = []
    async def route(r):
        u = r.request.url
        if u.endswith('/config.js'): return await r.fulfill(body="window.YALLA_CONFIG={shareOrigin:'%s'};" % ORIGIN, content_type='application/javascript')
        if u.startswith(BASE.rstrip('/')): return await r.continue_()
        ext.append(u); return await r.abort()
    await pg.route('**/*', route)
    await pg.add_init_script(state(itin))
    await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1500)
    return ctx, pg, ext
async def decode(pg):
    el = pg.locator('.qr9 svg')
    png = await el.screenshot()   # decoded from memory; nothing is written to disk (clean CI runners have no /tmp/p9)
    img = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_GRAYSCALE)
    img = cv2.copyMakeBorder(img, 60, 60, 60, 60, cv2.BORDER_CONSTANT, value=255)
    for det in (cv2.QRCodeDetectorAruco(), cv2.QRCodeDetector()):   # Aruco reads dense codes the classic detector misses
        txt = det.detectAndDecode(img)[0]
        if txt: return txt
    return ''
async def main():
    plan = [[{'id': 'pyramids', 'time': '08:00'}, {'id': 'gem', 'time': '13:00'}], [{'id': 'khan', 'time': '19:00'}]]
    expect = ORIGIN + '#plan=' + 'pyramids%400800%2Cgem%401300%3Bkhan%401900'
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx, pg, ext = await setup(b, plan)
        ext.clear()
        await pg.evaluate("YallaApp.go('planqr',{})"); await pg.wait_for_timeout(1200)
        check(not [u for u in ext if 'qr' in u or 'plan' in u], f'opening the QR screen made outside requests: {ext}')
        check(await pg.evaluate("!document.querySelector('.qr9')"), 'no QR before the visitor asks')
        if not await pg.evaluate("!!document.querySelector('[data-act=xQrShow]')"):
            FAILS.append('no on-device "Show QR code" step (QR built by an outside service)'); print('H7 CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
        await ctx.set_offline(True)
        await pg.click('[data-act=xQrShow]'); await pg.wait_for_timeout(500)
        check(not ext, f'outside requests after Show: {ext}')
        txt = await decode(pg)
        check(txt == expect, f'offline QR decodes to {txt!r}, expected {expect!r}')
        # copy fails (no share, clipboard rejects) -> honest message
        await pg.evaluate("(()=>{Object.defineProperty(navigator,'share',{value:undefined,configurable:true});navigator.clipboard.writeText=()=>Promise.reject(new Error('denied'))})()")
        await pg.click('[data-act=xShareLink][data-mode=copy]'); await pg.wait_for_timeout(400)
        check('Could not copy' in await pg.evaluate("document.body.innerText"), 'copy failure reported')
        # share rejected with a real error -> falls back to copy (succeeds)
        await pg.evaluate("(()=>{Object.defineProperty(navigator,'share',{value:()=>Promise.reject(Object.assign(new Error('x'),{name:'NotAllowedError'})),configurable:true});navigator.clipboard.writeText=t=>{window.__copied=t;return Promise.resolve()}})()")
        await pg.click('[data-act=xShareLink]:not([data-mode])'); await pg.wait_for_timeout(400)
        check(await pg.evaluate("window.__copied") == expect, 'share failure falls back to copying the same link')
        await ctx.close()
        # empty plan
        ctx, pg, ext = await setup(b, [[], []])
        await pg.evaluate("YallaApp.go('planqr',{})"); await pg.wait_for_timeout(1000)
        check(await pg.evaluate("!document.querySelector('[data-act=xQrShow]') && document.body.innerText.includes('My Trip is empty')"), 'empty plan message, no QR button')
        await ctx.close()
        # long plan (7 days x 6 places)
        ids = ['pyramids', 'gem', 'khan', 'azhar', 'coptic', 'tahrir', 'felucca', 'citadel']
        long_plan = [[{'id': ids[(d + i) % len(ids)], 'time': f'{8 + i:02d}:00'} for i in range(6)] for d in range(7)]
        ctx, pg, ext = await setup(b, long_plan)
        await pg.evaluate("YallaApp.go('planqr',{})"); await pg.wait_for_timeout(800)
        await pg.click('[data-act=xQrShow]'); await pg.wait_for_timeout(600)
        if await pg.evaluate("!!document.querySelector('.qr9 svg')"):
            txt = await decode(pg)
            check(txt.startswith(ORIGIN + '#plan=') and txt.count('%3B') == 6 and len(txt) > 600, f'long plan QR decodes ({len(txt)} chars)')
        else:
            check('too long' in await pg.evaluate("document.body.innerText"), 'long plan shows the too-long message')
        check(not [u for u in ext if 'qr' in u], f'long plan outside requests {ext}')
        await ctx.close(); await b.close()
    if FAILS:
        print('H7 CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('H7 checks OK (no request on open, offline QR decodes to the share link, copy/share failures honest, empty and long plans)')
def _run():
    try: asyncio.run(main())
    except SystemExit: raise
    except Exception as e:   # an older build can break a later step; report what failed so far
        print('CHECK FAILED (stopped early: %s: %s)' % (type(e).__name__, str(e).splitlines()[0][:160])); [print(' -', f) for f in FAILS]; sys.exit(1)
_run()
