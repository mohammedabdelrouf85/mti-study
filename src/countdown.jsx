import { useEffect, useState } from 'react';
import { Icon, num } from './ui.jsx';

// The count down at the top of a subject. A final is two hours long; after it the box only says it is over.
const LONG = 2 * 36e5;
export function Countdown({ start, date }) {
  const [now, setNow] = useState(Date.now());
  // a device that slept catches up as soon as the page is looked at again
  useEffect(() => { const tick = () => setNow(Date.now()), i = setInterval(tick, 5000); document.addEventListener('visibilitychange', tick); return () => { clearInterval(i); document.removeEventListener('visibilitychange', tick); }; }, []);
  const left = start - now, min = Math.ceil(left / 6e4), d = Math.floor(min / 1440), h = Math.floor(min / 60) % 24, m = min % 60, over = now >= +start + LONG;
  const boxes = [...(d ? [[d, d > 2 && d < 11 ? 'أيام' : 'يوم']] : []), ...(min >= 60 ? [[h, h > 2 && h < 11 ? 'ساعات' : 'ساعة']] : []), [m, m > 2 && m < 11 ? 'دقايق' : 'دقيقة']];
  return <div className="card row sp wrap" style={{ padding: '14px 18px', gap: 12 }}>
    <div className="row" style={{ gap: 10, flex: '1 1 200px' }}><span style={{ display: 'flex', color: 'var(--pri)', flex: 'none' }}><Icon n="clock" s={26} /></span>
      <div><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>{over ? 'امتحان المادة دي خلص' : left <= 0 ? 'الامتحان شغال دلوقتي. بالتوفيق!' : 'فاضل على الامتحان'}</strong><span className="mut">{date}</span></div></div>
    {left > 0 && <div className="row" role="timer" style={{ gap: 8 }}>{boxes.map(([v, t], i) => <div key={i} style={{ minWidth: 68, textAlign: 'center', background: 'var(--soft)', borderRadius: 10, padding: '6px 8px' }}><strong style={{ display: 'block', fontSize: 28, lineHeight: 1.25, fontVariantNumeric: 'tabular-nums' }}>{num(v)}</strong><span style={{ fontSize: 13 }}>{t}</span></div>)}</div>}
  </div>;
}
