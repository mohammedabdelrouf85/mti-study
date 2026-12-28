// The honour board of a past day, month or year (0087). Own made-up rows, on a local Postgres with the migrations.
// Usage: PGHOST=.. PGPORT=.. node scripts/test_past_board.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const a = new Client({ user: 'postgres', database: 'postgres' }); await a.connect(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, args, role = 'authenticated', f = 'past_board') => { await a.query('begin'); try { await a.query('set local role ' + role); await a.query("select set_config('request.jwt.claim.sub',$1,true)", [uid || '']); return (await a.query(`select public.${f}(${args.map((_, i) => '$' + (i + 1))}) v`, args)).rows[0].v; } finally { await a.query('rollback'); } };
  const [nour, sara, omar] = [await mk('nour'), await mk('sara'), await mk('omar')]; await a.query("update app.profiles set name_state='ok'");
  await a.query("insert into app.subjects(key) values('db1'),('isa'),('audit') on conflict do nothing");
  const study = (w, day, k, counted) => a.query('insert into app.study(user_id,subject,day,secs,counted) values($1,$2,$3,$4,$4)', [w, k, day, counted]);
  const point = (w, at, pts, kind = 'time', ref = at) => a.query('insert into app.points(user_id,kind,ref,pts,at) values($1,$2,$3,$4,$5)', [w, kind, ref, pts, at]);
  await study(nour, '2026-12-25', 'db1', 600); await study(sara, '2026-12-25', 'isa', 900); await study(sara, '2026-12-26', 'db1', 300); await study(omar, '2027-01-02', 'audit', 1200); await study(omar, '2026-12-25', 'db1', 30);
  // Cairo is two hours ahead: 22:00 UTC is already the next day
  await point(nour, '2026-12-25 10:00Z', 50); await point(sara, '2026-12-25 21:59Z', 20); await point(sara, '2026-12-25 22:00Z', 70); await point(nour, '2026-12-25 22:00Z', 50, 'rank', '2026-12-25:1'); await point(omar, '2026-12-31 22:00Z', 5);
  const list = async (...x) => (await as(nour, x)).rows.map(r => [r.u, r.pts ?? r.secs]);
  assert.deepEqual(await list('day', '2026-12-25'), [['nour', 50], ['sara', 20]]); assert.deepEqual(await list('day', '2026-12-26'), [['sara', 70]]); assert.deepEqual(await list('day', '2026-12-24'), []);
  assert.deepEqual(await list('month', '2026-12-09'), [['sara', 90], ['nour', 50]]); assert.deepEqual(await list('year', '2026-03-01'), [['sara', 90], ['nour', 50]]); assert.deepEqual(await list('year', '2027-05-05'), [['omar', 5]]);
  assert.deepEqual(await list('day', '2026-12-25', null, 'study'), [['sara', 900], ['nour', 600]]); assert.deepEqual(await list('day', '2026-12-25', 'db1', 'study'), [['nour', 600]]);
  assert.deepEqual(await list('month', '2026-12-01', 'mis', 'study'), [['sara', 1200], ['nour', 600]]); assert.deepEqual(await list('year', '2027-01-01', 'acc', 'study'), [['omar', 1200]]);
  // a subject: points that belong to it only
  await a.query("insert into app.points(user_id,kind,ref,pts,at) values($1,'essay','db1:x',8,'2026-12-25 09:00Z')", [sara]);
  assert.deepEqual(await list('day', '2026-12-25', 'db1'), [['sara', 8]]); assert.deepEqual(await list('day', '2026-12-25', 'mis'), [['sara', 8]]); assert.deepEqual(await list('day', '2026-12-25', 'acc'), []);
  const b = await as(omar, ['day', '2026-12-25']); assert.deepEqual(b.me, { pts: 0 }); assert.equal(b.people, 2); assert.equal(b.first, '2026-12-25'); assert.deepEqual(b.days, ['2026-12-25', '2026-12-26', '2027-01-02']);
  assert.deepEqual((await as(omar, ['day', '2026-12-25', 'isa'])).days, ['2026-12-25']);
  // today says the same as the live list (which has no end, so the made-up future row goes first)
  await a.query("delete from app.points where at > now()");
  await a.query("insert into app.points(user_id,kind,ref,pts) values($1,'time','now',33)", [omar]);
  const today = (await as(nour, ['day', '2000-01-01'])).today, live = await as(nour, ['day'], 'authenticated', 'board'), past = await as(nour, ['day', today]);
  assert.deepEqual(past.rows.map(r => [r.u, r.pts, r.n]), live.rows.map(r => [r.u, r.pts, r.n]));
  for (const bad of [['week', '2026-12-25'], ['day', null], ['day', '1990-01-01'], ['day', '2026-12-25', null, 'x']]) await assert.rejects(as(nour, bad), /bad_date/);
  await assert.rejects(as(null, ['day', '2026-12-25'], 'anon'), /permission denied/); await assert.rejects(as(null, ['day', '2026-12-25']), /no_profile/);
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error('FAILED', e); process.exit(1); });
