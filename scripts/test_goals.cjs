// "توقّع درجتك" and "جبت كام؟": who sets what and when, who reads it, and that the page's count of what is left reaches the target.
// Local Postgres with the content loaded: it deletes every account and moves the exam dates. Usage: PGHOST=.. PGPORT=.. node scripts/test_goals.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [nour, aya, adm] = [await mk('nour'), await mk('aya'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  await a.query("update app.profiles set major='acc' where id=$1", [aya]); await a.query("update app.profiles set created_at=now()-interval '10 days'");
  await a.query("update app.finals set ends=now()+interval '3 days', results_at=null");

  await as(nour, 'set_goal', ['db1', 85]); await as(nour, 'set_goal', ['db1', 90]); let g = await as(nour, 'goals'); assert.deepEqual(g.db1, { want: 90, got: null, declined: false, ended: false, open: false }); assert.equal((await as(aya, 'goals')).db1.want, null); console.log('a target, changed, and seen by its owner only');
  await as(nour, 'set_goal', ['db1', null]); assert.equal((await as(nour, 'goals')).db1.want, null); await as(nour, 'set_goal', ['db1', 85]);
  for (const x of [['db1', 49], ['db1', 101], ['nope', 70]]) await no(JSON.stringify(x), as(nour, 'set_goal', x), /bad_grade/);
  await no('a grade before the results', as(nour, 'set_grade', ['db1', 80]), /bad_grade/); assert.equal(await as(nour, 'result_ask'), null);
  await no('results before the exam ends', as(adm, 'admin_results_open', ['db1', true]), /exam_not_over/); await no('a student switches results on', as(nour, 'admin_results_open', ['db1', true]), /not_admin/); await no('a student reads the grades', as(nour, 'admin_results'), /not_admin/);

  await a.query("update app.finals set ends=now()-interval '1 hour' where subject in ('db1','audit')");
  await no('a target after the exam', as(nour, 'set_goal', ['db1', 60]), /bad_grade/); assert.equal(await as(nour, 'result_ask'), null); console.log('not asked until the admin switches it on');
  await as(adm, 'admin_results_open', ['db1', true]); await as(adm, 'admin_results_open', ['audit', true]); assert.equal(await as(nour, 'result_ask'), 'db1'); assert.equal(await as(aya, 'result_ask'), 'audit'); console.log('each major its own result');
  const late = await mk('late'); assert.equal(await as(late, 'result_ask'), null);
  await as(nour, 'set_grade', ['db1', 88]); assert.equal(await as(nour, 'result_ask'), null); await as(nour, 'set_grade', ['db1', null]); g = await as(nour, 'goals'); assert.deepEqual([g.db1.want, g.db1.got, g.db1.declined], [85, 88, false]); console.log('the grade is kept, "rather not" does not remove it');
  await as(aya, 'set_grade', ['audit', null]); assert.equal(await as(aya, 'result_ask'), null); await as(aya, 'set_grade', ['audit', 40]); assert.equal((await as(aya, 'goals')).audit.got, 40); console.log('rather not say: not asked again, can still write it');
  await no('101', as(nour, 'set_grade', ['db1', 101]), /bad_grade/); await as(adm, 'set_grade', ['db1', 50]);
  let v = (await as(adm, 'admin_results')).find(x => x.s === 'db1'); assert.deepEqual([v.open, v.who], [true, [{ u: 'nour', want: 85, got: 88 }]]); console.log('the admin reads them, without admins');
  await as(adm, 'admin_results_open', ['db1', false]); await no('switched off again', as(nour, 'set_grade', ['db1', 70]), /bad_grade/);
  for (const f of ['goals', 'result_ask', 'admin_results']) await no('visitor ' + f, as(null, f, [], 'anon'), /permission denied/);
  await no('visitor writes', as(null, 'set_goal', ['fin', 70], 'anon'), /permission denied/);
  { const c = await open(); await c.query('set role authenticated'); await no('the table', c.query('select * from app.grades'), /permission denied/); await c.end(); }

  // the page's "what is left": answer exactly what it lists and the readiness reaches the target
  const { left } = await import('data:text/javascript,' + encodeURIComponent(require('fs').readFileSync(__dirname + '/../src/goal.jsx', 'utf8').match(/export function left[\s\S]*?\n}\n/)[0]));
  for (const sub of ['db1', 'fin', 'audit']) for (const want of [50, 85, 100]) {
    await a.query('delete from app.attempts where user_id=$1', [nour]);
    await a.query("insert into app.attempts (user_id, q_id, first_ok, last_ok, asks) select $1, id, false, ord % 3 > 0, 1 from app.questions where subject=$2 and ord % 7 = 0", [nour, sub]);
    const before = (await as(nour, 'readiness'))[sub], todo = left(before.topics, want);
    for (const x of todo.list) {   // wrong ones are repaired first, then new ones
      const rows = (await a.query("select q.id, app.is_tf(q.data) tf from app.questions q left join app.attempts t on t.q_id=q.id and t.user_id=$1 where q.subject=$2 and q.topic=$3 and not coalesce(t.last_ok, false) order by t.q_id nulls last, app.is_tf(q.data), q.ord", [nour, sub, x.t])).rows;
      let units = x.n;   // a true/false answer counts half
      for (const q of rows) { if (units <= 0) break; units -= q.tf ? .5 : 1; await a.query('insert into app.attempts (user_id, q_id, first_ok, last_ok, asks) values ($1,$2,true,true,1) on conflict (user_id, q_id) do update set last_ok=true, fix_from=null', [nour, q.id]); }
    }
    const after = (await as(nour, 'readiness'))[sub]; console.log(`${sub} target ${want}: ${before.pct}% + ${todo.n} right = ${after.pct}%`); assert(after.pct >= want - 2, 'far from the target');
  }
  assert((await a.query('select app.dump() v')).rows[0].v.grades.length >= 2); console.log('in the backup');
  await a.query('delete from auth.users where id=$1', [nour]); assert.equal((await a.query('select count(*)::int n from app.grades where user_id=$1', [nour])).rows[0].n, 0); console.log('removed with the account');
  await a.query('delete from auth.users'); await a.query('update app.finals set results_at=null'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error('FAILED', e); process.exit(1); });
