// The site on the device (built by vite.config.js, which fills FILES). Files with a hash in their name never change, so they are read from the device.
// The page itself is asked from the net first, so an update arrives with the next opening; a slow or dead line gets the kept one.
// The browser's own kept page is never taken for the new one ('no-cache'): it names files that an update has removed, and Safari gives it out however old it is.
// It never touches the server's answers (another address) or the music. To switch it off for everyone: publish a sw.js that deletes its caches and calls self.registration.unregister().
const FILES = __FILES__, NOW = 'site', HOME = new URL('./', self.location).href;
const put = async (q, r) => { if (r.ok && r.type === 'basic') await (await caches.open(NOW)).put(q, r); };

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil((async () => {
  const c = await caches.open(NOW); try { await put(HOME, await fetch(HOME, { cache: 'no-cache' })); } catch { /* the next opening brings it */ } for (const f of FILES) { const u = HOME + f, same = f === 'splash.js'; try { if (same || !(await c.match(u))) await put(u, await fetch(u, same ? { cache: 'no-cache' } : {})); } catch { return; } }   // one by one, behind what the student is doing. What did not arrive is kept when it is used
})()); });

// keeps the files of this version and of the one before it: a page that is still open may ask for them
self.addEventListener('activate', e => e.waitUntil((async () => {
  await self.clients.claim(); const c = await caches.open(NOW), key = HOME + '_versions', old = await c.match(key).then(r => r ? r.json() : []), all = [FILES, ...old.filter(x => x.join() !== FILES.join())].slice(0, 3);
  await c.put(key, new Response(JSON.stringify(all))); const keep = new Set(all.flat().filter(f => f.endsWith('.js') || f.endsWith('.css')).map(f => HOME + f));
  for (const q of await c.keys()) if (/\/assets\/.*\.(js|css)$/.test(q.url) && !keep.has(q.url)) await c.delete(q);
})()));

const wait = ms => new Promise((_, no) => setTimeout(no, ms));
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== self.location.origin || !q.url.startsWith(HOME) || u.pathname.includes('/music/') || q.headers.has('range')) return;
  if (q.mode === 'navigate') {
    const page = u.origin + u.pathname; if (page !== HOME && page !== HOME + 'index.html') return;
    const fresh = fetch(q.url, { cache: 'no-cache', redirect: 'manual' }).then(r => { e.waitUntil(put(HOME, r.clone()).catch(() => {})); return r; });
    e.waitUntil(fresh.catch(() => {})); e.respondWith((u.searchParams.has('fresh') ? fresh : Promise.race([fresh, wait(3000)])).catch(async () => await caches.match(HOME) || fresh)); return;
  }
  if (u.pathname.includes('/assets/')) { e.respondWith((async () => { const c = await caches.match(q); if (c) return c; const r = await fetch(q); if (r.ok) e.waitUntil(put(q, r.clone()).catch(() => {})); return r; })()); return; }
  // icons, the opening screen and the like: what is kept, and the new one for the next time
  if (/\.(js|png|svg|webp|webmanifest)$/.test(u.pathname) && !u.pathname.endsWith('/sw.js')) { const fresh = fetch(q).then(r => { e.waitUntil(put(q, r.clone()).catch(() => {})); return r; }); e.waitUntil(fresh.catch(() => {})); e.respondWith(caches.match(q).then(c => c || fresh)); }
});
