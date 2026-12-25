// Points for repaired mistakes, against a local Postgres that holds db1.json, db1.exams.json and db1.tf.json. Usage: PGHOST=.. node scripts/test_mistakes.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const u = (await a.query("insert into auth.users(email,raw_user_meta_data) values('nour@users.invalid',$1) returning id", [{ username: 'nour', phone: '01012345678' }])).rows[0].id;
  const as = async (f, args = []) => { const c = await open(); try { await c.query('set role authenticated'); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [u]); return (await c.query(`select public.${f}(${args.map((_, i) => '$' + (i + 1))}) v`, args)).rows[0].v; } finally { await c.end(); } };
  const pick = async (tf, imp, n = 0) => (await a.query("select id, ans from app.questions where subject='db1' and (data ? 'tf') = $1 and imp = $2 order by id offset $3 limit 1", [tf, imp, n])).rows[0];
  const say = (q, ok) => as('answer_question', [q.id, ok ? q.ans : 1 - Math.min(q.ans, 1)]), later = () => a.query("update app.attempts set fix_from = fix_from - interval '11 minutes'"), nextDay = () => a.query("update app.attempts set due = app.today(), fix_from = fix_from - interval '1 day'"), row = async q => (await a.query('select * from app.attempts where q_id=$1', [q.id])).rows[0];
  for (const [tf, imp, half, back] of [[false, 1, 5, 8], [false, 2, 3, 8], [true, 1, 2, 4], [true, 2, 1, 4]]) {
    const q = await pick(tf, imp); assert((await say(q, false)).pts === 0); assert((await say(q, true)).pts === 0, 'too early'); await say(q, false); await later();
    assert((await as('subject_state', ['db1'])).fix[q.id] === 0); assert((await say(q, true)).pts === half, `${tf} ${imp}`); await later(); await say(q, false); await later(); assert((await say(q, true)).pts === 0, 'paid twice');
    assert(!(q.id in (await as('subject_state', ['db1'])).fix)); console.log('half once:', tf ? 'tf' : 'mcq', imp, half);
    await nextDay(); assert((await say(q, true)).pts === back / 2); await nextDay(); assert((await say(q, true)).pts === back);
  }
  const x = await pick(false, 1, 1); assert((await say(x, true)).pts === 10); await say(x, false); await later(); assert((await say(x, true)).pts === 0); console.log('right first, then wrong on purpose: nothing');
  const y = await pick(false, 1, 2); await say(y, false); assert((await say(y, true)).pts === 0); await nextDay(); assert((await say(y, true)).pts === 5); assert((await row(y)).box === 1); assert((await say(y, true)).pts === 0); console.log('repaired too early: it pays the next day, and not twice for one answer');
  const w = await pick(false, 1, 3); await say(w, false); const r = await as('subject_state', ['db1']); assert(r.fix[w.id] > 590 && r.fix[w.id] <= 600);
  // the exam: empty questions can be repaired
  const e = await as('start_exam', ['db1_f1']).catch(async () => as('start_exam', [(await a.query("select id from app.exams where subject='db1' and kind='full' order by n limit 1")).rows[0].id])); assert(e);
  await a.query('select app.close_exam(id) from app.exam_tries where user_id=$1', [u]); const blank = (await a.query("select q.id, q.ans from app.attempts t join app.questions q on q.id=t.q_id where t.asks=0 and not data ? 'tf' and imp=1 limit 1")).rows[0]; assert((await say(blank, true)).pts === 0); await later(); assert((await say(blank, true)).pts === 5); console.log('empty in an exam: half too');
  const s = (await a.query('select (select total from app.profiles where id=$1) t, (select sum(pts)::int from app.points where user_id=$1) p, (select count(*)::int from app.points where user_id=$1 and kind=$2) n, (select count(distinct ref)::int from app.points where user_id=$1 and kind=$2) d', [u, 'fix'])).rows[0]; assert(s.t === s.p && s.n === s.d, JSON.stringify(s)); assert((await as('home_state')).from.fix > 0);
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
