// A forgotten password: only the code that the student kept, with the right name, opens the account.
// Local Postgres only. Usage: PGHOST=.. PGPORT=.. node test_reset.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users'); await a.query('delete from app.signup_tries');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const check = (n, c) => as(null, 'reset_check', [n, c], 'service_role'), bell = async id => (await as(id, 'notices')).list.filter(x => x.kind === 'reset');
  const [nour, sara, adm] = [await mk('nour'), await mk('sara'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  for (const role of ['anon', 'authenticated']) for (const [f, x] of [['reset_guard', ['1']], ['reset_check', ['nour', 'x']], ['reset_done', [nour]]]) await no(`${role} ${f}`, as(sara, f, x, role), /permission denied/);
  for (const f of ['my_code', 'new_code', 'code_saved']) await no('anon ' + f, as(null, f, [], 'anon'), /permission denied/);
  for (const q of ['select * from app.codes', 'delete from app.codes']) await no(q, (async () => { const c = await open(); try { await c.query('set role authenticated'); await c.query(q); } finally { await c.end(); } })(), /permission denied/);
  for (const c of [null, '', '0000-0000-0000', '01012345678']) assert(await check('nour', c) === null); console.log('blocked: an account without a code, by name or phone');
  assert(await as(nour, 'my_code') === false); const c1 = await as(nour, 'new_code'); assert(/^([0-9A-HJKMNP-TV-Z]{4}-){2}[0-9A-HJKMNP-TV-Z]{4}$/.test(c1), c1);
  assert(await as(nour, 'my_code') === false); await as(nour, 'code_saved'); assert(await as(nour, 'my_code') === true && await as(sara, 'my_code') === false); console.log('the site asks until the student says it is saved');
  assert(!JSON.stringify([(await a.query('select * from app.codes')).rows, await as(adm, 'admin_backup')]).includes(c1.replace(/-/g, ''))); assert(!JSON.stringify((await a.query('select * from app.codes')).rows).includes(c1)); console.log('the code is not kept');
  assert(await check('nour', c1) === nour && await check(' NOUR', c1.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o').replace(/1/g, 'l')) === nour); console.log('small letters, spaces and look-alikes are fine');
  const s1 = await as(sara, 'new_code'); assert(await check('sara', c1) === null && await check('nour', s1) === null && await check('nobody', c1) === null); console.log('blocked: the code of another student');
  assert(!(await bell(nour)).length); const c2 = await as(nour, 'new_code'); assert(await check('nour', c1) === null && await check('nour', c2) === nour && (await bell(nour))[0].n === 0 && await as(nour, 'my_code') === false); console.log('a new code stops the old one, and the student is told');
  await a.query("select app.name_set($1, 'nour_ali', 'ok')", [nour]); assert(await check('nour_ali', c2) === nour && await check('nour', c2) === null); console.log('a new name keeps the code');
  await a.query('insert into auth.sessions(user_id) values($1),($1),($2)', [nour, sara]); await as(null, 'reset_done', [nour], 'service_role'); const s = (await a.query('select user_id from auth.sessions')).rows; assert(s.length === 1 && s[0].user_id === sara && await check('nour_ali', c2) === null && (await bell(nour))[0].n === 1 && !(await bell(sara)).length); console.log('a used code is finished, and only the devices of that account are signed out');
  const goog = (await a.query("insert into auth.users(email) values('g1@example.com') returning id")).rows[0].id; await a.query("insert into auth.identities values($1,'google')", [goog]); await as(goog, 'finish_profile', ['karim', '01012345678']);
  assert(await as(goog, 'my_code') === true); await no('a code for a Google account', as(goog, 'new_code'), /no_password/);
  await as(sara, 'delete_me'); assert(!(await a.query('select 1 from app.codes')).rowCount); console.log('a deleted account leaves no code');
  const many = new Set(); for (let i = 0; i < 300; i++) many.add((await a.query("select set_config('request.jwt.claim.sub',$1,false), public.new_code() c", [nour])).rows[0].c); assert(many.size === 300);
  for (let i = 0; i < 12; i++) assert(new Set([...many].map(c => c.replace(/-/g, '')[i])).size > 24, 'place ' + i); console.log('codes are spread over all letters');
  for (let i = 0; i < 60; i++) assert(await as(null, 'reset_guard', ['9.9.9.9'], 'service_role')); assert(!await as(null, 'reset_guard', ['9.9.9.9'], 'service_role') && await as(null, 'reset_guard', ['8.8.8.8'], 'service_role')); console.log('blocked: the 61st try in an hour from one address');
  const g = await a.query("select proname from pg_proc p join pg_namespace n on n.oid=pronamespace where nspname='app' and has_function_privilege('authenticated', p.oid, 'execute')"); assert(!g.rowCount, JSON.stringify(g.rows));
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
