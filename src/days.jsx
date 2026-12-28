import { useState } from 'react';
import { Seg, Meter, num, dur, Owner } from './ui.jsx';
import { Boxes, useAsk, people, date } from './stats.jsx';
import { PeakHours } from './peak.jsx';

// The study days, a tab of the analysis page: which day had the most study, at what hour, and who studied most in it.
// A day and an hour are Cairo's.
const WEEK = [6, 0, 1, 2, 3, 4, 5], weekday = d => new Date(d + 'T00:00:00Z').getUTCDay(), sum = a => a.reduce((x, y) => x + y, 0);
const hour = h => `\u2068${new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: 'numeric', timeZone: 'UTC' }).format(Date.UTC(2000, 0, 1, h % 24))}\u2069`;
export const span = h => `من ${hour(h)} لـ ${hour(h + 1)}`;
export const long = d => date(d, { weekday: 'long', day: 'numeric', month: 'long' });
const name = w => date(`2000-01-0${2 + w}`, { weekday: 'long' });
export const allHours = o => Array.from({ length: 24 }, (_, h) => o[h] || 0), top = list => list.indexOf(Math.max(...list));
const Name = ({ x }) => <><strong className="en" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{x.u}</strong><Owner u={x.u} />{x.admin && <span className="chip">أدمن</span>}{x.gone && <span className="chip">اتمسح</span>}</>;

// the 24 hours of a day, as bars. The exact minutes are under the finger
export function Clock({ list, h = 100 }) {
  const most = Math.max(1, ...list), best = top(list);
  return <div style={{ direction: 'ltr' }}><div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: h }}>{list.map((x, i) => <div key={i} title={`${span(i)}: ${dur(x)}`} style={{ flex: 1, height: Math.max(x > 0 ? 4 : 1, h * x / most), background: x > 0 ? 'var(--pri)' : 'var(--line)', opacity: i === best ? 1 : .65, borderRadius: x > 0 ? '4px 4px 0 0' : 0 }} />)}</div>
    <div style={{ display: 'flex', borderTop: '1px solid var(--line)', paddingTop: 6 }} aria-hidden="true">{[0, 6, 12, 18].map(x => <span key={x} className="mut" style={{ flex: 1, direction: 'rtl', textAlign: 'left', fontSize: 12 }}>{hour(x)}</span>)}</div></div>;
}

export function StudyDays({ admins }) {
  const [v, wait] = useAsk('admin_study_days', { p_admins: admins }), [by, setBy] = useState('new'), [more, setMore] = useState(14);
  if (!v) return wait;
  const D = v.days; if (!D.length) return <p className="mut">لسه محدش ذاكر.</p>;
  const best = D.reduce((a, d) => d.secs > a.secs ? d : a), one = D.map(d => ({ ...d.who[0], day: d.day })).reduce((a, x) => x.secs > a.secs ? x : a);
  const hours = Array.from({ length: 24 }, (_, h) => sum(D.map(d => d.hours[h] || 0))), known = sum(hours), peak = top(hours);
  // every day of the week since the first one, also the ones nobody studied on
  const first = D[D.length - 1].day, count = [0, 0, 0, 0, 0, 0, 0];
  for (let t = Date.parse(first); t <= Date.parse(v.today); t += 864e5) count[new Date(t).getUTCDay()]++;
  const week = WEEK.filter(w => count[w]).map(w => { const l = D.filter(d => weekday(d.day) === w), who = {}; for (const d of l) for (const x of d.who) (who[x.u] ||= { ...x, secs: 0 }).secs += x.secs;
    return { w, secs: sum(l.map(d => d.secs)), n: count[w], who: Object.values(who).sort((a, b) => b.secs - a.secs)[0] }; });
  const most = Math.max(1, ...week.map(x => x.secs / x.n)), list = by === 'new' ? D : [...D].sort((a, b) => b.secs - a.secs);
  return <>
    <PeakHours v={v} />
    <Boxes list={[['أكتر يوم مذاكرة', dur(best.secs), `${long(best.day)}، ${people(best.users)}`], ['المذاكرة بتبقى أكتر', known ? span(peak) : '-', known ? `${dur(hours[peak])} في الساعة دي في كل الأيام` : ''],
      ['أكتر واحد ذاكر في يوم', dur(one.secs), <><span className="en">{one.u}</span><Owner u={one.u} small />، {long(one.day)}</>], ['متوسط اليوم', dur(sum(D.map(d => d.secs)) / sum(count)), `في ${num(sum(count))} ${sum(count) > 2 && sum(count) < 11 ? 'أيام' : 'يوم'}`]]} />
    <section className="card col"><h2>الساعة كام بيذاكروا</h2><p className="mut">مجموع وقت المذاكرة في كل ساعة، في كل الأيام.</p><Clock list={hours} h={120} />
      {v.from && <p className="mut">الساعات متسجلة من يوم {long(v.from)}. الوقت اللي قبل كده محسوب في اليوم من غير ساعة.</p>}</section>
    <section className="card"><h2>أيام الأسبوع</h2><p className="mut">متوسط المذاكرة في كل يوم من الأسبوع، ومين ذاكر فيه أكتر.</p>{week.map(x => <div key={x.w} className="line col" style={{ gap: 6 }}><div className="row sp wrap" style={{ gap: '2px 12px' }}><strong>{name(x.w)}</strong><span><strong>{dur(x.secs / x.n)}</strong>{x.n > 1 && <span className="mut"> {`في المتوسط على ${num(x.n)} ${x.n > 10 ? 'يوم' : 'أيام'}`}</span>}</span></div><Meter p={Math.round(100 * x.secs / x.n / most)} />
      {x.who && <div className="row wrap" style={{ gap: 8 }}><span className="mut">أكتر واحد:</span><Name x={x.who} /><span className="mut">{dur(x.who.secs)}</span></div>}</div>)}</section>
    <section className="card col"><h2>يوم بيوم</h2><Seg v={by} set={x => { setBy(x); setMore(14); }} items={[['new', 'الأحدث'], ['most', 'الأكتر مذاكرة']]} /><p className="mut">دوس على أي يوم تشوف ساعاته وكل اللي ذاكروا فيه.</p>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{list.slice(0, more).map(d => <Day key={d.day} d={d} most={best.secs} today={d.day === v.today} />)}</ul>
      {list.length > more && <button className="btn gh" onClick={() => setMore(more + 14)}>اعرض كمان</button>}</section></>;
}

function Day({ d, most, today }) {
  const [open, setOpen] = useState(false), hours = allHours(d.hours), peak = top(hours), x = d.who[0];
  return <li className="line col" style={{ gap: 8 }}>
    <button onClick={() => setOpen(!open)} aria-expanded={open} className="col" style={{ width: '100%', gap: 6, minHeight: 52, textAlign: 'start' }}>
      <span className="row sp wrap" style={{ gap: '2px 12px', width: '100%' }}><span className="row wrap" style={{ gap: 8 }}><strong>{long(d.day)}</strong>{today && <span className="chip">النهارده</span>}</span><span><strong>{dur(d.secs)}</strong> <span className="mut">{people(d.users)}</span></span></span>
      <Meter p={Math.round(100 * d.secs / most)} />
      {hours[peak] > 0 && <span className="mut">أكتر ساعة: {span(peak)} ({dur(hours[peak])})</span>}
      <span className="row wrap" style={{ gap: 8 }}><span className="mut">أكتر واحد:</span><Name x={x} /><span className="mut">{dur(x.secs)}</span></span></button>
    {open && <div className="col" style={{ gap: 14, paddingTop: 6 }}>{hours[peak] > 0 && <Clock list={hours} />}
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{d.who.map((w, i) => { const h = allHours(w.hours), p = top(h); return <li key={w.u + i} className="row sp wrap" style={{ gap: '2px 12px', padding: '6px 0' }}><span className="row wrap" style={{ gap: 8, minWidth: 0 }}><strong className="mut" style={{ width: 24, textAlign: 'center' }}>{i + 1}</strong><Name x={w} /></span><span><strong>{dur(w.secs)}</strong>{h[p] > 0 && <span className="mut">، أكتر حاجة {span(p)}</span>}</span></li>; })}</ol></div>}</li>;
}
