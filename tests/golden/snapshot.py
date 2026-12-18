"""Golden render snapshot for Phase 3 (Vite + TypeScript migration).

Renders every screen listed in tests/smoke.py in all 6 languages with a frozen clock, a fixed random seed,
no network (except the app's own files) and no cloud config, then records a SHA-256 of the normalised
#app HTML for each (language, screen). A migrated build must reproduce the same hashes.

  python3 -m http.server 8765 &
  python3 tests/golden/snapshot.py record      # writes tests/golden/render.json (+ render.html.json.gz)
  python3 tests/golden/snapshot.py check       # compares the build served on BASE with render.json
  BASE=http://localhost:4173/ python3 tests/golden/snapshot.py check   # e.g. a Vite preview

Exit code 1 on any difference; diffs are written next to the scratch file named in the output.
"""
import asyncio, gzip, hashlib, json, os, re, sys, pathlib
from playwright.async_api import async_playwright, expect

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
BASE = os.environ.get('BASE', 'http://localhost:8765/')
LANGS = ['en', 'ar', 'fr', 'de', 'ru', 'zh']

def load_views():
    src = (HERE.parent / 'smoke.py').read_text(encoding='utf-8')
    m = re.search(r'^VIEWS = (.+?)\n\n', src, re.M | re.S)
    return eval(m.group(1))  # trusted repository file

# Fixed clock and seeded random so screens that show dates/tips render the same every run.
INIT = """
(() => {
  let seed = 42;
  Math.random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
})();
"""

def normalise(html):
    html = re.sub(r'blob:[^"\')\s]+', 'blob:X', html)
    # the hero's decorative dust canvas sizes itself to the rendered hero, which depends on installed fonts
    html = re.sub(r'(<canvas class="h14dust"[^>]*?) width="\d+" height="\d+"', r'\1', html)
    html = re.sub(r' style="--px: [^"]*"', '', html)  # hero parallax offset depends on timing
    html = html.replace('class="h14 fx"', 'class="h14"')  # decorative module is loaded asynchronously
    # reveal-on-scroll adds class "in" via IntersectionObserver: timing-dependent, not output
    html = re.sub(r'class="([^"]*\brv\b[^"]*)"',
                  lambda m: 'class="' + ' '.join(c for c in m.group(1).split() if c != 'in') + '"', html)
    return html

async def render_all():
    views = load_views()
    out = {}
    async with async_playwright() as p:
        kw = {"executable_path": "/usr/bin/google-chrome", "args": ["--no-sandbox"]} if os.path.exists('/usr/bin/google-chrome') and not os.environ.get('CI') else {}
        b = await p.chromium.launch(**kw)
        for lang in LANGS:
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, locale='en-US', timezone_id='Africa/Cairo',
                                      geolocation={'latitude': 29.98, 'longitude': 31.13}, permissions=['geolocation'],
                                      service_workers='block')
            await ctx.add_init_script(INIT)
            pg = await ctx.new_page()
            await pg.clock.set_fixed_time('2026-12-14T10:00:00+02:00')
            base_host = re.match(r'https?://[^/]+', BASE).group(0)
            async def route(r):
                u = r.request.url
                if u.endswith('/config.js'):
                    return await r.fulfill(body='window.YALLA_CONFIG={}', content_type='application/javascript')
                if u.startswith(base_host):
                    return await r.continue_()
                return await r.abort()
            await pg.route('**/*', route)
            await pg.goto(BASE, wait_until='load'); await pg.wait_for_timeout(800)
            await pg.click('.lang'); await pg.click(f'[data-act="pickLang"][data-l="{lang}"]')
            await expect(pg.locator('html')).to_have_attribute('lang', lang, timeout=10000)
            for v in views:
                name, arg = (v if isinstance(v, list) else [v, {}])
                key = f'{lang}:{name}:{json.dumps(arg, sort_keys=True)}'
                await pg.evaluate(f'YallaApp.go({json.dumps(name)},{json.dumps(arg)})'); await pg.wait_for_timeout(120)
                await pg.locator('main[aria-busy="true"]').wait_for(state='detached')
                out[key] = normalise(await pg.inner_html('#app'))
            await ctx.close()
        await b.close()
    return out

def digest(h):
    return hashlib.sha256(h.encode('utf-8')).hexdigest()

def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else 'check'
    html = asyncio.run(render_all())
    hashes = {k: digest(v) for k, v in html.items()}
    if mode == 'record':
        (HERE / 'render.json').write_text(json.dumps(hashes, indent=0, sort_keys=True) + '\n')
        with gzip.open(HERE / 'render.html.json.gz', 'wt', encoding='utf-8', compresslevel=9) as f:
            json.dump(html, f, sort_keys=True)
        print(f'recorded {len(hashes)} screens')
        return 0
    ref = json.loads((HERE / 'render.json').read_text())
    bad = sorted(k for k in set(ref) | set(hashes) if ref.get(k) != hashes.get(k))
    if bad:
        ref_html = json.load(gzip.open(HERE / 'render.html.json.gz', 'rt', encoding='utf-8'))
        dump = pathlib.Path(os.environ.get('GOLDEN_DIFF', '/tmp/golden_diff.json'))
        dump.write_text(json.dumps({k: {'ref': ref_html.get(k), 'new': html.get(k)} for k in bad[:50]}, ensure_ascii=False))
        print(f'{len(bad)} of {len(ref)} screens differ (first: {bad[:5]}); details in {dump}')
        return 1
    print(f'Golden render identical: {len(hashes)} screens in 6 languages.')
    return 0

if __name__ == '__main__':
    sys.exit(main())
