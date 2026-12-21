# Diagnostic glue (not part of the candidate). The two reflow cases, fail-closed:
#   de: city/sinai (the "Katharinenkloster" highlight label)   ru: city/luxor (both "Открыть место" pills)
# Replays tests/repair_reflow_check.py's own setup and navigation sequence (320 x 700, large text, same init script and
# route blocking, 1200 ms start, YallaApp.go per view + 500 ms) and, for the target city, records at 500 ms (as the
# test) and again after fonts and layout have settled: page widths, the test's culprit (if any), the bounds of the
# target controls, the fonts actually rendered for them (CDP) and screenshots.
# Exit 0 only if every repeat reached the target, settled within the timeout, found the expected controls, and stayed
# within 320 px at both checkpoints. Anything else (including an exception) exits 1.
#   usage: python reflow_cases.py <base url> <de|ru> <outdir> [repeats=2]
import asyncio, importlib.metadata, json, os, sys
from playwright.async_api import async_playwright
BASE, LANG, OUT = sys.argv[1:4]; REPEATS = int(sys.argv[4]) if len(sys.argv) > 4 else 2
VIEWPORT = {'width': 320, 'height': 700}; LIMIT = 320; SETTLE_TIMEOUT_MS = 5000
CASES = {'de': {'city': 'sinai', 'sel': '.cd8hl button span', 'text': 'Katharinenkloster', 'expect': 1},
         'ru': {'city': 'luxor', 'sel': '.cd8x .pill', 'text': 'Открыть место', 'expect': 2}}
C = CASES[LANG]
VIEWS = [('city', {'id': c}) for c in ('cairo', 'alex', 'aswan', 'sinai', 'luxor')] + [(v, {}) for v in ('trip', 'tools', 'settings', 'privacy', 'help', 'medplan', 'guides', 'bookings', 'home', 'qibla')]
INIT = ("sessionStorage.setItem('yalla-splash','1');localStorage.setItem('yalla-demo-v1',JSON.stringify({lang:%s,langChosen:true,onboarded:true,textSize:'big',"
        "profile:{name:'Traveller',nationality:'DE',purpose:'ancient',who:'solo',budget:'mid',access:false,arrive:'2027-01-20',days:3,interests:['history']},itin:[[{id:'pyramids',time:'08:00'}],[{id:'karnak',time:'09:00'}]]}))") % json.dumps(LANG)
MEASURE = """([sel, text]) => { const de = document.documentElement, base = de.scrollWidth, cw = de.clientWidth;
  let best = null; if (base > cw) for (const e of document.body.querySelectorAll('main *, .top *')) { if (!e.getClientRects().length) continue;
    const d = e.style.display; e.style.display = 'none'; const w = de.scrollWidth; e.style.display = d; if (w < base) best = e; }
  document.querySelectorAll('[data-diag-target]').forEach(e => e.removeAttribute('data-diag-target'));
  const targets = [...document.querySelectorAll(sel)].filter(e => (e.textContent || '').includes(text)).map((e, i) => {
    e.setAttribute('data-diag-target', String(i)); const r = e.getBoundingClientRect(), cs = getComputedStyle(e), p = e.parentElement.getBoundingClientRect();
    return { i, text: (e.innerText || '').replace(/\\s+/g, ' ').trim(), left: +r.left.toFixed(2), right: +r.right.toFixed(2), top: +r.top.toFixed(2), width: +r.width.toFixed(2),
             height: +r.height.toFixed(2), parentLeft: +p.left.toFixed(2), parentRight: +p.right.toFixed(2), scrollWidth: e.scrollWidth, clientWidth: e.clientWidth,
             fontFamily: cs.fontFamily, fontWeight: cs.fontWeight, fontSize: cs.fontSize, whiteSpace: cs.whiteSpace, overflowWrap: cs.overflowWrap }; });
  return { viewport: innerWidth, clientWidth: cw, scrollWidth: base, fontsStatus: document.fonts.status,
           culprit: best ? { tag: best.tagName, cls: String(best.className), text: (best.innerText || '').replace(/\\s+/g, ' ').slice(0, 80), right: +best.getBoundingClientRect().right.toFixed(2) } : null,
           targets }; }"""
SETTLE = """async (limit) => { await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const sig = () => document.documentElement.scrollWidth + ':' + document.body.getBoundingClientRect().height.toFixed(1);
  let last = sig(), since = performance.now(); const t0 = performance.now();
  while (performance.now() - t0 < limit) { await new Promise(r => setTimeout(r, 50)); const s = sig(); if (s !== last) { last = s; since = performance.now(); }
    else if (performance.now() - since >= 300) return { settled: true, ms: Math.round(performance.now() - t0) }; }
  return { settled: false, ms: limit }; }"""

async def fonts_of_targets(cdp, n):
    out = []
    doc = await cdp.send('DOM.getDocument', {'depth': 0})
    for i in range(n):
        node = await cdp.send('DOM.querySelector', {'nodeId': doc['root']['nodeId'], 'selector': f'[data-diag-target="{i}"]'})
        f = await cdp.send('CSS.getPlatformFontsForNode', {'nodeId': node['nodeId']}) if node.get('nodeId') else {'fonts': []}
        out.append([f"{x['familyName']} ({x.get('postScriptName', '')}) x{x['glyphCount']}" for x in f['fonts']])
    return out

def check(res, where, m):
    if m['scrollWidth'] > LIMIT: res['problems'].append(f'{where}: page {m["scrollWidth"]} px > {LIMIT}')
    if len(m['targets']) != C['expect']: res['problems'].append(f'{where}: expected {C["expect"]} target(s) "{C["text"]}", found {len(m["targets"])}')
    for t in m['targets']:
        if t['left'] < 0 or t['right'] > LIMIT + 0.5: res['problems'].append(f'{where}: target {t["i"]} outside the viewport ({t["left"]}..{t["right"]})')

async def main():
    os.makedirs(OUT, exist_ok=True)
    report = {'lang': LANG, 'route': f'city/{C["city"]}', 'viewport': VIEWPORT, 'textSize': 'big', 'repeats': [], 'problems': []}
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            report.update(browser=f'chromium {b.version}', playwright=importlib.metadata.version('playwright'))
            for rep in range(1, REPEATS + 1):
                res = {'rep': rep, 'problems': report['problems'], 'reached': False}
                ctx = await b.new_context(viewport=VIEWPORT, service_workers='block'); pg = await ctx.new_page()
                await ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.rstrip('/')) else r.abort())
                await pg.add_init_script(INIT)
                cdp = await ctx.new_cdp_session(pg); await cdp.send('DOM.enable'); await cdp.send('CSS.enable')
                await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(1200)
                for v, prm in VIEWS:
                    await pg.evaluate(f"YallaApp.go({json.dumps(v)},{json.dumps(prm)})"); await pg.wait_for_timeout(500)
                    if prm.get('id') != C['city']: continue
                    res['reached'] = True
                    m500 = await pg.evaluate(MEASURE, [C['sel'], C['text']])
                    await pg.screenshot(path=f'{OUT}/{LANG}-{C["city"]}-r{rep}-500ms.png')
                    st = await pg.evaluate(SETTLE, SETTLE_TIMEOUT_MS)
                    mset = await pg.evaluate(MEASURE, [C['sel'], C['text']])
                    fonts = await fonts_of_targets(cdp, len(mset['targets']))
                    for t, f in zip(mset['targets'], fonts): t['renderedFonts'] = f
                    await pg.screenshot(path=f'{OUT}/{LANG}-{C["city"]}-r{rep}-settled.png')
                    if mset['targets']:
                        await pg.locator('[data-diag-target="0"]').scroll_into_view_if_needed()
                        await pg.screenshot(path=f'{OUT}/{LANG}-{C["city"]}-r{rep}-settled-targets.png')
                    check(res, f'r{rep} 500ms', m500)
                    if not st['settled']: report['problems'].append(f'r{rep}: layout did not settle within {SETTLE_TIMEOUT_MS} ms')
                    check(res, f'r{rep} settled', mset)
                    report['repeats'].append({'rep': rep, 'at500ms': m500, 'settle': st, 'settled': mset})
                    print(f"{LANG} {C['city']} r{rep}: 500ms page={m500['scrollWidth']} | settled={st['settled']} ({st['ms']} ms) page={mset['scrollWidth']} | "
                          f"targets={[(t['left'], t['right'], t['renderedFonts']) for t in mset['targets']]}", flush=True)
                    break
                if not res['reached']: report['problems'].append(f'r{rep}: never reached city/{C["city"]}')
                await ctx.close()
            await b.close()
    except Exception as e:
        report['problems'].append(f'exception: {type(e).__name__}: {str(e)[:200]}')
    if len(report['repeats']) != REPEATS: report['problems'].append(f'{len(report["repeats"])} of {REPEATS} repeats recorded')
    report['ok'] = not report['problems']
    json.dump(report, open(f'{OUT}/{LANG}.json', 'w'), indent=1, ensure_ascii=False)
    print(f"{LANG} {C['city']}: {'OK' if report['ok'] else 'FAILED'} {report['problems']}", flush=True)
    sys.exit(0 if report['ok'] else 1)
asyncio.run(main())
