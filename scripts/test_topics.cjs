// Search and topic pages, against a local Postgres that holds the content, the lessons and the parts. Usage: PGHOST=.. PGPORT=.. node scripts/test_topics.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query("delete from auth.users where email like 'tt\\_%'");
  const u = (await a.query("insert into auth.users(email,raw_user_meta_data) values('tt_nour@users.invalid','{\"username\":\"tt_nour\",\"phone\":\"01012345678\"}') returning id")).rows[0].id;
  const run = async (uid, sql, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); const r = await c.query(sql, x); return r.rows[0] && Object.values(r.rows[0])[0]; } finally { await c.end(); } };
  const as = (uid, f, x = [], role) => run(uid, `select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x, role), one = async (q, x) => Object.values((await a.query(q, x)).rows[0])[0];
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  for (const [f, x] of [['search', ['join']], ['parts', ['db1']]]) { await no('visitor ' + f, as(null, f, x, 'anon'), /permission denied/); await no('no account ' + f, as(null, f, x), /no_profile/); }
  await no('read app.parts', run(u, 'select * from app.parts'), /permission denied/); await no('rebuild', run(u, "select app.build_parts('db1')"), /permission denied/);
  // topics
  for (const k of ['db1', 'isa', 'fin', 'money', 'cost', 'prog']) {
    const p = await as(u, 'parts', [k]), c = await as(u, 'content', [k]), C = new Set(c.cards.map(x => x.id)), Q = new Set(c.qs.map(x => x.id)); assert(p.length > 15);
    for (const x of p) { assert(c.extra.topics[x.t], x.id); assert(x.cards.every(i => C.has(i)) && x.qs.every(i => Q.has(i)) && new Set(x.qs).size === x.qs.length && new Set(x.cards).size === x.cards.length); assert(x.cards.length + x.qs.length + x.pages.length >= 5, x.id + ' is nearly empty'); assert(Object.keys(x).sort().join() === 'cards,id,pages,qs,t,title'); }
    console.log(k, p.length, 'topics');
  }
  // search: Arabic and English, many spellings
  const top = async (q, s = null) => (await as(u, 'search', [q, s])).parts[0]?.id;
  for (const [q, id] of [['JOIN', 'db1_join'], ['جوين', 'db1_join'], ['يعني ايه الـ JOIN؟', 'db1_join'], ['joins', 'db1_join'], ['2nf', 'db1_nf2'], ['المفتاح الأساسي', 'db1_keys'], ['نقطه التعادل', 'cost_breakeven'], ['WACC', 'fin_wacc'], ['recursion', 'prog_recursion'], ['use case', 'isa_usecase'], ['فيفو', 'cost_fifo']]) assert.equal(await top(q), id, q);
  const j = await as(u, 'search', ['join', 'db1']); assert(j.pages.n > 3 && j.cards.n > 5 && j.qs.n > 5 && j.qs.list.length <= 10 && j.parts.every(p => p.s === 'db1')); console.log('finds in both languages');
  // nothing that belongs to an answer goes out, and nothing is found through it
  const seen = new Set(); JSON.stringify(j.qs, (k, v) => { if (k && isNaN(k)) seen.add(k); return v; }); assert.deepEqual([...seen].sort(), ['code', 'id', 'list', 'n', 'q', 's', 't', 'tf']);
  const q0 = await one("select id from app.questions where subject='db1' limit 1"), old = await one('select why from app.questions where id=$1', [q0]); await a.query("update app.questions set why='zzqqx marker' where id=$1", [q0]); assert((await as(u, 'search', ['zzqqx'])).qs.n === 0); await a.query('update app.questions set why=$2 where id=$1', [q0, old]);
  const keep = JSON.stringify(await as(u, 'parts', ['db1'])); await a.query("begin; update app.questions set ans=0, why='' where subject='db1'"); await a.query("select app.build_parts('db1')"); assert.equal(await one("select count(*)::int from app.parts p where subject='db1' and qs <> (select array_agg(x) from jsonb_array_elements_text((select e->'qs' from jsonb_array_elements($1::jsonb) e where e->>'id'=p.id)) x)", [keep]), 0); await a.query('rollback'); console.log('the answers play no part');
  // odd input
  for (const q of ['%', '_', '', ' ', 'a', '؟؟', null]) assert((await as(u, 'search', [q])).short, 'short ' + q); for (const q of ["'; drop table app.cards; --", '%%%join%%%', 'x'.repeat(5000), '\\', '((((', 'join\u0001']) await as(u, 'search', [q]); assert((await as(u, 'search', ['join', 'zz'])).cards.n === 0);
  // closed explanations stay closed here too
  await a.query("delete from app.lesson_open where subject='db1'"); assert((await as(u, 'search', ['join', 'db1'])).pages.n === 0 && (await as(u, 'parts', ['db1'])).every(p => !p.pages.length)); assert((await as(u, 'search', ['join', 'db1'])).parts.every(p => p.pages === 0)); await a.query("insert into app.lesson_open(subject) values('db1')"); console.log('closed explanations stay closed');
  await a.query('delete from auth.users where id=$1', [u]); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
