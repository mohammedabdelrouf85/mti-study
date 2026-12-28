// The card of the closing page: the term as an exam paper that was answered and marked. Drawn on the student's own device, for a story or a post.
import { isOwner } from './pics.js';
import { AL, SITE, hours, num, pen, photo, picture } from './story.js';
import { EN } from './lang.js';
export { SITE };

const RQ = '"Aref Ruqaa"', PP = '"Playpen Sans Arabic"', CV = 'Caveat';
export const SHORT = { db1: 'Database 1', isa: 'Systems Analysis', fin: 'Finance', money: 'Money and Banking', cost: 'Cost Accounting', prog: 'Programming', audit: 'Audit' };
export const many = (n, one, two, few, all) => n === 1 ? one : n === 2 ? two : `${num(n)} ${n > 2 && n < 11 ? few : all}`;
export const days = n => many(n, 'يوم واحد', 'يومين', 'أيام', 'يوم'), long = s => s >= 3600 ? hours(Math.floor(s / 3600)) : many(Math.floor(s / 60), 'دقيقة واحدة', 'دقيقتين', 'دقايق', 'دقيقة');
export const clock = h => { const n = h % 12 || 12; return h < 4 ? `${n} بعد نص الليل` : h < 12 ? `${n} الصبح` : h < 15 ? `${n} الضهر` : h < 18 ? `${n} العصر` : `${n} بالليل`; };

// The questions on the paper and their answers, the most telling first. Only what the student did: nothing about what was wrong. Null: nothing to show
export function answers(me, v, { name, rank }) {
  const S = Object.entries(me.subs), sum = k => S.reduce((a, [, s]) => a + s[k], 0), secs = sum('secs'), ok = sum('ok'), known = sum('known'), top = S.reduce((a, b) => b[1].secs > a[1].secs ? b : a, S[0]), hour = v.hours.indexOf(Math.max(...v.hours)), n = v.days.length;
  if (secs < 60 && !ok) return null;
  return { name: name && me.name !== 'wait' ? (isOwner(me.username) ? `${me.username} \u{1F451}` : me.username) : '', list: [
    secs >= 60 && ['كام ساعة مذاكرة؟', long(secs)],
    n > 0 && ['كام يوم مذاكرة؟', v.best > 1 ? v.best === n ? `${days(n)} ورا بعض` : `${days(n)}، منهم ${v.best} ورا بعض` : days(n)],
    top[1].secs >= 60 && ['أكتر مادة خدت وقت؟', SHORT[top[0]] || top[0], 1],
    ok > 0 && ['كام سؤال اتحل صح؟', many(ok, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال')],
    rank && me.total > 0 && ['المركز الكام على الموقع؟', `${num(me.rank)} من ${num(me.people)}`],
    v.hours[hour] >= 60 && ['إمتى أكتر وقت للمذاكرة؟', `الساعة ${clock(hour)}`],
    known > 0 && ['كام كارت اتحفظ؟', many(known, 'كارت واحد', 'كارتين', 'كروت', 'كارت')]].filter(Boolean) };
}

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const daisy = (x, y, r, a, b) => range(10, i => `<ellipse cx="${x}" cy="${y - r * .62}" rx="${r * .2}" ry="${r * .42}" fill="${a}" transform="rotate(${i * 36} ${x} ${y})"/>`) + `<circle cx="${x}" cy="${y}" r="${r * .3}" fill="${b}"/>`;
const pencil = (x, y, a, body, dark) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="6" y="9" width="250" height="17" rx="3" fill="#000" opacity=".18"/><rect width="222" height="17" fill="${body}"/><rect width="222" height="6" fill="#fff" opacity=".28"/><rect x="-26" width="26" height="17" rx="4" fill="${dark}"/><path d="M222 0l34 8.500-34 8.500z" fill="#f1d9b0"/><path d="M244 5.500l12 3-12 3z" fill="${dark}"/></g>`;
const bow = (x, y, k, c, d) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 0C-16 34-24 54-34 72l20-6 8 18C2 58 4 30 0 0zM0 0c16 34 24 54 34 72l-20-6-8 18C-2 58-4 30 0 0z" fill="${d}"/><path d="M0 0C-26-38-74-40-72-4s48 34 72 4zM0 0c26-38 74-40 72-4S24 30 0 0z" fill="${c}"/><path d="M-12-6c-18-12-34-14-44-6M12-6c18-12 34-14 44-6" stroke="${d}" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="-12" y="-13" width="24" height="26" rx="9" fill="${d}"/></g>`;
const sparkle = (x, y, r, c, o = 1) => { const k = r * .16; return `<path d="M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}" fill="${c}" opacity="${o}"/>`; };

// desk: what the paper lies on. over: what lies on the paper, inside the empty edges. t and b: the top and the bottom of the paper
export const PAPERS = {
  desk: { name: 'المكتب', paper: '#fffdf4', line: '#d5dff0', side: '#e9a39b', print: '#2b2d38', soft: '#6b6e7d', ink: '#1f3fa8', red: '#cf2f27',
    under: H => `<rect width="540" height="${H}" fill="#9a6238"/>` + range(Math.ceil(H / 96), i => `<rect y="${i * 96}" width="540" height="94" fill="${['#a56b3f', '#9d6439', '#a86f44'][i % 3]}"/><path d="M0 ${i * 96 + 28}c120-9 260 11 540-3M0 ${i * 96 + 62}c170 10 330-9 540 4" stroke="#7f4d29" stroke-width="1.500" fill="none" opacity=".45"/>`),
    over: (t, b, tall) => (tall ? `<g fill="none" stroke="#8a5a2e"><circle cx="452" cy="${t - 34}" r="46" stroke-width="7" opacity=".4"/><circle cx="455" cy="${t - 31}" r="41" stroke-width="2" opacity=".35"/></g>` : '') + pencil(tall ? 148 : 330, tall ? b + 42 : b + 1, tall ? -4 : -2, '#f2b632', '#4b3a2a') },
  rose: { name: 'الوردي', paper: '#fffafb', line: '#f8dbe4', side: '#f0a3bb', print: '#5b2742', soft: '#8a5a70', ink: '#8b2f78', red: '#d6336c',
    under: H => `<rect width="540" height="${H}" fill="#f6bccd"/>` + range(Math.ceil(H / 54), j => range(11, i => `<circle cx="${i * 54 + (j % 2 ? 27 : 0)}" cy="${j * 54 + 12}" r="5" fill="#fbd7e1"/>`)),
    over: (t, b, tall) => (tall ? bow(270, t - 24, .62, '#e8638c', '#bf3f69') + daisy(64, t - 26, 30, '#fff', '#f3bf4a') + daisy(478, t - 44, 24, '#fff', '#f3bf4a') + daisy(470, b + 34, 34, '#fff', '#f3bf4a') + daisy(414, b + 58, 22, '#ffe3ec', '#f3bf4a') + daisy(70, b + 46, 26, '#fff', '#f3bf4a') : daisy(514, 24, 26, '#fff', '#f3bf4a') + daisy(28, b - 6, 28, '#fff', '#f3bf4a')) },
  night: { name: 'الليل', paper: '#1d2450', line: '#323b73', side: '#8a78c9', print: '#f3efff', soft: '#b9bfe8', ink: '#ffe39a', red: '#ff9d8e',
    under: H => `<rect width="540" height="${H}" fill="#0b0f2b"/>` + range(70, i => `<circle cx="${(i * 197) % 540}" cy="${(i * 311) % H}" r="${1 + i % 3 * .5}" fill="#dfe3ff" opacity="${.35 + i % 4 * .15}"/>`),
    over: (t, b, tall) => (tall ? `<path d="M96 ${t - 78}a36 36 0 1 0 34 50a30 30 0 1 1-34-50z" fill="#ffe9a8"/>` + sparkle(182, t - 60, 11, '#ffe9a8') + sparkle(430, t - 42, 17, '#ffe9a8') + sparkle(376, t - 74, 8, '#ffe9a8', .8) + sparkle(92, b + 40, 14, '#ffe9a8') + sparkle(452, b + 54, 10, '#ffe9a8', .8) + sparkle(270, b + 48, 7, '#ffe9a8', .7) : sparkle(516, 26, 13, '#ffe9a8') + sparkle(24, b - 12, 12, '#ffe9a8')) } };

const TILT = -1.1, L = 40, R = 500, side = x => EN ? 540 - x : x;   // the English paper opens from the left
export async function drawClosing(key, d, tall) {
  const K = PAPERS[key], H = tall ? 960 : 675, t = tall ? 112 : 22, b = tall ? 846 : 653, start = t + (tall ? 176 : 160), list = d.list.slice(0, tall ? 6 : 5), step = Math.min((b - 74 - start) / list.length, 104), small = tall ? 17 : 16, big = tall ? 32 : 30;
  const tick = i => { const x = side(84) - 14, y = start + i * step + step / 2 - 2; return `<path d="M${x} ${y + 3}l9 12c6-16 14-27 27-36" stroke="${K.red}" stroke-width="4.500" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`; };
  const cx = side(118), cy = t + 78;   // where a teacher writes the mark
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${H * 2}" viewBox="0 0 540 ${H}">${K.under(H)}<g transform="rotate(${TILT} 270 ${H / 2})"><rect x="${L + 6}" y="${t + 9}" width="${R - L}" height="${b - t}" rx="4" fill="#000" opacity=".22"/><rect x="${L}" y="${t}" width="${R - L}" height="${b - t}" rx="4" fill="${K.paper}"/>
    ${range(Math.floor((b - t - 20) / 26), i => `<path d="M${L} ${t + 26 + i * 26}H${R}" stroke="${K.line}" stroke-width="1"/>`)}<path d="M${side(452)} ${t}V${b}" stroke="${K.side}" stroke-width="1.500"/>
    <g fill="none" stroke="${K.red}" stroke-linecap="round"><path d="M${cx - 56} ${cy + 4}c-4-62 108-74 114-8c5 58-88 74-110 26c-8-18 0-48 34-62" stroke-width="4"/></g>
    <path d="M${L + 22} ${start - 10}H${R - 22}M${L + 22} ${start - 6}H${R - 22}" stroke="${K.print}" stroke-width="1.200" opacity=".7"/>${list.map((_, i) => tick(i)).join('')}</g>${K.over(t, b, tall)}</svg>`;
  const [img] = await Promise.all([picture(svg), ...[[700, RQ], [600, PP], [800, PP], [700, CV], [400, AL], [600, AL]].map(([w, f]) => document.fonts.load(`${w} 40px ${f}`, 'ساعة Aa 14'))]);
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = H * 2; const c = cv.getContext('2d'); c.drawImage(img, 0, 0, 1080, H * 2); c.scale(2, 2); c.translate(270, H / 2); c.rotate(TILT * Math.PI / 180); c.translate(-270, -H / 2);
  const { put } = pen(c), at = EN ? 'left' : 'right', x = side(436);
  put('خلّصت الفاينل!', x, t + 10, 46, RQ, K.print, { w: 700, align: at, max: 250, lh: 1.4 });
  put('ورقة إجابة الترم كله', x, t + 83, 15.5, AL, K.soft, { w: 400, align: at, max: 250 });
  put('تم', cx, cy - 40, 34, RQ, K.red, { w: 700, lh: 1.3, max: 70 }); put('بحمد الله', cx, cy + 2, 21, RQ, K.red, { w: 700, lh: 1.3, max: 86 });
  if (d.name) { put('الاسم:', x, t + 115, 17, AL, K.print, { w: 600, align: at }); c.font = `600 17px ${AL}`; const w = c.measureText('الاسم:').width + 10; put(d.name, EN ? x + w : x - w, t + 106, 31, CV, K.ink, { w: 700, align: at, ltr: true, max: 220, lh: 1.35 }); }
  list.forEach(([q, a, latin], i) => {
    const y = start + i * step + (step - small * 1.5 - big * 1.4) / 2; put(String(i + 1), side(476), y - 1, 21, AL, K.soft, { w: 600, ltr: true });
    put(q, x, y, small, AL, K.print, { w: 500, align: at, max: 320, lh: 1.5 }); put(a, x, y + small * 1.5, latin || EN ? big * 1.15 : big, latin || EN ? CV : PP, K.ink, { w: latin || EN ? 700 : 600, align: at, max: 306, lh: latin || EN ? 1.22 : 1.4, ltr: !!latin });
  });
  put('انتهت الأسئلة، وبدأت الإجازة', 270, b - 62, 20, RQ, K.print, { w: 700 }); put(SITE, 270, b - 31, 13, AL, K.soft, { w: 500, ltr: true });
  return photo(cv);
}
