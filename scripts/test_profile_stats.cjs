// The study analysis on a profile (0089): counted time, points and streak for everyone; the owner can hide it all, or the last hour alone (0090: both open at the start).
// Local Postgres only, with the migrations. Usage: PGHOST=.. PGPORT=.. node test_profile_stats.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const a = new Client({ user: 'postgres', database: 'postgres' }); await a.connect(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { await a.query('begin'); try { await a.query('set local role ' + role); await a.query("select set_config('request.jwt.claim.sub',$1,true)", [uid || '']); const v = (await a.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; await a.query('commit'); return v; } catch (e) { await a.query('rollback'); throw e; } };
  const [nour, sara, adm] = [await mk('nour'), await mk('sara'), await mk('boss')]; await a.query("update app.profiles set name_state='ok'"); await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  await a.query("insert into app.subjects(key) values('db1'),('isa') on conflict do nothing");
  const day = (ago, k, counted, secs) => a.query('insert into app.study(user_id,subject,day,secs,counted) values($1,$2,app.today()-$3::int,$4,$5)', [nour, k, ago, secs, counted]);
  await day(0, 'db1', 900, 2000); await day(1, 'isa', 700, 700); await day(30, 'db1', 100, 100);
  await a.query("delete from app.pulse");   // the rows the study rows above beat into it
  await a.query("insert into app.pulse(user_id,at,subject,secs,answers,wrong,cards) values($1,date_trunc('minute',now()),'db1',60,9,7,0),($1,now()-interval '3 hours','db1',60,0,0,0),($1,date_trunc('minute',now()),'',60,0,0,0)", [nour]);
  await a.query("select app.pay($1,'time',app.today()::text,9)", [nour]); await a.query("select app.pay($1,'rank','2026-12-24:1',50)", [nour]);
  const see = async (who, name = 'nour') => (await as(who, 'profile', [name])).stats;
  let me = await see(nour, null); assert.deepStrictEqual(me.show, { all: true, hour: true }); assert.deepStrictEqual([me.today, me.yesterday, me.all, me.n], [900, 700, 1700, 3]); assert.deepStrictEqual(me.hour, { secs: 60, pts: 9 }); assert.deepStrictEqual(me.pts, { today: 9, week: 9 }); assert.deepStrictEqual(me.subs, { db1: 1000, isa: 700 }); assert.strictEqual(me.days.length, 7); assert.strictEqual(me.days[6][1], 900); assert.strictEqual(me.streak, 2); console.log('the owner sees all of it: counted time, points without the rank bonus');
  let other = await see(sara); assert(other.hour && !other.show && !other.private && other.today === 900); assert(!/wrong|answers/.test(JSON.stringify(me) + JSON.stringify(other))); console.log('others see it with the last hour, and nothing about answers');
  await as(nour, 'set_stats_show', [true, false]); assert(!(await see(sara)).hour); console.log('the owner can hide the last hour alone');
  assert.deepStrictEqual((await see(adm)).hour, { secs: 60, pts: 9 }); console.log('the admin sees the last hour');
  await as(nour, 'set_stats_show', [true, true]); assert.deepStrictEqual((await see(sara)).hour, { secs: 60, pts: 9 }); console.log('and show it again');
  await as(nour, 'set_stats_show', [false, true]); assert.deepStrictEqual(await see(sara), { hidden: true }); const by = await see(adm); assert(by.private && by.today === 900 && by.hour); assert((await see(nour)).show.all === false); console.log('hidden: the owner and the admin only');
  assert((await see(nour, 'sara')).show === undefined); await as(sara, 'set_stats_show', [true, false]); assert.strictEqual((await see(sara)).hidden, true); console.log('each student changes their own only');
  await assert.rejects(as(null, 'set_stats_show', [true, true], 'anon'), /permission denied/); await assert.rejects(as(nour, 'set_stats_show', [null, true]), /bad_item/);
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error('FAILED', e); process.exit(1); });
