// A copy of the whole database for the private repository mti-study-backup, taken by its GitHub workflow.
// Only that workflow may ask: GitHub signs a short-lived token that says which repository is running, so no password is kept anywhere.
// What leaves here is already encrypted for PUBLIC_KEY; the private key is with the site owner only, not on GitHub or Supabase.
import postgres from "npm:postgres@3.4.7";
import { Encrypter } from "npm:age-encryption@0.2.4";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@6.1.0";

const PUBLIC_KEY = "age18q05v5ur433wfnztxrwth3aw3lldxsa4uf704a7epxasgpe92fwsq9vpsn";
const ISSUER = "https://token.actions.githubusercontent.com", REPO = "mohammedabdelrouf85/mti-study-backup", OWNER_ID = "232239021";
const jwks = createRemoteJWKSet(new URL(ISSUER + "/.well-known/jwks"));
// the study material; every other table in "app" is taken as people's data, so a new table is never forgotten
const CONTENT = ["subjects", "cards", "questions", "card_links", "lessons", "q_slides", "exams", "top_questions"];
const SKIP = ["snapshots", "signup_tries", "codes", "pulse", "lesson_pics"]; // older copies, short-lived counters and codes, and the pictures, which have their own part
const ROWS = 5000, PICS = 80;

async function allowed(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
  if (!token) return false;
  try {
    const { payload: p } = await jwtVerify(token, jwks, { issuer: ISSUER, audience: "mti-study-backup", algorithms: ["RS256"] });
    return p.repository === REPO && p.repository_owner_id === OWNER_ID && p.ref === "refs/heads/main" && ["schedule", "workflow_dispatch"].includes(String(p.event_name));
  } catch { return false; }
}

async function seal(lines: string[]) {
  const zipped = new Uint8Array(await new Response(new Blob(lines).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  const e = new Encrypter(); e.addRecipient(PUBLIC_KEY);
  return await e.encrypt(zipped) as Uint8Array<ArrayBuffer>;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("bad", { status: 405 });
  if (!(await allowed(req))) return new Response("not allowed", { status: 401 });
  const url = new URL(req.url), part = url.searchParams.get("part");
  const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });
  try {
    if (part === "version") { // changes only when the material or its pictures change
      const [v] = await sql`select md5((select string_agg(key || ':' || version, ',' order by key) from app.subjects)
        || (select coalesce(string_agg(md5(x::text), '' order by id), '') from app.questions x) || (select coalesce(string_agg(md5(x::text), '' order by id), '') from app.cards x)
        || (select coalesce(string_agg(md5(x::text), '' order by id), '') from app.lessons x) || (select coalesce(string_agg(md5(x::text), '' order by id), '') from app.exams x)
        || (select coalesce(string_agg(md5(x::text), '' order by id), '') from app.top_questions x) || (select coalesce(string_agg(md5(x::text), '' order by card_id, q_id), '') from app.card_links x)
        || (select coalesce(string_agg(md5(x::text), '' order by q_id), '') from app.q_slides x)
        || (select coalesce(string_agg(id || md5(pic), '' order by id), '') from app.lesson_pics)) v`;
      return new Response(v.v);
    }
    if (part === "pics") {
      const rows = await sql`select id, to_jsonb(x)::text j from app.lesson_pics x where id > ${url.searchParams.get("after") ?? ""} order by id limit ${PICS}`;
      const lines = rows.map((r) => `{"t":"app.lesson_pics","rows":[${r.j}]}\n`); lines.push(JSON.stringify({ end: { "app.lesson_pics": rows.length } }) + "\n");
      return new Response(await seal(lines), { headers: rows.length === PICS ? { "x-next": encodeURIComponent(rows[rows.length - 1].id) } : {} });
    }
    if (part !== "people" && part !== "content") return new Response("bad", { status: 400 });
    // one read-only snapshot, so all the tables are from the same moment
    const lines = await sql.begin("isolation level repeatable read read only", async (tx) => {
      const own = (await tx`select c.relname n from pg_class c where c.relnamespace = 'app'::regnamespace and c.relkind = 'r' order by 1`).map((r) => r.n as string);
      const tables = part === "content" ? CONTENT.map((n) => "app." + n) : ["auth.users", "auth.identities", ...own.filter((n) => !CONTENT.includes(n) && !SKIP.includes(n)).map((n) => "app." + n)];
      const out: string[] = [], end: Record<string, number> = {};
      const [{ at }] = await tx`select now() at`; out.push(JSON.stringify({ at, part }) + "\n");
      // how each table is built: the live database can be a few hours ahead of the migrations in the repository
      const ddl = await tx`select 'app.' || quote_ident(c.relname) t, 'create table app.' || quote_ident(c.relname) || ' (' || concat_ws(', ',
          (select string_agg(quote_ident(a.attname) || ' ' || format_type(a.atttypid, a.atttypmod) || case a.attidentity when 'a' then ' generated always as identity' when 'd' then ' generated by default as identity' else '' end
            || case a.attgenerated when 's' then ' generated always as (' || pg_get_expr(d.adbin, d.adrelid) || ') stored' else coalesce(' default ' || pg_get_expr(d.adbin, d.adrelid), '') end || case when a.attnotnull then ' not null' else '' end, ', ' order by a.attnum)
            from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped),
          (select string_agg(pg_get_constraintdef(k.oid), ', ') from pg_constraint k where k.conrelid = c.oid and k.contype in ('p', 'u', 'c'))) || ')' sql
        from pg_class c where c.relnamespace = 'app'::regnamespace and c.relkind = 'r'`;
      out.push(JSON.stringify({ ddl: Object.fromEntries(ddl.map((d) => [d.t, d.sql])) }) + "\n");
      for (const t of tables) {
        end[t] = 0;
        // values only, with the column names once: a third of the size, which keeps a big copy inside the time a function gets
        const cols = (await tx`select attname n from pg_attribute where attrelid = ${t}::regclass and attnum > 0 and not attisdropped and attgenerated = '' order by attnum`).map((r) => r.n as string);
        const list = tx.unsafe(cols.map((c) => `"${c.replaceAll('"', '""')}"`).join(","));
        for await (const rows of tx`select json_build_array(${list})::text j from ${tx(t)}`.cursor(ROWS)) {
          if (rows.length) { out.push(`{"t":"${t}","cols":${JSON.stringify(cols)},"rows":[${rows.map((r) => r.j).join(",")}]}\n`); end[t] += rows.length; }
        }
      }
      out.push(JSON.stringify({ end }) + "\n"); // the restore refuses a file without this line
      return out;
    });
    return new Response(await seal(lines));
  } catch (e) {
    console.error(String(e).slice(0, 300)); return new Response("failed", { status: 500 });
  } finally { await sql.end({ timeout: 2 }); }
});
