// Where the student is, kept for this tab only. A refresh, or a phone that reloads the page by itself,
// comes back to the same page, the same card or question, and the same height. A new tab starts at home.
import { useEffect, useRef, useState } from 'react';
const KEY = 'spot';
let s = (() => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } })(), want = 0;   // want: the height still to go back to
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window */ } };

export const spot = () => s;
export const place = p => { s = { ...s, ...p }; save(); };
// the student moved somewhere else: what was kept inside the page that was left is dropped
export const leave = () => { want = 0; s.k = {}; s.y = 0; save(); };
export const forget = () => { want = 0; s = {}; inner = null; save(); };

// the pages before this one, for the back button: each with what was open in it and its height. The last 20, kept in this tab.
// A test under way, and a step of a plan that is over, are not pages to come back to
const NOT = ['quiz', 'game', 'duel', 'films'], same = (a, b) => a.page === b.page && a.sub === b.sub && (a.about || '') === (b.about || '');
let inner = null;
export function track(to) { if (!s.page || NOT.includes(s.page) || same(s, to)) return; const { trail = [], ...here } = s; s.trail = [...trail, { ...here, y: Math.round(scrollY) }].slice(-20); save(); }
export const canBack = () => !!s.trail?.length;
export const before = () => { const l = [...(s.trail || [])], p = l.pop(); s.trail = l; save(); return p; };
// something opened inside a page (a question of a list): the back button closes it first
export const closeInner = () => { if (!inner) return false; inner(); return true; };
export function useInner(on, close) { const f = useRef(close); f.current = close; useEffect(() => { if (!on) return; const g = () => f.current(); inner = g; return () => { if (inner === g) inner = null; }; }, [on]); }
// something inside a page: which card, which tab
export const recall = name => name ? s.k?.[name] : undefined;
export const keep = (name, v) => { if (name) { (s.k ??= {})[name] = v; save(); } };
export function useKept(name, initial) {
  const [v, set] = useState(() => recall(name) !== undefined ? recall(name) : typeof initial === 'function' ? initial() : initial);
  useEffect(() => keep(name, v), [v]);
  return [v, set];
}

// back to a page that was left for another one: what was open inside it, and the height (call it right after go())
export function restore(k, y) { s.k = { ...k }; s.y = y; save(); scrollBack(y); }

// the height on the page. The browser tries too early, before the page has its content, so it is done here
export function keepScroll() {
  try { history.scrollRestoration = 'manual'; } catch { /* old browser */ }
  let t;
  const note = () => { if (!want) { s.y = Math.round(scrollY); save(); } };
  ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(e => addEventListener(e, () => { want = 0; }, { passive: true }));   // the student took over
  addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(note, 150); }, { passive: true });
  addEventListener('pagehide', note);
  scrollBack(s.y);
}
function scrollBack(y) {
  want = y || 0; const until = Date.now() + 20000;
  // the parts above may still be arriving, so it is put back until the page has stopped growing for a second
  let tall = 0, calm = 0;
  const go = () => { if (!want) return; scrollTo({ top: want, behavior: 'instant' }); const h = document.documentElement.scrollHeight; calm = h === tall && Math.abs(scrollY - want) < 2 ? calm + 1 : 0; tall = h; if (calm >= 8 || Date.now() > until) want = 0; else setTimeout(go, 120); };
  go();
}
