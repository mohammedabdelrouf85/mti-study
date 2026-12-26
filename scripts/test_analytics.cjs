// The easy explanations, the survey, the hours and the notes of the admin: who may see them, and that the counts are right.
// Local Postgres only: it deletes every account. Needs the topics (app.parts). Usage: PGHOST=.. PGPORT=.. PGDATABASE=.. node test_analytics.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users'); await a.query("do $$ declare t text; begin for t in select relname from pg_class where relnamespace='app'::regnamespace and relkind='r' and relname like 'gone%' loop execute 'truncate app.' || t; end loop; end $$");   // what was kept of deleted accounts
  await a.query('delete from app.deletions');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [u, v, w, adm] = [await mk('nour'), await mk('ziad'), await mk('hana'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  for (const [f, x] of [['admin_weak', ['db1', false]], ['admin_hours', [false]], ['admin_notes', []]]) { await no('student ' + f, as(u, f, x), /not_admin/); await no('anon ' + f, as(null, f, x, 'anon'), /permission denied/); }
  await no('anon easy_list', as(null, 'easy_list', ['db1'], 'anon'), /permission denied/); await no('anon easy_rate', as(null, 'easy_rate', ['db1_nf1', 'explain', 3], 'anon'), /permission denied/);
  const c = await open(); await c.query('set role authenticated'); await no('tables', c.query('select * from app.easy_votes'), /permission denied/); await c.end();
  await a.query("insert into app.easy values ('db1_nf1', '{\"ar\":[\"x\",[],\"y\"]}') on conflict (part) do nothing");
  // a number only from 8 wrong answers by 3 students, and never before
  const qs = (await a.query("select unnest(qs[1:4]) q from app.parts where id='db1_nf1'")).rows.map(r => r.q), miss = (x, q, n) => a.query('insert into app.attempts(user_id,q_id,first_ok,last_ok,asks,misses) values($1,$2,false,false,$3,$4) on conflict (user_id,q_id) do update set asks=$3, misses=$4', [x, q, n + 1, n]);
  const nf1 = async x => (await as(x, 'easy_list', ['db1'])).find(p => p.id === 'db1_nf1');
  await miss(u, qs[0], 5); await miss(v, qs[0], 5); assert.equal((await nf1(u)).pct, null, 'a number from two students is shown'); await miss(w, qs[1], 1);
  let r = await nf1(u); assert(r && r.mine === 5 && r.pct === Math.round(1100 / 14), JSON.stringify(r)); assert((await nf1(w)).mine === 1); assert(!/ziad|hana|nour/.test(JSON.stringify(r)), 'a name in the list'); assert((await as(u, 'easy_list', ['fin'])).length === 0);
  await a.query("insert into app.easy values ('db1_nf2', '{\"o\":1,\"ar\":[\"x\",[],\"y\"]}') on conflict (part) do nothing"); const all = await as(u, 'easy_list', ['db1']), nf2 = all.find(p => p.id === 'db1_nf2'); assert(nf2 && nf2.pct === null && nf2.mine === 0 && all[0].id === 'db1_nf1', 'a topic with few answers shows no number and comes after');
  for (const bad of [['db1_nf1', 'other', 3], ['db1_nf1', 'explain', 4], ['db1_nf1', 'explain', null], ['nothing', 'explain', 3]]) await no('vote ' + bad, as(u, 'easy_rate', bad), /bad_vote/);
  await as(u, 'easy_rate', ['db1_nf1', 'explain', 1]); await as(u, 'easy_rate', ['db1_nf1', 'explain', 3]); await as(v, 'easy_rate', ['db1_nf1', 'explain', 2]); await as(v, 'easy_rate', ['db1_nf1', 'questions', 1]);
  assert.deepEqual((await nf1(u)).votes, { explain: 3 }); assert.deepEqual((await nf1(w)).votes, {});
  r = (await as(adm, 'admin_weak', ['db1', false])).find(p => p.id === 'db1_nf1'); assert.deepEqual([r.misses, r.asks, r.n, r.qn, r.votes], [11, 14, 3, 2, { explain: [1, 1, 0], questions: [0, 0, 1] }]); assert(r.easy && !/ziad|hana|nour/.test(JSON.stringify(r)));
  // the hours
  await a.query("insert into app.activity(user_id,day,secs) values($1,app.today(),600),($2,app.today(),300)", [u, v]); await a.query("insert into app.study values($1,'db1',app.today(),400,0),($1,'db1',app.today()-9,100,0)", [u]);
  r = await as(adm, 'admin_hours', [false]); assert(r.length === 24); const last = r.reduce((s, h) => ({ users: Math.max(s.users, h.users), secs: s.secs + h.secs, study: s.study + h.study, n: s.n + h.new }), { users: 0, secs: 0, study: 0, n: 0 }); assert(last.users >= 2 && last.secs === 900 && last.study >= 400 && last.n === 3, JSON.stringify(last));
  // the notes, before and after an account is deleted
  const N = () => as(adm, 'admin_notes'); r = await N(); assert.deepEqual([+r.site, +r.study, r.users, r.came, r.today, r.week, r.site_today, r.gone], [900, 500, 3, 2, [400, 1], [400, 1], [900, 2], []]);
  await a.query('update app.profiles set total=77 where id=$1', [u]); await as(u, 'delete_me'); r = await N(); assert.deepEqual([+r.site, +r.study, r.users, r.today, r.live], [900, 500, 2, [400, 1], [900, 500]]);
  const g = r.gone[0]; assert(g.u === 'nour' && g.total === 77 && g.study === 500 && g.site === 600 && g.from && !JSON.stringify(g).includes('0101')); assert(!(await a.query('select 1 from app.easy_votes where user_id=$1', [u])).rows.length);
  assert((await as(adm, 'admin_days', [365, false])).days.every(d => d.day >= '2026-12-25')); assert((await as(adm, 'admin_days', [30, false])).days.length === 30);
  r = (await a.query("select app.dump() d")).rows[0].d; assert(r.deletions.length === 1 && 'easy_votes' in r); console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
