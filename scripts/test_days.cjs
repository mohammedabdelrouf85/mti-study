// The "study days" tab: who may see it, the hours as they are counted, the top student of a day, and a deleted account.
// Local Postgres only: it deletes every account. Usage: PGHOST=.. PGPORT=.. PGDATABASE=.. node test_days.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  await a.query("do $$ declare t text; begin for t in select relname from pg_class where relnamespace='app'::regnamespace and relkind='r' and relname like 'gone%' loop execute 'truncate app.' || t; end loop; end $$"); await a.query('delete from app.deletions; delete from app.study_hours');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const u = await mk('nour'), v = await mk('ziad'), adm = await mk('boss'); await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  await no('student', as(u, 'admin_study_days', [false]), /not_admin/); await no('anon', as(null, 'admin_study_days', [false], 'anon'), /permission denied/);
  { const c = await open(); await c.query('set role authenticated'); await no('the table', c.query('select * from app.study_hours'), /permission denied/); await c.end(); }
  assert.deepEqual((await as(adm, 'admin_study_days', [false])).days, []);
  const hr = (await a.query("select extract(hour from now() at time zone 'Africa/Cairo')::int h")).rows[0].h;
  // counted as the site counts it: a new line, then more seconds on it
  const add = (id, sub, s) => a.query('insert into app.study as x (user_id,subject,day,secs) values($1,$2,app.today(),$3) on conflict (user_id,subject,day) do update set secs=x.secs+excluded.secs', [id, sub, s]);
  await add(u, 'db1', 60); await add(u, 'db1', 40); await add(u, 'isa', 50); await add(v, 'db1', 500); await add(adm, 'db1', 9999);
  await a.query("insert into app.study values($1,'db1',app.today()-1,300,0)", [u]);   // an earlier day has no hour
  let r = await as(adm, 'admin_study_days', [false]); const [t, y] = r.days;
  assert.equal(r.days.length, 2); assert.equal(r.from, r.today); assert.deepEqual([t.secs, t.users, t.hours], [650, 2, { [hr]: 650 }]); assert.deepEqual(t.who.map(x => [x.u, x.secs, x.hours[hr], x.gone]), [['ziad', 500, 500, false], ['nour', 150, 150, false]]);
  assert.deepEqual([y.secs, y.who[0].u, y.hours, y.who[0].hours], [300, 'nour', {}, {}]); assert(!JSON.stringify(r).includes('0101'));
  assert.equal((await as(adm, 'admin_study_days', [true])).days[0].who[0].u, 'boss');
  await a.query('delete from auth.users where id=$1', [v]); r = await as(adm, 'admin_study_days', [false]);
  assert.deepEqual(r.days[0].who[0], { u: 'ziad', secs: 500, admin: false, gone: true, hours: { [hr]: 500 } }); assert.equal(r.days[0].hours[hr], 650);
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
