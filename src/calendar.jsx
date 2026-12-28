// The calendar of the honour board: pick a day, a month or a year. Dates are "yyyy-mm-dd" text in Cairo days.
import { useState } from 'react';
import { Icon, Seg } from './ui.jsx';
import './calendar.css';

export const cairoToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const at = s => new Date(`${s}T12:00:00Z`), iso = (y, m, d = 1) => new Date(Date.UTC(y, m, d, 12)).toISOString().slice(0, 10);
const say = (s, o) => at(s).toLocaleDateString('ar-EG-u-nu-latn', { ...o, timeZone: 'UTC' });
export const dateName = (unit, s) => unit === 'day' ? say(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : unit === 'month' ? say(s, { month: 'long', year: 'numeric' }) : s.slice(0, 4);
// is today inside the picked period (its list still moves)
export const stillOpen = (unit, s) => cairoToday().slice(0, { day: 10, month: 7, year: 4 }[unit]) === s.slice(0, { day: 10, month: 7, year: 4 }[unit]);

const Arrow = ({ next, label, ...x }) => <button className="calarrow" aria-label={label} {...x}><span style={next ? { transform: 'scaleX(-1)' } : undefined}><Icon n="back" s={20} /></span></button>;

// only: days only, without the choice of month or year
export function Calendar({ unit, setUnit, date, setDate, first, days, only, note }) {
  const today = cairoToday(), from = first && first < today ? first : today;
  const [view, setView] = useState(date), y = +view.slice(0, 4), m = +view.slice(5, 7) - 1;
  const has = new Set(days), months = new Set(days.map(d => d.slice(0, 7)));
  const out = (s, n) => s.slice(0, n) < from.slice(0, n) || s.slice(0, n) > today.slice(0, n);
  const lead = (at(iso(y, m)).getUTCDay() + 1) % 7, len = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();   // the week starts on Saturday
  const cell = (key, s, label, n, dot, name) => <button key={key} className={`calcell${dot ? ' has' : ''}${s.slice(0, n) === today.slice(0, n) ? ' now' : ''}`} disabled={out(s, n)} aria-pressed={s.slice(0, n) === date.slice(0, n)} aria-label={name} onClick={() => setDate(s)}>{label}<i aria-hidden="true" /></button>;
  return <section className="card cal">
    {!only && <Seg v={unit} set={u => { setUnit(u); setView(date); }} items={[['day', 'باليوم'], ['month', 'بالشهر'], ['year', 'بالسنة']]} />}
    {unit !== 'year' && <div className="calhead">
      <Arrow label="اللي قبله" disabled={unit === 'day' ? view.slice(0, 7) <= from.slice(0, 7) : y <= +from.slice(0, 4)} onClick={() => setView(unit === 'day' ? iso(y, m - 1) : iso(y - 1, 0))} />
      <strong aria-live="polite">{unit === 'day' ? dateName('month', view) : y}</strong>
      <Arrow next label="اللي بعده" disabled={unit === 'day' ? view.slice(0, 7) >= today.slice(0, 7) : y >= +today.slice(0, 4)} onClick={() => setView(unit === 'day' ? iso(y, m + 1) : iso(y + 1, 0))} /></div>}
    {unit === 'day' ? <div className="calgrid week">
      {Array.from({ length: 7 }, (_, i) => <span key={i} className="calday">{say(iso(2026, 0, 3 + i), { weekday: 'short' })}</span>)}
      {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
      {Array.from({ length: len }, (_, i) => { const s = iso(y, m, i + 1); return cell(s, s, i + 1, 10, has.has(s), dateName('day', s)); })}</div>
      : unit === 'month' ? <div className="calgrid big">{Array.from({ length: 12 }, (_, i) => { const s = iso(y, i); return cell(s, s, say(s, { month: 'long' }), 7, months.has(s.slice(0, 7)), dateName('month', s)); })}</div>
      : <div className="calgrid big">{Array.from({ length: +today.slice(0, 4) - +from.slice(0, 4) + 1 }, (_, i) => { const n = +from.slice(0, 4) + i, s = iso(n, 0); return cell(s, s, n, 4, days.some(d => d.startsWith(`${n}-`)), String(n)); })}</div>}
    <p className="mut calnote">{!note && <i aria-hidden="true" />}{note || 'النقطة معناها إن فيه مذاكرة اتسجلت. الأرقام من أول ما الموقع اشتغل.'}</p>
  </section>;
}
