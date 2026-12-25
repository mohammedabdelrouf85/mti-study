// How far this student got in each part of the explanation, kept on this device.
const KEY = me => `lessons:${me.id}`;
export const seen = me => { try { return JSON.parse(localStorage.getItem(KEY(me))) || {}; } catch { return {}; } };
export const mark = (me, id, at, n) => { const s = seen(me), o = s[id] || { at: 0, max: 0 }; try { localStorage.setItem(KEY(me), JSON.stringify({ ...s, [id]: { at, max: Math.min(n, Math.max(o.max, at + 1)) } })); } catch { /* private window */ } };
export const unread = (me, l) => Math.max(0, l.n - (seen(me)[l.id]?.max || 0));
