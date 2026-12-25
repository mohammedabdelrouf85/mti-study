// Explanations stay with the admins until a subject is opened: the list, the texts and the pictures.
// Local Postgres only. Usage: PGHOST=.. PGPORT=.. node test_lessons.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users; delete from app.lessons; delete from app.lesson_pics; delete from app.lesson_open');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const run = async (uid, sql, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); const r = await c.query(sql, x); return r.rows[0] && Object.values(r.rows[0])[0]; } finally { await c.end(); } };
  const as = (uid, f, x = [], role) => run(uid, `select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x, role);
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); return e.message; };
  const [u, adm] = [await mk('nour'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  const pic = Buffer.alloc(5000, 7), b64 = pic.toString('base64'), page = p => ({ pic: p, t: 'x', src: ['f', 1], tr: ['a'], ex: ['b', 'c'], tip: [], size: [4, 3], v: '1' }), L = { id: 'db1_one', ord: 0, imp: 1, topic: 'nf', data: { title: ['One', 'واحد'], pages: [page('db1_np-1')] } };
  await no('student loads', as(u, 'admin_lessons', [{ subject: 'db1', lessons: [L] }]), /not_admin/); await no('lesson without its picture', as(adm, 'admin_lessons', [{ subject: 'db1', lessons: [L] }]), /no_picture: db1_np-1/);
  assert((await a.query('select count(*)::int n from app.lessons')).rows[0].n === 0);
  await as(adm, 'admin_lessons', [{ subject: 'db1', pics: [{ id: 'db1_np-1', b64 }] }]); assert.deepEqual(await as(adm, 'admin_lessons', [{ subject: 'db1', lessons: [L] }]), { lessons: 1, pics: 1 });
  await no('not a picture', as(adm, 'admin_lessons', [{ subject: 'db1', pics: [{ id: 'x1', b64: 'AAAA' }] }]), /check/); await no('no such subject', as(adm, 'admin_lessons', [{ subject: 'zz' }]), /bad_subject/);
  const l = await as(adm, 'lesson_list', ['db1']); assert(l.open === false && l.list.length === 1 && l.list[0].n === 1 && !('pages' in l.list[0])); assert((await as(adm, 'lesson', ['db1_one'])).pages.length === 1); assert(Buffer.from(await as(adm, 'lesson_pic', ['db1_np-1']), 'base64').equals(pic)); console.log('the admin reads all of it');
  const say = [];
  for (const [f, x] of [['lesson_list', 'db1'], ['lesson', 'db1_one'], ['lesson_pic', 'db1_np-1'], ['lesson', 'db1_none'], ['lesson_pic', 'db1_none'], ['lesson_list', 'zz'], ['lesson_list', null]]) { say.push(await no(`student ${f} ${x}`, as(u, f, [x]), /no_lesson/)); await no(`visitor ${f} ${x}`, as(null, f, [x], 'anon'), /permission denied/); await no(`no account ${f} ${x}`, as(null, f, [x]), /no_profile/); }
  assert(new Set(say).size === 1, 'a closed lesson looks different from a missing one');
  for (const t of ['lessons', 'lesson_pics', 'lesson_open']) { await no('read app.' + t, run(u, 'select * from app.' + t), /permission denied/); await no('open it by hand ' + t, run(u, `delete from app.${t}`), /permission denied/); }
  await no('student asks the rule', run(u, "select app.may_read_lessons('db1')"), /permission denied/);
  await a.query("insert into app.lesson_open(subject) values('db1')"); const o = await as(u, 'lesson_list', ['db1']); assert(o.open && o.list.length === 1 && (await as(u, 'lesson', ['db1_one'])).title[0] === 'One' && (await as(u, 'lesson_pic', ['db1_np-1'])).length > 100); await no('another subject is still closed', as(u, 'lesson_list', ['isa']), /no_lesson/); console.log('opened for one subject, students read it');
  await a.query('delete from app.lesson_open'); await no('closed again', as(u, 'lesson', ['db1_one']), /no_lesson/); assert((await as(adm, 'admin_lessons', [{ subject: 'db1', drop: ['db1_one'] }])).lessons === 0);
  await a.query('delete from auth.users; delete from app.lesson_pics'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
