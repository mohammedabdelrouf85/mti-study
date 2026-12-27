// The streak of the home page (0059): the longest run and the last 7 days. Same local Postgres as test_db.cjs. Usage: PGHOST=.. PGPORT=.. node test_streak.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const a = new Client({ user: 'postgres', database: 'postgres' }); await a.connect(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const day = (w, ago, secs, k = 'db1') => a.query('insert into app.study(user_id,subject,day,secs,counted) values($1,$2,app.today()-$3::int,$4,$4)', [w, k, ago, secs]);
  const streak = async w => { await a.query('begin'); await a.query('set local role authenticated'); await a.query("select set_config('request.jwt.claim.sub',$1,true)", [w]); const v = (await a.query('select public.home_state() v')).rows[0].v.streak; await a.query('commit'); return v; };
  const u = await mk('nour'); let s = await streak(u);
  assert(s.n === 0 && s.best === 0 && s.secs === 0 && s.week.join() === Array(7).fill(false).join() && /^\d{4}-\d\d-\d\d$/.test(s.day), JSON.stringify(s));
  for (const i of [30, 29, 28, 27, 26]) await day(u, i, 600);   // an old run of 5
  await day(u, 6, 700); await day(u, 4, 599); await day(u, 2, 300); await day(u, 2, 300, 'isa'); await day(u, 1, 900);   // 599 is not a day, two subjects add up
  s = await streak(u); assert(s.n === 2 && s.best === 5, JSON.stringify(s)); assert.deepEqual(s.week, [true, false, false, false, true, true, false]);
  await day(u, 0, 600); s = await streak(u); assert(s.n === 3 && s.best === 5 && s.week[6] === true, JSON.stringify(s));
  for (const f of ['app.best_streak', 'app.study_week']) { await a.query('begin'); await a.query('set local role authenticated'); await assert.rejects(a.query(`select ${f}('${u}')`), /permission denied/); await a.query('rollback'); }
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
