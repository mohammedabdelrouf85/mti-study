import { AuthClient } from '@supabase/auth-js';
import { EN } from './lang.js';
import { send, net, slow, timed } from './net.js';
export const URL_ = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_KEY;
// the sign-in part of Supabase only. The rest of its library is not needed here, and leaving it out makes the site lighter
export const sb = { auth: new AuthClient({ url: `${URL_}/auth/v1`, headers: { apikey: KEY, Authorization: `Bearer ${KEY}` }, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'dof3a', fetch: timed(20000) }) };
// who is signed in on this device, known at once and without the net. A dead line is not a sign-out
export const savedUser = () => { try { return JSON.parse(localStorage.getItem('dof3a')).user.id || null; } catch { return null; } };
const email = u => `${u.trim().toLowerCase()}@users.invalid`;

// calls that only read: a lost answer is asked for again. All others change something, so they are sent once
const READS = new Set('many admin_find admin_user admin_opinions my_moods survey_due admin_confused asks badges bell board challenges closing_ask content duel_view duels easy_list english essay_list essay_state exam_ask exam_list exam_state explain explain_why film_list friend_notes friend_search friends game_board goals hardest home_state hot lesson lesson_list lesson_pic my_closing my_code my_harvest my_misses my_notes my_progress my_support notices parts past_board pictures post_says posts profile readiness result_ask search show show_list site_stats source_ask study_board subject_state wheel_state why_wrong'.split(' '));
// calls that can travel together. A page asks for up to ten things as it opens: what is asked for at the same moment goes in one trip (public.many in 0083_speed.sql has the same names).
// What is slow, big or changes something goes alone
const PACK = new Set('asks badges board challenges closing_ask duels easy_list exam_ask goals hardest home_state hot hour_ask lesson_list my_code my_major my_misses my_moods night_sync parts pictures plan_sync profile readiness result_ask show_list source_ask study_board subject_state survey_due'.split(' '));
const LIVE = new Set(['touch', 'rate_card', 'save_exam', 'exam_answer', 'night_sync', 'plan_sync', 'support_seen', 'lesson_sync', 'film_start']);   // still sent when the page closes right after them
export const writes = { n: 0 };   // goes up with every change, so an older answer is not put over a newer one
async function one(name, args, again = true) {
  const { data: { session } } = await sb.auth.getSession(); if (!session && savedUser()) throw net();   // the key could not be renewed: the line, not the student
  const read = READS.has(name) || name.startsWith('admin_') && !args; if (!read && !['touch', 'saw_slide', 'my_goal', 'night_sync', 'plan_sync', 'support_seen', 'lesson_sync', 'film_start'].includes(name)) writes.n++;
  const r = await send(`${URL_}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json', ...(session && { authorization: `Bearer ${session.access_token}` }) }, body: JSON.stringify(args || {}), keepalive: LIVE.has(name) }, { tries: read ? 3 : 1, ms: name === 'show' || name.startsWith('admin_') ? 90000 : 25000 });
  let x = null; try { x = r.text ? JSON.parse(r.text) : null; } catch { throw net(); }
  if (r.ok) return x;
  if (r.status === 401 && session && again) { const { data } = await sb.auth.refreshSession().catch(() => ({})); if (data?.session) return one(name, args, false); }   // a clock that is wrong keeps an old key too long
  const e = new Error(x?.message || 'net'); e.status = x?.code; throw e;
}
let queue = [], alone = false;   // alone: the database does not have it
async function go() {
  const list = queue, same = {}; queue = []; if (!list.length) return; for (const c of list) (same[JSON.stringify([c.name, c.args])] ||= []).push(c);   // asked for twice at once: one answer for both
  const all = Object.values(same), single = c => Promise.all(c.map(x => one(x.name, x.args).then(x.ok, x.no)));
  if (all.length === 1 && all[0].length === 1 || alone) return all.forEach(single);
  let r; try { r = await one('many', { p_calls: all.map(([c]) => ({ f: c.name, a: c.args || {} })) }); if (r?.length !== all.length) throw new Error('many'); }
  catch (e) { if (e.status === 'PGRST202') alone = true; if (e.message === 'net') list.forEach(c => c.no(e)); else all.forEach(single); return; }   // anything but a dead line: each one goes by itself, and gets its own answer
  all.forEach((c, i) => c.forEach((x, n) => { if (r[i].c) x.no(Object.assign(new Error(r[i].e || 'net'), { status: r[i].c })); else x.ok(n ? structuredClone(r[i].v) : r[i].v); }));
}
const call = (name, args) => !PACK.has(name) || args?.p_state ? one(name, args) : new Promise((ok, no) => { queue.push({ name, args, ok, no }); if (queue.length === 1) setTimeout(go, 10); else if (queue.length === 20) go(); });
// The English version. The database keeps the Arabic texts of the course and, beside them, their English line by line.
// Whatever a call returns, its Arabic lines are swapped here; one without English (a message from a person) stays as it is.
const AR = /[\u0600-\u06ff]/, known = new Map(), partly = new WeakSet();   // partly: some of its English did not arrive
async function english(x) {
  const want = new Set(), look = (v, k) => {
    if (typeof v === 'string') { if (AR.test(v)) v.split('\n').forEach(l => AR.test(l) && !known.has(l) && want.add(l)); return; } if (!v || typeof v !== 'object') return;
    if (Array.isArray(v) && v.length === 2 && ['q', 'a', 'title'].includes(k)) { v[1] = Array.isArray(v[1]) ? [] : ''; look(v[0]); return; }   // [English, Arabic]
    for (const i in v) look(v[i], Array.isArray(v) ? '' : i);
  };
  look(x); const list = [...want], parts = []; for (let i = 0; i < list.length; i += 400) parts.push(list.slice(i, i + 400));
  const work = async () => { for (let part; (part = parts.pop());) try { const r = await call('english', { p_texts: part }); part.forEach(l => known.set(l, r[l] ?? l)); } catch { full = false; /* the Arabic stays, and is asked for again next time */ } };
  let full = true; await Promise.all([work(), work(), work()]);
  const swap = v => { if (typeof v === 'string') return AR.test(v) ? v.split('\n').map(l => (known.get(l) ?? l).replace(/^\u0637\u0627\u0644\u0628 (\d+)$/, 'Student $1')).join('\n') : v; if (v && typeof v === 'object') for (const i in v) v[i] = swap(v[i]); return v; };
  const out = swap(x); if (!full && out && typeof out === 'object') partly.add(out); return out;
}
export const rpc = async (name, args) => { const x = await call(name, args); return EN && !['lesson_pic', 'admin_backup', 'my_notes', 'note_save', 'note_share', 'friend_notes', 'post_send', 'post_says', 'posts', 'admin_posts', 'admin_user', 'admin_find', 'asks', 'admin_asks', 'night_sync', 'plan_sync'].includes(name) ?   /* a student's own words are never touched */ english(x) : x; };
// what the student did in a subject. "fix" comes as seconds until the points of a mistake can be taken, and is kept as a time
export async function subjectState(k) { const s = await rpc('subject_state', { p_subject: k }), now = Date.now(); return { ...s, fix: Object.fromEntries(Object.entries(s.fix || {}).map(([q, n]) => [q, now + n * 1000])) }; }
export async function login(username, password) {
  const { error } = await sb.auth.signInWithPassword({ email: email(username), password });
  if (error) throw new Error(error.status === 400 ? 'wrong' : error.status === 429 ? 'slow' : 'net');
}
// the address this account signs in with. For a username account it is made from the name, and only Google's is a real one
export const myEmail = async () => (await sb.auth.getSession()).data.session?.user.email || '';
// A new password from inside the site. The current one is asked for first, so an open phone in another hand is not enough.
// Signing in with it again also gives the fresh session that Supabase may want for this. Other devices are then signed out.
export async function changePassword(current, password) {
  const bad = (error, wrong) => new Error(error.status === 400 && wrong ? wrong : error.status === 429 ? 'slow' : 'net');
  const who = await myEmail(); if (!who) throw new Error('no_session');
  const a = await sb.auth.signInWithPassword({ email: who, password: current }); if (a.error) throw bad(a.error, 'wrong_now');
  const b = await sb.auth.updateUser({ password, current_password: current });
  if (b.error) throw b.error.code === 'same_password' ? new Error('same_password') : b.error.code === 'weak_password' ? new Error('weak') : bad(b.error);
  await sb.auth.signOut({ scope: 'others' }).catch(() => { /* the password did change */ });
}
// the recovery code of a forgotten password
export async function setPassword(username, code, password) {
  let r; try { r = await (await timed(75000)(`${URL_}/functions/v1/reset`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify({ username, code, password }) })).json(); } catch { throw new Error('net'); }
  if (r.error) throw new Error(r.error);
}
// makes the account (new), finishes a Google one (finish) or changes the name (rename). The name is reviewed there
async function signup(body) {
  const { data } = await sb.auth.getSession(); let r;
  try { r = await (await timed(75000)(`${URL_}/functions/v1/signup`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json', ...(data.session && { authorization: `Bearer ${data.session.access_token}` }) }, body: JSON.stringify(body) })).json(); } catch { throw new Error('net'); }
  if (r.error) throw new Error(r.error);
  return r;
}
// an account that was made just now on this page. The first load takes it straight to its first question (main.jsx), once
let made = false;
export const justMade = () => { const was = made; made = false; return was; };
export const setGender = g => rpc('set_gender', { p_gender: g });
export const setPicture = k => rpc('set_picture', { p_pic: k });
export async function register(f) { await signup({ action: 'new', username: f.username, password: f.password, phone: f.phone }); made = true; await login(f.username, f.password); }
// Google shows only when it is switched on in Supabase and the page has a real address to come back to
export const googleOn = async () => { try { return /^https?:$/.test(location.protocol) && !!(await (await timed(10000)(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } })).json()).external.google; } catch { return false; } };
export async function google() {
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) throw new Error('net');
}
export const finish = async (username, phone) => { await signup({ action: 'finish', username, phone }); made = true; };
export const rename = username => signup({ action: 'rename', username });
// A page of handwriting: big enough to read, small enough for mobile data. This drops the place and time of the photo too.
export async function page(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); img.close();
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('photo')), 'image/jpeg', .82));
}
// a picture drawn again: turned a quarter, or several pages one under the other, always small enough to be sent
async function draw(w, h, paint) {
  for (let k = 1, q = .82; ; k *= .85, q = Math.max(.6, q - .06)) {
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); paint(g);
    const b = await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('photo')), 'image/jpeg', q)); if (b.size < 2e6 || k < .4) return b;
  }
}
export async function turn(blob) {
  const img = await createImageBitmap(blob);
  try { return await draw(img.height, img.width, g => { g.translate(img.height, 0); g.rotate(Math.PI / 2); g.drawImage(img, 0, 0); }); } finally { img.close(); }
}
export async function join(blobs) {
  if (blobs.length === 1) return blobs[0];
  const all = await Promise.all(blobs.map(b => createImageBitmap(b))), w = Math.max(...all.map(i => i.width));
  try { return await draw(w, all.reduce((n, i) => n + i.height + 24, -24), g => { let y = 0; for (const i of all) { g.drawImage(i, 0, y); y += i.height; g.fillStyle = '#888'; g.fillRect(0, y + 10, w, 4); y += 24; } }); } finally { all.forEach(i => i.close()); }
}
// what is marked: the photo of a paper (a blob), or the text that was typed
export async function grade(id, answer) {
  const sent = typeof answer === 'string' ? { answer } : { image: await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(answer); }) }, { data } = await sb.auth.getSession(); let r;
  try { r = await (await timed(75000)(`${URL_}/functions/v1/grade`, { method: 'POST', headers: { apikey: KEY, authorization: `Bearer ${data.session?.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ id, ...sent, ...(EN && { lang: 'en' }) }) })).json(); } catch { throw new Error('net'); }
  if (r.error) throw new Error(r.error);
}
export async function removeAccount(me) {
  const { StorageClient } = await import('@supabase/storage-js'), { data: { session } } = await sb.auth.getSession();
  const box = new StorageClient(`${URL_}/storage/v1`, { apikey: KEY, Authorization: `Bearer ${session?.access_token}` }).from('avatars'), { data } = await box.list(me.id); if (data?.length) await box.remove(data.map(x => `${me.id}/${x.name}`));   // photos from before 25 December 2026
  await rpc('delete_me'); await sb.auth.signOut({ scope: 'local' });
}

// Each subject is over half a megabyte, so it is kept on the device until its version changes.
const store = (mode, f) => new Promise((ok, no) => {
  setTimeout(no, 3000, new Error('storage'));   // some browsers never answer: the server is asked instead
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
// the animated explanations in the language of the page: which slides of a subject have one (asked once), and one of them, kept on the device too
const lists = {}, p_lang = EN ? 'en' : 'ar';
export const shows = subject => lists[subject] ||= rpc('show_list', { p_subject: subject, p_lang }).catch(() => { delete lists[subject]; return {}; });
export async function show(id, version) {
  const k = `show:${EN ? 'en:' : ''}${id}`;
  try { const c = await store('readonly', s => s.get(k)); if (c?.version === version) return c; } catch { /* read it again */ }
  const c = { version, ...await rpc('show', { p_id: id, p_lang }) };
  store('readwrite', s => s.put(c, k)).catch(() => { /* storage is full or private: fine */ });
  return c;
}
const coming = {};   // a subject that is on its way is asked for once
const raw = (key, version) => coming[key + version] ||= (async () => {
  let c; try { c = await store('readonly', s => s.get(key)); } catch { /* read it again */ }
  if (c?.version !== version) { c = await call('content', { p_subject: key }); store('readwrite', s => s.put(c, key)).catch(() => { /* storage is full or private: fine */ }); }
  return c;
})().finally(() => { delete coming[key + version]; });
export async function content(key, version) {   // kept as it came, so both languages can use it, and its English beside it for a day
  if (!EN) return raw(key, version);
  const k = `en:${key}`; try { const c = await store('readonly', s => s.get(k)); if (c?.version === version && Date.now() - c.at < 864e5) return c.data; } catch { /* make it again */ }
  const data = await english(structuredClone(await raw(key, version)));
  if (!partly.has(data)) store('readwrite', s => s.put({ version, at: Date.now(), data }, k)).catch(() => { /* fine */ });
  return data;
}
// brings a subject to the device before it is opened, when the net is good enough
export const warm = (key, version) => { if (!slow()) content(key, version).catch(() => { /* it is read when it is opened */ }); };

// the last state of the student on this device, so the site opens at once and the fresh one takes its place when it arrives. The phone number stays out
export const lastHome = () => { try { const x = JSON.parse(localStorage.getItem('home')); return x.id === savedUser() ? x : null; } catch { return null; } };
export const keepHome = m => { try { if (m) localStorage.setItem('home', JSON.stringify({ ...m, phone: '' })); else localStorage.removeItem('home'); } catch { /* private window */ } };
