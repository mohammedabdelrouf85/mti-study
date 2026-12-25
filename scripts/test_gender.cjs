// The student alone sets it, other students never get it, and only an admin reads the numbers.
// Local Postgres only. Usage: PGHOST=.. PGPORT=.. node test_gender.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678', gender: 'm' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [nour, omar, sara, adm] = [await mk('nour'), await mk('omar'), await mk('sara'), await mk('boss')]; await a.query("update app.profiles set name_state='ok'"); await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  assert((await as(nour, 'home_state')).gender === null); await as(nour, 'set_gender', ['f']); await as(omar, 'set_gender', ['m']); await as(adm, 'set_gender', ['m']); assert((await as(nour, 'home_state')).gender === 'f' && (await as(sara, 'home_state')).gender === null); console.log('each student sets their own only');
  for (const v of [null, '', 'x', 'M']) await no('value ' + JSON.stringify(v), as(nour, 'set_gender', [v]), /bad_gender/); await no('anon sets', as(null, 'set_gender', ['m'], 'anon'), /permission denied/);
  await no('student reads the numbers', as(nour, 'admin_genders'), /not_admin/); await no('anon reads the numbers', as(null, 'admin_genders', [], 'anon'), /permission denied/);
  assert.deepStrictEqual(await as(adm, 'admin_genders'), { m: 1, f: 1, none: 1 }); assert.deepStrictEqual(await as(adm, 'admin_genders', [true]), { m: 2, f: 1, none: 1 }); console.log('right numbers, with and without admins');
  const t = JSON.stringify([await as(sara, 'profile', ['nour']), await as(sara, 'board', ['all']), await as(sara, 'touch', ['phone', true, 'home', null, 0])]); assert(!t.includes('gender')); console.log('other students never get it');
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
