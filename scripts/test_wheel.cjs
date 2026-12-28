// The luck wheel (0070): spins come from counted study only, the server picks and pays, once. Local Postgres with the content loaded:
// it deletes every account. Usage: PGHOST=.. PGPORT=.. node scripts/test_wheel.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, sql, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(sql, x)).rows[0]?.v; } finally { await c.end(); } };
  const state = u => as(u, 'select public.wheel_state() v'), spin = u => as(u, 'select public.wheel_spin() v');
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const study = (u, secs) => a.query('insert into app.study(user_id,subject,day,secs,counted) values($1,\'db1\',app.today(),$2,$2) on conflict (user_id,subject,day) do update set counted=app.study.counted+$2, secs=app.study.secs+$2', [u, secs]);
  const total = async u => (await a.query('select total from app.profiles where id=$1', [u])).rows[0].total;
  const u = await mk('nour');
  let v = await state(u); assert(v.left === 0 && v.used === 0 && v.open === null && v.tasks.length === 6 && v.got === 0); await no('a spin without study', spin(u), /wheel_none/);
  await study(u, 3599); await no('one second short', spin(u), /wheel_none/);
  await a.query("insert into app.study(user_id,subject,day,secs,counted) values($1,'isa',app.today(),9000,0)", [u]); await no('time that did not count', spin(u), /wheel_none/);
  await study(u, 1); assert((await state(u)).left === 1);
  const both = await Promise.allSettled([spin(u), spin(u), spin(u), spin(u)]); assert.equal(both.filter(r => r.status === 'fulfilled').length, 1); console.log('four taps, one spin');
  await a.query('update app.spins set task=0');   // not the study one, which the next hour would finish
  await study(u, 3600); await no('a second spin while a challenge is open', spin(u), /wheel_open/);
  assert.equal(await total(u), 0); console.log('the spin itself pays nothing');

  // each slice: nothing before the work, paid once after it
  let paid = 0; const used = new Set();
  const answer = async (tf, n, ok) => { const q = (await a.query('select id, ans from app.questions where app.is_tf(data)=$1 and not id = any($2) limit $3', [tf, [...used], n])).rows;
    for (const x of q) { used.add(x.id); await as(u, 'select public.answer_question($1,$2) v', [x.id, ok ? x.ans : (x.ans + 1) % 2]); } };
  for (let task = 0; task < 6; task++) {
    await a.query('delete from app.spins where user_id=$1', [u]); await a.query("delete from app.points where user_id=$1", [u]); await a.query('delete from app.card_states where user_id=$1', [u]); paid = 0;
    await spin(u); await a.query('update app.spins set task=$2 where user_id=$1', [u, task]);
    const t = (await a.query('select * from app.wheel_tasks() where task=$1', [task])).rows[0];
    const work = async n => {
      if (t.what === 'mcq') await answer(false, n, true);
      else if (t.what === 'tf') await answer(true, n, true);
      else if (t.what === 'solve') { await answer(false, Math.min(n, 7), true); if (n > 7) await answer(true, n - 7, true); }
      else if (t.what === 'cards') await a.query('insert into app.card_states(user_id,card_id,known,updated_at) select $1,id,true,clock_timestamp() from app.cards where not exists(select 1 from app.card_states s where s.user_id=$1 and s.card_id=cards.id) limit $2', [u, n]);
    };
    if (t.what !== 'time') {
      await answer(t.what !== 'tf', t.what === 'solve' || t.what === 'cards' ? 0 : 3, true);   // the other kind does not count
      if (t.what === 'mcq' || t.what === 'tf') await answer(t.what === 'tf', 3, false);          // nor do wrong answers
      await work(t.need - 1); v = await state(u); assert(v.open && v.open.have === t.need - 1 && v.got === 0, JSON.stringify(v.open));
      await work(1); v = await state(u); assert(v.open && v.got === 0, 'not before the least study time');
      await study(u, t.secs);
    } else { await study(u, t.need - 1); v = await state(u); assert(v.open && v.got === 0); await study(u, 1); }
    v = await state(u); assert(v.got === t.pts && v.open === null && v.won === t.pts && v.last === task, `${task} ${JSON.stringify(v)}`);
    assert.equal((await state(u)).got, 0); assert.equal((await a.query("select coalesce(sum(pts),0)::int n from app.points where user_id=$1 and kind='wheel'", [u])).rows[0].n, t.pts);
    console.log('slice', task, t.what, t.need, 'pays', t.pts, 'once');
  }

  // five spins a day at most
  await a.query('delete from app.spins where user_id=$1', [u]); await study(u, 3600 * 9);
  for (let i = 0; i < 5; i++) { await spin(u); await a.query('update app.spins set done_at=now() where user_id=$1', [u]); }
  await no('a sixth spin', spin(u), /wheel_none/); assert.equal((await state(u)).left, 0);
  // finished yesterday and not looked at: still paid. Yesterday's open spin does not block today
  const w = await mk('aya'); await a.query('insert into app.spins(user_id,day,n,task,start_secs,at) values($1,app.today()-1,1,4,3600,now()-interval \'1 day\')', [w]);
  await a.query("insert into app.study(user_id,subject,day,secs,counted) values($1,'db1',app.today()-1,4500,4500)", [w]);
  v = await state(w); assert(v.got === 8 && v.used === 0 && v.left === 0, JSON.stringify(v)); console.log('yesterday\'s finished challenge is paid');
  for (const f of ['wheel_state()', 'wheel_spin()']) await no('visitor ' + f, as(null, `select public.${f} v`, [], 'anon'), /permission denied/);
  for (const s of ['select * from app.spins', "select app.wheel_settle('" + u + "')", "select app.pay('" + u + "','wheel','x',999)"]) await no(s.slice(0, 30), as(u, s), /permission denied/);
  assert((await a.query("select app.dump() ? 'spins' v")).rows[0].v); await a.query('delete from auth.users where id=$1', [u]); assert.equal((await a.query('select count(*)::int n from app.spins where user_id=$1', [u])).rows[0].n, 0);
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
