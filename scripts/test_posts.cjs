// Posts: who sees what, the review, limits, reports and the bell. The real word lists are private, so this file uses a few words of its own.
// Local Postgres only: it deletes every account and the word lists. Usage: PGHOST=.. PGPORT=.. node test_posts.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open(), q = async (s, x) => (await a.query(s, x)).rows;
  await a.query('delete from auth.users'); await a.query('truncate app.words, app.phrases');
  await a.query("insert into app.words (w, k) select w, 'ok' from unnest(string_to_array('بكره الامتحان انا في مين هنا معاد كل يوم مش كده the is exam book', ' ')) w on conflict do nothing");
  await a.query("insert into app.words (w, k) values ('مذاكره','good'),('نجاح','good'),('study','good'),('فلوس','soft'),('وحش','neg'),('غبي','insult'),('damn','insult'),('سنجل','dating'),('تعبان','sad')");
  await a.query("insert into app.phrases (re, k) values (' no way(?= )','care'),(' مش وحش(?= )','clear')");
  const mk = async n => (await q('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }]))[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [u, v, w, z, adm] = [await mk('nour'), await mk('ziad'), await mk('omar'), await mk('hana'), await mk('boss')]; await a.query("update app.profiles set name_state='ok'"); await a.query("update app.profiles set role='admin' where id=$1", [adm]);

  // the review
  const check = async (t, plain = false) => { const r = (await q('select * from app.text_check($1,$2)', [t, plain]))[0]; return r.reason ? `${r.verdict}:${r.reason}` : r.verdict; };
  for (const [t, want, plain] of [['مذاكرة كل يوم', 'ok'], ['المُذَاكَرَة كل يووووم', 'ok'], ['Study bookthe', 'wait:unknown'], ['مين هنا', 'wait:plain'], ['مين هنا', 'ok', true], ['مذاكرة وفلوس', 'wait:soft'], ['الامتحان وحش', 'no:neg'], ['الامتحان مش وحش', 'ok'],
    ['يا غـبـي مذاكرة', 'no:insult'], ['غ.ب.ي', 'no:insult'], ['غ ب ي', 'no:insult'], ['غبييييي', 'no:insult'], ['d4mn study', 'no:insult'], ['d a m n', 'no:insult'], ['مذاكرة 0101 234 5678', 'no:contact'], ['مذاكرة ٠١٠١٢٣٤٥٦٧٨', 'no:contact'], ['study t.me/x', 'no:contact'], ['study @someone', 'no:contact'],
    ['مين سنجل', 'no:dating', true], ['no way غبي', 'no:care'], ['تعبان', 'no:sad', true], ['bcdfg hjklm', 'no:junk'], ['؟؟؟', 'no:junk'], ['ههههه', 'no:junk'], ['jjjjjj', 'no:junk'], ['💪🔥', 'ok'], ['study study study study study study', 'no:junk']]) assert.equal(await check(t, plain), want, t);

  // writing
  let r = await as(u, 'post_send', [' مذاكرة كل يوم ']); assert.equal(r.state, 'ok'); assert.equal(r.post.b, 'مذاكرة كل يوم'); const p = r.post.id;
  r = await as(v, 'posts'); assert.equal(r.list.length, 1); assert.deepEqual([r.list[0].u, r.list[0].mine, r.list[0].says, r.left], ['nour', false, 0, 5]); assert(!JSON.stringify(r).includes(u));
  r = await as(v, 'post_send', ['مين هنا']); assert.equal(r.state, 'wait'); const pw = r.post.id;
  assert.equal((await as(v, 'posts')).wait.length, 1); assert.equal((await as(u, 'posts')).wait.length, 0); assert.equal((await as(u, 'posts')).list.length, 1);
  r = await as(v, 'post_send', ['انا غبي']); assert.deepEqual(r, { post: null, state: 'no', reason: 'insult' }); assert(!JSON.stringify(await as(v, 'posts')).includes('غبي'));
  const bell = async id => (await as(id, 'notices')).list.filter(n => ['post', 'mod'].includes(n.kind)).map(n => [n.kind, n.n, n.title, n.body]);
  assert.deepEqual(await bell(v), [['post', 0, 'insult', 'انا غبي']]); assert.deepEqual(await bell(adm), [['mod', 0, 'ziad', 'insult\nانا غبي'], ['mod', 1, 'ziad', 'plain\nمين هنا']]); assert.deepEqual(await bell(u), []);
  await as(w, 'post_send', ['no way']); assert.deepEqual((await bell(adm))[0].slice(0, 3), ['mod', 3, 'omar']);
  for (const [n, t] of [['empty', '  \n '], ['too long', 'م'.repeat(201)]]) await no(n, as(u, 'post_send', [t]), /bad_post/);
  await no('the same text', as(u, 'post_send', ['مذاكرة كل يوم']), /post_same/);
  for (let i = 0; i < 4; i++) await as(z, 'post_send', ['study ' + i]); await as(z, 'post_send', ['غبي']); await no('6th try of the day', as(z, 'post_send', ['study']), /post_limit/); assert.equal((await as(z, 'posts')).left, 0);

  // comments
  r = await as(v, 'post_send', ['مين هنا', p]); assert.equal(r.state, 'ok'); assert.equal((await as(u, 'posts')).list.find(x => x.id === p).says, 1); assert.equal((await as(u, 'post_says', [p]))[0].u, 'ziad');
  await no('comment on a comment', as(u, 'post_send', ['study', r.post.id]), /post_gone/); await no('comment on a waiting post', as(u, 'post_send', ['study', pw]), /post_gone/); await no('comments of a waiting post', as(u, 'post_says', [pw]), /post_gone/);

  // reactions
  await as(v, 'post_react', [p, 'fire']); await as(v, 'post_react', [p, 'go']); r = (await as(v, 'posts')).list.find(x => x.id === p); assert.deepEqual([r.likes, r.my], [{ go: 1 }, 'go']);
  await as(v, 'post_react', [p, null]); assert.deepEqual((await as(v, 'posts')).list.find(x => x.id === p).likes, {}); await no('a wrong reaction', as(v, 'post_react', [p, 'x']), /bad_post/); await no('reaction on a waiting post', as(u, 'post_react', [pw, 'go']), /post_gone/);

  // reports: three hide it, and a post the admin left stays
  await no('report my own', as(u, 'post_report', [p, 'bad']), /bad_post/); await as(v, 'post_report', [p, 'bad']); await as(v, 'post_report', [p, 'bad']); assert.equal((await bell(adm)).filter(x => x[1] === 2).length, 1);
  await as(w, 'post_report', [p, 'junk']); assert.equal((await as(adm, 'admin_posts')).find(x => x.id === p).flags.bad, 1); await as(z, 'post_report', [p, 'bad']); assert(!(await as(v, 'posts')).list.some(x => x.id === p));
  await as(adm, 'admin_post', [p, 'ok']); assert((await as(v, 'posts')).list.some(x => x.id === p)); assert(!(await as(adm, 'admin_posts')).some(x => x.id === p)); assert(!(await bell(u)).length);

  // the admin
  for (const f of [['admin_posts', []], ['admin_post', [pw, 'ok']]]) await no('student calls ' + f[0], as(v, ...f), /not_admin/);
  await as(adm, 'admin_post', [pw, 'ok']); assert.equal((await as(u, 'posts')).list[0].id !== undefined, true); assert((await as(u, 'posts')).list.some(x => x.id === pw)); assert((await bell(v)).some(x => x[1] === 1 && x[3] === 'مين هنا')); assert(!(await bell(adm)).some(x => x[2] === 'ziad' && x[1] === 1));
  r = (await as(adm, 'admin_posts')).find(x => x.b === 'انا غبي'); assert.deepEqual([r.u, r.reason, r.hit], ['ziad', 'insult', 'غبي']); await as(adm, 'admin_post', [r.id, 'ok']); assert((await as(u, 'posts')).list.some(x => x.id === r.id));
  await as(adm, 'admin_post', [r.id, 'gone']); assert((await bell(v)).some(x => x[1] === 2)); assert(!(await as(u, 'posts')).list.some(x => x.id === r.id));
  assert.equal((await as(adm, 'post_send', ['xyzzy plugh'])).state, 'ok');

  // deleting: only mine, the text goes, the comments go with it, and it still counts for the day
  await as(v, 'post_delete', [p]); assert((await as(v, 'posts')).list.some(x => x.id === p)); await as(u, 'post_delete', [p]); assert(!(await as(v, 'posts')).list.some(x => x.id === p)); assert.equal((await q("select count(*)::int n from app.posts where $1 in (id, parent) and (body <> '' or state <> 'gone')", [p]))[0].n, 0); assert.equal((await as(u, 'posts')).left, 4);
  // old refused texts, deleted accounts, closed doors
  await a.query("update app.posts set at = now() - interval '31 days' where state = 'no'"); await a.query('select app.prune_notices()'); assert.equal((await q("select count(*)::int n from app.posts where state = 'no'"))[0].n, 0);
  await a.query('delete from auth.users where id=$1', [v]); assert.equal((await q('select count(*)::int n from app.posts where user_id=$1', [v]))[0].n, 0);
  await no('anon', as(null, 'posts', [], 'anon'), /permission denied/); await no('no profile', as(null, 'posts'), /no_profile/);
  const c = await open(); await c.query('set role authenticated'); for (const t of ['posts', 'words', 'phrases', 'post_likes', 'post_flags']) await no(t, c.query('select * from app.' + t), /permission denied/); await no('the review itself', c.query("select app.text_check('x')"), /permission denied/); await c.end();
  console.log('ALL OK'); await a.query('delete from auth.users'); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
