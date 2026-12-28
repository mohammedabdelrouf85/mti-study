// The badges of 0066: who gets each, what a tap-through does not get, and that others see no numbers.
// Local Postgres with the migrations (not 0003), nothing else needed. Usage: PGHOST=.. PGPORT=.. node test_badges.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const a = new Client({ user: 'postgres', database: 'postgres' }); await a.connect(); await a.query('delete from auth.users');
  const one = async (q, x) => (await a.query(q, x)).rows[0];
  await a.query("insert into app.subjects(key) values('money') on conflict do nothing"); await a.query("delete from app.cards where subject='money'"); await a.query("delete from app.questions where subject='money'");
  await a.query("insert into app.cards select 'bc'||g,'money',g,1,'t','{}' from generate_series(1,2) g");
  await a.query("insert into app.questions(id,subject,ord,imp,topic,data,ans) select 'bq'||g,'money',g,1,'t','{}',0 from generate_series(1,120) g");
  const mk = async n => (await one('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).id;
  const [nour, sara, tap, adm] = [await mk('nour'), await mk('sara'), await mk('tapper'), await mk('boss')];
  await a.query("update app.profiles set name_state='ok'"); await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  const call = async (uid, p) => { await a.query('begin'); try { await a.query('set local role authenticated'); await a.query("select set_config('request.jwt.claim.sub',$1,true)", [uid]); return (await a.query('select public.badges($1) v', [p ?? null])).rows[0].v; } finally { await a.query('rollback'); } };
  const has = async () => { await a.query('select app.refresh_badges()'); return (await a.query("select p.username u, b.k, b.s from app.badges b join app.profiles p on p.id=b.user_id order by 2,3,1")).rows.map(r => `${r.k}${r.s && ':' + r.s} ${r.u}`); };
  assert.deepEqual(await has(), []); console.log('nobody has anything at the start');
  const finish = async (u, secs, firstRight) => {   // the whole subject, "firstRight" of 120 right the first time, all right in the end
    await a.query("insert into app.attempts(user_id,q_id,first_ok,last_ok) select $1,'bq'||g,g<=$2,true from generate_series(1,120) g", [u, firstRight]);
    await a.query("insert into app.card_states(user_id,card_id,known,waiting) select $1,'bc'||g,true,false from generate_series(1,2) g", [u]);
    await a.query("insert into app.study(user_id,subject,day,secs,counted) values($1,'money',app.today(),$2,$2)", [u, secs]); };
  await finish(tap, 600, 30);                  // tapped through: 25% right the first time
  await finish(nour, 9000, 90);
  let v = await has(); assert(v.includes('done:money nour') && !v.some(x => x.startsWith('done:money tap')) && v.includes('fast:money nour'), v.join()); console.log('a tap-through finishes nothing');
  await finish(sara, 8000, 80); await finish(adm, 100, 120);
  v = await has(); assert(v.includes('done:money boss') && v.includes('fast:money boss') && v.includes('rate boss') && v.includes('done:money sara'), v.join()); console.log('the admin competes like anyone');
  await a.query('delete from app.badges where user_id=$1', [adm]); await a.query('delete from app.attempts where user_id=$1', [adm]); await a.query('delete from app.card_states where user_id=$1', [adm]); await a.query('delete from app.study where user_id=$1', [adm]);
  v = await has(); assert(v.includes('fast:money sara') && !v.includes('fast:money nour'), v.join()); console.log('the fastest moves to the shorter study time');
  assert(v.includes('rate nour') && v.includes('study_time nour') && v.includes('site_time nour'), v.join());
  await a.query("insert into app.cards values('bc3','money',3,1,'t','{}')"); v = await has(); assert(v.includes('done:money nour') && v.includes('done:money sara')); console.log('new content does not take a finished subject back');
  // the week: sara rose by 3h, nour by 1h more than the 2h needed; tapper did nothing the week before
  const w = async (u, ago, secs) => a.query("insert into app.study(user_id,subject,day,secs,counted) values($1,'money',app.week_day()-$2::int,$3,$3)", [u, ago, secs]);
  await w(nour, 10, 3600); await w(nour, 3, 7200); await w(sara, 10, 900); await w(sara, 3, 11700); await w(tap, 3, 40000);
  for (let i = 1; i <= 3; i++) await w(nour, 20 + i, 700);
  v = await has(); assert(v.includes('week sara') && v.includes('streak nour'), v.join()); console.log('star of the week and streak');
  const me = await call(nour), other = await call(sara, 'nour'), boss = await call(adm, 'nour');
  assert(me.mine.need && me.mine.lead_study > 0 && me.mine.done === null && boss.list && !boss.mine);
  const own = await call(adm); assert(own.mine && own.mine.answered === 0); console.log('the admin sees their own progress');
  assert(me.mine.answered === 120 && me.mine.rate === 75 && me.list.length); assert.deepEqual(Object.keys(other), ['list']); assert.deepEqual(Object.keys(boss), ['list']);
  assert(other.list.every(b => Object.keys(b).join() === 'k,s')); console.log('others see which badges, never a number');
  for (const f of ['app.badges_of($1)', 'app.finished()', 'app.refresh_badges()']) { await a.query('begin'); await a.query('set local role authenticated'); await assert.rejects(a.query(`select ${f.replace('$1', `'${nour}'`)}`), /permission denied/); await a.query('rollback'); }
  await a.query('delete from auth.users'); assert.equal((await one('select count(*)::int n from app.badges')).n, 0);
  console.log('ALL OK'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
