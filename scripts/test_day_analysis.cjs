// The analysis by day (0088): the last 3 days, one picked day, every day in a list, and who may see what.
// Local Postgres only: it deletes every account. Usage: PGHOST=.. PGPORT=.. node scripts/test_day_analysis.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const a = new Client({ user: 'postgres', database: 'postgres' }); await a.connect(); await a.query('delete from auth.users');
  await a.query("do $$ declare t text; begin for t in select relname from pg_class where relnamespace='app'::regnamespace and relkind='r' and relname like 'gone%' loop execute 'truncate app.' || t; end loop; end $$"); await a.query('delete from app.deletions'); await a.query('delete from app.study_hours');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { await a.query('begin'); try { await a.query('set local role ' + role); await a.query("select set_config('request.jwt.claim.sub',$1,true)", [uid || '']); return (await a.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await a.query('rollback'); } };
  const [u, v, adm] = [await mk('nour'), await mk('ziad'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  await a.query("insert into app.subjects(key) values('db1') on conflict do nothing");
  const day = n => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(Date.now() - n * 864e5);
  const pay = (id, back, pts) => a.query("insert into app.points(user_id,kind,ref,pts,at) values($1,'time',$2,$3,($4||' 12:00')::timestamp at time zone 'Africa/Cairo')", [id, 'r' + back, pts, day(back)]);
  await pay(u, 0, 10); await pay(u, 2, 5); await pay(u, 3, 100); await pay(v, 2, 40);
  await a.query("insert into app.study(user_id,subject,day,secs) values($1,'db1',$2,600),($1,'db1',$3,300)", [u, day(0), day(3)]);
  // the last 3 days: today and the two before it
  const t = await as(adm, 'admin_totals', [false]); assert.equal(t.spans.d3.pts, 55); assert.equal(t.spans.pick, undefined);
  // one picked day
  const p = await as(adm, 'admin_totals', [false, day(2)]); assert.equal(p.spans.pick.pts, 45); assert.deepEqual(p.spans.pick.top.map(x => x.u), ['ziad', 'nour']);
  const people = await as(adm, 'admin_people', [day(3), false]); assert.equal(people.find(x => x.u === 'nour').pts, 100); assert.equal((await as(adm, 'admin_people', ['d3', false])).find(x => x.u === 'nour').pts, 15);
  await assert.rejects(as(adm, 'admin_people', ['x', false]), /bad_span/);
  const times = async (...x) => (await as(adm, 'admin_times', x)).find(y => y.u === 'nour').study;
  assert.equal(await times(null, false, day(3)), 300); assert.equal(await times(null, false, day(1)), 0); assert.equal(await times(3, false), 600); assert.equal(await times(null, false), 900);
  const d = (await as(adm, 'admin_days', [366, false])).days.find(x => x.day === day(2)); assert.deepEqual(d.who, [{ u: 'ziad', pts: 40, gone: false }, { u: 'nour', pts: 5, gone: false }]);
  // a student: own days only, and none of the admin pages
  const mine = await as(u, 'my_days'); assert.deepEqual(mine.days.map(x => [x.day, x.pts]), [[day(0), 10], [day(1), 0], [day(2), 5], [day(3), 100]]);
  assert.deepEqual((await as(v, 'my_days')).days.map(x => x.pts), [0, 0, 40]);
  assert.equal((await as(adm, 'site_stats')).spans.d3.came, 1);
  for (const [f, x] of [['admin_totals', [false, day(0)]], ['admin_people', [day(0), false]], ['admin_times', [null, false, day(0)]], ['admin_days', [366, false]]]) { await assert.rejects(as(u, f, x), /not_admin/); await assert.rejects(as(null, f, x, 'anon'), /permission denied/); }
  await assert.rejects(as(null, 'my_days', [], 'anon'), /permission denied/);
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
