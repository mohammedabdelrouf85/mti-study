// The streak page (0078): the history is the student's own, and only counted time. Same local Postgres as test_db.cjs. Usage: PGHOST=.. PGPORT=.. node test_streak_page.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const a = new Client({ user: 'postgres', database: 'postgres' }); await a.connect(); await a.query('delete from auth.users');
  await a.query("insert into app.subjects(key) values('db1'),('isa') on conflict do nothing");
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const day = (w, ago, secs, k = 'db1') => a.query('insert into app.study(user_id,subject,day,secs,counted) values($1,$2,app.today()-$3::int,$4,$4)', [w, k, ago, secs]);
  const as = async (w, role = 'authenticated') => { await a.query('begin'); try { await a.query('set local role ' + role); await a.query("select set_config('request.jwt.claim.sub',$1,true)", [w]); return (await a.query('select public.my_streak() v')).rows[0].v; } finally { await a.query('rollback'); } };
  const u = await mk('nour'), other = await mk('ziad'); let s = await as(u);
  assert(s.n === 0 && s.best === 0 && s.total === 0 && s.pts === 0 && s.runs.length === 0 && Object.keys(s.days).length === 0 && s.need === 600, JSON.stringify(s));
  for (const i of [100, 99, 98]) await day(u, i, 600);   // older than the map, still a run
  await day(u, 4, 599); await day(u, 2, 300); await day(u, 2, 300, 'isa'); await day(u, 1, 900); await day(other, 0, 5000);
  s = await as(u);
  assert(s.n === 2 && s.best === 3 && s.total === 5 && s.secs === 0, JSON.stringify(s)); assert.equal(Object.keys(s.days).length, 3); assert.deepEqual(s.runs.map(r => r.n), [2, 3]);
  await assert.rejects(as('', 'anon'), /permission denied/);
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
