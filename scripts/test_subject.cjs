// One subject in the analysis page (0101): only the admin, the counts, and how the estimated mark is made.
// Everything is made inside one transaction and taken back. Local Postgres only. Usage: PGHOST=.. PGPORT=.. node scripts/test_subject.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); await c.query('begin');
  const q = (s, x = []) => c.query(s, x), mk = async n => (await q('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const ask = async (uid, sub, admins = false, role = 'authenticated') => { await q('savepoint s'); try { await q('set local role ' + role); await q("select set_config('request.jwt.claim.sub',$1,true)", [uid || '']); const v = (await q('select public.admin_subject($1,$2) v', [sub, admins])).rows[0].v; await q('reset role'); return v; } catch (e) { await q('rollback to s'); throw e; } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  await q("insert into app.subjects(key,extra) values('fin','{\"topics\":{\"a\":\"A\"}}'),('isa','{\"topics\":{\"uc\":\"Use case\"}}'),('zz','{}') on conflict do nothing");
  await q("delete from media.films where subject in ('fin','isa')"); await q("delete from app.essay_extra where subject='fin'"); await q("delete from app.questions where subject='isa'"); await q('delete from app.exam_scope');
  const [boss, a, b, d, idle] = [await mk('sboss'), await mk('sfirst'), await mk('ssecond'), await mk('sthird'), await mk('sidle')]; await q("update app.profiles set role='admin' where id=$1", [boss]);
  for (const s of ['fin', 'isa']) { await no('student ' + s, ask(a, s), /not_admin/); await no('visitor ' + s, ask(null, s, false, 'anon'), /permission denied/); } await no('no such subject', ask(boss, 'nope'), /bad_subject/);
  // a subject with questions: 40 right of 50 in the one expected topic, 10 known cards, 2 hours
  await q("insert into app.questions(id,subject,ord,imp,topic,data,ans) select 'isa_t'||g,'isa',g,1,'uc','{\"q\":\"x\",\"o\":[\"a\",\"b\",\"c\",\"d\"]}',0 from generate_series(1,200) g");
  await q("insert into app.cards(id,subject,ord,imp,topic,data) select 'isa_k'||g,'isa',g,1,'uc','{}' from generate_series(1,20) g");
  await q("insert into app.attempts(user_id,q_id,first_ok,last_ok,asks,misses) select $1,'isa_t'||g,g<=40,g<=40,1,(g>40)::int from generate_series(1,50) g", [a]);
  await q("insert into app.card_states(user_id,card_id,known) select $1,'isa_k'||g,g<=10 from generate_series(1,20) g", [a]); await q("insert into app.study(user_id,subject,day,secs) values($1,'isa',app.today(),7200)", [a]);
  let v = await ask(boss, 'isa'), x = v.list.find(p => p.u === 'sfirst'); assert.equal(v.written, false); assert.equal(v.list.length, 1, 'who did nothing is not in the list');
  assert.deepEqual([x.secs, x.qs, x.ok, x.still, x.cards, x.known, x.ev, x.weak, x.misses], [7200, 50, 40, 10, 20, 10, 3, 'uc', 10]); assert.equal(x.mark, Math.round(10 * (35 + 30 * 45 / 150 + 25 * 45 / 60 + 5)) / 10); assert.equal(x.other, false);
  // a written subject: 40 questions, the first shares two versions of a film, a film of formulas, and one of a problem without a question. Weights: 3 x 2 + 34 + 1 = 41
  await q("insert into app.essay_extra(id,subject,n,w) select 'fin:e'||g,'fin',g-100,'{}' from generate_series(1,40) g");
  await q("insert into media.films(id,subject,ord,title,secs,path,essays) values('n1','fin',1,'A',100,'v3/a','{fin:e1}'),('n0','fin',2,'A old',50,'v1/a','{fin:e1}'),('f4','fin',3,'B',50,'v1/b','{fin:e4}'),('lawk','fin',0,'L',50,'v3/l','{}'),('npv','fin',4,'N',50,'v1/n','{}')");
  const film = (u, id, start, done, paid) => q(`insert into app.film_marks(user_id,film_id,started_at,done_at,paid_at) values($1,$2,now()-interval '1 hour',${done === null ? 'null' : `now()-interval '1 hour'+interval '${done} seconds'`},${paid ? 'now()' : 'null'})`, [u, id]);
  await film(b, 'n1', 0, 200, true); await film(b, 'n0', 0, null); await film(b, 'lawk', 0, null); await film(b, 'f4', 0, 3);
  await q("insert into app.essay_tries(user_id,essay_id,subject,state,score) values($1,'fin:e2','fin','done',4),($1,'fin:e2','fin','done',8),($1,'fin:e3','fin','failed',null)", [b]); await q("insert into app.essay_marks(user_id,essay_id) values($1,'fin:e5')", [b]);
  await q("insert into app.study(user_id,subject,day,secs) values($1,'fin',app.today(),4000),($2,'fin',app.today(),60)", [d, idle]);
  v = await ask(boss, 'fin'); const by = u => v.list.find(p => p.u === u); x = by('ssecond'); assert.equal(v.written, true); assert.equal(v.problems, 38); assert.equal(v.films, 4);
  assert.deepEqual([x.films, x.watched, x.fsecs, x.essays, +x.avg, x.own, x.ev], [2, 1, 100, 1, 8, 1, 3], 'a film marked done after 3 seconds is not counted'); assert.equal(x.mark, Math.round(10 * (35 + 30 * (2 * .7 + 2 * .8 + .4) / 41 + 12.5)) / 10);
  assert.equal(by('sthird').ev, 2); assert.equal(by('sidle').ev, 0); assert.equal(by('sidle').mark, null, 'a minute gives no mark'); assert(!by('sfirst') && !by('sboss'));
  await q("insert into app.study(user_id,subject,day,secs) values($1,'fin',app.today(),9000)", [boss]); assert(!(await ask(boss, 'fin')).list.some(p => p.adm)); assert((await ask(boss, 'fin', true)).list.some(p => p.adm)); assert.deepEqual((await ask(boss, 'zz')).list, []);
  // slides of the exam-night map: the steps passed, and the place in the open one
  await q("insert into app.night(user_id,subject,state,rev) values($1,'isa',$2,1)", [d, { i: 1, at: 1, steps: [{ k: 'slides', ids: [['l1', 0], ['l1', 1]] }, { k: 'slides', ids: [['l1', 1], ['l2', 0], ['l2', 1]] }, { k: 'slides', ids: [['l3', 0]] }] }]);
  assert.equal((await ask(boss, 'isa')).list.find(p => p.u === 'sthird').slides, 2, 'the same slide twice is one, and the slide on the screen is not passed yet');
  await q('rollback'); await c.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
