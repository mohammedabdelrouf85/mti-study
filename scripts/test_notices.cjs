// Notifications: who gets what and when, and that nobody reads or sends what is not theirs.
// Local Postgres only. Usage: PGHOST=.. PGPORT=.. node test_notices.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users'); await a.query('delete from app.notices');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const pay = (u, n, k = 'mcq', r = 'x') => a.query('select app.pay($1,$2,$3,$4)', [u, k, r, n]), got = async (u, k) => (await as(u, 'notices')).list.filter(x => !k || x.kind === k).map(x => x.n), read = async u => { const l = (await as(u, 'notices')).list; if (l.length) await as(u, 'notices_seen', [l[0].id]); };
  const [adm, nour, sara, ziad] = [await mk('boss'), await mk('nour'), await mk('sara'), await mk('ziad')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);

  // places
  await pay(nour, 10); assert.deepEqual(await got(nour), [1]); await pay(nour, 5); assert.deepEqual(await got(nour), [1], 'told again without moving');
  await pay(sara, 12); assert.deepEqual(await got(sara), [2]); await pay(ziad, 3); assert.deepEqual(await got(ziad), [3]); await pay(ziad, 10); assert.deepEqual(await got(ziad), [2], 'an unopened older place stays'); await read(ziad);
  await pay(sara, 4); assert.deepEqual(await got(sara), [1]); await read(sara); await pay(nour, 6); await pay(sara, 10); assert.deepEqual(await got(sara, 'place'), [1], 'the same place twice in a day');
  await a.query("update app.notices set at = at - interval '1 day' where user_id=$1", [sara]); await pay(nour, 10); await pay(sara, 10); assert.deepEqual(await got(sara, 'place'), [1, 1], 'not told on another day');
  const t = async u => (await as(u, 'board', ['all'])).me.r; assert(await t(sara) === 1 && await t(nour) === 2 && await t(ziad) === 3);
  for (let i = 0; i < 9; i++) await pay(await mk('top' + i), 200 + i); const low = await mk('low'); await pay(low, 1); assert.deepEqual(await got(low), [], 'place 13 was told'); await read(nour); await pay(nour, 1); assert(!(await as(nour, 'bell')).n, 'told while outside the top 10'); console.log('places: up only, top 10 only, once a day');
  // two reviewed names with the same points stand as they do on the board
  const [b1, a1] = [await mk('tie_b'), await mk('tie_a')]; await a.query("update app.profiles set name_state='ok'"); await pay(b1, 5000); await pay(a1, 5000); assert.deepEqual([await got(a1, 'place'), await t(a1)], [[1], 1]); assert.deepEqual([await got(b1, 'place'), await t(b1)], [[1], 2]); console.log('ties follow the board');

  // totals
  assert.deepEqual(await got(a1, 'score'), [5000]); await pay(low, 98); assert.deepEqual(await got(low, 'score'), []); await pay(low, 1); await pay(low, 100); assert.deepEqual(await got(low, 'score'), [100]); await pay(low, 300); assert.deepEqual(await got(low, 'score'), [500, 100]);
  await pay(low, 15000); await pay(low, 10000); assert.deepEqual(await got(low, 'score'), [20000, 15000, 500, 100]); console.log('totals: each mark once, the biggest one when several are passed');
  // the day
  await pay(ziad, 40, 'rank', '2026-12-24:2'); const d = (await as(ziad, 'notices')).list.find(x => x.kind === 'day'); assert(d.n === 2 && d.pts === 40); console.log('the daily top 10');

  // messages
  assert(await as(adm, 'admin_notify', ['nour', 'msg', ' عنوان ', ' <b>أهلا</b> \n']) === 1); const m = (await as(nour, 'bell')).last; assert(m.title === 'عنوان' && m.body === '<b>أهلا</b>'); assert(!(await as(sara, 'notices')).list.some(x => x.kind === 'msg'), 'someone else sees the message');
  const all = (await a.query('select count(*)::int n from app.profiles')).rows[0].n; assert(await as(adm, 'admin_notify', [null, 'update', '', 'جديد']) === all); for (const u of [nour, sara, adm]) assert((await as(u, 'bell')).last.body === 'جديد'); const late = await mk('late'); assert(!(await as(late, 'notices')).list.length, 'a new account gets old news');
  await read(nour); assert.deepEqual(await as(nour, 'bell'), { n: 0, last: null }); assert((await as(sara, 'bell')).n > 0); for (const k of ['home_state', 'touch']) assert.deepEqual((await as(nour, k, k === 'touch' ? ['phone', false, 'home', null, 0] : [])).bell, { n: 0, last: null });
  await as(late, 'notices_seen', [999999]); await as(late, 'notices_seen', [-5]); await as(late, 'notices_seen', [null]); await as(adm, 'admin_notify', ['late', 'msg', '', 'ليك']); assert((await as(late, 'bell')).n === 1, 'marked as opened before it came'); 
  let l = await as(adm, 'admin_notices'); assert(l.length === 3 && l[0].to === 'late' && l[0].got === 1 && l[0].opened === 0 && l[1].to === null && l[1].got === all && l[1].opened === 1 && l[2].opened === 1, JSON.stringify(l));
  await as(adm, 'admin_unnotify', [l[1].id]); assert(!(await as(sara, 'notices')).list.some(x => x.kind === 'update')); const sc = (await a.query("select id from app.notices where kind='score' limit 1")).rows[0].id; await as(adm, 'admin_unnotify', [sc]); assert((await a.query('select 1 from app.notices where id=$1', [sc])).rowCount, 'an automatic one was deleted'); console.log('messages: one or all, opened count, delete');

  // marking, removing one, and 7 days
  await as(adm, 'admin_notify', [null, 'update', '', 'للكل']); const top = (await as(sara, 'notices')).list[0].id;
  assert((await as(sara, 'notices_mark', [true])).n === 0 && (await as(sara, 'notices')).seen === top); const un = await as(sara, 'notices_mark', [false]); assert(un.n > 0 && (await as(sara, 'notices')).seen === 0);
  const before = (await as(sara, 'notices')).list.length; await as(sara, 'notices_hide', [top]); await as(sara, 'notices_hide', [top]); assert((await as(sara, 'notices')).list.length === before - 1 && (await as(adm, 'notices')).list.some(x => x.id === top), 'removed for others too');
  const his = (await as(low, 'notices')).list.find(x => x.kind === 'score').id; await as(sara, 'notices_hide', [his]); assert((await as(low, 'notices')).list.some(x => x.id === his) && !(await a.query('select 1 from app.notice_gone where notice_id=$1', [his])).rowCount, 'removed what is not theirs');
  await a.query("update app.notices set at = now() - interval '8 days' where id=$1", [his]); assert(!(await as(low, 'notices')).list.some(x => x.id === his), 'an old one shows');
  const left = (await a.query('select count(*)::int n from app.notices')).rows[0].n; await a.query('select app.prune_notices()'); assert((await a.query('select count(*)::int n from app.notices')).rows[0].n === left - 1);
  console.log('read, unread, remove for me only, 7 days');
  for (const [f, x] of [['notices_hide', [top]], ['notices_mark', [true]]]) { await no('anon: ' + f, as(null, f, x, 'anon'), /permission denied/); await no('no account: ' + f, as(null, f, x), /no_profile/); }
  await no('mark null', as(sara, 'notices_mark', [null]), /bad_notice/); await no('prune', (async () => { const c = await open(); try { await c.query('set role authenticated'); await c.query('select app.prune_notices()'); } finally { await c.end(); } })(), /permission denied/);

  // attacks
  for (const [f, x] of [['admin_notify', [null, 'msg', '', 'x']], ['admin_notices', []], ['admin_unnotify', [l[0].id]]]) { await no('student: ' + f, as(nour, f, x), /not_admin/); await no('anon: ' + f, as(null, f, x, 'anon'), /permission denied/); }
  for (const [f, x] of [['bell', []], ['notices', []], ['notices_seen', [1]]]) { await no('anon: ' + f, as(null, f, x, 'anon'), /permission denied/); await no('no account: ' + f, as(null, f, x), /no_profile/); }
  for (const [n, x, re] of [['empty', [null, 'msg', '', ' \n '], /bad_notice/], ['null', [null, 'msg', null, null], /bad_notice/], ['long', [null, 'msg', '', 'x'.repeat(1001)], /bad_notice/], ['long title', [null, 'msg', 'x'.repeat(81), 'x'], /bad_notice/], ['fake place', [null, 'place', '', 'x'], /bad_notice/], ['null kind', [null, null, '', 'x'], /bad_notice/], ['nobody', ['zzz', 'msg', '', 'x'], /no_student/], ['empty name', ['', 'msg', '', 'x'], /no_student/]]) await no('admin: ' + n, as(adm, 'admin_notify', x), re);
  for (const s of ['select * from app.notices', `select * from app.notices_of('${sara}')`, `select app.bell('${sara}')`, "insert into app.notices(kind,body) values('msg','x')"]) await no(s, (async () => { const c = await open(); try { await c.query('set role authenticated'); await c.query(s); } finally { await c.end(); } })(), /permission denied/);
  await as(nour, 'delete_me'); assert(!(await a.query('select 1 from app.notices where user_id=$1', [nour])).rowCount); assert((await a.query("select app.dump() ? 'notices' v")).rows[0].v);
  await a.query('delete from auth.users'); await a.query('delete from app.notices'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
