import { useState } from 'react';
import { useKept } from './spot.js';
import { Meter, Owner, num, dur } from './ui.jsx';
import { SUBJECTS, at } from './pages.jsx';
import { useAsk, people, pct, Boxes } from './stats.jsx';

// The analysis tab "كل مادة" (asked by Raouf, 2026-12-31): in one subject, who studied, solved, took in the explanation and did the cards the most,
// and an estimated mark. The numbers and the way the mark is made are in admin_subject (0101), which refuses anyone who is not an admin.
const EVIDENCE = { 3: ['دليل متوسط', 8], 2: ['دليل ضعيف', 12], 1: ['دليل ضعيف جدًا', 15] }, five = x => Math.min(100, Math.max(0, Math.round(x / 5) * 5));
const range = x => [five(x.mark - EVIDENCE[x.ev][1]), five(x.mark + EVIDENCE[x.ev][1])];
const cards = n => `${num(n)} كارت`, asked = n => `${num(n)} سؤال`, essays = n => `${num(n)} مقالي`, films = n => `${num(n)} فيديو`, slides = n => `${num(n)} سلايد`;
const Name = ({ x, i }) => <span className="row" style={{ gap: 12, minWidth: 0 }}>{i !== undefined && <strong className="mut" style={{ width: 24, flex: 'none', textAlign: 'center' }}>{i + 1}</strong>}<strong className="en" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{x.u}</strong><Owner u={x.u} />{x.adm && <span className="chip">أدمن</span>}{x.gone && <span className="chip">اتمسح</span>}</span>;
const facts = l => l.filter(Boolean).join('، ');

// by: the numbers that put the students in order, the first one that differs decides. It also sets who is left out
const order = by => (a, b) => { const [p, q] = [by(a), by(b)], i = p.findIndex((x, k) => x !== q[k]); return i < 0 ? a.u.localeCompare(b.u) : q[i] - p[i]; };
const RANKS = [
  ['أكتر واحد ذاكر', 'الأكتر مذاكرة', 'وقت المذاكرة جوه المادة. وقت الفيديو من غير لمس الشاشة مابيتحسبش بعد دقيقة.', x => [x.secs], x => dur(x.secs), x => x.days > 1 && (x.days === 2 ? 'في يومين' : `في ${num(x.days)} ${x.days < 11 ? 'أيام' : 'يوم'}`)],
  ['أكتر واحد حل', 'الأكتر حل', 'MCQ وصح وغلط بالإعادة، ومعاهم المقالي اللي اتصحح أو الطالب علّم إنه خلصه.', x => [x.asks + x.essays + x.own, x.ok], x => asked(x.asks + x.essays + x.own), x => facts([x.qs > 0 && `${pct(x.ok, x.qs)}% صح من أول مرة`, x.still > 0 && `${num(x.still)} لسه غلط`, x.essays > 0 && `${essays(x.essays)} بمتوسط ${x.avg} من 10`, x.exams > 0 && `أحسن امتحان ${x.best}%`])],
  ['أكتر واحد سمع شرح', 'الأكتر سماع للشرح', '', x => [x.films + x.watched, x.slides, x.fsecs], x => x.films ? films(x.films) : slides(x.slides), x => facts([x.films > 0 && `شاف ${num(x.watched)} منهم لآخرهم`, x.films > 0 && x.slides > 0 && slides(x.slides)])],
  ['أكتر واحد حل كروت', 'الأكتر حل على الكروت', 'عدد الكروت المختلفة اللي قلبها وقيّم نفسه فيها.', x => [x.cards, x.known], x => cards(x.cards), x => `عارف ${num(x.known)} منهم`]];
// whoever is level with the first one
const firsts = (list, by) => { const l = ranked(list, by); return l.filter(x => by(x).every((n, i) => n === by(l[0])[i])).slice(0, 3); };
const ranked = (list, by) => list.filter(x => by(x).some(n => n > 0)).sort(order(by));

function Rank({ list, r: [, title, note, by, main, more], said }) {
  const [n, setN] = useState(5), l = ranked(list, by), top = Math.max(1, ...l.map(x => by(x).find(v => v > 0)));
  return <section className="card"><h2>{title}</h2><p className="mut">{note || said}</p>
    {l.length ? <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{l.slice(0, n).map((x, i) => <li key={x.u + i} className="line"><div className="row sp" style={{ gap: 12 }}><Name x={x} i={i} /><strong style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{main(x)}</strong></div>{more(x) && <p className="mut" style={{ paddingInlineStart: 36 }}>{more(x)}</p>}{by(x).length < 3 && <div style={{ paddingTop: 6 }}><Meter p={pct(by(x)[0], top)} /></div>}</li>)}</ol> : <p style={{ paddingTop: 10 }}>لسه محدش هنا.</p>}
    {l.length > n && <button className="btn gh" onClick={() => setN(n + 20)} style={{ marginTop: 12 }}>اعرض كمان</button>}</section>;
}

function Mark({ x, i, v }) {
  const [a, b] = range(x);
  return <li className="line col" style={{ gap: 8 }}><div className="row sp wrap" style={{ gap: '4px 14px' }}><Name x={x} i={i} /><span className="row" style={{ gap: 10 }}><span className="chip">{EVIDENCE[x.ev][0]}</span><strong style={{ fontSize: 19, whiteSpace: 'nowrap' }}>{`${a} إلى ${b}`}</strong></span></div>
    <span aria-hidden="true" style={{ display: 'block', height: 8, borderRadius: 9, background: 'var(--soft)' }}><span style={{ display: 'block', height: '100%', borderRadius: 9, background: 'var(--pri)', opacity: x.ev === 3 ? 1 : .55, marginInlineStart: `${a}%`, width: `${b - a}%` }} /></span>
    <p className="mut">{facts([v.written ? `غطّى ${x.cover}% من المسايل المتوقعة` : `غطّى ${x.cover}% من المتوقع`, x.other ? `دقته ${x.acc}% في كل المواد` : `دقته ${x.acc}% في المادة`, x.secs >= 60 ? `ذاكر ${dur(x.secs)}` : 'ذاكر أقل من دقيقة', v.written && !x.essays && 'ماحلش ولا مقالي متصحح', x.weak && `أكتر غلطه في ${v.names[x.weak] || x.weak} (${num(x.misses)})`])}</p></li>;
}
function Marks({ v }) {
  const [n, setN] = useState(10), all = v.list.filter(x => x.mark != null).sort((a, b) => b.mark - a.mark), l = all.filter(x => x.ev > 1), weak = all.filter(x => x.ev === 1), none = v.list.length - all.length;
  return <section className="card col"><h2>الدرجة المتوقعة من 100</h2><p className="mut">تخمين تقريبي مش درجة حقيقية: لسه مفيش درجات فعلية نقارنه بيها، والموقع مايعرفش مين ذاكر بره.</p>
    {l.length ? <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{l.slice(0, n).map((x, i) => <Mark key={x.u + i} x={x} i={i} v={v} />)}</ol> : <p>لسه مفيش طالب عنده بيانات تكفي.</p>}
    {l.length > n && <button className="btn gh" onClick={() => setN(n + 20)} style={{ alignSelf: 'flex-start' }}>اعرض كمان</button>}
    {weak.length > 0 && <details><summary>{`بياناتهم قليلة قوي، فمن غير ترتيب (${num(weak.length)})`}</summary><ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{[...weak].sort((a, b) => a.u.localeCompare(b.u)).map((x, i) => <Mark key={x.u + i} x={x} v={v} />)}</ul></details>}
    {none > 0 && <p className="mut">{`${people(none)} فتحوا المادة بس ومفيش بيانات تكفي لأي درجة.`}</p>}
    <details><summary>الدرجة محسوبة إزاي</summary><div className="col" style={{ gap: 8 }}>
      <p>35 درجة أساس للكل، و30 على اللي متوقع في الامتحان، و25 على نسبة الصح من أول مرة، و10 على وقت المذاكرة لحد 4 ساعات. الأوزان دي اختيارنا إحنا.</p>
      <p>{v.written ? 'المتوقع هنا هو أهم مسايل المقالي بترتيب ملف المراجعة، وأول 3 بوزن مضاعف. فتح الفيديو بياخد 40%، ومشاهدته لآخره 70%، والمقالي بياخد درجته.' : 'المتوقع هنا هو الأسئلة اللي عليها "متوقع جدًا"، وكل موضوع بوزنه. الكامل حوالي 150 سؤال صح موزعين عليهم، والكارت اللي عارفه بنص سؤال.'}</p>
      <p>المدى 8 درجات فوق وتحت لو حل 10 أسئلة أو مقالي، و12 لو ذاكر أكتر من ساعة من غير حل، و15 لو أقل من كده.</p></div></details></section>;
}

const COLS = ['الطالب', 'الدرجة المتوقعة', 'مذاكرة', 'أسئلة', 'صح من أول مرة', 'مقالي', 'أحسن امتحان', 'فيديوهات', 'سلايدات', 'كروت', 'عارفهم'];
export function BySubject({ admins }) {
  // it opens on the subject of the next exam
  const [sub, setSub] = useKept('stats.subject', () => [...SUBJECTS].filter(s => at(s[1]) > Date.now() - 864e5 / 2).sort((a, b) => at(a[1]) - at(b[1]))[0]?.[4] || SUBJECTS[0][4]);
  const [v, wait] = useAsk('admin_subject', { p_subject: sub, p_admins: admins }), l = v?.list || [], sum = f => l.reduce((a, x) => a + x[f], 0), best = l.filter(x => x.ev > 1).sort((a, b) => b.mark - a.mark)[0];
  const said = v && (v.films ? 'الفيديوهات اللي فتحها (التسجيل بدأ 30 ديسمبر)، واللي شافه لآخره محسوب مرتين في الترتيب. ومعاها السلايدات من صفحة الشرح ومن خريطة ليلة الامتحان.' : 'السلايدات اللي عدّاها في خريطة ليلة الامتحان بس. الشرح اللي اتفتح من صفحته في المادة دي مش متسجل.');
  return <><select aria-label="المادة" value={sub} onChange={e => setSub(e.target.value)}>{SUBJECTS.map(s => <option key={s[4]} value={s[4]}>{s[0]}</option>)}</select>
    {!v ? wait : !l.length ? <p className="card">لسه محدش ذاكر المادة دي.</p> : <div key={sub} className="col" style={{ gap: 'inherit' }}>
      {v.ended && <p className="mut">امتحان المادة دي خلص. الأرقام للقراية بس.</p>}
      <section className="card"><h2>الأول في كل حاجة</h2>{[...RANKS.map(r => { const x = firsts(l, r[3]); return [r[0], x, x[0] && r[4](x[0])]; }), ['أعلى درجة متوقعة', best ? [best] : [], best && `${range(best)[0]} إلى ${range(best)[1]}`]].map(([t, x, s]) => <div key={t} className="line row sp wrap" style={{ gap: '2px 14px' }}><span className="mut">{t}</span>{x.length ? <span className="row wrap" style={{ gap: '2px 12px' }}>{x.map((y, i) => <Name key={y.u + i} x={y} />)}<span style={{ whiteSpace: 'nowrap' }}>{s}</span></span> : <span className="mut">لسه محدش</span>}</div>)}</section>
      <Boxes list={[['فتحوا المادة', num(l.length), `${people(l.filter(x => x.secs >= 600).length)} ذاكروا 10 دقايق أو أكتر`], ['وقت المذاكرة', dur(sum('secs'))], ['أسئلة اتحلت', num(sum('asks')), sum('qs') > 0 && `${pct(sum('ok'), sum('qs'))}% صح من أول مرة`], ['مقالي اتصحح', num(sum('essays'))], ['كروت', num(sum('cards'))]]} />
      <Marks v={v} />
      <div className="g2" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(440px,100%),1fr))' }}>{RANKS.map(r => <Rank key={r[0]} list={l} r={r} said={said} />)}</div>
      <section className="card"><details><summary>كل الطلاب في جدول</summary><div style={{ overflowX: 'auto' }}><table style={{ minWidth: 1040 }}><thead><tr>{COLS.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{ranked(l, x => [x.secs, x.asks, x.cards, 1]).map((x, i) => <tr key={x.u + i}><td><Name x={x} /></td><td>{x.mark != null ? `${range(x)[0]} إلى ${range(x)[1]}` : '-'}</td><td>{dur(x.secs)}</td><td>{num(x.asks)}</td><td>{x.qs ? `${pct(x.ok, x.qs)}%` : '-'}</td><td>{num(x.essays)}</td><td>{x.best != null ? `${x.best}%` : '-'}</td><td>{num(x.films)}</td><td>{num(x.slides)}</td><td>{num(x.cards)}</td><td>{num(x.known)}</td></tr>)}</tbody></table></div></details></section></div>}
  </>;
}
