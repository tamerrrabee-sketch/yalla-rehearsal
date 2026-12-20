"""Sprint 5-6 release prerequisite: behaviour, not just names in YAML. Nothing here runs a workflow, pushes or publishes.

Part A (structure + logic of the workflows):
  - only pages.yml (push/dispatch) and rollback.yml (manual) deploy, and only with actions/deploy-pages (no branch push,
    no contents: write anywhere);
  - the build job's `if:` is EVALUATED for every ref x browser result x database result: true only for main+success+success;
    deploy needs build, runs only when build succeeded and said publish=true, on main;
  - build: exact SHA checked out and verified, tools/release/prepare.sh, release artifact with hidden files and
    if-no-files-found: error, gated by the prepare result;
  - deploy and rollback: environment production, pages/id-token permissions; order download -> verify (artifact
    identity; still-previous + stale guard / served identity) -> upload-pages-artifact of exactly the verified tree ->
    deploy-pages -> public read-back of every file and release.json from the deployment URL; nothing conditional or
    continue-on-error after the gate;
  each rule is proven to bite by mutated texts.
Part B (behaviour of prepare.sh and verify.mjs against throw-away git repositories and a loopback web server that
plays the public site): served-vs-branch identity, served release records, already-live, bootstrap, transport and auth
errors, stale runs, invalid pairs, hidden files and .git, artifact identity (repository/source/run/attempt), the
recorded worker policy, public read-back after a deploy and after a branch-only write, and the full rollback contract.
Fail-before: REF=<commit> takes .github/workflows and tools/ from that commit.
"""
import http.server, itertools, json, os, pathlib, re, shutil, socketserver, subprocess, sys, tempfile, threading, time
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
    try: d = yaml.safe_load(text) or {}
    except Exception: return {}
    if not isinstance(d, dict): return {}
    d['on'] = d.get('on', d.get(True, {}))
    if isinstance(d['on'], str): d['on'] = {d['on']: None}
    if isinstance(d['on'], list): d['on'] = {k: None for k in d['on']}
    return d

def evaluate(expr, ctx):
    e = str(expr).strip()
    if e.startswith('${{') and e.endswith('}}'): e = e[3:-2]
    strings = []
    e = re.sub(r"'[^']*'", lambda m: strings.append(m.group(0)) or f'__S{len(strings)-1}__', e)
    def var(m):
        n = m.group(0)
        if n.startswith('__S'): return n
        if n in ('true', 'false', 'null'): return {'true': 'True', 'false': 'False', 'null': 'None'}[n]
        return repr(ctx.get(n, ''))
    e = re.sub(r'[A-Za-z_][A-Za-z0-9_.\-]*(?:\([^)]*\))?', var, e)
    e = e.replace('&&', ' and ').replace('||', ' or ').replace('!=', ' __NE__ ').replace('!', ' not ').replace(' __NE__ ', ' != ')
    for i, s in enumerate(strings): e = e.replace(f'__S{i}__', s)
    return bool(eval(e, {'__builtins__': {}}, {}))
RESULTS = ['success', 'failure', 'skipped', 'cancelled']
REFS = ['refs/heads/main', 'refs/heads/review/yalla-repair-sprint', 'refs/tags/v85', 'refs/pull/9/merge']
STATUS_FN = re.compile(r'\b(always|failure|cancelled)\(\)')
uses = lambda s: s.get('uses') or ''
run = lambda s: s.get('run') or ''
def env_name(j):
    e = j.get('environment'); return e.get('name') if isinstance(e, dict) else e
def idx(steps, pred, start=0):
    return next((i for i, s in enumerate(steps) if i >= start and pred(s)), None)

def deploy_tail(steps, tree, v, label, identity_cmd):
    """the steps after the gate: download -> verify -> upload-pages-artifact(tree) -> deploy-pages -> read-back"""
    dl = idx(steps, lambda s: 'actions/download-artifact' in uses(s))
    ver = idx(steps, lambda s: identity_cmd in run(s))
    up = idx(steps, lambda s: 'actions/upload-pages-artifact' in uses(s))
    dp = idx(steps, lambda s: 'actions/deploy-pages' in uses(s))
    rb = idx(steps, lambda s: 'verify.mjs check-served' in run(s))
    if None in (dl, ver, up, dp, rb) or not dl < ver < up < dp < rb:
        v.append(f'{label}: order download<verify<upload-pages<deploy-pages<read-back broken ({dl},{ver},{up},{dp},{rb})'); return
    if (steps[up].get('with') or {}).get('path') != tree: v.append(f'{label}: Pages artifact is not exactly the verified tree {tree}')
    an = str((steps[up].get('with') or {}).get('name') or ''); dn = str((steps[dp].get('with') or {}).get('artifact_name') or '')
    if 'github.run_attempt' not in an or an != dn: v.append(f'{label}: the Pages artifact is not attempt-scoped and selected by the same name in deploy-pages ({an!r} vs {dn!r})')
    did = steps[dp].get('id')
    r = run(steps[rb])
    if not did or f'steps.{did}.outputs.page_url' not in r or '--identity yes' not in r or f'--dir {tree}' not in r or '--tries' not in r:
        v.append(f'{label}: read-back does not check every file and release.json at the deployment URL')
    if any(s.get('continue-on-error') or s.get('if') for s in steps): v.append(f'{label}: a step is conditional or continues on error')

def pages_rules(text, test_text, db_text):
    v = []
    if 'peaceiris' in text or 'git push' in text: v.append('a branch push is used to publish')
    P = load(text); jobs = P.get('jobs') or {}; trig = P.get('on') or {}
    if set(trig) - {'push', 'workflow_dispatch'}: v.append(f'unexpected publish triggers {sorted(trig)}')
    if ((trig.get('push') or {}) if isinstance(trig.get('push'), dict) else {}).get('branches') != ['main']: v.append('push trigger is not main only')
    for t, name in ((test_text, 'test.yml'), (db_text, 'db-tests.yml')):
        if 'workflow_call' not in (load(t).get('on') or {}): v.append(f'{name} is not callable')
    suite = {n for n, j in jobs.items() if uses(j).endswith('test.yml')}; dbs = {n for n, j in jobs.items() if uses(j).endswith('db-tests.yml')}
    deployers = [n for n, j in jobs.items() if any('deploy-pages' in uses(s) or 'actions-gh-pages' in uses(s) for s in (j.get('steps') or []))]
    if deployers != ['deploy']: v.append(f'deploying jobs {deployers} (expected only deploy)'); return v
    b, d = jobs.get('build') or {}, jobs['deploy']
    nb = b.get('needs') or []; nb = [nb] if isinstance(nb, str) else nb
    if not (suite & set(nb)) or not (dbs & set(nb)): v.append('build does not need both suites')
    cond = str(b.get('if') or 'true'); bad = []
    for ref, br, dr in itertools.product(REFS, RESULTS, RESULTS):
        ctx = {'github.ref': ref}
        for n in suite: ctx[f'needs.{n}.result'] = br
        for n in dbs: ctx[f'needs.{n}.result'] = dr
        try: val = evaluate(cond, ctx)
        except Exception as ex: v.append(f'build if: not evaluable ({ex})'); break
        if not STATUS_FN.search(cond) and (br != 'success' or dr != 'success'): val = False
        if val != (ref == 'refs/heads/main' and br == 'success' and dr == 'success'): bad.append((ref, br, dr, val))
    if bad: v.append(f'build condition wrong for {len(bad)} cases, e.g. {bad[0]}')
    nd = d.get('needs') or []; nd = [nd] if isinstance(nd, str) else nd
    if nd != ['build']: v.append('deploy does not need build')
    dcond = str(d.get('if') or 'true'); bad = []
    for ref, res, pub in itertools.product(REFS, RESULTS, ['true', 'false', '']):
        try: val = evaluate(dcond, {'github.ref': ref, 'needs.build.result': res, 'needs.build.outputs.publish': pub})
        except Exception as ex: v.append(f'deploy if: not evaluable ({ex})'); break
        if not STATUS_FN.search(dcond) and res != 'success': val = False
        if val != (ref == 'refs/heads/main' and res == 'success' and pub == 'true'): bad.append((ref, res, pub, val))
    if bad: v.append(f'deploy condition wrong for {len(bad)} cases, e.g. {bad[0]}')
    if env_name(d) != 'production': v.append('deploy is not gated by the production environment (owner approval)')
    perms = d.get('permissions') or {}
    if perms.get('pages') != 'write' or perms.get('id-token') != 'write' or perms.get('contents') not in ('read', None): v.append('deploy permissions are not pages/id-token write with read-only contents')
    for n, j in jobs.items():
        if (j.get('permissions') or {}).get('contents') == 'write': v.append(f'{n} can write repository contents')
    bs = b.get('steps') or []
    if any(s.get('continue-on-error') for s in bs) or b.get('continue-on-error'): v.append('a build step continues on error')
    co = idx(bs, lambda s: 'actions/checkout' in uses(s))
    if co is None or (bs[co].get('with') or {}).get('ref') != '${{ github.sha }}': v.append('build does not check out github.sha')
    if idx(bs, lambda s: 'git rev-parse HEAD' in run(s) and 'github.sha' in run(s)) is None: v.append('tested SHA not verified')
    build = idx(bs, lambda s: 'npm run build' in run(s))
    prep = idx(bs, lambda s: re.fullmatch(r'bash tools/release/prepare\.sh', run(s).strip()) is not None)
    up = idx(bs, lambda s: 'actions/upload-artifact' in uses(s))
    if None in (build, prep, up) or not build < prep < up: v.append(f'build order build<prepare<upload broken ({build},{prep},{up})'); return v
    if any('nojekyll' in run(s) for s in bs): v.append('the site gets a hidden file that Pages does not serve')
    pid = bs[prep].get('id'); gate = f"steps.{pid}.outputs.publish == 'true'"
    if (bs[up].get('if') or '').strip() not in (gate, '${{ ' + gate + ' }}'): v.append('upload is not gated by the prepare result')
    if str((b.get('outputs') or {}).get('publish', '')).replace(' ', '') != '${{steps.%s.outputs.publish}}' % pid: v.append('build does not hand the prepare result to deploy')
    w = bs[up].get('with') or {}
    if w.get('if-no-files-found') != 'error': v.append('upload does not fail on missing files')
    if w.get('include-hidden-files') is not True: v.append('upload drops hidden files (artifact would differ from the verified tree)')
    for pth in ('site', 'rollback-site', 'release-manifest.json'):
        if pth not in str(w.get('path') or '').split(): v.append(f'upload misses {pth}')
    if 'github.sha' not in str(w.get('name') or '') or 'run_attempt' not in str(w.get('name') or ''): v.append('artifact name lacks source SHA and attempt')
    envp = bs[prep].get('env') or {}
    if str(envp.get('YALLA_BOOTSTRAP_POLICY', '')).replace(' ', '') != '${{vars.YALLA_BOOTSTRAP_POLICY}}': v.append('bootstrap policy is not the owner repository variable')
    ds = d.get('steps') or []
    dco = idx(ds, lambda s: 'actions/checkout' in uses(s))
    if dco is None or (ds[dco].get('with') or {}).get('ref') != '${{ github.sha }}': v.append('deploy does not use the tested SHA tools')
    stale = idx(ds, lambda s: 'refs/remotes/origin/main' in run(s) and 'github.sha' in run(s) and 'test ' in run(s))
    dl = idx(ds, lambda s: 'actions/download-artifact' in uses(s))
    if stale is None or dl is None or stale > dl: v.append('deploy does not re-check that main has not moved before deploying')
    if dl is not None:
        dw = ds[dl].get('with') or {}
        if 'github.sha' not in str(dw.get('name')) or 'github.run_attempt' not in str(dw.get('name')) or dw.get('run-id'): v.append('deploy does not download this run\'s own release artifact')
    ver = next((s for s in ds if 'verify.mjs artifact' in run(s)), None)
    if not ver or not all(x in run(ver) for x in ('--source "${{ github.sha }}"', '--run "${{ github.run_id }}"', '--attempt "${{ github.run_attempt }}"', '--repo "${{ github.repository }}"', 'verify.mjs still-previous')):
        v.append('deploy does not bind the artifact to this repository/source/run/attempt and the still-served previous release')
    deploy_tail(ds[(stale or 0):], 'rel/site', v, 'deploy', 'verify.mjs artifact')
    up2 = idx(ds, lambda s: 'actions/upload-pages-artifact' in uses(s)); dp2 = idx(ds, lambda s: 'actions/deploy-pages' in uses(s))
    late = [i for i, s_ in enumerate(ds) if up2 is not None and dp2 is not None and up2 < i < dp2 and 'refs/remotes/origin/main' in run(s_) and 'github.sha' in run(s_) and 'test ' in run(s_)]
    if not late: v.append('deploy does not re-check that main has not moved after packaging, right before deploy-pages')
    if (P.get('concurrency') or {}).get('cancel-in-progress') is not False: v.append('publishes may be cancelled half way')
    return v

def rollback_rules(text):
    v = []; R = load(text)
    if not R: return ['rollback.yml missing']
    if 'peaceiris' in text or 'git push' in text: v.append('rollback publishes by a branch push')
    if set(R.get('on') or {}) != {'workflow_dispatch'}: v.append(f'rollback triggers {sorted(R.get("on") or {})} (manual only)')
    jobs = R.get('jobs') or {}
    if len(jobs) != 1: return v + ['rollback must be one job']
    j = next(iter(jobs.values())); steps = j.get('steps') or []
    if env_name(j) != 'production': v.append('rollback not gated by production')
    if "github.ref == 'refs/heads/main'" not in str(j.get('if') or ''): v.append('rollback not main only')
    perms = j.get('permissions') or {}
    if perms.get('pages') != 'write' or perms.get('id-token') != 'write' or perms.get('contents') == 'write': v.append('rollback permissions wrong')
    ver = next((s for s in steps if 'verify.mjs rollback' in run(s)), None)
    if not ver or not all(x in run(ver) for x in ('--source "${{ inputs.source_sha }}"', '--run "${{ inputs.run_id }}"', '--attempt "${{ inputs.run_attempt }}"', '--repo "${{ github.repository }}"', '--url')):
        v.append('rollback does not bind the artifact to the requested repository/source/run/attempt and the served site')
    dl = next((s for s in steps if 'actions/download-artifact' in uses(s)), None)
    if not dl or (dl.get('with') or {}).get('run-id') != '${{ inputs.run_id }}': v.append('rollback does not download the requested run\'s artifact')
    deploy_tail(steps, 'rel/rollback-site', v, 'rollback', 'verify.mjs rollback')
    if (R.get('concurrency') or {}).get('group') != 'pages': v.append('rollback does not share the pages concurrency group')
    return v

print('== Part A: workflows ==')
pages = read('.github/workflows/pages.yml'); test_t = read('.github/workflows/test.yml'); db_t = read('.github/workflows/db-tests.yml'); rb = read('.github/workflows/rollback.yml')
wf = sorted(p.name for p in (ROOT / '.github/workflows').glob('*.yml')) if not REF else \
    subprocess.run(['git', 'ls-tree', '--name-only', f'{REF}:.github/workflows'], cwd=ROOT, capture_output=True, text=True).stdout.split()
pub_files = [f for f in wf if re.search(r'actions-gh-pages|deploy-pages|push.*gh-pages', read('.github/workflows/' + f))]
check(sorted(pub_files) == ['pages.yml', 'rollback.yml'], f'only pages.yml and rollback.yml publish (found {pub_files})')
vp = pages_rules(pages, test_t, db_t); check(not vp, 'pages.yml release rules hold' + ('' if not vp else ': ' + '; '.join(vp)))
vr = rollback_rules(rb); check(not vr, 'rollback.yml rules hold' + ('' if not vr else ': ' + '; '.join(vr)))
def swap(s, a, b):
    def block(t, start):
        i = t.index(start); j = t.find('\n      - ', i + 1); return t[i:j + 1] if j >= 0 else t[i:]
    A, B = block(s, a), block(s, b)
    return s.replace(A, '@@A@@').replace(B, A).replace('@@A@@', B)
MUT = [
    ('build condition uses ||', lambda s: s.replace("== 'success' && needs.database-tests", "== 'success' || needs.database-tests")),
    ('build condition drops main', lambda s: s.replace("${{ github.ref == 'refs/heads/main' && needs.browser-tests", "${{ needs.browser-tests")),
    ('build condition always()', lambda s: s.replace("if: ${{ github.ref == 'refs/heads/main' && needs.browser-tests.result == 'success' && needs.database-tests.result == 'success' }}", "if: ${{ always() && github.ref == 'refs/heads/main' }}")),
    ('skipped suite counts as pass', lambda s: s.replace("needs.database-tests.result == 'success' }}", "needs.database-tests.result != 'failure' }}").replace("if: ${{ github.ref == 'refs/heads/main' && needs.browser", "if: ${{ !cancelled() && github.ref == 'refs/heads/main' && needs.browser")),
    ('build needs only the browser suite', lambda s: s.replace('needs: [browser-tests, database-tests]', 'needs: [browser-tests]')),
    ('deploy ignores the prepare result', lambda s: s.replace(" && needs.build.outputs.publish == 'true' }}", " }}")),
    ('deploy runs after a failed build', lambda s: s.replace("${{ github.ref == 'refs/heads/main' && needs.build.result == 'success' && ", "${{ always() && github.ref == 'refs/heads/main' && ")),
    ('no production environment', lambda s: s.replace('      name: production   # owner approval gate (required reviewers on the environment)\n', '      name: github-pages\n')),
    ('branch push publisher', lambda s: s.replace('        uses: actions/deploy-pages@v4\n', '        uses: peaceiris/actions-gh-pages@v4\n        with:\n          github_token: ${{ secrets.GITHUB_TOKEN }}\n          publish_dir: rel/site\n', 1)),
    ('upload drops hidden files', lambda s: s.replace('          include-hidden-files: true\n', '')),
    ('upload warns instead of failing', lambda s: s.replace('if-no-files-found: error', 'if-no-files-found: warn')),
    ('upload not gated', lambda s: s.replace("        if: steps.prep.outputs.publish == 'true'\n        uses: actions/upload-artifact", '        uses: actions/upload-artifact')),
    ('prepare errors ignored', lambda s: s.replace('run: bash tools/release/prepare.sh', 'run: bash tools/release/prepare.sh || true')),
    ('prepare replaced by echo', lambda s: s.replace('run: bash tools/release/prepare.sh', 'run: echo "publish=true" >> "$GITHUB_OUTPUT"')),
    ('manifest not uploaded', lambda s: s.replace('            release-manifest.json\n', '')),
    ('.nojekyll added again', lambda s: s.replace('          cp -r web/dist/. site/', '          touch site/.nojekyll; cp -r web/dist/. site/')),
    ('no stale check before deploy', lambda s: s.replace('          test "$(git rev-parse refs/remotes/origin/main)" = "${{ github.sha }}"\n', '          true\n')),
    ('artifact not bound to run/attempt', lambda s: s.replace(' --run "${{ github.run_id }}" --attempt "${{ github.run_attempt }}"', '')),
    ('previous release not re-checked', lambda s: s.replace('          node tools/release/verify.mjs still-previous --dir rel --url "$U"\n', '')),
    ('deploys the unverified build', lambda s: s.replace('          path: rel/site\n', '          path: site\n')),
    ('deploy before verifying', lambda s: swap(s, '      - name: Verify the downloaded release', '      - name: Deploy to GitHub Pages')),
    ('no public read-back', lambda s: s[:s.index('      - name: Read the public site back')]),
    ('read-back without release.json', lambda s: s.replace('--dir rel/site --identity yes', '--dir rel/site')),
    ('read-back once only', lambda s: s.replace('--dir rel/site --identity yes --tries 30 --wait 20', '--dir rel/site --identity yes')),
    ('extra trigger (schedule)', lambda s: s.replace('  workflow_dispatch:\n', "  workflow_dispatch:\n  schedule:\n    - cron: '0 3 * * *'\n", 1)),
    ('bootstrap forced on', lambda s: s.replace('${{ vars.YALLA_BOOTSTRAP_POLICY }}', 'approved-first-release')),
    ('checkout of the branch head', lambda s: s.replace('          ref: ${{ github.sha }}\n          fetch-depth: 0\n', '          fetch-depth: 0\n')),
    ('contents write', lambda s: s.replace('      contents: read\n      pages: write', '      contents: write\n      pages: write')),
    ('no main re-check after packaging', lambda s: s.replace('      - name: Still the head of main right before deploying (sprint 8; after packaging)\n        run: |\n          git fetch --no-tags --depth=1 origin +refs/heads/main:refs/remotes/origin/main\n          test "$(git rev-parse refs/remotes/origin/main)" = "${{ github.sha }}"\n', '')),
    ('late main re-check moved before packaging', lambda s: swap(s, '      - name: Package exactly the verified site for Pages', '      - name: Still the head of main right before deploying')),
    ('stock Pages artifact name', lambda s: s.replace('          name: github-pages-${{ github.run_attempt }}   # sprint 8: attempt-scoped, so a full re-run never meets an earlier attempt\'s tar\n', '')),
    ('deploy-pages selects another artifact', lambda s: s.replace('          artifact_name: github-pages-${{ github.run_attempt }}\n', '          artifact_name: github-pages\n')),
    ('read-back continues on error', lambda s: s.replace('      - name: Read the public site back (every file and release.json)\n', '      - name: Read the public site back (every file and release.json)\n        continue-on-error: true\n')),
]
if pages and not vp:
    for name, f in MUT:
        try: m = f(pages)
        except Exception as ex: check(False, f'mutation {name} could not be applied ({ex})'); continue
        check(m != pages and bool(pages_rules(m, test_t, db_t)), f'mutation rejected: {name}')
    check(bool(pages_rules(pages, test_t, db_t.replace('workflow_call:', 'x_call:'))), 'mutation rejected: db-tests.yml not callable')
RMUT = [('rollback on push', lambda s: s.replace('on:\n  workflow_dispatch:', 'on:\n  push:\n    branches: [main]\n  workflow_dispatch:')),
        ('rollback without environment', lambda s: s.replace('      name: production\n', '      name: github-pages\n')),
        ('rollback without verification', lambda s: s.replace('node tools/release/verify.mjs rollback', 'echo')),
        ('rollback not bound to run/attempt', lambda s: s.replace(' --run "${{ inputs.run_id }}" --attempt "${{ inputs.run_attempt }}"', '')),
        ('rollback on any branch', lambda s: s.replace("    if: ${{ github.ref == 'refs/heads/main' }}\n", '')),
        ('rollback deploys another tree', lambda s: s.replace('          path: rel/rollback-site\n', '          path: rel/site\n')),
        ('rollback without read-back', lambda s: s[:s.index('      - name: Read the public site back')]),
        ('rollback Pages artifact not attempt-scoped', lambda s: s.replace('github-pages-rollback-${{ github.run_attempt }}', 'github-pages')),
        ('rollback by branch push', lambda s: s.replace('        uses: actions/deploy-pages@v4\n', '        uses: peaceiris/actions-gh-pages@v4\n'))]
if rb and not vr:
    for name, f in RMUT:
        m = f(rb); check(m != rb and bool(rollback_rules(m)), f'mutation rejected: {name}')

print('== Part B: prepare.sh / verify.mjs behaviour (throw-away repos, loopback site) ==')
TMP = pathlib.Path(tempfile.mkdtemp(prefix='relgate-'))
class Site:
    """the public site: serves a directory on loopback; hidden files are not served (like Pages)"""
    def __init__(self, d):
        self.dir = pathlib.Path(d); self.dir.mkdir(parents=True, exist_ok=True); self.after_get = {}
        site = self
        class H(http.server.SimpleHTTPRequestHandler):
            def __init__(s, *a, **k): super().__init__(*a, directory=str(site.dir), **k)
            def log_message(s, *a): pass
            def list_directory(s, path): s.send_error(404); return None   # Pages: a folder without index.html is 404
            def send_head(s):
                p = s.path.split('?')[0]
                if any(x.startswith('.') for x in p.split('/') if x): s.send_error(404); return None
                r = super().send_head()
                hook = site.after_get.pop(p.lstrip('/'), None)
                if hook: hook()   # e.g. change the file right after it was read
                return r
        self.srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H); self.srv.daemon_threads = True
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.url = f'http://127.0.0.1:{self.srv.server_address[1]}/'
    def publish(self, tree):   # a real deployment: replace what is served
        tmp = self.dir.with_name(self.dir.name + '.new'); shutil.rmtree(tmp, ignore_errors=True); shutil.copytree(tree, tmp)
        shutil.rmtree(self.dir); tmp.rename(self.dir)
    def close(self): self.srv.shutdown()
def sh(cmd, cwd, env=None, check_=True):
    r = subprocess.run(cmd, cwd=cwd, shell=True, capture_output=True, text=True, env={**os.environ, **(env or {})})
    if check_ and r.returncode: raise RuntimeError(f'{cmd}: {r.stderr}')
    return r
def tools_tree(dst):
    if REF: sh(f'git archive {REF} tools sw.js | tar -x -C {dst}', ROOT, check_=False)
    else: shutil.copytree(ROOT / 'tools', dst / 'tools'); shutil.copy(ROOT / 'sw.js', dst / 'sw.js')
def fake_app(d, entry, version):
    d = pathlib.Path(d); d.mkdir(parents=True, exist_ok=True)
    (d / 'index.html').write_text(f'<!doctype html><script type="module" src="./{entry}"></script>')
    (d / entry).write_text(f'console.log("{entry}")')
    (d / 'sw.js').write_text(f"const VERSION = '{version}';\nconst SHELL = ['./', '{entry}'];\n")
    (d / 'photos').mkdir(exist_ok=True); (d / 'photos' / 'giza.webp').write_bytes(b'RIFF' + version.encode())
    return d
GIT = 'git -c user.email=t@t -c user.name=t -c init.defaultBranch=main'
V = lambda args, cwd: sh(f'node tools/release/verify.mjs {args}', cwd, check_=False)
def repo(name, branch_tree=None, move_main=False, origin_bad=False):
    base = TMP / name; base.mkdir(); origin = base / 'origin.git'; work = base / 'work'; work.mkdir()
    sh(f'{GIT} init -q --bare {origin}', base); tools_tree(work); sh(f'{GIT} init -q && {GIT} add -A && {GIT} commit -qm src', work)
    sh(f'git remote add origin {origin} && git push -q origin HEAD:main', work); head = sh('git rev-parse HEAD', work).stdout.strip()
    if branch_tree is not None:
        gp = base / 'gp'; shutil.copytree(branch_tree, gp); sh(f'{GIT} init -q && {GIT} add -A && {GIT} commit -qm pages && git push -q {origin} HEAD:gh-pages', gp)
    if move_main:
        o2 = base / 'other'; sh(f'git clone -q {origin} {o2}', base); sh(f'{GIT} commit -q --allow-empty -m later && git push -q origin HEAD:main', o2)
    if origin_bad: sh(f'git remote set-url origin {base}/missing.git', work)
    fake_app(work / 'site', 'index-NEW85b.js', 'yalla-v85')
    return base, work, head
def prepare(base, work, head, url, bootstrap='', fake_git=None, run_id='424242', attempt='1'):
    for p in ('release-manifest.json',):
        if (work / p).exists(): (work / p).unlink()
    if (base / 'out.txt').exists(): (base / 'out.txt').unlink()
    if (work / 'site' / 'release.json').exists(): (work / 'site' / 'release.json').unlink()
    w = base / f'w{time.time_ns()}'; w.mkdir()
    env = {'GITHUB_SHA': head, 'GITHUB_RUN_ID': run_id, 'GITHUB_RUN_ATTEMPT': attempt, 'GITHUB_REPOSITORY': 'local/yalla', 'PAGES_URL': url,
           'GITHUB_OUTPUT': str(base / 'out.txt'), 'WORK': str(w), 'YALLA_BOOTSTRAP_POLICY': bootstrap}
    if fake_git:
        fb = base / 'bin'; fb.mkdir(exist_ok=True); real = shutil.which('git')
        (fb / 'git').write_text(f'#!/bin/bash\n{fake_git}\nexec {real} "$@"\n'); (fb / 'git').chmod(0o755); env['PATH'] = f'{fb}:{os.environ["PATH"]}'
    r = sh('bash tools/release/prepare.sh', work, env, check_=False)
    out = (base / 'out.txt').read_text() if (base / 'out.txt').exists() else ''
    return r, out
def blocked(r, why): return r.returncode != 0 and 'RELEASE BLOCKED' in r.stderr and why in r.stderr
def artifact(work, dst, drop_hidden=False):
    """what upload-artifact (include-hidden-files: true unless drop_hidden) + download-artifact give back"""
    dst = pathlib.Path(dst); shutil.rmtree(dst, ignore_errors=True); dst.mkdir()
    ign = shutil.ignore_patterns('.*') if drop_hidden else shutil.ignore_patterns('.git')
    for t in ('site', 'rollback-site'): shutil.copytree(work / t, dst / t, ignore=ign)
    shutil.copy(work / 'release-manifest.json', dst); return dst
IDARGS = lambda head, run_='424242', att='1', repo_='local/yalla': f'--source {head} --run {run_} --attempt {att} --repo {repo_}'
def clone(src, dst):
    shutil.rmtree(dst, ignore_errors=True); shutil.copytree(src, dst); return pathlib.Path(dst)
def digest_of(files): import hashlib; return hashlib.sha256(''.join(f'{k}:{files[k]}\n' for k in sorted(files)).encode()).hexdigest()
def forge(tree, dst, change=None, **fields):
    """an internally consistent served release: optionally change a file, then rewrite release.json's file list/digest"""
    import hashlib
    dst = clone(tree, dst)
    if change: (dst / change).write_bytes(b'different content')
    rec = json.loads((dst / 'release.json').read_text())
    files = {q.relative_to(dst).as_posix(): hashlib.sha256(q.read_bytes()).hexdigest() for q in sorted(dst.rglob('*')) if q.is_file() and q.name != 'release.json'}
    rec['site']['files'] = files; rec['site']['digest'] = digest_of(files); rec.update(fields)
    (dst / 'release.json').write_text(json.dumps(rec)); return dst
def jload(p):
    p = pathlib.Path(p); return json.loads(p.read_text()) if p.exists() else {}

v83 = fake_app(TMP / 'v83', 'index-OLD83a.js', 'yalla-v83'); (v83 / '.nojekyll').write_text('')
v82 = fake_app(TMP / 'v82', 'index-OLD82a.js', 'yalla-v82'); (v82 / '.nojekyll').write_text('')
v83_served = TMP / 'v83s'; shutil.copytree(v83, v83_served, ignore=shutil.ignore_patterns('.*'))
new_tools = 'fetch-served' in read('tools/release/verify.mjs')
if not new_tools:
    check(False, 'tools/release/verify.mjs verifies the SERVED release (fetch-served / check-served / still-previous)')
    # behaviour of the candidate under test on the defects the retest found
    pub = Site(TMP / 'pub-old'); pub.publish(v83_served)
    base, work, head = repo('old-branch-vs-served', branch_tree=v82)
    env = {'GITHUB_SHA': head, 'GITHUB_RUN_ID': '424242', 'GITHUB_RUN_ATTEMPT': '1', 'GITHUB_REPOSITORY': 'local/yalla', 'GITHUB_OUTPUT': str(base / 'out.txt'), 'PREV': str(base / 'prev')}
    r = sh('bash tools/release/prepare.sh', work, env, check_=False)
    m = jload(work / 'release-manifest.json')
    check(r.returncode != 0, f'branch tip v82 while the site serves v83: blocked (exit {r.returncode}; recorded previous entry {(m.get("rollback") or {}).get("entry")})')
    if m:
        a = artifact(work, base / 'art', drop_hidden=True); live = base / 'live'; live.mkdir(); (live / 'release.json').write_text(json.dumps({'source_sha': head}))
        t = V(f'rollback --artifact {a} --source {head} --live {live}', work)
        check(t.returncode == 0, f'a normal recorded pair survives the artifact upload (upload-artifact v4 default drops hidden files): {t.stderr.strip()[-120:]}')
        mm = json.loads((a / 'release-manifest.json').read_text()); mm['run_id'] = 'WRONG-RUN'; (a / 'release-manifest.json').write_text(json.dumps(mm))
        a2 = artifact(work, base / 'art2'); m2 = json.loads((a2 / 'release-manifest.json').read_text()); m2['run_id'] = 'WRONG-RUN'; m2['run_attempt'] = '999'; (a2 / 'release-manifest.json').write_text(json.dumps(m2))
        t = V(f'rollback --artifact {a2} --source {head} --live {live}', work)
        check(t.returncode != 0, 'rollback refuses a pair whose manifest names another run/attempt')
    pub.close()
else:
    # 1 legacy site: the branch is what is served -> paired, previous = served legacy branch
    pub = Site(TMP / 'pub1'); pub.publish(v83_served)
    base, work, head = repo('legacy-ok', branch_tree=v83)
    r, out = prepare(base, work, head, pub.url)
    m = jload(work / 'release-manifest.json')
    check(r.returncode == 0 and 'publish=true' in out and m.get('previous', {}).get('mode') == 'served-legacy-branch' and len(m['previous'].get('gh_pages_commit', '')) == 40,
          f'legacy site whose gh-pages files all match the served bytes: paired, previous identity recorded {r.stderr.strip()[-200:]}')
    check((m.get('rollback') or {}).get('entry') == 'index-OLD83a.js' and re.fullmatch(r'yalla-v85-rb-[0-9a-f]{12}', (m.get('rollback') or {}).get('worker_version', '')) is not None,
          'rollback pair = the served previous app (index-OLD83a.js) + current worker policy')
    rbfiles = sorted(p.relative_to(work / 'rollback-site').as_posix() for p in (work / 'rollback-site').rglob('*') if p.is_file()) if (work / 'rollback-site').exists() else ['-']
    check(not any(x.startswith('.') or '/.' in x for x in rbfiles) and 'release.json' not in rbfiles, f'pair carries no hidden files, no .git and no old release record ({rbfiles})')
    check(m.get('schema') == 2 and bool((m.get('site') or {}).get('files')) and m['site']['files_count'] == len(m['site']['files']) and bool(m['site'].get('policy_sha256')),
          'manifest records the full site file list, digest and the worker policy that made the pair')
    LEG = (base, work, head)

    # 2 branch tip v82 while v83 is served -> blocked
    base, work, head = repo('branch-not-served', branch_tree=v82)
    r, out = prepare(base, work, head, pub.url)
    check(blocked(r, 'gh-pages branch tip is not what') and not (work / 'release-manifest.json').exists(), 'branch tip v82 while v83 is served: blocked, nothing recorded')

    # 3 deploy the legacy-paired release and read it back; then the next release pairs against the SERVED record
    base, work, head = LEG
    a = artifact(work, base / 'art')
    check(V(f'artifact --dir {a} {IDARGS(head)}', work).returncode == 0, 'downloaded artifact verifies against its manifest (this repository/source/run/attempt)')
    check(V(f'still-previous --dir {a} --url {pub.url}', work).returncode == 0, 'right before deploying: the previous release is still the one served')
    (pub.dir / 'photos' / 'giza.webp').write_bytes(b'legacy asset changed')
    check(V(f'still-previous --dir {a} --url {pub.url}', work).returncode != 0, 'legacy site: an ordinary asset changed after preparation (index.html and sw.js unchanged): deploy refuses')
    pub.publish(v83_served)
    def appear(): t = pub.dir / 'rel.tmp'; t.write_text(json.dumps({'schema': 2, 'source_sha': 'x'})); os.replace(t, pub.dir / 'release.json')
    pub.after_get['sw.js'] = appear   # sw.js is the last file of the scan
    check(V(f'still-previous --dir {a} --url {pub.url}', work).returncode != 0, 'legacy site: a release record appears during the final scan: deploy refuses (404 required at both ends)')
    pub.after_get.clear(); pub.publish(v83_served)
    check(V(f'check-served --url {pub.url} --dir {a}/site --identity yes', work).returncode != 0, 'read-back fails when the deployment did not change the served site (e.g. a branch-only write)')
    pub.publish(a / 'site')
    check(V(f'check-served --url {pub.url} --dir {a}/site --identity yes', work).returncode == 0, 'read-back passes once every file and release.json are served')
    pub.publish(v83_served)
    def later(): time.sleep(1.5); pub.publish(a / 'site')
    th = threading.Thread(target=later); th.start()
    check(V(f'check-served --url {pub.url} --dir {a}/site --identity yes --tries 8 --wait 1', work).returncode == 0, 'read-back retries until the deployment is served')
    th.join()
    r, out = prepare(base, work, head, pub.url)
    check(r.returncode == 0 and 'publish=false' in out and 'already live' in r.stdout, 'rerun of the release that is served (every file verified): deterministic no-op')
    (pub.dir / 'photos' / 'giza.webp').write_bytes(b'changed')
    r, out = prepare(base, work, head, pub.url)
    check(blocked(r, 'could not read or verify the served release') and 'publish=' not in out, 'same release record but changed served bytes: blocked, never "already live"')
    pub.publish(a / 'site')
    base2, work2, head2 = repo('served-record', branch_tree=v82)   # a stale branch is irrelevant once a record is served
    r, out = prepare(base2, work2, head2, pub.url, run_id='515151')
    m2 = jload(work2 / 'release-manifest.json'); pv = m2.get('previous', {})
    check(r.returncode == 0 and pv.get('mode') == 'served-manifest' and pv.get('source_sha') == head and pv.get('run_id') == '424242' and pv.get('run_attempt') == '1' and pv.get('site_digest') == m['site']['digest'],
          f'next release pairs against the served release record (source/run/attempt/digest), not the stale branch {r.stderr.strip()[-160:]}')
    check((m2.get('rollback') or {}).get('entry') == 'index-NEW85b.js', 'its pair is built from the served previous app')

    # 3b (sprint 7) already-live needs the right repository and exactly this build's files
    pub.publish(forge(a / 'site', base / 'forged-bytes', change='photos/giza.webp'))
    r, out = prepare(base, work, head, pub.url)
    check(blocked(r, 'wrong repository or ambiguous identity') and 'publish=' not in out, 'same SHA served with different (internally consistent) content: blocked, not "already live"')
    pub.publish(forge(a / 'site', base / 'forged-repo', repository='other/yalla'))
    r, out = prepare(base, work, head, pub.url)
    check(blocked(r, 'wrong repository or ambiguous identity'), 'served record naming another repository (same SHA and bytes): blocked, not "already live"')
    r, out = prepare(base2, work2, head2, pub.url, run_id='515152')
    check(blocked(r, 'wrong repository or ambiguous identity'), 'served record naming another repository: no release pairs against it')
    pub.publish(a / 'site')
    # 3c (sprint 7) a served file changed while prepare.sh ran (right after its first read): the second pass blocks
    def mutate():   # replace the file (the read in flight keeps the old bytes), like a deployment landing mid-way
        t = pub.dir / 'photos' / 'giza.tmp'; t.write_bytes(b'changed during preparation'); os.replace(t, pub.dir / 'photos' / 'giza.webp')
    pub.after_get['photos/giza.webp'] = mutate
    r, out = prepare(base2, work2, head2, pub.url, run_id='515153')
    check(blocked(r, 'changed during preparation') and 'publish=' not in out, 'served file changed during preparation (after it was first read): blocked')
    pub.after_get.clear(); pub.publish(a / 'site')
    r, out = prepare(base2, work2, head2, pub.url, run_id='515151')   # back to the normal paired build used below
    # 3d (sprint 7) ordinary asset changed after preparation, record unchanged: deploy refuses (served-manifest mode)
    a2x = artifact(work2, base2 / 'art-x')
    (pub.dir / 'photos' / 'giza.webp').write_bytes(b'changed after preparation')
    check(V(f'still-previous --dir {a2x} --url {pub.url}', work2).returncode != 0, 'asset changed after preparation under an unchanged release record: deploy refuses')
    pub.publish(a / 'site')
    check(V(f'still-previous --dir {a2x} --url {pub.url}', work2).returncode == 0, 'unchanged served release: deploy may go on')
    # 3e (sprint 8) a valid record changes run/attempt DURING the final scan (after the record was first read)
    swapped = forge(a / 'site', base / 'forged-run', run_id='999999', run_attempt='7')
    def swap_record(): t = pub.dir / 'rel.tmp'; shutil.copy(swapped / 'release.json', t); os.replace(t, pub.dir / 'release.json')
    pub.after_get['sw.js'] = swap_record
    check(V(f'still-previous --dir {a2x} --url {pub.url}', work2).returncode != 0, 'served record changes run/attempt during the final scan: deploy refuses (record re-read after the last file)')
    pub.after_get.clear(); pub.publish(a / 'site')
    rbx = clone(a, base / 'rb-midscan'); pub.after_get['sw.js'] = swap_record
    check(V(f'rollback --dir {rbx} {IDARGS(head)} --url {pub.url}', work).returncode != 0, 'rollback: served record changes during its byte scan: refused')
    pub.after_get.clear(); pub.publish(a / 'site')
    pub.after_get['sw.js'] = swap_record
    check(V(f'check-served --url {pub.url} --dir {a}/site --identity yes', work).returncode != 0, 'read-back: record changes during the scan: refused')
    pub.after_get.clear(); pub.publish(a / 'site')
    # 3f (sprint 8) an asset changes during the first download of an exact same-build no-op: not reported as already live
    def mut2(): t = pub.dir / 'photos' / 'g.tmp'; t.write_bytes(b'changed during the no-op check'); os.replace(t, pub.dir / 'photos' / 'giza.webp')
    pub.after_get['photos/giza.webp'] = mut2
    r, out = prepare(base, work, head, pub.url)
    check(blocked(r, 'changed while it was being confirmed') and 'publish=' not in out, 'asset changed during the no-op check: blocked, never "already live"')
    pub.after_get.clear(); pub.publish(a / 'site')
    r, out = prepare(base, work, head, pub.url)
    check(r.returncode == 0 and 'publish=false' in out and 'confirmed twice' in r.stdout, 'a stable exact same-build site is still a clean no-op (confirmed twice)')
    check(V(f'artifact --dir {a2x} {IDARGS(head2, run_="515151", att="2")}', work2).returncode != 0,
          'deploy-only rerun (attempt 2 reusing attempt 1\'s build) fails closed: artifact refused')
    # 3g (sprint 8) the late main guard (after packaging, right before deploy-pages), executed as written in pages.yml
    ds = (load(pages).get('jobs') or {}).get('deploy', {}).get('steps') or []
    up_i = idx(ds, lambda s_: 'actions/upload-pages-artifact' in uses(s_)); dp_i = idx(ds, lambda s_: 'actions/deploy-pages' in uses(s_))
    late = next((run(s_) for i, s_ in enumerate(ds) if up_i is not None and dp_i is not None and up_i < i < dp_i and 'origin/main' in run(s_)), None)
    if late:
        script = late.replace('${{ github.sha }}', '$TESTED')
        bs_, ws_, hs_ = repo('late-guard-ok'); (bs_ / 'g.sh').write_text(script)
        ok_run = sh(f'TESTED={hs_} bash -e {bs_ / "g.sh"}', ws_, check_=False).returncode
        bm_, wm_, hm_ = repo('late-guard-moved', move_main=True); (bm_ / 'g.sh').write_text(script)
        moved = sh(f'TESTED={hm_} bash -e {bm_ / "g.sh"}', wm_, check_=False).returncode
        check(ok_run == 0 and moved != 0, f'late main guard as written: passes while the tested SHA is main ({ok_run}), refuses after main moved during packaging ({moved})')
    else: check(False, 'late main guard after packaging exists')
    # 4 still-previous refuses when the served release changed between build and deploy
    a2 = artifact(work2, base2 / 'art')
    pub.publish(v83_served)
    check(V(f'still-previous --dir {a2} --url {pub.url}', work2).returncode != 0, 'served release changed after the build: deploy refuses')
    pub.publish(a / 'site')

    # 5 artifact identity and contents
    for label, args in (('run', IDARGS(head2, run_='WRONG-RUN')), ('attempt', IDARGS(head2, run_='515151', att='999')), ('repository', IDARGS(head2, run_='515151', repo_='other/yalla')), ('source', IDARGS('0' * 40, run_='515151'))):
        check(V(f'artifact --dir {a2} {args}', work2).returncode != 0, f'artifact refused for another {label}')
    check(V(f'artifact --dir {a2} {IDARGS(head2, run_="515151")}', work2).returncode == 0, 'the same artifact passes for its own identity')
    hb = base2 / 'art-hidden'; artifact(work2, hb)
    (hb / 'rollback-site' / '.well-known').mkdir(); (hb / 'rollback-site' / '.well-known' / 'x').write_text('x')
    check(V(f'artifact --dir {hb} {IDARGS(head2, run_="515151")}', work2).returncode != 0, 'an extra hidden file in the artifact is detected (hidden files are part of the digest)')
    lossy = base2 / 'art-lossy'; artifact(work2, lossy); (lossy / 'site' / 'photos' / 'giza.webp').unlink()
    check(V(f'artifact --dir {lossy} {IDARGS(head2, run_="515151")}', work2).returncode != 0, 'an artifact missing a file is refused')
    gone = base2 / 'art-gone'; gone.mkdir()
    check(V(f'artifact --dir {gone} {IDARGS(head2, run_="515151")}', work2).returncode != 0, 'a missing/expired artifact is refused')

    # 6 rollback: the served release, exact identity, recorded policy
    good = clone(a, base / 'rb-good')
    t = V(f'rollback --dir {good} {IDARGS(head)} --url {pub.url}', work)
    rec = jload(good / 'rollback-site' / 'release.json')
    check(t.returncode == 0 and rec.get('rollback_of') == head and bool((rec.get('site') or {}).get('files')), f'rollback verifies the served release and records rollback_of {t.stderr.strip()[-160:]}')
    pub.publish(good / 'rollback-site')
    check(V(f'check-served --url {pub.url} --dir {good}/rollback-site --identity yes', work).returncode == 0, 'rollback read-back: every file and the rollback record are served')
    again = clone(a, base / 'rb-again')
    check(V(f'rollback --dir {again} {IDARGS(head)} --url {pub.url}', work).returncode != 0, 'a second rollback is refused (the live site is already a rollback)')
    r, out = prepare(base2, work2, head2, pub.url, run_id='616161')
    check(r.returncode == 0 and jload(work2 / 'release-manifest.json').get('previous', {}).get('rollback_of') == head, f'a release after a rollback pairs against the served rollback {r.stderr.strip()[-160:]}')
    pub.publish(a / 'site')
    for label, args in (('run', IDARGS(head, run_='WRONG-RUN')), ('attempt', IDARGS(head, att='999'))):
        x = clone(a, base / f'rb-{label}')
        check(V(f'rollback --dir {x} {args} --url {pub.url}', work).returncode != 0, f'rollback refused for another {label}')
    other = base2 / 'rb-other'; artifact(work2, other)
    check(V(f'rollback --dir {other} {IDARGS(head2, run_="616161")} --url {pub.url}', work2).returncode != 0, 'rollback refused when the served release is another one')
    (pub.dir / 'photos' / 'giza.webp').write_bytes(b'changed')
    x = clone(a, base / 'rb-bytes')
    check(V(f'rollback --dir {x} {IDARGS(head)} --url {pub.url}', work).returncode != 0, 'rollback refused when the served bytes differ from the recorded release')
    pub.publish(a / 'site')
    drift = clone(a, base / 'rb-drift')
    swp = work / 'sw.js'; orig = swp.read_text(); swp.write_text(orig.replace('const KEEP = 2', 'const KEEP = 3'))
    t = V(f'rollback --dir {drift} {IDARGS(head)} --url {pub.url}', work); swp.write_text(orig)
    check(t.returncode == 0, f'a later change of the worker policy on main does not invalidate a recorded pair {t.stderr.strip()[-160:]}')
    pub.publish(a / 'site')
    tam = clone(a, base / 'rb-tamper')
    s = (tam / 'rollback-site' / 'sw.js').read_text(); (tam / 'rollback-site' / 'sw.js').write_text(s.replace('const KEEP = 2', 'const KEEP = 99'))
    check(V(f'rollback --dir {tam} {IDARGS(head)} --url {pub.url}', work).returncode != 0, 'a tampered rollback worker is refused')

    # 7 bootstrap and absence
    empty = Site(TMP / 'empty')
    base, work, head = repo('absent-no-policy')
    check(blocked(prepare(base, work, head, empty.url)[0], 'no owner-approved bootstrap policy'), 'nothing served, no gh-pages: blocked without the bootstrap policy')
    base, work, head = repo('absent-policy')
    r, out = prepare(base, work, head, empty.url, bootstrap='approved-first-release')
    mb = jload(work / 'release-manifest.json')
    check(r.returncode == 0 and 'mode=bootstrap' in out and (mb.get('rollback') or {}).get('bootstrap') is True, 'genuinely new site with the owner-approved policy: explicit bootstrap release')
    ab = artifact(work, base / 'art')
    check(V(f'still-previous --dir {ab} --url {empty.url}', work).returncode == 0 and V(f'still-previous --dir {ab} --url {pub.url}', work).returncode != 0, 'bootstrap deploy refuses if a site appeared meanwhile')
    t = V(f'rollback --dir {ab} {IDARGS(head)} --url {pub.url}', work)
    check(t.returncode != 0, 'bootstrap release: no artifact rollback (source-revert path)')
    base, work, head = repo('absent-wrong-policy')
    check(blocked(prepare(base, work, head, empty.url, bootstrap='yes')[0], 'bootstrap policy'), 'any other bootstrap value: blocked')
    noreg = Site(TMP / 'noreg'); noreg.publish(v83_served)
    base, work, head = repo('served-no-record-no-branch')
    check(blocked(prepare(base, work, head, noreg.url, bootstrap='approved-first-release')[0], 'cannot identify the previous release'),
          'a site is served with no release record and no branch: blocked even with the bootstrap policy')

    # 8 transport, auth, fetch errors, stale runs, invalid pairs, empty site
    base, work, head = repo('transport', branch_tree=v83)
    check(blocked(prepare(base, work, head, 'http://127.0.0.1:9/')[0], 'could not read or verify the served release'), 'site unreachable (transport error): blocked')
    base, work, head = repo('lsremote-auth', branch_tree=v83)
    check(blocked(prepare(base, work, head, noreg.url, fake_git='if [ "$1" = ls-remote ]; then echo "fatal: Authentication failed" >&2; exit 128; fi')[0], 'git ls-remote exit 128'),
          'legacy site, gh-pages query auth failure: blocked')
    base, work, head = repo('fetch-error', branch_tree=v83)
    check(blocked(prepare(base, work, head, noreg.url, fake_git='case "$*" in *gh-pages:refs/remotes*) echo "fatal: 403" >&2; exit 128;; esac')[0], 'could not be fetched'),
          'legacy site, gh-pages listed but fetch fails: blocked')
    base, work, head = repo('origin-gone', branch_tree=v83, origin_bad=True)
    check(blocked(prepare(base, work, head, noreg.url)[0], 'could not read origin/main'), 'repository unreachable: blocked')
    base, work, head = repo('stale', branch_tree=v83, move_main=True)
    check(blocked(prepare(base, work, head, noreg.url)[0], 'stale run'), 'stale rerun (main moved on): blocked')
    broken = TMP / 'broken'; shutil.copytree(v83_served, broken); (broken / 'index-OLD83a.js').unlink()
    bad = Site(TMP / 'badpub'); bad.publish(broken)
    base, work, head = repo('invalid-pair', branch_tree=broken)
    check(blocked(prepare(base, work, head, bad.url)[0], 'rollback pair could not be built'), 'served previous app without its entry bundle: invalid pair, blocked')
    base, work, head = repo('empty-site', branch_tree=v83); shutil.rmtree(work / 'site')
    check(blocked(prepare(base, work, head, noreg.url)[0], 'built site missing'), 'empty site: blocked')
    for s_ in (pub, empty, noreg, bad): s_.close()

shutil.rmtree(TMP, ignore_errors=True)
print(f'\n{len(PASSES)} passed, {len(FAILS)} failed')
if FAILS: sys.exit(1)
print('ALL RELEASE GATE CHECKS PASSED')
