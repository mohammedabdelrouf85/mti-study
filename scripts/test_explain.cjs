// "مش فاهم؟": the slide of a question, before answering too, but never for a quiz or an exam that is open. Local Postgres with a subject, its lessons and app.q_slides.
// Usage: PGHOST=.. PGPORT=.. node scripts/test_explain.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query("delete from auth.users where email like 'ex_%'");
  const u = (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', ['ex_nour@users.invalid', { username: 'ex_nour', phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [q, q2] = (await a.query("select q.id, m.pic from app.questions q join app.q_slides m on m.q_id = q.id where q.subject = 'db1' and m.sure order by q.ord limit 2")).rows;
  let w = await as(u, 'explain', [q.id]); assert(w.page.pic === q.pic && w.sure === true && w.lesson.title.length === 2); assert(!/"(ans|right|why|alike)"/.test(JSON.stringify(w)), 'an answer slipped out'); console.log('the slide, before answering');
  await no('visitor', as(null, 'explain', [q.id], 'anon'), /permission denied/);
  assert((await as(u, 'explain', ['zz'])).page === null); console.log('no slide: nothing is shown');
  await a.query("delete from app.lesson_open where subject = 'db1'"); assert((await as(u, 'explain', [q.id])).page === null); await a.query("insert into app.lesson_open(subject) values ('db1')"); console.log('a closed explanation stays closed');
  const z = (await a.query("insert into app.quizzes (user_id, subject) values ($1, 'db1') returning id", [u])).rows[0].id, card = (await a.query("select id from app.cards where subject = 'db1' limit 1")).rows[0].id;
  await a.query('insert into app.quiz_items (quiz_id, pos, q_id, card_id) values ($1, 1, $2, $3)', [z, q.id, card]); await no('waiting in a card quiz', as(u, 'explain', [q.id]), /not_answered/); assert((await as(u, 'explain', [q2.id])).page); await a.query('delete from app.quizzes where id = $1', [z]);
  const ex = (await a.query("select id from app.exams where subject = 'db1' and kind = 'full' order by n limit 1")).rows[0]?.id;
  if (ex) { await as(u, 'start_exam', [ex]); await no('during an exam', as(u, 'explain', [q.id]), /exam_open/); await a.query('delete from app.exam_tries where user_id = $1', [u]); }
  await a.query("insert into app.q_explain (q_id, ar, en) values ($1, 'شرح', 'Note') on conflict (q_id) do nothing", [q.id]); assert((await as(u, 'explain', [q.id])).note.en === 'Note' && (await as(u, 'explain', [q2.id])).note === null); console.log('the written explanation comes with its question'); await a.query('delete from app.q_explain where q_id = $1', [q.id]);
  // the press is kept once a question, the reason is the student's own, and only the admin reads the counts
  const [p] = (await a.query("insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id", ['ex_sara@users.invalid', { username: 'ex_sara', phone: '01012345678' }])).rows, [b] = (await a.query("insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id", ['ex_boss@users.invalid', { username: 'ex_boss', phone: '01012345678' }])).rows;
  await a.query("delete from app.confused"); await a.query("update app.profiles set role = 'admin' where id = $1", [b.id]);
  await as(p.id, 'explain', [q.id]); await as(p.id, 'explain', [q.id]); await as(b.id, 'explain', [q.id]); await as(p.id, 'explain_why', [q.id, 'english']);
  await no('a made-up reason', as(p.id, 'explain_why', [q.id, 'x']), /check/); await no('student reads the counts', as(p.id, 'admin_confused', [null, false]), /not_admin/); await no('visitor gives a reason', as(null, 'explain_why', [q.id, 'english'], 'anon'), /permission denied/);
  const row = (await as(b.id, 'admin_confused', ['db1', false])).list.find(x => x.id === q.id); assert(row.n === 1 && row.why.english === 1 && row.q, JSON.stringify(row)); assert((await as(b.id, 'admin_confused', [null, true])).list.find(x => x.id === q.id).n === 2); console.log('one student, one reason, admins left out unless ticked');
  await a.query("delete from auth.users where email like 'ex_%'"); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
