// Makes the exams of a subject for admin_import. Usage: node scripts/exams.cjs <subject> [kit.json] [top.txt]
// Full exam n takes the next most expected questions of every topic, so exam 1 is the most expected one.
const fs = require('fs'), crypto = require('crypto'), [, , sub, kit, top] = process.argv, D = JSON.parse(fs.readFileSync(`supabase/seed/${sub}.json`, 'utf8'));
const EXAMS = 10, SIZE = 40, WRITTEN = 4, topics = Object.keys(D.extra.topics), by = t => D.questions.filter(q => q.topic === t).sort((a, b) => a.imp - b.imp || a.ord - b.ord);
const words = q => new Set((q.data.q + ' ' + (q.data.code || '') + ' ' + q.data.o[q.ans]).toLowerCase().match(/[a-z0-9_α-ω]{2,}/g) || []), W = new Map(D.questions.map(q => [q.id, words(q)]));
const near = (a, b) => { const x = W.get(a.id), y = W.get(b.id); let n = 0; x.forEach(w => y.has(w) && n++); return n / Math.min(x.size, y.size) > .65; };   // one question must not give away another
// the weight of a topic is its share of the most expected questions
const weight = Object.fromEntries(topics.map(t => [t, by(t).reduce((n, q) => n + [0, 3, 1, .3][q.imp], 0)])), all = Object.values(weight).reduce((a, b) => a + b);
const quota = Object.fromEntries(topics.map(t => [t, Math.max(1, Math.floor(SIZE * weight[t] / all))]));
for (let left = SIZE - Object.values(quota).reduce((a, b) => a + b); left; left -= Math.sign(left)) { const s = topics.filter(t => left > 0 || quota[t] > 1).sort((a, b) => (SIZE * weight[b] / all - quota[b]) - (SIZE * weight[a] / all - quota[a])); quota[left > 0 ? s[0] : s.at(-1)] += Math.sign(left); }
const used = new Set(), papers = Array.from({ length: EXAMS }, () => { const p = []; const take = (t, n) => { for (const q of by(t)) { if (!n) break; if (used.has(q.id) || p.some(x => near(x, q))) continue; used.add(q.id); p.push(q); n--; } return n; };
  let miss = topics.reduce((n, t) => n + take(t, quota[t]), 0); for (const t of [...topics].sort((a, b) => weight[b] - weight[a])) miss = take(t, miss); if (miss) throw new Error('not enough questions'); return p; });
let written;
if (kit) {   // Database: the exercises of the study kit, one of each kind in every paper
  const K = JSON.parse(fs.readFileSync(kit, 'utf8')), of = (...k) => k.flatMap(x => K.code.find(c => c.k === x).x.map((e, i) => [e, i])).sort((a, b) => a[0].m - b[0].m || a[1] - b[1]).map(e => e[0]), kinds = [of('nz'), of('er', 'ra'), of('ag', 'jn', 'sb', 's1'), of('ct', 'in', 'up', 'dl')];
  written = papers.map((_, n) => kinds.map(k => { const e = k[n]; return { q: e.q.map(x => x.replace(' Type the letters.', '').replace('Same R and F.', 'R = (A, B, C, G, H, I), F = {A → B, A → C, CG → H, CG → I, B → H}.').replace('نفس R وF. ', '')), s: e.s, ...(D.extra.tables?.[e.db] ? { db: e.db } : {}) }; }));
} else {
  const pool = D.cards.filter(c => c.data.a[0].length >= 3).sort((a, b) => a.imp - b.imp || a.ord - b.ord), gone = new Set();
  written = papers.map(() => { const p = []; for (const same of [false, true]) for (const c of pool) { if (p.length === WRITTEN) break; if (gone.has(c.id) || !same && p.some(x => x.topic === c.topic)) continue; gone.add(c.id); p.push(c); } if (p.length < WRITTEN) throw new Error('not enough written questions'); return p.map(c => ({ q: c.data.q, a: c.data.a })); });
}
const out = { subject: sub, exams: papers.map((p, i) => ({ kind: 'full', n: i + 1, secs: 75 * 60, q_ids: p.map(q => q.id), written: written[i] })), top: [] };
if (top) {
  const sets = {}; let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  fs.readFileSync(top, 'utf8').trim().split('\n').forEach((l, i) => { const p = l.split('|'); if (p.length !== 7 || new Set(p.slice(2, 6)).size !== 4) throw new Error(`top question ${i + 1}: ${p.length} parts`);
    const [t, n] = p[0].split(' '), [q, ...code] = p[1].split('~'), o = [0, 1, 2, 3].map(x => [rnd(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]), id = `${sub}_t${crypto.createHash('sha1').update(p[1]).digest('hex').slice(0, 8)}`;
    if (!D.extra.topics[t]) throw new Error('topic ' + t);
    out.top.push({ id, topic: t, data: { q, ...(code.length ? { code: code.join('\n') } : {}), o: o.map(x => p[2 + x]) }, ans: o.indexOf(0), why: p[6] }); (sets[n] ??= []).push(id); });
  Object.entries(sets).forEach(([n, ids]) => { if (ids.length !== 10) throw new Error(`top exam ${n} has ${ids.length}`); out.exams.push({ kind: 'top', n: +n, secs: ['fin', 'cost', 'prog'].includes(sub) ? 150 : 90, q_ids: ids, written: [] }); });
}
fs.writeFileSync(`supabase/seed/${sub}.exams.json`, JSON.stringify(out)); console.log(sub, JSON.stringify(quota), out.exams.length, 'exams,', used.size, 'questions, imp by exam', papers.map(p => p.reduce((n, q) => n + q.imp, 0) / SIZE).join(' '), 'top', out.top.length);
