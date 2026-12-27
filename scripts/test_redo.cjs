// "ثبّت معلوماتك": when a wrong question comes back and when it leaves. Local Postgres only: it deletes every account.
// Needs the Database 1 content (admin_import). Usage: PGHOST=.. PGPORT=.. node scripts/test_redo.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const u = (await a.query("insert into auth.users(email,raw_user_meta_data) values('nour@users.invalid',$1) returning id", [{ username: 'nour', phone: '01012345678' }])).rows[0].id;
  const as = async (f, args = []) => { const c = await open(); try { await c.query('set role authenticated'); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [u]); return (await c.query(`select public.${f}(${args.map((_, i) => '$' + (i + 1))}) v`, args)).rows[0].v; } finally { await c.end(); } };
  const qs = (await a.query("select id, ans from app.questions where subject='db1' and not data ? 'tf' order by id limit 6")).rows;
  const say = (q, ok) => as('answer_question', [q.id, ok ? q.ans : q.ans ? 0 : 1]);
  const days = async q => (await a.query('select redo - app.today() d from app.attempts where user_id=$1 and q_id=$2', [u, q.id])).rows[0].d;
  const pass = n => a.query('update app.attempts set redo = redo - $1::int, due = due - $1::int where user_id=$2', [n, u]);
  const state = () => as('subject_state', ['db1']), home = async () => (await as('home_state')).subs.db1;
  const [q, w, x] = qs;
  await say(q, false); assert.equal(await days(q), 1); assert(!(q.id in (await state()).redo)); assert.equal((await home()).later, 1);
  await say(q, true); assert.equal(await days(q), 1, 'right before its day: still waiting');
  await say(q, false); assert.equal(await days(q), 1, 'wrong again before its day: same day'); console.log('wrong: back the next day');
  await pass(1); assert(q.id in (await state()).redo); assert.equal((await home()).redo, 1);
  await say(q, false); assert.equal(await days(q), 3); assert(!(q.id in (await state()).redo)); console.log('wrong when back: three days');
  await pass(3); await say(q, false); assert.equal(await days(q), 3); await pass(5); assert(q.id in (await state()).redo, 'stays until answered'); await say(q, true); assert.equal(await days(q), null); assert.equal((await home()).redo, 0); console.log('right when back: done');
  await say(w, true); assert.equal(await days(w), null); await say(w, false); assert.equal(await days(w), 1); console.log('right first, wrong later: comes back too');
  // the speed game and the challenge only write their own tables
  await say(x, true); const game = (await a.query("insert into app.games(user_id,subject) values($1,'db1') returning id", [u])).rows[0].id;
  await a.query('insert into app.game_items(game_id,pos,q_id) values($1,1,$2),($1,2,$3)', [game, x.id, qs[3].id]);
  await a.query('update app.game_items set choice=0, ok=false, pts=0 where game_id=$1', [game]);
  assert.equal(await days(x), 1); assert.equal(await days(qs[3]), 1); console.log('wrong in the speed game: comes back');
  // an empty question of a full exam
  const e = (await a.query("select id from app.exams where subject='db1' and kind='full' order by n limit 1")).rows[0].id; await as('start_exam', [e]); await a.query('select app.close_exam(id) from app.exam_tries where user_id=$1', [u]);
  assert((await a.query('select count(*)::int n from app.attempts where user_id=$1 and asks=0 and fix_from is not null and redo = app.today()+1', [u])).rows[0].n > 30); console.log('left empty in an exam: comes back');
  // nothing of the feature pays by itself
  const s = (await a.query('select (select total from app.profiles where id=$1) t, (select coalesce(sum(pts),0)::int from app.points where user_id=$1) p', [u])).rows[0]; assert.equal(s.t, s.p);
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
