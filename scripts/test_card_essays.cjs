// Finance: a written question in place of the quiz after the cards (migration 0096). Local Postgres only. Everything it does is rolled back.
// Usage: PGHOST=.. PGPORT=.. node scripts/test_card_essays.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('begin');
  await a.query('delete from auth.users'); const u = (await a.query("insert into auth.users(email,raw_user_meta_data) values('nour@users.invalid',$1) returning id", [{ username: 'nour', phone: '01012345678' }])).rows[0].id;
  for (const s of ['fin', 'money', 'cost']) { await a.query('insert into app.subjects(key) values($1) on conflict do nothing', [s]); await a.query('delete from app.cards where subject=$1', [s]); await a.query('delete from app.essay_extra where subject=$1', [s]); await a.query("insert into app.cards(id,subject,ord,imp,topic,data) select $1||'zc'||g,$1,g,1,'t','{}' from generate_series(1,30) g", [s]); await a.query("insert into app.essay_extra(id,subject,n,w) select $1||':z'||g,$1,-g,'{\"q\":[\"q\",\"q\"]}' from generate_series(1,5) g", [s]); }
  await a.query("select set_config('request.jwt.claim.sub',$1,true)", [u]);
  const rate = (id, k = true) => a.query('select public.rate_card($1,$2) v', [id, k]).then(r => r.rows[0].v), total = async () => (await a.query('select total from app.profiles where id=$1', [u])).rows[0].total;
  const solve = async (id, sc) => { const t = (await a.query('select public.essay_begin($1,$2) v', [u, id])).rows[0].v; assert(t.try, JSON.stringify(t)); await a.query("select public.essay_end($1,'done',$2,'{\"points\":[]}')", [t.try, sc]); return (await a.query('select paid, result from app.essay_tries where id=$1', [t.try])).rows[0]; };
  let w; for (let i = 1; i <= 25; i++) w = await rate(`finzc${i}`); assert.deepEqual(w, { n: 25, pts: 150 }); assert.equal(await total(), 0); console.log('Finance: 25 cards in a row, and nothing is paid before a question');
  let r = await solve('fin:z1', 4); assert(r.paid === 0 && r.result.cards === undefined && await total() === 0); console.log('under 5: the points keep waiting');
  r = await solve('fin:z1', 9); assert(r.result.cards === 60 && r.paid === 0 && await total() === 60); console.log('5 or more: 10 cards');
  r = await solve('fin:z1', 10); assert(r.result.cards === undefined && await total() === 60); console.log('the same question again: nothing');
  r = await solve('fin:z2', 8); assert(r.result.cards === 60 && r.paid === 16 && await total() === 136); r = await solve('fin:z3', 5); assert(r.result.cards === 30 && await total() === 176); r = await solve('fin:z4', 5); assert(r.result.cards === undefined); assert.equal((await rate('finzc1')).pts, 0); console.log('the rest, and no card is paid twice');
  for (let i = 1; i <= 10; i++) await rate(`costzc${i}`); const b = await total(); r = await solve('cost:z1', 9); assert(r.result.cards === undefined && await total() === b + 18); await a.query('savepoint s'); await assert.rejects(rate('costzc11'), /quiz_due/); await a.query('rollback to s'); console.log('Cost: still the quiz after 10');
  const m0 = await total(); for (let i = 1; i <= 12; i++) await rate(`moneyzc${i}`); assert.equal(await total(), m0); r = await solve('money:z1', 9); assert(r.result.cards === 60); console.log('Money: like Finance');
  assert.equal((await a.query('select (select total from app.profiles where id=$1) - (select sum(pts) from app.points where user_id=$1) d', [u])).rows[0].d * 1, 0);
  for (const f of ['no_mcq(text)', 'card_stop(text)', 'pay_cards(uuid,text)']) assert.equal((await a.query("select has_function_privilege('authenticated','app.'||$1,'execute') x", [f])).rows[0].x, false);
  await a.query('rollback'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
