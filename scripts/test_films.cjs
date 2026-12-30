// Explanation films: the list follows the lock of the lessons, and nobody writes through the site. Local Postgres only (it empties the films).
// Usage: PGHOST=.. PGPORT=.. node test_films.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query("delete from media.films; delete from app.lesson_open; delete from auth.users; insert into app.subjects(key) values('fin'),('db1') on conflict do nothing");
  const u = (await a.query("insert into auth.users(email,raw_user_meta_data) values('nour@users.invalid','{\"username\":\"nour\",\"phone\":\"01012345678\"}') returning id")).rows[0].id;
  const run = async (uid, sql, role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); const r = await c.query(sql); return r.rows[0] && Object.values(r.rows[0])[0]; } finally { await c.end(); } };
  const no = async (n, p) => { let e; try { await p; } catch (x) { e = x; } assert(e && /permission denied|no_/.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  await a.query("insert into media.films(id,subject,ord,title,secs,path,essays) values('b','fin',2,'B',60,'v1/b','{}'),('a','fin',1,'A',70,'v1/a','{fin:x}'),('c','db1',1,'C',50,'v1/c','{}')");
  assert.deepEqual(await run(u, "select public.film_list('fin')"), [], 'a closed subject shows its films');
  await a.query("insert into app.lesson_open(subject) values('fin')"); const l = await run(u, "select public.film_list('fin')"); assert.deepEqual(l.map(x => x.id), ['a', 'b']); assert.deepEqual(l[0], { id: 'a', title: 'A', secs: 70, path: 'v1/a', essays: ['fin:x'] });
  assert.deepEqual(await run(u, "select public.film_list('none')"), []); await no('visitor list', run(null, "select public.film_list('fin')", 'anon')); for (const r of ['anon', 'authenticated']) for (const q of ['select * from media.films', 'delete from media.films', "insert into media.films(id,subject,title,secs,path) values('z','fin','Z',9,'z')"]) await no(`${r}: ${q}`, run(u, q, r));
  await a.query('delete from media.films; delete from app.lesson_open; delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
