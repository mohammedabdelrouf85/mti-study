// Questions between students: the review, who sees what, limits, reports, blocks and the admin. The real word lists are private, so this file uses a few words of its own.
// Local Postgres only: it deletes every account and the word lists. Usage: PGHOST=.. PGPORT=.. node test_asks.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open(), q = async (s, x) => (await a.query(s, x)).rows;
  await a.query('delete from auth.users'); await a.query('truncate app.words, app.phrases, app.ask_words');
  await a.query("insert into app.subjects(key) values('db1'),('isa') on conflict do nothing");
  await a.query("insert into app.questions(id,subject,ord,imp,topic,data,ans,why) values('zz1','db1',9999,1,'x','{\"q\":\"Which key?\",\"o\":[\"a\",\"b\",\"c\",\"d\"]}',2,'the secret why') on conflict (id) do nothing");
  await a.query("insert into app.words (w, k) select w, 'ok' from unnest(string_to_array('ال ليه ازاي في من ده كده ممكن انا مين هنا اجابه بنقسم علي عشان the is why how to', ' ')) w");
  await a.query("insert into app.words (w, k) values ('سوال','good'),('join','ok'),('key','ok'),('جدول','ok'),('group','soft'),('single','dating'),('غبي','insult'),('وحش','neg'),('تعبان','sad'),('fk','lewd')");
  await a.query("insert into app.phrases (re, k) values (' no way(?= )','care')");
  await a.query("insert into app.ask_words (w, k) values ('سوال','term'),('join','term'),('key','term'),('جدول','term'),('اجابه','term'),('group','fine'),('single','fine'),('fk','fine'),('مين انت','personal'),('are you single','personal'),('سوا','look')");
  await a.query("insert into app.words (w, k) values ('سوا','ok'),('انت','ok'),('are','ok'),('you','ok') on conflict do nothing");
  const mk = async n => (await q('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }]))[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const U = {}; for (const n of ['nour', 'ziad', 'omar', 'hana', 'odd1', 'boss']) U[n] = await mk(n); const { nour, ziad, omar, hana, odd1, boss } = U;
  await a.query("update app.profiles set name_state='ok' where username<>'odd1'"); await a.query("update app.profiles set role='admin' where username='boss'");
  const bell = async u => (await as(u, 'notices')).list.filter(n => n.kind === 'help').map(n => [n.n, n.title, n.body]), ask = (u, to, b, id = null) => as(u, 'ask_send', [to, 'db1', b, id]), last = async u => (await as(u, 'asks')).mine[0], clear = () => a.query("update app.asks set at = at - interval '2 days'");

  // the review
  const check = async (t, ans = false) => { const r = (await q('select * from app.ask_check($1,$2)', [t, ans]))[0]; return r.reason ? `${r.verdict}:${r.reason}` : r.verdict; };
  for (const [t, want, ans] of [['ازاي الـ join ده', 'ok'], ['ليه GROUP key', 'ok'], ['الـ FK ده key', 'ok'], ['why is the key single', 'ok'], ['are you single join', 'no:dating'], ['مين انت، سؤال', 'no:dating'], ['مين هنا', 'wait:plain'], ['ممكن سوا join', 'wait:soft'], ['جدول 100 200 300 400', 'wait:numbers'], ['جدول key 100 200 300 400', 'ok'], ['سؤال 0101 234 5678', 'no:contact'], ['سؤال ٠١٠/١٢٣٤/٥٦٧٨', 'no:contact'],
    ['سؤال +20 10 1234 5678', 'no:contact'], ['key 0101 0011 010', 'wait:numbers'], ['سؤال t.me/x', 'no:contact'], ['سؤال غبي', 'no:insult'], ['سؤال غ ب ي', 'no:insult'], ['no way join', 'no:care'], ['سؤال وحش', 'no:neg'], ['سؤال join كتكوت', 'ok'], ['سؤال join يا كتكوت', 'wait:unknown'], ['سؤال join bahebek', 'wait:unknown'],
    ['42', 'wait:plain'], ['42', 'ok', true], ['B', 'ok', true], ['100 × 2 = 200', 'ok', true], ['مين هنا', 'wait:plain', true]]) assert.equal(await check(t, ans), want, t);
  console.log('review');

  // a question, its answer, and who sees them
  assert.deepEqual(await ask(nour, 'ziad', ' ازاي الـ join ده ', 'zz1'), { state: 'ok', reason: null }); let r = await as(ziad, 'asks'), g = r.got[0];
  assert.deepEqual([r.got.length, g.u, g.b, g.mine, g.a, g.q.id, g.q.o.length], [1, 'nour', 'ازاي الـ join ده', false, null, 'zz1', 4]); assert(!/ans"|secret/.test(JSON.stringify(r))); assert(!JSON.stringify(r).includes(nour));
  assert.deepEqual(await bell(ziad), [[0, 'nour', 'db1']]); assert.equal((await as(ziad, 'home_state')).asks, 1); assert.equal((await as(nour, 'home_state')).asks, 0); assert.deepEqual((await as(omar, 'asks')).got, []); assert.equal((await as(nour, 'asks')).left, 4);
  await no('a third answers', as(omar, 'ask_answer', [g.id, 'join']), /ask_gone/); await no('the asker answers', as(nour, 'ask_answer', [g.id, 'join']), /ask_gone/); await no('a third deletes', as(omar, 'ask_delete', [g.id]), /ask_gone/); await no('a third reports', as(omar, 'ask_report', [g.id, 'bad']), /ask_gone/); 
  assert.equal((await as(ziad, 'ask_answer', [g.id, 'سؤال غبي'])).reason, 'insult'); assert.equal((await last(nour)).a, null); assert.equal((await last(nour)).state, 'open'); assert.deepEqual((await bell(ziad))[0], [2, 'insult', 'سؤال غبي']); assert.deepEqual((await bell(boss))[0], [6, 'ziad', 'insult\nسؤال غبي']);
  assert.equal((await as(ziad, 'ask_answer', [g.id, 'عشان الـ key'])).state, 'ok'); r = await last(nour); assert.deepEqual([r.state, r.a.b], ['done', 'عشان الـ key']); assert.deepEqual(await bell(nour), [[1, 'ziad', 'db1']]); assert.equal((await as(ziad, 'home_state')).asks, 0);
  await no('a second answer', as(ziad, 'ask_answer', [g.id, 'join']), /ask_gone/); await as(omar, 'ask_helped', [g.id]); assert(!(await last(nour)).helped); await as(nour, 'ask_helped', [g.id]); await as(nour, 'ask_helped', [g.id]); assert.equal((await bell(ziad)).filter(x => x[0] === 5).length, 1); assert.equal((await as(ziad, 'asks')).old[0].helped, true);
  // the answer is taken back and written again
  await as(ziad, 'ask_delete', [g.id]); r = await last(nour); assert.deepEqual([r.state, r.a], ['open', null]); assert.deepEqual(await bell(nour), []); await as(ziad, 'ask_answer', [g.id, 'الـ key ده']); assert.equal((await last(nour)).a.b, 'الـ key ده');
  await as(nour, 'ask_delete', [g.id]); assert.deepEqual((await as(ziad, 'asks')).old, []); assert.equal((await q("select count(*)::int n from app.ask_texts where ask_id=$1 and body<>''", [g.id]))[0].n, 0); assert.equal((await as(nour, 'asks')).left, 4); console.log('ask, answer, take back, delete');

  // limits and wrong calls
  await no('empty', ask(nour, 'ziad', ' \n '), /bad_ask/); await no('too long', ask(nour, 'ziad', 'م'.repeat(301)), /bad_ask/); await no('myself', ask(nour, 'nour', 'join'), /ask_self/); await no('nobody', ask(nour, 'nobody', 'join'), /no_student/); await no('null name', ask(nour, null, 'join'), /no_student/); await no('no subject', as(nour, 'ask_send', ['ziad', 'x', 'join', null]), /bad_item/); await no('question of another subject', as(nour, 'ask_send', ['ziad', 'isa', 'join', 'zz1']), /bad_item/);
  await ask(nour, 'ziad', 'join key'); await no('the same text', ask(nour, 'ziad', 'join key'), /post_same/); await ask(nour, 'ziad', 'key join'); await no('a third with no answer', ask(nour, 'ziad', 'join why'), /ask_pair/); await ask(nour, 'omar', 'join'); await ask(nour, 'omar', 'سؤال غبي'); await no('6th of the day', ask(nour, 'hana', 'join'), /ask_limit/); assert.equal((await as(nour, 'asks')).left, 0); await clear();
  const g2 = (await as(ziad, 'asks')).got; assert.equal(g2.length, 2); await no('too long an answer', as(ziad, 'ask_answer', [g2[0].id, 'م'.repeat(501)]), /bad_answer/);
  await as(ziad, 'ask_pass', [g2[0].id]); assert.equal((await as(nour, 'asks')).mine.find(x => x.id === g2[0].id).state, 'pass'); await no('answer after passing', as(ziad, 'ask_answer', [g2[0].id, 'join']), /ask_gone/);
  for (let i = 0; i < 5; i++) await as(ziad, 'ask_answer', [g2[1].id, 'غبي ' + i]); await no('6th try of an answer', as(ziad, 'ask_answer', [g2[1].id, 'join']), /post_limit/); await as(ziad, 'ask_pass', [g2[1].id]);
  // two answers at the same moment
  await ask(omar, 'hana', 'join'); const o1 = (await as(hana, 'asks')).got[0].id, two = await Promise.allSettled([as(hana, 'ask_answer', [o1, 'key']), as(hana, 'ask_answer', [o1, 'join'])]); assert.equal(two.filter(x => x.status === 'fulfilled').length, 1); console.log('limits, two at once');

  // the admin decides on what waits
  await ask(ziad, 'nour', 'مين هنا'); r = await last(ziad); assert.equal(r.state, 'review'); assert.deepEqual((await as(nour, 'asks')).got, []); assert(!(await bell(nour)).some(x => x[0] === 0)); assert.deepEqual((await bell(boss))[0], [7, 'ziad', 'plain\nمين هنا']);
  for (const f of [['admin_asks', []], ['admin_ask', [1, 'ok']]]) await no('student calls ' + f[0], as(ziad, ...f), /not_admin/);
  let w = (await as(boss, 'admin_asks')).find(x => x.state === 'wait'); assert.deepEqual([w.u, w.to, w.answer, w.reason], ['ziad', 'nour', false, 'plain']); await as(boss, 'admin_ask', [w.id, 'ok']); g = (await as(nour, 'asks')).got[0]; assert.equal(g.b, 'مين هنا'); assert.deepEqual((await bell(ziad))[0], [3, '', 'مين هنا']); assert(!(await bell(boss)).some(x => x[0] === 7));
  assert.equal((await as(nour, 'ask_answer', [g.id, 'مين هنا'])).state, 'wait'); assert.equal((await last(ziad)).a, null); assert.equal((await as(nour, 'asks')).got[0].a.state, 'wait'); assert.equal((await as(nour, 'home_state')).asks, 0); await no('another answer while one waits', as(nour, 'ask_answer', [g.id, 'join']), /ask_gone/);
  w = (await as(boss, 'admin_asks')).find(x => x.state === 'wait'); await as(boss, 'admin_ask', [w.id, 'ok']); assert.equal((await last(ziad)).a.b, 'مين هنا'); assert.equal((await bell(ziad))[0][0], 1);
  // a refused question that the admin accepts, and one that waits and is refused
  await ask(hana, 'nour', 'سؤال وحش'); assert.deepEqual((await as(hana, 'asks')).mine, []); w = (await as(boss, 'admin_asks')).find(x => x.b === 'سؤال وحش'); assert.deepEqual([w.state, w.reason, w.hit], ['no', 'neg', 'وحش']); await as(boss, 'admin_ask', [w.id, 'ok']); assert((await as(nour, 'asks')).got.some(x => x.b === 'سؤال وحش')); assert(!(await bell(hana)).some(x => x[0] === 2));
  await ask(hana, 'omar', 'مين هنا'); w = (await as(boss, 'admin_asks')).find(x => x.state === 'wait'); await as(boss, 'admin_ask', [w.id, 'no']); assert.deepEqual((await bell(hana))[0], [2, 'admin', 'مين هنا']); assert(!(await as(omar, 'asks')).got.some(x => x.u === 'hana'));
  await ask(hana, 'omar', 'no way'); assert.deepEqual((await bell(boss))[0].slice(0, 2), [9, 'hana']); console.log('admin'); await clear();

  // reports
  await ask(omar, 'nour', 'join key'); g = (await as(nour, 'asks')).got.find(x => x.u === 'omar'); await no('report my own', as(omar, 'ask_report', [g.id, 'bad']), /ask_gone/); await no('a wrong reason', as(nour, 'ask_report', [g.id, 'x']), /bad_item/); await as(nour, 'ask_report', [g.id, 'contact']); assert(!(await as(nour, 'asks')).got.some(x => x.id === g.id)); assert.deepEqual((await bell(boss))[0], [8, 'omar', 'contact\njoin key']); assert.equal((await last(omar)).state, 'pass');
  await as(omar, 'ask_delete', [g.id]); assert(!(await as(omar, 'asks')).mine.some(x => x.id === g.id)); w = (await as(boss, 'admin_asks')).find(x => x.flag); assert.equal(w.b, 'join key', 'what was reported stays for the admin'); await as(boss, 'admin_ask', [w.id, 'gone']); assert.deepEqual((await bell(omar))[0], [4, '', 'join key']); assert(!(await as(boss, 'admin_asks')).some(x => x.flag));
  await ask(omar, 'ziad', 'join'); g = (await as(ziad, 'asks')).got[0]; await as(ziad, 'ask_answer', [g.id, 'key']); await as(omar, 'ask_report', [g.id, 'junk']); assert(!(await as(omar, 'asks')).mine.some(x => x.id === g.id)); w = (await as(boss, 'admin_asks')).find(x => x.flag); assert.deepEqual([w.u, w.answer, w.on], ['ziad', true, 'join']); await as(boss, 'admin_ask', [w.id, 'ok']); assert(!(await as(boss, 'admin_asks')).some(x => x.flag)); console.log('reports'); await clear();

  // closing it, friends only, and blocking
  await as(ziad, 'ask_open_to', ['off']); await no('closed', ask(omar, 'ziad', 'join key'), /ask_closed/); await as(ziad, 'ask_open_to', ['friends']); await no('not a friend', ask(omar, 'ziad', 'join key'), /ask_closed/); await as(omar, 'friend_ask', ['ziad']); await as(ziad, 'friend_answer', ['omar', true]); assert.equal((await ask(omar, 'ziad', 'join key')).state, 'ok'); assert.deepEqual((await as(omar, 'asks')).pals, ['ziad']); await no('a wrong setting', as(ziad, 'ask_open_to', ['x']), /bad_item/);
  await as(ziad, 'ask_block', ['omar', true]); assert.deepEqual((await as(ziad, 'asks')).got, []); assert.deepEqual((await as(ziad, 'asks')).blocks, ['omar']); assert.equal((await last(omar)).state, 'pass'); assert(!(await bell(ziad)).some(x => x[1] === 'omar' && x[0] === 0)); await no('blocked looks closed', ask(omar, 'ziad', 'key key'), /ask_closed/); await no('asking who I blocked', ask(ziad, 'omar', 'join'), /ask_blocked/); assert(!JSON.stringify(await as(omar, 'asks')).includes('block":'));
  await as(ziad, 'ask_block', ['omar', false]); assert.equal((await ask(omar, 'ziad', 'key join')).state, 'ok'); console.log('settings and blocks');
  // a name under review stays hidden
  await ask(odd1, 'nour', 'join'); r = (await as(nour, 'asks')).got.find(x => x.b === 'join'); assert.match(r.u, /^طالب \d+$/); assert(!JSON.stringify([await as(nour, 'asks'), await as(nour, 'notices')]).includes('odd1')); assert.equal((await as(nour, 'ask_answer', [r.id, 'key'])).state, 'ok'); await no('by the hidden name', ask(nour, 'odd1', 'join'), /no_student/);
  await as(boss, 'ask_send', ['nour', 'db1', 'xyzzy', null]); assert((await as(nour, 'asks')).got.some(x => x.b === 'xyzzy')); console.log('the admin is not reviewed');

  // not about a question of the site while an exam is open
  const ex = (await q("insert into app.exam_tries(user_id,exam_id,ends_at,counts,first,n) select $1, id, now() + interval '1 hour', true, true, 1 from app.exams limit 1 returning id", [hana])).length; if (ex) { await no('during an exam', ask(hana, 'ziad', 'join key', 'zz1'), /exam_open/); await a.query('delete from app.exam_tries where user_id=$1', [hana]); } else console.log('no exams loaded: skipped');

  // the nightly clean-up, deleted accounts, closed doors
  await a.query("update app.ask_texts set at = now() - interval '31 days' where state='no'"); await a.query("update app.asks set at = now() - interval '31 days' where state in ('no','gone')"); await a.query('select app.prune_notices()'); assert.equal((await q("select (select count(*) from app.ask_texts where state='no') + (select count(*) from app.asks where state in ('no','gone')) n"))[0].n, '0'); assert((await q('select count(*)::int n from app.asks'))[0].n > 0);
  await a.query('delete from auth.users where id=$1', [nour]); assert.equal((await q('select count(*)::int n from app.asks where $1 in (from_id,to_id)', [nour]))[0].n, 0); assert(!JSON.stringify(await as(ziad, 'asks')).includes('nour'));
  await no('anon', as(null, 'asks', [], 'anon'), /permission denied/); await no('no profile', as(null, 'asks'), /no_profile/);
  const c = await open(); await c.query('set role authenticated'); for (const t of ['asks', 'ask_texts', 'ask_words', 'ask_prefs', 'ask_blocks']) await no(t, c.query('select * from app.' + t), /permission denied/); await no('the review itself', c.query("select app.ask_check('x')"), /permission denied/); await c.end();
  console.log('ALL OK'); await a.query('delete from auth.users'); await a.query("delete from app.questions where id='zz1'"); await a.end();
})().catch(e => { console.error('FAILED', e); process.exit(1); });
