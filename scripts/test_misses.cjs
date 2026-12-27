// Who falls where: a student gets only their own mistakes, and the names are for the admin alone.
// Local Postgres only: it deletes every account. Needs the Database 1 content (admin_import). Usage: PGHOST=.. PGPORT=.. PGDATABASE=.. node test_misses.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open();
  await a.query('delete from auth.users'); await a.query("do $$ declare t text; begin for t in select relname from pg_class where relnamespace='app'::regnamespace and relkind='r' and relname like 'gone%' loop execute 'truncate app.' || t; end loop; end $$"); await a.query('delete from app.deletions');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [u, v, adm] = [await mk('nour'), await mk('ziad'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  const [q1, q2] = (await a.query("select id from app.questions where subject='db1' order by id limit 2")).rows.map(r => r.id), k = (await a.query("select id from app.cards where subject='db1' order by id limit 1")).rows[0].id;
  const miss = (x, q, n, ok) => a.query('insert into app.attempts(user_id,q_id,first_ok,last_ok,asks,misses) values($1,$2,false,$3,$4,$5)', [x, q, ok, n + 1, n]);
  await miss(u, q1, 3, false); await miss(u, q2, 1, true); await miss(v, q1, 1, false); await miss(adm, q2, 2, false);
  await a.query('insert into app.card_states(user_id,card_id,known) values($1,$2,false)', [u, k]);
  // the student's own, and nothing of anybody else
  let r = await as(u, 'my_misses', ['db1']); assert.deepEqual(r.qs.map(x => [x.id, x.n, x.still]), [[q1, 3, true], [q2, 1, false]]); assert.deepEqual(r.cards.map(x => [x.id, x.n, x.still]), [[k, 1, true]]);
  assert(r.qs.every(x => x.q && !('right' in x) && !('why' in x) && !('a' in x)) && typeof r.cards[0].q === 'string'); assert(!/ziad|boss/.test(JSON.stringify(r)));
  r = await as(v, 'my_misses', ['db1']); assert.deepEqual([r.qs.map(x => x.n), r.cards], [[1], []]); assert.deepEqual((await as(u, 'my_misses', ['fin'])).qs, []);
  await no('anon my_misses', as(null, 'my_misses', ['db1'], 'anon'), /permission denied/); await no('student admin_missers', as(u, 'admin_missers', ['db1', false]), /not_admin/); await no('anon admin_missers', as(null, 'admin_missers', ['db1', false], 'anon'), /permission denied/);
  const c = await open(); await c.query('set role authenticated'); await no('view', c.query('select * from app.missed'), /permission denied/); await c.end();
  // the admin's names: the same counts as the analysis lists
  r = await as(adm, 'admin_missers', ['db1', false]); assert.deepEqual(r.who.mcq[q1], [{ u: 'nour', n: 3, gone: false }, { u: 'ziad', n: 1, gone: false }]); assert.deepEqual(r.who.mcq[q2], [{ u: 'nour', n: 1, gone: false }]); assert.deepEqual(r.who.cards[k], [{ u: 'nour', n: 1, gone: false }]);
  assert.deepEqual(r.students, [{ u: 'nour', gone: false, qs: 2, cards: 1, subs: { db1: [2, 1] } }, { u: 'ziad', gone: false, qs: 1, cards: 0, subs: { db1: [1, 0] } }]);
  const list = (await as(adm, 'admin_analysis', ['db1', false])); for (const x of list.mcq) assert.equal(x.missed, r.who.mcq[x.id].length);
  assert((await as(adm, 'admin_missers', [null, true])).students.some(s => s.u === 'boss'));
  const w = await as(adm, 'admin_weak', ['db1', false]); assert(w.length && w.every(x => x.qid));
  // the topics: most missed first, split by kind, with the names, for the admin only
  await no('student admin_topics', as(u, 'admin_topics', ['db1', false]), /not_admin/); await no('anon admin_topics', as(null, 'admin_topics', ['db1', false], 'anon'), /permission denied/);
  const t = await as(adm, 'admin_topics', ['db1', false]); assert.equal(t.reduce((n, x) => n + x.misses, 0), 3 + 1 + 1 + 1); assert(t.every((x, i) => !i || t[i - 1].misses >= x.misses));
  const top = t.flatMap(x => x.kinds.mcq?.top || []).find(x => x.id === q1); assert.deepEqual(top.who, [{ u: 'nour', n: 3, gone: false }, { u: 'ziad', n: 1, gone: false }]); assert(t.some(x => x.kinds.cards?.misses === 1) && top.right);
  assert((await as(adm, 'admin_topics', [null, false])).length >= t.length);
  await as(v, 'delete_me'); r = await as(adm, 'admin_missers', ['db1', false]); assert(r.who.mcq[q1].find(x => x.u === 'ziad').gone);
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
