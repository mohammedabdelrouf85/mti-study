import { useEffect, useState } from 'react';
import { useKept } from './spot.js';
import { rpc } from './api.js';
import { Icon, Avatar, Seg, Meter, num, pts, ago, dur, failText, Wait, Owner } from './ui.jsx';
import { SUBJECTS, Dot, DOING } from './pages.jsx';
import { stamp } from './stamp.js';
import { One } from './totals.jsx';
import { Periods, isDay } from './daylist.jsx';

// The students of the admin page: who is online now, and every account filtered and sorted. Nothing new is asked of
// the server: the list is the one of the admin page, the time on the site is admin_times, the deleted accounts are admin_notes.
const studied = u => Object.values(u.study).reduce((a, b) => a + b, 0);
const sinceMidnight = () => { const [h, m, s] = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: 'Africa/Cairo' }).format(new Date()).split(':').map(Number); return h * 3600 + m * 60 + s; };
const wa = p => /^0\d{10}$/.test(p) ? `https://wa.me/2${p}` : '';
const device = d => d === 'phone' ? 'موبايل' : d === 'laptop' ? 'لابتوب' : '-';
const sex = u => u.g === 'm' ? 'ولد' : u.g === 'f' ? 'بنت' : 'ماختارش';
const count = (n) => n === 1 ? 'طالب واحد' : n === 2 ? 'طالبين' : `${num(n)} ${n < 11 && n > 0 ? 'طلاب' : 'طالب'}`;
const link = { minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 };

// one student. Pressing the line opens the profile, and the arrow opens everything the site knows about the account.
// A name that waits or was refused has no profile to open, and my own is my account page: there the line opens the facts
function Person({ u, at, medal, value, note, time, message, judge, busy, see, me }) {
  const profile = u.name !== 'wait' && u.name !== 'no' && u.u !== me;
  const [open, setOpen] = useKept(`admin.open.${u.u}`, false), flip = () => setOpen(o => !o), subs = SUBJECTS.filter(s => u.study[s[4]] > 0), max = Math.max(1, ...subs.map(s => u.study[s[4]]));
  const facts = [['واتساب', <span className="en">{u.phone}</span>], ['الإيميل', u.email ? <span className="en" style={{ overflowWrap: 'anywhere' }}>{u.email}</span> : 'مالوش، داخل باسم وباسورد'], ['النوع', sex(u)], ['الجهاز', device(u.device)], ['آخر دخول', stamp(u.last_in)], ['آخر خروج', stamp(u.last_out)], ['سجّل يوم', stamp(u.created_at)], ['كل النقط', num(u.total)], ['نقط النهارده', num(u.today)], ['مذاكرة النهارده', dur(u.secs_today)], ['كل المذاكرة', dur(studied(u))], ...(time ? [['وقت على الموقع', dur(time.site)]] : [])];
  return <li className="line"><div className="row" style={{ gap: 2 }}><button onClick={profile ? () => see(u.u) : flip} aria-expanded={profile ? undefined : open} className="row" style={{ flex: 1, minWidth: 0, gap: 8, minHeight: 52, textAlign: 'start' }}>
      {at > 0 && <strong style={{ width: 28, flex: 'none', textAlign: 'center', fontSize: medal && at < 4 ? 22 : 15 }}>{medal && at < 4 ? ['🥇', '🥈', '🥉'][at - 1] : <span className="mut">{at}</span>}</strong>}
      <span style={{ position: 'relative', flex: 'none' }}><Avatar u={u.u} s={40} />{u.ago < 120 && <span style={{ position: 'absolute', bottom: -2, insetInlineEnd: -2, border: '2px solid var(--card)', borderRadius: '50%', display: 'flex' }}><Dot on /></span>}</span>
      <span style={{ flex: 1, minWidth: 0 }}><span className="row wrap" style={{ gap: 6 }}><strong className="en" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{u.u}</strong><Owner u={u.u} />{u.g && <span className="chip">{sex(u)}</span>}{u.role === 'admin' && <span className="chip">أدمن</span>}{Date.now() - Date.parse(u.created_at) < 86400000 && <span className="chip">جديد</span>}{u.name === 'wait' && u.role !== 'admin' && <span className="chip">مستني</span>}{u.name === 'no' && <span className="chip">مرفوض</span>}</span><span className="mut" style={{ display: 'block', fontSize: 14 }}>{note}</span></span>
      <strong style={{ flex: 'none', fontWeight: 600, textAlign: 'end', maxWidth: '34%', fontSize: 15 }}>{value}</strong></button>
      <button onClick={flip} aria-expanded={open} aria-label={`تفاصيل ${u.u}`} title="التفاصيل" style={{ flex: 'none', width: 32, height: 52, marginInlineEnd: -6, display: 'grid', placeItems: 'center', color: 'var(--mut)' }}><span style={{ display: 'flex', transform: open ? 'rotate(180deg)' : undefined }}><Icon n="down" /></span></button></div>
    {open && <div className="col" style={{ gap: 14, padding: '12px 0 4px' }}>
      <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(140px,45%),1fr))', gap: 12, margin: 0 }}>{facts.map(([a, b]) => <div key={a}><dt className="mut" style={{ fontSize: 13 }}>{a}</dt><dd style={{ margin: 0, fontWeight: 600 }}>{b}</dd></div>)}</dl>
      {subs.map(s => <div key={s[4]}><div className="row sp" style={{ paddingBottom: 4, fontSize: 14 }}><span className="en">{s[0]}</span><span style={{ whiteSpace: 'nowrap' }}>{dur(u.study[s[4]])}</span></div><Meter p={100 * u.study[s[4]] / max} /></div>)}
      <div className="row wrap">{wa(u.phone) && <a className="btn" style={{ textDecoration: 'none' }} href={wa(u.phone)} target="_blank" rel="noreferrer">كلّمه واتساب</a>}<button className="btn gh" onClick={() => message(u.u)}><Icon n="mail" />ابعتله رسالة</button>{u.role !== 'admin' && u.name !== 'no' && u.name !== 'wait' && <button disabled={busy} onClick={() => judge(u.u, false)} style={{ ...link, color: 'var(--red)' }}>ارفض الاسم</button>}</div></div>}</li>;
}

function Rows({ rows, row, none, kept, ...x }) {
  const [n, setN] = useKept(`admin.n.${kept}`, 30);
  return rows.length ? <><ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{rows.slice(0, n).map((u, i) => <Person key={u.u} u={u} {...row(u, i)} {...x} />)}</ol>{rows.length > n && <button onClick={() => setN(n + 30)} style={link}>اعرض كمان</button>}</> : <p className="mut">{none}</p>;
}

export function Online({ app, v, ...x }) {
  const doing = Object.fromEntries(app.people.list.map(p => [p.u, p.doing])), on = v.list.filter(u => u.ago < 120), rows = on.filter(u => u.role !== 'admin'), admins = on.length - rows.length, phones = rows.filter(u => u.device === 'phone').length, of = g => num(rows.filter(u => (u.g || '') === g).length);
  return <section className="card col"><div className="row sp wrap"><h2 className="row" style={{ gap: 10 }}><Dot on />أونلاين دلوقتي</h2><strong style={{ fontSize: 34, lineHeight: 1.2, color: 'var(--ok)' }}>{num(rows.length)}</strong></div>
    <p>ولاد <strong>{of('m')}</strong>، بنات <strong>{of('f')}</strong>، ماختاروش <strong>{of('')}</strong></p>
    <p className="mut">موبايل {num(phones)}، لابتوب {num(rows.length - phones)}. بيتحدث لوحده كل 30 ثانية.{admins > 0 && ` ومعاهم ${num(admins)} أدمن.`}</p>
    <Rows kept="online" rows={rows} none="مفيش طلاب أونلاين دلوقتي." row={u => ({ value: DOING[doing[u.u]] || 'على الموقع', note: `${device(u.device)}، دخل ${stamp(u.last_in)}` })} {...x} /></section>;
}

const VIEWS = [['recent', 'داخلين قريب'], ['today', 'دخلوا النهارده'], ['new', 'أحدث حسابات'], ['time', 'أكتر وقت'], ['points', 'أكتر نقط'], ['away', 'غايبين من يوم'], ['none', 'ماذاكروش لسه'], ['gone', 'اتمسحوا'], ['all', 'كل الحسابات'], ['admin', 'الأدمنز']];
const NOTE = { recent: 'الطلاب بالترتيب من اللي ظهر آخر واحد.', today: 'كل اللي ظهر من أول اليوم.', new: 'من أحدث تسجيل للأقدم.', time: 'من اللي قعد أكتر للأقل.', points: 'من الأعلى نقط للأقل.', away: 'طلاب ماظهروش بقالهم 24 ساعة أو أكتر.', none: 'سجّلوا وماحسبلهمش أي وقت مذاكرة.', gone: 'بيانات مذاكرتهم محفوظة كلها. دوس على أي حساب تشوف تفاصيله. اللي اتمسحوا قبل ليلة 27 ديسمبر محفوظ عنهم الاسم والمجموع بس.', all: 'كل الحسابات بالأبجدية.', admin: 'حسابات الأدمن.' };

export function People({ v, view, setView, ...x }) {
  // the filters are kept, so coming back from a profile or a refresh finds the same list
  const [f, setF] = useKept('admin.f', ''), [dev, setDev] = useKept('admin.dev', ''), [g, setG] = useKept('admin.g', ''), [sub, setSub] = useKept('admin.sub', ''), [seen, setSeen] = useKept('admin.seen', 'seen'), [span, setSpan] = useKept('admin.span', 'all'), [kind, setKind] = useKept('admin.kind', 'site'), [pt, setPt] = useKept('admin.pt', 'total');
  const [times, setTimes] = useState(null), [gone, setGone] = useState(null), [bad, setBad] = useState('');
  const load = () => {
    if (view === 'time') rpc('admin_times', isDay(span) ? { p_day: span, p_admins: true } : { p_days: span === 'all' ? null : +span, p_admins: true }).then(l => { setTimes({ span, by: Object.fromEntries(l.filter(t => !t.gone).map(t => [t.u, t])) }); setBad(''); }).catch(e => setBad(failText(e)));
    if (view === 'gone') Promise.all([rpc('admin_notes'), rpc('admin_people', { p_span: 'all', p_admins: true })]).then(([n, l]) => { setGone(n.gone.map(g => ({ ...g, more: g.kept && l.find(p => p.gone && p.u === g.u && p.created_at === g.from) }))); setBad(''); }).catch(e => setBad(failText(e)));
  };
  useEffect(() => { setBad(''); load(); const i = setInterval(() => !document.hidden && load(), 30000); return () => clearInterval(i); }, [view, span]);

  const students = v.list.filter(u => u.role !== 'admin'), now = sinceMidnight(), q = f.trim().toLowerCase();
  const test = { today: u => u.ago <= now, away: u => u.ago >= 86400, none: u => !studied(u) };
  const passes = u => (!q || u.u.includes(q) || u.phone.includes(q) || u.email?.toLowerCase().includes(q)) && (!dev || u.device === dev) && (!g || (u.g || 'none') === g) && (!sub || u.study[sub] > 0);
  const t = times?.span === span ? times.by : null, at = u => Date.parse(u.last_in || 0) || 0;
  const spent = u => sub ? u.study[sub] || 0 : t?.[u.u]?.[kind] || 0;
  const order = { recent: seen === 'in' ? (a, b) => at(b) - at(a) : (a, b) => a.ago - b.ago, today: (a, b) => a.ago - b.ago, new: (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at), time: (a, b) => spent(b) - spent(a), points: (a, b) => b[pt] - a[pt], away: (a, b) => a.ago - b.ago, none: (a, b) => a.ago - b.ago, all: (a, b) => a.u.localeCompare(b.u), admin: (a, b) => a.ago - b.ago };
  const base = view === 'admin' ? v.list.filter(u => u.role === 'admin') : view === 'all' ? v.list : students;
  let rows = base.filter(u => passes(u) && (!test[view] || test[view](u)));
  if (view === 'time') rows = rows.filter(u => spent(u) > 0);
  if (view === 'points') rows = rows.filter(u => u[pt] > 0);
  rows.sort(order[view]);
  const n = k => k === 'gone' ? gone?.length ?? v.deleted : k === 'admin' ? v.admins : k === 'all' ? v.list.length : test[k] ? students.filter(test[k]).length : null;
  const studyIn = u => sub ? `${dur(u.study[sub])} في المادة دي` : `${device(u.device)}، ${num(u.total)} نقطة`;
  const row = (u, i) => ({
    time: t?.[u.u], at: view === 'time' || view === 'points' ? i + 1 : 0, medal: true,
    value: view === 'time' ? dur(spent(u)) : view === 'points' ? pts(u[pt]) : view === 'new' || view === 'none' ? stamp(u.created_at) : view === 'recent' && seen === 'in' ? stamp(u.last_in) : ago(u.ago),
    note: view === 'time' || view === 'points' ? `${device(u.device)}، آخر ظهور ${u.ago < 120 ? 'دلوقتي' : ago(u.ago)}` : studyIn(u),
  });
  const goneRows = (gone || []).filter(g => !q || g.u.includes(q));

  return <section className="card col" style={{ gap: 14 }}><div className="row sp wrap"><h2>اليوزرز</h2><input type="search" placeholder="دوّر بالاسم أو الرقم أو الإيميل" aria-label="دوّر بالاسم أو الرقم أو الإيميل" value={f} onChange={e => setF(e.target.value)} style={{ flex: '0 1 300px' }} /></div>
    <div className="row wrap" style={{ gap: 8 }} role="group" aria-label="فلتر اليوزرز">{VIEWS.map(([k, name]) => <button key={k} className="tag" aria-pressed={view === k} onClick={() => setView(k)}>{name}{n(k) !== null && <span style={{ opacity: .75 }}> {num(n(k))}</span>}</button>)}</div>
    {view !== 'gone' && <div className="row wrap"><select value={dev} onChange={e => setDev(e.target.value)} aria-label="الجهاز" style={{ flex: '1 1 150px' }}><option value="">كل الأجهزة</option><option value="phone">موبايل</option><option value="laptop">لابتوب</option></select><select value={g} onChange={e => setG(e.target.value)} aria-label="النوع" style={{ flex: '1 1 150px' }}><option value="">ولاد وبنات</option><option value="m">ولاد</option><option value="f">بنات</option><option value="none">ماختاروش</option></select><select value={sub} onChange={e => setSub(e.target.value)} aria-label="المادة" style={{ flex: '2 1 200px' }}><option value="">كل المواد</option>{SUBJECTS.map(s => <option key={s[4]} value={s[4]}>{s[0]}</option>)}</select></div>}
    {view === 'recent' && <Seg v={seen} set={setSeen} items={[['seen', 'آخر ظهور'], ['in', 'آخر تسجيل دخول']]} />}
    {view === 'points' && <Seg v={pt} set={setPt} items={[['total', 'كل النقط'], ['today', 'نقط النهارده']]} />}
    {view === 'time' && !sub && <div className="row wrap"><div style={{ flex: '1 1 260px' }}><Periods items={[['1', 'النهارده'], ['3', '3 أيام'], ['7', '7 أيام'], ['all', 'من الأول']]} v={span} set={setSpan} /></div><div style={{ flex: '1 1 220px' }}><Seg v={kind} set={setKind} items={[['site', 'على الموقع'], ['study', 'مذاكرة']]} /></div></div>}
    <p className="mut">{view === 'time' && sub ? 'وقت المذاكرة في المادة من أول يوم، من الأكتر للأقل.' : NOTE[view]} {view !== 'gone' && <strong>{count(rows.length)}</strong>}</p>
    {view === 'gone' ? (!gone ? <Wait bad={bad} again={load} n={2} /> : goneRows.length ? <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{goneRows.map((g, i) => g.more ? <One key={g.u + g.at} x={g.more} i={i} k="all" by="study" /> : <li key={g.u + g.at} className="line"><div className="row sp wrap" style={{ gap: '2px 14px' }}><strong className="en" style={{ fontWeight: 600 }}>{g.u}</strong><span className="mut">اتمسح {stamp(g.at)}</span></div><p className="mut">{g.u === 'loader_tmp' ? 'حساب مؤقت اتعمل عشان تحميل محتوى مادة Audit واتمسح بعدها، مش طالب.' : g.total === null ? 'اتمسح قبل ما نبدأ نسجل تفاصيل الحسابات، فمعروف اسمه وميعاده بس.' : <>سجّل {stamp(g.from)}. كان معاه {pts(g.total)}، وذاكر {dur(g.study)}، وقعد على الموقع {dur(g.site)}.</>}</p></li>)}</ul> : <p className="mut">محدش مسح حسابه.</p>)
      : view === 'time' && !sub && !t ? <Wait bad={bad} again={load} n={3} />
      : <Rows key={[view, q, dev, g, sub, pt, span, kind].join()} kept={[view, q, dev, g, sub, pt, span, kind].join()} rows={rows} row={row} none="مفيش حد هنا." {...x} />}</section>;
}
