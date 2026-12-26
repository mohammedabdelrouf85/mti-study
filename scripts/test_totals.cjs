// The totals of the analysis page and every student in detail: who may see them, and that the periods and the sums are right.
// Local Postgres only: it deletes every account. Usage: PGHOST=.. PGPORT=.. PGDATABASE=.. node test_totals.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users'); await a.query("do $$ declare t text; begin for t in select relname from pg_class where relnamespace='app'::regnamespace and relkind='r' and relname like 'gone%' loop execute 'truncate app.' || t; end loop; end $$");   // what was kept of deleted accounts
  await a.query('delete from app.deletions');
  const mk = async (n, g) => { const id = (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id; await a.query('update app.profiles set gender=$2, last_seen=now() - interval \'1 day\' where id=$1', [id, g]); return id; };
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const u = await mk('nour', 'f'), v = await mk('ziad', 'm'), w = await mk('hana', null), adm = await mk('boss', 'm'); await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  for (const [f, x] of [['admin_totals', [false]], ['admin_people', ['all', false]]]) { await no('student ' + f, as(u, f, x), /not_admin/); await no('anon ' + f, as(null, f, x, 'anon'), /permission denied/); }
  for (const s of ['app.spans()', 'app.daily(true)']) { const c = await open(); await c.query('set role authenticated'); await no(s, c.query('select * from ' + s), /permission denied/); await c.end(); }
  await no('a period that is not there', as(adm, 'admin_people', ['x', false]), /bad_span/);
  // points on different days, one minute before and after midnight in Cairo
  const pay = (id, kind, ref, n, back, time = '12:00') => a.query("insert into app.points(user_id,kind,ref,pts,at) values($1,$2,$3,$4,((app.today()-$5::int)::text||' '||$6)::timestamp at time zone 'Africa/Cairo')", [id, kind, ref, n, back, time]);
  const q = (await a.query("select id from app.questions where subject='db1' limit 1")).rows[0].id, card = (await a.query("select id from app.cards where subject='isa' limit 1")).rows[0].id;
  await pay(u, 'mcq', q, 10, 0, '00:01'); await pay(u, 'card', card, 5, 1, '23:59'); await pay(v, 'time', 'x', 7, 6); await pay(v, 'mcq', q, 100, 7); await pay(v, 'rank', '2026-01-01:1', 50, 80); await pay(u, 'essay', 'db1:1', 3, 400); await pay(adm, 'mcq', q, 999, 0);
  await a.query("insert into app.study values($1,'db1',app.today(),600,0),($1,'isa',app.today()-1,300,0),($2,'db1',app.today()-400,60,0)", [u, v]); await a.query("insert into app.activity(user_id,day,secs,answers,wrong,cards) values($1,app.today(),900,10,4,2),($1,app.today()-1,100,0,0,0)", [u]);
  const S = (await a.query("select k, d0::text, d1::text, app.today()::text t from app.spans()")).rows, days = Object.fromEntries(S.map(s => [s.k, s])), t = days.today.t; assert(days.month.d0 === t.slice(0, 8) + '01' && days.year.d0 === t.slice(0, 5) + '01-01' && days.yest.d1 < t);
  let r = await as(adm, 'admin_totals', [false]); const P = k => r.spans[k].pts, sum = k => S.filter(s => s.k === k)[0], given = [[0, 10], [1, 5], [6, 7], [7, 100], [80, 50], [400, 3]], day = n => new Date(Date.parse(t) - n * 864e5).toISOString().slice(0, 10);
  for (const k of Object.keys(days)) assert.equal(P(k), given.filter(([n]) => day(n) >= sum(k).d0 && day(n) <= sum(k).d1).reduce((x, [, n]) => x + n, 0), k); assert.deepEqual([P('today'), P('yest'), P('week'), P('m3'), P('all')], [10, 5, 22, 172, 175]);
  assert.deepEqual(r.spans.all.kinds, { mcq: 110, card: 5, time: 7, rank: 50, essay: 3 }); assert.equal(r.spans.all.subs.db1.pts, 113); assert.deepEqual(r.spans.all.subs.isa, { pts: 5, study: 300, users: 1 });
  const d = r.spans.today; assert.deepEqual([d.users, d.study, d.site, d.answers, d.wrong, d.cards, d.new], [1, 600, 900, 10, 4, 2, 3]); assert.equal(r.spans.yest.site, 300, 'the site time has the study in it');
  assert.deepEqual(d.top, [{ u: 'nour', pts: 10, gone: false }]); assert.equal(r.best.day.n, 100); assert.equal(r.best.one.u, 'ziad'); assert.equal(r.best.study.n, 600);
  assert.deepEqual(r.genders, { m: { all: 1, on: 0 }, f: { all: 1, on: 0 }, none: { all: 1, on: 0 } }); await a.query("update app.profiles set last_seen=now() where id=$1", [w]); assert.equal((await as(adm, 'admin_totals', [false])).genders.none.on, 1);
  assert.equal((await as(adm, 'admin_totals', [true])).spans.today.pts, 1009); assert.deepEqual(d.genders.f, { users: 1, pts: 10, study: 600, answers: 10, wrong: 4 });
  // every student, with the same sums
  for (const k of Object.keys(days)) { const l = await as(adm, 'admin_people', [k, false]); assert.equal(l.length, 3); assert.equal(l.reduce((x, p) => x + (p.pts || 0), 0), P(k)); assert.equal(l.reduce((x, p) => x + (p.study || 0), 0), r.spans[k].study); for (const p of l) assert.equal(p.study || 0, Object.values(p.subs).reduce((x, y) => x + y, 0)); }
  const n = (await as(adm, 'admin_people', ['week', false]))[0]; assert.deepEqual([n.u, n.g, n.study, n.site, n.pts, n.subs, n.by.today], ['nour', 'f', 900, 1200, 15, { db1: 600, isa: 300 }, [600, 900, 10]]); assert(!JSON.stringify(n).includes('0101'));
  assert.equal((await as(adm, 'admin_view')).list.find(p => p.u === 'nour').g, 'f');
  await a.query("update app.profiles set name_state='ok'"); // the gender stays with the admin
  for (const [f, x] of [['board', ['all']], ['profile', ['nour']], ['home_state', []]]) assert(!/"(g|gender)": ?"f"/.test(JSON.stringify(await as(v, f, x))), f);
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
