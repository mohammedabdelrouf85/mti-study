// Runs first: the language of the explanations is known before anything else is read, and the texts of the pages are here before the first one is drawn.
import { EN, learn } from './lang.js';
try { const u = new URL(location), l = u.searchParams.get('lang'); if (l === 'en' || l === 'ar') { u.searchParams.delete('lang'); localStorage.setItem('lang', l); history.replaceState(null, '', u); if ((l === 'en') !== EN) location.reload(); } } catch { /* a file on the device */ }
const start = async () => { learn((await import('./en.js')).default); await import('./main.jsx'); };
start();
