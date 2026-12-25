// Runs first: the language is known before anything else is read, and the English texts are downloaded only for the English version.
import { EN, learn } from './lang.js';
try { const u = new URL(location), l = u.searchParams.get('lang'); if (l === 'en' || l === 'ar') { u.searchParams.delete('lang'); localStorage.setItem('lang', l); history.replaceState(null, '', u); if ((l === 'en') !== EN) location.reload(); } } catch { /* a file on the device */ }
if (EN) { document.documentElement.lang = 'en'; document.documentElement.dir = 'ltr'; }
const start = async () => { if (EN) learn((await import('./en.js')).default); await import('./main.jsx'); };
start();
