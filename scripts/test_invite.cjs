// The invite link and "how did you hear about us?": who counts as brought, what is kept, and who reads it.
// Local Postgres only: it deletes every account. Usage: PGHOST=.. PGPORT=.. PGDATABASE=.. node test_invite.cjs
const { Client } = require('pg'), assert = require('assert');
(async () => {
  const open = async () => { const c = new Client({ user: 'postgres' }); await c.connect(); return c; }, a = await open(); await a.query('delete from auth.users');
  const mk = async n => (await a.query('insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id', [n + '@users.invalid', { username: n, phone: '01012345678' }])).rows[0].id;
  const as = async (uid, f, x = [], role = 'authenticated') => { const c = await open(); try { await c.query('set role ' + role); await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid || '']); return (await c.query(`select public.${f}(${x.map((_, i) => '$' + (i + 1))}) v`, x)).rows[0].v; } finally { await c.end(); } };
  const no = async (n, p, re) => { let e; try { await p; } catch (x) { e = x; } assert(e && re.test(e.message), `${n}: ${e?.message}`); console.log('blocked:', n); };
  const [nour, ziad, old, adm] = [await mk('nour'), await mk('ziad'), await mk('old'), await mk('boss')]; await a.query("update app.profiles set role='admin' where id=$1", [adm]);
  await a.query("update app.profiles set created_at=now()-interval '3 days' where id=$1", [old]);
  const code = await as(nour, 'my_invite'); assert(/^[0-9a-f]{8}$/.test(code) && await as(nour, 'my_invite') === code); console.log('one code, always the same');
  await as(old, 'claim_invite', [code]); await as(nour, 'claim_invite', [code]); await as(ziad, 'claim_invite', ['ffffffff']);
  let v = await as(adm, 'admin_invites'); assert.deepEqual([v.invited, v.who], [0, []]); console.log('not an older account, not oneself, not a wrong code');
  await as(ziad, 'claim_invite', [code.toUpperCase()]); await as(ziad, 'claim_invite', [await as(old, 'my_invite')]);
  v = await as(adm, 'admin_invites'); assert.deepEqual([v.invited, v.who.map(w => [w.u, w.list.map(x => x.u)])], [1, [['nour', ['ziad']]]]); console.log('a new account counts, the first link wins');
  assert.equal(await as(ziad, 'source_ask'), true); await as(ziad, 'source_answer', ['skip']); assert.equal(await as(ziad, 'source_ask'), false); console.log('shown once');
  await as(ziad, 'source_answer', ['other', '  a poster  ']); await as(ziad, 'source_answer', ['skip']); await as(nour, 'source_answer', ['tiktok', 'ignored']); await as(old, 'source_answer', ['skip']); await as(adm, 'source_answer', ['friend']);
  v = await as(adm, 'admin_invites'); assert.deepEqual([v.sources, v.notes.map(x => [x.u, x.note])], [{ other: 1, tiktok: 1, skip: 1 }, [['ziad', 'a poster']]]); console.log('closing never removes an answer, admins are not counted');
  for (const x of [null, 'nope']) await no('source ' + x, as(nour, 'source_answer', [x]), /bad_source/);
  await no('student reads the list', as(nour, 'admin_invites'), /not_admin/);
  for (const [f, x] of [['my_invite', []], ['claim_invite', [code]], ['source_ask', []], ['source_answer', ['skip']], ['admin_invites', []]]) await no('anon ' + f, as(null, f, x, 'anon'), /permission denied/);
  { const c = await open(); await c.query('set role authenticated'); await no('the table', c.query('select * from app.arrivals'), /permission denied/); await c.end(); }
  assert((await a.query('select app.dump() v')).rows[0].v.arrivals.length === 4); console.log('in the backup');
  await a.query('delete from auth.users where id=$1', [nour]); v = await as(adm, 'admin_invites'); assert.equal(v.invited, 0); assert.equal((await a.query('select count(*)::int n from app.arrivals where user_id=$1 or invited_by=$1', [nour])).rows[0].n, 0); console.log('removed with the account, on both sides');
  await a.query('delete from auth.users'); await a.end(); console.log('ALL OK');
})().catch(e => { console.error('FAILED', e); process.exit(1); });
