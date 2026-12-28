import { I3 } from './fx.jsx';

// The evening line on the home page: from 9 at night the harvest of the day (of the week on a Friday, of the month on its
// last day), and until 4 in the morning the one of the day that just ended. Cairo time. Only after real study.
const cairo = (t, o) => +new Intl.DateTimeFormat('en-US', { ...o, timeZone: 'Africa/Cairo' }).format(t);
export function HarvestCard({ app }) {
  const s = app.me.streak, now = Date.now(), h = cairo(now, { hour: 'numeric', hourCycle: 'h23' }), late = h < 4;
  if (!(late ? s?.week?.[5] : h >= 21 && (s?.secs > 0 || app.me.today > 0))) return null;
  const k = late ? 'day' : cairo(now + 864e5, { day: 'numeric' }) === 1 ? 'month' : new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'Africa/Cairo' }).format(now) === 'Fri' ? 'week' : 'day';
  const title = late ? 'حصاد امبارح جاهز' : k === 'month' ? 'حصاد شهرك جاهز' : k === 'week' ? 'حصاد أسبوعك جاهز' : 'حصاد يومك جاهز';
  return <button className="card row cover" onClick={() => app.go('harvest', '', `${k}:${late ? 1 : 0}`)} style={{ gap: 16, width: '100%', borderColor: 'var(--pri)' }}><I3 n="chart" /><span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>{title}</strong><span className="mut">شوف عملت إيه في دقيقة.</span></span></button>;
}
