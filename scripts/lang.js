// The English version. The source stays in Arabic: at build time every Arabic text in src/ becomes a call that shows it as it is,
// or its English from src/en.js when the page runs in English. New Arabic text therefore needs only a new line in src/en.js.
// "npm run english" lists what has no English yet. What the calls do is in src/lang.js.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseSync } from 'vite';
const AR = /[\u0600-\u06ff]/, DATE = 'ar-EG-u-nu-latn', J = JSON.stringify;
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0', apos: "'" };
// the text React would show for a piece of JSX text
const jsxText = s => { const l = s.split(/\r?\n/); return l.map((x, i) => { if (i) x = x.replace(/^[ \t]+/, ''); if (i < l.length - 1) x = x.replace(/[ \t]+$/, ''); return x; }).filter(Boolean).join(' ').replace(/&(\w+);/g, (m, e) => ENT[e] ?? m); };

// seen(text, file) is told about every text. own: texts that have their own English in this file, as "file|text"
export function translate(code, file, own = {}, seen = () => {}) {
  if (!AR.test(code) && !code.includes(DATE) && !/'(right|rtl)'/.test(code)) return null;
  const { program, errors } = parseSync(file, code, { lang: 'jsx', sourceType: 'module' }); if (errors?.length) throw new Error(`${file}: ${errors[0].message}`);
  const out = [], put = (a, b, t) => out.push([a, b, t]), name = file.split('/').pop();
  const key = s => { seen(s, name); return own[`${name}|${s}`] !== undefined || own[`${name}|${s.trim()}`] !== undefined ? `${J(s)},${J(name)}` : J(s); };
  const ar = n => n?.type === 'Literal' && typeof n.value === 'string' && AR.test(n.value);
  const walk = (n, up) => {
    if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach(x => walk(x, up)); return; } if (!n.type) return;
    if (n.type === 'JSXText') { if (AR.test(n.value)) put(n.start, n.end, `{__t(${key(jsxText(code.slice(n.start, n.end)))})}`); return; }
    if (n.type === 'JSXAttribute' && ar(n.value)) { put(n.value.start, n.value.end, `{__t(${key(n.value.value)})}`); return; }
    if (n.type === 'Property' && !n.computed) {   // sides follow the direction of the page
      const k = n.key.name ?? n.key.value, v = n.value?.value; walk(n.value, n);
      if ((k === 'textAlign' && v === 'right') || (k === 'direction' && v === 'rtl')) put(n.value.start, n.value.end, `__side(${J(v)})`); return;
    }
    if (n.type === 'Literal') { if (ar(n) || n.value === DATE) put(n.start, n.end, `__t(${key(n.value)})`); return; }
    if (n.type === 'TemplateLiteral' && n.quasis.some(q => AR.test(q.value.cooked))) {
      const k = n.quasis.map((q, i) => (i ? `{${i - 1}}` : '') + q.value.cooked).join(''), e = n.expressions;
      if (!e.length) { put(n.start, n.end, `__t(${key(k)})`); return; }
      put(n.start, e[0].start, `__f([${key(k)}],`); e.forEach((x, i) => { walk(x, n); put(x.end, e[i + 1]?.start ?? n.end, e[i + 1] ? ',' : ')'); }); return;
    }
    if (n.type === 'ConditionalExpression' && ar(n.consequent) && ar(n.alternate)) {   // 3 to 10 has its own form in Arabic. English has one and many
      let x; const find = t => { if (t?.type === 'BinaryExpression' && t.operator === '<' && t.right.value === 11) x = t.left; else if (t?.type === 'CallExpression' && t.callee.name === 'few') x = t.arguments[0]; else if (t?.type === 'LogicalExpression') { find(t.left); find(t.right); } }; find(n.test);
      if (x) { put(n.test.start, n.test.end, `__many(${code.slice(x.start, x.end)},${code.slice(n.test.start, n.test.end)})`); walk(n.consequent, n); walk(n.alternate, n); return; }
    }
    for (const k in n) if (k !== 'type' && k !== 'start' && k !== 'end') walk(n[k], n);
  };
  walk(program); if (!out.length) return null;
  let s = '', at = 0; for (const [a, b, t] of out.sort((x, y) => x[0] - y[0] || x[1] - y[1])) { if (a < at) throw new Error(`${file}: overlap at ${a}`); s += code.slice(at, a) + t; at = b; }
  return `import{__t,__f,__many,__side}from'/src/lang.js';${s}${code.slice(at)}`;
}
export const english = () => { let own = {}; return { name: 'english', enforce: 'pre', async buildStart() { own = (await import(`${pathToFileURL(resolve('src/en.js'))}?${Date.now()}`)).default; }, transform(code, id) { const f = id.split('?')[0]; if (!/\/src\/[^?]*\.jsx?$/.test(f) || /\/src\/(en|lang|boot)\.js$/.test(f)) return null; const c = translate(code, f, own); return c && { code: c, map: null }; } }; };
