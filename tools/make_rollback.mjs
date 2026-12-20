// Build a ROLLBACK release: the old app (its built web/dist, unchanged) served by the CURRENT service-worker policy.
// Never re-publish an old sw.js: v83's worker deletes every other cache on activation (the newer app's and unrelated
// ones), and a8b1dfb's deletes the newer app's cache. This tool keeps the old app shell and assets exactly as they
// were, and writes a worker that precaches them, keeps the cache of the version active before it (so open tabs of the
// newer version keep working offline), and never touches other caches.
// Usage: node tools/make_rollback.mjs <old web/dist> <output dir>      (see docs/ROLLBACK.md)
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const [oldDist, out] = process.argv.slice(2).map(p => p && resolve(p));
if (!oldDist || !out) { console.error('usage: node tools/make_rollback.mjs <old dist> <out dir>'); process.exit(2); }
if (!existsSync(resolve(oldDist, 'index.html'))) throw new Error('not a built app: ' + oldDist);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
rmSync(out, { recursive: true, force: true });
// sprint 6: never carry a .git entry (a worktree pointer) or the old release record into the pair
cpSync(oldDist, out, { recursive: true, filter: src => { const r = src.slice(oldDist.length).replace(/^[\\/]+/, ''); return r.split(/[\\/]/)[0] !== '.git' && r !== 'release.json'; } });
const tpl = readFileSync(resolve(ROOT, 'sw.js'), 'utf8');
const stub = () => ({ self: { registration: { scope: 'https://local.invalid/' }, addEventListener() {} } });   // a fresh context per evaluation
const base = runInNewContext(tpl + '\nSHELL;', stub());
const bundles = readdirSync(out).filter(n => /\.(js|css)$/.test(n) && !['sw.js', 'config.js'].includes(n)).sort();
if (!bundles.some(n => /^index-[\w-]+\.js$/.test(n))) throw new Error('old entry bundle not found');
const shell = [...new Set([...base.filter(n => n === './' || existsSync(resolve(out, n))), ...bundles])];
const start = tpl.indexOf('const SHELL = ['); const end = tpl.indexOf('];\n', start) + 3;
if (start < 0 || end < 3) throw new Error('SHELL statement not found in sw.js');
const hash = createHash('sha256').update(readFileSync(resolve(out, 'index.html')));
for (const n of shell.filter(n => n !== './')) hash.update(n).update(readFileSync(resolve(out, n)));
const rev = hash.digest('hex').slice(0, 12);
let code = tpl.slice(0, start) + 'const SHELL = ' + JSON.stringify(shell) + ';\n' + tpl.slice(end);
const v = code.replace(/const VERSION = '(yalla-v\d+)[^']*'/, `const VERSION = '$1-rb-${rev}'`);
if (v === code) throw new Error('VERSION not found'); code = v;
const check = runInNewContext(code + '\nSHELL;', stub());
for (const n of check) if (n !== './' && !existsSync(resolve(out, n))) throw new Error('missing shell asset ' + n);
writeFileSync(resolve(out, 'sw.js'), code);
console.log(`rollback build: ${out}\n  old entry: ${bundles.find(n => /^index-/.test(n))}\n  worker: ${code.match(/const VERSION = '([^']+)'/)[1]}\n  precached: ${check.length} files`);
