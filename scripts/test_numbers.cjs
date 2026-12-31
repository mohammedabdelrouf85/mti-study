// The totals of the whole site: for the admin only (0102), without a name of anyone. Only the admin gets emails.
// Local Postgres only: it deletes every account. Usage: PGHOST=.. PGDATABASE=.. node scripts/test_numbers.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  await a.query("do $$ declare t text; begin for t in select relname from pg_class where relnamespace='app'::regnamespace and relkind='r' and relname like 'gone%' loop execute 'truncate app.' || t; end loop; end $$"); await a.query('delete from app.deletions');   // what was kept of deleted accounts
  const mk = async (n, email = n + '@users.invalid') => { const id = (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [email, { username: n, phone: '01012345678' }])).rows[0].id;
    await a.query("insert into app.profiles(id,username,phone) values($1,$2,'01012345678') on conflict do nothing", [id, n]); await a.query("update app.profiles set last_seen=now() - interval '1 day' where id=$1", [id]); return id; };
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const u = await mk('nour'), v = await mk('ziad'), g = await mk('hana', 'hana.test@example.com'), boss = await mk('boss'); await a.query("update app.profiles set role='admin' where id=$1", [boss]); await a.query('delete from app.activity'); await a.query('delete from app.study'); await a.query('delete from app.pulse'); await a.query('delete from app.events');
  await no('anon', as(null, 'site_stats', [], 'anon'), /permission denied/); await no('a student', as(u, 'site_stats'), /not_admin/);
  await no('a student reading the admin list', as(u, 'admin_view'), /not_admin/); await no('a student reading every student', as(u, 'admin_people', ['all', false]), /not_admin/);
  // today, 5 days ago, and the admin who is left out
  await a.query("insert into app.study values($1,'db1',app.today(),600,0),($2,'isa',app.today(),120,0),($1,'db1',app.today()-1,300,0),($3,'db1',app.today(),9999,0)", [u, v, boss]);
  await a.query('insert into app.activity(user_id,day,secs) values($1,app.today(),900),($2,app.today(),9999)', [u, boss]);
  await a.query('update app.profiles set last_seen=now() where id=any($1)', [[u, boss]]);
  const r = await as(boss, 'site_stats'), S = r.spans;
  assert.deepEqual([r.users, r.online], [3, 1], 'admins are not counted');
  assert.deepEqual(S.today, { came: 2, study: 720, site: 1020 }, 'site time has the study in it'); assert.deepEqual(S.all, { came: 2, study: 1020, site: 1320 }); assert.deepEqual(S.d7, S.all);
  assert.deepEqual([S.h24.study, S.h24.site, S.h24.came], [1020, 1020, 2]);   // the minutes are written when the seconds are, so yesterday's row is "now" here
  assert.equal(r.hours.length, 24); assert.equal(r.days.at(-1).study, 720); assert.equal(r.days[0].day, '2026-12-25');
  const text = JSON.stringify(r); for (const x of ['nour', 'ziad', 'hana', '0101', '@', 'db1']) assert(!text.includes(x), 'the public numbers have ' + x); assert(!text.includes(u));
  // a deleted account leaves the public numbers
  await a.query('delete from auth.users where id=$1', [v]); const after = await as(boss, 'site_stats'); assert.deepEqual([after.users, after.spans.all.study], [2, 900]);
  // emails: a Google account has one, a password account has none
  const list = (await as(boss, 'admin_view')).list, people = await as(boss, 'admin_people', ['all', true]), of = (l, n) => l.find(p => p.u === n).email;
  for (const l of [list, people]) { assert.equal(of(l, 'hana'), 'hana.test@example.com'); assert.equal(of(l, 'nour'), null); }
  await a.query("update app.profiles set name_state='ok'");
  assert(!JSON.stringify(await as(u, 'board', ['all'])).includes('@example.com')); assert(!JSON.stringify(await as(u, 'profile', ['hana'])).includes('@example.com'));
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
