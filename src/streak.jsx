import { Meter, num, pts } from './ui.jsx';

// The study streak: days in a row, the longest one, what is left for today and the last 7 days.
const FLAME = 'M12 3c1 3.500-1.500 5-3 7-1.200 1.600-2 3-2 5a5 5 0 0 0 10 0c0-2-1-3.500-2-4.500-.200 1.500-1 2.200-1.800 2.500.500-3.500-.200-7-1.200-10z';
const letter = d => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'narrow', timeZone: 'UTC' }).format(d), name = d => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', timeZone: 'UTC' }).format(d);
const minutes = n => n === 1 ? 'دقيقة' : n === 2 ? 'دقيقتين' : `${n} ${n < 11 ? 'دقايق' : 'دقيقة'}`;

export function StreakCard({ s }) {
  if (!s?.week) return null;   // a page kept from before the card
  const ok = s.secs >= s.need, n = s.n, left = minutes(Math.ceil((s.need - s.secs) / 60)), today = Date.parse(s.day);
  return <section className="card col" aria-label="ستريك المذاكرة" style={{ gap: 14 }}>
    <div className="row sp wrap" style={{ gap: 12 }}>
      <div className="row" style={{ gap: 12 }}>
        <svg viewBox="0 0 24 24" width="52" height="52" aria-hidden="true" style={{ flex: 'none' }} fill={ok ? '#ff8a1f' : 'none'} stroke={ok ? '#ff8a1f' : 'var(--mut)'} strokeWidth="1.6" strokeLinejoin="round"><path d={FLAME} /></svg>
        <div><strong style={{ fontSize: 40, lineHeight: 1.1, display: 'block' }}>{num(n)}</strong><span style={{ fontWeight: 600 }}>{n > 2 && n < 11 ? 'أيام ورا بعض' : 'يوم ورا بعض'}</span></div>
      </div>
      <div className="chip" style={{ fontSize: 14 }}>أطول ستريك: <strong className="en">{num(s.best)}</strong></div>
    </div>
    <p>{ok ? `يوم النهارده اتحسب. تعالى بكرة تاخد ${pts(s.next)}.` : n ? `ذاكر ${left} كمان النهارده عشان الستريك مايتقطعش، وتاخد ${pts(s.next)}.` : `ذاكر ${left} النهارده وابدأ الستريك.`}</p>
    {!ok && <Meter p={Math.floor(100 * s.secs / s.need)} />}
    <ol aria-label="آخر 7 أيام" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6, margin: 0, padding: 0, listStyle: 'none', textAlign: 'center' }}>{s.week.map((done, i) => { const d = today - (6 - i) * 864e5; return <li key={i} aria-label={`${name(d)}: ${done ? 'اتحسب' : 'ماتحسبش'}`}>
      <span aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: '100%', maxWidth: 34, aspectRatio: '1', margin: '0 auto', borderRadius: '50%', fontWeight: 700, background: done ? '#ff8a1f' : 'var(--soft)', color: '#1c1205', border: `2px solid ${i === 6 ? 'var(--pri)' : 'transparent'}` }}>{done ? '✓' : ''}</span>
      <span aria-hidden="true" className="mut" style={{ fontSize: 12 }}>{letter(d)}</span></li>; })}</ol>
    <p className="mut" style={{ fontSize: 14 }}>اليوم بيتحسب من {minutes(s.need / 60)} مذاكرة فعلية، وانت بتحل أو بتقلب كروت.</p>
  </section>;
}
