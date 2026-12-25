// Usage: python3 -I scripts/content.py kit.json all.json content/*.txt, then this script on all.json.
// Turns the ready study kit into one file for admin_import. Usage: node seed.js data.json out.json
const fs = require('fs'), [, , src, out] = process.argv, D = JSON.parse(fs.readFileSync(src, 'utf8'));
const TOPICS = { rev: 'مراجعة أوامر SQL', nf: 'Normalization', er: 'ER diagrams', sql: 'SQL', rm: 'Relational model', in: 'مقدمة', ix: 'Indexing', qp: 'Query processing', st: 'Physical storage', ds: 'Data storage structures', ts: 'SQL Server وT-SQL' };
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };
const byImp = a => a.map((x, i) => [x, i]).sort((p, q) => p[0].m - q[0].m || p[1] - q[1]).map(p => p[0]);
const cards = byImp(D.cards), qs = byImp(D.qs);
const cardRows = cards.map((c, i) => { const { id, m, t, ...d } = c; return { id, ord: i, imp: m, topic: t, data: d }; });
// added questions are shuffled last, so the options of older ones never move
const mixed = new Map([...qs.filter(q => !q.id.startsWith('bk')), ...qs.filter(q => q.id.startsWith('bk'))].map(q => [q.id, shuffle([0, 1, 2, 3])]));
const qRows = qs.map((q, i) => { const { id, m, t, e, o, ...d } = q, p = mixed.get(id);
  return { id, ord: i, imp: m, topic: t, data: { ...d, o: p.map(k => o[k]) }, ans: p.indexOf(0), why: e || '' }; });
// questions that check a card: same topic, closest wording, same slide counts for more
const stop = new Set('the a an of to in is are and or for with does do what which how by on it its as be that this from if you can when one each has have not at'.split(' '));
const words = s => s.toLowerCase().replace(/[\^`\[\]⏎]/g, ' ').match(/[a-z_0-9α-ω⋈σπ→]+/g)?.filter(w => !stop.has(w)).map(w => w.replace(/(ies)$/, 'y').replace(/s$/, '')) || [];
const cw = D.cards.map(c => new Set(words(c.q[0] + ' ' + c.q[0] + ' ' + c.a[0].join(' ')))), qw = D.qs.map(q => new Set(words(q.q + ' ' + (q.code || '') + ' ' + q.o[0])));
const df = {}; [...cw, ...qw].forEach(s => s.forEach(w => df[w] = (df[w] || 0) + 1));
const N = cw.length + qw.length, idf = w => Math.log(N / df[w]), norm = s => Math.sqrt([...s].reduce((n, w) => n + idf(w) ** 2, 0)) || 1;
const slides = s => { const r = new Set(); for (const m of String(s || '').matchAll(/(\d+)(?:-(\d+))?/g)) for (let i = +m[1]; i <= +(m[2] || m[1]) && i < +m[1] + 30; i++) r.add(i); return r; };
const links = [], low = [], own = new Map(D.own || []);
D.cards.forEach((c, i) => {
  const cs = slides(c.sl);
  const best = D.qs.map((q, k) => { if (q.t !== c.t) return null; let s = 0; cw[i].forEach(w => { if (qw[k].has(w)) s += idf(w) ** 2; }); s /= norm(cw[i]) * norm(qw[k]);
    if (q.src === c.src && [...slides(q.sl)].some(x => cs.has(x))) s += .25; return [s, q]; }).filter(Boolean).sort((a, b) => b[0] - a[0]).slice(0, 3);
  if (best[0][0] < .3) low.push(c.id);
  const mine = own.get(c.id), ids = mine ? [mine, ...best.map(b => b[1].id).filter((q, r) => q !== mine && best[r][0] >= .3)].slice(0, 3) : best.map(b => b[1].id);
  ids.forEach((q, r) => links.push({ card_id: c.id, q_id: q, rank: r }));
});
const doc = { subject: 'db1', extra: { topics: TOPICS, tables: { A: D.tables.A, B: D.tables.B } }, cards: cardRows, questions: qRows, links };
fs.writeFileSync(out, JSON.stringify(doc)); console.log(cardRows.length, qRows.length, links.length, 'weak links', low.length);
