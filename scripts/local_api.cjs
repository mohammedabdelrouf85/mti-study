// A small stand-in for the Supabase addresses, on top of the local Postgres. For browser tests on this computer only.
const http = require('http'), { Pool } = require('pg'), db = new Pool({ user: 'postgres', database: 'postgres' }), PORT = 54321, G = { id: '' };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), token = u => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, exp: 4e9, role: 'authenticated' })}.x`, who = h => { try { return JSON.parse(Buffer.from(h.split('.')[1], 'base64url')).sub; } catch { return ''; } };
const user = async (w, v) => { const u = (await db.query(`select u.id, u.email, exists(select 1 from auth.identities i where i.user_id=u.id) g from auth.users u where ${w}`, [v])).rows[0]; return u && { id: u.id, email: u.email, aud: 'authenticated', app_metadata: { providers: [u.g ? 'google' : 'email'] }, user_metadata: {} }; };
const session = u => ({ access_token: token(u), token_type: 'bearer', expires_in: 9e5, expires_at: 4e9, refresh_token: 'r' + u.id, user: u });
http.createServer(async (q, r) => {
  let b = ''; for await (const x of q) b += x; const u = new URL(q.url, 'http://x'), p = u.pathname, say = (o, s = 200) => { r.writeHead(s, { 'content-type': 'application/json', 'content-encoding': 'gzip', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,DELETE', 'access-control-max-age': '3600' }); r.end(require('zlib').gzipSync(JSON.stringify(o ?? null))); };
  if (q.method === 'OPTIONS') return say({}); try { b = JSON.parse(b || '{}'); } catch { b = {}; } const me = who(q.headers.authorization || '');
  try {
    if (p === '/auth/v1/settings') return say({ external: { google: true } });
    if (p === '/auth/v1/user' && q.method === 'PUT') { if (!me) return say({ code: 403, msg: 'none' }, 403); const s = await db.query('update auth.users set pw=$2 where id=$1 and pw is distinct from $2', [me, b.password]); return s.rowCount ? say(await user('u.id=$1', me)) : say({ code: 422, error_code: 'same_password', msg: 'same' }, 422); }
    if (p === '/auth/v1/user') { const x = me && await user('u.id=$1', me); return x ? say(x) : say({ code: 403, msg: 'none' }, 403); }
    if (p === '/auth/v1/logout') return say({});
    if (p === '/auth/v1/authorize') { const id = (await db.query("insert into auth.users(email) values($1) returning id", [`g${Date.now()}@gmail.com`])).rows[0].id; await db.query("insert into auth.identities values($1,'google')", [id]); G.id = id; r.writeHead(302, { location: u.searchParams.get('redirect_to') + '?code=abc' }); return r.end(); }
    if (p === '/auth/v1/token') { const t = u.searchParams.get('grant_type'), x = t === 'pkce' ? await user('u.id=$1', G.id) : t === 'refresh_token' ? await user('u.id=$1', b.refresh_token.slice(1)) : (await db.query('select 1 from auth.users where email=$1 and pw=$2', [b.email, b.password])).rowCount ? await user('u.email=$1', b.email) : null; return x ? say(session(x)) : say({ code: 400, msg: 'wrong' }, 400); }
    if (p === '/functions/v1/signup') {   // the review is played here: "bad" in a name is refused, "odd" waits for the admin
      const n = b.username, seen = (await db.query('select public.name_seen($1) v', [n])).rows[0].v, ok = seen ?? (/bad/.test(n) ? false : /odd/.test(n) ? null : true); if (ok === false && b.action !== 'rename') return say({ error: 'name' }); let id = me;
      if (b.action === 'rename') { const o = (await db.query('select public.name_ask($1,$2,$3) v', [me, n, ok])).rows[0].v; return say(o === 'ok' || o === 'wait' ? { error: null, wait: o === 'wait' } : { error: o }); }
      if (b.action === 'finish') { const c = await db.connect(); try { await c.query('begin'); await c.query("select set_config('request.jwt.claim.sub',$1,true)", [me]); const v = (await c.query('select public.finish_profile($1,$2) v', [n, b.phone])).rows[0].v; await c.query('commit'); if (v !== 'ok') return say({ error: v }); } finally { c.release(); } }
      else try { id = (await db.query('insert into auth.users(email,pw,raw_user_meta_data) values($1,$2,$3) returning id', [n + '@users.invalid', b.password, { username: n, phone: b.phone }])).rows[0].id; } catch { return say({ error: 'taken' }); }
      await db.query('select public.name_reviewed($1,$2,$3)', [id, n, ok]); return say({ error: null });
    }
    if (p === '/functions/v1/reset') {
      const id = (await db.query('select public.reset_check($1,$2) v', [b.username, b.code])).rows[0].v; if (!id) return say({ error: 'code' });
      await db.query('update auth.users set pw=$2 where id=$1', [id, b.password]); await db.query('select public.reset_done($1)', [id]); return say({ error: null });
    }
    if (p === '/functions/v1/grade') { const s = (await db.query('select public.essay_begin($1,$2) v', [me, b.id])).rows[0].v; if (s.error) return say(s); await new Promise(k => setTimeout(k, 700)); const n = process.env.GRADE || 'done'; await db.query('select public.essay_end($1,$2,$3,$4)', [s.try, n, 8, { points: [{ p: 'Partial dependency: Student_ID → Student_Name', w: 'كتبتها صح ووضحت السبب.', g: 2 }, { p: 'جداول 2NF مع PK وFK', w: 'كتبت الجداول بس نسيت FK في ENROLLMENT.', g: 1 }], mistakes: ['كتبت Grade كـ partial dependency، والصح إنه full.'], text: 'Student_ID -> Student_Name\nSTUDENT(Student_ID, Student_Name)', advice: 'راجع الفرق بين partial وfull dependency.' }]); return say({ error: n === 'done' ? null : 'essay_unread' }); }
    if (p.startsWith('/rest/v1/rpc/')) {
      const c = await db.connect(), k = Object.keys(b);
      try { await c.query('begin'); await c.query(`set local role ${me ? 'authenticated' : 'anon'}`); await c.query("select set_config('request.jwt.claim.sub',$1,true)", [me]); const x = await c.query(`select public.${p.slice(13).replace(/\W/g, '')}(${k.map((n, i) => `${n.replace(/\W/g, '')} => $${i + 1}`)}) v`, k.map(n => n === 'p_calls' ? JSON.stringify(b[n]) : b[n])); await c.query('commit'); return say(x.rows[0].v); }
      catch (e) { await c.query('rollback'); return say({ code: e.code, message: e.message }, 400); } finally { c.release(); }
    }
    say({ message: 'no' }, 404);
  } catch (e) { console.error(p, e.message); say({ message: 'server' }, 500); }
}).listen(PORT, '127.0.0.1', () => console.log('ready'));
