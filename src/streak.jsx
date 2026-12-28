import { num, pts } from './ui.jsx';
import './streak.css';

// The study streak: days in a row, the longest one, what is left for today and the last 7 days.
const FLAME = 'M12 3c1 3.500-1.500 5-3 7-1.200 1.600-2 3-2 5a5 5 0 0 0 10 0c0-2-1-3.500-2-4.500-.200 1.500-1 2.200-1.800 2.500.500-3.500-.200-7-1.200-10z';
const letter = d => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'narrow', timeZone: 'UTC' }).format(d), name = d => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', timeZone: 'UTC' }).format(d);
const minutes = n => n === 1 ? 'دقيقة' : n === 2 ? 'دقيقتين' : `${n} ${n < 11 ? 'دقايق' : 'دقيقة'}`;

// the button in the top bar: the days in a row, lit when today counted. It opens the streak page
export function StreakPill({ s, on, go }) {
  if (!s) return null;
  const lit = s.secs >= s.need;
  return <button className={`sk-pill${lit ? ' lit' : ''}`} onClick={go} aria-current={on ? 'page' : undefined} aria-label={`الستريك: ${s.n}`} title="الستريك"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={FLAME} /></svg><span className="en">{num(s.n)}</span></button>;
}

export function StreakCard({ s }) {
  if (!s?.week) return null;   // a page kept from before the card
  const ok = s.secs >= s.need, n = s.n, left = minutes(Math.ceil((s.need - s.secs) / 60)), today = Date.parse(s.day);
  const p = ok ? 100 : Math.floor(100 * s.secs / s.need);
  return <section className={`card col streak${ok ? ' lit' : ''}`} aria-label="ستريك المذاكرة">
    <div className="sk-top">
      <div className="sk-ring" style={{ '--p': p }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={FLAME} /></svg>
        <strong>{num(n)}</strong>
      </div>
      <div className="sk-say">
        <h2>{n > 2 && n < 11 ? 'أيام ورا بعض' : 'يوم ورا بعض'}</h2>
        <p>{ok ? `يوم النهارده اتحسب. تعالى بكرة تاخد ${pts(s.next)}.` : n ? `ذاكر ${left} كمان النهارده عشان الستريك مايتقطعش، وتاخد ${pts(s.next)}.` : `ذاكر ${left} النهارده وابدأ الستريك.`}</p>
        <span className="sk-best">أطول ستريك: <strong className="en">{num(s.best)}</strong></span>
      </div>
    </div>
    <ol className="sk-week" aria-label="آخر 7 أيام">{s.week.map((done, i) => { const d = today - (6 - i) * 864e5; return <li key={i} className={`${done ? 'done' : ''}${i === 6 ? ' now' : ''}`} aria-label={`${name(d)}: ${done ? 'اتحسب' : 'ماتحسبش'}`}>
      <span aria-hidden="true">{done && <svg viewBox="0 0 24 24"><path d={FLAME} /></svg>}</span>
      <small aria-hidden="true">{letter(d)}</small></li>; })}</ol>
    <p className="sk-rule">اليوم بيتحسب من {minutes(s.need / 60)} مذاكرة فعلية، وانت بتحل أو بتقلب كروت.</p>
  </section>;
}
