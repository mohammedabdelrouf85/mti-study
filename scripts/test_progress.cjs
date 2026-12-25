// The student's progress page: every window counts what really happened in it, and only the student can read it.
// Local Postgres only, with a subject loaded. Usage: PGHOST=.. PGPORT=.. node test_progress.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const pick = (w, ...k) => k.map(x => w[x]), W = ['h1', 'h3', 'h6', 'day'];
  const [nour, sara] = [await mk('nour'), await mk('sara')];

  const zero = await as(nour, 'my_progress'); for (const k of W) { assert.deepEqual(pick(zero[k], 'pts', 'site', 'study', 'answers', 'wrong', 'cards', 'exams', 'games', 'essays'), Array(9).fill(0)); assert.deepEqual([zero[k].subs, zero[k].kinds], [{}, []]); assert(zero[k].bars.length === (k === 'day' ? 24 : 12) && zero[k].bars.flat().every(x => x === 0)); } console.log('someone who did nothing sees 0 everywhere');

  // real work through the same functions the pages call
  const qs = (await a.query("select id, ans from app.questions where subject='db1' and not app.is_tf(data) order by ord limit 3")).rows, cards = (await a.query("select id from app.cards where subject='db1' order by ord limit 4")).rows;
  await as(nour, 'answer_question', [qs[0].id, qs[0].ans]); await as(nour, 'answer_question', [qs[1].id, (qs[1].ans + 1) % 4]); await as(nour, 'answer_question', [qs[1].id, qs[1].ans]); for (const c of cards) await as(nour, 'rate_card', [c.id, true]); await as(nour, 'rate_card', [cards[0].id, false]);
  await as(nour, 'touch', ['phone', true, 'mcq', 'db1', 50]);
  await a.query("update app.profiles set study_at=now()-interval '60 seconds', last_seen=now()-interval '60 seconds' where id=$1", [nour]); await as(nour, 'touch', ['phone', false, 'mcq', 'db1', 40]);
  let v = await as(nour, 'my_progress'); const total = (await a.query('select total from app.profiles where id=$1', [nour])).rows[0].total;
  for (const k of W) { assert.deepEqual(pick(v[k], 'pts', 'study', 'answers', 'wrong', 'cards'), [total, 90, 3, 1, 5], k); assert.deepEqual([v[k].subs.db1.secs, v[k].subs.db1.answers, v[k].subs.db1.wrong, v[k].subs.db1.cards], [90, 3, 1, 5], k); assert.deepEqual([0, 1, 2].map(i => v[k].bars.reduce((s, b) => s + b[i], 0)), [total, 90, 3], k); assert(v[k].site >= 90); } console.log('answers, mistakes, cards, time and points are counted once in every window');
  // quizzes, the speed game and full exams reach the page too
  const day = async () => (await a.query('select answers, wrong, cards from app.activity where user_id=$1', [nour])).rows[0], beats = async () => (await a.query("select sum(answers)::int answers, sum(wrong)::int wrong, sum(cards)::int cards from app.pulse where user_id=$1", [nour])).rows[0];
  const z = await as(nour, 'start_quiz', ['db1', 99]); for (const i of z.items || z.qs) await as(nour, 'answer_quiz', [z.id, i.pos, 0]);
  const g = await as(nour, 'start_game', ['db1']); for (let i = 1; i <= 3; i++) { await as(nour, 'next_game', [g.id ?? g]); await as(nour, 'answer_game', [g.id ?? g, i, 1]); }
  assert.deepEqual(await beats(), await day()); console.log('the minutes add up to the day, with a quiz and a game in it', await day());

  // move everything: 2 hours back, then 5 hours back
  const back = async h => { for (const t of ['pulse', 'points']) await a.query(`update app.${t} set at = at - $2::interval where user_id=$1`, [nour, h]); };
  const before = await as(nour, 'my_progress'), P = before.h1.pts; await back('2 hours'); v = await as(nour, 'my_progress'); assert.deepEqual([v.h1.pts, v.h3.pts, v.h6.pts, v.h1.answers, v.h3.answers], [0, P, P, 0, before.h1.answers]);
  await back('3 hours'); v = await as(nour, 'my_progress'); assert.deepEqual([v.h1.pts, v.h3.pts, v.h3.prev.pts, v.h6.pts, v.h3.prev.answers, v.h6.answers], [0, 0, P, P, before.h1.answers, before.h1.answers]); await back('5 hours'); v = await as(nour, 'my_progress'); assert.deepEqual([v.h6.pts, v.h6.prev.pts, v.h6.prev.study], [0, P, 90]); console.log('each window holds its own hours, and the one before it');
  // yesterday
  await a.query('delete from app.points where user_id=$1', [nour]); await a.query('update app.study set day=day-1 where user_id=$1', [nour]); await a.query('update app.activity set day=day-1 where user_id=$1', [nour]);
  await a.query("insert into app.points(user_id,kind,ref,pts,at) values($1,'time','x',7,app.day_start()-interval '1 day'),($1,'time','x',9,app.day_start()-interval '1 second'),($1,'time','x',4,app.day_start())", [nour]);
  v = (await as(nour, 'my_progress')); assert.deepEqual(pick(v.day, 'pts', 'study', 'answers'), [4, 0, 0]); assert.deepEqual([v.day.prev.pts, v.day.prev.study, v.then], [16, 90, 7]); assert(v.day.prev.answers > 0); console.log('today against yesterday, and yesterday at this time');
  // old minutes go
  await a.query("insert into app.pulse(user_id,at,subject,secs) values($1,now()-interval '3 days','',60)", [nour]); await a.query("update app.profiles set last_seen=now()-interval '30 seconds' where id=$1", [nour]); await as(nour, 'touch', ['phone', false, 'home', null, 0]); assert.equal((await a.query("select count(*)::int n from app.pulse where at<now()-interval '2 days'")).rows[0].n, 0); console.log('minutes older than 2 days are deleted');

  const other = await as(sara, 'my_progress'); assert(W.every(k => other[k].pts === 0 && other[k].prev.pts === 0)); console.log('another student sees only their own');
  await no('anon', as(null, 'my_progress', [], 'anon'), /permission denied/); await no('no account', as(null, 'my_progress'), /no_profile/);
  for (const s of ['select * from app.pulse', `select app.window_sum('${nour}','-infinity','infinity')`, `select app.beat('${nour}','db1',9,9,0,9)`]) await no(s.slice(0, 32), (async () => { const x = await open(); try { await x.query('set role authenticated'); await x.query(s); } finally { await x.end(); } })(), /permission denied/);
  await as(nour, 'delete_me'); assert.equal((await a.query('select count(*)::int n from app.pulse where user_id=$1', [nour])).rows[0].n, 0); console.log('deleting the account deletes its minutes');
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
