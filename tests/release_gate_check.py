"""Sprint 4 release gate: no publishing path without the browser and database suites passing on the same commit.
Checks the workflow files themselves (statically; nothing is run or published):
  - pages.yml is the only workflow that publishes the web app;
  - every trigger of pages.yml (push to main, manual dispatch) reaches publishing only through a deploy job that
    needs a job calling test.yml AND a job calling db-tests.yml, requires both results to be success, and main;
  - the deploy job checks out and verifies the exact tested SHA;
  - test.yml and db-tests.yml can be called (workflow_call);
  - the release and its rollback pair are kept as artifacts; the rollback pair uses tools/make_rollback.mjs.
Fail-before: REF=<commit> reads the workflow files of that commit.
"""
import os, pathlib, subprocess, sys
import yaml
ROOT = pathlib.Path(__file__).resolve().parent.parent
REF = os.environ.get('REF')
def read(rel):
    if REF: return subprocess.run(['git', 'show', f'{REF}:{rel}'], cwd=ROOT, capture_output=True, text=True).stdout
    return (ROOT / rel).read_text()
def load(rel):
    d = yaml.safe_load(read(rel)) or {}
    d['on'] = d.get('on', d.get(True, {}))   # YAML 1.1 reads the key `on` as True
    return d
FAILS = []
def check(ok, msg):
    if not ok: FAILS.append(msg)
wf = sorted(p.name for p in (ROOT / '.github/workflows').glob('*.yml')) if not REF else \
    subprocess.run(['git', 'ls-tree', '--name-only', f'{REF}:.github/workflows'], cwd=ROOT, capture_output=True, text=True).stdout.split()
publishers = [f for f in wf if any(k in read('.github/workflows/' + f) for k in ('actions-gh-pages', 'deploy-pages', 'gh-pages'))]
check(publishers == ['pages.yml'], f'only pages.yml publishes the web app (found {publishers})')
P = load('.github/workflows/pages.yml'); jobs = P.get('jobs', {})
calls = {name: (j.get('uses') or '') for name, j in jobs.items()}
browser = [n for n, u in calls.items() if u.endswith('/test.yml')]
database = [n for n, u in calls.items() if u.endswith('/db-tests.yml')]
check(browser and database, f'pages.yml runs test.yml and db-tests.yml (jobs: {list(jobs)})')
deploy = [n for n, j in jobs.items() if 'actions-gh-pages' in yaml.safe_dump(j) or 'gh-pages' in yaml.safe_dump(j.get('steps', []))]
check(len(deploy) == 1, f'exactly one publishing job ({deploy})')
if deploy:
    d = jobs[deploy[0]]; needs = d.get('needs', []); needs = [needs] if isinstance(needs, str) else needs; cond = str(d.get('if', ''))
    check(browser and browser[0] in needs and database and database[0] in needs, f'publishing needs both suites (needs={needs})')
    check(all(f"needs.{n}.result == 'success'" in cond for n in (browser[:1] + database[:1])) and "refs/heads/main" in cond, f'publishing requires both successes and main (if: {cond!r})')
    steps = yaml.safe_dump(d.get('steps', []))
    check('${{ github.sha }}' in steps and 'git rev-parse HEAD' in steps, 'publishing checks out and verifies the exact tested SHA')
    check('upload-artifact' in steps and 'make_rollback.mjs' in steps, 'the release and its rollback pair are kept')
trig = P['on'] if isinstance(P['on'], dict) else {k: None for k in (P['on'] if isinstance(P['on'], list) else [P['on']])}
check('workflow_dispatch' in trig and 'push' in trig, f'both publish paths present and gated (triggers {list(trig)})')
for f in ('test.yml', 'db-tests.yml'):
    t = load('.github/workflows/' + f)['on']
    check(isinstance(t, dict) and 'workflow_call' in t, f'{f} can be called by the publish workflow')
check('cancel-in-progress: false' in read('.github/workflows/pages.yml') or not P.get('concurrency', {}).get('cancel-in-progress', False), 'a running publish is never cancelled half way')
if FAILS:
    print('RELEASE GATE CHECK FAILED' + (f' ({REF})' if REF else '') + ':'); [print(' -', f) for f in FAILS]; sys.exit(1)
print('Release gate OK: pages.yml publishes only from main, only after test.yml and db-tests.yml pass on the same SHA (push and manual dispatch), verifies the SHA, keeps the release and its rollback pair')
