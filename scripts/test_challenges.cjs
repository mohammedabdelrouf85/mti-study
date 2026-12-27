// Study challenges (0065): what counts, when they pay, who may see what, and attacks. Not the quiz between two students, that is test_duels.cjs.
// Local Postgres only: it deletes every account and every challenge. Usage: PGHOST=.. PGPORT=.. node scripts/test_challenges.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users'); await a.query('delete from app.challenges');
  const mk = async (n, ok = true) => { const id = (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id; if (ok) await a.query("update app.profiles set name_state='ok' where id=$1", [id]); return id; };
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const one = async (s, x = []) => Object.values((await a.query(s, x)).rows[0])[0], day = n => one('select (app.today() + $1::int)::text', [n]);
  // study that counts, written the way touch() writes it
  const study = (u, secs, ago = 0, k = 'db1', idle = 0) => a.query('insert into app.study as x (user_id,subject,day,secs,counted) values($1,$2,app.today()-$3::int,$4::int+$5::int,$4) on conflict (user_id,subject,day) do update set secs=x.secs+excluded.secs, counted=x.counted+excluded.counted', [u, k, ago, secs, idle]);
  const total = u => one('select total from app.profiles where id=$1', [u]), paid = u => one("select coalesce(sum(pts),0)::int from app.points where user_id=$1 and kind='chal'", [u]), mine = async u => (await as(u, 'challenges')).mine;
  // the clock of the day is replaced here, so the test gives the same answer at any hour
  const left = await one("select pg_get_functiondef('app.day_left()'::regprocedure)"), clock = h => a.query(`create or replace function app.day_left() returns int language sql stable set search_path = '' as $$ select ${h * 3600} $$`);
  const real = await one('select app.day_left()'); assert(real > 0 && real <= 25 * 3600);
  try {
    await clock(20); const adm = await mk('boss'), nour = await mk('nour'), sara = await mk('sara'), ziad = await mk('ziad'), wait = await mk('hidden', false); await a.query("update app.profiles set role='admin' where id=$1", [adm]);
    const T = await day(0), pub = (h, n, s = 0, e = s + n - 1, name = '') => Promise.all([day(s), day(e)]).then(d => as(adm, 'admin_challenge_new', [name, h, n, ...d]));

    // only the admin makes a public one, and only a sound one
    for (const [f, x] of [['admin_challenge_new', ['', 5, 1, T, T]], ['admin_challenges', []], ['admin_challenge_close', [adm]]]) { await no('student: ' + f, as(nour, f, x), /not_admin/); await no('anon: ' + f, as(null, f, x, 'anon'), /permission denied/); }
    for (const x of [['', 0, 1, T, T], ['', 11, 1, T, T], ['', 5, 2, T, T], ['', 5, 1, await day(-1), T], ['', 5, 1, T, await day(60)], ['x'.repeat(61), 5, 1, T, T], ['', null, 1, T, T], ['', 5, 1, null, T]]) await no('bad: ' + JSON.stringify(x), as(adm, 'admin_challenge_new', x), /chal_bad/);
    const five = await pub(5, 1, 0, 0, 'خمس ساعات'), ten = await pub(10, 1), week = await pub(2, 2, 0, 3), next = await pub(1, 1, 1);
    let v = await as(nour, 'challenges'); assert.equal(v.open.length, 4); assert.deepEqual(v.open.map(x => x.pts).sort((x, y) => x - y), [5, 20, 25, 50]); assert(v.open.every(x => x.can && !x.in && x.n === 0)); assert.deepEqual((await as(nour, 'home_state')).chals, { on: 0, new: 4 });

    // a public one: the whole day counts, idle time does not, and it pays once
    await study(nour, 3600); await as(nour, 'challenge_join', [five]); await as(nour, 'challenge_join', [five]); await as(sara, 'challenge_join', [five]); await as(wait, 'challenge_join', [five]); assert.equal((await mine(nour)).length, 1);
    await study(nour, 0, 0, 'db1', 5 * 3600); assert.equal(await paid(nour), 0, 'idle time finished a challenge'); await study(nour, 4 * 3600 - 1, 0, 'isa'); assert.equal(await paid(nour), 0); let t = await total(nour);
    await study(nour, 1); assert.equal(await paid(nour), 25); assert.equal(await total(nour), t + 25); await study(nour, 3600); assert.equal(await paid(nour), 25, 'paid twice'); v = (await mine(nour))[0]; assert(v.state === 'done' && v.met === 1 && v.paid === 25 && v.name === 'خمس ساعات');
    const bell = (await as(nour, 'notices')).list.filter(x => x.kind === 'chal'); assert(bell.length === 1 && bell[0].n === 5 && bell[0].pts === 25 && bell[0].title === 'خمس ساعات' && bell[0].body === '1'); console.log('a public one is paid once');
    v = (await as(sara, 'challenges')).open.find(x => x.id === five); assert(v.n === 3 && v.done === 1 && v.in && v.who[0].u === 'nour' && v.who[0].ok); assert(v.who.some(x => x.u.startsWith('طالب ')) && !JSON.stringify(v).includes('hidden'), 'a name still in review was shown'); assert.deepEqual(Object.keys(v.who[0]).sort(), ['me', 'met', 'ok', 'u'], 'more than the days of the others');
    await no('leaving a finished one', as(nour, 'challenge_leave', [(await mine(nour))[0].id]), /chal_gone/); await no("leaving someone else's", as(ziad, 'challenge_leave', [(await mine(sara))[0].id]), /chal_gone/);

    // some days of a longer window. The days before joining do not count, and a day that is missed is no loss while others are left
    await study(ziad, 9000, 1); await as(ziad, 'challenge_join', [week]); await study(ziad, 7200); v = (await mine(ziad))[0]; assert(v.met === 1 && v.state === 'on' && v.today === 7200, JSON.stringify(v));
    const back = (u, n) => a.query('update app.challenge_joins set starts = starts - $2::int, ends = ends - $2::int where user_id=$1 and done_at is null', [u, n]), old = (u, n) => a.query('update app.study set day = day - $2::int where user_id=$1', [u, n]);
    await back(ziad, 2); await old(ziad, 2); v = (await mine(ziad))[0]; assert(v.met === 1 && v.state === 'on'); await study(ziad, 7200); assert.equal(await paid(ziad), 20); console.log('two days out of four');
    await as(sara, 'challenge_join', [week]); await back(sara, 3); assert.equal((await mine(sara)).find(x => x.c === week).state, 'over'); await study(sara, 7200); assert((await mine(sara)).find(x => x.c === week).state === 'over' && await paid(sara) === 0); console.log('over when the days left are not enough');

    // the 10 hours: today is refused when it cannot be reached any more, and a day that has not come waits
    await clock(3); assert.equal((await as(ziad, 'challenges')).open.find(x => x.id === ten).can, false); await no('too late for today', as(ziad, 'challenge_join', [ten]), /chal_late/); await clock(20);
    await as(ziad, 'challenge_join', [next]); v = (await mine(ziad)).find(x => x.c === next); assert(v.state === 'soon' && v.today === null); await study(ziad, 7200); assert.equal(await paid(ziad), 20); await as(ziad, 'challenge_leave', [v.id]); assert(!(await mine(ziad)).some(x => x.c === next)); await as(ziad, 'challenge_join', [next]);

    // closing: whoever is in goes on, nobody joins, and one that is empty is removed
    await as(ziad, 'challenge_join', [ten]); await as(adm, 'admin_challenge_close', [ten]); await no('joining a closed one', as(sara, 'challenge_join', [ten]), /chal_late/); assert(!(await as(sara, 'challenges')).open.some(x => x.id === ten) && (await as(ziad, 'challenges')).open.some(x => x.id === ten));
    await study(ziad, 36000 - 14400); assert.equal(await paid(ziad), 70); const empty = await pub(3, 1); await as(adm, 'admin_challenge_close', [empty]); await no('one that is gone', as(sara, 'challenge_join', [empty]), /chal_gone/);
    v = await as(adm, 'admin_challenges'); assert(v.list.length === 4 && v.list.find(x => x.id === ten).closed && v.list.find(x => x.id === five).who.length === 3); console.log('closing');

    // a solo one: only what comes after it, one at a time, days in a row
    const omar = await mk('omar'); await study(omar, 7200); await as(omar, 'challenge_solo', [2, 1]); assert.equal(await paid(omar), 0, 'the hours before it were paid'); await no('a second solo one', as(omar, 'challenge_solo', [1, 1]), /chal_one/);
    await study(omar, 7199); assert.equal(await paid(omar), 0); await study(omar, 1); assert.equal(await paid(omar), 10); await as(omar, 'challenge_solo', [3, 3]); v = (await mine(omar))[0]; assert(v.starts === T && v.pts === 45 && v.today === 0 && v.c === null);
    await back(omar, 1); await old(omar, 1); assert.equal((await mine(omar))[0].state, 'over', 'a day was missed'); await as(omar, 'challenge_solo', [1, 1]); await study(omar, 3600); assert.equal(await paid(omar), 15);
    await study(omar, 3600); await as(omar, 'challenge_solo', [10, 1]); v = (await mine(omar))[0]; assert(v.state === 'soon' && v.starts === await day(1), '10 hours do not fit after 2 of the 10 that count'); await as(omar, 'challenge_leave', [v.id]);
    await clock(1); await as(omar, 'challenge_solo', [2, 1]); assert.equal((await mine(omar))[0].state, 'soon'); await clock(20);
    for (const x of [[4, 1], [1, 2], [0, 1], [1000, 1], [null, 1], [1, null]]) await no('solo ' + x, as(omar, 'challenge_solo', x), /chal_bad/); console.log('solo');
    for (let k = 0; k < 5; k++) { const r = await mk('fast' + k), got = await Promise.allSettled([1, 2, 3, 5].map(h => as(r, 'challenge_solo', [h, 1]))); assert.equal(got.filter(x => x.status === 'fulfilled').length, 1, 'two solo ones at the same moment'); }

    // the real road: the page reports time, and the total that comes back has the challenge in it
    const mona = await mk('mona'); await study(mona, 3600 - 30); await as(mona, 'challenge_join', [await pub(1, 1)]); await a.query("update app.profiles set acted_at = now(), study_at = now() - interval '60 seconds' where id=$1", [mona]); t = await total(mona);
    v = await as(mona, 'touch', ['phone', false, 'mcq', 'db1', 60]); assert.equal(await paid(mona), 5); assert(v.total === await total(mona) && v.got === v.total - t && v.got >= 5, JSON.stringify([v.got, v.total])); assert.equal((await as(mona, 'home_state')).from.chal, 5); console.log('from the page');

    // the profile
    v = (await as(ziad, 'profile', ['omar'])).chals; assert(v.length === 2 && v.every(x => x.state === 'done' && !('today' in x)), JSON.stringify(v)); v = (await as(omar, 'profile')).chals; assert(v.some(x => x.state === 'over')); assert.equal((await as(omar, 'profile')).mine.from.find(x => x.k === 'chal').s, null);
    v = (await as(nour, 'profile', ['sara'])).chals; assert(v.every(x => x.state !== 'over')); console.log('profile');
    // doors
    for (const [f, x] of [['challenges', []], ['challenge_join', [five]], ['challenge_solo', [1, 1]], ['challenge_leave', [five]]]) { await no('anon: ' + f, as(null, f, x, 'anon'), /permission denied/); await no('no account: ' + f, as(null, f, x), /no_profile/); }
    for (const s of ['select * from app.challenges', 'update app.challenge_joins set need = 1', `select app.chal_check('${nour}')`]) await no(s, (async () => { const c = await open(); try { await c.query('set role authenticated'); await c.query(s); } finally { await c.end(); } })(), /permission denied/);
    await as(nour, 'delete_me'); assert.equal((await as(sara, 'challenges')).open.find(x => x.id === five).n, 2); assert(await one("select app.dump() ? 'challenge_joins'")); assert.equal(await one("select count(*)::int from app.gone_points where kind='chal' and user_id=$1", [nour]), 1);
  } finally { await a.query(left); }
  await a.query('delete from auth.users'); await a.query('delete from app.challenges'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error('FAILED', e); process.exit(1); });
