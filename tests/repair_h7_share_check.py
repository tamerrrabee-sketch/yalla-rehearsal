"""Retest H7: plan links round-trip exactly or report the limit first.
- a 30-day plan: the generated link, opened in a fresh tab, previews and saves exactly the same 30 days and stops;
- a 31-day plan: Share, Copy and QR refuse before anything is shared; a received 31-day link is refused, not cut;
- stops a link carries that this version cannot read are counted in the preview;
- share base: configured public HTTPS (trailing slash added), invalid/query/fragment/local/private bases rejected,
  native (Capacitor localhost) without configuration and a missing configuration on a non-public page give
  'not set up' instead of a link."""
import asyncio, json, os, sys, urllib.parse
from playwright.async_api import async_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
ORIGIN = 'https://staging.yalla-app.example.org/app/'   # a public-style name (.test is special-use and now refused)
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
IDS = ['pyramids', 'karnak', 'khan', 'luxortemple']
def plan(n): return [[{'id': IDS[i % 4], 'time': f'{8 + i % 10:02d}:{(i * 7) % 60:02d}'}] for i in range(n)]
async def page(b, itin, cfg):
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block'); pg = await ctx.new_page()
    async def route(r):
        u = r.request.url
        if u.endswith('/config.js'): return await r.fulfill(body='window.YALLA_CONFIG=' + json.dumps(cfg), content_type='application/javascript')
        return await (r.continue_() if u.startswith(BASE.rstrip('/')) else r.abort())
    await ctx.route('**/*', route)
    await ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/'))
    await pg.add_init_script("sessionStorage.setItem('yalla-splash','1');if(!localStorage.getItem('yalla-demo-v1'))localStorage.setItem('yalla-demo-v1',JSON.stringify({lang:'en',langChosen:true,onboarded:true,itin:%s}));"
                             "window.__toasts=[];new MutationObserver(m=>m.forEach(x=>x.addedNodes.forEach(n=>{if(n.nodeType===1&&/toast/.test(n.className))__toasts.push(n.textContent)}))).observe(document,{childList:true,subtree:true})" % json.dumps(itin))
    await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1200)
    return ctx, pg
async def toasts(pg): return ' | '.join(await pg.evaluate("__toasts"))
async def copy_link(pg):
    await pg.evaluate("window.__clip=null;navigator.clipboard.writeText=t=>{window.__clip=t;return Promise.resolve()}; 0")
    await pg.evaluate("YallaApp.go('planqr')"); await pg.wait_for_timeout(500)
    if await pg.locator('[data-act=xShareLink][data-mode=copy]').count(): await pg.click('[data-act=xShareLink][data-mode=copy]'); await pg.wait_for_timeout(400)
    return await pg.evaluate("window.__clip")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # 30 days: exact round trip through a fresh tab
        src = plan(30)
        ctx, pg = await page(b, src, {'shareOrigin': ORIGIN})
        link = await copy_link(pg)
        check(bool(link) and link.startswith(ORIGIN + '#plan=') and link.count('#plan=') == 1, f'30-day link uses the share base once ({str(link)[:80]})')
        await ctx.close()
        if link:
            ctx, pg = await page(b, [[{'id': 'khan', 'time': '19:00'}]], {'shareOrigin': ORIGIN})
            await pg.goto(BASE + link[len(ORIGIN):], wait_until='load'); await pg.wait_for_timeout(1500)
            days = await pg.evaluate("document.querySelectorAll('.imp9days li').length")
            check(days == 30, f'fresh tab previews all 30 days ({days})')
            if await pg.locator('[data-act=xImpNew]').count():
                await pg.click('[data-act=xImpNew]'); await pg.wait_for_timeout(500)
                got = await pg.evaluate("YallaApp.state().trips[0].itin")
                check(got == src, 'saved copy equals the shared plan exactly')
            await ctx.close()
        # 31 days: refused before sharing (share, copy, QR); a received 31-day link is refused, not cut
        ctx, pg = await page(b, plan(31), {'shareOrigin': ORIGIN})
        clip = await copy_link(pg)
        qr = await pg.evaluate("document.querySelector('main').innerText")
        check(clip is None and 'longer than 30 days' in await toasts(pg) + qr and not await pg.locator('[data-act=xQrShow]').count(), f'31 days: no link, no QR, limit said ({clip!r})')
        await ctx.close()
        code = ';'.join(f"{d[0]['id']}@{d[0]['time'].replace(':', '')}" for d in plan(31))
        ctx, pg = await page(b, [[{'id': 'khan', 'time': '19:00'}]], {'shareOrigin': ORIGIN})
        await pg.goto(BASE + '#plan=' + urllib.parse.quote(code), wait_until='load'); await pg.wait_for_timeout(1500)
        check(await pg.evaluate("document.body.dataset.view") != 'importplan' and 'more than 30 days' in await toasts(pg), 'received 31-day link refused with a message, not cut to 30')
        # unreadable stops are counted
        await pg.evaluate("location.hash='#plan='+encodeURIComponent('karnak@0700,nosuchplace@0900;khan@2575')"); await pg.wait_for_timeout(900)
        t = await pg.evaluate("document.querySelector('main').innerText")
        check('2 stop(s)' in t, f'unreadable stops counted in the preview ({t[:140]!r})')
        # share base validation
        cases = [(ORIGIN, ORIGIN), ('https://yalla.example.org/app', 'https://yalla.example.org/app/'), ('https://yalla.example.org/?x=1', None), ('https://yalla.example.org/#frag', None),
                 ('http://yalla.example.org/', None), ('https://localhost/app/', None), ('https://192.168.1.5/', None), ('not a url', None),
                 # retest 2: unspecified and other non-public addresses and names
                 ('https://0.0.0.0/', None), ('https://0/', None), ('https://[::]/', None), ('https://[::1]/', None), ('https://[::ffff:0.0.0.0]/', None),
                 ('https://127.0.0.2/', None), ('https://0x7f.1/', None), ('https://100.64.0.1/', None), ('https://169.254.1.1/', None), ('https://224.0.0.1/', None),
                 ('https://255.255.255.255/', None), ('https://[fe80::1]/', None), ('https://[fd00::1]/', None), ('https://[2001:db8::1]/', None), ('https://1.1.1.1/', None),
                 ('https://staging.yalla.test/app/', None), ('https://app.local/', None), ('https://app.internal/', None), ('https://router.home.arpa/', None),
                 ('https://yalla.invalid/', None), ('https://intranet/', None), ('https://yalla.localhost/', None),
                 ('https://tamerrrabee-sketch.github.io/yalla-app/', 'https://tamerrrabee-sketch.github.io/yalla-app/')]
        for cfg, want in cases:
            got = await pg.evaluate(f"(()=>{{window.YALLA_CONFIG.shareOrigin={json.dumps(cfg)};return YallaApp.shareOrigin()}})()")
            check(got == want, f'share base {cfg!r} -> {got!r} (want {want!r})')
        got = await pg.evaluate("(()=>{delete window.YALLA_CONFIG.shareOrigin;window.Capacitor={};const r=YallaApp.shareOrigin();delete window.Capacitor;return r})()")
        check(got is None, f'native localhost without configuration gives no base ({got!r})')
        await ctx.close()
        ctx, pg = await page(b, plan(2), {})
        clip = await copy_link(pg)
        check(clip is None and "isn't set up" in await toasts(pg) + await pg.evaluate("document.querySelector('main').innerText"), 'missing configuration on a non-public page: not set up, no link')
        await ctx.close(); await b.close()
    if FAILS:
        print('H7 SHARE CHECK FAILED:'); [print(' -', f) for f in FAILS]; sys.exit(1)
    print('H7 share OK: 30-day exact round trip in a fresh tab; 31 days refused before sharing and on receipt; unreadable stops counted; share base validated (config, slash, query/fragment/http, every IP literal incl. 0.0.0.0 and ::, special-use names, canonical base, native, missing)')
def _run():
    try: asyncio.run(main())
    except SystemExit: raise
    except Exception as e:
        print('CHECK FAILED (stopped early: %s: %s)' % (type(e).__name__, str(e).splitlines()[0][:160])); [print(' -', f) for f in FAILS]; sys.exit(1)
_run()
