// Sprint 6 release verification: identity is what is SERVED, bound to an exact run, attempt and file list.
//
// Tree digest: every file except .git/** and release.json, as "path:sha256\n" lines in sorted order (hidden files
// included, so an artifact that loses one no longer matches). The manifest also carries the full file list (path ->
// sha256) of the site, so the served copy can be checked file by file and rebuilt from the public URL alone.
//
// Commands (exit 0 ok, 1 failure, 4 = "nothing recorded" where stated):
//   fetch-served --url U --out DIR [--identity F]
//       The served release.json (404 -> exit 4). Downloads every file it lists from U and checks each sha256 and the
//       digest; writes the tree to DIR and the served identity to F. Any network error or mismatch -> 1.
//   check-served --url U --dir DIR [--tries N] [--wait S] [--identity F]
//       Every non-hidden file of DIR is served by U with the same bytes (cache-busted requests); retried N times.
//       --identity also requires the served release.json to equal DIR/release.json.
//   served-root --url U           exit 0 if U serves anything at its root, 4 if 404 (used by the bootstrap policy).
//   manifest --site S --rollback R --mode paired|bootstrap [--prev P --prev-identity F] --out M
//       Validates the site and the pair (old app byte-identical to the verified previous served tree, '-rb-' worker
//       of the same major built from the current worker policy) and writes the manifest.
//   (sprint 8) every check that binds a served release record reads it again after its last file and requires the
//   same bytes (or, for a legacy site, 404 at both ends), so a record that changes during the scan is refused.
//   still-previous --dir REL --url U
//       (sprint 7) What is served is still, byte for byte, the previous release the pair was built against: the full
//       recorded previous file list is downloaded and compared, and the served release record (repository, source,
//       run, attempt, digest, rollback_of) must be unchanged (legacy site: still no record; bootstrap: still nothing).
//       Run at the end of prepare.sh (catches changes during preparation) and again right before deploying.
//   already-live --identity F --site S --repo R --source SHA
//       exit 0: the served record is this source in this repository (not a rollback) and its verified file list is
//       exactly the built site; exit 5: another release is served (go on); exit 1: wrong repository, or the same
//       source served with different content (ambiguous) -> blocked.
//   artifact --dir REL --source SHA --run ID --attempt N --repo R
//       A downloaded release artifact: its manifest names exactly this repository/source/run/attempt, and the site
//       and rollback trees match the recorded digests and file list.
//   rollback --dir REL --source SHA --run ID --attempt N --repo R --url U
//       artifact checks + the served release.json is exactly this release (repository, source, run, attempt, site
//       digest, not a rollback) + the served bytes equal REL/site + the pair is valid under the worker policy RECORDED
//       in the manifest (a later main checkout cannot invalidate it). Writes REL/rollback-site/release.json.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2); const cmd = args.shift(); const opt = {};
for (let i = 0; i < args.length; i += 2) opt[args[i].replace(/^--/, '')] = args[i + 1];
const die = (m, code = 1) => { console.error('VERIFY FAILED: ' + m); process.exit(code); };
const sha = b => createHash('sha256').update(b).digest('hex');
const shaf = f => sha(readFileSync(f));
const SKIP = rel => rel.split('/')[0] === '.git' || rel === 'release.json';
const hidden = rel => rel.split('/').some(x => x.startsWith('.'));
function list(d) { const r = {}; const walk = p => { for (const n of readdirSync(p).sort()) { const f = join(p, n), rel = relative(d, f).split('\\').join('/'); if (SKIP(rel)) continue; statSync(f).isDirectory() ? walk(f) : (r[rel] = shaf(f)); } }; walk(d); return r; }
const digestOf = files => { const h = createHash('sha256'); for (const k of Object.keys(files).sort()) h.update(k + ':' + files[k] + '\n'); return h.digest('hex'); };
const version = d => (readFileSync(join(d, 'sw.js'), 'utf8').match(/const VERSION = '([^']+)'/) || [])[1];
const entry = d => { const m = readFileSync(join(d, 'index.html'), 'utf8').match(/(index-[\w-]+\.js)/); return m && m[1]; };
const policy = code => code.replace(/const SHELL = \[[\s\S]*?\];\n/, '').replace(/const VERSION = '[^']*'/, '');
const policyHash = code => sha(policy(code));
const readJson = f => JSON.parse(readFileSync(f, 'utf8'));
const base = u => (u.endsWith('/') ? u : u + '/');
async function get(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url, { redirect: 'follow', cache: 'no-store' }); return { status: r.status, body: Buffer.from(await r.arrayBuffer()) }; }
    catch (e) { last = e; await new Promise(r => setTimeout(r, 300 * (i + 1))); }
  }
  throw new Error(`cannot reach ${url}: ${last && last.message}`);
}
const bust = (u, p) => base(u) + p.split('/').map(encodeURIComponent).join('/') + '?release-check=' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function app(d, label) {
  for (const f of ['index.html', 'sw.js']) if (!existsSync(join(d, f))) die(`${label}: ${f} missing`);
  const e = entry(d); if (!e || !existsSync(join(d, e))) die(`${label}: entry bundle missing (${e})`);
  if (!readFileSync(join(d, 'sw.js'), 'utf8').includes(e)) die(`${label}: worker does not precache ${e}`);
  if (!version(d)) die(`${label}: worker version missing`);
  return e;
}
function pair(rb, prev, policyCode, recordedPolicy) {
  const e = app(rb, 'rollback'); const v = version(rb);
  if (!/-rb-[0-9a-f]{12}$/.test(v)) die(`rollback: worker ${v} is not a rollback worker`);
  if (prev) {
    if (shaf(join(rb, 'index.html')) !== shaf(join(prev, 'index.html'))) die('rollback: index.html differs from the previous served app');
    if (!existsSync(join(prev, e)) || shaf(join(rb, e)) !== shaf(join(prev, e))) die('rollback: entry bundle differs from the previous served app');
    const a = list(rb), b = list(prev); delete a['sw.js']; delete b['sw.js'];
    if (digestOf(a) !== digestOf(b)) die('rollback: files other than sw.js differ from the previous served app');
  }
  const ph = policyHash(readFileSync(join(rb, 'sw.js'), 'utf8'));
  const want = recordedPolicy || policyHash(policyCode);
  if (ph !== want) die('rollback: worker is not built from the ' + (recordedPolicy ? 'worker policy recorded for this pair' : 'current worker policy'));
  const files = list(rb);
  return { worker_version: v, sw_sha256: files['sw.js'], entry: e, policy_sha256: ph, files_count: Object.keys(files).length, digest: digestOf(files), files };
}
function identityOf(m) { return { repository: m.repository, source_sha: m.source_sha, run_id: String(m.run_id), run_attempt: String(m.run_attempt), site_digest: m.site && m.site.digest, rollback_of: m.rollback_of || null }; }

// Sprint 8: the bound release record is read again after the last file; it must be byte-identical (or still absent)
async function recordNow(url) { const r = await get(bust(url, 'release.json')); return { status: r.status, body: r.body }; }
function sameRecord(a, b, what) {
  if (a.status !== b.status) die(`${what}: the served release record changed during the check (HTTP ${a.status} -> ${b.status})`);
  if (a.status === 200 && sha(a.body) !== sha(b.body)) die(`${what}: the served release record changed during the check`);
}
async function checkFiles(url, files) {
  const bad = [];
  for (const k of Object.keys(files).sort()) {
    if (hidden(k)) continue;
    let r; try { r = await get(bust(url, k)); } catch (e) { bad.push(`${k}: ${e.message}`); continue; }
    if (r.status !== 200) bad.push(`${k}: HTTP ${r.status}`); else if (sha(r.body) !== files[k]) bad.push(`${k}: served bytes differ`);
    if (bad.length > 5) break;
  }
  return bad;
}
async function checkServed(url, dir, { tries = 1, wait = 0, identity = false } = {}) {
  const files = list(dir); const want = Object.keys(files).filter(k => !hidden(k));
  if (!want.length) die('nothing to check in ' + dir);
  let bad = [];
  for (let t = 0; t < tries; t++) {
    bad = [];
    let r0 = null;
    if (identity) { try { r0 = await recordNow(url); } catch (e) { bad.push('release.json: ' + e.message); } }
    for (const k of want) {
      let r; try { r = await get(bust(url, k)); } catch (e) { bad.push(`${k}: ${e.message}`); continue; }
      if (r.status !== 200) bad.push(`${k}: HTTP ${r.status}`); else if (sha(r.body) !== files[k]) bad.push(`${k}: served bytes differ`);
      if (bad.length > 5) break;
    }
    if (!bad.length && identity) {   // the record must be the expected one at the start AND after the last file
      try { const r = await recordNow(url); const want = shaf(join(dir, 'release.json'));
        if (!r0 || r0.status !== 200 || sha(r0.body) !== want || r.status !== 200 || sha(r.body) !== want) bad.push('release.json: served record differs (start or end of the check)'); }
      catch (e) { bad.push('release.json: ' + e.message); }
    }
    if (!bad.length) return want.length;
    if (t + 1 < tries) await new Promise(r => setTimeout(r, wait * 1000));
  }
  die(`served site does not match (${bad.length} problems): ${bad.slice(0, 5).join('; ')}`);
}

if (cmd === 'served-root') {
  let r; try { r = await get(bust(opt.url, '')); } catch (e) { die(e.message); }
  if (r.status === 404) process.exit(4);
  console.log('served root: HTTP ' + r.status); process.exit(0);
} else if (cmd === 'fetch-served') {
  let r; try { r = await get(bust(opt.url, 'release.json')); } catch (e) { die(e.message); }
  if (r.status === 404) { console.error('no served release.json'); process.exit(4); }
  if (r.status !== 200) die('served release.json: HTTP ' + r.status);
  let m; try { m = JSON.parse(r.body.toString('utf8')); } catch (_) { die('served release.json is not valid JSON'); }
  const files = m.site && m.site.files;
  if (!files || typeof files !== 'object' || !Object.keys(files).length) die('served release.json has no file list (schema ' + m.schema + ')');
  if (digestOf(files) !== m.site.digest) die('served release.json: file list does not match its digest');
  const out = resolve(opt.out); rmSync(out, { recursive: true, force: true });
  for (const k of Object.keys(files)) {
    if (k.includes('..') || k.startsWith('/') || SKIP(k)) die('served release.json lists an unsafe path ' + k);
    if (hidden(k)) die('served release.json lists a hidden file ' + k + ' (Pages does not serve it)');
    let f; try { f = await get(bust(opt.url, k)); } catch (e) { die(e.message); }
    if (f.status !== 200) die(`${k}: HTTP ${f.status}`);
    if (sha(f.body) !== files[k]) die(`${k}: served bytes differ from the served release record`);
    mkdirSync(dirname(join(out, k)), { recursive: true }); writeFileSync(join(out, k), f.body);
  }
  let r2; try { r2 = await recordNow(opt.url); } catch (e) { die(e.message); }
  sameRecord(r, r2, 'fetch-served');
  writeFileSync(join(out, 'release.json'), r.body);
  if (opt.identity) writeFileSync(opt.identity, JSON.stringify({ mode: 'served-manifest', ...identityOf(m), files_count: Object.keys(files).length }, null, 2));
  console.log(`served release ${m.source_sha}${m.rollback_of ? ' (rollback of ' + m.rollback_of + ')' : ''}: ${Object.keys(files).length} files verified`);
} else if (cmd === 'check-served') {
  const n = await checkServed(opt.url, opt.dir, { tries: Number(opt.tries || 1), wait: Number(opt.wait || 0), identity: opt.identity === 'yes' });
  console.log(`served bytes match: ${n} files${opt.identity === 'yes' ? ' + release.json' : ''}`);
} else if (cmd === 'manifest') {
  const site = opt.site, mode = opt.mode;
  const se = app(site, 'site'); const sv = version(site);
  if (/-rb-/.test(sv)) die('site: a rollback worker cannot be released as a new release');
  const policyCode = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  let rollback, previous;
  if (mode === 'paired') {
    if (!opt.prev || !existsSync(join(opt.prev, 'index.html'))) die('previous served app missing');
    if (!opt['prev-identity'] || !existsSync(opt['prev-identity'])) die('previous served identity missing');
    rollback = pair(opt.rollback, opt.prev, policyCode, null);
    const pf = list(opt.prev);
    previous = { ...readJson(opt['prev-identity']), served_digest: digestOf(pf), worker_version: version(opt.prev), entry: entry(opt.prev), files: pf };
    if (previous.mode === 'served-manifest' && previous.site_digest !== previous.served_digest) die('previous served tree does not match its served record');
    if (rollback.worker_version.split('-rb-')[0] !== (sv.match(/^yalla-v\d+/) || [])[0]) die(`rollback worker ${rollback.worker_version} does not match the release major ${sv}`);
  } else if (mode === 'bootstrap') {
    if (!existsSync(join(opt.rollback, 'BOOTSTRAP.txt'))) die('bootstrap release without its BOOTSTRAP.txt record');
    const files = list(opt.rollback);
    rollback = { bootstrap: true, note: readFileSync(join(opt.rollback, 'BOOTSTRAP.txt'), 'utf8').split('\n')[0], digest: digestOf(files), files };
    previous = { mode: 'bootstrap' };
  } else die('mode must be paired or bootstrap');
  const files = list(site);
  for (const k of Object.keys(files)) if (hidden(k)) die('site: hidden file ' + k + ' would not be served');
  const m = { schema: 2, repository: process.env.GITHUB_REPOSITORY || 'local', source_sha: process.env.GITHUB_SHA, run_id: process.env.GITHUB_RUN_ID || 'local',
    run_attempt: process.env.GITHUB_RUN_ATTEMPT || '1', mode, created_at: new Date().toISOString(), previous,
    site: { worker_version: sv, sw_sha256: files['sw.js'], entry: se, policy_sha256: policyHash(policyCode), files_count: Object.keys(files).length, digest: digestOf(files), files }, rollback };
  writeFileSync(opt.out, JSON.stringify(m, null, 2)); console.log(`manifest ok: ${mode}, site ${sv}, rollback ${rollback.worker_version || 'bootstrap'}`);
} else if (cmd === 'still-previous') {
  const m = readJson(join(opt.dir, 'release-manifest.json')), pv = m.previous || {};
  let r; try { r = await get(bust(opt.url, 'release.json')); } catch (e) { die(e.message); }
  if (pv.mode === 'served-manifest' || pv.mode === 'served-legacy-branch') {
    if (!pv.files || !Object.keys(pv.files).length || digestOf(pv.files) !== pv.served_digest) die('the manifest has no verified previous file list');
    if (pv.mode === 'served-manifest') {
      if (r.status !== 200) die('served release.json: HTTP ' + r.status + ' (the previous release is no longer served)');
      let live; try { live = JSON.parse(r.body.toString('utf8')); } catch (_) { die('served release.json is not valid JSON'); }
      const li = identityOf(live);
      for (const k of ['repository', 'source_sha', 'run_id', 'run_attempt', 'site_digest', 'rollback_of']) if (li[k] !== (pv[k] === undefined ? null : pv[k])) die(`served ${k} changed since the pair was built (${li[k]} vs ${pv[k]})`);
      if (!live.site || digestOf(live.site.files || {}) !== pv.served_digest) die('the served record no longer lists the previous files');
    } else if (r.status !== 404) die('a release record is served now; the pair was built against the legacy site');
    const bad = await checkFiles(opt.url, pv.files);
    if (bad.length) die(`served site changed since the pair was built (${bad.length} problems): ${bad.slice(0, 5).join('; ')}`);
    let r2; try { r2 = await recordNow(opt.url); } catch (e) { die(e.message); }
    sameRecord(r, r2, 'still-previous');   // sprint 8: same record (or still 404) after the last file
  } else if (pv.mode === 'bootstrap') {
    let x; try { x = await get(bust(opt.url, '')); } catch (e) { die(e.message); }
    if (x.status !== 404 || r.status !== 404) die('something is served now; the bootstrap release assumed an empty site');
    let r2; try { r2 = await recordNow(opt.url); } catch (e) { die(e.message); }
    if (r2.status !== 404) die('something is served now; the bootstrap release assumed an empty site');
  } else die('unknown previous mode ' + pv.mode);
  console.log('previous release still served byte for byte: ' + pv.mode + (pv.files ? ` (${Object.keys(pv.files).length} files)` : ''));
} else if (cmd === 'already-live') {
  const id = readJson(opt.identity), sf = list(opt.site);
  if (id.repository !== opt.repo) die(`the served release record names repository ${id.repository}, not ${opt.repo}`);
  if (id.source_sha !== opt.source) { console.log('another release is served: ' + id.source_sha); process.exit(5); }
  if (id.rollback_of) { console.log('a rollback is served (of ' + id.rollback_of + ')'); process.exit(5); }
  if (id.site_digest !== digestOf(sf)) die(`${opt.source} is served with different content than this build (served digest ${id.site_digest}, built ${digestOf(sf)}): ambiguous identity`);
  console.log('already live: served files are exactly this build');
} else if (cmd === 'artifact' || cmd === 'rollback') {
  const rel = opt.dir, mf = join(rel, 'release-manifest.json');
  if (!existsSync(mf)) die('release manifest missing from the artifact (expired or incomplete download)');
  const m = readJson(mf);
  const want = { repository: opt.repo, source_sha: opt.source, run_id: String(opt.run), run_attempt: String(opt.attempt) };
  for (const [k, v] of Object.entries(want)) if (!v || String(m[k]) !== v) die(`artifact ${k} is ${m[k]}, expected ${v}`);
  if (m.schema !== 2) die('artifact manifest schema ' + m.schema + ' is not supported');
  const sf = list(join(rel, 'site'));
  if (digestOf(sf) !== m.site.digest || digestOf(m.site.files) !== m.site.digest || JSON.stringify(sf) !== JSON.stringify(Object.fromEntries(Object.keys(m.site.files).sort().map(k => [k, m.site.files[k]]))))
    die('site files differ from the manifest');
  if (!existsSync(join(rel, 'site', 'release.json')) || shaf(join(rel, 'site', 'release.json')) !== shaf(mf)) die('site/release.json is not this manifest');
  if (existsSync(join(rel, 'rollback-site'))) {
    const rf = list(join(rel, 'rollback-site'));
    if (digestOf(rf) !== m.rollback.digest) die('rollback files differ from the manifest');
  } else die('rollback tree missing from the artifact');
  if (cmd === 'artifact') { console.log(`artifact ok: ${m.source_sha} run ${m.run_id}/${m.run_attempt}, ${m.site.files_count} site files`); process.exit(0); }
  if (m.mode !== 'paired') die('this release has no rollback pair (bootstrap release): use the source-revert path');
  // what is live must be exactly this release
  let r; try { r = await get(bust(opt.url, 'release.json')); } catch (e) { die(e.message); }
  if (r.status !== 200) die('served release.json: HTTP ' + r.status);
  let live; try { live = JSON.parse(r.body.toString('utf8')); } catch (_) { die('served release.json is not valid JSON'); }
  const li = identityOf(live), mi = identityOf(m);
  if (li.rollback_of) die('the live site is already a rollback (of ' + li.rollback_of + ')');
  for (const k of ['repository', 'source_sha', 'run_id', 'run_attempt', 'site_digest']) if (li[k] !== mi[k]) die(`live ${k} is ${li[k]}, not ${mi[k]}: the live site is not the release being rolled back`);
  await checkServed(opt.url, join(rel, 'site'));
  let r2; try { r2 = await recordNow(opt.url); } catch (e) { die(e.message); }
  sameRecord(r, r2, 'rollback');   // sprint 8: the release being rolled back is still the served one after the full byte check
  const rb = pair(join(rel, 'rollback-site'), null, null, m.rollback.policy_sha256);
  if (rb.digest !== m.rollback.digest || rb.sw_sha256 !== m.rollback.sw_sha256) die('rollback files differ from the manifest');
  const rec = { schema: 2, repository: m.repository, source_sha: m.previous.source_sha || 'unrecorded (released before manifests)', rollback_of: m.source_sha,
    run_id: process.env.GITHUB_RUN_ID || 'local', run_attempt: process.env.GITHUB_RUN_ATTEMPT || '1', created_at: new Date().toISOString(),
    rolled_back_release: mi, site: { worker_version: rb.worker_version, sw_sha256: rb.sw_sha256, entry: rb.entry, policy_sha256: rb.policy_sha256, files_count: rb.files_count, digest: rb.digest, files: rb.files } };
  writeFileSync(join(rel, 'rollback-site', 'release.json'), JSON.stringify(rec, null, 2));
  console.log(`rollback ok: back to ${rec.source_sha} with ${rb.worker_version}`);
} else die('unknown command ' + cmd);
