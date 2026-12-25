// Names are hidden until they are reviewed, only admins and the signup function decide, and nobody can add a photo.
// Local Postgres only. Usage: PGHOST=.. PGPORT=.. node test_names.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users'); await a.query('delete from app.name_checks');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678', name_state: 'ok' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const state = async id => (await a.query('select username, name_state from app.profiles where id=$1', [id])).rows[0];
  const [nour, bad, adm] = [await mk('nour'), await mk('rudeword'), await mk('boss')]; await a.query("update app.profiles set role='admin', name_state='ok' where id=$1", [adm]);
  assert((await state(nour)).name_state === 'wait'); console.log('a new name waits, whatever the account data says');
  await a.query("insert into app.points(user_id, kind, ref, pts) select id, 'mcq', 'x', 10 from app.profiles");
  const seen = async uid => { const t = []; await as(bad, 'touch', ['phone', true, 'home', null, 0]); await as(nour, 'touch', ['phone', true, 'home', null, 0]); t.push(await as(uid, 'touch', ['phone', true, 'home', null, 0])); for (const s of ['day', 'week', 'month', 'all']) t.push(await as(uid, 'board', [s])); t.push(await as(uid, 'home_state')); return JSON.stringify(t); };
  let s = await seen(nour); assert(!s.includes('rudeword') && s.includes('nour') && s.includes('طالب ')); console.log('others do not see a waiting name, its owner does');
  await no('student decides', as(nour, 'admin_name', ['nour', true]), /not_admin/); await no('anon decides', as(null, 'admin_name', ['nour', true], 'anon'), /permission denied/);
  for (const role of ['authenticated', 'anon']) for (const [f, x] of [['name_seen', ['nour']], ['name_reviewed', [nour, 'nour', true]], ['name_change', [nour, 'sara', true]], ['name_undo', [nour, 'sara']]]) await no(`${role} ${f}`, as(nour, f, x, role), /permission denied/);
  await no('photo', as(nour, 'set_avatar', [nour + '/1234567890123.jpg']), /no_photos/); await no('photo by admin', as(adm, 'set_avatar', [adm + '/1234567890123.jpg']), /no_photos/);
  await no('names table', (async () => { const c = await open(); try { await c.query('set role authenticated'); await c.query('select * from app.name_checks'); } finally { await c.end(); } })(), /permission denied/);
  await as(null, 'name_reviewed', [nour, 'nour', true], 'service_role'); assert((await state(nour)).name_state === 'ok'); s = await seen(bad); assert(s.includes('nour'));
  assert(await as(null, 'name_change', [nour, 'sara', true], 'service_role') === null); console.log('an accepted name cannot be changed');
  assert((await as(adm, 'home_state')).names === 1 && (await as(nour, 'home_state')).names === 0);
  await as(adm, 'admin_name', ['rudeword', false]); assert((await as(bad, 'home_state')).name === 'no' && await as(null, 'name_seen', ['rudeword'], 'service_role') === false);
  await as(null, 'name_reviewed', [bad, 'rudeword', true], 'service_role'); assert((await state(bad)).name_state === 'no' && await as(null, 'name_seen', ['rudeword'], 'service_role') === false); console.log("the review never overrides the admin's no");
  s = await seen(nour); assert(!s.includes('rudeword'));
  assert(await as(null, 'name_change', [bad, 'nour', true], 'service_role') === '' && await as(null, 'name_change', [bad, 'A b', true], 'service_role') === null);
  assert(await as(null, 'name_change', [bad, 'ziad', true], 'service_role') === 'rudeword'); assert.deepStrictEqual(await state(bad), { username: 'ziad', name_state: 'ok' }); assert((await seen(nour)).includes('ziad'));
  await no('admin name', as(adm, 'admin_name', ['boss', false]), /bad_name/); await no('no such name', as(adm, 'admin_name', ['nobody', true]), /bad_name/);
  const v = await as(adm, 'admin_view'); assert(v.list.every(u => u.name === 'ok' && u.a === null)); assert(await as(adm, 'admin_backup'));
  const g = await a.query("select proname from pg_proc p join pg_namespace n on n.oid=pronamespace where nspname='app' and has_function_privilege('authenticated', p.oid, 'execute')"); assert(!g.rowCount, JSON.stringify(g.rows));
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
