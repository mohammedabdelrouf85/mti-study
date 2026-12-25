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
  for (const role of ['authenticated', 'anon']) for (const [f, x] of [['name_seen', ['nour']], ['name_reviewed', [nour, 'nour', true]], ['name_ask', [nour, 'sara', true]]]) await no(`${role} ${f}`, as(nour, f, x, role), /permission denied/);
  await no('photo', as(nour, 'set_avatar', [nour + '/1234567890123.jpg']), /no_photos/); await no('photo by admin', as(adm, 'set_avatar', [adm + '/1234567890123.jpg']), /no_photos/);
  await no('names table', (async () => { const c = await open(); try { await c.query('set role authenticated'); await c.query('select * from app.name_checks'); } finally { await c.end(); } })(), /permission denied/);
  await as(null, 'name_reviewed', [nour, 'nour', true], 'service_role'); assert((await state(nour)).name_state === 'ok'); s = await seen(bad); assert(s.includes('nour'));
  assert((await as(adm, 'home_state')).names === 1 && (await as(nour, 'home_state')).names === 0);
  await as(adm, 'admin_name', ['rudeword', false]); assert((await as(bad, 'home_state')).name === 'no' && await as(null, 'name_seen', ['rudeword'], 'service_role') === false);
  await as(null, 'name_reviewed', [bad, 'rudeword', true], 'service_role'); assert((await state(bad)).name_state === 'no' && await as(null, 'name_seen', ['rudeword'], 'service_role') === false); console.log("the review never overrides the admin's no");
  s = await seen(nour); assert(!s.includes('rudeword'));
  const ask = (id, n, ok) => as(null, 'name_ask', [id, n, ok], 'service_role'), mail = async id => (await a.query('select u.email, i.identity_data from auth.users u join auth.identities i on i.user_id=u.id where u.id=$1', [id])).rows[0];
  assert(await ask(bad, 'nour', true) === 'taken' && await ask(bad, 'A b', true) === 'username' && await ask(bad, 'worse', false) === 'name'); assert(await ask(bad, 'ziad', true) === 'ok'); assert.deepStrictEqual(await state(bad), { username: 'ziad', name_state: 'ok' }); assert((await seen(nour)).includes('ziad'));
  await no('admin name', as(adm, 'admin_name', ['boss', false]), /bad_name/); await no('no such name', as(adm, 'admin_name', ['nobody', true]), /bad_name/);
  const v = await as(adm, 'admin_view'); assert(v.list.every(u => u.name === 'ok' && u.a === null)); assert(await as(adm, 'admin_backup'));
  const g = await a.query("select proname from pg_proc p join pg_namespace n on n.oid=pronamespace where nspname='app' and has_function_privilege('authenticated', p.oid, 'execute')"); assert(!g.rowCount, JSON.stringify(g.rows));
  // ---------- a student changes an accepted name ----------
  await a.query("insert into auth.identities(user_id, provider, identity_data) select id, 'email', jsonb_build_object('email', email, 'sub', id) from auth.users");
  assert(await ask(nour, 'nour', true) === 'name_same' && await ask(nour, 'ziad', true) === 'taken' && await ask(nour, 'x', true) === 'username');
  assert(await ask(nour, 'nour_ali', true) === 'ok'); assert.deepStrictEqual(await state(nour), { username: 'nour_ali', name_state: 'ok' });
  let m = await mail(nour); assert(m.email === 'nour_ali@users.invalid' && m.identity_data.email === m.email && m.identity_data.sub === nour); console.log('a suitable name is taken at once, with the sign-in');
  const bell = async id => (await as(id, 'notices')).list, asks = async () => (await bell(adm)).filter(x => x.kind === 'ask');
  assert(await ask(nour, 'king_x', false) === 'wait'); assert((await state(nour)).username === 'nour_ali' && (await mail(nour)).email === 'nour_ali@users.invalid'); s = await seen(bad); assert(!s.includes('king_x') && s.includes('nour_ali'));
  assert((await as(nour, 'home_state')).ask === 'king_x' && (await as(bad, 'home_state')).ask === null && (await as(adm, 'home_state')).names === 1); let l = await asks(); assert(l.length === 1 && l[0].title === 'nour_ali' && l[0].body === 'king_x');
  assert(!JSON.stringify([await bell(bad), await bell(nour)]).includes('king_x')); console.log('any other name waits, the old one stays, and only admins are told');
  assert(await ask(nour, 'king_x', null) === 'wait' && (await asks()).length === 1); assert(await ask(bad, 'king_x', true) === 'taken');
  for (const id of [nour, bad]) await no('student answers a request', as(id, 'admin_rename', ['nour_ali', 'king_x', true]), /not_admin/); await no('anon answers', as(null, 'admin_rename', ['nour_ali', 'king_x', true], 'anon'), /permission denied/); await no('anon takes back', as(null, 'name_cancel', [], 'anon'), /permission denied/);
  await as(bad, 'name_cancel'); assert((await as(nour, 'home_state')).ask === 'king_x'); console.log('blocked: taking back the request of someone else');
  assert(await ask(nour, 'odd_one', null) === 'wait'); l = await asks(); assert(l.length === 1 && l[0].body === 'odd_one'); await no('answer to an older request', as(adm, 'admin_rename', ['nour_ali', 'king_x', true]), /name_gone/); await no('empty answer', as(adm, 'admin_rename', ['nour_ali', 'odd_one', null]), /bad_name/);
  assert(await ask(nour, 'fourth', true) === 'name_slow'); console.log('blocked: a fourth change in one day');
  await as(adm, 'admin_rename', ['nour_ali', 'odd_one', false]); assert((await state(nour)).username === 'nour_ali' && !(await asks()).length); l = await bell(nour); assert(l[0].kind === 'name' && l[0].n === 0 && l[0].body === 'odd_one');
  await a.query("update app.name_log set at = at - interval '2 days'"); assert(await ask(nour, 'odd_one', false) === 'name'); console.log("the admin's no is not asked again");
  assert(await ask(nour, 'mr_fun', null) === 'wait'); const late = await mk('mr_fun'); await no('a name taken meanwhile', as(adm, 'admin_rename', ['nour_ali', 'mr_fun', true]), /name_taken/); assert((await mail(nour)).email === 'nour_ali@users.invalid'); await a.query('delete from auth.users where id=$1', [late]);
  await as(adm, 'admin_rename', ['nour_ali', 'mr_fun', true]); assert.deepStrictEqual(await state(nour), { username: 'mr_fun', name_state: 'ok' }); assert((await mail(nour)).email === 'mr_fun@users.invalid'); l = await bell(nour); assert(l[0].kind === 'name' && l[0].n === 1); assert(!(await bell(bad)).some(x => x.kind === 'name')); console.log('yes changes the name and the sign-in, and the student is told');
  const goog = (await a.query("insert into auth.users(email) values('g1@example.com') returning id")).rows[0].id; await a.query("insert into auth.identities values($1,'google','{\"email\":\"g1@example.com\"}')", [goog]); await as(goog, 'finish_profile', ['karim', '01012345678']); await as(null, 'name_reviewed', [goog, 'karim', true], 'service_role');
  assert(await ask(goog, 'karim_a', true) === 'ok'); m = await mail(goog); assert(m.email === 'g1@example.com' && m.identity_data.email === 'g1@example.com'); console.log('a Google account keeps its own email');
  assert(await ask(goog, 'thing', false) === 'wait'); await as(goog, 'name_cancel'); assert(!(await asks()).length && (await as(goog, 'home_state')).ask === null); assert(await ask(goog, 'thing2', false) === 'wait'); await as(goog, 'delete_me'); assert(!(await asks()).length); console.log('a deleted account leaves no request');
  assert(await ask(adm, 'boss2', false) === 'ok' && (await state(adm)).username === 'boss2'); assert(await as(adm, 'admin_backup'));
  for (const t of ['name_asks', 'name_log']) await no(t + ' table', (async () => { const c = await open(); try { await c.query('set role authenticated'); await c.query('select * from app.' + t); } finally { await c.end(); } })(), /permission denied/);
  // ---------- who studied most ----------
  await no('student reads the times', as(nour, 'admin_times', [null, true]), /not_admin/); await no('anon reads the times', as(null, 'admin_times', [null, true], 'anon'), /permission denied/);
  await a.query('delete from app.activity'); await a.query('delete from app.study'); for (const [id, d, st, si] of [[nour, 0, 600, 900], [nour, 8, 1000, 0], [bad, 0, 300, 2000], [adm, 0, 5000, 6000]]) { await a.query("insert into app.study(user_id, day, subject, secs) values($1, app.today() - $2::int, 'db1', $3)", [id, d, st]); if (si) await a.query('insert into app.activity(user_id, day, secs) values($1, app.today() - $2::int, $3)', [id, d, si]); }
  const t = async (d, x) => Object.fromEntries((await as(adm, 'admin_times', [d, x])).map(u => [u.u, [u.study, u.site]]));
  let q = await t(null, false); assert.deepStrictEqual([q.mr_fun, q.ziad, q.boss2], [[1600, 1900], [300, 2000], undefined]); q = await t(1, true); assert.deepStrictEqual([q.mr_fun, q.boss2], [[600, 900], [5000, 6000]]); q = await t(7, false); assert.deepStrictEqual(q.mr_fun, [600, 900]); console.log('times: right sums for each period, with and without admins');
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
