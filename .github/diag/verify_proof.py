# Diagnostic glue (not part of the candidate). Decides the H8A proof from its evidence directory, requiring exact
# outcomes and complete outputs; any missing, extra or unexpected result makes it red.
#   usage: python verify_proof.py <evidence dir>        -> writes <dir>/proof-verdict.json, exit 0 only if met
#          python verify_proof.py --selftest            -> proves the verifier rejects wrong or incomplete evidence
import json, os, re, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import h8a_known

STABLE_DOM = ('offline answers redrew the screen instead of adding to the log:',
              'live log: each answer should add exactly its question and reply')
CONTROL_KEYS = ('no_submit', 'settled_submissions', 'control_missing_redraw', 'control_marker_request',
                'control_delayed_request', 'control_static_path_marker', 'control_e2e_stop')

def baseline_negative(fails):
    """The candidate test against the OLD build must fail on both stable-DOM assertions. Its only other permitted failure
    is the zero-attempt gate when every listed attempt is one of the old build's known loopback image attempts.
    Returns (ok, known_old_image_attempts, why)."""
    if fails is None: return False, 0, 'no failure list'
    dom = [f for f in fails if any(f.startswith(p) for p in STABLE_DOM)]
    if not all(any(f.startswith(p) for f in dom) for p in STABLE_DOM) or len(dom) != 2: return False, 0, f'stable-DOM failures missing: {fails}'
    rest = [f for f in fails if f not in dom]
    known = 0
    for f in rest:
        lst = h8a_known.parse_attempts_fail(f)
        if lst is None: return False, 0, f'unexpected failure: {f}'
        k, u = h8a_known.split(lst)
        if u: return False, 0, f'unexpected attempt(s) on the old build: {u}'
        known += len(k)
    if len(rest) > 1: return False, 0, f'more than one extra failure: {rest}'
    return True, known, ''
REQUIRED = ('baseline-test-on-baseline-build', 'candidate-test-on-candidate-build', 'candidate-test-on-baseline-build',
            'controls-candidate', 'controls-baseline', 'trace-baseline', 'trace-candidate')

def fails_in(log):
    if 'H8A CHECK FAILED:' not in log: return None
    return [l[3:] for l in log.split('H8A CHECK FAILED:', 1)[1].splitlines() if l.startswith(' - ')]

def controls_ok(c, candidate):
    if not isinstance(c, dict) or any(k not in c for k in CONTROL_KEYS): return False, 'controls output incomplete'
    s = c['settled_submissions']
    if candidate and (s.get('fails') or s.get('submission_attempts') != 0 or s.get('window_attempts')):
        return False, f'candidate settled submissions not clean: {s.get("fails")} {s.get("window_attempts")}'
    if not candidate:
        ok, _, why = baseline_negative(s.get('fails'))
        if not ok: return False, f'baseline settled submissions: {why}'
    for k, flags in (('control_missing_redraw', ('caught',)), ('control_marker_request', ('zero_gate_caught', 'privacy_caught')),
                     ('control_delayed_request', ('caught',)), ('control_static_path_marker', ('caught',)), ('control_e2e_stop', ('caught',))):
        if not all(c[k].get(f) is True for f in flags): return False, f'{k} not caught: {c[k]}'
        if candidate and c[k].get('known_old_image_attempts'): return False, f'{k}: old-build image attempts on the candidate'
    return True, ''

def trace_ok(d):
    try: r = json.load(open(os.path.join(d, 'report.json')))
    except Exception as e: return False, f'trace report missing ({type(e).__name__})'
    combos = sorted((x.get('scenario'), x.get('attempt')) for x in r)
    if combos != sorted((s, a) for s in 'ABC' for a in (1, 2, 3)): return False, f'trace incomplete: {combos}'
    for x in r:   # fail closed: re-derive validity, do not trust a single flag
        sc = x['scenario']; want = 0 if sc == 'A' else 2
        if not (x.get('completed') is True and x.get('submitted') == want and x.get('replies_expected') == want and x.get('replies_seen') == want
                and (sc != 'B' or x.get('settled_reached') is True) and x.get('valid') is True):
            return False, f"trace {sc}{x.get('attempt')} invalid: completed={x.get('completed')} settled={x.get('settled_reached')} submitted={x.get('submitted')} replies={x.get('replies_seen')}/{want}"
    return True, ''

def verify(ev):
    res, problems = {}, []
    try: rows = dict(l.rstrip('\n').split('\t') for l in open(os.path.join(ev, 'results.tsv')).readlines()[1:] if l.strip())
    except Exception as e: return {'met': False, 'problems': [f'results.tsv unreadable ({type(e).__name__})']}
    for n in REQUIRED:
        if n not in rows: problems.append(f'missing result: {n}')
    if set(rows) - set(REQUIRED): problems.append(f'unexpected results: {sorted(set(rows) - set(REQUIRED))}')
    log = lambda n: open(os.path.join(ev, n + '.log'), encoding='utf-8', errors='replace').read() if os.path.exists(os.path.join(ev, n + '.log')) else ''
    # positive: candidate test on candidate build passes, with a recorded, closed, empty submission window
    L = log('candidate-test-on-candidate-build')
    m = re.search(r'H8A offline submission window .*?attempts=(\d+) closed=(True|False)', L)
    if not (rows.get('candidate-test-on-candidate-build') == '0' and 'H8A checks OK' in L and m and m.group(1) == '0' and m.group(2) == 'True'):
        problems.append('candidate test on candidate build: not an exact pass with an empty, closed submission window')
    # negative: candidate test on baseline build fails exactly on the stable-DOM assertions, after reaching the offline part
    L = log('candidate-test-on-baseline-build'); f = fails_in(L)
    ok, known, why = baseline_negative(f)
    if not (rows.get('candidate-test-on-baseline-build') == '1' and 'H8A offline transition evidence' in L and ok):
        problems.append(f'candidate test on baseline build: expected the two stable-DOM failures (plus at most the known old-image attempts), got exit {rows.get("candidate-test-on-baseline-build")}: {why or f}')
    res['baseline_known_old_image_attempts'] = known
    # informative: unchanged baseline test on baseline build (must have run; its image count is not demanded)
    L = log('baseline-test-on-baseline-build'); mm = re.search(r'offline answers made (\d+) requests', L)
    if rows.get('baseline-test-on-baseline-build') not in ('0', '1') or not ('H8A checks OK' in L or 'H8A CHECK FAILED' in L):
        problems.append('baseline test on baseline build did not complete')
    res['baseline_test_offline_requests'] = int(mm.group(1)) if mm else 0
    for n, cand in (('controls-candidate', True), ('controls-baseline', False)):
        try: c = json.load(open(os.path.join(ev, n + '.json')))
        except Exception: c = None
        ok, why = controls_ok(c, cand) if rows.get(n) == '0' else (False, f'exit {rows.get(n)}')
        if not ok: problems.append(f'{n}: {why}')
    for n in ('trace-baseline', 'trace-candidate'):
        ok, why = trace_ok(os.path.join(ev, n)) if rows.get(n) == '0' else (False, f'exit {rows.get(n)}')
        if not ok: problems.append(f'{n}: {why}')
    res.update(met=not problems, problems=problems)
    return res

def selftest():
    IMG = ["image loopback /photos/nubia.webp -> failed", "image loopback /icons/logo.webp -> failed"]
    IMG_FAIL = f"offline answers made 2 request attempt(s): {IMG!r}"
    good_c = {'no_submit': {}, 'settled_submissions': {'fails': [], 'submission_attempts': 0, 'window_attempts': []},
              'control_missing_redraw': {'caught': True}, 'control_marker_request': {'zero_gate_caught': True, 'privacy_caught': True},
              'control_delayed_request': {'caught': True}, 'control_static_path_marker': {'caught': True}, 'control_e2e_stop': {'caught': True}}
    DOM = [STABLE_DOM[0] + ' {..}', STABLE_DOM[1] + ' ([])']
    base_c = json.loads(json.dumps(good_c)); base_c['settled_submissions'] = {'fails': list(DOM), 'submission_attempts': 0}
    neg = lambda extra='': f'H8A offline transition evidence: ..\nH8A CHECK FAILED:\n - {DOM[0]}\n - {DOM[1]}\n' + extra
    trace = lambda: [{'scenario': s, 'attempt': a, 'completed': True, 'valid': True, 'settled_reached': True if s == 'B' else None,
                      'submitted': 0 if s == 'A' else 2, 'replies_expected': 0 if s == 'A' else 2, 'replies_seen': 0 if s == 'A' else 2}
                     for a in (1, 2, 3) for s in 'ABC']
    good = {'results': {n: '0' for n in REQUIRED} | {'candidate-test-on-baseline-build': '1', 'baseline-test-on-baseline-build': '1'},
            'logs': {'candidate-test-on-candidate-build': 'H8A offline submission window (x): attempts=0 closed=True mutations=[]\nH8A checks OK (..)',
                     'candidate-test-on-baseline-build': neg(),
                     'baseline-test-on-baseline-build': 'H8A CHECK FAILED:\n - offline answers made 6 requests\n'},
            'controls': {'controls-candidate': good_c, 'controls-baseline': base_c}, 'trace': {'trace-baseline': trace(), 'trace-candidate': trace()}}
    def make(case):
        d = tempfile.mkdtemp(prefix='vp-')
        open(f'{d}/results.tsv', 'w').write('run\texit\n' + ''.join(f'{k}\t{v}\n' for k, v in case['results'].items()))
        for k, v in case['logs'].items(): open(f'{d}/{k}.log', 'w').write(v)
        for k, v in case['controls'].items(): open(f'{d}/{k}.json', 'w').write(json.dumps(v))
        for k, v in (case['trace'] or {}).items(): os.makedirs(f'{d}/{k}'); json.dump(v, open(f'{d}/{k}/report.json', 'w'))
        return d
    import copy
    C = lambda: copy.deepcopy(good)
    cases = {}
    cases['complete and exact, old build without image attempts (must pass)'] = (good, True)
    w = C(); w['logs']['candidate-test-on-baseline-build'] = neg(f' - {IMG_FAIL}\n'); w['controls']['controls-baseline']['settled_submissions']['fails'] = DOM + [IMG_FAIL]
    cases['old build WITH its known loopback image attempts (must pass)'] = (w, True)
    w = C(); w['logs']['candidate-test-on-baseline-build'] = neg(f' - {IMG_FAIL}\n - offline: metro answer still given\n')
    cases['old build: known image attempts plus an unrelated failure (must fail)'] = (w, False)
    w = C(); w['logs']['candidate-test-on-baseline-build'] = neg(" - offline answers made 1 request attempt(s): ['fetch loopback /api/x -> failed']\n")
    cases['old build: an unknown attempt (must fail)'] = (w, False)
    w = C(); w['logs']['candidate-test-on-baseline-build'] = f'H8A offline transition evidence\nH8A CHECK FAILED:\n - {DOM[0]}\n - {IMG_FAIL}\n'
    cases['old build: only one stable-DOM failure (must fail)'] = (w, False)
    w = C(); w['logs']['candidate-test-on-baseline-build'] = 'H8A offline transition evidence\nH8A CHECK FAILED:\n - Locator.wait_for: Timeout 8000ms exceeded\n'
    cases['wrong failure on baseline (must fail)'] = (w, False)
    w = C(); w['logs']['candidate-test-on-baseline-build'] = 'Traceback (most recent call last):\n  browser failed to launch\n'
    cases['no browser, non-zero exit (must fail)'] = (w, False)
    w = C(); w['controls']['controls-candidate']['settled_submissions']['window_attempts'] = IMG[:1]
    cases['candidate with an old-image attempt (must fail)'] = (w, False)
    w = C(); w['controls']['controls-baseline']['settled_submissions']['fails'] = DOM + ['offline: submission window did not close within 2 s (outstanding: [])']
    cases['baseline controls with an unrelated failure (must fail)'] = (w, False)
    w = C(); w['results']['controls-candidate'] = '1'
    cases['controls exit non-zero (must fail)'] = (w, False)
    w = C(); w['controls']['controls-candidate']['control_delayed_request']['caught'] = False
    cases['delayed control not caught (must fail)'] = (w, False)
    w = C(); w['controls']['controls-candidate']['control_e2e_stop']['caught'] = False
    cases['end-to-end stop control not caught (must fail)'] = (w, False)
    w = C(); del w['controls']['controls-baseline']
    cases['controls output missing (must fail)'] = (w, False)
    w = C(); w['trace'] = None
    cases['traces missing (must fail)'] = (w, False)
    w = C(); w['results']['trace-candidate'] = '1'
    cases['trace exit non-zero (must fail)'] = (w, False)
    w = C(); w['trace']['trace-candidate'][2].update(replies_seen=1, valid=True)
    cases['trace: missing reply / NO ANSWER in C, flag forged valid (must fail)'] = (w, False)
    w = C(); w['trace']['trace-baseline'][1].update(settled_reached=False, submitted=0, replies_seen=0)
    cases['trace: settle timeout in B (must fail)'] = (w, False)
    w = C(); w['trace']['trace-candidate'][0].update(submitted=1)
    cases['trace: a submission in A (must fail)'] = (w, False)
    w = C(); w['trace']['trace-candidate'][4].update(completed=False, valid=False)
    cases['trace: incomplete scenario (must fail)'] = (w, False)
    w = C(); del w['results']['controls-baseline']
    cases['a required run missing from results (must fail)'] = (w, False)
    w = C(); w['logs']['candidate-test-on-candidate-build'] = 'H8A offline submission window (x): attempts=1 closed=True\nH8A checks OK'
    cases['positive run with a window attempt (must fail)'] = (w, False)
    bad = 0
    for name, (case, expect) in cases.items():
        got = verify(make(case))['met']; ok = got == expect; bad += not ok
        print(('PASS ' if ok else 'FAIL ') + name + f' -> met={got}')
    print(f'{len(cases)} fixtures, {bad} wrong')
    return bad == 0

if __name__ == '__main__':
    if sys.argv[1:] == ['--selftest']: sys.exit(0 if selftest() else 1)
    r = verify(sys.argv[1]); json.dump(r, open(os.path.join(sys.argv[1], 'proof-verdict.json'), 'w'), indent=1)
    print(json.dumps(r, indent=1)); sys.exit(0 if r['met'] else 1)
