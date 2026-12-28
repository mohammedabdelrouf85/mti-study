// The admin's search (0086): who may call it, how a number or a name finds the account, what the file holds and what it never holds.
// Local Postgres only: it deletes every account. Usage: PGHOST=.. PGPORT=.. PGDATABASE=.. node test_find.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open();
  await a.query('delete from auth.users'); await a.query("do $$ declare t text; begin for t in select relname from pg_class where relnamespace='app'::regnamespace and relkind='r' and relname like 'gone%' loop execute 'truncate app.' || t; end loop; end $$"); await a.query('delete from app.deletions');
  await a.query("insert into app.subjects(key) values('db1') on conflict do nothing");
  if (!(await a.query("select 1 from app.questions where id='tf_q1'")).rowCount) { await a.query("insert into app.questions(id,subject,ord,imp,topic,data,ans) values('tf_q1','db1',1,1,'sql','{\"q\":[\"What does SELECT do?\",\"\"],\"o\":[\"a\",\"b\",\"c\",\"d\"]}',0)"); await a.query("insert into app.cards(id,subject,ord,imp,topic,data) values('tf_c1','db1',1,1,'sql','{\"q\":[\"Primary key?\",\"\"],\"a\":[[\"x\"],[]]}')"); }
  const mk = async (n, phone) => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const u = await mk('nour_ali', '01012345678'), v = await mk('ziad', '01198765432'), adm = await mk('boss', '01555555555'); await a.query("update app.profiles set role='admin' where id=$1", [adm]); await a.query("update app.profiles set name_state='ok'");
  for (const [f, x] of [['admin_find', ['nour']], ['admin_user', [u]]]) { await no('student ' + f, as(v, f, x), /not_admin/); await no('owner ' + f, as(u, f, x), /not_admin/); await no('anon ' + f, as(null, f, x, 'anon'), /permission denied/); }
  const find = async q => (await as(adm, 'admin_find', [q])).map(x => x.u);
  for (const q of ['01012345678', '010 1234 5678', '+201012345678', '00201012345678', '٠١٠١٢٣٤٥٦٧٨', '(+20) 101-234-5678', '2345', 'nour', 'NOUR_ALI ', 'ali']) assert.deepEqual(await find(q), ['nour_ali'], q);
  for (const q of ['', 'n', '12', 'nobody', '%%', '__zz', "' or 1=1 --"]) assert.deepEqual(await find(q), [], q);
  // some of everything
  const run = (s, x) => a.query(s, x);
  await run("insert into app.study values($1,'db1',app.today(),600,0)", [u]); await run("insert into app.activity(user_id,day,secs,answers,wrong,cards) values($1,app.today(),900,10,4,2)", [u]);
  await run("insert into app.points(user_id,kind,ref,pts) values($1,'mcq','tf_q1',10)", [u]); await run("insert into app.attempts(user_id,q_id,first_ok,last_ok,asks,misses) values($1,'tf_q1',false,false,3,2)", [u]);
  await run("insert into app.card_states(user_id,card_id,known) values($1,'tf_c1',true)", [u]); await run('update app.card_states set misses=1 where user_id=$1', [u]); await run("insert into app.events(user_id,kind,device) values($1,'in','phone')", [u]);
  await run("insert into app.friends(a,b,state) values($1,$2,'yes')", [u, v]); await run("insert into app.posts(user_id,body,state) values($1,'يلا نذاكر','ok')", [u]);
  const t = (await run("insert into app.tickets(user_id,kind) values($1,'support') returning id", [u])).rows[0].id; await run("insert into app.ticket_msgs(ticket_id,body) values($1,'عندي مشكلة')", [t]);
  await run("insert into app.feedback(user_id,stars,body) values($1,5,'حلو')", [u]); await run("insert into app.student_notes(id,user_id,subject,body) values(gen_random_uuid(),$1,'db1','سر خاص جدا')", [u]);
  await run("insert into app.codes(user_id,hash) values($1,'SECRETHASH')", [u]).catch(e => console.log('codes not filled:', e.message));
  await run("update auth.users set pw='TopSecretPass1' where id=$1", [u]);
  const r = await as(adm, 'admin_user', [u]);
  assert.deepEqual([r.u, r.phone, r.total >= 0, r.gone, r.kinds.mcq, r.subs.db1.study, r.subs.db1.qs, r.subs.db1.misses, r.subs.db1.known], ['nour_ali', '01012345678', true, null, 10, 600, 1, 2, 1]);
  assert.deepEqual([r.days[0].study, r.days[0].site, r.days[0].pts, r.days[0].answers, r.missed.length, r.events.length, r.friends[0].u, r.posts[0].body, r.tickets[0].msgs[0].body, r.feedback.stars, r.notes], [600, 900, 10, 10, 2, 1, 'ziad', 'يلا نذاكر', 'عندي مشكلة', 5, 1]);
  const s = JSON.stringify(r); for (const x of ['سر خاص', 'SECRETHASH', 'TopSecretPass1', '"pw"', '"hash"', '@users.invalid']) assert(!s.includes(x), x);
  const g = await mk('gmailer', '01000000001'); await run("update auth.users set email='someone@gmail.com' where id=$1", [g]); assert.deepEqual(await find('someone@gm'), ['gmailer']); assert.equal((await as(adm, 'admin_user', [g])).email, 'someone@gmail.com');
  await no('an id that is not there', as(adm, 'admin_user', ['00000000-0000-0000-0000-000000000000']), /no_user/);
  // a deleted account: found by its name only, and what was kept of it
  await run('delete from auth.users where id=$1', [u]); assert.deepEqual(await find('01012345678'), []); const l = await as(adm, 'admin_find', ['nour']); assert(l.length === 1 && l[0].gone && l[0].phone === null);
  const d = await as(adm, 'admin_user', [l[0].id]); assert.deepEqual([d.u, !!d.gone, d.phone, d.subs.db1.study, d.posts.length, d.tickets.length, d.notes, d.streak], ['nour_ali', true, null, 600, 0, 0, 0, null]);
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
