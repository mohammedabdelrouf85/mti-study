// Cartoon pictures: a student sets only their own, the default follows boy or girl, and only the asked names come back.
// Local Postgres only. Usage: PGHOST=.. PGPORT=.. node test_pictures.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [nour, omar, sara, adm] = [await mk('nour'), await mk('omar'), await mk('sara'), await mk('boss')]; await a.query("update app.profiles set name_state='ok' where username<>'sara'"); await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  const all = ['nour', 'omar', 'sara', 'boss', 'nobody'], see = u => as(u, 'pictures', [all]);
  assert.deepStrictEqual(await see(nour), {}); console.log('no answer: the letter stays');
  await as(nour, 'set_gender', ['f']); await as(omar, 'set_gender', ['m']); assert.deepStrictEqual(await see(nour), { nour: 'g1', omar: 'b2' }); console.log('defaults: girl 4, boy 2');
  await as(omar, 'set_picture', ['g3']); await as(sara, 'set_picture', ['b1']); assert.deepStrictEqual(await see(nour), { nour: 'g1', omar: 'g3' }); console.log('a pick wins, and an unreviewed name is not found by the real name');
  const alias = (await a.query('select app.shown(id,username,name_state,null) n from app.profiles where id=$1', [sara])).rows[0].n;
  assert.deepStrictEqual(await as(nour, 'pictures', [[alias]]), { [alias]: 'b1' }); assert.strictEqual((await see(adm)).sara, 'b1'); console.log('others find them by the shown name, the admin by the real one too');
  for (const v of [null, '', 'x', 'B1']) await no('value ' + JSON.stringify(v), as(nour, 'set_picture', [v]), /bad_picture/);
  await no('anon sets', as(null, 'set_picture', ['b1'], 'anon'), /permission denied/); await no('anon reads', as(null, 'pictures', [all], 'anon'), /permission denied/);
  assert.deepStrictEqual(await as(nour, 'pictures', [[]]), {}); assert(!JSON.stringify(await as(nour, 'board', ['all'])).includes('gender'));
  // the owner: the crown goes with the account, and is told only for a name that was asked for
  await a.query("update app.profiles set owner=true where id=$1", [adm]); const CROWN = String.fromCodePoint(0x1f451);
  assert.strictEqual((await see(nour))[CROWN], 'boss'); assert(!(CROWN in await as(nour, 'pictures', [['nour', 'omar']])));
  await a.query("update app.profiles set username='chief' where id=$1", [adm]); assert(!(CROWN in await see(nour))); assert.strictEqual((await as(nour, 'pictures', [['chief']]))[CROWN], 'chief'); console.log('owner: told by the shown name, follows the account through a new name');
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
