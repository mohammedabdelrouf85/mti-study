const AR = /[\u0600-\u06ff]/;
// Text marks of the study kit: ^bold^, `code`, [[block]], and English runs inside Arabic.
// In code, [name] at the start or after ( or a comma is an underlined key; a[4] and 2 × [3 + 1] keep their brackets.
// Everything is escaped before any tag is added.
export const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LAT = /[A-Za-z0-9σΠπ⋈∪∩ρα-ω(){}\[\]<>=≤≥≠%_'"“”+*\/.,:;→←⇒∧∨¬×@#$&|!^’–\- ]+/g;
const lone = s => { let d = 0, m = 0; for (const c of s) { if ("({[".includes(c)) d++; else if (")}]".includes(c)) { d--; m = Math.min(m, d); } } return [m < 0, d - m > 0]; };
export const iso = (t, en) => en || !AR.test(t) ? esc(t) : t.replace(LAT, run => {   // keep English runs left-to-right inside Arabic
  let a = /^\s*\d+\s*[:;,.]\s+(?=[A-Za-z(])/.exec(run)?.[0].length || 0, b = run.length;   // “شابتر 4: ID” is two pieces
  for (;;) {
    while (a < b && " .,:;-–".includes(run[a])) a++;
    while (b > a && " .,:;-–".includes(run[b - 1])) b--;
    const [cl, op] = lone(run.slice(a, b));
    if (cl && ")]}".includes(run[b - 1])) { b--; continue; }
    if (op && "([{".includes(run[a])) { a++; continue; }
    if (cl) { b = run.lastIndexOf(")", b - 1); if (b > a) continue; b = a; }
    if (op) { a = run.indexOf("(", a) + 1; if (a > 0 && a < b) continue; a = b; }
    break;
  }
  const x = run.slice(a, b);
  return a < b && /[A-Za-zσΠπα-ω=<>→⋈%]|\d\D/.test(x) ? esc(run.slice(0, a)) + `<bdi dir="ltr"${x.length < 19 && /[→=]/.test(x) ? ' class="nw"' : ""}>${esc(x)}</bdi>` + esc(run.slice(b)) : esc(run);
});
const marks = (t, en) => t.split(/(`[^`]+`|\^[^^]+\^)/).map(p => p[0] === "`" && p.length > 1 ? `<bdi class="t" dir="ltr">${esc(p.slice(1, -1)).replace(/(^|[(,] ?)\[(\w+(?:, ?\w+)*)\]/g, "$1<u>$2</u>")}</bdi>` : p[0] === "^" && p.length > 1 ? `<b>${iso(p.slice(1, -1), en)}</b>` : iso(p, en)).join("").replace(/&lt;(\/?sub)&gt;/g, "<$1>");
export const fmt = (t, en) => t.split(/(\[\[[\s\S]+?\]\])/).map(p => p.startsWith("[[") && p.endsWith("]]") ? `<pre>${esc(p.slice(2, -2).replace(/⏎/g, "\n"))}</pre>`   : marks(p, en)).join("");
export const body = (a, en) => {
  let out = "", ul = false;
  for (const l of a) {
    const li = l.startsWith("- ");
    if (li !== ul) out += li ? "<ul>" : "</ul>";
    ul = li; out += li ? `<li>${fmt(l.slice(2), en)}</li>` : `<div class="p">${fmt(l, en)}</div>`;
  }
  return out + (ul ? "</ul>" : "");
};
