import { createClient } from '@supabase/supabase-js';
import { EN } from './lang.js';
export const URL_ = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_KEY;
export const sb = createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'dof3a' } });
const email = u => `${u.trim().toLowerCase()}@users.invalid`;

async function call(name, args) {
  const { data, error } = await sb.rpc(name, args);
  if (error) { const e = new Error(error.message || 'net'); e.status = error.code; throw e; }
  return data;
}
// The database keeps the Arabic texts of the course and, beside them, their English line by line.
// Whatever a call returns, its Arabic lines are swapped here; one without English (a message from a person) stays as it is.
// What explains the course (EXPLAINS) stays in Arabic until the student asks for English explanations.
const AR = /[\u0600-\u06ff]/, known = new Map(), EXPLAINS = new Set(['q', 'a', 'n', 'why', 'ex', 'tip', 'tr', 'result', 'scene']);
async function english(x) {
  const want = new Set(), stays = k => !EN && EXPLAINS.has(k), look = (v, k) => {
    if (typeof v === 'string') { if (AR.test(v)) v.split('\n').forEach(l => AR.test(l) && !known.has(l) && want.add(l)); return; } if (!v || typeof v !== 'object') return;
    if (Array.isArray(v) && v.length === 2 && ['q', 'a', 'title'].includes(k)) { v[1] = Array.isArray(v[1]) ? [] : ''; look(v[0]); return; }   // [English, Arabic]
    for (const i in v) if (!stays(i)) look(v[i], Array.isArray(v) ? '' : i);
  };
  look(x); const list = [...want];
  for (let i = 0; i < list.length; i += 400) { const part = list.slice(i, i + 400); try { const r = await call('english', { p_texts: part }); part.forEach(l => known.set(l, r[l] ?? l)); } catch { /* the Arabic stays, and is asked for again next time */ } }
  const swap = v => { if (typeof v === 'string') return AR.test(v) ? v.split('\n').map(l => (known.get(l) ?? l).replace(/^\u0637\u0627\u0644\u0628 (\d+)$/, 'Student $1')).join('\n') : v; if (v && typeof v === 'object') for (const i in v) if (!stays(i)) v[i] = swap(v[i]); return v; };
  return swap(x);
}
export const rpc = async (name, args) => { const x = await call(name, args); return name !== 'english' && name !== 'lesson_pic' && name !== 'admin_backup' ? english(x) : x; };
// what the student did in a subject. "fix" comes as seconds until the points of a mistake can be taken, and is kept as a time
export async function subjectState(k) { const s = await rpc('subject_state', { p_subject: k }), now = Date.now(); return { ...s, fix: Object.fromEntries(Object.entries(s.fix || {}).map(([q, n]) => [q, now + n * 1000])) }; }
export async function login(username, password) {
  const { error } = await sb.auth.signInWithPassword({ email: email(username), password });
  if (error) throw new Error(error.status === 400 ? 'wrong' : error.status === 429 ? 'slow' : 'net');
}
// the recovery code of a forgotten password
export async function setPassword(username, code, password) {
  let r; try { r = await (await fetch(`${URL_}/functions/v1/reset`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify({ username, code, password }) })).json(); } catch { throw new Error('net'); }
  if (r.error) throw new Error(r.error);
}
// makes the account (new), finishes a Google one (finish) or changes the name (rename). The name is reviewed there
async function signup(body) {
  const { data } = await sb.auth.getSession(); let r;
  try { r = await (await fetch(`${URL_}/functions/v1/signup`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json', ...(data.session && { authorization: `Bearer ${data.session.access_token}` }) }, body: JSON.stringify(body) })).json(); } catch { throw new Error('net'); }
  if (r.error) throw new Error(r.error);
  return r;
}
// boy or girl. A new account can only be told after it is signed in, so the choice waits here until the first load
let picked = null;
export const setGender = g => rpc('set_gender', { p_gender: g });
export async function savePicked() { if (picked) { const g = picked; picked = null; await setGender(g).catch(() => { /* the home page asks again */ }); } }
export async function register(f) { await signup({ action: 'new', username: f.username, password: f.password, phone: f.phone }); picked = f.gender; await login(f.username, f.password); }
// Google shows only when it is switched on in Supabase and the page has a real address to come back to
export const googleOn = async () => { try { return /^https?:$/.test(location.protocol) && !!(await (await fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } })).json()).external.google; } catch { return false; } };
export async function google() {
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) throw new Error('net');
}
export const finish = (username, phone) => signup({ action: 'finish', username, phone });
export const rename = username => signup({ action: 'rename', username });
// A page of handwriting: big enough to read, small enough for mobile data. This drops the place and time of the photo too.
export async function page(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); img.close();
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('photo')), 'image/jpeg', .82));
}
export async function grade(id, blob) {
  const image = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(blob); }), { data } = await sb.auth.getSession(); let r;
  try { r = await (await fetch(`${URL_}/functions/v1/grade`, { method: 'POST', headers: { apikey: KEY, authorization: `Bearer ${data.session?.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ id, image, ...(EN && { lang: 'en' }) }) })).json(); } catch { throw new Error('net'); }
  if (r.error) throw new Error(r.error);
}
export async function removeAccount(me) {
  const box = sb.storage.from('avatars'), { data } = await box.list(me.id); if (data?.length) await box.remove(data.map(x => `${me.id}/${x.name}`));   // photos from before 25 December 2026
  await rpc('delete_me'); await sb.auth.signOut({ scope: 'local' });
}

// Each subject is over half a megabyte, so it is kept on the device until its version changes.
const store = (mode, f) => new Promise((ok, no) => {
  const o = indexedDB.open('dof3a', 1); o.onupgradeneeded = () => o.result.createObjectStore('content'); o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction('content', mode), r = f(t.objectStore('content')); t.oncomplete = () => { o.result.close(); ok(r.result); }; t.onerror = t.onabort = () => no(t.error); };
});
// the picture of a slide, as an address the page can show. It is kept on the device, so it is downloaded once
export async function picture(id, version) {
  const k = `pic:${id}`;
  try { const c = await store('readonly', s => s.get(k)); if (c?.version === version) return c.src; } catch { /* read it again */ }
  const src = `data:image/webp;base64,${await rpc('lesson_pic', { p_id: id })}`;
  store('readwrite', s => s.put({ version, src }, k)).catch(() => { /* storage is full or private: fine */ });
  return src;
}
// the animated explanations: which slides of a subject have one (asked once), and one of them, kept on the device too
const lists = {};
export const shows = subject => lists[subject] ||= rpc('show_list', { p_subject: subject }).catch(() => { delete lists[subject]; return {}; });
export async function show(id, version) {
  const k = `show:${id}`;
  try { const c = await store('readonly', s => s.get(k)); if (c?.version === version) return c; } catch { /* read it again */ }
  const c = { version, ...await rpc('show', { p_id: id }) };
  store('readwrite', s => s.put(c, k)).catch(() => { /* storage is full or private: fine */ });
  return c;
}
export async function content(key, version) {   // kept as it came, so both languages can use it
  let c; try { c = await store('readonly', s => s.get(key)); } catch { /* read it again */ }
  if (c?.version !== version) { c = await call('content', { p_subject: key }); store('readwrite', s => s.put(c, key)).catch(() => { /* storage is full or private: fine */ }); }
  return english(structuredClone(c));
}
