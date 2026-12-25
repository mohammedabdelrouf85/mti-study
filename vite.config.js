import { defineConfig, loadEnv } from 'vite';
import { readFileSync } from 'node:fs';
import { english } from './scripts/lang.js';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
// "npm run build" makes the folder to host (works on GitHub Pages). "npm run build:one" makes one file that opens with a double click.
const csp = url => ({ name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: ${url}; media-src 'self' data: blob:; connect-src ${url}; manifest-src 'self'; base-uri 'none'; form-action 'self'` } }, { tag: 'meta', injectTo: 'head-prepend', attrs: { name: 'referrer', content: 'no-referrer' } }] });
// the one-file copy has no files beside it, so its icon and its opening screen go inside the page
const icon = { name: 'icon', transformIndexHtml: h => h.replace(/<script src="[^"]*splash\.js"><\/script>/, () => `<script>${readFileSync('public/splash.js', 'utf8')}</script>`).replace(/<link rel="(icon|apple-touch-icon|manifest)"[^>]*>\n/g, '').replace('<title>', `<link rel="icon" href="data:image/svg+xml;base64,${readFileSync('public/icon.svg', 'base64')}"><title>`) };
export default defineConfig(({ mode }) => mode === 'one' ? { plugins: [english(), react(), icon, viteSingleFile()], build: { outDir: 'one', assetsInlineLimit: 1e8 }, publicDir: false }
  : { base: './', plugins: [english(), react(), csp(loadEnv(mode, process.cwd()).VITE_SUPABASE_URL)], build: { chunkSizeWarningLimit: 700 } });
