// The honour board by study time (0067): counted study only, per site, major and subject. Own made-up rows, on a local Postgres with the migrations.
// Usage: PGHOST=.. PGPORT=.. node test_study_board.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const a = new Client({ user: 'postgres', database: 'postgres' }); await a.connect(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, args, role = 'authenticated') => { await a.query('begin'); try { await a.query('set local role ' + role); await a.query("select set_config('request.jwt.claim.sub',$1,true)", [uid || '']); return (await a.query(`select public.study_board(${args.map((_, i) => '$' + (i + 1))}) v`, args)).rows[0].v; } finally { await a.query('rollback'); } };
  const [nour, sara, omar, ali] = [await mk('nour'), await mk('sara'), await mk('omar'), await mk('ali')]; await a.query("update app.profiles set name_state='ok'");
  await a.query("insert into app.subjects(key) values('db1'),('isa'),('audit') on conflict do nothing");
  const day = (w, ago, k, counted, secs = counted) => a.query('insert into app.study(user_id,subject,day,secs,counted) values($1,$2,app.today()-$3::int,$4,$5)', [w, k, ago, secs, counted]);
  await day(nour, 0, 'db1', 600); await day(nour, 40, 'isa', 9000); await day(sara, 0, 'isa', 900); await day(sara, 0, 'db1', 300); await day(omar, 0, 'audit', 1200); await day(ali, 0, 'db1', 0, 5000);   // ali sat there and did nothing
  const list = async (span, scope) => (await as(nour, scope ? [span, scope] : [span])).rows.map(x => [x.u, x.secs]);
  assert.deepEqual(await list('day'), [['omar', 1200], ['sara', 1200], ['nour', 600]]); assert.deepEqual(await list('all'), [['nour', 9600], ['omar', 1200], ['sara', 1200]]);
  assert.deepEqual(await list('day', 'db1'), [['nour', 600], ['sara', 300]]); assert.deepEqual(await list('all', 'isa'), [['nour', 9000], ['sara', 900]]);
  assert.deepEqual(await list('day', 'mis'), [['sara', 1200], ['nour', 600]]); assert.deepEqual(await list('day', 'acc'), [['omar', 1200]]); assert.deepEqual(await list('day', 'zzz'), []);
  for (const s of ['week', 'month']) assert.deepEqual(await list(s), await list('day'));
  const b = await as(ali, ['day']); assert.equal(b.me.secs, 0); assert.equal(b.people, 4); assert.equal((await as(nour, ['all'])).rows[0].n, 2);
  await assert.rejects(as(null, ['day'], 'anon'), /permission denied/); await assert.rejects(as(null, ['day']), /no_profile/);
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error('FAILED', e); process.exit(1); });
