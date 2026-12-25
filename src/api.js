import { createClient } from '@supabase/supabase-js';
export const URL_ = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_KEY;
export const sb = createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'dof3a' } });
const email = u => `${u.trim().toLowerCase()}@users.invalid`;

export async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args);
  if (error) { const e = new Error(error.message || 'net'); e.status = error.code; throw e; }
  return data;
}
export async function login(username, password) {
  const { error } = await sb.auth.signInWithPassword({ email: email(username), password });
  if (error) throw new Error(error.status === 400 ? 'wrong' : error.status === 429 ? 'slow' : 'net');
}
export async function register(f) {
  let r;
  try { r = await (await fetch(`${URL_}/functions/v1/signup`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify({ username: f.username, password: f.password, phone: f.phone }) })).json(); } catch { throw new Error('net'); }
  if (r.error) throw new Error(r.error);
  await login(f.username, f.password);
}
// Google shows only when it is switched on in Supabase and the page has a real address to come back to
export const googleOn = async () => { try { return /^https?:$/.test(location.protocol) && !!(await (await fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY } })).json()).external.google; } catch { return false; } };
export async function google() {
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) throw new Error('net');
}
export async function finish(username, phone) { const r = await rpc('finish_profile', { p_username: username, p_phone: phone }); if (r !== 'ok') throw new Error(r); }
export const photo = path => path ? `${URL_}/storage/v1/object/public/avatars/${path}` : '';

// Redraws the picture at 192px. This also drops hidden data such as the place where it was taken.
export async function shrink(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), n = 192, c = document.createElement('canvas'); c.width = c.height = n;
  const s = Math.min(img.width, img.height), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n);
  g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, n, n);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('photo')), 'image/jpeg', .82));
}
// A page of handwriting: big enough to read, small enough for mobile data. This drops the place and time of the photo too.
export async function page(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); img.close();
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('photo')), 'image/jpeg', .82));
}
export async function grade(id, blob) {
  const image = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(blob); }), { data } = await sb.auth.getSession(); let r;
  try { r = await (await fetch(`${URL_}/functions/v1/grade`, { method: 'POST', headers: { apikey: KEY, authorization: `Bearer ${data.session?.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ id, image }) })).json(); } catch { throw new Error('net'); }
  if (r.error) throw new Error(r.error);
}
export async function setPhoto(id, blob, old) {
  const path = `${id}/${Date.now()}.jpg`, box = sb.storage.from('avatars');
  const { error } = await box.upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw new Error('photo');
  await rpc('set_avatar', { p_path: path }); if (old) await box.remove([old]);
  return path;
}
export async function removeAccount(me) {
  if (me.avatar) await sb.storage.from('avatars').remove([me.avatar]);
  await rpc('delete_me'); await sb.auth.signOut({ scope: 'local' });
}

// Each subject is over half a megabyte, so it is kept on the device until its version changes.
const store = (mode, f) => new Promise((ok, no) => {
  const o = indexedDB.open('dof3a', 1); o.onupgradeneeded = () => o.result.createObjectStore('content'); o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction('content', mode), r = f(t.objectStore('content')); t.oncomplete = () => { o.result.close(); ok(r.result); }; t.onerror = t.onabort = () => no(t.error); };
});
export async function content(key, version) {
  try { const c = await store('readonly', s => s.get(key)); if (c && c.version === version) return c; } catch { /* read it again */ }
  const c = await rpc('content', { p_subject: key });
  store('readwrite', s => s.put(c, key)).catch(() => { /* storage is full or private: fine */ });
  return c;
}
