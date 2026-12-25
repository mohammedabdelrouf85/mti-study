// Reports, messages to the admin and the rating: who sees what, and what is refused.
// Local Postgres only, with the content and the explanations of db1 loaded. Usage: PGHOST=.. PGPORT=.. node test_support.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query("delete from auth.users where email like 'z\\_%'"); await a.query('delete from app.tickets');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id, one = async (q, x = []) => Object.values((await a.query(q, x)).rows[0] || {})[0];
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [adm, nour, sara] = [await mk('z_boss'), await mk('z_nour'), await mk('z_sara')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  const bell = async (u, k) => (await as(u, 'notices')).list.filter(x => x.kind === k), read = async u => { const l = (await as(u, 'notices')).list; if (l.length) await as(u, 'notices_seen', [l[0].id]); };
  const q = await one("select id from app.questions where subject='db1' order by ord limit 1"), top = await one("select id from app.top_questions where subject='db1' limit 1"), card = await one("select id from app.cards where subject='db1' limit 1"), pic = await one("select data->'pages'->0->>'pic' from app.lessons where subject='db1' limit 1"), essay = await one("select id from app.essays where subject='db1' limit 1"), exam = await one("select id from app.exams where subject='db1' and kind='full' order by n limit 1");

  // reports: every kind finds its thing, and nothing of the answer comes back to the student
  let s = await as(nour, 'ticket_send', ['q', q, 'answer', ' الإجابة المفروض B \n']); assert.deepEqual(s, { refs: ['q:' + q], wait: null });
  for (const [k, r] of [['card', card], ['slide', pic], ['essay', essay], ['written', exam + ':0']]) await as(nour, 'ticket_send', [k, r, 'text', '']);
  let l = (await as(nour, 'my_support')).list; assert(l.every(x => x.title && x.subject === 'db1' && x.state === 'wait')); assert(l.find(x => x.kind === 'q').msgs[0].body === 'الإجابة المفروض B');
  const why = await one('select why from app.questions where id=$1', [q]); assert(!JSON.stringify(l).includes(why.split('\n')[0]) && !/"(ans|why_|d)":/.test(JSON.stringify(l)), 'an answer reached the student');
  const w = await one("select e.written->0->'q'->>0 from app.exams e where id=$1", [exam]); assert(l.some(x => x.kind === 'essay' && w.startsWith(x.title.slice(0, 60)))); assert(await one('select count(*)::int from app.essays where id = any($1)', [l.filter(x => x.kind === 'essay').map(x => x.ref)]) >= 1);
  await as(nour, 'ticket_send', ['q', q, 'text', '']); l = (await as(nour, 'my_support')).list; assert(l.filter(x => x.kind === 'q').length === 1 && l.find(x => x.kind === 'q').msgs.length === 2); console.log('reports: all kinds, one place for each thing');
  assert.deepEqual((await as(sara, 'my_support')), { list: [], feedback: null }); assert.deepEqual((await as(sara, 'home_state')).support, { refs: [], wait: null });

  // a top question that this student never met
  await no('unseen top question', as(nour, 'ticket_send', ['q', top, 'answer', '']), /bad_item/); await no('question that does not exist', as(nour, 'ticket_send', ['q', 'zzz', 'answer', '']), /bad_item/);
  // slides of a closed subject
  await a.query("begin"); await a.query("create temp table was as select * from app.lesson_open where subject='db1'"); await a.query("delete from app.lesson_open where subject='db1'"); await a.query('commit');
  await no('slide of a closed subject', as(sara, 'ticket_send', ['slide', pic, 'text', '']), /bad_item/); await a.query('insert into app.lesson_open select * from was');

  // the admin
  await as(sara, 'ticket_send', ['q', q, 'answer', '']); const waiting = await one("select count(*)::int from app.tickets where state='wait'"); assert((await as(adm, 'home_state')).support.wait === waiting);
  let b = await bell(adm, 'ticket'); assert(b.length === 1 && b[0].n === waiting, 'the bell rings once for all'); await read(adm); await as(sara, 'ticket_send', ['support', null, 'site', 'الموقع بيقفل']); b = await bell(adm, 'ticket'); assert(b.length === 2 && b[0].n === waiting + 1); assert((await as(adm, 'bell')).n === 1);
  let t = await as(adm, 'admin_tickets'); const mine = t.find(x => x.u === 'z_nour' && x.kind === 'q'), hers = t.find(x => x.u === 'z_sara' && x.kind === 'q'), help = t.find(x => x.kind === 'support'); assert(mine.solved === null);
  const it = await as(adm, 'admin_ticket_item', [mine.id]); assert(it.why === why && it.d.o.length); for (const x of t.filter(x => x.kind !== 'support')) assert((await as(adm, 'admin_ticket_item', [x.id])).d, x.kind); assert(await as(adm, 'admin_ticket_item', [help.id]) === null);
  assert(await as(adm, 'admin_reply', [mine.id, 'اتصلحت', true]) === 2); for (const u of [nour, sara]) { const r = await bell(u, 'reply'); assert(r.length === 1 && r[0].body === 'اتصلحت' && r[0].title === 'report'); }
  t = await as(adm, 'admin_tickets'); assert(t.find(x => x.id === hers.id).state === 'done' && t.find(x => x.id === help.id).state === 'wait'); assert(t.findIndex(x => x.state === 'done') > t.findLastIndex(x => x.state === 'wait')); assert(!(await as(nour, 'home_state')).support.refs.includes('q:' + q));
  await as(sara, 'ticket_say', [help.id, 'لسه']); await as(sara, 'ticket_say', [hers.id, 'لا، راجعها تاني']); assert((await as(adm, 'admin_tickets')).find(x => x.id === hers.id).state === 'wait');
  const n0 = (await bell(sara, 'reply')).length; assert(await as(adm, 'admin_reply', [hers.id, ' ', false]) === 1); assert((await bell(sara, 'reply')).length === n0, 'closing without a word sent a notice');
  for (const x of (await as(adm, 'admin_tickets')).filter(x => x.state === 'wait')) await as(adm, 'admin_reply', [x.id, 'تمام', false]); assert(!(await bell(adm, 'ticket')).length, 'the bell stays after everything was answered'); console.log('admin: list, the thing itself, one answer for all, close');

  // rating
  await as(nour, 'feedback_send', [4, ['slow', 'few', 'slow'], 'الموقع جميل بس بطيء، والأسئلة قليلة.']); await as(sara, 'feedback_send', [1, ['slow'], '']); await as(adm, 'feedback_send', [5, ['l_all'], 'حلو']);
  let f = await as(adm, 'admin_feedback'); assert(f.n === 2 && +f.avg === 2.5 && f.list.length === 3); assert.deepEqual(f.stars, [1, 0, 0, 1, 0]); assert.deepEqual(f.tags, [['slow', 2], ['few', 1]]);
  await as(sara, 'feedback_send', [5, ['l_look'], '']); f = await as(adm, 'admin_feedback'); assert(f.n === 2 && +f.avg === 4.5); assert((await as(sara, 'my_support')).feedback.stars === 5); console.log('rating: real average of students, can be changed');

  // refused
  const T = /bad_ticket/, F = /bad_feedback/;
  for (const [n, x, re] of [['no reason', ['q', q, null, ''], T], ['other without words', ['q', q, 'other', ' '], T], ['reason of the other kind', ['q', q, 'site', 'x'], T], ['long', ['q', q, 'text', 'x'.repeat(1001)], T], ['empty message', ['support', null, 'site', '\n'], T], ['no kind', [null, q, 'text', ''], T], ['made-up kind', ['zzz', q, 'text', ''], /bad_item/], ['no ref', ['q', null, 'text', ''], /bad_item/], ['written, bad place', ['written', exam + ':99', 'text', ''], /bad_item/], ['written, injected', ['written', "x':0", 'text', ''], /bad_item/]]) await no(n, as(nour, 'ticket_send', x), re);
  for (const [n, x] of [['0 stars', [0, [], '']], ['6 stars', [6, [], '']], ['null stars', [null, [], '']], ['made-up tag', [3, ['x'], '']], ['tag of 5 stars on 2', [2, ['l_all'], '']], ['long', [3, [], 'x'.repeat(1001)]]]) await no('rating: ' + n, as(nour, 'feedback_send', x), F); await as(nour, 'feedback_send', [3, null, null]);
  await no('writing in the place of someone else', as(nour, 'ticket_say', [help.id, 'x']), /bad_item/); await no('empty follow-up', as(sara, 'ticket_say', [help.id, ' ']), T);
  for (const [f, x] of [['admin_tickets', []], ['admin_ticket_item', [mine.id]], ['admin_reply', [mine.id, 'x', true]], ['admin_feedback', []]]) { await no('student: ' + f, as(nour, f, x), /not_admin/); await no('anon: ' + f, as(null, f, x, 'anon'), /permission denied/); }
  for (const [f, x] of [['ticket_send', ['support', null, 'site', 'x']], ['ticket_say', [help.id, 'x']], ['my_support', []], ['feedback_send', [5, [], '']]]) { await no('anon: ' + f, as(null, f, x, 'anon'), /permission denied/); await no('no account: ' + f, as(null, f, x), /no_profile/); }
  for (const s of ['select * from app.tickets', 'select * from app.ticket_msgs', 'select * from app.feedback', "insert into app.ticket_msgs(ticket_id,by_admin,body) values(1,true,'x')", 'select app.ticket_bell()']) await no(s, (async () => { const c = await open(); try { await c.query('set role authenticated'); await c.query(s); } finally { await c.end(); } })(), /permission denied/);
  const sent = await one('select count(*)::int from app.ticket_msgs m join app.tickets t on t.id=m.ticket_id where t.user_id=$1 and not by_admin', [nour]); for (let i = sent; i < 40; i++) await as(nour, 'ticket_send', ['support', null, 'other', 'x' + i]); await no('message 41 in a day', as(nour, 'ticket_send', ['support', null, 'other', 'x']), /ticket_limit/); await no('follow-up 41 in a day', as(nour, 'ticket_say', [mine.id, 'x']), /ticket_limit/);

  await as(nour, 'delete_me'); assert(!(await one('select count(*)::int from app.tickets where user_id=$1', [nour])) && !(await one('select count(*)::int from app.feedback where user_id=$1', [nour]))); assert(!(await bell(adm, 'ticket')).length, 'the bell stays after the account is gone');
  for (const k of ['tickets', 'ticket_msgs', 'feedback']) assert(await one('select app.dump() ? $1', [k])); await a.query("delete from auth.users where email like 'z\\_%'"); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
