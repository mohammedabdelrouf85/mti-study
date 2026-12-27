// A ranking for the whole site, each major and each subject. Its own made-up rows, on an empty local Postgres with the migrations.
// Usage: PGHOST=.. PGPORT=.. node test_boards.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, args, role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.board(${args.map((_, i) => '$' + (i + 1))}) v`, args)).rows[0].v; } finally { await c.end(); } };
  const [nour, sara, omar] = [await mk('nour'), await mk('sara'), await mk('omar')]; await a.query("update app.profiles set name_state='ok'");
  await a.query("insert into app.subjects(key) values('db1'),('isa'),('audit') on conflict do nothing");
  for (const [id, s] of [['t_db', 'db1'], ['t_isa', 'isa'], ['t_aud', 'audit']]) await a.query("insert into app.questions(id,subject,ord,imp,topic,data,ans) values($1,$2,0,1,'t','{}',0) on conflict do nothing", [id, s]);
  const pay = (u, k, r, n) => a.query('select app.pay($1,$2,$3,$4)', [u, k, r, n]);
  await pay(nour, 'mcq', 't_db', 10); await pay(nour, 'time', 'today', 500); await pay(sara, 'mcq', 't_db', 6); await pay(sara, 'mcq', 't_isa', 20); await pay(omar, 'mcq', 't_aud', 8); await pay(omar, 'rank', 'x:1', 50);
  const list = async (span, scope) => (await as(nour, scope === undefined ? [span] : [span, scope])).rows.map(x => [x.u, x.pts]);
  assert.deepEqual(await list('day'), [['nour', 510], ['sara', 26], ['omar', 8]]); assert.deepEqual(await list('all'), [['nour', 510], ['omar', 58], ['sara', 26]]); console.log('the whole site, as before');
  for (const span of ['day', 'week', 'month', 'all']) {
    assert.deepEqual(await list(span, 'db1'), [['nour', 10], ['sara', 6]]); assert.deepEqual(await list(span, 'isa'), [['sara', 20]]); assert.deepEqual(await list(span, 'audit'), [['omar', 8]]);
    assert.deepEqual(await list(span, 'mis'), [['sara', 26], ['nour', 10]]); assert.deepEqual(await list(span, 'acc'), [['omar', 8]]);
  }
  console.log('each major and subject counts its own points only');
  const b = await as(omar, ['day', 'db1']); assert.equal(b.me.pts, 0); assert.equal(b.people, 3); assert.deepEqual(await list('day', 'zzz'), []);
  await a.query("update app.points set at = now() - interval '40 days' where ref='t_isa'"); assert.deepEqual(await list('day', 'mis'), [['nour', 10], ['sara', 6]]); assert.deepEqual(await list('all', 'mis'), [['sara', 26], ['nour', 10]]);
  await assert.rejects(as(null, ['day', 'db1'], 'anon'), /permission denied/); await assert.rejects(as(null, ['day', 'db1']), /no_profile/); console.log('spans and the lock');
  await a.query('delete from auth.users'); await a.query("delete from app.questions where id like 't\\_%'"); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
