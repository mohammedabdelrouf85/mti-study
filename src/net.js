// The network under every call. A weak connection must never leave the page waiting for ever:
// each try has an end, reading is tried again by itself, and writing waits a little for the net to come back before it says it failed.
const nap = ms => new Promise(r => setTimeout(r, ms));
export const net = m => new Error(m || 'net');
// a connection where big files should wait until they are asked for
export const slow = () => { const c = navigator.connection; return !!c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || '')); };
// the device says that it has no net at all: wait for it, but not for long
const online = ms => navigator.onLine !== false ? Promise.resolve() : new Promise((ok, no) => {
  const t = setTimeout(() => { removeEventListener('online', yes); no(Object.assign(net(), { off: true })); }, ms), yes = () => { clearTimeout(t); ok(); }; addEventListener('online', yes, { once: true });
});
// the usual fetch, with an end
export const timed = ms => (url, o) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return fetch(url, { ...o, signal: c.signal }).finally(() => clearTimeout(t)); };
// one try: the answer and its body, inside the time. Only a dead line or a server that is down is an error here; what the server says is for the caller
async function once(url, o, ms) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { ...o, signal: c.signal }), text = await r.text(); if (r.status >= 502 && r.status <= 504) throw net(); return { ok: r.ok, status: r.status, text }; }
  catch { throw net(); } finally { clearTimeout(t); }
}
export async function send(url, o, { tries = 1, ms = 25000 } = {}) {
  for (let i = 1; ; i++) {
    try { await online(tries > 1 ? 1500 : 8000); return await once(url, o, ms); } catch (e) { if (i >= tries || e.off) throw e; await nap(500 * 2 ** i * (.7 + Math.random() * .6)); }
  }
}
