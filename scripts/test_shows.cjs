// Animated explanations: only admins load them, students get them only where the lessons are open.
// Local Postgres only (it empties the lessons). Usage: PGHOST=.. PGPORT=.. node test_shows.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users; delete from app.lessons; delete from app.lesson_pics; delete from app.lesson_open');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const run = async (uid, sql, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); const r = await c.query(sql, x); return r.rows[0] && Object.values(r.rows[0])[0]; } finally { await c.end(); } };
  const as = (uid, f, x = [], role) => run(uid, `select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x, role);
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); return e.message; };
  const [u, adm] = [await mk('nour'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  const page = p => ({ pic: p, t: 'x', src: ['f', 1], tr: ['a'], ex: ['b'], tip: [], size: [4, 3], v: '1' }), mp3 = Buffer.alloc(9000, 5), S = { id: 'db1_np-1', secs: 50, scene: { ttl: 'x', els: [], lines: [], time: [] }, b64: mp3.toString('base64') };
  await as(adm, 'admin_lessons', [{ subject: 'db1', pics: ['db1_np-1', 'db1_np-2'].map(id => ({ id, b64: Buffer.alloc(500, 7).toString('base64') })), lessons: [{ id: 'db1_one', ord: 0, imp: 1, topic: 'nf', data: { title: ['One', 'واحد'], pages: [page('db1_np-1'), page('db1_np-2')] } }] }]);
  await no('student loads', as(u, 'admin_shows', [{ subject: 'db1', shows: [S] }]), /not_admin/); await no('visitor loads', as(null, 'admin_shows', [{}], 'anon'), /permission denied/);
  assert(await as(adm, 'admin_shows', [{ subject: 'isa', shows: [S] }]) === 0, 'loaded under another subject'); assert(await as(adm, 'admin_shows', [{ subject: 'db1', shows: [{ ...S, id: 'db1_none' }] }]) === 0, 'loaded without its slide');
  assert(await as(adm, 'admin_shows', [{ subject: 'db1', shows: [S] }]) === 1); const say = [];
  for (const [f, x] of [['show_list', 'db1'], ['show', 'db1_np-1'], ['show', 'db1_np-2'], ['show', 'zz'], ['show', null], ['show_list', null]]) { say.push(await no(`student ${f} ${x}`, as(u, f, [x]), /no_lesson/)); await no(`visitor ${f} ${x}`, as(null, f, [x], 'anon'), /permission denied/); await no(`no account ${f} ${x}`, as(null, f, [x]), /no_profile/); }
  assert(new Set(say).size === 1, 'a closed one looks different from a missing one');
  await no('read the table', run(u, 'select * from media.shows'), /permission denied/); await no('empty the table', run(u, 'delete from media.shows'), /permission denied/);
  await a.query("insert into app.lesson_open(subject) values('db1')"); const l = await as(u, 'show_list', ['db1']); assert.deepEqual(Object.keys(l), ['db1_np-1']); assert(l['db1_np-1'][1] === 50 && l['db1_np-1'][2] === 'db1_one');
  const s = await as(u, 'show', ['db1_np-1']); assert(Buffer.from(s.mp3, 'base64').equals(mp3) && s.scene.ttl === 'x' && !s.mp3.includes('\n')); await no('open subject, missing one', as(u, 'show', ['db1_np-2']), /no_lesson/); console.log('open: students read it');
  assert.deepEqual(await as(u, 'show_list', ['db1', 'ar']), l); assert.deepEqual(await as(u, 'show_list', ['db1', 'en']), {}); await no('no English one yet', as(u, 'show', ['db1_np-1', 'en']), /no_lesson/);
  assert(await as(adm, 'admin_shows', [{ subject: 'db1', shows: [{ ...S, lang: 'en', secs: 40, scene: { ...S.scene, ttl: 'en' } }] }]) === 2); await no('a third language', as(adm, 'admin_shows', [{ subject: 'db1', shows: [{ ...S, lang: 'fr' }] }]), /lang_check/);
  assert((await as(u, 'show_list', ['db1', 'en']))['db1_np-1'][1] === 40 && (await as(u, 'show', ['db1_np-1', 'en'])).scene.ttl === 'en' && (await as(u, 'show', ['db1_np-1'])).scene.ttl === 'x' && (await as(u, 'show', ['db1_np-1', 'ar'])).scene.ttl === 'x', 'languages mixed');
  for (const [f, x] of [['show_list', 'db1'], ['show', 'db1_np-1']]) await no(`visitor ${f} en`, as(null, f, [x, 'en'], 'anon'), /permission denied/); console.log('each language apart');
  await as(adm, 'admin_shows', [{ subject: 'db1', shows: [{ ...S, scene: { ...S.scene, ttl: 'y' } }] }]); assert((await as(u, 'show_list', ['db1']))['db1_np-1'][0] !== l['db1_np-1'][0], 'a change needs a new version');
  assert(await as(adm, 'admin_shows', [{ subject: 'db1', drop: ['db1_np-1'] }]) === 0);
  await a.query('delete from auth.users; delete from app.lessons; delete from app.lesson_pics; delete from app.lesson_open'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
