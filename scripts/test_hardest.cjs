// The 10 hardest questions of a subject: from 3 students up, fixed for the day, ids and a share only.
// Local Postgres only: it deletes every account. Needs the Database 1 content (admin_import). Usage: PGHOST=.. PGPORT=.. node test_hardest.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open();
  await a.query('delete from auth.users'); await a.query('delete from app.hardest');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [u, v, w, x, adm] = [await mk('nour'), await mk('ziad'), await mk('sara'), await mk('omar'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  const qs = (await a.query("select id from app.questions where subject='db1' order by ord limit 14")).rows.map(r => r.id);
  const miss = (who, q, n) => a.query('insert into app.attempts(user_id,q_id,first_ok,last_ok,asks,misses) values($1,$2,$3,$3,$4,$5) on conflict (user_id,q_id) do update set asks=excluded.asks, misses=excluded.misses', [who, q, !n, n + 1, n]);
  // two students and the admin are not enough
  await miss(u, qs[0], 5); await miss(v, qs[0], 5); await miss(adm, qs[0], 5);
  assert.deepEqual(await as(u, 'hardest', ['db1']), []);
  // three are: the most missed first
  await miss(w, qs[0], 5); for (const s of [u, v, w]) await miss(s, qs[1], 1);
  let r = await as(u, 'hardest', ['db1']); assert.deepEqual(r, [{ id: qs[0], pct: 83 }, { id: qs[1], pct: 50 }]);
  // fewer than 10: counted again. 10: fixed until the day ends
  for (let i = 2; i < 12; i++) for (const s of [u, v, w]) await miss(s, qs[i], 2);
  r = await as(u, 'hardest', ['db1']); assert.equal(r.length, 10); assert.equal(r[0].id, qs[0]); assert(!r.some(y => y.id === qs[1]));
  for (const s of [u, v, w, x]) await miss(s, qs[13], 99);
  assert.deepEqual(await as(v, 'hardest', ['db1']), r);
  await a.query("update app.hardest set day = day - 1"); const next = await as(v, 'hardest', ['db1']); assert.equal(next[0].id, qs[13]);
  assert(next.every(y => Object.keys(y).join() === 'id,pct'));
  assert.deepEqual(await as(u, 'hardest', ['fin']), []);
  await no('anon', as(null, 'hardest', ['db1'], 'anon'), /permission denied/); await no('no profile', as(null, 'hardest', ['db1']), /no_profile/);
  const c = await open(); await c.query('set role authenticated'); await no('table', c.query('select * from app.hardest'), /permission denied/); await c.end();
  console.log('ALL OK'); await a.query('delete from auth.users'); await a.query('delete from app.hardest'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
