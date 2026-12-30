// The maps of the exam night. Usage: node scripts/test_night.mjs [folder with <key>.lessons.json] [folder with <key>.json and <key>.tf.json]
import fs from 'fs'; import assert from 'assert'; import { HOURS, NIGHT, map, slides } from '../src/night-maps.js'; import { noMcq } from '../src/only.js'; import { road } from '../src/chapters.js';
const [, , L, S] = process.argv, json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
for (const [k, N] of Object.entries(NIGHT)) {
  const les = L && json(`${L}/${k}.lessons.json`), D = S && json(`${S}/${k}.json`), T = S && json(`${S}/${k}.tf.json`), pages = les && Object.fromEntries((les.lessons || les).map(x => [x.id, x.data.pages.length]));
  if (D) assert.deepEqual(Object.keys(D.extra.topics).filter(t => !N.stops.some(s => s[1].split(' ').includes(t))), k === 'db1' ? ['ix', 'qp', 'st', 'ds', 'ts'] : k === 'isa' ? Object.keys(D.extra.topics).filter(t => !['uc', 'act', 'seq'].includes(t)) : [], `${k}: a topic is in no stop`);
  N.stops.forEach(s => { const l = slides(k, s); assert(new Set(l.map(String)).size === l.length, `${k} ${s[0]}: a slide comes twice`); if (pages) l.forEach(([id, p]) => assert(p >= 0 && p < pages[id], `${id} ${p + 1}`)); });
  for (const h of HOURS) {
    const m = map(k, h); assert.equal(m.reduce((a, b) => a + b.mins, 0), h * 60, `${k} ${h}`);
    m.filter(b => b.k === 'stop').forEach(b => { const s = N.stops[b.i], t = s[1].split(' '), of = (a, f = () => true) => a.filter(x => t.includes(x.topic) && f(x)).length; assert(b.n.every(n => Number.isInteger(n) && n >= 0), `${k} ${h} ${b.n}`); assert(noMcq(k) ? b.n[2] + b.n[3] === 0 : b.n[2] >= 4, `${k} ${h} ${s[0]} has ${b.n[2]} MCQ`); assert(b.n[0] <= slides(k, s).length); if (D) assert(b.n[1] <= of(D.cards) && b.n[2] <= of(D.questions, x => !x.data.tf) && b.n[3] <= of(T.questions || T), `${k} ${h} ${s[0]}: not enough content`); });
    console.log(k, h, m.map(b => b.k === 'stop' ? b.n.join('/') : `${b.k} ${b.mins}`).join(' | '));
  }
}
// the films first in each stop, inside its time, and at least one where the chapter has one
for (const h of HOURS) { const films = [[3, 1.2, 1.1], [2.5, 1.2, 1.2, 1.1], [1.9, 2.5, 1, 1], [2.4, 1.3], [2.4, 2.2, 1.2, 1.2], []], m = map('fin', h, films); assert.equal(m.reduce((a, b) => a + b.mins, 0), h * 60); m.filter(b => b.k === 'stop').forEach(b => { assert((b.f || 0) >= (films[b.i].length ? 1 : 0), `${h} ${b.name}: no film`); assert(b.sm >= 3 - 1e-9 && b.sm + b.n[1] + (b.fm || 0) === b.mins, `${h} ${b.name} ${b.sm}`); }); console.log('films', h, m.filter(b => b.k === 'stop').map(b => `${b.f || 0}+${b.n[0]}+${b.n[1]}`).join(' | ')); }
{ const F = (id, v, ...essays) => ({ id, path: `${v}/${id}`, essays: essays.map(e => `fin:${e}`) }), r = l => road(l).map(x => [x.id, x.t, x.now?.id, x.old?.id].join()); const a = F('foust', 'v1', 'fb85b43960b4'), a2 = F('foust2', 'v3', 'fb85b43960b4', 'bbecf83f6cb3'), n = F('npv', 'v1'), n2 = F('npv2', 'v3'), o = F('lev4', 'v1', '1a4311cb7fff');
  assert.deepEqual(r([a, o, n]), ['foust,coc,,foust', 'lev4,lev,,lev4', 'npv,cb,,npv']); assert.deepEqual(r([a2, n2, a, o, n]), ['foust,coc,foust2,foust', 'npv,cb,npv2,npv', 'lev4,lev,,lev4']); assert.deepEqual(r([a, o, n, n2, a2]), ['foust,coc,foust2,foust', 'lev4,lev,,lev4', 'npv,cb,npv2,npv']); assert.deepEqual(r([a2]), ['foust2,coc,foust2,']); }
console.log('ALL OK');
