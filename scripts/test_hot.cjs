// The examples in the search bar, against an empty local Postgres with the migrations. Usage: PGHOST=.. PGPORT=.. node scripts/test_hot.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(), T = ['hot_a', 'hot_b', 'hot_c'];
  const clean = async () => { await a.query("delete from auth.users where email like 'th\\_%'"); await a.query("delete from app.parts where id like 'hot\\_%'; delete from app.questions where id like 'hot\\_%'; delete from app.cards where id like 'hot\\_%'; delete from app.hot"); }; await clean();
  const run = async (uid, sql, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return Object.values((await c.query(sql, x)).rows[0] || {})[0]; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const U = []; for (const n of ['th_nour', 'th_omar']) U.push((await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id);
  await a.query("insert into app.subjects(key,name,version) values('db1','Database 1',1) on conflict do nothing").catch(() => a.query("insert into app.subjects(key) values('db1') on conflict do nothing"));
  for (const t of T) { await a.query("insert into app.questions(id,subject,topic,ord,imp,data,ans,why) values($1,'db1','x',1,1,'{\"q\":\"q\",\"o\":[\"a\",\"b\"]}',0,'')", [t + '_q']); await a.query("insert into app.parts(id,subject,ord,topic,title,re,qs) values($1,'db1',1,'x',$2,'x',$3)", [t, JSON.stringify([t.toUpperCase(), t]), [t + '_q']]); }
  const hot = async (fresh = true) => { if (fresh) await a.query('delete from app.hot'); return run(U[0], 'select public.hot()'); }, mine = l => l.filter(x => x.startsWith('HOT_'));
  for (const f of ['hot()', "found('hot_a')"]) { await no('visitor ' + f, run(null, `select public.${f}`, [], 'anon'), /permission denied/); await no('no account ' + f, run(null, `select public.${f}`), /no_profile/); }
  for (const t of ['finds', 'hot']) await no('read app.' + t, run(U[0], `select * from app.${t}`), /permission denied/);
  assert.deepEqual(mine(await hot()), []);
  const did = (u, t, ago = '1 hour') => a.query(`insert into app.attempts(user_id,q_id,first_ok,last_ok,at) values($1,$2,true,true,now()-$3::interval)`, [u, t + '_q', ago]);
  await did(U[0], 'hot_a', '8 days'); assert.deepEqual(mine(await hot()), []); console.log('a week is the limit');
  await did(U[0], 'hot_b'); await did(U[1], 'hot_b'); await did(U[0], 'hot_c'); assert.deepEqual(mine(await hot()), ['HOT_B', 'HOT_C']);
  for (let i = 0; i < 3; i++) await run(U[0], "select public.found('hot_c')"); await run(U[0], "select public.found('nothing')"); await run(U[0], 'select public.found(null)');
  assert.deepEqual(mine(await hot(false)), ['HOT_B', 'HOT_C']); assert.deepEqual(mine(await hot()), ['HOT_C', 'HOT_B']); console.log('searches count, and the answer is kept for 10 minutes');
  await a.query("update app.finds set day = day - 8"); assert.deepEqual(mine(await hot()), ['HOT_B', 'HOT_C']);
  await clean(); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
