// Nationality and study year: each student sets their own, both are optional, and everyone sees what was answered.
// Local Postgres only. Usage: PGHOST=.. PGPORT=.. node test_about.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [nour, omar] = [await mk('nour'), await mk('omar')]; await a.query("update app.profiles set name_state='ok'");
  const see = async (who, name) => { const v = await as(who, 'profile', [name]); return [v.nat, v.year]; };
  assert.deepStrictEqual(await see(omar, 'nour'), [undefined, undefined]); assert(!('nat' in await as(omar, 'profile', ['nour']))); console.log('nothing is shown before an answer');
  await as(nour, 'set_about', ['foreign', 2]); assert.deepStrictEqual(await see(omar, 'nour'), ['foreign', 2]); assert.deepStrictEqual(await see(nour, null), ['foreign', 2]); assert.deepStrictEqual(await see(nour, 'omar'), [undefined, undefined]); console.log('others see the answers, and each student sets their own only');
  await as(nour, 'set_about', [null, 4]); assert.deepStrictEqual(await see(omar, 'nour'), [undefined, 4]); await as(nour, 'set_about', [null, null]); assert.deepStrictEqual(await see(omar, 'nour'), [undefined, undefined]); console.log('an answer can be taken back');
  for (const [n, y] of [['x', 1], ['', 1], ['EG', 1], ['eg', 0], ['eg', 5]]) await no(`value ${n || '""'} ${y}`, as(nour, 'set_about', [n, y]), /bad_about/);
  await no('anon sets', as(null, 'set_about', ['eg', 1], 'anon'), /permission denied/);
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
