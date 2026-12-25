// Lists the texts of the site that have no English in src/en.js. Usage: npm run english
import { readdirSync, readFileSync } from 'node:fs';
import { translate } from './lang.js';
const D = (await import('../src/en.js')).default, all = new Map(), used = new Set();
for (const f of readdirSync('src').filter(f => /\.jsx?$/.test(f) && !/^(en|lang|boot)\.js$/.test(f))) translate(readFileSync(`src/${f}`, 'utf8'), `/src/${f}`, D, (s, n) => { const k = [`${n}|${s}`, `${n}|${s.trim()}`, s, s.trim()].find(k => D[k] !== undefined); if (k) used.add(k); else all.set(s.trim(), [...(all.get(s.trim()) || []), n]); });
if (process.argv[2] === '--unused') for (const k of Object.keys(D)) if (!used.has(k)) console.log('not used:', k);
let last = ''; for (const [s, f] of all) { if (f[0] !== last) console.log(`# ${last = f[0]}`); console.log(JSON.stringify(s)); }
console.log(all.size ? `${all.size} texts have no English yet` : 'every text has its English'); process.exitCode = all.size ? 1 : 0;
