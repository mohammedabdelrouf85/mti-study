// A student forgot the password: the username and the recovery code set a new one.
// It is public by design (nobody is signed in), so the database limits how many tries one address gets, and a wrong name and
// a wrong code get the same answer.
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Content-Type": "application/json" };
const say = (error: string | null, status = 200) => new Response(JSON.stringify({ error }), { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return say("bad", 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return say("bad", 400); }
  const username = String(b?.username ?? "").trim().toLowerCase(), code = String(b?.code ?? ""), password = String(b?.password ?? "");
  if (!/^[a-z0-9_.]{3,20}$/.test(username)) return say("username");
  if (!/^[0-9A-Za-z -]{12,24}$/.test(code)) return say("code");
  if (password.length < 8 || password.length > 72) return say("password");
  const g = await db.rpc("reset_guard", { p_ip: (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() });
  if (g.error) return say("server", 500);
  if (!g.data) return say("slow");
  const c = await db.rpc("reset_check", { p_name: username, p_code: code });
  if (c.error) return say("server", 500);
  if (!c.data) return say("code");
  // the code stays good until the password really changed
  const r = await db.auth.admin.updateUserById(c.data, { password });
  if (r.error) return say(/password/i.test(r.error.message) ? "password" : "server");
  const d = await db.rpc("reset_done", { p_user: c.data }); if (d.error) { console.error(d.error.message); return say("server", 500); }
  return say(null);
});
