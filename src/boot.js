// Runs first: the language is known before anything else is read, and the English texts are downloaded only for the English version.
import { EN, learn } from './lang.js';
try { const u = new URL(location), l = u.searchParams.get('lang'); if (l === 'en' || l === 'ar') { u.searchParams.delete('lang'); localStorage.setItem('lang', l); history.replaceState(null, '', u); if ((l === 'en') !== EN) location.reload(); } } catch { /* a file on the device */ }
if (EN) { document.documentElement.lang = 'en'; document.documentElement.dir = 'ltr'; }
const start = async () => { if (EN) learn((await import('./en.js')).default); await import('./main.jsx'); };
start();
// keeps the site's files on the device (scripts/sw.js): the next opening does not wait for the net
if (import.meta.env.PROD && import.meta.env.MODE !== 'one' && window.top === window.self && 'serviceWorker' in navigator) addEventListener('load', () => setTimeout(() => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => { /* the site works without it */ }), 3000));
