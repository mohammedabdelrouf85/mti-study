// The faces on questions and the survey after a study plan: who may send them, what is kept and who reads it.
// Local Postgres with the migrations and the db1 content. Usage: PGHOST=.. PGPORT=.. node scripts/test_opinions.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query("delete from auth.users where email like 'op_%'");
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [nour, ziad, adm] = [await mk('op_nour'), await mk('op_ziad'), await mk('op_boss')]; await a.query("update app.profiles set role = 'admin' where id = $1", [adm]); await a.query('delete from app.q_moods'); await a.query('delete from app.plan_surveys');
  const [q, q2] = (await a.query("select id from app.questions where subject = 'db1' order by ord limit 2")).rows.map(x => x.id), top = (await a.query("select id from app.top_questions where subject = 'db1' limit 1")).rows[0]?.id;
  assert.deepEqual(await as(nour, 'my_moods'), {}); await as(nour, 'mood_send', [q, 3]); await as(nour, 'mood_send', [q, 1]); await as(nour, 'mood_send', [q2, 2]); await as(nour, 'mood_send', [q2, 0]); assert.deepEqual(await as(nour, 'my_moods'), { [q]: 1 }); console.log('one choice a question, a second tap takes it back');
  assert.deepEqual(await as(ziad, 'my_moods'), {}); await as(ziad, 'mood_send', [q, 3]); if (top) await as(ziad, 'mood_send', [top, 2]); await as(adm, 'mood_send', [q, 1]); console.log('each student has their own');
  for (const x of [[q, 4], [q, null], ['nope', 1]]) await no(JSON.stringify(x), as(nour, 'mood_send', x), /bad_mood/);
  assert.equal(await as(nour, 'survey_due', ['db1']), true); await no('an empty survey', as(nour, 'survey_send', ['db1', 0, 0, 0, '  ']), /bad_survey/); await no('a made-up face', as(nour, 'survey_send', ['db1', 4, 0, 0]), /bad_survey/); await no('no such subject', as(nour, 'survey_send', ['zz', 1, 0, 0]), /bad_survey/);
  await as(nour, 'survey_send', ['db1', 3, 0, 2, '  more joins  ']); assert.equal(await as(nour, 'survey_due', ['db1']), false); await as(ziad, 'survey_send', ['db1', 1, 1, 1, 'y'.repeat(900)]); await as(adm, 'survey_send', ['db1', 3, 3, 3]); console.log('asked until answered, once a subject');
  let v = await as(adm, 'admin_opinions', ['db1', false]); const row = v.moods.list.find(x => x.id === q);
  assert.deepEqual([v.survey.n, v.survey.questions, v.survey.explain, v.survey.plan], [2, [1, 0, 1], [0, 0, 1], [0, 1, 1]]); assert.equal(v.survey.list.find(x => x.u === 'op_nour').note, 'more joins'); assert.equal(v.survey.list.find(x => x.u === 'op_ziad').note.length, 500);
  assert.deepEqual([row.great, row.mid, row.low], [1, 0, 1]); assert(row.q && !/"ans"/.test(JSON.stringify(v))); console.log('admins left out unless ticked');
  v = await as(adm, 'admin_opinions', [null, true]); assert.equal(v.survey.n, 3); assert.equal(v.moods.list.find(x => x.id === q).low, 2); if (top) assert(v.moods.list.some(x => x.id === top), 'a top question'); assert.equal((await as(adm, 'admin_opinions', ['isa', true])).moods.n, 0);
  await no('student reads them', as(nour, 'admin_opinions', [null, false]), /not_admin/);
  for (const [f, x] of [['my_moods', []], ['mood_send', [q, 1]], ['survey_due', ['db1']], ['survey_send', ['db1', 1, 1, 1]]]) await no('visitor: ' + f, as(null, f, x, 'anon'), /permission denied/);
  for (const t of ['q_moods', 'plan_surveys']) { const c = await open(); await c.query('set role authenticated'); await no('the table ' + t, c.query('select * from app.' + t), /permission denied/); await c.end(); }
  const d = (await a.query('select app.dump() v')).rows[0].v; assert(d.q_moods.length && d.plan_surveys.length === 3); console.log('in the backup');
  await a.query('delete from auth.users where id = $1', [nour]); assert.equal((await a.query('select (select count(*) from app.q_moods where user_id = $1) + (select count(*) from app.plan_surveys where user_id = $1) n', [nour])).rows[0].n, '0'); console.log('removed with the account');
  await a.query("delete from auth.users where email like 'op_%'"); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
