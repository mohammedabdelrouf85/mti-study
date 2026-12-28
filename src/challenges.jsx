import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { I3 } from './fx.jsx';
import { WheelCard } from './wheel.jsx';
import { Icon, Avatar, Meter, Seg, Wait, num, pts, dur, failText, Owner } from './ui.jsx';

// Study challenges: hours of real study a day, for some days. A public one is made by the admin, a solo one by the student.
// The quiz between two students is another thing: duel.jsx.
const hours = n => n === 1 ? 'ساعة واحدة' : n === 2 ? 'ساعتين' : `${n} ساعات`, days = n => n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : `${n} ${n < 11 ? 'أيام' : 'يوم'}`;
const date = d => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
const span = x => (Date.parse(x.ends) - Date.parse(x.starts)) / 864e5 + 1;
const what = x => x.need === 1 ? `${hours(x.hours)} مذاكرة في يوم` : span(x) > x.need ? `${hours(x.hours)} مذاكرة في اليوم، في ${days(x.need)}` : `${hours(x.hours)} مذاكرة كل يوم لمدة ${days(x.need)}`;
const time = x => x.starts === x.ends ? date(x.starts) : `من ${date(x.starts)} لـ ${date(x.ends)}`;
const Title = ({ x }) => <><strong style={{ display: 'block', fontSize: 18, fontWeight: 600, overflowWrap: 'anywhere' }}>{x.name || what(x)}</strong>{x.name && <span style={{ display: 'block' }}>{what(x)}</span>}</>;
const link = { minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 }, grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(320px,100%),1fr))', gap: 14 };
const STATE = { on: ['شغال', 'var(--pri)'], soon: ['لسه مابدأش', 'var(--mut)'], done: ['خلّصه', 'var(--ok)'], over: ['ماكملش', 'var(--mut)'] };

// one that the student is in
function Mine({ x, busy, leave, today }) {
  const [sure, setSure] = useState(false), goal = x.hours * 3600, ok = x.today >= goal;
  return <div className="card col" style={{ gap: 10 }}><div className="row sp" style={{ alignItems: 'flex-start' }}><div style={{ flex: 1 }}><Title x={x} /><span className="mut">{x.c ? 'تحدي عام' : 'تحدي فردي'} · {time(x)}</span></div><span className="chip">{pts(x.pts)}</span></div>
    {x.state === 'soon' ? <p>بيبدأ {Date.parse(x.starts) - Date.parse(today) === 864e5 ? 'بكرة' : date(x.starts)}.</p> : <div><div className="row sp" style={{ paddingBottom: 6 }}><span>{ok ? 'النهارده اتحسب' : <>النهارده <strong>{dur(x.today || 0)}</strong> من {hours(x.hours)}</>}</span>{x.need > 1 && <span className="mut">خلصت {num(x.met)} من {days(x.need)}</span>}</div><Meter p={Math.min(100, Math.floor(100 * (x.today || 0) / goal))} /></div>}
    <button disabled={busy} onClick={() => sure ? leave(x.id) : setSure(true)} style={{ ...link, alignSelf: 'flex-start', color: sure ? 'var(--red)' : 'var(--mut)' }}>{sure ? 'متأكد؟ اخرج منه' : 'اخرج من التحدي'}</button></div>;
}

// one that is open for everyone
function Open({ x, busy, join, see }) {
  return <div className="card col" style={{ gap: 10 }}><div className="row sp" style={{ alignItems: 'flex-start' }}><div style={{ flex: 1 }}><Title x={x} /><span className="mut">{time(x)}</span></div><span className="chip">{pts(x.pts)}</span></div>
    {x.n > 0 ? <details><summary style={{ color: 'inherit', fontWeight: 500, gap: 6, textDecoration: 'underline', textUnderlineOffset: 5 }}>{x.n === 1 ? 'دخله طالب واحد' : x.n === 2 ? 'دخله طالبين' : `دخله ${num(x.n)} ${x.n < 11 ? 'طلاب' : 'طالب'}`}{x.done > 0 && `، وخلّصه ${num(x.done)}`}</summary>
      {x.who.map(p => <button key={p.u} className="row line" onClick={() => see(p.u)} style={{ width: '100%', paddingBlock: 8 }}><Avatar u={p.u} s={32} /><span className="en" style={{ flex: 1, textAlign: 'right', overflowWrap: 'anywhere' }}>{p.u}<Owner u={p.u} />{p.me && <span className="mut"> (انت)</span>}</span><span style={{ color: p.ok ? 'var(--ok)' : 'var(--mut)', fontWeight: 600, fontSize: 14 }}>{p.ok ? 'خلّصه' : x.need > 1 ? `${num(p.met)} من ${days(x.need)}` : 'شغال'}</span></button>)}{x.n > x.who.length && <p className="mut" style={{ paddingTop: 8 }}>دول أول {num(x.who.length)}.</p>}</details> : <p className="mut">لسه محدش دخله. ابدأ انت.</p>}
    {x.in ? <p style={{ fontWeight: 600, color: 'var(--ok)', minHeight: 48, display: 'flex', alignItems: 'center' }}>انت جوه التحدي ده</p> : <button className="btn" disabled={busy || !x.can} onClick={() => join(x.id)} style={{ alignSelf: 'flex-start' }}>{x.can ? 'ادخل التحدي' : 'الوقت الفاضل مايكفيش'}</button>}</div>;
}

export function Challenges({ app }) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), [busy, setBusy] = useState(false), [h, setH] = useState(3), [d, setD] = useState(1), [said, setSaid] = useState('');
  const load = () => rpc('challenges').then(x => { setV(x); setBad(''); }).catch(e => setBad(failText(e)));
  // the seconds that were not sent yet go first, so the page shows them
  useEffect(() => { app.flush().then(load); const i = setInterval(() => !document.hidden && load(), 60000); return () => clearInterval(i); }, []);
  const does = (name, args, words) => app.act(async () => { setSaid(''); try { await rpc(name, args); setSaid(words); } finally { await load(); } app.refresh(); }, setBusy);
  const on = v?.mine.filter(x => ['on', 'soon'].includes(x.state)) || [], old = v?.mine.filter(x => ['done', 'over'].includes(x.state)) || [], solo = on.some(x => !x.c);
  return <>
    <section className="col" style={{ gap: 6 }}><p style={{ fontSize: 17 }}>ذاكر عدد ساعات معين كل يوم، ولما تخلّص التحدي تاخد نقط زيادة. ادخل تحدي عام مع زمايلك، أو اتحدى نفسك.</p>{v && <p style={{ fontWeight: 600 }}>كل ساعة في التحدي بـ {pts(v.rate)}، فالأكبر نقطه أكتر.</p>}</section>
    <WheelCard app={app} />
    {!v ? <Wait bad={bad} again={load} /> : <>
      <p role="status" style={said ? { color: 'var(--ok)', fontWeight: 600 } : { display: 'none' }}>{said}</p>
      {on.length > 0 && <section className="col"><h2>تحدياتك الشغالة</h2><div style={grid}>{on.map(x => <Mine key={x.id} x={x} today={v.today} busy={busy} leave={i => does('challenge_leave', { p_id: i }, 'خرجت من التحدي.')} />)}</div></section>}
      <section className="col"><h2>تحديات عامة</h2>{v.open.length ? <div style={grid}>{v.open.map(x => <Open key={x.id} x={x} busy={busy} see={app.see} join={i => does('challenge_join', { p_id: i }, 'دخلت التحدي. بالتوفيق!')} />)}</div> : <p className="mut">مفيش تحديات عامة دلوقتي. الأدمن بينزّلها هنا، ولحد ما تنزل اتحدى نفسك.</p>}</section>
      <section className="card col"><h2>اتحدى نفسك</h2>{solo ? <p>عندك تحدي مع نفسك شغال. خلّصه أو اخرج منه عشان تبدأ واحد تاني.</p> : <>
        <div className="col" style={{ gap: 6 }}><span>كام ساعة في اليوم؟</span><Seg wrap v={h} set={setH} items={v.solo.hours.map(n => [n, hours(n)])} /></div>
        <div className="col" style={{ gap: 6 }}><span>كام يوم ورا بعض؟</span><Seg wrap v={d} set={setD} items={v.solo.days.map(n => [n, days(n)])} /></div>
        <div className="row wrap"><button className="btn" disabled={busy} onClick={() => does('challenge_solo', { p_hours: h, p_days: d }, 'التحدي اتسجل. بالتوفيق!')}>ابدأ التحدي</button><strong>{pts(v.rate * h * d)} لما تخلّصه</strong></div>
        <p className="mut">بيتحسب من أول ما تدوس. لو باقي اليوم مايكفيش الساعات دي، التحدي بيبدأ بكرة.</p></>}</section>
      {old.length > 0 && <section className="card"><h2>تحدياتك اللي فاتت</h2>{old.map(x => <Line key={x.id} x={x} />)}</section>}
      <section className="card"><h2>بتتحسب إزاي</h2><ul style={{ margin: 0, paddingInlineStart: 20, display: 'grid', gap: 6 }}><li>المذاكرة الفعلية بس: وانت بتحل أو بتقلب كروت. لو وقفت، الوقت بيقف.</li><li>أقصى وقت بيتحسب في اليوم 10 ساعات.</li><li>في التحدي العام مذاكرة اليوم كله بتتحسب، حتى اللي قبل ما تدخله.</li><li>في تحديك مع نفسك لو فات يوم من غير ما تكمّل ساعاته، التحدي بيقف وتقدر تبدأ من جديد.</li><li>النقط بتنزل مرة واحدة لما تخلّص التحدي كله، ولو ماخلصتوش مابتخسرش حاجة.</li><li>زمايلك بيشوفوا في بروفايلك التحديات العامة اللي دخلتها، واللي خلّصتها. اللي ماكملش بتشوفه انت بس.</li></ul></section>
      <button className="card row cover" onClick={() => app.dare()} style={{ gap: 16, width: '100%' }}><I3 n="people" /><span style={{ flex: 1 }}><strong style={{ display: 'block', fontWeight: 600 }}>عايز تلعب ضد صاحبك؟</strong><span className="mut">ده في «تحدي اتنين»: نفس الأسئلة، والأصح والأسرع يكسب.</span></span></button></>}
  </>;
}

const Line = ({ x }) => <div className="row line sp" style={{ alignItems: 'flex-start' }}><div style={{ flex: 1 }}><Title x={x} /><span className="mut">{x.c ? 'تحدي عام' : 'تحدي فردي'} · {time(x)}</span></div><span style={{ textAlign: 'center', flex: 'none' }}><strong style={{ color: STATE[x.state][1] }}>{STATE[x.state][0]}</strong><span className="mut" style={{ display: 'block' }}>{x.paid ? `+${num(x.paid)}` : ['on', 'soon'].includes(x.state) && x.need > 1 ? `${num(x.met)} من ${days(x.need)}` : ''}</span></span></div>;

// on a profile. list comes from the server, which leaves out of other people's what they did not finish
export function OnProfile({ list = [], own, go }) {
  if (!list.length && !own) return null;
  return <section className="card"><div className="row sp wrap"><h2>تحديات المذاكرة</h2>{own && <button onClick={() => go('challenges')} style={{ ...link, fontWeight: 600 }}>كل التحديات</button>}</div>{list.length ? list.map(x => <Line key={x.id} x={x} />) : <p className="mut">لسه مادخلتش أي تحدي.</p>}</section>;
}

// ---------- the admin: makes the public ones, sees who is in them ----------
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), box = { font: 'inherit', color: 'var(--ink)', background: 'var(--bg)', border: '1.5px solid var(--line)', borderRadius: 10, minHeight: 48, padding: '8px 14px', width: '100%' };
export function AdminChallenges({ app }) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), [busy, setBusy] = useState(false), [f, setF] = useState({ name: '', hours: 5, need: 1, starts: '', ends: '' }), [sure, setSure] = useState(''), [said, setSaid] = useState('');
  const load = () => rpc('admin_challenges').then(x => { setV(x); setBad(''); setF(o => o.starts ? o : { ...o, starts: x.today, ends: x.today }); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); }, []);
  if (!v) return <Wait bad={bad} again={load} />;
  // the last day is never before the days that are asked for
  const put = p => setF(o => { const n = { ...o, ...p }; if (!n.starts) return n; const least = add(n.starts, n.need - 1); if (!n.ends || n.ends < least || !p.ends && n.ends === add(o.starts || n.starts, o.need - 1)) n.ends = least; return n; });
  const ready = f.starts && f.ends && f.starts >= v.today && span(f) >= f.need && span(f) <= 60;
  const save = e => { e.preventDefault(); if (busy || !ready) return; setSaid(''); app.act(async () => { await rpc('admin_challenge_new', { p_name: f.name, p_hours: f.hours, p_need: f.need, p_starts: f.starts, p_ends: f.ends }); setF({ name: '', hours: 5, need: 1, starts: v.today, ends: v.today }); await load(); setSaid('التحدي نزل للطلاب.'); app.refresh(); }, setBusy); };
  const close = x => sure !== x.id ? setSure(x.id) : app.act(async () => { try { await rpc('admin_challenge_close', { p_id: x.id }); } finally { setSure(''); await load(); } }, setBusy);
  const field = (t, c, flex = '1 1 200px') => <label className="col" style={{ gap: 6, flex }}><span>{t}</span>{c}</label>;
  return <><section className="card col"><div><h2>تحدي عام جديد</h2><p className="mut">بيظهر لكل الطلاب في صفحة التحديات، ومن غير إشعار. لو عايز تعلن عنه ابعت إشعار من الأدمن، تاب الرسايل والإعدادات.</p></div>
    <form className="col" onSubmit={save}>{field('اسم التحدي (لو حابب)', <input type="text" value={f.name} maxLength={60} placeholder="أسبوع الفاينل" onChange={e => put({ name: e.target.value })} />, 'none')}
      <div className="row wrap" style={{ alignItems: 'flex-start' }}>{field('كام ساعة في اليوم', <select value={f.hours} onChange={e => put({ hours: +e.target.value })}>{Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{hours(i + 1)}</option>)}</select>)}{field('المطلوب كام يوم', <select value={f.need} onChange={e => put({ need: +e.target.value })}>{Array.from({ length: 30 }, (_, i) => <option key={i} value={i + 1}>{days(i + 1)}</option>)}</select>)}</div>
      <div className="row wrap" style={{ alignItems: 'flex-start' }}>{field('أول يوم', <input type="date" style={box} value={f.starts} min={v.today} onChange={e => put({ starts: e.target.value })} />)}{field('آخر يوم', <input type="date" style={box} value={f.ends} min={f.starts && add(f.starts, f.need - 1)} max={f.starts && add(f.starts, 59)} onChange={e => put({ ends: e.target.value })} />)}</div>
      {ready ? <p>{what(f)}. اللي يخلّصه ياخد <strong>{pts(v.rate * f.hours * f.need)}</strong>.{span(f) > f.need && ` الطالب يختار أي ${days(f.need)} من الـ ${num(span(f))}.`}</p> : <p className="err">راجع التواريخ: من النهارده أو بعده، وبحد أقصى 60 يوم.</p>}
      <div className="row wrap"><button className="btn" disabled={busy || !ready}>نزّل التحدي</button><span role="status" style={{ color: 'var(--ok)' }}>{said}</span></div></form></section>
    <section className="card"><h2>التحديات العامة</h2><p className="mut">تحديات الطلاب مع نفسهم: {num(v.solo.n)}، خلص منها {num(v.solo.done)}.</p>{!v.list.length && <p style={{ paddingTop: 10 }}>لسه مانزّلتش تحديات.</p>}
      {v.list.map(x => { const over = x.ends < v.today; return <div key={x.id} className="line col" style={{ gap: 6 }}><div className="row sp wrap" style={{ alignItems: 'flex-start' }}><div style={{ flex: '1 1 240px' }}><Title x={x} /><span className="mut">{time(x)} · {pts(x.pts)}</span></div>{over || x.closed ? <span className="chip">{over ? 'وقته خلص' : 'مقفول'}</span> : <button disabled={busy} onClick={() => close(x)} style={{ ...link, color: 'var(--red)' }}>{sure === x.id ? 'متأكد؟' : x.who.length ? 'اقفل الدخول' : 'امسحه'}</button>}</div>
        {sure === x.id && x.who.length > 0 && <p className="mut">محدش جديد هيدخل، واللي جواه هيكمّلوا وياخدوا نقطهم.</p>}
        {x.who.length ? <details><summary>دخله {num(x.who.length)}، وخلّصه {num(x.who.filter(p => p.ok).length)}</summary>{x.who.map(p => <button key={p.u} className="row line sp" onClick={() => app.see(p.u)} style={{ width: '100%', paddingBlock: 8 }}><span><span className="en">{p.u}</span><Owner u={p.u} /></span><span style={{ color: p.ok ? 'var(--ok)' : 'var(--mut)' }}>{p.ok ? 'خلّصه' : `${num(p.met)} من ${days(x.need)}`}</span></button>)}</details> : <span className="mut">لسه محدش دخله.</span>}</div>; })}</section></>;
}
