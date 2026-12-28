// "هدف النهارده": what counts, when the bonus is paid, and what a student can't do. Local Postgres only: it deletes every account.
// Needs some Database 1 content (admin_import). Usage: PGHOST=.. PGPORT=.. node scripts/test_goal.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const u = (await a.query("insert into auth.users(email,raw_user_meta_data) values('nour@users.invalid',$1) returning id", [{ username: 'nour', phone: '01012345678' }])).rows[0].id;
  const as = async (f, args = []) => { const c = await open(); try { await c.query('set role authenticated'); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [u]); return (await c.query(`select public.${f}(${args.map((_, i) => '$' + (i + 1))}) v`, args)).rows[0].v; } finally { await c.end(); } };
  const no = (p, e) => assert.rejects(p, x => x.message === e);
  const qs = (await a.query("select id, ans from app.questions where subject='db1' and not data ? 'tf' order by id limit 8")).rows;
  const tf = (await a.query("select id, ans from app.questions where subject='db1' and data ? 'tf' order by id limit 4")).rows;
  const cards = (await a.query("select id from app.cards where subject='db1' order by ord limit 4")).rows;
  const say = q => as('answer_question', [q.id, q.ans]);
  const paid = async () => (await a.query("select coalesce(sum(pts),0)::int n, count(*)::int k from app.points where user_id=$1 and kind='goal'", [u])).rows[0];
  // the server's own count of study that pays
  const study = secs => a.query("insert into app.study(user_id,subject,day,secs,counted) values($1,'db1',app.today(),$2,$2) on conflict(user_id,subject,day) do update set secs=app.study.secs+$2, counted=app.study.counted+$2", [u, secs]);

  assert.equal((await as('my_goal')).goal, null);
  await no(as('set_goal', [0, 2, 0, 0, 0]), 'goal_small'); await no(as('set_goal', [-1, 40, 0, 0, 0]), 'goal_bad'); await no(as('set_goal', [0, 301, 0, 0, 0]), 'goal_bad');
  await say(qs[0]); await study(3600);   // done before the goal: must not count
  let g = (await as('set_goal', [1, 10, 4, 2, 0])).goal;
  assert.deepEqual(g.have, { mins: 0, mcq: 0, tf: 0, cards: 0, slides: 0 }); assert.equal(g.pts, 7, 'a small goal is not multiplied'); assert.equal(g.need, Math.max(1, Math.ceil((10 * 5 + 4 * 4 + 2 * 3) / 60))); console.log('set: starts from zero, worth', g.pts);
  await no(as('set_goal', [1, 9, 4, 2, 0]), 'goal_down');
  await a.query('delete from app.goals where user_id=$1', [u]); await as('set_goal', [10, 3, 2, 2, 0]); g = (await as('set_goal', [10, 5, 2, 2, 0])).goal; assert.equal(g.want.mcq, 5); console.log('bigger yes, smaller no');
  await say(qs[1]); await say(qs[1]); await say(qs[1]); assert.equal((await as('my_goal')).goal.have.mcq, 1); console.log('the same question counts once');
  for (const q of qs.slice(2, 6)) await say(q); for (const q of tf.slice(0, 2)) await say(q); for (const c of cards.slice(0, 2)) await as('rate_card', [c.id, true]);
  g = (await as('my_goal')).goal; assert.deepEqual([g.have.mcq, g.have.tf, g.have.cards], [5, 2, 2]); assert.equal(g.paid, null); assert.equal((await paid()).k, 0); console.log('everything but the time: nothing yet');
  await study(599); assert.equal((await paid()).k, 0); await study(1);
  const p = await paid(); g = (await as('my_goal')).goal; assert.equal(p.k, 1); assert.equal(p.n, g.pts); assert.equal(g.paid, g.pts); console.log('time done: paid', p.n);
  await study(600); await say(qs[6]); await as('my_goal'); assert.equal((await paid()).k, 1); await no(as('set_goal', [600, 300, 300, 300, 100]), 'goal_paid'); console.log('paid once, then closed');
  assert.equal((await a.query('select (select total from app.profiles where id=$1) - (select sum(pts)::int from app.points where user_id=$1) d', [u])).rows[0].d, 0);
  // the cap
  await a.query('delete from app.goals where user_id=$1', [u]); g = (await as('set_goal', [600, 300, 300, 300, 100])).goal; assert.equal(g.pts, 1550);
  for (const [w, n] of [[[30, 20, 10, 10, 0], 32], [[60, 40, 20, 30, 5], 90], [[120, 80, 40, 50, 20], 217], [[300, 200, 100, 100, 40], 730]]) { await a.query('delete from app.goals where user_id=$1', [u]); assert.equal((await as('set_goal', w)).goal.pts, n, String(w)); }
  await a.query('delete from app.goals where user_id=$1', [u]); await as('set_goal', [600, 300, 300, 300, 100]); console.log('bigger goals are multiplied, up to 1550');
  // slides: at most one every 9 seconds, only a real one
  await a.query("insert into app.lesson_pics(id,subject,pic) select x,'db1',decode(repeat('ab',200),'hex') from unnest(array['goal_test_1','goal_test_2']) x on conflict do nothing");
  const pic = (await a.query("select id, subject from app.lesson_pics order by id like 'goal_test%' desc, id limit 2")).rows;
  {
    await a.query('insert into app.lesson_open(subject) values($1) on conflict do nothing', [pic[0].subject]);
    await as('saw_slide', ['nothing']); await as('saw_slide', [pic[0].id]); await as('saw_slide', [pic[1].id]); assert.equal((await as('my_goal')).goal.have.slides, 1);
    await a.query("update app.goals set slide_at = slide_at - interval '10 seconds'"); await as('saw_slide', [pic[1].id]); assert.equal((await as('my_goal')).goal.have.slides, 2); console.log('slides: paced');
  }
  // a full exam: its answers count when it is handed in
  await a.query('delete from app.goals where user_id=$1', [u]); await a.query('delete from app.goal_done'); await as('set_goal', [0, 300, 0, 0, 0]);
  const e = (await a.query("select id from app.exams where subject='db1' and kind='full' order by n limit 1")).rows[0];
  if (e) { await as('start_exam', [e.id]); await a.query('update app.exam_items set choice=0 where ctid in (select ctid from app.exam_items limit 3)'); await a.query('select app.close_exam(id) from app.exam_tries where user_id=$1', [u]); const have = (await as('my_goal')).goal.have; assert(have.mcq + have.tf >= 1 && have.mcq + have.tf <= 3, JSON.stringify(have)); console.log('exam: chosen answers count, empty ones do not'); }
  await assert.rejects((async () => { const c = await open(); try { await c.query('set role authenticated'); await c.query('select * from app.goals'); } finally { await c.end(); } })(), /permission denied/);
  await a.query("delete from app.lesson_pics where id like 'goal_test%'"); await a.query('delete from app.lesson_open'); await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
