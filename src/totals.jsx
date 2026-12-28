import { useState } from 'react';
import { Seg, Meter, Avatar, num, dur, ago, Owner } from './ui.jsx';
import { SUBJECTS, FROM } from './pages.jsx';
import { Boxes, useAsk, pct, people, date } from './stats.jsx';
import { DAY1 } from './news.js';
import { Periods, isDay } from './daylist.jsx';
import { dateName } from './calendar.jsx';
import { stamp } from './stamp.js';

// Two tabs of the analysis page: the totals of everything over the same periods, and every student in detail
const SPANS = [['today', 'النهارده'], ['yest', 'امبارح'], ['d3', 'آخر 3 أيام'], ['week', 'آخر 7 أيام'], ['month', 'الشهر ده'], ['m3', 'آخر 3 شهور'], ['year', 'السنة دي'], ['all', 'من الأول']], nameOf = k => isDay(k) ? dateName('day', k) : SPANS.find(x => x[0] === k)[1];
const GENDERS = [['m', 'ولاد'], ['f', 'بنات'], ['none', 'ماختاروش']], mins = s => num(Math.round(s / 60)), inMins = s => `${mins(s)} دقيقة`, short = d => date(d, { day: 'numeric', month: 'long' });
const Off = ({ x }) => x.gone ? <span className="chip">اتمسح</span> : null;
const Fold = { overflowX: 'auto' };
// a list with a bar for each line
const Bars = ({ list, none }) => list.length ? <div>{list.map(([k, name, v, say, en]) => <div key={k} className="line"><div className="row sp wrap" style={{ gap: '2px 12px', paddingBottom: 6 }}><strong className={en ? 'en' : undefined} style={{ fontWeight: 600 }}>{name}</strong><span>{say}</span></div><Meter p={pct(v, Math.max(1, ...list.map(x => x[2])))} /></div>)}</div> : <p className="mut">{none}</p>;
const Table = ({ head, rows, min }) => <div style={Fold}><table style={{ minWidth: min }}><thead><tr>{head.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map(([k, ...r]) => <tr key={k}><th scope="row" style={{ whiteSpace: 'nowrap', position: 'sticky', insetInlineStart: 0, background: 'var(--card)' }}>{k}</th>{r.map((x, i) => <td key={i} style={{ whiteSpace: 'nowrap' }}>{x}</td>)}</tr>)}</tbody></table></div>;
const two = { gridTemplateColumns: 'repeat(auto-fit,minmax(min(340px,100%),1fr))' };
const ROWS = [['النقط', s => num(s.pts)], ['دخلوا الموقع', s => num(s.users)], ['منهم ذاكروا', s => num(s.studied)], ['حسابات جديدة', s => num(s.new)], ['مرات الدخول', s => num(s.logins)], ['دقايق المذاكرة', s => mins(s.study)], ['دقايق على الموقع', s => mins(s.site)], ['أسئلة اتحلت', s => num(s.answers)], ['إجابات صح', s => num(s.answers - s.wrong)], ['إجابات غلط', s => num(s.wrong)], ['نسبة الصح', s => s.answers ? `${100 - pct(s.wrong, s.answers)}%` : '-'], ['كروت', s => num(s.cards)], ['كويزات', s => num(s.quizzes)], ['امتحانات شاملة', s => num(s.exams)], ['متوسطها', s => s.exams ? `${s.exam_avg}%` : '-'], ['امتحانات الأوائل', s => num(s.tops)], ['متوسط الأوائل', s => s.tops ? `${s.top_avg}%` : '-'], ['لعبة الأسرع', s => num(s.games)], ['مقالي اتصحح', s => num(s.essays)], ['متوسط المقالي من 10', s => s.essays ? s.essay_avg : '-'], ['لعب في تحديات', s => num(s.duels)]];

// the numbers of one period, or of one day picked from the calendar
function Detail({ s }) {
  const subs = SUBJECTS.filter(x => s.subs[x[4]]).map(x => [x, s.subs[x[4]]]);
  return <>
    <Boxes list={[['نقط', num(s.pts), s.earned > 0 ? `${num(Math.round(s.pts / s.earned))} للطالب في المتوسط` : ''], ['دخلوا الموقع', num(s.users), `${num(s.studied)} منهم ذاكروا`], ['دقايق المذاكرة', mins(s.study), s.studied > 0 ? `${inMins(s.study / s.studied)} للطالب في المتوسط` : ''], ['دقايق على الموقع', mins(s.site), s.site >= 3600 ? dur(s.site) : ''], ['أسئلة اتحلت', num(s.answers), s.answers ? `${100 - pct(s.wrong, s.answers)}% منها صح` : ''], ['كروت', num(s.cards)], ['امتحانات', num(s.exams + s.tops), s.exams ? `متوسط الشاملة ${s.exam_avg}%` : ''], ['حسابات جديدة', num(s.new)]]} />
    <div className="g2" style={two}>
      <section className="card col"><h2>أعلى 10 في النقط</h2><Bars none="لسه محدش كسب نقط في الفترة دي." list={s.top.map((x, i) => [x.u + i, <>{i + 1}. {x.u}<Owner u={x.u} small /> <Off x={x} /></>, x.pts, num(x.pts), 1])} /></section>
      <section className="card col"><h2>النقط جت منين</h2><Bars none="لسه مفيش نقط في الفترة دي." list={Object.entries(s.kinds).sort((a, c) => c[1] - a[1]).map(([x, n]) => [x, x === 'fix' ? 'غلطات اتصلّحت' : FROM[x] || x, n, `${num(n)} (${pct(n, s.pts)}%)`])} /></section></div>
    <section className="card col"><h2>كل مادة</h2><Bars none="لسه محدش ذاكر في الفترة دي." list={subs.sort((a, c) => c[1].study - a[1].study).map(([x, y]) => [x[4], x[0], y.study, <><strong>{inMins(y.study)}</strong> <span className="mut">{y.users > 0 && `${people(y.users)}، `}{num(y.pts)} نقطة</span></>, 1])} /></section>
    <section className="card col"><h2>ولاد وبنات في الفترة دي</h2><Table min={560} head={['', 'دخلوا', 'نقط', 'دقايق مذاكرة', 'أسئلة', 'نسبة الصح', 'متوسط مذاكرة الواحد']} rows={GENDERS.map(([g, n]) => { const x = s.genders[g] || { users: 0, pts: 0, study: 0, answers: 0, wrong: 0 }; return [n, num(x.users), num(x.pts), mins(x.study), num(x.answers), x.answers ? `${100 - pct(x.wrong, x.answers)}%` : '-', x.users ? inMins(x.study / x.users) : '-']; })} /></section></>;
}
function PickedDay({ day, admins }) {
  const [v, wait] = useAsk('admin_totals', { p_admins: admins, p_day: day });
  return v ? <Detail s={v.spans.pick} /> : wait;
}

export function Totals({ admins }) {
  const [k, setK] = useState('today'), [v, wait] = useAsk('admin_totals', { p_admins: admins }); if (!v) return wait;
  const S = v.spans, b = v.best, G = v.genders, all = GENDERS.reduce((a, [g]) => a + G[g].all, 0), on = GENDERS.reduce((a, [g]) => a + G[g].on, 0), c = v.content;
  const same = SPANS.filter(([x]) => S[x].from <= DAY1 && !['all', 'yest', 'today'].includes(x)).map(x => x[1]);
  const high = [['أعلى طالب في النقط', b.total, x => num(x.n), x => <><span className="en">{x.u}</span><Owner u={x.u} small /> <Off x={x} /></>], ['أعلى طالب في يوم واحد', b.one, x => num(x.n), x => <><span className="en">{x.u}</span><Owner u={x.u} small /> <Off x={x} /><div className="mut">{short(x.day)}</div></>], ['أعلى يوم للموقع كله', b.day, x => num(x.n), x => short(x.day)], ['أكتر مذاكرة لطالب في يوم', b.study, x => inMins(x.n), x => <><span className="en">{x.u}</span><Owner u={x.u} small /> <Off x={x} /><div className="mut">{short(x.day)}</div></>], ['أكتر يوم مذاكرة للموقع', b.study_day, x => inMins(x.n), x => short(x.day)], ['أكتر أسئلة لطالب في يوم', b.answers, x => num(x.n), x => <><span className="en">{x.u}</span><Owner u={x.u} small /> <Off x={x} /><div className="mut">{short(x.day)}</div></>]];
  return <>
    <h2>إجمالي النقط</h2>
    <Boxes list={SPANS.map(([x, n]) => [n, num(S[x].pts), S[x].earned > 0 ? `كسبها ${people(S[x].earned)}` : ''])} />
    {same.length > 0 && <p className="mut">الموقع اتعمل يوم 25 ديسمبر، فأرقام {same.join(' و')} هي نفس أرقام "من الأول" لحد دلوقتي، وهتفرق لوحدها مع الوقت.</p>}
    <section className="card col"><h2>أعلى الأرقام من أول يوم</h2><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(200px,100%),1fr))', gap: 20 }}>{high.map(([t, x, n, who]) => <div key={t}><div className="mut">{t}</div>{x ? <><strong style={{ fontSize: 24, lineHeight: 1.35, display: 'block' }}>{n(x)}</strong><div style={{ overflowWrap: 'anywhere' }}>{who(x)}</div></> : <strong>لسه</strong>}</div>)}</div></section>
    <section className="card col"><h2>ولاد وبنات</h2>
      <Table min={270} head={['', 'الكل', 'أونلاين', 'أوفلاين']} rows={[...GENDERS.map(([g, n]) => [n, <><strong>{num(G[g].all)}</strong> <span className="mut">({pct(G[g].all, all)}%)</span></>, num(G[g].on), num(G[g].all - G[g].on)]), ['المجموع', <strong>{num(all)}</strong>, <strong>{num(on)}</strong>, <strong>{num(all - on)}</strong>]]} /><p className="mut">بيظهر للأدمن بس. الحسابات اللي اتمسحت مش في العدد ده.</p></section>
    <h2>تفاصيل فترة أو يوم</h2><Periods items={SPANS} v={k} set={setK} />
    {isDay(k) ? <PickedDay key={k} day={k} admins={admins} /> : <Detail s={S[k]} />}
    <section className="card col"><h2>كل حاجة في كل الفترات</h2><Table min={820} head={['', ...SPANS.map(x => x[1])]} rows={ROWS.map(([n, f]) => [n, ...SPANS.map(([x]) => f(S[x]))])} />
      <p className="mut">النقط هنا فيها مكافأة أول 10 في اليوم، فممكن تزيد عن أرقام صفحة الترتيب وجدول "كل يوم". الحسابات اللي بتتمسح أرقامها بتفضل محسوبة، ما عدا اللي اتمسحوا قبل ليلة 27 ديسمبر{v.gone.pts > 0 && ` (كان معاهم ${num(v.gone.pts)} نقطة)`}.</p></section>
    <h2>اللي على الموقع دلوقتي</h2><Boxes list={[['مواد', num(SUBJECTS.length)], ['فلاش كاردز', num(c.cards)], ['أسئلة MCQ', num(c.mcq)], ['صح وغلط', num(c.tf)], ['امتحانات شاملة', num(c.exams)], ['امتحانات الأوائل', num(c.tops)], ['أجزاء الشرح', num(c.lessons)], ['مواضيع صغيرة', num(c.parts)]]} /></>;
}

// one student: a line that opens to the minutes of every period and subject
export function One({ x, i, k, by }) {
  const [open, setOpen] = useState(false), n = f => x[f] || 0, live = !x.gone && x.ago < 120, subs = SUBJECTS.filter(s => x.subs[s[4]]).sort((a, b) => x.subs[b[4]] - x.subs[a[4]]);
  const main = { study: inMins(n('study')), site: inMins(n('site')), pts: `${num(n('pts'))} نقطة`, answers: `${num(n('answers'))} سؤال` }[by];
  const did = [['أسئلة', num(n('answers')), n('answers') > 0 && `${num(n('answers') - n('wrong'))} صح، ${num(n('wrong'))} غلط (${100 - pct(n('wrong'), n('answers'))}% صح)`], ['كروت', num(n('cards'))], ['كويزات', num(n('quizzes'))], ['امتحانات شاملة', num(n('exams')), n('exams') > 0 && `المتوسط ${x.exam_avg}%`], ['امتحانات الأوائل', num(n('tops'))], ['مقالي', num(n('essays')), n('essays') > 0 && `المتوسط ${x.essay_avg} من 10`], ['لعبة الأسرع', num(n('games'))], ['تحديات', num(n('duels'))], ['مرات الدخول', num(n('logins'))], ['أيام ذاكر فيها', num(n('days'))]];
  return <li className="line"><button onClick={() => setOpen(!open)} aria-expanded={open} className="row" style={{ width: '100%', gap: 12, minHeight: 52, textAlign: 'start' }}>
      <strong className="mut" style={{ width: 26, flex: 'none', textAlign: 'center' }}>{i + 1}</strong><Avatar u={x.u} s={38} />
      <span style={{ flex: 1, minWidth: 0 }}><span className="row wrap" style={{ gap: 6 }}><strong className="en" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{x.u}</strong><Owner u={x.u} /><span className="chip">{x.g === 'm' ? 'ولد' : x.g === 'f' ? 'بنت' : 'ماختارش'}</span>{x.admin && <span className="chip">أدمن</span>}<Off x={x} /></span><span style={{ display: 'block', fontSize: 14, color: live ? 'var(--ok)' : 'var(--mut)' }}>{x.gone ? (x.self ? `مسح حسابه بنفسه ${stamp(x.gone)}` : `اتمسح من الأدمن ${stamp(x.gone)}`) : live ? 'أونلاين دلوقتي' : `أوفلاين، ${ago(x.ago)}`}</span></span>
      <strong style={{ flex: 'none', fontWeight: 600, textAlign: 'end', maxWidth: '40%' }}>{main}</strong></button>
    {open && <div className="col" style={{ gap: 18, padding: '12px 0 6px' }}>
      {!x.gone && <p>الإيميل: {x.email ? <strong className="en" style={{ overflowWrap: 'anywhere' }}>{x.email}</strong> : <span className="mut">مالوش، داخل باسم وباسورد</span>}</p>}
      {x.rank > 0 && <p>{x.gone ? 'ترتيبه وقت المسح: ' : 'ترتيبه دلوقتي: '}<strong>{num(x.rank)}</strong> من {num(x.of)}. {x.won?.[0] > 0 ? <>دخل أول 10 في اليوم <strong>{num(x.won[0])}</strong> {x.won[0] > 2 && x.won[0] < 11 ? 'مرات' : 'مرة'}، وأحسن مركز <strong>{num(x.won[1])}</strong>.</> : 'ماكانش في أول 10 في أي يوم لسه.'}</p>}
      <p className="mut">الوقت بالدقايق.</p><Table min={270} head={['الفترة', 'مذاكرة', 'على الموقع', 'نقط']} rows={SPANS.map(([s, name]) => { const [a, b, c] = x.by[s] || [0, 0, 0]; return [name, <strong>{mins(a)}</strong>, mins(b), num(c)]; })} />
      <div><strong>مذاكرة كل مادة، {nameOf(k)}</strong><Bars none="ماذاكرش في الفترة دي." list={subs.map(s => [s[4], s[0], x.subs[s[4]], inMins(x.subs[s[4]]), 1])} /></div>
      <div><strong>عمل إيه، {nameOf(k)}</strong><dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(140px,45%),1fr))', gap: 12, margin: '10px 0 0' }}>{did.map(([a, b, c]) => <div key={a}><dt className="mut" style={{ fontSize: 13 }}>{a}</dt><dd style={{ margin: 0 }}><strong style={{ fontWeight: 600 }}>{b}</strong>{c && <div className="mut" style={{ fontSize: 13 }}>{c}</div>}</dd></div>)}</dl></div></div>}</li>;
}

const ORDER = [['study', 'الأكتر مذاكرة'], ['site', 'الأكتر وقت على الموقع'], ['pts', 'الأكتر نقط'], ['answers', 'الأكتر أسئلة']];
export function Everyone({ admins }) {
  const [k, setK] = useState('today'), [by, setBy] = useState('study'), [g, setG] = useState(''), [on, setOn] = useState(''), [f, setF] = useState(''), [more, setMore] = useState(30), [v, wait] = useAsk('admin_people', { p_span: k, p_admins: admins });
  const q = f.trim().toLowerCase(), live = x => !x.gone && x.ago < 120, list = (v || []).filter(x => (!g || (x.g || 'none') === g) && (!on || (on === 'gone' ? !!x.gone : !x.gone && live(x) === (on === 'on'))) && (x.u.toLowerCase().includes(q) || x.email?.toLowerCase().includes(q))).sort((a, b) => (b[by] || 0) - (a[by] || 0)), sum = n => list.reduce((a, x) => a + (x[n] || 0), 0);
  const pick = set => e => { set(e.target.value); setMore(30); }, wide = { flex: '1 1 150px' };
  return <><Periods items={SPANS} v={k} set={x => { setK(x); setMore(30); }} />
    <section className="card col" style={{ gap: 14 }}><div className="row wrap">
      <input type="search" placeholder="دوّر بالاسم أو الإيميل" aria-label="دوّر بالاسم أو الإيميل" value={f} onChange={pick(setF)} style={{ flex: '2 1 200px' }} />
      <select aria-label="النوع" value={g} onChange={pick(setG)} style={wide}><option value="">ولاد وبنات</option>{GENDERS.map(([x, n]) => <option key={x} value={x}>{n}</option>)}</select>
      <select aria-label="أونلاين ولا أوفلاين" value={on} onChange={pick(setOn)} style={wide}><option value="">كل الحسابات</option><option value="on">أونلاين دلوقتي</option><option value="off">أوفلاين</option><option value="gone">اتمسحوا</option></select>
      <select aria-label="الترتيب" value={by} onChange={pick(setBy)} style={wide}>{ORDER.map(([x, n]) => <option key={x} value={x}>{n}</option>)}</select></div>
      {!v ? wait : <><p><strong>{people(list.length)}</strong>: {inMins(sum('study'))} مذاكرة، {inMins(sum('site'))} على الموقع، {num(sum('pts'))} نقطة. <span className="mut">دوس على أي طالب تشوف تفاصيله.</span></p>
        {list.length ? <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{list.slice(0, more).map((x, i) => <One key={x.u + (x.gone || '')} x={x} i={i} k={k} by={by} />)}</ol> : <p className="mut">مفيش حد هنا.</p>}
        {list.length > more && <button className="btn gh" onClick={() => setMore(more + 30)}>اعرض كمان</button>}</>}</section></>;
}
