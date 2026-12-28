// Friends: ask, accept, refuse, remove, the ranking of the circle, and notes shared with friends only.
// Local Postgres only: it deletes every account. Usage: PGHOST=.. PGPORT=.. node test_friends.cjs
const { Client } = require('pg'), assert = require('assert'), { randomUUID: id } = require('crypto');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  await a.query("insert into app.subjects(key) values('db1'),('isa') on conflict do nothing");
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const U = {}; for (const n of ['nour', 'omar', 'sara', 'ziad', 'boss', 'odd1']) U[n] = await mk(n);
  await a.query("update app.profiles set name_state='ok' where username<>'odd1'"); await a.query("update app.profiles set role='admin' where username='boss'");
  const { nour, omar, sara, ziad, boss, odd1 } = U, bell = async u => (await as(u, 'notices')).list.filter(x => x.kind === 'friend').map(x => [x.n, x.title]), rel = async (u, n) => (await as(u, 'profile', [n])).friend, ranks = async (u, s = 'all') => (await as(u, 'friends', [s])).rows.map(r => [r.r, r.u, r.pts]);

  // asking
  assert.equal(await as(nour, 'friend_ask', ['omar']), 'sent'); assert.equal(await as(nour, 'friend_ask', ['omar']), 'sent'); assert.deepEqual(await bell(omar), [[0, 'nour']]); assert.deepEqual(await bell(nour), []);
  assert.equal(await rel(nour, 'omar'), 'sent'); assert.equal(await rel(omar, 'nour'), 'got'); assert.equal(await rel(sara, 'nour'), null); assert.equal((await as(omar, 'home_state')).friend_asks, 1);
  assert.deepEqual(await ranks(nour), [[1, 'nour', 0]]); assert.deepEqual((await as(nour, 'friends')).sent.map(x => x.u), ['omar']); assert.deepEqual((await as(omar, 'friends')).got.map(x => x.u), ['nour']);
  await no('accepting for the other', as(nour, 'friend_answer', ['omar', true]), /friend_gone/); await no('a third accepts', as(sara, 'friend_answer', ['nour', true]), /friend_gone/);
  await no('myself', as(nour, 'friend_ask', ['nour']), /friend_self/); await no('nobody', as(nour, 'friend_ask', ['nobody']), /no_student/); await no('null name', as(nour, 'friend_ask', [null]), /no_student/); await no('null answer', as(omar, 'friend_answer', ['nour', null]), /friend_gone/);
  await as(omar, 'friend_answer', ['nour', true]); assert.equal(await rel(nour, 'omar'), 'yes'); assert.equal(await rel(omar, 'nour'), 'yes'); assert.deepEqual(await bell(nour), [[1, 'omar']]); assert.deepEqual(await bell(omar), []); assert.equal((await as(omar, 'home_state')).friend_asks, 0);
  console.log('ask, bell, accept');
  // a refusal is final for the one who asked, and is not told
  await as(sara, 'friend_ask', ['nour']); await as(nour, 'friend_answer', ['sara', false]); assert.deepEqual(await bell(sara), []); assert.equal(await rel(sara, 'nour'), 'no'); assert.equal(await rel(nour, 'sara'), null); assert.deepEqual((await as(sara, 'friends')).sent, []);
  await no('asking after a refusal', as(sara, 'friend_ask', ['nour']), /friend_no/); assert.equal(await as(nour, 'friend_ask', ['sara']), 'sent'); assert.equal(await as(sara, 'friend_ask', ['nour']), 'yes'); assert.equal(await rel(nour, 'sara'), 'yes'); console.log('the one who refused can ask, and two requests that meet are a yes');
  // taking a request back takes its notice, and the bell is not rung twice a day
  await as(ziad, 'friend_ask', ['nour']); await as(ziad, 'friend_drop', ['nour']); assert(!(await bell(nour)).some(x => x[1] === 'ziad')); await no('ringing again', as(ziad, 'friend_ask', ['nour']), /friend_again/); await no('accepting a request that was taken back', as(nour, 'friend_answer', ['ziad', true]), /friend_gone/);
  // a name that is being reviewed
  await no('by the hidden name', as(nour, 'friend_ask', ['odd1']), /no_student/); await as(odd1, 'friend_ask', ['ziad']); const alias = (await bell(ziad))[0][1]; assert.match(alias, /^طالب \d+$/); await as(ziad, 'friend_answer', [alias, true]); assert.deepEqual((await ranks(ziad)).map(x => x[1]).sort(), ['ziad', alias].sort()); assert(!JSON.stringify(await as(ziad, 'friends')).includes('odd1')); console.log('a name under review stays hidden');
  // both ask at the same moment
  for (let i = 0; i < 8; i++) { await a.query('delete from app.friends where $1 in (a,b) and $2 in (a,b)', [omar, ziad]); const r = (await Promise.all([as(omar, 'friend_ask', ['ziad']), as(ziad, 'friend_ask', ['omar'])])).sort(); assert.deepEqual(r, ['sent', 'yes']); } assert.equal((await a.query('select count(*)::int n from app.friends where $1 in (a,b) and $2 in (a,b)', [omar, ziad])).rows[0].n, 1); await as(omar, 'friend_drop', ['ziad']); console.log('two at once');

  // ranking
  await a.query("insert into app.questions(id,subject,ord,imp,topic,data,ans) select 'fq'||g,'db1',-100+g,1,'t','{}',0 from generate_series(1,30) g"); await a.query("insert into app.cards(id,subject,ord,imp,topic,data) select 'fc'||g,'db1',-100+g,1,'t','{}' from generate_series(1,40) g");
  const pay = (u, k, r, n) => a.query('select app.pay($1,$2,$3,$4)', [u, k, r, n]); await pay(nour, 'mcq', 'fq1', 10); await pay(omar, 'mcq', 'fq2', 40); await pay(omar, 'rank', 'x:1', 50); await pay(sara, 'time', 'd', 25); await pay(ziad, 'mcq', 'fq1', 500);
  assert.deepEqual(await ranks(nour), [[1, 'omar', 90], [2, 'sara', 25], [3, 'nour', 10]]); assert.deepEqual(await ranks(nour, 'week'), [[1, 'omar', 40], [2, 'sara', 25], [3, 'nour', 10]]); assert.deepEqual((await ranks(sara)).map(x => x[1]), ['sara', 'nour']);
  let v = await as(nour, 'friends', ['week', 'db1']); assert.deepEqual([v.up.u, v.up.gap, v.up.first, v.up.goal], ['sara', 16, 31, 16]); assert.deepEqual(v.up.ways, { mcq: 2, card: 10, secs: 16 * 180 }); assert.equal((await as(omar, 'friends', ['week'])).up, null);
  const site = (await as(nour, 'board', ['week'])).rows; for (const r of v.rows) assert.equal(site.find(x => x.u === r.u).pts, r.pts); console.log('the same numbers as the site, and the way up');
  v = await as(nour, 'friends', ['week', null]); assert.deepEqual(v.up.ways, { secs: 2880 }); await no('a span that is not there', as(nour, 'friends', ['x']), /bad_span/);
  await a.query('update app.profiles set total=100000 where id=$1', [omar]); v = await as(nour, 'friends', ['all', 'db1']); assert.equal(v.up.u, 'sara'); await a.query('update app.profiles set total=90000 where id=$1', [sara]); v = await as(nour, 'friends', ['all', 'db1']); assert.equal(v.up.goal, 200); assert(!('secs' in v.up.ways));
  assert.deepEqual(v.rows.map(r => r.b.k), ['site', 'site', 'site']); await a.query("update app.profiles set total=200000 where id in (select id from app.profiles where false)");
  const extra = []; for (let i = 0; i < 10; i++) { const u = await mk('x' + i + 'x'); extra.push(u); await a.query("update app.profiles set total=500000, name_state='ok' where id=$1", [u]); } v = await as(nour, 'friends', ['week']); assert.deepEqual(v.rows.map(r => [r.u, r.b]), [['omar', { k: 'top', s: 'db1' }], ['sara', null], ['nour', { k: 'best', s: 'db1' }]]); console.log('badges');
  assert(!/first_ok|misses|phone|gender/.test(JSON.stringify(v)));

  // limits
  for (const u of extra) await a.query("insert into app.friends(a,b,state) values($1,$2,'yes')", [nour, u]); await a.query("insert into auth.users(email,raw_user_meta_data) select 'many'||g||'@users.invalid', jsonb_build_object('username','many'||g,'phone','01012345678') from generate_series(1,60) g"); await a.query("update app.profiles set name_state='ok' where username like 'many%'");
  await a.query("insert into app.friends(a,b,state,at) select $1, id, 'yes', now()-interval '2 days' from app.profiles where username like 'many%' order by username limit 38", [nour]); assert.equal((await as(nour, 'friends')).rows.length, 51);
  await a.query("delete from app.friends where a=$1 and b=$2", [ziad, nour]); await no('51st friend', as(ziad, 'friend_ask', ['nour']), /friend_full/); await no('51st, asked by me', as(nour, 'friend_ask', ['ziad']), /friend_full/);
  for (let i = 1; i <= 20; i++) await as(ziad, 'friend_ask', ['many' + i]); await no('21 open', as(ziad, 'friend_ask', ['many21']), /friend_open/); await as(ziad, 'friend_drop', ['many1']); await no('21 in a day', as(ziad, 'friend_ask', ['many21']), /friend_day/);
  await a.query('delete from app.friends where a=$1 and b in (select id from app.profiles where username like $2)', [nour, 'many%']);

  // the search: by the shown name only
  const find = async (u, w) => (await as(u, 'friend_search', [w])).map(x => [x.u, x.s]);
  assert.deepEqual(await find(nour, 'OMA'), [['omar', 'yes']]); assert.deepEqual(await find(nour, 'ia'), [['ziad', await rel(nour, 'ziad')]]); assert.deepEqual(await find(nour, 'nour'), []); for (const w of ['', 'o', null, '%%', '__', '010', '01012345678', '@users', 'users.invalid', 'odd1', 'x'.repeat(31)]) assert.deepEqual(await find(nour, w), [], String(w));
  assert.deepEqual((await find(nour, alias)).map(x => x[0]), [alias]); assert.equal((await find(odd1, 'ar'))[0][0], 'omar'); assert.deepEqual(Object.keys((await as(nour, 'friend_search', ['oma']))[0]).sort(), ['s', 'u']);
  for (let i = 0; i < 12; i++) await a.query("update app.profiles set name_state='ok' where id=$1", [await mk('quick' + i)]); assert.equal((await find(nour, 'quick')).length, 8); assert.equal((await find(nour, 'uick'))[0][0], 'quick0'); await a.query("delete from auth.users where email like 'quick%'"); console.log('the search finds shown names, and never phones, emails or hidden names');

  // notes
  const k = id(), k2 = id(); await as(nour, 'note_save', [k, 'db1', 'Joins', 'inner join']); await as(nour, 'note_save', [k2, 'isa', '', 'رقمي ٠١٠-١٢٣٤ ٥٦٧٨'.replace('-', ' ')]);
  assert.deepEqual(await as(omar, 'friend_notes'), []); let r = await as(nour, 'note_share', [k, ['omar']]); assert.deepEqual(r.w, ['omar']); assert.deepEqual((await as(nour, 'my_notes', ['db1']))[0].w, ['omar']);
  r = await as(omar, 'friend_notes', ['db1']); assert.deepEqual([r.length, r[0].u, r[0].b], [1, 'nour', 'inner join']); assert.deepEqual(await as(omar, 'friend_notes', ['isa']), []); assert.deepEqual(await as(omar, 'my_notes'), []); for (const u of [sara, ziad, boss]) assert.deepEqual(await as(u, 'friend_notes'), []); assert.equal((await bell(omar)).filter(x => x[0] === 2).length, 1);
  await as(nour, 'note_share', [k, []]); await as(nour, 'note_share', [k, ['omar', 'sara']]); assert.equal((await bell(omar)).filter(x => x[0] === 2).length, 1); console.log('shared with those I pick, and the bell rings once a day');
  await no('a friend writes over it', as(omar, 'note_save', [k, 'db1', '', 'x']), /bad_note/); await as(omar, 'note_delete', [k]); assert.equal((await as(omar, 'friend_notes')).length, 1); await no('a friend passes it on', as(omar, 'note_share', [k, ['nour']]), /bad_item/);
  await no('with who is not a friend', as(nour, 'note_share', [k, ['omar', 'ziad']]), /friend_gone/); await no('null list', as(nour, 'note_share', [k, null]), /friend_gone/); await no('a mobile number', as(nour, 'note_share', [k2, ['omar']]), /note_contact/); await no('a number added later', as(nour, 'note_save', [k, 'db1', '', 'call 01012345678']), /note_contact/);
  const has = async t => (await a.query('select app.has_contact($1) v', [t])).rows[0].v; for (const t of ['+20 101 234 5678', '01112345678', 'wa.me/2010', 'Instagram.com/x', 'a.b@gmail.com', '٠١٢١٢٣٤٥٦٧٨']) assert(await has(t), t); for (const t of ['100 120 500 000 000', 'DECLARE @x INT', 'cost 1012345678 + 5', 'youtube.com/watch', '201234567', '2027-01-10 12:00', '0.01012345678901']) assert(!await has(t), t); console.log('contacts are found, and numbers of the course are not');
  // the review of a shared note, with a few words of its own: the real lists are private
  await a.query("insert into app.words (w, k, x) values ('غبي','insult',false),('سنجل','dating',false),('جاهل','insult',false),('shut','insult',true),('وحشزق','lewd',false),('فشلل','neg',false) on conflict (w) do nothing"); await a.query("insert into app.phrases (re, k) values (' نتعرف (?=على)','dating'),(' رييس الجمهوريه(?= )','politics') on conflict (re) do nothing");
  const flag = async t => (await a.query('select app.note_flag($1) v', [t])).rows[0].v;
  for (const [t, w] of [['Joins\nانت غبي', 'insult'], ['و.ح.ش.ز.ق', 'lewd'], ['و ح ش ز ق', 'lewd'], ['وحشزقققق', 'lewd'], ['مين سنجل هنا', 'dating'], ['عايز نتعرف على بعض', 'dating'], ['رئيس الجمهورية قال', 'politics'], ['غبي و سنجل', 'dating']]) assert.equal(await flag(t), w, t);
  for (const t of ['', 'تجاهل الأخطاء', 'shut down the server', 'شخص اعتباري عام يتبع رئيس الجمهورية', 'هنتعرف على أنواع البنوك', 'فشلل', 'xqzt 100 200 300 400', 'one two three four five six seven', 'SELECT @x: a.b']) assert.equal(await flag(t), null, t);
  const k3 = id(); await as(nour, 'note_save', [k3, 'db1', 'غبي', 'x']); await no('an insult in the title', as(nour, 'note_share', [k3, ['omar']]), /note_insult/); assert.deepEqual((await as(nour, 'my_notes', ['db1'])).find(x => x.id === k3).w, []); await no('an insult added later', as(nour, 'note_save', [k, 'db1', '', 'انت غبي']), /note_insult/); await no('the review from the browser', as(nour, 'note_ok', ['x']), /does not exist/);
  console.log('a shared note is reviewed, a private one is not');
  await as(omar, 'note_report', [k]); assert.deepEqual(await as(omar, 'friend_notes'), []); r = (await as(boss, 'admin_tickets'))[0]; assert.equal(r.u, 'omar'); assert(/nour/.test(r.msgs[0].body) && /inner join/.test(r.msgs[1].body)); await no('reporting what is not mine to read', as(ziad, 'note_report', [k]), /bad_item/);
  const long = id(); await as(nour, 'note_save', [long, 'db1', 'x'.repeat(80), 'ع\n'.repeat(2500)]); await as(nour, 'note_share', [long, ['sara']]); await as(sara, 'note_report', [long]); console.log('a report carries the text to the admin');

  // removing: silent, both ways
  await as(nour, 'note_share', [k, ['omar', 'sara']]); const o1 = id(); await as(omar, 'note_save', [o1, 'db1', '', 'from omar']); await as(omar, 'note_share', [o1, ['nour']]); assert.equal((await as(nour, 'friend_notes')).length, 1);
  await as(omar, 'friend_drop', ['nour']); assert.deepEqual(await as(nour, 'friend_notes'), []); assert.deepEqual(await as(omar, 'friend_notes'), []); assert(!(await bell(nour)).some(x => x[1] === 'omar')); assert.equal(await rel(nour, 'omar'), null); assert.deepEqual((await as(nour, 'my_notes', ['db1'])).find(x => x.id === k).w, ['sara']); assert.equal((await as(omar, 'my_notes')).length, 1); await no('removing twice', as(omar, 'friend_drop', ['nour']), /friend_gone/);
  await as(omar, 'friend_ask', ['nour']); await as(nour, 'friend_answer', ['omar', true]); assert.deepEqual(await as(omar, 'friend_notes'), []); console.log('remove is silent, and coming back does not bring the notes back');

  await no('anon', as(null, 'friends', [], 'anon'), /permission denied/); await no('no profile', as(null, 'friends'), /no_profile/); for (const f of [['friend_ask', ['x']], ['friend_answer', ['x', true]], ['friend_drop', ['x']], ['friend_notes', []], ['friend_search', ['ab']], ['note_share', [k, []]], ['note_report', [k]]]) await no('anon ' + f[0], as(null, ...f, 'anon'), /permission denied/);
  const c = await open(); await c.query('set role authenticated'); for (const t of ['friends', 'note_shares']) await no(t, c.query('select * from app.' + t), /permission denied/); await c.end();
  // an account that goes
  await a.query('delete from auth.users where id=$1', [sara]); assert(!(await ranks(nour)).some(x => x[1] === 'sara')); assert.equal((await a.query('select count(*)::int n from app.friends where $1 in (a,b)', [sara])).rows[0].n, 0);
  await a.query('delete from auth.users'); await a.query("delete from app.questions where id like 'fq%'"); await a.query("delete from app.cards where id like 'fc%'"); await a.end(); console.log('ALL OK');
})().catch(e => { console.error('FAILED', e); process.exit(1); });
