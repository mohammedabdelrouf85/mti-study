// The question at 10, 50 and 100 study hours: who is asked, what is kept, who reads it, and when everyone is told.
// Local Postgres only: it deletes every account. Usage: PGHOST=.. PGPORT=.. PGDATABASE=.. node test_hours.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users'); await a.query('update app.hour_notice set live=false');
  await a.query("delete from app.notices where title='إنجاز جديد في المذاكرة'");
  const mk = async n => { const id = (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id; await a.query("update app.profiles set name_state='ok' where id=$1", [id]); return id; };
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  await a.query("insert into app.subjects (key) values ('db1') on conflict do nothing");
  const study = async (u, h) => { await a.query('delete from app.study where user_id=$1', [u]); for (let d = 0; h > 0; d++, h -= 10) await a.query("insert into app.study values($1,'db1',app.today()-$2::int,$3,0)", [u, d, Math.round(Math.min(h, 10) * 3600)]); };
  const sent = async () => (await a.query("select body from app.notices where title='إنجاز جديد في المذاكرة' order by id")).rows.map(r => r.body);
  const [nour, ziad, aya, adm] = [await mk('nour'), await mk('ziad'), await mk('aya'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]); await a.query("update app.profiles set gender='f' where id=$1", [aya]);
  await study(nour, 9.99); assert.equal(await as(nour, 'hour_ask'), null); await study(nour, 10); assert.equal(await as(nour, 'hour_ask'), 10); console.log('asked from 10 hours');
  await no('a mark not reached', as(nour, 'hour_answer', [50]), /bad_mark/); await no('a made-up mark', as(nour, 'hour_answer', [5]), /bad_mark/);
  await as(nour, 'hour_answer', [10]); assert.equal(await as(nour, 'hour_ask'), null); console.log('shown once');
  await as(nour, 'hour_answer', [10, ['quiet', 'timer'], '  tea  ', true]); await as(nour, 'hour_answer', [10]);
  let v = await as(adm, 'admin_hour_marks'); assert.deepEqual(v.who.map(w => [w.u, w.mark, w.helps, w.note, w.share]), [['nour', 10, ['quiet', 'timer'], 'tea', null]]); console.log('the answer is kept, 10 hours is never announced');
  await no('a made-up choice', as(nour, 'hour_answer', [10, ['x']]), /check constraint/);
  await study(ziad, 120); assert.equal(await as(ziad, 'hour_ask'), 100); await as(ziad, 'hour_answer', [100]); assert.equal(await as(ziad, 'hour_ask'), null); console.log('far past the marks: one question, the highest');
  await study(nour, 50); assert.equal(await as(nour, 'hour_ask'), 50); await as(nour, 'hour_answer', [50, null, null, true]); await study(aya, 50); await as(aya, 'hour_answer', [50, null, null, true]); await as(ziad, 'hour_answer', [100, null, null, false]);
  v = await as(adm, 'admin_hour_marks'); assert.deepEqual([v.live, v.waiting, await sent()], [false, 2, []]); console.log('switched off: nothing is sent');
  await a.query("update app.profiles set name_state='wait' where id=$1", [aya]);
  assert.equal(await as(adm, 'admin_hour_notice', [true]), 1); assert.deepEqual(await sent(), ['nour وصل 50 ساعة مذاكرة على الموقع 👏']); console.log('switched on: the agreed ones go, a name under review waits, a no never goes');
  await a.query("update app.profiles set name_state='ok' where id=$1", [aya]); await as(aya, 'hour_answer', [50, null, null, true]); await as(aya, 'hour_answer', [50, null, null, true]); assert.equal((await sent())[1], 'aya وصلت 50 ساعة مذاكرة على الموقع 👏'); assert.equal((await sent()).length, 2); console.log('each one once, the right word for a girl');
  assert((await as(ziad, 'notices')).list.some(x => x.body.startsWith('nour وصل'))); assert.equal(Object.keys(await as(ziad, 'english', [await sent()])).length, 2); console.log('in the bell, with English');
  await study(adm, 60); await as(adm, 'hour_answer', [50, ['quiet'], null, true]); assert.equal((await sent()).length, 2); assert(!(await as(adm, 'admin_hour_marks')).who.some(w => w.u === 'boss')); console.log('admins are not counted or announced');
  await no('student reads the answers', as(nour, 'admin_hour_marks'), /not_admin/); await no('student flips the switch', as(nour, 'admin_hour_notice', [false]), /not_admin/);
  for (const [f, x] of [['hour_ask', []], ['hour_answer', [10]], ['admin_hour_marks', []], ['admin_hour_notice', [true]]]) await no('anon ' + f, as(null, f, x, 'anon'), /permission denied/);
  for (const t of ['hour_marks', 'hour_notice']) { const c = await open(); await c.query('set role authenticated'); await no('the table ' + t, c.query('select * from app.' + t), /permission denied/); await c.end(); }
  assert((await a.query('select app.dump() v')).rows[0].v.hour_marks.length === 5); console.log('in the backup');
  await a.query('delete from auth.users where id=$1', [nour]); assert.equal((await a.query('select count(*)::int n from app.hour_marks where user_id=$1', [nour])).rows[0].n, 0); console.log('removed with the account');
  await a.query('delete from auth.users'); await a.query('update app.hour_notice set live=false'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error('FAILED', e); process.exit(1); });
