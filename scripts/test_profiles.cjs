// Others see points per subject only; the breakdown and the time analysis go to the owner alone. A hidden name finds nobody.
// Local Postgres only, with a subject loaded. Usage: PGHOST=.. PGPORT=.. node test_profiles.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [nour, sara, adm] = [await mk('nour'), await mk('sara'), await mk('boss')]; await a.query("update app.profiles set name_state='ok' where id<>$1", [sara]); await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  // one real point of every kind that belongs to a subject
  const q = (await a.query("select id from app.questions where subject='db1' limit 1")).rows[0].id, c = (await a.query("select id from app.cards where subject='db1' limit 1")).rows[0].id, ex = (await a.query("select id from app.exams where subject='db1' and kind='full' limit 1")).rows[0].id, top = (await a.query("select id from app.exams where subject='db1' and kind='top' limit 1")).rows[0].id, es = (await a.query("select id from app.essays where subject='db1' limit 1")).rows[0].id;
  const g = (await a.query("insert into app.games(user_id,subject,done_at) values($1,'db1',now()) returning id", [nour])).rows[0].id;
  for (const [k, r, n] of [['card', c, 6], ['mcq', q, 10], ['space', q, 4], ['game', g, 50], ['exam', ex, 100], ['top', top, 70], ['essay', es, 15], ['time', '2026-12-25', 9], ['streak', '2026-12-25', 5], ['rank', '2026-12-24:1', 50]]) await a.query('select app.pay($1,$2,$3,$4)', [nour, k, r, n]);
  await a.query("insert into app.study(user_id,subject,day,secs) values($1,'db1',app.today(),600),($1,'db1',app.today()-2,300)", [nour]); await a.query('insert into app.activity(user_id,day,secs,answers,wrong) values($1,app.today(),900,9,7)', [nour]);
  const me = await as(nour, 'profile'); assert.deepEqual(me.subs, { db1: 255 }); assert(me.me && me.total === 319 && me.rank === 1 && me.mine.from.length === 10 && me.mine.from.every(x => (x.s === null) === ['time', 'streak', 'rank'].includes(x.k)));
  assert.deepEqual(me.mine.secs, { db1: 900 }); assert.deepEqual(me.mine.days.map(d => [d.site, d.study]), [[300, 300], [0, 0], [900, 600]]); assert.deepEqual(await as(nour, 'profile', ['nour']), me); console.log('the owner sees where every point came from, and the time');
  for (const u of [sara, adm]) { const v = await as(u, 'profile', ['nour']); assert.deepEqual(Object.keys(v).sort(), ['chals', 'friend', 'me', 'people', 'rank', 'stats', 'subs', 'total', 'u']); assert(!v.me); assert.deepEqual(v.subs, { db1: 255 }); } console.log('another student, or an admin, sees points per subject only');
  assert(!/wrong|miss/.test(JSON.stringify(me))); console.log('nothing about wrong answers');
  await as(sara, 'touch', ['phone', true, 'home', null, 0]); const shown = (await as(nour, 'touch', ['phone', true, 'home', null, 0])).list.map(x => x.u).find(x => x.startsWith('طالب'));
  await no('a name under review', as(nour, 'profile', ['sara']), /no_student/); const h = await as(nour, 'profile', [shown]); assert(h.u === shown && !JSON.stringify(h).includes('sara')); assert((await as(sara, 'profile', ['sara'])).me);
  await no('nobody', as(nour, 'profile', ['zzz']), /no_student/); await no('anon', as(null, 'profile', ['nour'], 'anon'), /permission denied/); await no('no account', as(null, 'profile', ['nour']), /no_profile/);
  await no('the breakdown function', (async () => { const x = await open(); try { await x.query('set role authenticated'); await x.query('select * from app.points_by($1)', [nour]); } finally { await x.end(); } })(), /permission denied/);
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
