// Sprint 5 release verification (used by tools/release/prepare.sh and the rollback workflow).
//   node tools/release/verify.mjs manifest --site S --rollback R --mode paired|bootstrap --prev P --prev-commit C --out F
//   node tools/release/verify.mjs rollback --artifact DIR --source SHA --live LIVE_DIR
// Checks: the new site is a complete app whose worker is a normal release worker that precaches its entry bundle; in
// paired mode the rollback tree is the previous live app byte-for-byte (except sw.js), its entry bundle is precached by
// a '-rb-' worker of the same major version built from the CURRENT worker policy (identical outside SHELL/VERSION).
// The manifest records source/run identities, the previous gh-pages commit and source, worker versions and digests.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2); const cmd = args.shift(); const opt = {};
for (let i = 0; i < args.length; i += 2) opt[args[i].replace(/^--/, '')] = args[i + 1];
const die = m => { console.error('VERIFY FAILED: ' + m); process.exit(1); };
const sha = f => createHash('sha256').update(readFileSync(f)).digest('hex');
const files = d => { const r = []; const walk = p => { for (const n of readdirSync(p)) { const f = join(p, n); if (n === '.git') continue; statSync(f).isDirectory() ? walk(f) : r.push(f); } }; walk(d); return r.sort(); };
const digest = (d, skip = []) => { const h = createHash('sha256'); let n = 0; for (const f of files(d)) { const rel = relative(d, f); if (skip.includes(rel)) continue; h.update(rel + ':' + sha(f) + '\n'); n++; } return { files: n, digest: h.digest('hex') }; };
const version = d => (readFileSync(join(d, 'sw.js'), 'utf8').match(/const VERSION = '([^']+)'/) || [])[1];
const entry = d => { const m = readFileSync(join(d, 'index.html'), 'utf8').match(/(index-[\w-]+\.js)/); return m && m[1]; };
const policy = code => code.replace(/const SHELL = \[[\s\S]*?\];\n/, '').replace(/const VERSION = '[^']*'/, '');
function app(d, label) {
  for (const f of ['index.html', 'sw.js']) if (!existsSync(join(d, f))) die(`${label}: ${f} missing`);
  const e = entry(d); if (!e || !existsSync(join(d, e))) die(`${label}: entry bundle missing (${e})`);
  if (!readFileSync(join(d, 'sw.js'), 'utf8').includes(e)) die(`${label}: worker does not precache ${e}`);
  if (!version(d)) die(`${label}: worker version missing`);
  return e;
}
function pair(rb, prev) {
  const e = app(rb, 'rollback'); const v = version(rb);
  if (!/-rb-[0-9a-f]{12}$/.test(v)) die(`rollback: worker ${v} is not a rollback worker`);
  if (prev) {
    if (sha(join(rb, 'index.html')) !== sha(join(prev, 'index.html'))) die('rollback: index.html differs from the previous live app');
    if (!existsSync(join(prev, e)) || sha(join(rb, e)) !== sha(join(prev, e))) die('rollback: entry bundle differs from the previous live app');
  }
  if (policy(readFileSync(join(rb, 'sw.js'), 'utf8')) !== policy(readFileSync(join(ROOT, 'sw.js'), 'utf8'))) die('rollback: worker is not built from the current worker policy');
  return { worker_version: v, sw_sha256: sha(join(rb, 'sw.js')), entry: e, ...digest(rb) };
}
if (cmd === 'manifest') {
  const site = opt.site, mode = opt.mode;
  const se = app(site, 'site'); const sv = version(site);
  if (/-rb-/.test(sv)) die('site: a rollback worker cannot be released as a new release');
  let rollback, previous = { gh_pages_commit: opt['prev-commit'] };
  if (mode === 'paired') {
    if (!opt.prev || !existsSync(join(opt.prev, 'index.html'))) die('previous live app missing');
    rollback = pair(opt.rollback, opt.prev);
    const pm = existsSync(join(opt.prev, 'release.json')) ? JSON.parse(readFileSync(join(opt.prev, 'release.json'), 'utf8')) : null;
    previous = { ...previous, source_sha: pm ? pm.source_sha : 'unrecorded (released before manifests)', worker_version: version(opt.prev) };
    if (rollback.worker_version.split('-rb-')[0] !== sv.match(/^yalla-v\d+/)[0]) die(`rollback worker ${rollback.worker_version} does not match the release major ${sv}`);
  } else if (mode === 'bootstrap') {
    if (!existsSync(join(opt.rollback, 'BOOTSTRAP.txt'))) die('bootstrap release without its BOOTSTRAP.txt record');
    rollback = { bootstrap: true, note: readFileSync(join(opt.rollback, 'BOOTSTRAP.txt'), 'utf8').split('\n')[0] };
  } else die('mode must be paired or bootstrap');
  const m = { schema: 1, source_sha: process.env.GITHUB_SHA, run_id: process.env.GITHUB_RUN_ID || 'local', run_attempt: process.env.GITHUB_RUN_ATTEMPT || '1',
    repository: process.env.GITHUB_REPOSITORY || 'local', mode, created_at: new Date().toISOString(), previous,
    site: { worker_version: sv, sw_sha256: sha(join(site, 'sw.js')), entry: se, ...digest(site, ['release.json']) }, rollback };
  writeFileSync(opt.out, JSON.stringify(m, null, 2)); console.log(`manifest ok: ${mode}, site ${sv}, rollback ${rollback.worker_version || 'bootstrap'}`);
} else if (cmd === 'rollback') {
  // the artifact must be the manifest's own release, still live, with an unchanged and valid rollback pair
  const a = opt.artifact; const m = JSON.parse(readFileSync(join(a, 'release-manifest.json'), 'utf8'));
  if (m.source_sha !== opt.source) die(`artifact is for ${m.source_sha}, not ${opt.source}`);
  if (m.mode !== 'paired') die('this release has no rollback pair (bootstrap release)');
  const live = existsSync(join(opt.live, 'release.json')) ? JSON.parse(readFileSync(join(opt.live, 'release.json'), 'utf8')) : {};
  if (live.source_sha !== m.source_sha || live.rollback_of) die(`the live site is ${live.source_sha || 'unknown'}${live.rollback_of ? ' (already a rollback)' : ''}, not the release being rolled back`);
  const rb = pair(join(a, 'rollback-site'), null);
  if (rb.digest !== m.rollback.digest || rb.sw_sha256 !== m.rollback.sw_sha256) die('rollback files differ from the manifest');
  writeFileSync(join(a, 'rollback-site', 'release.json'), JSON.stringify({ schema: 1, source_sha: m.previous.source_sha, rollback_of: m.source_sha, run_id: process.env.GITHUB_RUN_ID || 'local', worker_version: rb.worker_version }, null, 2));
  console.log(`rollback ok: back to ${m.previous.source_sha} (gh-pages ${m.previous.gh_pages_commit}) with ${rb.worker_version}`);
} else die('unknown command ' + cmd);
