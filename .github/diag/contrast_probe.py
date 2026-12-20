"""Diagnostic for the CI failure 'axe place ratings card: color-contrast .ok' (tests/phase10_check.py:61).
Replays phase10_check exactly up to the failing axe call, then records, for several delays after navigation:
axe color-contrast nodes (target, html, fg/bg, ratio, required), the element's computed colour/opacity and running
animations on it and its ancestors, plus a screenshot. Nothing is deployed; no network beyond localhost.
Usage: (built app served on :8765)  python3 contrast_probe.py OUTDIR"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
sys.path.insert(0, 'tests')
OUT = sys.argv[1] if len(sys.argv) > 1 else 'diag-out'; os.makedirs(OUT, exist_ok=True)
src = open('tests/phase10_check.py').read()
ns = {}; exec(compile(src[:src.index('async def main')], 'phase10_check.py', 'exec'), ns)
AXE, FAKE, CONFIRMED, page = ns['AXE'], ns['FAKE'], ns['CONFIRMED'], ns['page']
INSPECT = r"""async () => {
  const r = await axe.run(document, {runOnly: {type: 'rule', values: ['color-contrast']}});
  const nodes = (r.violations[0] || {nodes: []}).nodes.map(n => {
    const el = document.querySelector(n.target[0]); const chain = [];
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e); const anims = e.getAnimations ? e.getAnimations().map(a => (a.animationName || a.transitionProperty || 'anim') + ':' + a.playState + '@' + Math.round(a.currentTime || 0)) : [];
      if (cs.opacity !== '1' || anims.length || e === el) chain.push({tag: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''), opacity: cs.opacity, color: cs.color, background: cs.backgroundColor, anims});
    }
    return {target: n.target, html: n.html.slice(0, 200), data: (n.any[0] || {}).data || null, message: (n.any[0] || {}).message, chain};
  });
  const app = document.getElementById('app');
  return {appClass: app && app.className, appAnims: app && app.getAnimations ? app.getAnimations({subtree: true}).map(a => (a.animationName || a.transitionProperty) + ':' + a.playState).slice(0, 10) : [], nodes};
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        report = {'chromium': b.version, 'runs': []}
        for attempt in range(3):
            pg, errs = await page(b, CONFIRMED)
            await pg.evaluate("YallaApp.go('place',{id:'karnak'})"); await pg.wait_for_timeout(500)
            await pg.click('.rt8b[data-s="4"]'); await pg.wait_for_timeout(300)
            await pg.evaluate("__rt.n=3;__rt.avg=3.7"); await pg.evaluate("YallaApp.go('place',{id:'philae'})"); await pg.wait_for_timeout(400)
            await pg.evaluate(AXE)
            for label, extra in (('as-test (after enter wait)', None), ('+300ms', 300), ('+1500ms', 1200), ('after animations finished', 'anims')):
                if label.startswith('as-test'):
                    [await pg.wait_for_timeout(100) for _ in range(30) if await pg.evaluate("!!document.getElementById('app') && document.getElementById('app').classList.contains('enter')")]
                elif extra == 'anims':
                    await pg.evaluate("Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})))")
                else: await pg.wait_for_timeout(extra)
                info = await pg.evaluate(INSPECT)
                shot = f'{OUT}/attempt{attempt+1}-{label.split(" ")[0].replace("+","p")}.png'
                if info['nodes']:
                    el = pg.locator(info['nodes'][0]['target'][0]).first
                    try: await el.scroll_into_view_if_needed(); await el.screenshot(path=shot.replace('.png', '-element.png'))
                    except Exception: pass
                await pg.screenshot(path=shot)
                report['runs'].append({'attempt': attempt + 1, 'when': label, **info, 'screenshot': shot})
            await pg.context.close()
        await b.close()
    json.dump(report, open(f'{OUT}/report.json', 'w'), indent=2)
    for r in report['runs']:
        print(r['attempt'], r['when'], '| app:', r['appClass'], r['appAnims'][:3], '| violations:', len(r['nodes']))
        for n in r['nodes']:
            d = n['data'] or {}
            print('   ', n['target'], 'fg', d.get('fgColor'), 'bg', d.get('bgColor'), 'ratio', d.get('contrastRatio'), 'needs', d.get('expectedContrastRatio'), '|', n['html'][:90])
            for c in n['chain']: print('      ', c)
asyncio.run(main())
