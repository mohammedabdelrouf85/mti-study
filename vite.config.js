import { defineConfig, loadEnv } from 'vite';
import { readFileSync } from 'node:fs';
import { english } from './scripts/lang.js';
import { updates } from './scripts/updates.js';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
// "npm run build" makes the folder to host (works on GitHub Pages). "npm run build:one" makes one file that opens with a double click.
const csp = url => ({ name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: ${url}; media-src 'self' data: blob: ${url}; connect-src ${url}; manifest-src 'self'; base-uri 'none'; form-action 'self'` } }, { tag: 'meta', injectTo: 'head-prepend', attrs: { name: 'referrer', content: 'no-referrer' } }] });
// the one-file copy has no files beside it, so its icon and its opening screen go inside the page
const icon = { name: 'icon', transformIndexHtml: h => h.replace(/<script src="[^"]*splash\.js"><\/script>/, () => `<script>${readFileSync('public/splash.js', 'utf8')}</script>`).replace(/<link rel="(icon|apple-touch-icon|manifest)"[^>]*>\n/g, '').replace('<title>', `<link rel="icon" href="data:image/svg+xml;base64,${readFileSync('public/icon.svg', 'base64')}"><title>`) };
// the first files are asked for together with the page, not one after the other, and the rest are kept on the device by sw.js
const HEAVY = /\/(en|art|story|stats|scene3d|log)-[^/]*\.js$/;   // kept when they are used, not before
const fast = url => ({ name: 'fast', apply: 'build', enforce: 'post',
  transformIndexHtml: { order: 'post', handler: (_, { bundle }) => {
    const all = Object.values(bundle), main = all.find(c => c.type === 'chunk' && c.facadeModuleId?.endsWith('/src/main.jsx')); if (!main) return;
    const js = new Set(), walk = f => { if (js.has(f)) return; js.add(f); bundle[f]?.imports?.forEach(walk); }; walk(main.fileName);
    const tag = (rel, href, x) => ({ tag: 'link', injectTo: 'head', attrs: { rel, href, ...x } });
    return [tag('preconnect', url, { crossorigin: '' }), ...[...js].map(f => tag('modulepreload', `./${f}`, { crossorigin: '' })), ...[...js].flatMap(f => [...(bundle[f]?.viteMetadata?.importedCss || [])]).map(f => tag('preload', `./${f}`, { as: 'style', crossorigin: '' }))];   // the letters are not in the list: on a weak net they would take the place of the site itself
  } },
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).filter(f => /\.(js|css)$/.test(f) && !HEAVY.test(`/${f}`) || /(alexandria-(arabic|latin)-|aref-ruqaa-arabic).*woff2$/.test(f)).sort();
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: readFileSync('scripts/sw.js', 'utf8').replace('__FILES__', JSON.stringify([...files, 'splash.js'])) });
  } });
export default defineConfig(({ mode }) => mode === 'one' ? { plugins: [updates(), english(), react(), icon, viteSingleFile()], build: { outDir: 'one', assetsInlineLimit: 1e8 }, publicDir: false }
  : { base: './', plugins: [updates(), english(), react(), csp(loadEnv(mode, process.cwd()).VITE_SUPABASE_URL), fast(loadEnv(mode, process.cwd()).VITE_SUPABASE_URL)], build: { chunkSizeWarningLimit: 700, rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }, { name: 'auth', test: /node_modules[\\/]@supabase[\\/]auth-js/ }] } } } } });
