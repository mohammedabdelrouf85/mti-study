// The cartoon pictures. A page knows students by their shown name, so the pictures are asked for by name:
// all the names that appear together go in one call, and an answer is kept for a few minutes.
import { useEffect, useSyncExternalStore } from 'react';
import { rpc } from './api.js';
export const PICS = ['b1', 'b2', 'b3', 'g1', 'g2', 'g3'];
export const picFile = k => `${import.meta.env.BASE_URL}avatars/${k}.webp`;
const known = new Map(), subs = new Set(), want = new Set(), OLD = 3e5; let timer = 0;
const tell = () => subs.forEach(f => f()), sub = f => { subs.add(f); return () => subs.delete(f); };
const STUDENT = String.fromCharCode(0x637, 0x627, 0x644, 0x628);
const server = n => n.replace(/^Student (\d+)$/, `${STUDENT} $1`);   // the English version shows the word in English
async function flush() {
  timer = 0; const names = [...want].slice(0, 500); names.forEach(n => want.delete(n)); if (want.size) timer = setTimeout(flush, 30);
  try { const r = await rpc('pictures', { p_names: names.map(server) }); names.forEach(n => known.set(n, { k: r[server(n)] || null, at: Date.now() })); tell(); } catch { /* the letter stays, and the next time asks again */ }
}
const ask = n => { const x = known.get(n); if (!n || (x && Date.now() - x.at < OLD)) return; want.add(n); timer ||= setTimeout(flush, 30); };
// after the student changes their own picture, or boy or girl
export const setPic = (n, k) => { known.set(n, { k, at: Date.now() }); tell(); };
export const askPic = n => { known.delete(n); ask(n); };
export function usePic(n) { useEffect(() => ask(n), [n]); return useSyncExternalStore(sub, () => known.get(n)?.k || null); }
