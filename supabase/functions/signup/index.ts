// Makes an account from a username. It is public by design (nobody is signed in yet), so it checks every field itself
// and the database limits how many tries one address gets.
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Content-Type": "application/json" };
const say = (error: string | null, status = 200) => new Response(JSON.stringify({ error }), { status, headers: cors });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return say("bad", 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return say("bad", 400); }
  const username = String(b?.username ?? "").trim().toLowerCase(), password = String(b?.password ?? ""), phone = String(b?.phone ?? "");
  if (!/^[a-z0-9_.]{3,20}$/.test(username)) return say("username");
  if (password.length < 8 || password.length > 72) return say("password");
  if (!/^01[0125][0-9]{8}$/.test(phone)) return say("phone");
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const g = await db.rpc("signup_guard", { p_ip: ip, p_username: username });
  if (g.error) return say("server", 500);
  if (g.data !== "ok") return say(g.data);
  const r = await db.auth.admin.createUser({ email: `${username}@users.invalid`, password, email_confirm: true, user_metadata: { username, phone } });
  if (r.error) return say(/registered|exists|Database/i.test(r.error.message) ? "taken" : /password/i.test(r.error.message) ? "password" : "server");
  return say(null);
});
