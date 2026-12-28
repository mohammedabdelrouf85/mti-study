// "حصادك" (0068): each period holds its own Cairo days, the week starts on Saturday, and only the student reads it.
// Same local Postgres as test_db.cjs, with db1 loaded. Usage: PGHOST=.. PGPORT=.. node test_harvest.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const a = new Client({ user: 'postgres', database: 'postgres' }); await a.connect(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, sql, role = 'authenticated') => { await a.query('begin'); try { await a.query('set local role ' + role); await a.query("select set_config('request.jwt.claim.sub',$1,true)", [uid || '']); const v = (await a.query(sql)).rows[0]?.v; await a.query('commit'); return v; } catch (e) { await a.query('rollback'); throw e; } };
  const get = u => as(u, 'select public.my_harvest() v'), u = await mk('nour'), other = await mk('sara');
  let v = await get(u);
  for (const k of ['day', 'week', 'month']) for (const x of v[k]) assert(x.secs === 0 && x.pts === 0 && x.days === 0 && x.best === null && x.top === null && x.answers === 0 && x.cards === 0, JSON.stringify(x));
  const d = (await a.query("select app.today()::text d")).rows[0].d, T = Date.parse(d), iso = t => new Date(t).toISOString().slice(0, 10), sat = T - ((new Date(T).getUTCDay() + 1) % 7) * 864e5, first = Date.parse(d.slice(0, 8) + '01');
  assert.deepEqual([v.today, v.day[0].from, v.day[1].from, v.week[0].from, v.week[1].from, v.week[1].to, v.month[0].from, v.month[1].to], [d, d, iso(T - 864e5), iso(sat), iso(sat - 7 * 864e5), iso(sat - 864e5), iso(first), iso(first - 864e5)]);
  assert(v.week[1].len === 7 && v.week[0].len === (T - sat) / 864e5 + 1);
  // one row in each place, with a different size, so a wrong edge shows
  const study = (w, day, secs, k = 'db1') => a.query('insert into app.study(user_id,subject,day,secs,counted) values($1,$2,$3,$4,$4)', [w, k, day, secs]);
  await study(u, d, 700); await study(u, d, 100, 'isa'); await study(u, iso(T - 864e5), 300); await study(u, iso(sat - 864e5), 2000); await study(other, d, 9999);
  await a.query('insert into app.activity(user_id,day,secs,answers,wrong,cards) values($1,$2,900,10,3,7)', [u, d]);
  // a point at the first and at the last minute of the day in Cairo, and one just before it
  const pay = (at, n, ref) => a.query(`insert into app.points(user_id,kind,ref,pts,at) values($1,'mcq',$2,$3,(${at}) at time zone 'Africa/Cairo')`, [u, ref, n]);
  await pay("app.today()::timestamp + interval '1 minute'", 6, 'a'); await pay("app.today()::timestamp + interval '23 hours 59 minutes'", 5, 'b'); await pay("app.today()::timestamp - interval '1 minute'", 100, 'c');
  v = await get(u); const [today, yest] = v.day;
  assert.deepEqual([today.secs, today.days, today.pts, today.answers, today.wrong, today.cards], [800, 1, 11, 10, 3, 7]); assert.deepEqual(today.top, { s: 'db1', secs: 700 }); assert.deepEqual(today.best, { day: d, secs: 800 });
  const y = iso(T - 864e5) === iso(sat - 864e5) ? 2300 : 300; assert(yest.secs === y && yest.pts === 100, JSON.stringify(yest));
  assert(v.week[0].secs === 800 + (T > sat ? 300 : 0), JSON.stringify(v.week[0])); assert(v.week[1].secs === 2000 + (T === sat ? 300 : 0), JSON.stringify(v.week[1]));
  assert((await get(other)).day[0].secs === 9999); assert((await get(other)).day[0].pts === 0); console.log('each period holds its own days, and each student their own');
  for (const [n, p, re] of [['anon', () => as(null, 'select public.my_harvest() v', 'anon'), /permission denied/], ['another by id', () => as(u, `select app.harvest_span('${other}', app.today(), app.today()) v`), /permission denied/], ['no session', () => get(null), /no_profile/]]) await assert.rejects(p(), re, n);
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
