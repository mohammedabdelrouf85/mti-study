import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { Icon, Html, Meter, Seg, num, dur, failText } from './ui.jsx';
import { fmt, body } from './format.js';
import { SUBJECTS } from './pages.jsx';

// The analysis page. The server refuses it to anyone who is not an admin.
const pct = (a, b) => b ? Math.round(100 * a / b) : 0, times = n => `${num(n)} ${n > 2 && n < 11 ? 'مرات' : 'مرة'}`, people = n => n === 1 ? 'طالب واحد' : n === 2 ? 'طالبين' : `${num(n)} ${n < 11 && n > 0 ? 'طلاب' : 'طالب'}`;
const subject = k => SUBJECTS.find(s => s[4] === k)?.[0] || k, date = (d, o) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { ...o, timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
const Pick = ({ label, v, set, items }) => <select aria-label={label} value={v} onChange={e => set(e.target.value)}>{items.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>;
const Boxes = ({ list }) => <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(140px,45%),1fr))', gap: 20 }}>{list.map(([a, b, c]) => <div key={a}><div className="mut">{a}</div><strong style={{ fontSize: 'clamp(21px,5.6vw,28px)', lineHeight: 1.35, whiteSpace: 'nowrap', display: 'block' }}>{b}</strong>{c && <div className="mut">{c}</div>}</div>)}</div>;
// asks the server again when the choices change
function useAsk(f, args) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), key = JSON.stringify(args);
  useEffect(() => { let on = true; setV(null); setBad(''); rpc(f, args).then(x => on && setV(x)).catch(e => on && setBad(failText(e))); return () => { on = false; }; }, [f, key]);
  return [v, v ? null : <p className="mut" aria-live="polite">{bad || 'ثواني...'}</p>];
}

export function Stats() {
  const [tab, setTab] = useState('days'), [admins, setAdmins] = useState(false);
  return <><div className="row sp wrap"><h1>تحليل الموقع</h1><span className="chip" style={{ fontSize: 14 }}><Icon n="lock" s={16} />بيظهر للأدمن بس</span></div>
    <div className="row wrap"><div style={{ flex: '1 1 300px' }}><Seg v={tab} set={setTab} items={[['days', 'كل يوم'], ['times', 'مين ذاكر أكتر'], ['wrong', 'بيقعوا في إيه']]} /></div>
      <label className="row" style={{ gap: 8, minHeight: 44, cursor: 'var(--cur-on, pointer)' }}><input type="checkbox" checked={admins} onChange={e => setAdmins(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--pri)' }} />احسب الأدمن معاهم</label></div>
    {tab === 'days' ? <Days admins={admins} /> : tab === 'times' ? <Times admins={admins} /> : <Wrong admins={admins} />}</>;
}

const KIND = [['users', 'اليوزرز', 'يوزر'], ['peak', 'أونلاين مع بعض'], ['secs', 'دقايق على الموقع'], ['study', 'دقايق مذاكرة'], ['answers', 'أسئلة اتحلت'], ['wrong', 'إجابات غلط'], ['new', 'حسابات جديدة']], mins = s => Math.round(s / 60);
const clock = t => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(new Date(t));
// how many boys and girls have an account
function Genders({ admins }) {
  const [v, wait] = useAsk('admin_genders', { p_admins: admins }); if (!v) return wait;
  const said = v.m + v.f; return <Boxes list={[['ولاد', num(v.m), said ? `${pct(v.m, said)}% من اللي اختاروا` : ''], ['بنات', num(v.f), said ? `${100 - pct(v.m, said)}% من اللي اختاروا` : ''], ['لسه مااختاروش', num(v.none), `من ${num(said + v.none)} حساب`]]} />;
}
function Days({ admins }) {
  const [n, setN] = useState('14'), [k, setK] = useState('users'), [v, wait] = useAsk('admin_days', { p_days: +n, p_admins: admins });
  if (!v) return wait;
  // days before anyone came are not shown
  const D = v.days.slice(0, Math.max(7, v.days.findLastIndex(d => d.users || d.new) + 1)), t = D[0], y = D[1], val = d => k === 'secs' || k === 'study' ? mins(d[k]) : k === 'peak' ? d.peak?.n || 0 : d[k], max = Math.max(1, ...D.map(val)), line = [...D].reverse(), every = Math.ceil(line.length / 7), sum = f => D.reduce((a, d) => a + d[f], 0), hours = Math.max(1, ...v.hours), subs = SUBJECTS.filter(s => v.subjects[s[4]]).sort((a, b) => v.subjects[b[4]].secs - v.subjects[a[4]].secs), most = Math.max(1, ...subs.map(s => v.subjects[s[4]].secs));
  const Bars = ({ list, top, h = 170 }) => <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: h + 24 }}>{list.map(([key, x, tip, mark]) => <div key={key} title={tip} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>{x > 0 && <span style={{ fontSize: 12, lineHeight: '20px', visibility: x === top || list.length <= 14 ? 'visible' : 'hidden' }}>{num(x)}</span>}<div style={{ width: '100%', maxWidth: 36, height: Math.max(x > 0 ? 4 : 1, h * x / top), background: x > 0 ? 'var(--pri)' : 'var(--line)', borderRadius: x > 0 ? '4px 4px 0 0' : 0, opacity: mark ? 1 : .72 }} /></div>)}</div>;
  return <>
    <Genders admins={admins} />
    <Boxes list={[['أكتر عدد أونلاين مع بعض النهارده', num(t.peak?.n), t.peak?.n ? `الساعة ${clock(t.peak.at)}` : 'لسه محدش دخل'], ['أعلى رقم من الأول', num(v.best?.n), v.best?.n ? `${new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' }).format(new Date(v.best.at))}، الساعة ${clock(v.best.at)}` : '']]} />
    <Boxes list={[['دخلوا النهارده', num(t.users), y && `امبارح ${num(y.users)}`], ['وقتهم على الموقع', dur(t.secs), t.users ? `${dur(t.secs / t.users)} لليوزر في المتوسط` : y && `امبارح ${dur(y.secs)}`], ['منه مذاكرة', dur(t.study), y && `امبارح ${dur(y.study)}`], ['أسئلة اتحلت', num(t.answers), t.answers ? `${num(t.wrong)} غلط (${pct(t.wrong, t.answers)}%)` : y && `امبارح ${num(y.answers)}`], ['حسابات جديدة', num(t.new), y && `امبارح ${num(y.new)}`]]} />
    <section className="card col"><div className="row sp wrap"><h2>يوم بيوم</h2><Pick label="المدة" v={n} set={setN} items={[['7', 'آخر 7 أيام'], ['14', 'آخر 14 يوم'], ['30', 'آخر 30 يوم']]} /></div>
      <Seg v={k} set={setK} items={KIND} />
      <div><Bars top={max} list={line.map((d, i) => [d.day, val(d), `${date(d.day, { weekday: 'long', day: 'numeric', month: 'long' })}: ${num(val(d))}`, i === line.length - 1])} /><div style={{ display: 'flex', gap: 2, borderTop: '1px solid var(--line)', paddingTop: 6 }} aria-hidden="true">{line.map((d, i) => <span key={d.day} className="mut" style={{ flex: 1, textAlign: 'center', fontSize: 12, whiteSpace: 'nowrap', overflow: 'visible' }}>{(line.length - 1 - i) % every === 0 ? date(d.day, { day: 'numeric', month: 'numeric' }) : ''}</span>)}</div></div>
      <div style={{ overflowX: 'auto' }}><table style={{ minWidth: 980 }}><thead><tr>{['اليوم', 'يوزرز', 'أونلاين مع بعض', 'جداد', 'على الموقع', 'مذاكرة', 'أسئلة', 'غلط', 'كروت', 'امتحانات', 'ألعاب', 'مقالي', 'نقط'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{D.map(d => <tr key={d.day}><td>{date(d.day, { weekday: 'long', day: 'numeric', month: 'short' })}</td><td><strong>{num(d.users)}</strong></td><td>{d.peak?.n ? <><strong>{num(d.peak.n)}</strong> <span className="mut">({clock(d.peak.at)})</span></> : d.peak ? 0 : '-'}</td><td>{num(d.new)}</td><td>{dur(d.secs)}</td><td>{dur(d.study)}</td><td>{num(d.answers)}</td><td>{num(d.wrong)}{d.answers > 0 && <span className="mut"> ({pct(d.wrong, d.answers)}%)</span>}</td><td>{num(d.cards)}</td><td>{num(d.exams)}</td><td>{num(d.games)}</td><td>{num(d.essays)}</td><td>{num(d.pts)}</td></tr>)}<tr>{['المجموع', '', '', num(sum('new')), dur(sum('secs')), dur(sum('study')), num(sum('answers')), num(sum('wrong')), num(sum('cards')), num(sum('exams')), num(sum('games')), num(sum('essays')), num(sum('pts'))].map((x, i) => <td key={i}><strong>{x}</strong></td>)}</tr></tbody></table></div>
      <p className="mut">الوقت على الموقع بدأ يتحسب يوم 25 ديسمبر، واللي قبله وقت مذاكرة بس. {v.best && `أونلاين مع بعض بدأ يتحسب يوم ${date(v.best.from, { day: 'numeric', month: 'long' })}، واليوزر بيتحسب أونلاين لو استخدم الموقع في آخر دقيقتين. `}اللي بيمسح حسابه بتتمسح أرقامه من هنا.</p></section>
    <div className="g2" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(340px,100%),1fr))' }}>
      <section className="card col"><h2>بيذاكروا الساعة كام</h2><p className="mut">كل ساعة وعدد اللي جمعوا نقط فيها، في المدة كلها.</p><div style={{ direction: 'ltr' }}><Bars h={110} top={hours} list={v.hours.map((x, h) => [h, x, `${h}:00: ${x}`, true])} /><div style={{ display: 'flex', borderTop: '1px solid var(--line)', paddingTop: 6 }} aria-hidden="true">{['12 ص', '6 ص', '12 م', '6 م'].map(x => <span key={x} className="mut" style={{ flex: 1, direction: 'rtl', textAlign: 'left', fontSize: 12 }}>{x}</span>)}</div></div></section>
      <section className="card col"><h2>وقت كل مادة</h2>{subs.length ? <div>{subs.map(s => { const x = v.subjects[s[4]]; return <div key={s[4]} className="line"><div className="row sp wrap" style={{ gap: '2px 12px', paddingBottom: 6 }}><strong className="en" style={{ fontWeight: 600 }}>{s[0]}</strong><span className="mut">{dur(x.secs)}، {people(x.users)}</span></div><Meter p={pct(x.secs, most)} /></div>; })}</div> : <p className="mut">لسه محدش ذاكر في المدة دي.</p>}</section></div></>;
}

// everyone in order: first by study time, then by all the time on the site
const SPAN = [['1', 'النهارده'], ['7', 'آخر 7 أيام'], ['all', 'من الأول']];
function Times({ admins }) {
  const [n, setN] = useState('all'), [v, wait] = useAsk('admin_times', { p_days: n === 'all' ? null : +n, p_admins: admins });
  return <><Seg v={n} set={setN} items={SPAN} />{!v ? wait : <><Top key={'a' + n + admins} list={v} k="study" title="الأكتر مذاكرة" note="وقت المذاكرة جوه المواد بس، من الأكتر للأقل." none="لسه محدش ذاكر في المدة دي." /><Top key={'b' + n + admins} list={v} k="site" title="الأكتر وقت على الموقع" note="كل الوقت على الموقع بالمذاكرة، من الأكتر للأقل. بدأ يتحسب يوم 25 ديسمبر." none="لسه محدش دخل في المدة دي." /></>}</>;
}
function Top({ list, k, title, note, none }) {
  const [more, setMore] = useState(20), l = list.filter(x => x[k] > 0).sort((a, b) => b[k] - a[k]), rest = list.length - l.length;
  return <section className="card"><h2>{title}</h2><p className="mut">{note}</p>
    {l.length ? <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{l.slice(0, more).map((x, i) => <li key={x.u} className="line"><div className="row sp" style={{ gap: 12, paddingBottom: 6 }}><span className="row" style={{ gap: 12, minWidth: 0 }}><strong className="mut" style={{ width: 24, flex: 'none', textAlign: 'center' }}>{i + 1}</strong><strong className="en" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{x.u}</strong>{x.admin && <span className="chip">أدمن</span>}</span><span style={{ whiteSpace: 'nowrap' }}>{dur(x[k])}</span></div><Meter p={pct(x[k], l[0][k])} /></li>)}</ol> : <p style={{ paddingTop: 10 }}>{none}</p>}
    {l.length > more && <button className="btn gh" onClick={() => setMore(more + 20)}>اعرض كمان</button>}{l.length > 0 && rest > 0 && <p className="mut" style={{ paddingTop: 10 }}>{people(rest)} من غير أي وقت في المدة دي.</p>}</section>;
}

const LISTS = [['mcq', 'MCQ وصح وغلط', 'كل إجابة على السؤال: من الأسئلة أو الكويز أو الامتحان الشامل.'], ['cards', 'فلاش كاردز', 'غلط يعني الطالب قال "لسه بتعلمها" أو وقع في سؤال الكويز بتاعها.'], ['papers', 'الامتحانات', 'من أقل متوسط لأعلى متوسط.'], ['full', 'أسئلة الامتحانات', 'أسئلة الامتحانات الشاملة. اللي اتساب من غير إجابة محسوب غلط.'], ['top', 'أسئلة الأوائل', 'أسئلة امتحانات الأوائل. اللي وقته خلص محسوب غلط.'], ['game', 'لعبة الأسرع', 'اللي وقته خلص محسوب غلط.'], ['essays', 'المقالي', 'من أقل درجة لأعلى درجة.']];
function Wrong({ admins }) {
  const [sub, setSub] = useState('all'), [k, setK] = useState('mcq'), [more, setMore] = useState(10), [v, wait] = useAsk('admin_analysis', { p_subject: sub === 'all' ? null : sub, p_admins: admins }), [, name, note] = LISTS.find(x => x[0] === k);
  const topic = x => v.names[x.s]?.[x.t] || x.t, tag = x => <>{sub === 'all' && <span className="chip en">{subject(x.s)}</span>}{x.t && <span className="chip">{topic(x)}</span>}</>;
  const Item = ({ x, i }) => <li className="line"><div className="row" style={{ alignItems: 'flex-start', gap: 14 }}><strong className="mut" style={{ width: 24, flex: 'none', textAlign: 'center', fontSize: 16 }}>{i + 1}</strong><div className="col" style={{ flex: 1, gap: 8 }}>
    {k === 'papers' ? <strong>{x.kind === 'full' ? 'امتحان شامل' : 'امتحان الأوائل'} {x.no}</strong> : <Html lang="en" style={{ direction: 'ltr', textAlign: 'left', fontWeight: 600 }} h={fmt(x.q, 1)} />}{x.code && <pre className="code">{x.code}</pre>}
    <div className="row wrap" style={{ gap: 8 }}>{tag(x)}</div>
    {k === 'papers' ? <><p>المتوسط <strong>{x.pct}%</strong>، وأقل نسبة {x.low}%. اتحل {times(x.tries)} من {people(x.n)}، و{times(x.failed)} تحت 50%.</p><Meter p={x.pct} /></>
      : k === 'essays' ? <><p>متوسط الدرجة <strong>{Math.round(x.score)}</strong> من 10. اتصحح {times(x.tries)} لـ {people(x.n)}.</p><Meter p={x.score * 10} /></>
      : <><p>{k === 'cards' ? 'اتقلب' : 'اتحل'} <strong>{times(x.asks)}</strong>، واتغلط <strong style={{ color: 'var(--red)' }}>{times(x.misses)}</strong> ({pct(x.misses, x.asks)}%). <span className="mut">وقع فيه {people(x.missed)} من {num(x.n)}{x.still > 0 && `، و${num(x.still)} لسه ماظبطوش`}{x.blank > 0 && `، و${num(x.blank)} سابوه أو وقته خلص`}.</span></p>
        <span className="meter" style={{ display: 'block' }}><i style={{ width: `${pct(x.misses, x.asks)}%`, background: 'var(--red)' }} /></span>
        <details><summary>الإجابة</summary><div className="col" style={{ gap: 8, paddingTop: 10 }}>{k === 'cards' ? <Html lang="en" style={{ direction: 'ltr', textAlign: 'left' }} h={body(x.a, 1)} /> : <><div><span className="mut">الصح: </span><Html as="span" className="en" h={fmt(x.right, 1)} style={{ color: 'var(--ok)', fontWeight: 600 }} /></div>{x.pick && <div><span className="mut">أكتر غلطة اختاروها: </span><Html as="span" className="en" h={fmt(x.pick, 1)} style={{ color: 'var(--red)', fontWeight: 600 }} /></div>}{x.why && <Html h={fmt(x.why)} />}</>}</div></details></>}</div></div></li>;
  return <><Pick label="المادة" v={sub} set={s => { setSub(s); setMore(10); }} items={[['all', 'كل المواد'], ...SUBJECTS.map(s => [s[4], s[0]])]} />
    {!v ? wait : <>
      <Boxes list={[['حلوا أسئلة', num(v.active), `من ${people(v.users)}`], ['إجابات', num(v.answers)], ['منها غلط', num(v.missed), `${pct(v.missed, v.answers)}%`], ['أسئلة وقعوا فيها', v.mcq.length >= 50 ? '50+' : num(v.mcq.length)], ['متوسط الامتحانات', v.papers.length ? `${Math.round(v.papers.reduce((a, p) => a + p.pct * p.tries, 0) / v.papers.reduce((a, p) => a + p.tries, 0))}%` : '-']]} />
      <section className="card"><h2>أضعف المواضيع</h2><p className="mut">نسبة الإجابات الغلط من كل الإجابات في الموضوع.</p>{v.topics.length ? v.topics.slice(0, 8).map(x => <div key={x.s + x.t} className="row line wrap" style={{ gap: '6px 16px' }}><div style={{ flex: '1 1 200px' }}><strong style={{ fontWeight: 600 }}>{topic(x)}</strong>{sub === 'all' && <div className="mut en" style={{ textAlign: 'right' }}>{subject(x.s)}</div>}</div><span className="mut">{num(x.missed)} غلط من {num(x.n)}</span><span className="meter" style={{ flex: '0 1 150px', minWidth: 110 }}><i style={{ width: `${pct(x.missed, x.n)}%`, background: 'var(--red)' }} /></span><strong style={{ width: 48 }}>{pct(x.missed, x.n)}%</strong></div>) : <p style={{ paddingTop: 10 }}>لسه مفيش إجابات غلط هنا.</p>}</section>
      <section className="card col"><h2>أكتر حاجات بيقعوا فيها</h2><Seg v={k} set={x => { setK(x); setMore(10); }} items={LISTS} /><p className="mut">{note}</p>
        {v[k].length ? <><ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{v[k].slice(0, more).map((x, i) => <Item key={x.id} x={x} i={i} />)}</ol>{v[k].length > more && <button className="btn gh" onClick={() => setMore(more + 10)} style={{ alignSelf: 'center' }}>اعرض كمان</button>}</> : <p style={{ padding: '12px 0' }}>لسه مفيش حاجة في {name}. أول ما الطلاب يحلوا هتظهر هنا.</p>}</section></>}</>;
}
