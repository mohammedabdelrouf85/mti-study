// The cartoon pictures. A page knows students by their shown name, so the pictures are asked for by name:
// all the names that appear together go in one call, and an answer is kept for a few minutes.
import { useEffect, useSyncExternalStore } from 'react';
import { rpc } from './api.js';
import { EN } from './lang.js';
export const PICS = ['b1', 'b2', 'b3', 'g1', 'g2', 'g3'];
export const picFile = k => `${import.meta.env.BASE_URL}avatars/${k}.webp`;
const known = new Map(), subs = new Set(), want = new Set(), OLD = 3e5; let timer = 0;
const CROWN = String.fromCodePoint(0x1f451);   // beside the pictures, the answer says which of the asked names is the owner of the site
const tell = () => subs.forEach(f => f()), sub = f => { subs.add(f); return () => subs.delete(f); };
const STUDENT = String.fromCharCode(0x637, 0x627, 0x644, 0x628);
// a name that is still being reviewed shows as this word and a number. The English version shows the word in English: server() gives the name the database knows, local() the one of the page
export const server = n => n.replace(/^Student (\d+)$/, `${STUDENT} $1`), local = n => EN && n.startsWith(`${STUDENT} `) ? n.replace(STUDENT, 'Student') : n;
async function flush() {
  timer = 0; const names = [...want].slice(0, 500); names.forEach(n => want.delete(n)); if (want.size) timer = setTimeout(flush, 30);
  try { const r = await rpc('pictures', { p_names: names.map(server) }); names.forEach(n => known.set(n, { k: r[server(n)] || null, own: r[CROWN] === server(n), at: Date.now() })); tell(); } catch { /* the letter stays, and the next time asks again */ }
}
const ask = n => { const x = known.get(n); if (!n || (x && Date.now() - x.at < OLD)) return; want.add(n); timer ||= setTimeout(flush, 30); };
// after the student changes their own picture, or boy or girl
export const setPic = (n, k) => { known.set(n, { ...known.get(n), k, at: Date.now() }); tell(); };
export const askPic = n => { known.delete(n); ask(n); };
export function usePic(n) { useEffect(() => ask(n), [n]); return useSyncExternalStore(sub, () => known.get(n)?.k || null); }
export function useOwner(n) { useEffect(() => ask(n), [n]); return useSyncExternalStore(sub, () => !!known.get(n)?.own); }
// for a picture that is drawn (the story cards): known once the name has been on the screen
export const isOwner = n => !!known.get(n)?.own;
