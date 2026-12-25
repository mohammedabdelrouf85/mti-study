import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
// "npm run build" makes the folder to host (works on GitHub Pages). "npm run build:one" makes one file that opens with a double click.
const csp = url => ({ name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: ${url}; connect-src ${url}; base-uri 'none'; form-action 'self'` } }, { tag: 'meta', injectTo: 'head-prepend', attrs: { name: 'referrer', content: 'no-referrer' } }] });
export default defineConfig(({ mode }) => mode === 'one' ? { plugins: [react(), viteSingleFile()], build: { outDir: 'one', assetsInlineLimit: 1e8 }, publicDir: false }
  : { base: './', plugins: [react(), csp(loadEnv(mode, process.cwd()).VITE_SUPABASE_URL)], build: { chunkSizeWarningLimit: 700 } });
