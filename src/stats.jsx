import { Find } from './find.jsx';
import { Suspense, useEffect, useState } from 'react';
import { useKept } from './spot.js';
import { rpc } from './api.js';
import { Wait, Icon, Html, Meter, Seg, num, dur, failText, Owner } from './ui.jsx';
import { fmt, body } from './format.js';
import { SUBJECTS } from './pages.jsx';
import { Totals, Everyone } from './totals.jsx';
import { Line } from './chart.jsx';
import { NEWS, BORN, LIVE, DAY1 } from './news.js';
import { RATES } from './easy.jsx';
import { StudyDays } from './days.jsx';
import { Periods, DayList, isDay } from './daylist.jsx';
import { Confused } from './confused.jsx';
import { Opinions } from './opinions.jsx';
import { Overview } from './overview.jsx';
import { later } from './load.jsx';
import { AfterAnswers } from './after.jsx';
import { HourAnswers } from './hours.jsx';
import { ResultsAdmin } from './goal.jsx';
import { Ratings } from './support.jsx';
import { SupportSeen } from './donated.jsx';
import { Invites } from './invite.jsx';
import { BySubject } from './bysubject.jsx';

// the numbers of the whole site in one look. It was a page of the students until 2026-12-31 (Raouf: nothing of the analysis is for them)
const Numbers = later(() => import('./numbers.jsx'), 'Numbers', 1);

// The analysis page. The server refuses it to anyone who is not an admin.
export const pct = (a, b) => b ? Math.round(100 * a / b) : 0, times = n => `${num(n)} ${n > 2 && n < 11 ? 'مرات' : 'مرة'}`;
export const people = n => n === 1 ? 'طالب واحد' : n === 2 ? 'طالبين' : `${num(n)} ${n < 11 && n > 0 ? 'طلاب' : 'طالب'}`;
const subject = k => SUBJECTS.find(s => s[4] === k)?.[0] || k;
export const date = (d, o) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { ...o, timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
const Pick = ({ label, v, set, items }) => <select aria-label={label} value={v} onChange={e => set(e.target.value)}>{items.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>;
export const Boxes = ({ list }) => <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(140px,45%),1fr))', gap: 20 }}>{list.map(([a, b, c]) => <div key={a}><div className="mut">{a}</div><strong style={{ fontSize: 'clamp(21px,5.6vw,28px)', lineHeight: 1.35, whiteSpace: 'nowrap', display: 'block' }}>{b}</strong>{c && <div className="mut">{c}</div>}</div>)}</div>;
// asks the server again when the choices change
export function useAsk(f, args) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), key = JSON.stringify(args);
  useEffect(() => { let on = true; setV(null); setBad(''); rpc(f, args).then(x => on && setV(x)).catch(e => on && setBad(failText(e))); return () => { on = false; }; }, [f, key]);
  return [v, v ? null : <Wait bad={bad} />];
}

export function Stats({ app }) {
  const [tab, setTab] = useKept('stats.tab', 'now'), [admins, setAdmins] = useKept('stats.admins', false);
  return <><div className="row sp wrap"><h1>تحليل الموقع</h1><span className="chip" style={{ fontSize: 14 }}><Icon n="lock" s={16} />بيظهر للأدمن بس</span></div>
    <Find app={app} where="stats" />
    <div className="row wrap"><div style={{ flex: '1 1 300px' }}><Seg wrap v={tab} set={setTab} items={[['now', 'الملخص'], ['subject', 'كل مادة'], ['site', 'أرقام الموقع'], ['sums', 'الإجماليات'], ['confused', 'مش فاهم'], ['opinions', 'رأي الطلاب'], ['people', 'كل طالب'], ['days', 'كل يوم'], ['study', 'أيام المذاكرة'], ['times', 'مين ذاكر أكتر'], ['wrong', 'بيقعوا في إيه'], ['grades', 'الدرجات'], ['invite', 'الدعوات'], ['support', 'بوب أب الدعم']]} /></div>
      {!['now', 'site', 'grades', 'invite', 'support'].includes(tab) && <label className="row" style={{ gap: 8, minHeight: 44, cursor: 'var(--cur-on, pointer)' }}><input type="checkbox" checked={admins} onChange={e => setAdmins(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--pri)' }} />احسب الأدمن معاهم</label>}</div>
    {tab === 'now' ? <Overview app={app} /> : tab === 'subject' ? <BySubject admins={admins} /> : tab === 'site' ? <Suspense fallback={<Wait />}><Numbers inside /></Suspense> : tab === 'grades' ? <ResultsAdmin numbers /> : tab === 'invite' ? <Invites /> : tab === 'support' ? <SupportSeen /> : tab === 'confused' ? <Confused admins={admins} /> : tab === 'opinions' ? <><Opinions admins={admins} /><Ratings /><AfterAnswers /><HourAnswers numbers /></> : tab === 'sums' ? <Totals admins={admins} /> : tab === 'people' ? <Everyone admins={admins} /> : tab === 'days' ? <Days admins={admins} /> : tab === 'study' ? <StudyDays admins={admins} /> : tab === 'times' ? <Times admins={admins} /> : <Wrong admins={admins} />}</>;
}

const KIND = [['users', 'اللي دخلوا'], ['peak', 'أونلاين مع بعض'], ['secs', 'الوقت على الموقع'], ['study', 'وقت المذاكرة'], ['answers', 'أسئلة اتحلت'], ['wrong', 'إجابات غلط'], ['new', 'حسابات جديدة']];
const clock = t => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(new Date(t));
const SPANS = [['1', 'آخر يوم'], ['3', '3 أيام'], ['7', '7 أيام'], ['90', '3 شهور'], ['365', 'سنة']], cairo = (t, o) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { ...o, timeZone: 'Africa/Cairo' }).format(new Date(t));
const dayOf = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }), hourOf = t => Math.floor(new Date(t) / 36e5);
// the line: day by day, or hour by hour for the last day. The triangles under it are the updates that went live then
function Trend({ days, hours, k }) {
  const say = k === 'secs' || k === 'study' ? dur : x => k === 'users' ? people(x) : num(x), read = d => k === 'peak' ? d.peak?.n || 0 : d[k], news = f => NEWS.filter(([t]) => f(t)).map(x => x[1]);
  const raw = hours ? hours.map(h => ({ key: h.at, tick: `\u2067${cairo(h.at, { hour: 'numeric' })}\u2069`, name: `${cairo(h.at, { weekday: 'long' })}، من ${clock(h.at)} لـ ${clock(+new Date(h.at) + 36e5)}`, v: read(h), news: news(t => hourOf(t) === hourOf(h.at)) }))
    : days.map(d => ({ key: d.day, tick: `${+d.day.slice(8)}/${+d.day.slice(5, 7)}`, name: date(d.day, { weekday: 'long', day: 'numeric', month: 'long' }), v: read(d), news: news(t => dayOf(t) === d.day) }));
  const timed = k === 'secs' || k === 'study'; return <Line label={KIND.find(x => x[0] === k)[1]} say={say} axis={timed ? x => num(Math.round(x / 60)) : num} unit={timed ? 60 : 1} points={raw} />;
}
function Days({ admins }) {
  const [n, setN] = useState('7'), [k, setK] = useState('users'), [v, wait] = useAsk('admin_days', { p_days: n === '1' ? 7 : +n, p_admins: admins }), [hours, waitH] = useAsk('admin_hours', { p_admins: admins });
  if (!v || !hours) return v ? waitH : wait;
  // nothing before the site was made
  const D = v.days.filter(d => d.day >= DAY1), t = D[0], y = D[1], sum = f => D.reduce((a, d) => a + d[f], 0), hourly = Math.max(1, ...v.hours), subs = SUBJECTS.filter(s => v.subjects[s[4]]).sort((a, b) => v.subjects[b[4]].secs - v.subjects[a[4]].secs), most = Math.max(1, ...subs.map(s => v.subjects[s[4]].secs));
  const Bars = ({ list, top, h = 170 }) => <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: h + 24 }}>{list.map(([key, x, tip, mark]) => <div key={key} title={tip} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>{x > 0 && <span style={{ fontSize: 12, lineHeight: '20px', visibility: x === top || list.length <= 14 ? 'visible' : 'hidden' }}>{num(x)}</span>}<div style={{ width: '100%', maxWidth: 36, height: Math.max(x > 0 ? 4 : 1, h * x / top), background: x > 0 ? 'var(--pri)' : 'var(--line)', borderRadius: x > 0 ? '4px 4px 0 0' : 0, opacity: mark ? 1 : .72 }} /></div>)}</div>;
  return <>
    <EveryDay admins={admins} />
    <Boxes list={[['أكتر عدد أونلاين مع بعض النهارده', num(t.peak?.n), t.peak?.n ? `الساعة ${clock(t.peak.at)}` : 'لسه محدش دخل'], ['أعلى رقم من الأول', num(v.best?.n), v.best?.n ? `${new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' }).format(new Date(v.best.at))}، الساعة ${clock(v.best.at)}` : '']]} />
    <Boxes list={[['دخلوا النهارده', num(t.users), y && `امبارح ${num(y.users)}`], ['وقتهم على الموقع', dur(t.secs), t.users ? `${dur(t.secs / t.users)} لليوزر في المتوسط` : y && `امبارح ${dur(y.secs)}`], ['منه مذاكرة', dur(t.study), y && `امبارح ${dur(y.study)}`], ['أسئلة اتحلت', num(t.answers), t.answers ? `${num(t.wrong)} غلط (${pct(t.wrong, t.answers)}%)` : y && `امبارح ${num(y.answers)}`], ['حسابات جديدة', num(t.new), y && `امبارح ${num(y.new)}`]]} />
    <section className="card col"><h2>{n === '1' ? 'ساعة بساعة' : 'يوم بيوم'}</h2>
      <Seg v={n} set={x => { setN(x); if (x === '1' && k === 'peak') setK('users'); }} items={SPANS} />
      <Pick label="الرسم بيوضح إيه" v={k} set={setK} items={KIND.filter(x => n !== '1' || x[0] !== 'peak')} />
      <Trend days={[...D].reverse()} hours={n === '1' ? hours : null} k={k} />
      {n !== '1' && D.length < +n && <p className="mut">الموقع اتعمل يوم 25 ديسمبر، فالرسم بيبدأ من عنده وبيطول كل يوم.</p>}
      <details><summary>كل الأرقام في جدول</summary>{n === '1' ? <div style={{ overflowX: 'auto' }}><table style={{ minWidth: 620 }}><thead><tr>{['الساعة', 'يوزرز', 'جداد', 'على الموقع', 'مذاكرة', 'أسئلة', 'غلط'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{[...hours].reverse().map(h => <tr key={h.at}><td>{cairo(h.at, { weekday: 'long', hour: 'numeric' })}</td><td><strong>{num(h.users)}</strong></td><td>{num(h.new)}</td><td>{dur(h.secs)}</td><td>{dur(h.study)}</td><td>{num(h.answers)}</td><td>{num(h.wrong)}</td></tr>)}</tbody></table></div> :
      <div style={{ overflowX: 'auto' }}><table style={{ minWidth: 980 }}><thead><tr>{['اليوم', 'يوزرز', 'أونلاين مع بعض', 'جداد', 'على الموقع', 'مذاكرة', 'أسئلة', 'غلط', 'كروت', 'امتحانات', 'ألعاب', 'مقالي', 'نقط'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{D.map(d => <tr key={d.day}><td>{date(d.day, { weekday: 'long', day: 'numeric', month: 'short' })}</td><td><strong>{num(d.users)}</strong></td><td>{d.peak?.n ? <><strong>{num(d.peak.n)}</strong> <span className="mut">({clock(d.peak.at)})</span></> : d.peak ? 0 : '-'}</td><td>{num(d.new)}</td><td>{dur(d.secs)}</td><td>{dur(d.study)}</td><td>{num(d.answers)}</td><td>{num(d.wrong)}{d.answers > 0 && <span className="mut"> ({pct(d.wrong, d.answers)}%)</span>}</td><td>{num(d.cards)}</td><td>{num(d.exams)}</td><td>{num(d.games)}</td><td>{num(d.essays)}</td><td>{num(d.pts)}</td></tr>)}<tr>{['المجموع', '', '', num(sum('new')), dur(sum('secs')), dur(sum('study')), num(sum('answers')), num(sum('wrong')), num(sum('cards')), num(sum('exams')), num(sum('games')), num(sum('essays')), num(sum('pts'))].map((x, i) => <td key={i}><strong>{x}</strong></td>)}</tr></tbody></table></div>}
      <p className="mut">الوقت على الموقع بدأ يتحسب يوم 25 ديسمبر، واللي قبله وقت مذاكرة بس. {v.best && `أونلاين مع بعض بدأ يتحسب يوم ${date(v.best.from, { day: 'numeric', month: 'long' })}، واليوزر بيتحسب أونلاين لو استخدم الموقع في آخر دقيقتين. `}اللي مسح حسابه أرقامه بتفضل محسوبة هنا.</p></details></section>
    <div className="g2" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(340px,100%),1fr))' }}>
      <section className="card col"><h2>بيذاكروا الساعة كام</h2><p className="mut">كل ساعة وعدد اللي جمعوا نقط فيها، في المدة كلها.</p><div style={{ direction: 'ltr' }}><Bars h={110} top={hourly} list={v.hours.map((x, h) => [h, x, `${h}:00: ${x}`, true])} /><div style={{ display: 'flex', borderTop: '1px solid var(--line)', paddingTop: 6 }} aria-hidden="true">{['12 ص', '6 ص', '12 م', '6 م'].map(x => <span key={x} className="mut" style={{ flex: 1, direction: 'rtl', textAlign: 'left', fontSize: 12 }}>{x}</span>)}</div></div></section>
      <section className="card col"><h2>وقت كل مادة</h2>{subs.length ? <div>{subs.map(s => { const x = v.subjects[s[4]]; return <div key={s[4]} className="line"><div className="row sp wrap" style={{ gap: '2px 12px', paddingBottom: 6 }}><strong className="en" style={{ fontWeight: 600 }}>{s[0]}</strong><span className="mut">{dur(x.secs)}، {people(x.users)}</span></div><Meter p={pct(x.secs, most)} /></div>; })}</div> : <p className="mut">لسه محدش ذاكر في المدة دي.</p>}</section></div>
    <About /></>;
}

// every day with its date and numbers, the total on top, and who earned the most
const DAY_COLS = [{ k: 'pts', name: 'النقط' }, { k: 'study', name: 'وقت المذاكرة', say: dur }, { k: 'secs', name: 'وقتهم على الموقع', say: dur }, { k: 'users', name: 'دخلوا', avg: true }, { k: 'first', name: 'نقط الأول' },
  { k: 'answers', name: 'أسئلة' }, { k: 'wrong', name: 'إجابات غلط' }, { k: 'cards', name: 'كروت' }, { k: 'exams', name: 'امتحانات' }, { k: 'games', name: 'ألعاب' }, { k: 'essays', name: 'مقالي' }, { k: 'new', name: 'حسابات جديدة' }];
const Firsts = ({ title, list }) => list.length > 0 && <div className="col" style={{ gap: 6 }}><span className="mut">{title}</span>{list.slice(0, 3).map((x, i) => <div key={x.u + i} className="row sp" style={{ gap: 12 }}><span className="row" style={{ gap: 8, minWidth: 0 }}><span>{['🥇', '🥈', '🥉'][i]}</span><strong className="en" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{x.u}</strong><Owner u={x.u} />{x.gone && <span className="chip">اتمسح</span>}</span><span style={{ whiteSpace: 'nowrap' }}>{`${num(x.pts)} نقطة`}</span></div>)}</div>;
// the most points over several days together
const leaders = days => Object.values(days.reduce((all, d) => { for (const x of d.who || []) (all[x.u] ||= { ...x, pts: 0 }).pts += x.pts; return all; }, {})).sort((a, b) => b.pts - a.pts || a.u.localeCompare(b.u));
function EveryDay({ admins }) {
  const [v, wait] = useAsk('admin_days', { p_days: 366, p_admins: admins }); if (!v) return wait;
  return <DayList id="stats.days" days={v.days.map(d => ({ ...d, first: d.who?.[0]?.pts || 0 }))} cols={DAY_COLS} more={d => <Firsts title="الأوائل في اليوم" list={d.who || []} />} top={list => <Firsts title="الأوائل في المدة دي" list={leaders(list)} />} />;
}

// when the site was made, and everything that was added since
function About() {
  const [all, setAll] = useState(false), days = Math.floor((Date.parse(dayOf(Date.now())) - Date.parse(DAY1)) / 864e5) + 1, list = [...NEWS].reverse(), when = t => cairo(t, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  return <div className="g2" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(340px,100%),1fr))' }}>
    <section className="card col"><h2>نبذة عن الموقع</h2><p>MTI-Study موقع مذاكرة مجاني لطلاب سنة تالتة، فيه {num(SUBJECTS.length)} مواد.</p><div><div className="mut">اتعمل</div><strong>{when(BORN)}</strong></div><div><div className="mut">اتنشر للطلاب</div><strong>{when(LIVE)}</strong></div><div><div className="mut">عمره</div><strong>{num(days)} {days > 2 && days < 11 ? 'أيام' : 'يوم'}</strong></div></section>
    <section className="card"><h2>التحديثات</h2><p className="mut">كل حاجة نزلت ومعادها. المثلث تحت الرسم بيوضح نزلت إمتى.</p>{(all ? list : list.slice(0, 6)).map(([t, x]) => <div key={t} className="row line sp wrap" style={{ gap: '2px 14px' }}><span>{x}</span><span className="mut">{cairo(t, { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}</span></div>)}{!all && list.length > 6 && <button className="btn gh" onClick={() => setAll(true)} style={{ marginTop: 12 }}>اعرض الكل ({num(list.length)})</button>}</section></div>;
}

// everyone in order: first by study time, then by all the time on the site
const SPAN = [['1', 'النهارده'], ['3', 'آخر 3 أيام'], ['7', 'آخر 7 أيام'], ['all', 'من الأول']];
function Times({ admins }) {
  const [n, setN] = useState('all'), [v, wait] = useAsk('admin_times', isDay(n) ? { p_day: n, p_admins: admins } : { p_days: n === 'all' ? null : +n, p_admins: admins });
  return <><Periods items={SPAN} v={n} set={setN} />{!v ? wait : <><Top key={'a' + n + admins} list={v} k="study" title="الأكتر مذاكرة" note="وقت المذاكرة جوه المواد بس، من الأكتر للأقل." none="لسه محدش ذاكر في المدة دي." /><Top key={'b' + n + admins} list={v} k="site" title="الأكتر وقت على الموقع" note="كل الوقت على الموقع بالمذاكرة، من الأكتر للأقل. بدأ يتحسب يوم 25 ديسمبر." none="لسه محدش دخل في المدة دي." /></>}</>;
}
function Top({ list, k, title, note, none }) {
  const [more, setMore] = useState(20), l = list.filter(x => x[k] > 0).sort((a, b) => b[k] - a[k]), rest = list.length - l.length;
  return <section className="card"><h2>{title}</h2><p className="mut">{note}</p>
    {l.length ? <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{l.slice(0, more).map((x, i) => <li key={x.u + i} className="line"><div className="row sp" style={{ gap: 12, paddingBottom: 6 }}><span className="row" style={{ gap: 12, minWidth: 0 }}><strong className="mut" style={{ width: 24, flex: 'none', textAlign: 'center' }}>{i + 1}</strong><strong className="en" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{x.u}</strong><Owner u={x.u} />{x.admin && <span className="chip">أدمن</span>}{x.gone && <span className="chip">اتمسح</span>}</span><span style={{ whiteSpace: 'nowrap' }}>{dur(x[k])}</span></div><Meter p={pct(x[k], l[0][k])} /></li>)}</ol> : <p style={{ paddingTop: 10 }}>{none}</p>}
    {l.length > more && <button className="btn gh" onClick={() => setMore(more + 20)}>اعرض كمان</button>}{l.length > 0 && rest > 0 && <p className="mut" style={{ paddingTop: 10 }}>{people(rest)} من غير أي وقت في المدة دي.</p>}</section>;
}

const LISTS = [['mcq', 'MCQ وصح وغلط', 'كل إجابة على السؤال: من الأسئلة أو الكويز أو الامتحان الشامل.'], ['cards', 'فلاش كاردز', 'غلط يعني الطالب قال "لسه بتعلمها" أو وقع في سؤال الكويز بتاعها.'], ['papers', 'الامتحانات', 'من أقل متوسط لأعلى متوسط.'], ['full', 'أسئلة الامتحانات', 'أسئلة الامتحانات الشاملة. اللي اتساب من غير إجابة محسوب غلط.'], ['top', 'أسئلة الأوائل', 'أسئلة امتحانات الأوائل. اللي وقته خلص محسوب غلط.'], ['game', 'لعبة الأسرع', 'اللي وقته خلص محسوب غلط.'], ['essays', 'المقالي', 'من أقل درجة لأعلى درجة.']];
// exactly where they fall in one subject: the small topics, the question that hurt most in each, and what the survey said about its easy explanation
const MARK = { explain: 'الشرح', questions: 'الأسئلة' };
// the names behind one question or card, with how often each one missed it
const Names = ({ list }) => list?.length > 0 && <div className="row wrap" style={{ gap: 8 }}><span className="mut">مين وقع فيه:</span>{list.map((x, i) => <span key={x.u + i} className="chip"><span className="en">{x.u}</span><Owner u={x.u} small />{x.n > 1 && <span className="en">×{x.n}</span>}{x.gone && <span className="mut">اتمسح</span>}</span>)}</div>;
function Students({ list }) {
  const [more, setMore] = useState(20);
  return <section className="card"><h2>كل طالب وقع في كام سؤال</h2><p className="mut">عدد الأسئلة والكروت المختلفة اللي غلط فيها، وفي أنهي مادة. من الأكتر للأقل.</p>
    {list.length ? <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{list.slice(0, more).map((x, i) => <li key={x.u + i} className="line col" style={{ gap: 8 }}><div className="row sp wrap" style={{ gap: '4px 14px' }}><span className="row" style={{ gap: 12, minWidth: 0 }}><strong className="mut" style={{ width: 24, flex: 'none', textAlign: 'center' }}>{i + 1}</strong><strong className="en" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{x.u}</strong><Owner u={x.u} />{x.gone && <span className="chip">اتمسح</span>}</span><span><strong style={{ color: 'var(--red)' }}>{num(x.qs)}</strong> سؤال، {num(x.cards)} كارت</span></div>
      <div className="row wrap" style={{ gap: 8 }}>{Object.entries(x.subs).sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]).map(([k, [q, c]]) => <span key={k} className="chip"><span className="en">{subject(k)}</span><span>{num(q)} سؤال{c > 0 && `، ${num(c)} كارت`}</span></span>)}</div></li>)}</ol> : <p style={{ paddingTop: 10 }}>لسه محدش غلط.</p>}
    {list.length > more && <button className="btn gh" onClick={() => setMore(more + 20)}>اعرض كمان</button>}</section>;
}
function Weak({ sub, admins, who }) {
  const [more, setMore] = useState(8), [v, wait] = useAsk('admin_weak', { p_subject: sub, p_admins: admins }); if (!v) return wait;
  return <section className="card"><h2>بيقعوا فين بالظبط</h2><p className="mut">المواضيع الصغيرة اللي فيها إجابات غلط بس، من الأكتر للأقل.</p>{v.slice(0, more).map((x, i) => <div key={x.id} className="line col" style={{ gap: 8 }}><div className="row sp wrap" style={{ gap: '4px 14px' }}><span className="row" style={{ gap: 12 }}><strong className="mut" style={{ width: 24, textAlign: 'center' }}>{i + 1}</strong><strong className="en" style={{ fontWeight: 600 }}>{x.title[0]}</strong>{x.easy && <span className="chip">له شرح أسهل</span>}</span><span><strong style={{ color: 'var(--red)' }}>{num(x.misses)}</strong> غلط من {num(x.asks)} ({pct(x.misses, x.asks)}%)، {people(x.n)}</span></div>
      <span className="meter" style={{ display: 'block' }}><i style={{ '--p': pct(x.misses, x.asks), background: 'var(--red)' }} /></span>
      {Object.keys(MARK).filter(m => x.votes[m]).map(m => <p key={m}><span className="mut">رأيهم في {MARK[m]}: </span>{RATES.map(([, e, t], j) => <span key={t} style={{ marginInlineEnd: 14 }}>{e} {t} <strong>{x.votes[m][j]}</strong></span>)}</p>)}
      <details><summary>أكتر سؤال وقعوا فيه</summary><div className="col" style={{ gap: 8, paddingTop: 8 }}><Html lang="en" style={{ direction: 'ltr', textAlign: 'left', fontWeight: 600 }} h={fmt(x.q, 1)} />{x.code && <pre className="code">{x.code}</pre>}<div><span className="mut">الصح: </span><Html as="span" className="en" h={fmt(x.right, 1)} style={{ color: 'var(--ok)', fontWeight: 600 }} /> <span className="mut">(وقع فيه {people(x.qn)})</span></div><Names list={who?.mcq?.[x.qid]} /></div></details></div>)}
    {!v.length && <p style={{ paddingTop: 10 }}>لسه مفيش غلطات متسجلة على مواضيع المادة دي.</p>}{v.length > more && <button className="btn gh" onClick={() => setMore(more + 10)} style={{ marginTop: 12 }}>اعرض كمان</button>}</section>;
}
// the topics from the most missed to the least, and inside each what is missed: MCQ, true or false, or cards
const SORTS = [['mcq', 'MCQ'], ['tf', 'صح وغلط'], ['cards', 'فلاش كاردز']];
function TopicMisses({ sub, admins }) {
  const [pick, setPick] = useState(''), [v, wait] = useAsk('admin_topics', { p_subject: sub === 'all' ? null : sub, p_admins: admins });
  useEffect(() => setPick(''), [sub]);
  if (!v) return wait;
  const key = x => x.s + '|' + x.t, list = v.filter(x => !pick || key(x) === pick);
  return <section className="card col"><h2>أكتر المواضيع اللي بيقعوا فيها</h2><p className="mut">مترتبة بعدد الإجابات الغلط، من الأكتر للأقل. الأرقام من الأسئلة والكويز والامتحان الشامل والكروت.</p>
    {v.length > 1 && <Pick label="الموضوع" v={pick} set={setPick} items={[['', 'كل المواضيع'], ...v.map(x => [key(x), sub === 'all' ? `${subject(x.s)}: ${x.name}` : x.name])]} />}
    {list.map(x => <TopicRow key={key(x) + pick} x={x} i={v.indexOf(x)} all={sub === 'all'} open={!!pick} />)}
    {!v.length && <p>لسه مفيش إجابات غلط هنا.</p>}</section>;
}
function TopicRow({ x, i, all, open }) {
  const has = SORTS.filter(([k]) => x.kinds[k]), most = [...has].sort((a, b) => x.kinds[b[0]].misses - x.kinds[a[0]].misses)[0], [k, setK] = useState(most[0]), [show, setShow] = useState(open), y = x.kinds[k];
  return <div className="line col" style={{ gap: 10 }}>
    <div className="row sp wrap" style={{ gap: '4px 14px' }}><span className="row" style={{ gap: 12, minWidth: 0 }}><strong className="mut" style={{ width: 24, flex: 'none', textAlign: 'center' }}>{i + 1}</strong><strong style={{ fontSize: 18, fontWeight: 600 }}>{x.name}</strong>{all && <span className="chip en">{subject(x.s)}</span>}</span><span><strong style={{ color: 'var(--red)' }}>{num(x.misses)}</strong> غلط من {num(x.asks)} ({pct(x.misses, x.asks)}%)، {people(x.n)}</span></div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>{SORTS.map(([s, n]) => { const z = x.kinds[s]; return <div key={s} style={{ textAlign: 'center', borderRadius: 10, padding: '8px 4px', background: 'var(--soft)' }}><div className="mut">{n}</div>{z ? <><strong style={{ fontSize: 20, color: z.misses ? 'var(--red)' : 'inherit' }}>{num(z.misses)}</strong><div className="mut" style={{ fontSize: 13 }}>غلط، {pct(z.misses, z.asks)}%</div></> : <div className="mut">لسه</div>}</div>; })}</div>
    <p>أكتر حاجة بيقعوا فيها هنا: <strong>{most[1]}</strong></p>
    <button onClick={() => setShow(!show)} aria-expanded={show} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5, alignSelf: 'flex-start' }}>{show ? 'اقفل' : 'وريني بيقعوا في إيه بالظبط'}</button>
    {show && <><Seg v={k} set={setK} items={has} />{y.top.length ? y.top.map(q => <div key={q.id} className="col" style={{ gap: 8 }}><Html lang="en" style={{ direction: 'ltr', textAlign: 'left', fontWeight: 600 }} h={fmt(q.q, 1)} />{q.code && <pre className="code">{q.code}</pre>}
      <div><span className="mut">الصح: </span>{k === 'cards' ? <Html lang="en" style={{ direction: 'ltr', textAlign: 'left' }} h={body(q.right, 1)} /> : <Html as="span" className="en" h={fmt(q.right, 1)} style={{ color: 'var(--ok)', fontWeight: 600 }} />}</div>
      <p><strong style={{ color: 'var(--red)' }}>{num(q.misses)}</strong> غلط من {num(q.asks)}</p><Names list={q.who} /></div>) : <p className="mut">مفيش غلطات في النوع ده.</p>}</>}</div>;
}
function Wrong({ admins }) {
  const [sub, setSub] = useState(SUBJECTS[0][4]), [k, setK] = useState('mcq'), [more, setMore] = useState(10), [v, wait] = useAsk('admin_analysis', { p_subject: sub === 'all' ? null : sub, p_admins: admins }), [names, waitN] = useAsk('admin_missers', { p_subject: sub === 'all' ? null : sub, p_admins: admins }), [, name, note] = LISTS.find(x => x[0] === k);
  const topic = x => v.names[x.s]?.[x.t] || x.t, tag = x => <>{sub === 'all' && <span className="chip en">{subject(x.s)}</span>}{x.t && <span className="chip">{topic(x)}</span>}</>;
  const Item = ({ x, i }) => <li className="line"><div className="row" style={{ alignItems: 'flex-start', gap: 14 }}><strong className="mut" style={{ width: 24, flex: 'none', textAlign: 'center', fontSize: 16 }}>{i + 1}</strong><div className="col" style={{ flex: 1, gap: 8 }}>
    {k === 'papers' ? <strong>{x.kind === 'full' ? 'امتحان شامل' : 'امتحان الأوائل'} {x.no}</strong> : <Html lang="en" style={{ direction: 'ltr', textAlign: 'left', fontWeight: 600 }} h={fmt(x.q, 1)} />}{x.code && <pre className="code">{x.code}</pre>}
    <div className="row wrap" style={{ gap: 8 }}>{tag(x)}</div>
    {k === 'papers' ? <><p>المتوسط <strong>{x.pct}%</strong>، وأقل نسبة {x.low}%. اتحل {times(x.tries)} من {people(x.n)}، و{times(x.failed)} تحت 50%.</p><Meter p={x.pct} /></>
      : k === 'essays' ? <><p>متوسط الدرجة <strong>{Math.round(x.score)}</strong> من 10. اتصحح {times(x.tries)} لـ {people(x.n)}.</p><Meter p={x.score * 10} /></>
      : <><p>{k === 'cards' ? 'اتقلب' : 'اتحل'} <strong>{times(x.asks)}</strong>، واتغلط <strong style={{ color: 'var(--red)' }}>{times(x.misses)}</strong> ({pct(x.misses, x.asks)}%). <span className="mut">وقع فيه {people(x.missed)} من {num(x.n)}{x.still > 0 && `، و${num(x.still)} لسه ماظبطوش`}{x.blank > 0 && `، و${num(x.blank)} سابوه أو وقته خلص`}.</span></p>
        <span className="meter" style={{ display: 'block' }}><i style={{ '--p': pct(x.misses, x.asks), background: 'var(--red)' }} /></span>
        <Names list={names?.who[k]?.[x.id]} />
        <details><summary>الإجابة</summary><div className="col" style={{ gap: 8, paddingTop: 10 }}>{k === 'cards' ? <Html lang="en" style={{ direction: 'ltr', textAlign: 'left' }} h={body(x.a, 1)} /> : <><div><span className="mut">الصح: </span><Html as="span" className="en" h={fmt(x.right, 1)} style={{ color: 'var(--ok)', fontWeight: 600 }} /></div>{x.pick && <div><span className="mut">أكتر غلطة اختاروها: </span><Html as="span" className="en" h={fmt(x.pick, 1)} style={{ color: 'var(--red)', fontWeight: 600 }} /></div>}{x.why && <Html h={fmt(x.why)} />}</>}</div></details></>}</div></div></li>;
  return <><div role="group" aria-label="المادة" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(148px,1fr))', gap: 8 }}>{[...SUBJECTS.map(s => [s[4], s[0]]), ['all', 'كل المواد']].map(([s, n]) => <button key={s} className={`btn ${s === 'all' ? '' : 'en '}${s === sub ? '' : 'gh'}`} aria-pressed={s === sub} onClick={() => { setSub(s); setMore(10); }} style={{ fontSize: 13, lineHeight: 1.35, padding: '6px 8px', justifyContent: 'center', textAlign: 'center', whiteSpace: 'normal' }}>{n}</button>)}</div>
    <TopicMisses key={'t' + admins} sub={sub} admins={admins} />
    {names ? <Students key={'s' + admins} list={names.students} /> : waitN}
    {sub !== 'all' && <Weak key={sub} sub={sub} admins={admins} who={names?.who} />}
    {!v ? wait : <>
      <Boxes list={[['حلوا أسئلة', num(v.active), `من ${people(v.users)}`], ['إجابات', num(v.answers)], ['منها غلط', num(v.missed), `${pct(v.missed, v.answers)}%`], ['أسئلة وقعوا فيها', v.mcq.length >= 50 ? '50+' : num(v.mcq.length)], ['متوسط الامتحانات', v.papers.length ? `${Math.round(v.papers.reduce((a, p) => a + p.pct * p.tries, 0) / v.papers.reduce((a, p) => a + p.tries, 0))}%` : '-']]} />
      <section className="card col"><h2>أكتر حاجات بيقعوا فيها</h2><Seg v={k} set={x => { setK(x); setMore(10); }} items={LISTS} /><p className="mut">{note}</p>
        {v[k].length ? <><ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{v[k].slice(0, more).map((x, i) => <Item key={x.id} x={x} i={i} />)}</ol>{v[k].length > more && <button className="btn gh" onClick={() => setMore(more + 10)} style={{ alignSelf: 'center' }}>اعرض كمان</button>}</> : <p style={{ padding: '12px 0' }}>لسه مفيش حاجة في {name}. أول ما الطلاب يحلوا هتظهر هنا.</p>}</section></>}</>;
}
