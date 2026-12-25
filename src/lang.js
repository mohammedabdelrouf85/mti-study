// The pages are in English. EN: the explanations are in English too. Without it they are in Arabic, which is the default.
// The choice is kept on this device. A change opens the page again, because many texts are made once.
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
export const EN = read('lang') === 'en';
export function setLang(l) { try { localStorage.setItem('lang', l); } catch { return; } location.reload(); }
let D = {}; export const learn = d => { D = d; };
// the calls that scripts/lang.js puts around every Arabic text
const at = k => D[k], find = (s, f) => {   // the file's own English first. Spaces around a text are kept as they are
  const [, a, m, z] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), t = (f && (at(`${f}|${s}`) ?? at(`${f}|${m}`))) ?? at(s) ?? at(m); if (t === undefined || typeof t === 'function') return t;
  return (/^\s/.test(t) ? '' : a) + t + (/\s$/.test(t) ? '' : z);
};
export const __t = (s, f) => { const x = find(s, f); return typeof x === 'string' ? x : s; };
export const __f = ([s, f], ...a) => { const x = find(s, f); return typeof x === 'function' ? x(...a) : (x ?? s).replace(/\{(\d+)\}/g, (_, i) => a[i]); };
export const __many = n => n !== 1;   // the first form is the plural
export const __side = s => s === 'right' ? 'left' : 'ltr';
