import { useState } from 'react';
import { rpc } from './api.js';
import { Icon, Meter, Seg, num, dur, failText } from './ui.jsx';
import { SUBJECTS } from './pages.jsx';

// The study analysis of a profile (0089). The same card for the owner and for the others: what the server left out is not drawn.
const weekday = d => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'short', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
const time = s => s ? dur(s) : '-';
const Box = ({ a, b, c }) => <div><div className="mut">{a}</div><strong style={{ fontSize: 'clamp(19px,5vw,24px)', lineHeight: 1.4, display: 'block' }}>{b}</strong>{c && <div className="mut">{c}</div>}</div>;

export function StudyStats({ s }) {
  const list = SUBJECTS.filter(x => s.subs[x[4]]).sort((a, b) => s.subs[b[4]] - s.subs[a[4]]), top = Math.max(1, ...list.map(x => s.subs[x[4]])), most = Math.max(1, ...s.days.map(d => d[1]));
  return <>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(130px,45%),1fr))', gap: 18 }}>
      {s.hour && <Box a="آخر ساعة" b={time(s.hour.secs)} c={<><span className="en">{num(s.hour.pts)}</span> نقطة</>} />}
      <Box a="النهارده" b={time(s.today)} c={<><span className="en">{num(s.pts.today)}</span> نقطة</>} />
      <Box a="امبارح" b={time(s.yesterday)} />
      <Box a="الأسبوع ده" b={time(s.week)} c={<><span className="en">{num(s.pts.week)}</span> نقطة</>} />
      <Box a="من الأول" b={time(s.all)} c={<>أيام المذاكرة: <span className="en">{num(s.n)}</span></>} />
      <Box a="الستريك دلوقتي" b={<span className="en">{num(s.streak)}</span>} c={<>أطول واحد: <span className="en">{num(s.best)}</span></>} />
    </div>
    <div><h3>آخر 7 أيام</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 6, alignItems: 'end', paddingTop: 8 }}>{s.days.map(([d, v]) => <div key={d} title={time(v)} aria-label={`${weekday(d)}: ${time(v)}`} style={{ textAlign: 'center' }}>
        <div style={{ height: 64, display: 'flex', alignItems: 'flex-end' }}><i style={{ display: 'block', width: '100%', height: v ? `${Math.max(8, 100 * v / most)}%` : 3, background: v ? 'var(--pri)' : 'var(--line)', borderRadius: 5 }} /></div>
        <div className="mut" style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden' }}>{weekday(d)}</div></div>)}</div></div>
    {list.length > 0 && <div><h3>المذاكرة في كل مادة</h3>{list.map(([en, , , , k]) => <div key={k} className="line"><div className="row sp wrap" style={{ gap: '2px 12px', paddingBottom: 6 }}><strong className="en" style={{ fontWeight: 600 }}>{en}</strong><span>{dur(s.subs[k])}</span></div><Meter p={Math.round(100 * s.subs[k] / top)} /></div>)}</div>}
    <p className="mut">مذاكرة فعلية بس: لو سبت الموقع من غير ما تلمسه الوقت بيقف.</p></>;
}

// The owner's card: the two choices, then the card as it is in the profile
export function MyStudyStats({ s, saved }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), { show } = s;
  const set = async next => { if (busy) return; setBusy(true); setErr(''); try { await rpc('set_stats_show', { p_all: next.all, p_hour: next.hour }); saved({ ...s, show: next }); } catch (e) { setErr(failText(e)); } setBusy(false); };
  return <section className="card col" style={{ gap: 16 }}>
    <div className="row sp wrap"><h2>تحليل مذاكرتك</h2>{!show.all && <span className="chip"><Icon n="lock" s={15} />ليك انت والأدمن بس</span>}</div>
    <div className="row sp wrap" style={{ gap: 10 }}><div style={{ flex: '1 1 220px' }}><strong style={{ fontWeight: 600 }}>مين يشوف التحليل في بروفايلك؟</strong><div className="mut">{show.all ? 'كل الطلاب بيشوفوه لما يدوسوا على اسمك.' : 'مخبّي عن الطلاب.'}</div></div>
      <Seg v={show.all ? 'all' : 'me'} set={v => v !== (show.all ? 'all' : 'me') && set({ ...show, all: v === 'all' })} items={[['all', 'الكل'], ['me', 'إخفاء']]} /></div>
    {show.all && <div className="row sp wrap" style={{ gap: 10 }}><div style={{ flex: '1 1 220px' }}><strong style={{ fontWeight: 600 }}>آخر ساعة</strong><div className="mut">{show.hour ? 'الطلاب بيشوفوا ذاكرت قد إيه في آخر ساعة.' : 'بتظهر ليك انت والأدمن بس.'}</div></div>
      <Seg v={show.hour ? 'all' : 'me'} set={v => v !== (show.hour ? 'all' : 'me') && set({ ...show, hour: v === 'all' })} items={[['all', 'الكل'], ['me', 'إخفاء']]} /></div>}
    {err && <p className="err" role="alert">{err}</p>}
    <StudyStats s={s} /></section>;
}
