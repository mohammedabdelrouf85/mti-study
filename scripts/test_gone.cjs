// A deleted account: its study data stays for the admin, the person is gone for everybody else, and the phone, email and messages are not kept.
// Local Postgres only: it deletes every account. Usage: PGHOST=.. PGPORT=.. PGDATABASE=.. node test_gone.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open(), one = async (s, x = []) => Object.values((await a.query(s, x)).rows[0])[0];
  const gone = (await a.query("select relname t from pg_class where relnamespace='app'::regnamespace and relkind='r' and relname like 'gone%'")).rows.map(r => r.t); assert(gone.length === 18);
  await a.query('delete from auth.users'); await a.query('truncate app.deletions, ' + gone.map(t => 'app.' + t).join(', '));
  const mk = async (n, g) => { const id = (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id; await a.query("update app.profiles set gender=$2, name_state='ok' where id=$1", [id, g]); return id; };
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const u = await mk('nour', 'f'), v = await mk('ziad', 'm'), w = await mk('hana', 'f'), adm = await mk('boss', 'm'); await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  // something of every kind for nour, and a challenge with ziad
  const qs = (await a.query("select id, ans from app.questions where subject='db1' order by id limit 6")).rows, card = await one("select id from app.cards where subject='db1' limit 1"), full = await one("select id from app.exams where kind='full' and subject='db1' limit 1"), essay = await one("select id from app.essays where subject='db1' limit 1");
  for (const q of qs.slice(0, 4)) await as(u, 'answer_question', [q.id, (q.ans + 1) % 2]); await as(v, 'answer_question', [qs[0].id, qs[0].ans]);
  await a.query("select app.pay($1,'mcq','x',90)", [u]); await a.query("insert into app.points(user_id,kind,ref,pts) values($1,'rank',(app.today()-1)::text||':1',50)", [u]); await a.query('update app.profiles p set total=(select coalesce(sum(pts),0) from app.points where user_id=p.id)');
  await a.query("insert into app.study values($1,'db1',app.today(),600,0),($1,'isa',app.today()-1,300,0),($2,'db1',app.today(),120,0)", [u, v]); await a.query("insert into app.activity(user_id,day,secs,answers,wrong,cards) values($1,app.today(),900,0,0,0) on conflict (user_id,day) do update set secs=900", [u]);
  await a.query("insert into app.events(user_id,kind,device) values($1,'in','phone')", [u]); await a.query("insert into app.card_states(user_id,card_id,known,asks,misses) values($1,$2,false,3,2)", [u, card]);
  await a.query("with t as (insert into app.exam_tries(user_id,exam_id,started_at,ends_at,done_at,counts,first,n,hits,pct,paid) values($1,$2,now(),now(),now(),true,true,1,0,0,0) returning id) insert into app.exam_items(try_id,pos,q_id,mix,choice,ok,pts) select id,0,$3,'{0,1,2,3}',1,false,0 from t", [u, full, qs[0].id]);
  await a.query("with t as (insert into app.games(user_id,subject,created_at,done_at,score,hits,ms,paid) values($1,'db1',now(),now(),1,1,1,0) returning id) insert into app.game_items(game_id,pos,q_id,asked_at,choice,ok,pts) select id,0,$2,now(),1,false,0 from t", [u, qs[0].id]);
  await a.query("insert into app.essay_tries(user_id,essay_id,subject,state,score,result,paid) values($1,$2,'db1','done',7,'{}',0)", [u, essay]);
  await a.query("with d as (insert into app.duels(subject,a,b,q_ids,state) values('db1',$1,$2,array_fill($3::text, array[10]),'done') returning id) insert into app.duel_plays(duel_id,user_id,started_at,done_at,hits,ms,paid) select d.id,x,now(),now(),1,1,0 from d, unnest(array[$1::uuid,$2::uuid]) x", [u, v, qs[0].id]);
  await a.query("insert into app.easy values ('db1_nf1', '{\"ar\":[\"x\",[],\"y\"]}') on conflict (part) do nothing"); await a.query("insert into app.easy_votes(user_id,part,what,rate) values($1,'db1_nf1','explain',3)", [u]); await a.query("insert into app.feedback(user_id,stars,body) values($1,5,'secret words')", [u]);
  const strip = r => { const s = JSON.parse(JSON.stringify(r)); delete s.genders; delete s.gone; for (const x of [...Object.values(s.best || {}), ...Object.values(s.spans || {}).flatMap(y => y.top)]) if (x) delete x.gone; return s; };
  const all = async () => ({ t: strip(await as(adm, 'admin_totals', [false])), d: (await as(adm, 'admin_days', [7, false])).days.map(({ peak, ...x }) => x), s: (await as(adm, 'admin_days', [7, false])).subjects, a: await as(adm, 'admin_analysis', ['db1', false]), w: await as(adm, 'admin_weak', ['db1', false]) });
  const people = async (k = 'all') => as(adm, 'admin_people', [k, false]), before = await all(), pb = (await people()).find(p => p.u === 'nour'), nb = await as(adm, 'admin_notes'), rank = (await as(u, 'profile')).rank; assert(pb.exams === 1 && pb.duels === 1 && pb.games === 1 && pb.essays === 1 && pb.study === 900 && pb.answers >= 4);
  assert.deepEqual([pb.rank, pb.won, pb.gone], [rank, [1, 1], null]);
  // nour deletes her account: every number of the admin is the same as before
  await as(u, 'delete_me'); for (const [k, x] of Object.entries(await all())) assert.deepEqual(x, before[k], k); console.log('the numbers did not change');
  const pa = (await people()).find(p => p.u === 'nour'), { ago, gone: ga, self, ...x } = pa, { ago: _, gone: __, self: ___, ...y } = pb; assert(ga && self === true); assert.deepEqual({ ...x, of: 0 }, { ...y, of: 0 });
  const na = await as(adm, 'admin_notes'); assert.deepEqual([na.site, na.study, na.live], [nb.site, nb.study, nb.live]); assert(na.users === nb.users - 1 && na.gone[0].kept && na.gone[0].self);
  let r = await as(adm, 'admin_totals', [false]); assert.deepEqual(r.genders.f, { all: 1, on: r.genders.f.on }); assert(r.spans.all.top[0].u === 'nour' && r.spans.all.top[0].gone && r.best.total.gone); assert.deepEqual(r.gone, { n: 1, kept: 1, pts: 0 });
  // nothing of her in the live tables, and what must go is gone
  for (const { t, c } of (await a.query("select conrelid::regclass::text t, (select attname from pg_attribute where attrelid=conrelid and attnum=conkey[1]) c from pg_constraint where contype='f' and confrelid='app.profiles'::regclass")).rows) assert.equal(await one(`select count(*)::int from ${t} where ${c}=$1`, [u]), 0, t); assert.equal(await one('select count(*)::int from auth.users where id=$1', [u]), 0);
  let text = ''; for (const t of gone) text += JSON.stringify((await a.query('select * from app.' + t)).rows); assert(!/0101|users\.invalid|secret words/.test(text), 'a phone, an email or a message was kept'); assert(text.includes('nour'));
  // no student sees her, and nobody but the admin reads what was kept
  for (const [f, z] of [['board', ['all']], ['board', ['day']], ['home_state', []], ['duels', []], ['bell', []], ['easy_list', ['db1']]]) assert(!JSON.stringify(await as(v, f, z)).includes('nour'), f); await no('her page', as(v, 'profile', ['nour']), /no_student/);
  for (const t of [...gone, 'all_profiles', 'all_points']) for (const role of ['authenticated', 'anon']) { const c = await open(); await c.query('set role ' + role); let e; try { await c.query('select * from app.' + t); } catch (z) { e = z; } await c.end(); assert(/permission denied/.test(e?.message), t); }
  await no('a student reads the details', as(v, 'admin_people', ['all', false]), /not_admin/);
  // the same name again is a new person with nothing of the old one
  const u2 = await mk('nour', 'f'); assert.equal((await as(u2, 'home_state')).total ?? 0, 0); r = (await people()).filter(p => p.u === 'nour'); assert(r.length === 2 && r.filter(p => p.gone).length === 1 && !r.find(p => !p.gone).pts);
  // ziad is deleted from outside the site, and the challenge is counted once for each side
  const was = strip(await as(adm, 'admin_totals', [false])).spans.all.duels; await a.query('delete from auth.users where id=$1', [v]); assert.equal((await as(adm, 'admin_totals', [false])).spans.all.duels, was); assert.equal((await people()).find(p => p.u === 'ziad').self, false);
  // an account with nothing can be deleted too, and an admin still can't delete himself
  await as(w, 'delete_me'); await no('an admin', as(adm, 'delete_me'), /admin_account/); assert.equal(await one('select count(*)::int from app.gone_profiles'), 3);
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
