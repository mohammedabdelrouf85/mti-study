// Rules and attacks, against a real Postgres. Usage: PGHOST=.. PGPORT=.. node test_db.js
const { Client } = require('pg'); const assert = require('assert');
const doc = require('fs').readFileSync(__dirname + '/../supabase/seed/db1.json', 'utf8'), J = JSON.parse(doc), TF = JSON.parse(require('fs').readFileSync(__dirname + '/../supabase/seed/db1.tf.json', 'utf8')), N = { cards: J.cards.length, questions: J.questions.length + TF.questions.length, links: J.links.length + TF.links.length };
(async () => {
  const a = new Client({ user: 'postgres', database: 'postgres' }); await a.connect();
  await a.query('delete from auth.users; delete from app.signup_tries');
  const mk = async (n, ph) => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n.toLowerCase() + '@users.invalid', { username: n, phone: ph }])).rows[0].id;
  const u1 = await mk('sara', '01012345678'), u2 = await mk('omar', '01112345678');
  const as = async (uid, sql, args, role = 'authenticated') => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); try { await c.query(`set role ${role}`); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); const r = await c.query(sql, args); const v = r.rows[0] && Object.values(r.rows[0])[0]; return v; } finally { await c.end(); } };
  const no = async (name, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e, 'should fail: ' + name); assert(re.test(e.message), name + ': ' + e.message); console.log('blocked:', name); };
  const ans = async q => (await a.query('select ans,imp from app.questions where id=$1', [q])).rows[0], total = async u => (await a.query('select total from app.profiles where id=$1', [u])).rows[0].total;
  // reading things directly
  for (const t of ['profiles', 'questions', 'points', 'snapshots', 'events']) { await no('read app.' + t, as(u1, 'select * from app.' + t), /permission denied/); await no('anon read app.' + t, as(null, 'select * from app.' + t, [], 'anon'), /permission denied/); }
  for (const f of ['my_state()', "content('db1')", "board('day')", 'admin_view()', 'admin_backup()', 'delete_me()', "start_quiz('db1')", 'home_state()', "subject_state('db1')", "finish_profile('zed','01012345678')"]) await no('anon ' + f, as(null, 'select public.' + f, [], 'anon'), /permission denied/);
  await no('student signup_guard', as(u1, "select public.signup_guard('1','x')"), /permission denied/);
  await no('student pays himself', as(u1, "select app.pay($1,'mcq','x',999)", [u1]), /permission denied/);
  await no('student admin_view', as(u1, 'select public.admin_view()'), /not_admin/); await no('student backup', as(u1, 'select public.admin_backup()'), /not_admin/);
  await no('no session', as(null, 'select public.my_state()'), /no_profile/);
  await no('role by signup', a.query("insert into auth.users(email,raw_user_meta_data) values('z@users.invalid','{\"username\":\"z\",\"phone\":\"01012345678\",\"role\":\"admin\"}')"), /check/);
  const evil = await a.query("insert into auth.users(email,raw_user_meta_data) values('evil@users.invalid','{\"username\":\"evil\",\"phone\":\"01012345678\",\"role\":\"admin\",\"total\":\"9999\"}') returning id"); const ev = await as(evil.rows[0].id, 'select public.my_state()'); assert(!ev.admin && ev.total === 0);
  await no('duplicate name', mk('SARA', '01012345678'), /unique/); await no('bad phone', mk('ali1', '123'), /check/); await no('html in name', mk('<img>', '01012345678'), /check/);
  await no("other's photo", as(u1, 'select public.set_avatar($1)', [u2 + '/1234567890123.jpg']), /no_photos/); await no('photo url', as(u1, 'select public.set_avatar($1)', ['https://x/y.jpg']), /no_photos/);
  // content shows no answers
  const c = await as(u1, "select public.content('db1')"); assert(c.cards.length === N.cards && c.qs.length === N.questions);
  assert(!c.qs.some(q => 'ans' in q || 'why' in q || 'e' in q || 'a' in q)); assert(c.cards.every((x, i, l) => !i || l[i - 1].m <= x.m)); console.log('content hides answers, most important first');
  // cards
  let w; for (let i = 0; i < 10; i++) w = await as(u1, 'select public.rate_card($1,$2)', [c.cards[i].id, i !== 9]);
  assert.deepEqual(w, { n: 10, pts: 9 * 6 + 2 }); assert(await total(u1) === 0);
  await no('11th card before the quiz', as(u1, 'select public.rate_card($1,true)', [c.cards[20].id]), /quiz_due/);
  let z = await as(u1, 'select public.start_quiz()'); assert(z.items.length === 5 && z.items.every(i => i.right === null && i.why === null)); console.log('quiz hides answers');
  assert((await as(u1, 'select public.start_quiz()')).id === z.id);
  await no('peek through the bank', as(u1, 'select public.answer_question($1,0)', [z.items[0].q]), /in_quiz/);
  await no("other's quiz", as(u2, 'select public.answer_quiz($1,1,0)', [z.id]), /answered/);
  let sum = 0; for (const it of z.items) { const q = await ans(it.q), right = it.pos !== 5; const r = await as(u1, 'select public.answer_quiz($1,$2,$3)', [z.id, it.pos, right ? q.ans : (q.ans + 1) % 4]); assert(r.ok === right); if (!right) assert(r.pts === 0 && r.back); sum += r.pts; }
  assert(await total(u1) === sum && sum > 0); await no('answer again', as(u1, 'select public.answer_quiz($1,1,0)', [z.id]), /answered/);
  const paidCards = (await a.query("select count(*)::int n, sum(pts)::int p from app.points where user_id=$1 and kind='card'", [u1])).rows[0]; assert(paidCards.n === 8, JSON.stringify(paidCards));
  // the same cards again do not pay twice
  const paid = (await a.query("select ref from app.points where user_id=$1 and kind='card' and pts=6", [u1])).rows.map(r => r.ref);
  for (const id of paid.slice(0, 4)) w = await as(u1, 'select public.rate_card($1,true)', [id]); assert(w.pts === 0); console.log('no double pay for cards');
  z = await as(u1, 'select public.start_quiz()'); assert(z.items.length === 2); for (const it of z.items) await as(u1, 'select public.answer_quiz($1,$2,$3)', [z.id, it.pos, (await ans(it.q)).ans]);
  // mcq
  const used = Object.keys((await as(u1, 'select public.my_state()')).qs), q = c.qs.find(x => !used.includes(x.id)), k = await ans(q.id), t0 = await total(u1);
  const many = await Promise.all(Array.from({ length: 12 }, () => as(u1, 'select public.answer_question($1,$2)', [q.id, k.ans]))); assert(many.filter(r => r.pts > 0).length === 1 && await total(u1) === t0 + 10); console.log('12 answers at once paid once');
  const q2 = c.qs.find(x => !used.includes(x.id) && x.id !== q.id), k2 = await ans(q2.id); await as(u1, 'select public.answer_question($1,$2)', [q2.id, (k2.ans + 1) % 4]); assert((await as(u1, 'select public.answer_question($1,$2)', [q2.id, k2.ans])).pts === 0);
  await no('bad choice', as(u1, 'select public.answer_question($1,9)', [q.id]), /bad_choice/);
  // two tabs rating at once never pass 10
  const rs = await Promise.allSettled(c.cards.slice(100, 118).map(x => as(u2, 'select public.rate_card($1,true)', [x.id]))); assert(rs.filter(r => r.status === 'fulfilled').length === 10); console.log('parallel rating stops at 10');
  // sums agree
  assert((await a.query('select count(*)::int n from app.profiles p where total <> (select coalesce(sum(pts),0) from app.points where user_id=p.id)')).rows[0].n === 0);
  for (const s of ['day', 'week', 'month', 'all']) { const b = await as(u1, 'select public.board($1)', [s]); assert(b.rows[0].u === 'sara' && b.rows[0].me && b.me.r === 1 && b.people === 3); assert(!JSON.stringify(b).includes('0101234')); }
  const p = await as(u2, "select public.touch('phone',true,'cards')"); assert(p.online >= 1 && p.list[0].u === 'omar' && !JSON.stringify(p).includes('01112')); await as(u2, 'select public.leave()'); console.log('no phone numbers in public lists');
  // admin
  await a.query("update app.profiles set role='admin' where username='omar'"); const v = await as(u2, 'select public.admin_view()'); assert(v.users === 2 && v.admins === 1 && v.list.length === 3 && v.list.find(x => x.u === 'sara').phone === '01012345678'); assert((await as(u2, 'select public.admin_backup()')).profiles.length === 3);
  await no('student import', as(u1, "select public.admin_import('{\"subject\":\"db1\"}')"), /not_admin/); assert.deepEqual(await as(u2, 'select public.admin_import($1)', [doc]), { ...N, exams: 15 });
  await no('admin deletes himself', as(u2, 'select public.delete_me()'), /admin_account/);
  await a.query('select app.snapshot()'); await as(u1, 'select public.delete_me()'); assert((await a.query('select count(*)::int n from app.points where user_id=$1', [u1])).rows[0].n === 0); assert((await a.query('select count(*)::int n from auth.users where id=$1', [u1])).rows[0].n === 0);
  // google: only a google identity may finish, and names stay unique
  const gid = (await a.query("insert into auth.users(email,raw_user_meta_data) values('real@gmail.com','{\"username\":\"squat\",\"phone\":\"01012345678\"}') returning id")).rows[0].id;
  await no('profile through a direct signup', as(gid, 'select public.home_state()'), /no_profile/); await no('finish without google', as(gid, "select public.finish_profile('squat','01012345678')"), /not_google/);
  await a.query("insert into auth.identities values($1,'google')", [gid]); assert(await as(gid, "select public.finish_profile('OMAR','01012345678')") === 'taken'); assert(await as(gid, "select public.finish_profile('a b','01012345678')") === 'username'); assert(await as(gid, "select public.finish_profile('gina','12')") === 'phone');
  assert(await as(gid, "select public.finish_profile('Gina','01012345678')") === 'ok'); assert(await as(gid, "select public.finish_profile('other','01012345678')") === 'ok'); assert((await as(gid, 'select public.home_state()')).username === 'gina'); console.log('google finish ok');
  // study time follows the clock
  const t = (s, secs) => as(gid, "select public.touch('phone',false,'cards',$1,$2)", [s, secs]), secs = async () => (await as(gid, 'select public.home_state()')).subs.db1.secs;
  await t('db1', 30); assert(await secs() === 30); await t('db1', 9999); assert(await secs() <= 31, 'fake seconds'); await Promise.all(Array.from({ length: 8 }, () => t('db1', 60))); assert(await secs() <= 32); await a.query("update app.profiles set study_at = now() - interval '50 seconds' where id=$1", [gid]); await t('db1', 9999); assert(Math.abs(await secs() - 80) <= 3, String(await secs()));
  await t('nope', 50); await t('db1', -500); assert(Math.abs(await secs() - 80) <= 3); assert((await as(u2, 'select public.admin_view()')).list.find(x => x.u === 'gina').secs_today >= 79); assert((await as(u2, 'select public.home_state()')).subs.db1.secs === 0); console.log('study time cannot be invented');
  // two subjects keep separate quizzes
  await as(u2, 'select public.admin_import($1)', [JSON.stringify({ subject: 'isa', cards: J.cards.slice(0, 20).map(x => ({ ...x, id: 'isa' + x.id })), questions: J.questions.slice(0, 20).map(x => ({ ...x, id: 'isa' + x.id })), links: [] })]);
  for (let i = 0; i < 10; i++) await as(gid, 'select public.rate_card($1,true)', [J.cards[i].id]); await as(gid, 'select public.rate_card($1,true)', ['isa' + J.cards[0].id]);
  const zi = await as(gid, "select public.start_quiz('isa')"), zd = await as(gid, "select public.start_quiz('db1')"); assert(zi.items.length === 1 && zi.items[0].q.startsWith('isa') && zd.items.length === 5 && !zd.items.some(i => i.q.startsWith('isa')));
  assert((await as(gid, "select public.subject_state('isa')")).waiting.n === 1); await a.query("delete from app.quizzes where subject='isa'; delete from app.cards where subject='isa'; delete from app.questions where subject='isa'; delete from app.subjects where key='isa'"); console.log('subjects are separate');
  // game
  const play = async (uid, right, wait = 0) => { const g = await as(uid, "select public.start_game('db1')"); let e; const qs = []; for (let i = 0; i < 11; i++) { const n = await as(uid, 'select public.next_game($1)', [g.id]); if (n.end) { e = n.end; break; } qs.push(n.q); if (wait) await a.query(`update app.game_items set asked_at = asked_at - interval '${wait} seconds' where game_id=$1 and pos=$2`, [g.id, n.pos]); const k = (await ans(n.q)).ans; e = await as(uid, 'select public.answer_game($1,$2,$3)', [g.id, n.pos, i < right ? k : (k + 1) % 4]); } return { ...e, qs, id: g.id }; };
  const g1 = await as(gid, "select public.start_game('db1')"); await no("other's game", as(u2, 'select public.next_game($1)', [g1.id]), /game_over/); await no('answer before it is shown', as(gid, 'select public.answer_game($1,1,0)', [g1.id]), /game_over/);
  const n1 = await as(gid, 'select public.next_game($1)', [g1.id]); assert(!('right' in n1) && n1.left > 19); await no('game answer through the bank', as(gid, 'select public.answer_question($1,0)', [n1.q]), /in_quiz/); await no('game by anon', as(null, "select public.start_game('db1')", [], 'anon'), /permission denied/);
  await as(gid, 'select public.answer_game($1,$2,0)', [g1.id, n1.pos]); await no('game answer twice', as(gid, 'select public.answer_game($1,$2,1)', [g1.id, n1.pos]), /game_over/);
  let b0 = await total(gid), r1 = await play(gid, 5); assert(r1.hits === 5 && r1.paid === 0 && await total(gid) === b0); r1 = await play(gid, 10); assert(r1.score === 150 && r1.paid === 150 && await total(gid) === b0 + 150);
  const r2 = await play(gid, 10, 10); assert(r2.score === 100 && !r2.qs.some(x => r1.qs.includes(x)), String(r2.score)); const r3 = await play(gid, 10, 30); assert(r3.hits === 0 && r3.score === 0);
  const gb = await as(u2, "select public.game_board('db1','day')"); assert(gb.rows.length === 1 && gb.rows[0].pts === 150 && gb.me === null); console.log('game: speed pays, guessing and late answers do not');
  assert((await a.query('select count(*)::int n from app.profiles p where total <> (select coalesce(sum(pts),0) from app.points where user_id=p.id)')).rows[0].n === 0);
  // guard, week start
  let g; for (let i = 0; i < 61; i++) g = await as(null, "select public.signup_guard('9.9.9.9','new1')", [], 'service_role'); assert(g === 'slow'); assert(await as(null, "select public.signup_guard('8.8.8.8','OMAR')", [], 'service_role') === 'taken');
  console.log('week starts', (await a.query("select to_char(app.span_start('week') at time zone 'Africa/Cairo','Dy DD Mon HH24:MI') d")).rows[0].d); console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
