// The maps of the exam night. Usage: node scripts/test_night.mjs [folder with <key>.lessons.json] [folder with <key>.json and <key>.tf.json]
import fs from 'fs'; import assert from 'assert'; import { HOURS, NIGHT, map, slides } from '../src/night-maps.js'; import { noMcq } from '../src/only.js';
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
console.log('ALL OK');
