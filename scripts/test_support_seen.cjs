// Who the support popup appeared to and who closed it: written by the student's own popup, read by the admin only.
// Local Postgres only: it deletes every account. Usage: PGHOST=.. PGDATABASE=.. node scripts/test_support_seen.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const mk = async n => { const id = (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
    await a.query("insert into app.profiles(id,username,phone) values($1,$2,'01012345678') on conflict do nothing", [id, n]); return id; };
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const u = await mk('nour'), v = await mk('ziad'), old = await mk('hana'), boss = await mk('boss'); await a.query("update app.profiles set role='admin' where id=$1", [boss]);
  await a.query('insert into app.support_seen(user_id) values($1)', [old]);   // as the migration writes those who had it before
  await no('anon writing', as(null, 'support_seen', [false], 'anon'), /permission denied/); await no('anon reading', as(null, 'admin_support_seen', [], 'anon'), /permission denied/);
  await no('a student reading', as(u, 'admin_support_seen'), /not_admin/); await no('a student reading the table', (async () => { const c = await open(); try { await c.query('set role authenticated'); await c.query('select * from app.support_seen'); } finally { await c.end(); } })(), /permission denied/);
  const of = async n => (await as(boss, 'admin_support_seen')).find(x => x.u === n);
  await as(u, 'support_seen', [false]); let n = await of('nour'); assert(n.shown && !n.closed);
  await as(u, 'support_seen', [true]); const first = (await of('nour')).closed; assert(first);
  await as(u, 'support_seen', [true]); await as(u, 'support_seen', [false]); assert.equal((await of('nour')).closed, first, 'the first closing stays');
  await as(v, 'support_seen', [true]); assert((await of('ziad')).closed, 'the closing note may arrive first');
  await as(old, 'support_seen', [true]); assert.deepEqual(await of('hana'), { u: 'hana', shown: null, closed: null }, 'before recording stays unknown');
  await as(boss, 'support_seen', [false]); assert.deepEqual((await as(boss, 'admin_support_seen')).map(x => x.u), ['ziad', 'nour', 'hana'], 'admins left out, newest first');
  await a.query('delete from auth.users where id=$1', [v]); assert(!await of('ziad'), 'it goes with the account');
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
