# Diagnostic glue: validates the reflow evidence itself, so missing or malformed evidence is red even if a helper
# exited 0. Requires both case reports with 2 repeats each, settled checkpoints, the expected targets with rendered
# fonts, widths <= 320 at both checkpoints, every screenshot, and the matrix's own success line.
#   usage: python verify_reflow.py <evidence dir>
import json, os, sys
ev = sys.argv[1]; problems = []
EXPECT = {'de': ('sinai', 1), 'ru': ('luxor', 2)}
for lang, (city, n) in EXPECT.items():
    try: r = json.load(open(f'{ev}/cases/{lang}.json'))
    except Exception as e: problems.append(f'{lang}: report missing or invalid ({type(e).__name__})'); continue
    if r.get('ok') is not True or r.get('problems'): problems.append(f'{lang}: case not ok: {r.get("problems")}')
    if r.get('route') != f'city/{city}' or r.get('viewport') != {'width': 320, 'height': 700} or r.get('textSize') != 'big':
        problems.append(f'{lang}: wrong case setup {r.get("route")} {r.get("viewport")} {r.get("textSize")}')
    reps = r.get('repeats') or []
    if [x.get('rep') for x in reps] != [1, 2]: problems.append(f'{lang}: expected repeats [1, 2], got {[x.get("rep") for x in reps]}')
    for x in reps:
        k = x['rep']
        for cp in ('at500ms', 'settled'):
            m = x.get(cp) or {}
            if not isinstance(m.get('scrollWidth'), int) or m['scrollWidth'] > 320: problems.append(f'{lang} r{k} {cp}: page width {m.get("scrollWidth")}')
            if len(m.get('targets') or []) != n: problems.append(f'{lang} r{k} {cp}: {len(m.get("targets") or [])} targets, expected {n}')
        if (x.get('settle') or {}).get('settled') is not True: problems.append(f'{lang} r{k}: not settled')
        if any(not t.get('renderedFonts') for t in (x.get('settled') or {}).get('targets', [])): problems.append(f'{lang} r{k}: rendered fonts not recorded')
        for shot in ('500ms', 'settled', 'settled-targets'):
            f = f'{ev}/cases/{lang}-{city}-r{k}-{shot}.png'
            if not os.path.exists(f) or os.path.getsize(f) < 1000: problems.append(f'missing screenshot {os.path.basename(f)}')
try:
    log = open(f'{ev}/reflow-matrix.log', encoding='utf-8').read()
    if 'Reflow OK: 15 screens × 6 languages × normal/large text' not in log: problems.append('matrix log has no success line')
except Exception: problems.append('matrix log missing')
print('EVIDENCE OK' if not problems else 'EVIDENCE INVALID:\n - ' + '\n - '.join(problems))
sys.exit(0 if not problems else 1)
