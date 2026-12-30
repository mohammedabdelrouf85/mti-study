// How far this student got in each part of the explanation: kept on this device, and on the account in the subjects of MARKS (only.js).
// at: the slide, max: how many were seen, done: marked as finished, t: when, u: 0 after the account has it
import { rpc } from './api.js';
import { marks } from './only.js';
const KEY = me => `lessons:${me.id}`, put = (me, s) => { try { localStorage.setItem(KEY(me), JSON.stringify(s)); } catch { /* private window */ } };
export const seen = me => { try { return JSON.parse(localStorage.getItem(KEY(me))) || {}; } catch { return {}; } };
const save = (me, id, x) => { const s = seen(me); put(me, { ...s, [id]: { at: 0, max: 0, ...s[id], ...x, t: Date.now(), u: 1 } }); later(me, id.split('_')[0]); };
export const mark = (me, id, at, n) => save(me, id, { at, max: Math.min(n, Math.max(seen(me)[id]?.max || 0, at + 1)) });
export const setDone = (me, id, done) => save(me, id, { done });
export const read = (me, l) => { const s = seen(me)[l.id]; return s?.done ? l.n : Math.min(l.n, s?.max || 0); };
export const unread = (me, l) => l.n - read(me, l);
// the part to go on with: the last one that was opened and is not finished
export const lastRead = (me, list) => { const s = seen(me); return list.filter(l => s[l.id] && unread(me, l) > 0).sort((a, b) => (s[b.id].t || 0) - (s[a.id].t || 0))[0]; };

// what the account has: the later of the two stays
export const take = (me, got) => { if (!me || !got) return; const s = seen(me); for (const [id, [at, max, done, t]] of Object.entries(got)) { const o = s[id]; s[id] = o && (o.t || 0) > t ? { ...o, max: Math.max(o.max, max) } : { at, max: Math.max(max, o?.max || 0), done, t, u: o && o.max > max ? 1 : 0 }; } put(me, s); };
let timer;
const later = (me, sub) => { if (!marks(sub)) return; clearTimeout(timer); timer = setTimeout(() => sync(me, sub), 2500); };
export const sync = (me, sub) => {
  if (!marks(sub)) return; clearTimeout(timer); const l = Object.entries(seen(me)).filter(([id, x]) => id.startsWith(`${sub}_`) && x.u !== 0); if (!l.length) return;
  rpc('lesson_sync', { p_subject: sub, p_marks: Object.fromEntries(l.map(([id, x]) => [id, [x.at, x.max, !!x.done, x.t || 0]])) }).then(() => { const s = seen(me); l.forEach(([id, x]) => { if (s[id]?.t === x.t) s[id].u = 0; }); put(me, s); }).catch(() => {});   // it goes with the next one
};
