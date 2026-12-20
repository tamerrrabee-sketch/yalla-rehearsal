"""Sprint 5 release prerequisite: behaviour, not just names in YAML. Nothing here runs a workflow, pushes or publishes.

Part A (structure + logic of the workflows):
  - pages.yml is the only workflow that publishes on push; rollback.yml publishes only on manual dispatch;
  - the deploy job's `if:` is EVALUATED for every combination of ref (main / other branch / tag), browser-suite result
    and database-suite result (success / failure / skipped / cancelled): it may be true only for main+success+success;
  - deploy needs both suite jobs, which call test.yml and db-tests.yml (both callable); runs in `production`
    (owner approval gate); checks out and verifies the exact tested SHA;
  - order: build -> tools/release/prepare.sh -> upload -> publish -> confirm; upload and publish only when prepare said
    publish=true; upload fails on missing files; no step may continue on error; the manifest is in the upload;
  - rollback.yml: manual only, main only, `production`, verifies with tools/release/verify.mjs before publishing.
  Each rule is also proven to BITE: a list of mutated pages.yml/rollback.yml texts must each be rejected.
Part B (behaviour of tools/release/prepare.sh and verify.mjs, run against throw-away local git repositories):
  paired release ok + manifest; absent previous release without/with the bootstrap policy; ls-remote transport error;
  fetch error after a successful ls-remote; stale rerun (main moved); invalid pair (previous app's entry bundle missing);
  rerun after a successful publish (deterministic no-op); empty site (upload would be empty); rollback verification:
  ok, wrong source, live is another release, already a rollback, tampered rollback files, bootstrap release.
Fail-before: REF=<commit> takes .github/workflows and tools/ from that commit.
"""
import itertools, json, os, pathlib, re, shutil, subprocess, sys, tempfile
import yaml
ROOT = pathlib.Path(__file__).resolve().parent.parent
REF = os.environ.get('REF')
FAILS, PASSES = [], []
def check(ok, msg):
    (PASSES if ok else FAILS).append(msg)
    print(('ok   ' if ok else 'FAIL ') + msg)
def read(rel):
    if REF:
        r = subprocess.run(['git', 'show', f'{REF}:{rel}'], cwd=ROOT, capture_output=True, text=True)
        return r.stdout if r.returncode == 0 else ''
    p = ROOT / rel
    return p.read_text() if p.exists() else ''
def load(text):
    d = yaml.safe_load(text) or {}
    if not isinstance(d, dict): return {}
    d['on'] = d.get('on', d.get(True, {}))   # YAML 1.1 reads the key `on` as True
    return d if isinstance(d['on'], (dict, list, str)) else {**d, 'on': {}}

# ---------- GitHub expression evaluation (the subset used in `if:`) ----------
def evaluate(expr, ctx):
    e = expr.strip()
    if e.startswith('${{') and e.endswith('}}'): e = e[3:-2]
    def var(m):
        name = m.group(0)
        if name in ('true', 'false', 'null'): return {'true': 'True', 'false': 'False', 'null': 'None'}[name]
        return repr(ctx.get(name, ''))
    strings = []
    e = re.sub(r"'[^']*'", lambda m: strings.append(m.group(0)) or f'__S{len(strings)-1}__', e)
    e = re.sub(r'[A-Za-z_][A-Za-z0-9_.\-]*(?:\([^)]*\))?', lambda m: m.group(0) if m.group(0).startswith('__S') else var(m), e)
    e = e.replace('&&', ' and ').replace('||', ' or ').replace('!=', ' __NE__ ').replace('!', ' not ').replace(' __NE__ ', ' != ')
    for i, s in enumerate(strings): e = e.replace(f'__S{i}__', s)
    return bool(eval(e, {'__builtins__': {}}, {}))

RESULTS = ['success', 'failure', 'skipped', 'cancelled']
REFS = ['refs/heads/main', 'refs/heads/review/yalla-repair-sprint', 'refs/tags/v85', 'refs/pull/9/merge']

def pages_rules(text, test_text, db_text):
    """Returns the list of violated rules for a pages.yml text (empty = sound)."""
    v = []
    P = load(text); jobs = P.get('jobs') or {}
    trig = P.get('on') or {}
    trig = trig if isinstance(trig, dict) else {k: None for k in ([trig] if isinstance(trig, str) else trig)}
    if set(trig) - {'push', 'workflow_dispatch'}: v.append(f'unexpected publish triggers {sorted(set(trig))}')
    if (trig.get('push') or {}).get('branches') != ['main']: v.append('push trigger is not main only')
    suite = {n for n, j in jobs.items() if (j.get('uses') or '').endswith('test.yml')}
    dbs = {n for n, j in jobs.items() if (j.get('uses') or '').endswith('db-tests.yml')}
    for t, name in ((test_text, 'test.yml'), (db_text, 'db-tests.yml')):
        if 'workflow_call' not in (load(t).get('on') or {}): v.append(f'{name} is not callable')
    publishers = [n for n, j in jobs.items() if any('actions-gh-pages' in (s.get('uses') or '') or 'deploy-pages' in (s.get('uses') or '')
                                                   or 'git push' in (s.get('run') or '') for s in (j.get('steps') or []))]
    if publishers != ['deploy']: v.append(f'publishing jobs {publishers} (expected only deploy)'); return v
    d = jobs['deploy']; needs = d.get('needs') or []; needs = [needs] if isinstance(needs, str) else needs
    if not (suite & set(needs)) or not (dbs & set(needs)): v.append('deploy does not need both suites')
    cond = str(d.get('if') or 'true')
    bad = []
    for ref, br, dr in itertools.product(REFS, RESULTS, RESULTS):
        ctx = {'github.ref': ref}
        for n in suite: ctx[f'needs.{n}.result'] = br
        for n in dbs: ctx[f'needs.{n}.result'] = dr
        try: val = evaluate(cond, ctx)
        except Exception as ex: v.append(f'deploy if: not evaluable ({ex})'); break
        # GitHub: without status functions, a job whose needs failed/skipped/cancelled does not run at all
        if not re.search(r'\b(always|failure|cancelled)\(\)', cond) and (br != 'success' or dr != 'success'): val = False
        if val != (ref == 'refs/heads/main' and br == 'success' and dr == 'success'): bad.append((ref, br, dr, val))
    if bad: v.append(f'deploy condition wrong for {len(bad)} cases, e.g. {bad[0]}')
    env = d.get('environment'); env = env.get('name') if isinstance(env, dict) else env
    if env != 'production': v.append('deploy is not gated by the production environment (owner approval)')
    steps = d.get('steps') or []
    if any(s.get('continue-on-error') for s in steps) or d.get('continue-on-error'): v.append('a deploy step continues on error')
    idx = lambda pred: next((i for i, s in enumerate(steps) if pred(s)), None)
    co = idx(lambda s: 'actions/checkout' in (s.get('uses') or ''))
    if co is None or (steps[co].get('with') or {}).get('ref') != '${{ github.sha }}': v.append('deploy does not check out github.sha')
    if idx(lambda s: 'git rev-parse HEAD' in (s.get('run') or '') and 'github.sha' in (s.get('run') or '')) is None: v.append('tested SHA not verified')
    build = idx(lambda s: 'npm run build' in (s.get('run') or ''))
    prep = idx(lambda s: re.search(r'(^|\s)bash tools/release/prepare\.sh\s*$', (s.get('run') or '').strip()) is not None)
    up = idx(lambda s: 'upload-artifact' in (s.get('uses') or ''))
    pub = idx(lambda s: 'actions-gh-pages' in (s.get('uses') or ''))
    if None in (build, prep, up, pub) or not build < prep < up < pub: v.append(f'order build<prepare<upload<publish broken ({build},{prep},{up},{pub})'); return v
    pid = steps[prep].get('id')
    gate = f"steps.{pid}.outputs.publish == 'true'"
    for i, what in ((up, 'upload'), (pub, 'publish')):
        if (steps[i].get('if') or '').strip() not in (gate, '${{ ' + gate + ' }}'): v.append(f'{what} is not gated by the prepare result')
    w = steps[up].get('with') or {}
    if w.get('if-no-files-found') != 'error': v.append('upload does not fail on missing files')
    paths = str(w.get('path') or '').split()
    for p in ('site', 'rollback-site', 'release-manifest.json'):
        if p not in paths: v.append(f'upload misses {p}')
    if 'github.sha' not in str(w.get('name') or '') or 'run_attempt' not in str(w.get('name') or ''): v.append('artifact name lacks source SHA and attempt')
    if (steps[prep].get('env') or {}).get('YALLA_BOOTSTRAP_POLICY', '').replace(' ', '') != '${{vars.YALLA_BOOTSTRAP_POLICY}}':
        v.append('bootstrap policy is not the owner repository variable')
    if not any('release.json' in (s.get('run') or '') and 'GITHUB_SHA' in (s.get('run') or '') for s in steps[pub + 1:]):
        v.append('no confirmation that the published release is this commit')
    if (P.get('concurrency') or {}).get('cancel-in-progress') is not False: v.append('publishes may be cancelled half way')
    return v

def rollback_rules(text):
    v = []; R = load(text)
    if not R: return ['rollback.yml missing']
    trig = R.get('on') or {}
    if set(trig) != {'workflow_dispatch'}: v.append(f'rollback triggers {sorted(trig)} (manual only)')
    jobs = R.get('jobs') or {}
    if len(jobs) != 1: return v + ['rollback must be one job']
    j = next(iter(jobs.values())); steps = j.get('steps') or []
    env = j.get('environment'); env = env.get('name') if isinstance(env, dict) else env
    if env != 'production': v.append('rollback not gated by production')
    if "github.ref == 'refs/heads/main'" not in str(j.get('if') or ''): v.append('rollback not main only')
    ver = next((i for i, s in enumerate(steps) if 'tools/release/verify.mjs rollback' in (s.get('run') or '')), None)
    pub = next((i for i, s in enumerate(steps) if 'actions-gh-pages' in (s.get('uses') or '')), None)
    if ver is None or pub is None or ver > pub: v.append('rollback publishes without verifying first')
    if pub is not None and (steps[pub].get('with') or {}).get('publish_dir') != './artifact/rollback-site': v.append('rollback publishes something other than the verified pair')
    if any(s.get('continue-on-error') or s.get('if') for s in steps): v.append('a rollback step is conditional or continues on error')
    return v

print('== Part A: workflows ==')
pages = read('.github/workflows/pages.yml'); test_t = read('.github/workflows/test.yml'); db_t = read('.github/workflows/db-tests.yml')
rb = read('.github/workflows/rollback.yml')
wf = sorted(p.name for p in (ROOT / '.github/workflows').glob('*.yml')) if not REF else \
    subprocess.run(['git', 'ls-tree', '--name-only', f'{REF}:.github/workflows'], cwd=ROOT, capture_output=True, text=True).stdout.split()
pub_files = [f for f in wf if re.search(r'actions-gh-pages|deploy-pages|push.*gh-pages', read('.github/workflows/' + f))]
check(sorted(pub_files) == ['pages.yml', 'rollback.yml'], f'only pages.yml and rollback.yml publish (found {pub_files})')
vp = pages_rules(pages, test_t, db_t)
check(not vp, 'pages.yml release rules hold' + ('' if not vp else ': ' + '; '.join(vp)))
vr = rollback_rules(rb)
check(not vr, 'rollback.yml rules hold' + ('' if not vr else ': ' + '; '.join(vr)))

MUT = [
    ('condition uses || (one suite enough)', lambda s: s.replace("== 'success' && needs.database-tests", "== 'success' || needs.database-tests")),
    ('condition drops main', lambda s: s.replace("github.ref == 'refs/heads/main' && ", '')),
    ('condition always()', lambda s: s.replace("if: ${{ github.ref", "if: ${{ always() && github.ref").replace("&& needs.browser-tests.result == 'success' && needs.database-tests.result == 'success' }}", '}}')),
    ('condition skipped counts as pass', lambda s: s.replace("needs.database-tests.result == 'success' }}", "needs.database-tests.result != 'failure' }}").replace("if: ${{ github.ref", "if: ${{ !cancelled() && github.ref")),
    ('needs only the browser suite', lambda s: s.replace('needs: [browser-tests, database-tests]', 'needs: [browser-tests]')),
    ('no production environment', lambda s: s.replace('    environment: production   # owner approval gate (required reviewers on the environment)\n', '')),
    ('upload warns instead of failing', lambda s: s.replace('if-no-files-found: error', 'if-no-files-found: warn')),
    ('upload not gated', lambda s: s.replace("        if: steps.prep.outputs.publish == 'true'\n        uses: actions/upload-artifact", '        uses: actions/upload-artifact')),
    ('publish not gated', lambda s: s.replace("        if: steps.prep.outputs.publish == 'true'\n        uses: peaceiris", '        uses: peaceiris')),
    ('prepare errors ignored', lambda s: s.replace('run: bash tools/release/prepare.sh', 'run: bash tools/release/prepare.sh || true')),
    ('prepare replaced by echo', lambda s: s.replace('run: bash tools/release/prepare.sh', 'run: echo "publish=true" >> "$GITHUB_OUTPUT"')),
    ('upload continues on error', lambda s: s.replace('          overwrite: false\n', '          overwrite: false\n        continue-on-error: true\n')),
    ('manifest not uploaded', lambda s: s.replace('            release-manifest.json\n', '')),
    ('publish before upload', lambda s: (lambda a, b: s.replace(a, '@@').replace(b, a).replace('@@', b))(
        s[s.index('      - name: Keep the release'):s.index('      - name: Publish to the gh-pages')],
        s[s.index('      - name: Publish to the gh-pages'):s.index('      - name: Confirm the published')])),
    ('extra trigger (schedule)', lambda s: s.replace('  workflow_dispatch:\n', "  workflow_dispatch:\n  schedule:\n    - cron: '0 3 * * *'\n", 1)),
    ('no post-publish confirmation', lambda s: s[:s.index('      - name: Confirm the published')]),
    ('bootstrap forced on', lambda s: s.replace('${{ vars.YALLA_BOOTSTRAP_POLICY }}', 'approved-first-release')),
    ('checkout of the branch head', lambda s: s.replace('          ref: ${{ github.sha }}\n', '')),
]
if pages and not vp:
    for name, f in MUT:
        m = f(pages)
        check(m != pages and bool(pages_rules(m, test_t, db_t)), f'mutation rejected: {name}')
    check(bool(pages_rules(pages, test_t, db_t.replace('workflow_call:', 'x_call:'))), 'mutation rejected: db-tests.yml not callable')
RMUT = [('rollback on push', lambda s: s.replace('on:\n  workflow_dispatch:', 'on:\n  push:\n    branches: [main]\n  workflow_dispatch:')),
        ('rollback without environment', lambda s: s.replace('    environment: production\n', '')),
        ('rollback without verification', lambda s: s.replace('node tools/release/verify.mjs rollback', 'echo')),
        ('rollback on any branch', lambda s: s.replace("    if: ${{ github.ref == 'refs/heads/main' }}\n", ''))]
if rb and not vr:
    for name, f in RMUT:
        m = f(rb); check(m != rb and bool(rollback_rules(m)), f'mutation rejected: {name}')

print('== Part B: prepare.sh / verify.mjs behaviour (local throw-away repos) ==')
TMP = pathlib.Path(tempfile.mkdtemp(prefix='relgate-'))
def sh(cmd, cwd, env=None, check_=True):
    r = subprocess.run(cmd, cwd=cwd, shell=True, capture_output=True, text=True, env={**os.environ, **(env or {})})
    if check_ and r.returncode: raise RuntimeError(f'{cmd}: {r.stderr}')
    return r
def tools_tree(dst):
    if REF:
        sh(f'git archive {REF} tools sw.js | tar -x -C {dst}', ROOT, check_=False)
    else:
        shutil.copytree(ROOT / 'tools', dst / 'tools'); shutil.copy(ROOT / 'sw.js', dst / 'sw.js')
def fake_app(d, entry, version, worker_src=None):
    d.mkdir(parents=True, exist_ok=True)
    (d / 'index.html').write_text(f'<!doctype html><script type="module" src="./{entry}"></script>')
    (d / entry).write_text(f'console.log("{entry}")')
    (d / 'sw.js').write_text(worker_src or f"const VERSION = '{version}';\nconst SHELL = ['./', '{entry}'];\n")
GIT = 'git -c user.email=t@t -c user.name=t -c init.defaultBranch=main'
def scenario(name, gh_pages='app', bootstrap=None, origin_bad=False, fake_git=None, move_main=False, live_release=False, empty_site=False, script=None):
    base = TMP / name; base.mkdir()
    origin = base / 'origin.git'; work = base / 'work'; work.mkdir()
    sh(f'{GIT} init -q --bare {origin}', base)
    tools_tree(work); sh(f'{GIT} init -q && {GIT} add -A && {GIT} commit -qm src', work)
    sh(f'git remote add origin {origin} && git push -q origin HEAD:main', work)
    head = sh('git rev-parse HEAD', work).stdout.strip()
    if gh_pages:
        gp = base / 'gp'; gp.mkdir()
        if gh_pages == 'app': fake_app(gp, 'index-OLD83a.js', 'yalla-v83')
        elif gh_pages == 'broken':
            fake_app(gp, 'index-OLD83a.js', 'yalla-v83'); (gp / 'index-OLD83a.js').unlink()
        if live_release: (gp / 'release.json').write_text(json.dumps({'schema': 1, 'source_sha': head}))
        sh(f'{GIT} init -q && {GIT} add -A && {GIT} commit -qm pages && git push -q {origin} HEAD:gh-pages', gp)
    if move_main:
        o2 = base / 'other'; sh(f'git clone -q {origin} {o2}', base)
        sh(f'{GIT} commit -q --allow-empty -m later && git push -q origin HEAD:main', o2)
    if origin_bad: sh(f'git remote set-url origin {base}/missing.git', work)
    if not empty_site: fake_app(work / 'site', 'index-NEW85b.js', 'yalla-v85')
    env = {'GITHUB_SHA': head, 'GITHUB_RUN_ID': '424242', 'GITHUB_RUN_ATTEMPT': '1', 'GITHUB_REPOSITORY': 'local/yalla',
           'GITHUB_OUTPUT': str(base / 'out.txt'), 'PREV': str(base / 'prev'), 'YALLA_BOOTSTRAP_POLICY': bootstrap or ''}
    if fake_git:
        fb = base / 'bin'; fb.mkdir(); real = shutil.which('git')
        (fb / 'git').write_text(f'#!/bin/bash\n{fake_git}\nexec {real} "$@"\n'); (fb / 'git').chmod(0o755)
        env['PATH'] = f'{fb}:{os.environ["PATH"]}'
    if script: (base / 'step.sh').write_text(script)
    r = sh(f'bash -e {base / "step.sh"}' if script else 'bash tools/release/prepare.sh', work, env, check_=False)
    out = (base / 'out.txt').read_text() if (base / 'out.txt').exists() else ''
    return r, out, work, head
def blocked(r, why):
    return r.returncode != 0 and 'RELEASE BLOCKED' in r.stderr and why in r.stderr

if not (ROOT / 'tools/release/prepare.sh').exists() or (REF and sh(f'git cat-file -e {REF}:tools/release/prepare.sh', ROOT, check_=False).returncode):
    check(False, 'tools/release/prepare.sh exists (release prerequisite script)')
    # behaviour of the release step that the candidate under test actually has (GitHub runs it with bash -e)
    old = next((st.get('run') for st in ((load(pages).get('jobs') or {}).get('deploy') or {}).get('steps') or [] if 'rollback' in (st.get('name') or '').lower()), None)
    if old:
        for nm, kw in (('old-transport-error', {'origin_bad': True}), ('old-absent', {'gh_pages': None}), ('old-invalid-pair', {'gh_pages': 'broken'}),
                       ('old-fetch-error', {'fake_git': 'case "$*" in *gh-pages*) echo "fatal: 403" >&2; exit 128;; esac'})):
            r, *_ = scenario(nm, script=old, **kw)
            check(r.returncode != 0, f'{nm}: the release step blocks the release (exit {r.returncode}; output: {(r.stdout + r.stderr).strip()[-120:]!r})')
else:
    r, out, work, head = scenario('paired')
    m = json.loads((work / 'release-manifest.json').read_text()) if (work / 'release-manifest.json').exists() else {}
    check(r.returncode == 0 and 'publish=true' in out and 'mode=paired' in out, f'paired release prepared (exit {r.returncode}) {r.stderr.strip()[-200:]}')
    check(m.get('source_sha') == head and m.get('run_id') == '424242' and m.get('run_attempt') == '1' and len(m.get('previous', {}).get('gh_pages_commit', '')) == 40,
          'manifest records source SHA, run id/attempt and the previous gh-pages commit')
    rbv = (m.get('rollback') or {}).get('worker_version', '')
    check(re.fullmatch(r'yalla-v85-rb-[0-9a-f]{12}', rbv) is not None and m['rollback'].get('entry') == 'index-OLD83a.js', f'rollback pair = previous app (index-OLD83a.js) + current worker policy ({rbv})')
    check((work / 'site/release.json').exists() and json.loads((work / 'site/release.json').read_text()).get('source_sha') == head, 'the published site carries its release.json')
    check(all((m.get(k) or {}).get('digest') for k in ('site', 'rollback')), 'site and rollback digests recorded')

    r, out, *_ = scenario('absent-no-policy', gh_pages=None)
    check(blocked(r, 'no owner-approved bootstrap policy') and 'publish=' not in out, 'absent previous release without the bootstrap policy: blocked')
    r, out, work, _ = scenario('absent-policy', gh_pages=None, bootstrap='approved-first-release')
    mb = json.loads((work / 'release-manifest.json').read_text()) if (work / 'release-manifest.json').exists() else {}
    check(r.returncode == 0 and 'mode=bootstrap' in out and mb.get('rollback', {}).get('bootstrap') is True and (work / 'rollback-site/BOOTSTRAP.txt').exists(),
          'genuinely new site with the owner-approved bootstrap policy: explicit bootstrap release, recorded')
    r, out, *_ = scenario('absent-wrong-policy', gh_pages=None, bootstrap='yes')
    check(blocked(r, 'bootstrap policy'), 'any other bootstrap value: blocked')
    r, out, *_ = scenario('transport-error', origin_bad=True)
    check(r.returncode != 0 and 'RELEASE BLOCKED' in r.stderr and 'publish=' not in out, 'unreachable remote (transport error): blocked')
    r, out, *_ = scenario('lsremote-auth', fake_git='if [ "$1" = ls-remote ]; then echo "fatal: Authentication failed" >&2; exit 128; fi')
    check(blocked(r, 'could not query the previous release (git ls-remote exit 128)'), 'ls-remote auth failure: blocked (not treated as "no previous release")')
    r, out, *_ = scenario('fetch-error', fake_git='case "$*" in *gh-pages:refs/remotes*) echo "fatal: unable to access: 403" >&2; exit 128;; esac')
    check(blocked(r, 'exists but could not be fetched'), 'gh-pages listed but fetch fails: blocked')
    r, out, *_ = scenario('stale', move_main=True)
    check(blocked(r, 'stale run'), 'stale rerun (main moved on): blocked')
    r, out, *_ = scenario('invalid-pair', gh_pages='broken')
    check(blocked(r, 'rollback pair could not be built'), 'invalid previous app (entry bundle missing): blocked')
    r, out, work, _ = scenario('already-live', live_release=True)
    check(r.returncode == 0 and 'publish=false' in out and not (work / 'release-manifest.json').exists(), 'rerun after a successful publish: deterministic no-op')
    r, out, *_ = scenario('empty-site', empty_site=True)
    check(blocked(r, 'built site missing'), 'empty site (nothing to upload): blocked')

    # verify.mjs on its own
    V = lambda args, cwd: sh(f'node tools/release/verify.mjs {args}', cwd, check_=False)
    r, out, work, head = scenario('verify')
    art = work / 'art'; art.mkdir(); shutil.copytree(work / 'rollback-site', art / 'rollback-site'); shutil.copy(work / 'release-manifest.json', art)
    live = work / 'live'; live.mkdir(); (live / 'release.json').write_text(json.dumps({'source_sha': head}))
    t = V(f'rollback --artifact {art} --source {head} --live {live}', work)
    rel = json.loads((art / 'rollback-site/release.json').read_text()) if (art / 'rollback-site/release.json').exists() else {}
    check(t.returncode == 0 and rel.get('rollback_of') == head, f'rollback verification passes for the live release {t.stderr.strip()}')
    (art / 'rollback-site/release.json').unlink()
    check(V(f'rollback --artifact {art} --source {"0"*40} --live {live}', work).returncode != 0, 'rollback refused for another source SHA')
    (live / 'release.json').write_text(json.dumps({'source_sha': 'f' * 40}))
    check(V(f'rollback --artifact {art} --source {head} --live {live}', work).returncode != 0, 'rollback refused when the live site is another release')
    (live / 'release.json').write_text(json.dumps({'source_sha': head, 'rollback_of': 'x'}))
    check(V(f'rollback --artifact {art} --source {head} --live {live}', work).returncode != 0, 'rollback refused when the live site is already a rollback')
    (live / 'release.json').write_text(json.dumps({'source_sha': head}))
    (art / 'rollback-site/index-OLD83a.js').write_text('tampered')
    check(V(f'rollback --artifact {art} --source {head} --live {live}', work).returncode != 0, 'rollback refused when its files changed since recording')
    sw = (work / 'rollback-site/sw.js').read_text()
    bad = work / 'badrb'; shutil.copytree(work / 'rollback-site', bad); (bad / 'sw.js').write_text(sw.replace('const KEEP = 2', 'const KEEP = 99'))
    check(V(f'manifest --site site --rollback {bad} --mode paired --prev {work.parent / "prev"} --prev-commit x --out /dev/null', work).returncode != 0,
          'a rollback worker not built from the current worker policy is an invalid pair')
    (bad / 'sw.js').write_text(sw.replace('-rb-', '-xx-'))
    check(V(f'manifest --site site --rollback {bad} --mode paired --prev {work.parent / "prev"} --prev-commit x --out /dev/null', work).returncode != 0,
          'a non-rollback worker in the pair is invalid')
    check(V(f'manifest --site {work / "rollback-site"} --rollback {work / "rollback-site"} --mode paired --prev {work.parent / "prev"} --prev-commit x --out /dev/null', work).returncode != 0,
          'a rollback worker cannot be released as a new release')
    r, out, work, head = scenario('verify-bootstrap', gh_pages=None, bootstrap='approved-first-release')
    art = work / 'art'; art.mkdir(); shutil.copytree(work / 'rollback-site', art / 'rollback-site'); shutil.copy(work / 'release-manifest.json', art)
    live = work / 'live'; live.mkdir(); (live / 'release.json').write_text(json.dumps({'source_sha': head}))
    t = V(f'rollback --artifact {art} --source {head} --live {live}', work)
    check(t.returncode != 0 and 'bootstrap' in t.stderr, 'bootstrap release: no artifact rollback (source-revert path)')

shutil.rmtree(TMP, ignore_errors=True)
print(f'\n{len(PASSES)} passed, {len(FAILS)} failed')
if FAILS: sys.exit(1)
print('ALL RELEASE GATE CHECKS PASSED')
