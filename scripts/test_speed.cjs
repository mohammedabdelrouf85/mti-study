// The faster readiness gives the same answer as before, and public.many gives the same answers as the single calls and nothing more.
// Needs the content (admin_import). It makes its own students and deletes them. Usage: PGHOST=.. PGPORT=.. node scripts/test_speed.cjs
const { Client } = require('pg'), assert = require('assert'), fs = require('fs');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query("delete from auth.users where email like 'sp_%'");
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [`sp_${n}@users.invalid`, { username: `sp_${n}`, phone: '01012345678' }])).rows[0].id;
  const run = async (uid, sql, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); const r = await c.query(sql, x); return Object.values(r.rows[0])[0]; } finally { await c.end(); } };
  const many = (uid, l, role) => run(uid, 'select public.many($1)', [JSON.stringify(l)], role), no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const ids = [await mk('nour'), await mk('omar'), await mk('sara')];
  for (const [i, n] of [[0, 900], [1, 120]]) await a.query("insert into app.attempts (user_id, q_id, first_ok, last_ok, asks, misses, fix_from) select $1, id, r < .7, r < .8, case when r < .95 then 1 else 0 end, 0, case when r > .75 and r < .8 then now() end from (select id, random() r from app.questions order by random() limit $2) x", [ids[i], n]);

  // readiness as it was, in the words of 0080
  let old = (await a.query("select pg_get_functiondef('public.readiness()'::regprocedure) d")).rows[0].d; const now = old;
  old = old.replace("where q.subject not in (select subject from app.exam_scope) or (q.subject, q.topic) in (select subject, topic from app.exam_scope)", 'where app.in_exam(q.subject, q.topic)').replaceAll("case when q.data ? 'tf' then", 'case when app.is_tf(q.data) then').replace('public.readiness()', 'public.readiness_old()'); assert(old.includes('app.in_exam') && !now.includes('app.in_exam'));
  await a.query(old); try {
    const same = async () => { for (const id of ids) assert.deepEqual(await run(id, 'select public.readiness()'), await run(id, 'select public.readiness_old()')); };
    await same(); await a.query('begin'); await a.query('commit'); const keep = (await a.query('select * from app.exam_scope')).rows; await a.query('delete from app.exam_scope'); try { await same(); } finally { for (const k of keep) await a.query('insert into app.exam_scope values ($1, $2)', [k.subject, k.topic]); }
  } finally { await a.query('drop function public.readiness_old()'); } console.log('readiness: the same answers, with exam topics and without');

  // the most asked topics, as they were counted before
  const hot = (await a.query("select pg_get_functiondef('public.hot()'::regprocedure) d")).rows[0].d, was = hot.replace('cross join lateral unnest(p.qs) q(id) join app.attempts a on a.q_id = q.id', 'join app.attempts a on a.q_id = any(p.qs)').replace('cross join lateral unnest(p.cards) q(id) join app.card_states c on c.card_id = q.id', 'join app.card_states c on c.card_id = any(p.cards)').replace('public.hot()', 'public.hot_old()');
  assert(!was.includes('unnest')); await a.query(was); try { await a.query('delete from app.hot'); const x = await run(ids[0], 'select public.hot()'); await a.query('delete from app.hot'); assert.deepEqual(x, await run(ids[0], 'select public.hot_old()')); assert(x.length > 0); } finally { await a.query('drop function public.hot_old()'); } console.log('the most asked topics: the same list');

  const S = { p_subject: 'isa' }, L = [['home_state'], ['my_code'], ['my_major'], ['hot'], ['goals'], ['asks'], ['duels'], ['challenges'], ['my_moods'], ['exam_ask'], ['result_ask'], ['hour_ask'], ['source_ask'], ['closing_ask'], ['readiness'], ['board', { p_span: 'day' }], ['board', { p_span: 'all', p_scope: 'isa' }], ['study_board', { p_span: 'week' }], ['badges'], ['profile', { p_name: 'sp_omar' }], ['pictures', { p_names: ['sp_omar', 'sp_sara'] }], ['subject_state', S], ['lesson_list', S], ['show_list', { ...S, p_lang: 'ar' }], ['parts', S], ['easy_list', S], ['hardest', S], ['my_misses', S], ['survey_due', S], ['night_sync', S], ['plan_sync', S]];
  const src = fs.readFileSync(__dirname + '/../src/api.js', 'utf8'), pack = src.match(/PACK = new Set\('([^']+)'/)[1].split(' '); assert.deepEqual([...new Set(L.map(x => x[0]))].sort(), pack.sort()); console.log('the page and the database have the same', pack.length, 'names');
  const calm = v => JSON.parse(JSON.stringify(v, (k, x) => ['ago', 'left', 'now'].includes(k) ? 0 : x) ?? 'null');
  for (let i = 0; i < L.length; i += 16) { const part = L.slice(i, i + 16), r = await many(ids[0], part.map(([f, x]) => ({ f, a: x || {} }))); assert(r.length === part.length);
    for (const [j, [f, x = {}]] of part.entries()) { const k = Object.keys(x); let one, bad; try { one = await run(ids[0], `select public.${f}(${k.map((n, m) => `${n} => $${m + 1}`)})`, k.map(n => x[n])); } catch (e) { bad = e; } if (bad) assert(r[j].e === bad.message && r[j].c === bad.code, f); else assert.deepEqual(calm(r[j].v), calm(one), f); } }
  console.log('together or alone:', L.length, 'calls, the same answers');
  const m = await many(ids[0], [{ f: 'my_major' }, { f: 'delete_me' }, { f: 'admin_view' }, { f: 'night_sync', a: { p_subject: '!' } }, { f: 'my_code' }]); assert(m[0].v !== undefined && m[1].e === 'bad_calls' && m[2].e === 'bad_calls' && m[3].e === 'bad_night' && m[4].v === false); console.log('one error stays alone, and no other name can be asked for');
  await many(ids[0], [{ f: 'night_sync', a: { ...S, p_state: { u: 1, rev: 0, steps: [] } } }]); assert((await a.query('select 1 from app.night where user_id = $1', [ids[0]])).rowCount === 0); console.log('it saves nothing');
  assert((await many(ids[1], [{ f: 'home_state' }]))[0].v.username === 'sp_omar'); assert((await many(null, [{ f: 'home_state' }]))[0].e === 'no_profile');
  await no('visitor', many(ids[0], [{ f: 'home_state' }], 'anon'), /permission denied/); await no('too many', many(ids[0], Array(21).fill({ f: 'my_code' })), /bad_calls/); await no('not a list', run(ids[0], "select public.many('{}')"), /bad_calls/);
  await a.query("delete from auth.users where email like 'sp_%'"); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
