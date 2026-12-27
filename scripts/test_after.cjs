// "How did it go?" after a final: who is asked, about what, what is kept, and who reads it.
// Local Postgres only: it deletes every account and moves the exam dates. Usage: PGHOST=.. PGPORT=.. node test_after.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [nour, ziad, aya, adm] = [await mk('nour'), await mk('ziad'), await mk('aya'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  await a.query("update app.profiles set major='acc' where id=$1", [aya]); await a.query("update app.profiles set created_at=now()-interval '10 days'");
  const when = (k, h) => a.query("update app.finals set ends=now()+make_interval(hours => $2) where subject=$1", [k, h]);
  await a.query("update app.finals set ends=now()+interval '30 days'");
  assert.equal(await as(nour, 'exam_ask'), null); console.log('nothing before the exam ends');
  await when('db1', -1); await when('audit', -1);
  assert.equal(await as(nour, 'exam_ask'), 'db1'); assert.equal(await as(aya, 'exam_ask'), 'audit'); console.log('each major its own exam');
  await a.query("insert into app.subjects (key) values ('audit') on conflict do nothing"); await a.query("insert into app.study values($1,'audit',app.today(),60,0)", [ziad]); assert.equal(await as(ziad, 'exam_ask'), 'audit'); console.log('no major, studied Audit: Accounting');
  const late = await mk('late'); assert.equal(await as(late, 'exam_ask'), null); console.log('an account made after the exam is not asked');
  await when('isa', -20); assert.equal(await as(nour, 'exam_ask'), 'db1'); await when('isa', -50); console.log('the newest first');
  await as(nour, 'exam_answer', ['db1', 0]); assert.equal(await as(nour, 'exam_ask'), null); console.log('closing it: not asked again');
  await as(nour, 'exam_answer', ['db1', 3]); await as(nour, 'exam_answer', ['db1', 3, '  SQL joins  ']); await as(nour, 'exam_answer', ['db1', 0]); await as(nour, 'exam_answer', ['db1', 3]);
  let v = (await as(adm, 'admin_after')).find(x => x.s === 'db1'); assert.deepEqual([v.n, v.closed, v.who.map(w => [w.u, w.rate, w.note])], [[0, 0, 1], 0, [['nour', 3, 'SQL joins']]]); console.log('the words are kept, closing does not remove them');
  await as(nour, 'exam_answer', ['db1', 1, 'x']); v = (await as(adm, 'admin_after')).find(x => x.s === 'db1'); assert.deepEqual([v.n, v.who[0].note], [[1, 0, 0], null]); console.log('a note goes with a bad exam only');
  await as(nour, 'exam_answer', ['db1', 3, 'y'.repeat(900)]); assert.equal((await as(adm, 'admin_after')).find(x => x.s === 'db1').who[0].note.length, 500);
  await as(adm, 'exam_answer', ['db1', 1]); assert.equal((await as(adm, 'admin_after')).find(x => x.s === 'db1').who.length, 1); console.log('admins are not counted');
  for (const x of [['db1', 4], ['db1', null], ['cost', 1], ['nope', 1]]) await no(JSON.stringify(x), as(nour, 'exam_answer', x), /bad_answer/);
  await no('student reads the answers', as(nour, 'admin_after'), /not_admin/); await no('anon asks', as(null, 'exam_ask', [], 'anon'), /permission denied/); await no('anon answers', as(null, 'exam_answer', ['db1', 1], 'anon'), /permission denied/);
  { const c = await open(); await c.query('set role authenticated'); await no('the table', c.query('select * from app.exam_feels'), /permission denied/); await c.end(); }
  assert((await a.query('select app.dump() v')).rows[0].v.exam_feels.length === 2); console.log('in the backup');
  await a.query('delete from auth.users where id=$1', [nour]); assert.equal((await a.query('select count(*)::int n from app.exam_feels where user_id=$1', [nour])).rows[0].n, 0); console.log('removed with the account');
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error('FAILED', e); process.exit(1); });
