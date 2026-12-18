// Vite build for Yalla (D-001). Output: web/dist, a drop-in replacement for the repository root site.
// Static files the app loads at run time by fixed URL (service worker, config, cloud sync, language packs,
// icons, photos, provider/admin pages) are copied unchanged from the repository root.
import { defineConfig, type Plugin } from 'vite';
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

const ROOT = resolve(HERE, '..');
export const STATIC = ['config.js', 'sw.js', 'manifest.webmanifest', 'provider.html', 'admin.html', 'css', 'js', 'lang', 'icons', 'photos'];

function copyStatic(): Plugin {
  let emitted: string[] = [];
  return {
    name: 'yalla-copy-static',
    apply: 'build',
    writeBundle(_opts, bundle) {
      // Every JS/CSS file of this build: the entry bundle and (step 6) one chunk per lazily loaded screen.
      emitted = Object.keys(bundle).filter(n => /\.(js|css)$/.test(n)).sort();
    },
    closeBundle() {
      for (const f of STATIC) {
        const src = resolve(ROOT, f);
        if (existsSync(src)) cpSync(src, resolve(HERE, 'dist', f), { recursive: true });
      }
      // Offline: the old page had its script and styles inline, so caching index.html was enough. The bundle is now
      // in separate files that the page loads before the service worker is installed, so precache them too
      // (including the lazily loaded screen chunks, so every screen still opens offline after the first visit).
      const bundle = emitted;
      if (!bundle.some(n => /^index-[\w-]+\.js$/.test(n)) || !bundle.some(n => n.endsWith('.css'))) throw new Error('bundle files not found');
      for (const n of bundle) if (!existsSync(resolve(HERE, 'dist', n))) throw new Error('missing ' + n);
      const sw = resolve(HERE, 'dist', 'sw.js');
      const code = readFileSync(sw, 'utf8');
      const marker = "const SHELL = ['./', 'index.html', ";
      if (!code.includes(marker)) throw new Error('sw.js SHELL marker not found');
      const withBundles = code.replace(marker, marker + bundle.map(n => JSON.stringify(n)).join(', ') + ', ');
      const shell: string[] = runInNewContext(withBundles + '\nSHELL;', { self: { registration: { scope: 'https://local.invalid/' }, addEventListener() {} } });
      if (!['./', 'index.html', ...bundle].every(n => shell.includes(n))) throw new Error('App shell is incomplete');
      const hash = createHash('sha256').update(withBundles);
      for (const n of shell.filter(n => n !== './')) {
        if (!/^[\w./-]+$/.test(n) || n.split('/').includes('..') || n.startsWith('/')) throw new Error('invalid shell asset ' + n);
        const file = resolve(HERE, 'dist', n);
        if (!existsSync(file)) throw new Error('missing shell asset ' + n);
        hash.update(readFileSync(file));
      }
      const rev = hash.digest('hex').slice(0, 12);
      const final = withBundles.replace(/const VERSION = '(yalla-v\d+)'/, `const VERSION = '$1-${rev}'`);
      if (final === withBundles) throw new Error('worker version not found');
      writeFileSync(sw, final);
    },
  };
}

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [copyStatic()],
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2020', assetsDir: '.', assetsInlineLimit: 0, sourcemap: false },
  server: { port: 5173, fs: { allow: [ROOT] } },
});
