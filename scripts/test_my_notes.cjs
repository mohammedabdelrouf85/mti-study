// A student's own notes: private to the writer, capped, gone with the account.
// Local Postgres only: it deletes every account. Usage: PGHOST=.. PGPORT=.. node test_my_notes.cjs
const { Client } = require('pg'), assert = require('assert'), { randomUUID: id } = require('crypto');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open();
  await a.query('delete from auth.users'); await a.query("insert into app.subjects(key) values('db1') on conflict do nothing").catch(() => {});
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [u, v, adm] = [await mk('nour'), await mk('ziad'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  const k = id();
  let r = await as(u, 'note_save', [k, 'db1', '  Joins ', '\n inner join = المشترك\nleft join \n']); assert.deepEqual([r.id, r.s, r.t, r.b], [k, 'db1', 'Joins', 'inner join = المشترك\nleft join']);
  await as(u, 'note_save', [k, 'db1', 'Joins', 'edited']); r = await as(u, 'my_notes', ['db1']); assert.equal(r.length, 1); assert.equal(r[0].b, 'edited');
  assert.equal((await as(u, 'my_notes')).length, 1); assert.deepEqual(await as(u, 'my_notes', ['fin']), []);
  // nobody else, the admin included
  assert.deepEqual(await as(v, 'my_notes'), []); assert.deepEqual(await as(adm, 'my_notes'), []);
  for (const [n, who] of [['another student', v], ['the admin', adm]]) await no(n + ' writes over it', as(who, 'note_save', [k, 'db1', '', 'mine now']), /bad_note/);
  await as(v, 'note_delete', [k]); await as(adm, 'note_delete', [k]); assert.equal((await as(u, 'my_notes'))[0].b, 'edited');
  await no('empty', as(u, 'note_save', [id(), 'db1', 'x', '  \n ']), /bad_note/); await no('too long', as(u, 'note_save', [id(), 'db1', '', 'x'.repeat(5001)]), /bad_note/);
  await no('long title', as(u, 'note_save', [id(), 'db1', 'x'.repeat(81), 'x']), /bad_note/); await no('no subject', as(u, 'note_save', [id(), 'zz', '', 'x']), /bad_note/);
  await as(u, 'note_save', [id(), 'db1', '', 'ع'.repeat(5000)]);
  for (let i = 2; i < 100; i++) await as(u, 'note_save', [id(), 'db1', '', 'n' + i]);
  await no('101st', as(u, 'note_save', [id(), 'db1', '', 'x']), /note_limit/); await as(u, 'note_save', [k, 'db1', '', 'still editable']);
  await as(u, 'note_delete', [k]); assert.equal((await as(u, 'my_notes')).length, 99);
  await no('anon', as(null, 'my_notes', [], 'anon'), /permission denied/); await no('no profile', as(null, 'my_notes'), /no_profile/);
  const c = await open(); await c.query('set role authenticated'); for (const t of ['student_notes', 'note_shares']) await no(t, c.query('select * from app.' + t), /permission denied/); await c.end();
  // gone with the account
  await a.query('delete from auth.users where id=$1', [u]); assert.equal((await a.query('select count(*)::int n from app.student_notes')).rows[0].n, 0);
  console.log('ALL OK'); await a.query('delete from auth.users'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
