// The English lines: only for signed-in students, only by a whole Arabic line, never as a list.
// Local Postgres only. Usage: PGHOST=.. PGPORT=.. node test_english.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres', database: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const uid = (await a.query("insert into auth.users(email,raw_user_meta_data) values('nour@users.invalid','{\"username\":\"nour\",\"phone\":\"01012345678\",\"gender\":\"f\"}') returning id")).rows[0].id; await a.query("update app.profiles set name_state='ok'");
  const ask = async (id, q, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [id || '']); return (await c.query(q, x)).rows[0]?.v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const one = 'جملة تجربة للاختبار.', f = 'select public.english($1) v';
  await a.query("insert into app.english values (md5($1)::uuid,'A test line.') on conflict (h) do update set en=excluded.en", [one]);
  assert.deepStrictEqual(await ask(uid, f, [[one, one, null, 'جملة تانية', 'جملة تجربة']]), { [one]: 'A test line.' }); assert.deepStrictEqual(await ask(uid, f, [[]]), {}); console.log('a whole line gets its English, nothing else does');
  await no('more than 400', ask(uid, f, [Array(401).fill(one)]), /too_many/); await no('anon', ask(null, f, [[one]], 'anon'), /permission denied/); await no('no profile', ask('00000000-0000-0000-0000-000000000009', f, [[one]]), /./);
  await no('reading the table', ask(uid, 'select en v from app.english'), /permission denied/);
  const add = 'select public.admin_english($1) v', row = JSON.stringify([{ h: '00000000-0000-0000-0000-000000000001', en: 'x' }]);
  await no('student adds lines', ask(uid, add, [row]), /not_admin/); await no('anon adds lines', ask(null, add, [row], 'anon'), /permission denied/); await a.query("update app.profiles set role='admin' where id=$1", [uid]); assert(await ask(uid, add, [row]) >= 2); console.log('an admin adds them');
  await a.query("delete from app.english where h='00000000-0000-0000-0000-000000000001'"); await a.query('delete from app.english where h=md5($1)::uuid', [one]); await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error(e); process.exit(1); });
