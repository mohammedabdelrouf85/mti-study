// The marks of the parts of a written answer. Usage: node scripts/test_parts.mjs
import assert from 'assert'; import { tally } from '../supabase/functions/grade/parts.ts';
const P = (...l) => l.map(([of, got]) => ({ point: 'p', why: 'w', kind: 'steps', of, got })), sum = (r, k) => r.points.reduce((n, p) => n + p[k], 0);
assert.equal(tally([]), null); assert.equal(tally(P([0, 0])), null);
assert.equal(tally(P([3, 3], [3, 3], [2, 2], [2, 0])).score, 8);                    // a wrong result costs only its own part
assert.equal(tally(P([3, 9], [7, -2])).score, 3);                                  // never more than the part, never under 0
assert.equal(tally(P([1, 1], [1, 1], [1, 0])).points.map(p => p.of).join(), '3.5,3.5,3');
for (let i = 0; i < 3000; i++) { const l = P(...Array.from({ length: 1 + i % 20 }, () => { const of = Math.ceil(Math.random() * 8) / 2; return [of, Math.round(Math.random() * of * 2) / 2]; })), r = tally(l), full = tally(l.map(p => ({ ...p, got: p.of }))); assert.equal(sum(r, 'of'), 10); assert.equal(sum(r, 'got'), r.score); assert(r.points.every(p => p.of >= .5 && p.got >= 0 && p.got <= p.of && p.got * 2 % 1 === 0)); assert.equal(full.score, 10); }
{ const K = (...l) => tally(l.map(([kind, of, got]) => ({ point: 'p', why: 'w', kind, of, got }))), full = ['formula', 'numbers', 'result'].map(k => [k, 1, 1]);
  assert.equal(K(...full).points.map(p => p.of).join(), '4,4,2'); assert.equal(K(['formula', 1, 1], ['formula', 1, 1], ['numbers', 5, 0], ['result', 9, 0]).score, 4); assert.equal(K(['formula', 1, 0], ['numbers', 1, 0], ['result', .5, .5]).score, 2); assert.equal(K(...full, ['idea', 1, 0]).score, 7.5); }
console.log('ALL OK');
