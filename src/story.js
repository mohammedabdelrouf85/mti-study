// Draws the achievement card on the student's own device, 1080 by 1920. Nothing is sent anywhere.
import { isOwner } from './pics.js';
import '@fontsource/caveat/latin-700.css';
import '@fontsource/el-messiri/arabic-700.css'; import '@fontsource/el-messiri/latin-700.css';
import '@fontsource/playpen-sans-arabic/arabic-600.css'; import '@fontsource/playpen-sans-arabic/latin-600.css'; import '@fontsource/playpen-sans-arabic/arabic-800.css'; import '@fontsource/playpen-sans-arabic/latin-800.css';
import '@fontsource/rakkas/arabic-400.css'; import '@fontsource/rakkas/latin-400.css';
import { ART } from './story-art.js';
import { EN } from './lang.js';

export const AL = '"Alexandria Variable"', RQ = '"Aref Ruqaa"', CV = 'Caveat', PP = '"Playpen Sans Arabic"', MS = '"El Messiri"', RK = 'Rakkas';
export const SITE = 'mohammedabdelrouf85.github.io/mti-study';
export const num = n => n.toLocaleString('en'), few = n => n > 2 && n < 11;
const of = (n, two, some, many, end) => n === 2 ? ['', two, end] : ['', num(n), ` ${few(n) ? some : many}${end}`];   // before, the coloured part, after
export const hours = n => n === 1 ? 'ساعة' : n === 2 ? 'ساعتين' : `${num(n)} ${few(n) ? 'ساعات' : 'ساعة'}`, minutes = n => `${n} ${few(n) ? 'دقايق' : 'دقيقة'}`;

// What the card says, from the numbers that the site already shows to the student. Null when there is nothing to show yet.
export function facts(me, { name, rank }) {
  const S = Object.values(me.subs), sum = k => S.reduce((a, s) => a + s[k], 0), secs = sum('secs'), ok = sum('ok'), known = sum('known'), days = me.streak?.n || 0, h = Math.floor(secs / 3600), m = Math.floor(secs / 60);
  if (!m && !ok) return null;
  // big: one phrase. n and unit: the same in two parts
  const main = h ? { big: hours(h), n: num(h), unit: `${few(h) ? 'ساعات' : 'ساعة'} مذاكرة`, tail: 'مذاكرة' } : m ? { big: minutes(m), n: String(m), unit: `${few(m) ? 'دقايق' : 'دقيقة'} مذاكرة`, tail: 'مذاكرة' } : { big: `${num(ok)} ${few(ok) ? 'أسئلة' : 'سؤال'} صح`, n: num(ok), unit: `${few(ok) ? 'أسئلة' : 'سؤال'} صح`, tail: '' };
  const list = [rank && me.total > 0 && [num(me.rank), 'المركز', `من ${num(me.people)}`, ['المركز ', num(me.rank), ` من ${num(me.people)}`]], m && ok && [num(ok), few(ok) ? 'أسئلة' : 'سؤال', 'صح', of(ok, 'سؤالين', 'أسئلة', 'سؤال', ' صح')], days > 1 && [num(days), few(days) ? 'أيام' : 'يوم', 'ورا بعض', of(days, 'يومين', 'أيام', 'يوم', ' ورا بعض')], known && [num(known), few(known) ? 'كروت' : 'كارت', known === 1 ? 'اتحفظ' : 'اتحفظوا', of(known, 'كارتين', 'كروت', 'كارت', known === 1 ? ' اتحفظ' : ' اتحفظوا')]].filter(Boolean);
  return { name: name && me.name !== 'wait' ? (isOwner(me.username) ? `${me.username} \u{1F451}` : me.username) : '', main, h, list, subs: Object.fromEntries(Object.entries(me.subs).map(([k, s]) => [k, s.secs])) };
}

// the canvas helpers: x, top and sizes are those of the 540 by 960 design
export function pen(c) {
  const css = (size, font, w) => `${w} ${size}px ${font}, "Alexandria Variable", sans-serif`;
  const put = (txt, x, top, size, font, color, { w = 400, lh = 1.3, align = 'center', max = 460, ltr = false } = {}) => {
    c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic'; c.direction = ltr || EN ? 'ltr' : 'rtl'; c.font = css(size, font, w);
    const wide = c.measureText(txt).width, s = wide > max ? size * max / wide : size; c.font = css(s, font, w);
    const b = c.measureText(txt), up = b.fontBoundingBoxAscent ?? s * .95, down = b.fontBoundingBoxDescent ?? s * .3; c.fillText(txt, x, top + (size * lh - up - down) / 2 + up);
  };
  // pieces of one line in more than one colour, from right to left
  const runs = (list, right, top, size, font, lh = 1.4) => { let x = right; for (const [txt, color, w] of list) { c.font = css(size, font, w); c.direction = 'rtl'; put(txt, x, top, size, font, color, { w, lh, align: 'right', max: 1e4 }); x -= c.measureText(txt).width; } return right - x; };
  const cols = (list, top, left, right, nf, nc, lc, size, small) => { const l = list.slice(0, 3), w = (540 - left - right) / l.length; l.forEach(([n, a, b], i) => { const x = 540 - right - w * (i + .5); put(n, x, top, size, nf, nc, { w: 700, max: w - 16 }); put(a, x, top + size * 1.3 + 2, small, nf, lc, { w: 600, lh: 1.45, max: w - 8 }); put(b, x, top + size * 1.3 + 2 + small * 1.45, small, nf, lc, { w: 600, lh: 1.45, max: w - 8 }); }); };
  return { put, runs, cols };
}
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const wob = i => (Math.sin(i * 12.9898) * 43758.5453 % 1) * 2;   // the same hand every time

// one stroke for every hour, in fives. Past 50 there is no room, so it stays at 50
function tally(n) {
  const all = Math.min(n, 50), row = all > 25 ? 25 : all, two = all > 25, k = two ? .5 : 1, width = Math.ceil(Math.min(row, all) / 5) * 79 - 40 - (row % 5 && row % 5 < 4 ? (4 - row % 5) * 13 : 0);
  if (!all) return '<path d="M160 502c20-26 40-26 55 0s35 26 55 0 40-26 55 0 35 26 55 0"/>';
  const x0 = 270 - width * (two ? .5 : 1) / 2;
  const line = i => { const r = Math.floor(i / 25), j = i % 25, g = Math.floor(j / 5), p = j % 5, x = g * 79, y = r * 62; return p < 4 ? `<path d="M${(x + p * 13 + wob(i)).toFixed(1)} ${(y + wob(i + 50)).toFixed(1)}L${(x + p * 13 + wob(i + 99)).toFixed(1)} ${(y + 54 + wob(i + 7)).toFixed(1)}"/>` : `<path d="M${x - 9} ${y + 46}L${x + 48} ${y + 8}"/>`; };
  return `<g transform="translate(${x0.toFixed(1)} ${two ? 470 : 474}) scale(${k})" stroke-width="${two ? 7 : 4.5}">${range(all, line)}</g>`;
}
const SKY = [['db1', 'Database', 76, 634], ['isa', 'Systems', 160, 584], ['fin', 'Finance', 236, 642], ['money', 'Banking', 312, 588], ['cost', 'Cost', 392, 640], ['prog', 'C++', 466, 588]];
function sky(d) {
  const top = Math.max(1, ...Object.values(d.subs)), P = SKY.map(([k, n, x, y]) => [x, y, d.subs[k] >= 60 ? 9 + 16 * Math.sqrt(d.subs[k] / top) : 5, d.subs[k] >= 60, n]);
  const star = ([x, y, r, on]) => { const k = r * .16; return `<path d="M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}" fill="#ffe9a8" opacity="${on ? 1 : .5}"/>`; };
  return { svg: `<path d="M${P.map(p => `${p[0]} ${p[1]}`).join('L')}" stroke="#8f9be0" stroke-width="1.8" stroke-dasharray="1 7" stroke-linecap="round" fill="none"/>${P.map(star).join('')}`, P };
}
const dots = () => range(24 * 54, i => { const r = Math.floor(i / 54), x = 8 + i % 54 * 8.6 + (r % 2 ? 4.3 : 0), y = 6 + r * 8.2, s = Math.max(0, 3.6 * (1 - Math.hypot((x - 232) / 232, (y - 150) / 150) * .55)); return s > .5 ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s.toFixed(1)}"/>` : ''; });
const ticks = d => `<rect x="92" y="368" width="356" height="170" rx="26" fill="#fbe3ec" transform="rotate(-1.6 270 453)"/>` + range(Math.min(d.list.length, 4), i => `<g transform="translate(426 ${554 + i * 44}) "><rect x="2" y="2" width="26" height="26" rx="8" fill="#e6dcf8"/><path d="M8 15l5 6 10-12" fill="none" stroke="#7a63b8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g>`);

// name: on the page. art: the part of the picture that changes. draw: the words
export const CARDS = {
  board: { name: 'السبورة', art: d => tally(d.h), draw(d, { put, cols }) {
    put('لوحة الشرف', 270, 162, 72, RQ, '#f4f2e8', { w: 700, max: 300 }); put(d.name, 270, 282, 46, CV, '#f6d860', { w: 700, ltr: true }); put(d.main.big, 270, 344, 84, AL, '#f4f2e8', { w: 800, lh: 1.2, max: 440 });
    cols(d.list, 584, 28, 28, AL, '#f6d860', '#f4f2e8', 50, 18); put('مكانك جنبي على السبورة', 270, 742, 25, AL, '#f4f2e8', { w: 600 }); put(SITE, 270, 784, 17.5, AL, '#f6d860', { w: 500, ltr: true }); } },
  ward: { name: 'الورد', draw(d, { put, cols }) {
    put('تعب جميل', 270, 176, 56, PP, '#b83a5e', { w: 800 }); put(d.name, 270, 258, 25, PP, '#6d3b49', { w: 600, ltr: true, max: 270 }); put(d.main.n, 270, 290, 150, PP, '#b83a5e', { w: 800, lh: 1.25, max: 360 }); put(d.main.unit, 270, 474, 30, PP, '#6d3b49', { w: 600 });
    cols(d.list, 562, 76, 76, PP, '#b83a5e', '#6d3b49', 40, 17); put('ذاكروا معايا', 270, 698, 23, PP, '#6d3b49', { w: 600 }); put(SITE, 270, 738, 14.5, AL, '#a12f52', { w: 600, ltr: true }); } },
  moon: { name: 'القمر', art: d => sky(d).svg, draw(d, { put, runs }, c) {
    put('سهرانين للقمر', 270, 116, 44, MS, '#ffe9a8', { w: 700 }); put(d.name, 270, 238, 24, AL, '#5a3f12', { w: 600, ltr: true, max: 220 }); put(d.main.n, 270, 258, 142, MS, '#3a2a5c', { w: 700, lh: 1.22, max: 280 }); put(d.main.unit, 270, 430, 28, MS, '#3a2a5c', { w: 700 });
    for (const [x, y, r, , n] of sky(d).P) put(n, x, y + Math.max(r, 18), 14, AL, '#dfe3ff', { w: 500, lh: 1.35, ltr: true });
    if (d.main.tail) put('كل نجمة مادة، وبتكبر مع كل ساعة', 270, 538, 16, AL, '#c9cff5');
    const l = d.list.slice(0, 3).map(x => EN ? x[3].toReversed() : x[3]), W = '#ffffff', Y = '#ffe9a8', wide = s => { c.font = `400 ${s}px ${AL}`; const a = l.reduce((t, x) => t + c.measureText(x[0]).width + c.measureText(x[2]).width, 0); c.font = `700 ${s}px ${AL}`; return a + l.reduce((t, x) => t + c.measureText(x[1]).width, 0) + 22 * (l.length - 1); };
    const s = Math.min(18, 18 * 480 / Math.max(480, wide(18))); let x = 270 + wide(s) / 2; for (const [a, n, b] of EN ? l.toReversed() : l) x -= runs([[a, W, 400], [n, Y, 700], [b, W, 400]].filter(p => p[0]), x, 698, s, AL) + 22;
    put(SITE, 270, 744, 17, AL, '#ffe9a8', { w: 500, ltr: true }); } },
  bow: { name: 'الفيونكة والقطة', art: ticks, draw(d, { put }, c) {
    put(d.name, 270, 290, 40, PP, '#5b469b', { w: 800, ltr: true, max: 300 }); c.save(); c.translate(270, 453); c.rotate(-1.6 * Math.PI / 180); c.translate(-270, -453); put(d.main.big, 270, 382, 88, PP, '#9b2f5c', { w: 800, lh: 1.2, max: 330 }); put(d.main.tail ? 'مذاكرة من قلبي' : 'ولسه بنكمّل', 270, 488, 23, PP, '#9b2f5c', { w: 600, lh: 1.4 }); c.restore();
    [...d.list.slice(1), ...d.list.slice(0, 1)].slice(0, 4).forEach((x, i) => put(x[3].join(''), 412, 554 + i * 44, 22, PP, '#43336f', { w: 600, lh: 1.4, align: 'right', max: 320 })); put(SITE, 270, 746, 17, AL, '#5b469b', { w: 600, ltr: true }); } },
  news: { name: 'الجريدة', art: dots, draw(d, { put }) {
    const K = '#1e1a14', R = '#c8362b', x = 262, day = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' }).format(new Date()).replace('،', '');
    put('جريدة المذاكرة', x, 104, 64, RK, K, { lh: 1.35 }); put(day, 482, 198, 13.5, AL, K, { w: 500, lh: 1.7, align: 'right' }); put('طبعة الامتحانات', x, 198, 13.5, AL, K, { w: 500, lh: 1.7 }); put('السعر: مجانًا', 42, 198, 13.5, AL, K, { w: 500, lh: 1.7, align: 'left' });
    put('عاجل', 449, 238, 18, AL, '#ffffff', { w: 700, lh: 1.5 }); put(`${d.main.big} ${d.main.tail}`.trim(), x, 271, 60, RK, K, { lh: 1.18, max: 440 }); put('والعدّاد شغّال', x, 342, 60, RK, K, { lh: 1.18, max: 440 }); put('MTI', 348, 556, 24, AL, R, { w: 800, max: 80 });
    put('صورة أرشيفية: كوباية القهوة رقم كام؟ محدش عارف', x, 608, 14, AL, '#5c5344');
    const l = d.list.slice(0, 3), w = 462 / 3; l.forEach(([n, a, b], i) => { const at = x + (l.length - 1) * w / 2 - i * w; put(n, at, 642, 44, RK, R, { lh: 1.2, max: 136 }); put(a, at, 695, 16, AL, K, { w: 500, lh: 1.5, max: 136 }); put(b, at, 719, 16, AL, K, { w: 500, lh: 1.5, max: 136 }); });
    if (d.name) put(`الخبر عن: \u2068${d.name}\u2069`, x, 772, 20, AL, K, { w: 600 }); put(SITE, x, 806, 17, AL, '#a82a20', { w: 600, ltr: true }); } },
};

const RULES = /<path d="M18[67] (588|8V104M)[^>]*>/;   // the lines between three numbers
const FACES = { board: [[700, RQ], [700, CV]], ward: [[600, PP], [800, PP]], moon: [[700, MS]], bow: [[600, PP], [800, PP]], news: [[400, RK]] };
export const picture = svg => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/svg+xml,' + encodeURIComponent(svg); });
export async function drawCard(key, d) {
  const k = CARDS[key], tag = key === 'news' ? '<rect x="419" y="236" width="65" height="31" fill="#c8362b"/>' : '';
  let art = ART[key].replace('@', () => k.art ? k.art(d) : ''); if (d.list.length < 3) art = art.replace(RULES, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 540 960">${art}${tag}</svg>`;
  const [img] = await Promise.all([picture(svg), ...[...FACES[key], [400, AL], [700, AL]].map(([w, f]) => document.fonts.load(`${w} 40px ${f}`, 'ساعة Aa 14'))]);
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920; const c = cv.getContext('2d'); c.drawImage(img, 0, 0, 1080, 1920); c.scale(2, 2); k.draw(d, pen(c), c);
  return photo(cv);
}
export async function photo(cv) { const blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .94)); cv.width = cv.height = 0; if (!blob) throw new Error('picture'); return new File([blob], 'mti-study.jpg', { type: 'image/jpeg' }); }
