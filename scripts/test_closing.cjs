// The closing page (0064): when it opens, for whom, and that every number is the student's own.
// Local Postgres only: it deletes every account and moves the exam dates (inside a transaction that is taken back). Run it before the tests that move them for good. Usage: PGHOST=.. PGPORT=.. node scripts/test_closing.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const a = new Client({ user: 'postgres', database: 'postgres' }); await a.connect(); await a.query('begin');
  await a.query('delete from auth.users'); await a.query("insert into app.subjects (key) values ('db1'), ('audit') on conflict do nothing");
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (w, f, role = 'authenticated') => { await a.query('savepoint s'); try { await a.query(`set local role ${role}`); await a.query("select set_config('request.jwt.claim.sub',$1,true)", [w || '']); const v = (await a.query(`select public.${f}() v`)).rows[0].v; await a.query('reset role'); return v; } catch (e) { await a.query('rollback to s'); throw e; } };
  const no = (p, re) => assert.rejects(p, re), study = (w, ago, secs, k = 'db1') => a.query('insert into app.study(user_id,subject,day,secs,counted) values($1,$2,app.today()-$3::int,$4,$4)', [w, k, ago, secs]);
  const at = async m => (await a.query('select app.closing_at($1) v', [m])).rows[0].v.toISOString();
  assert.equal(await at('mis'), '2027-01-12T10:00:00.000Z'); assert.equal(await at('acc'), '2027-01-12T10:00:00.000Z'); console.log('both majors: Tuesday 12 January, noon in Cairo');

  const [nour, aya, idle, boss] = [await mk('nour'), await mk('aya'), await mk('idle'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [boss]);
  await study(nour, 3, 700); await study(nour, 2, 900); await study(nour, 0, 1200); await study(nour, 0, 300, 'audit'); await study(nour, 9, 20); await study(aya, 1, 5000, 'audit');
  await a.query("update app.finals set ends = now() + interval '1 day'"); await a.query("create or replace function app.closing_at(p_major text) returns timestamptz language sql stable security definer set search_path = '' as $$ select max(ends) from app.finals where major = p_major $$");
  assert.equal(await as(nour, 'closing_ask'), null); await no(as(nour, 'my_closing'), /not_yet/); console.log('before the last final: nothing, and the page is closed');
  assert.equal((await as(boss, 'my_closing')).open, false); assert.equal(await as(boss, 'closing_ask'), null); console.log('an admin can look before, and is not told');
  await a.query("update app.finals set ends = now() - interval '1 hour' where subject <> 'prog'"); await a.query("update app.profiles set major='mis' where id=$1", [nour]);
  assert.equal(await as(nour, 'closing_ask'), null); await as(nour, 'closing_seen'); assert.equal((await a.query('select closing_seen v from app.profiles where id=$1', [nour])).rows[0].v, false); console.log('one final left: still closed');
  assert.equal(await as(aya, 'closing_ask'), 'new'); console.log('no major, studied Audit: its own last final');
  await a.query("update app.finals set ends = now() - interval '1 minute' where subject = 'prog'");
  assert.equal(await as(nour, 'closing_ask'), 'new'); await as(nour, 'closing_seen'); assert.equal(await as(nour, 'closing_ask'), 'open'); assert.equal(await as(aya, 'closing_ask'), 'new'); console.log('told once, each student alone');
  assert.equal(await as(idle, 'closing_ask'), null); console.log('no study: not told');

  let v = await as(nour, 'my_closing'); assert.equal(v.open, true); assert.deepEqual(v.days.map(d => d[1]), [700, 900, 1500]); assert.equal(v.best, 2); assert.equal(v.hours.length, 24);
  assert.equal(v.hours.reduce((x, y) => x + y), 1500); assert.deepEqual([v.answers, v.wrong, v.exams.n, v.ahead], [0, 0, 0, null]); console.log('own days, hours and streak. Few students: no comparison');
  for (let i = 0; i < 12; i++) await study(await mk('stu' + i), 1, i < 9 ? 100 : 9000);
  await study(boss, 1, 60000); v = await as(nour, 'my_closing'); assert.equal(v.ahead, 69); console.log('ahead of 9 of the 13 others, admins not counted');
  for (const f of ['closing_ask', 'closing_seen', 'my_closing']) await no(as(null, f, 'anon'), /permission denied/);
  await a.query('savepoint s'); await a.query('set local role authenticated'); await no(a.query("select app.closing_at('mis')"), /permission denied/); await a.query('rollback to s'); console.log('closed to visitors');
  await a.query("update app.finals set ends = ends - interval '31 days'"); assert.equal(await as(aya, 'closing_ask'), null); assert((await as(nour, 'my_closing')).open); console.log('after a month the home card goes, the page stays');
  await a.query('rollback'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error('FAILED', e); process.exit(1); });
