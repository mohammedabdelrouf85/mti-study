// The most users online together: right number, right time, admins only. Local Postgres only. Usage: PGHOST=.. PGPORT=.. node test_peak.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users; delete from app.peaks');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [u, v, w, adm] = [await mk('nour'), await mk('ziad'), await mk('hana'), await mk('boss')], on = x => as(x, 'touch', ['phone', false, 'home', null, 0]), away = x => a.query("update app.profiles set last_seen = now() - interval '5 minutes' where id = $1", [x]); await a.query("update app.profiles set role='admin' where id=$1", [adm]); await a.query("update app.profiles set last_seen = now() - interval '1 hour'"); await a.query('delete from app.peaks');
  const day = async x => (await as(adm, 'admin_days', [7, x])), n = async x => (await day(x)).days[0].peak?.n;
  await on(adm); assert(await n(false) === undefined && await n(true) === 1); await on(u); await on(v); assert(await n(false) === 2 && await n(true) === 3);
  const at = (await day(false)).days[0].peak.at; await away(u); await on(w); await on(v); assert(await n(false) === 2 && (await day(false)).days[0].peak.at === at, 'the first time of the peak stays'); await on(u); assert(await n(false) === 3); await as(u, 'leave'); await on(v); assert(await n(false) === 3); console.log('counts together only');
  await a.query("insert into app.peaks values (app.today() - 2, false, 9, now() - interval '2 days')"); let d = await day(false); assert(d.best.n === 9 && d.days[2].peak.n === 9 && d.days[1].peak === null && d.best.from); await as(w, 'delete_me'); assert(await n(false) === 3);
  await Promise.all([u, v, adm].map(on)); assert(await n(true) === 4);
  await no('student', as(u, 'admin_days', [7, false]), /not_admin/); await no('anon', as(null, 'admin_days', [7, false], 'anon'), /permission denied/);
  await no('table', (async () => { const c = await open(); try { await c.query('set role authenticated'); await c.query('select * from app.peaks'); } finally { await c.end(); } })(), /permission denied/); assert(!JSON.stringify([await on(u), await as(u, 'home_state')]).includes('peak')); assert((await a.query("select app.dump() ? 'peaks' y")).rows[0].y);
  await a.query('delete from auth.users; delete from app.peaks'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
