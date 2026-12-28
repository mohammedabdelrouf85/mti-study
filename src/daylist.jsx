import { useState } from 'react';
import { useKept } from './spot.js';
import { Seg, Icon, num } from './ui.jsx';
import { Calendar, cairoToday, dateName } from './calendar.jsx';
import { DAY1 } from './news.js';

// The analysis pages, day by day: the total of the days on top, then every day with its date. The days can be narrowed
// (the last 3, 7 or 30, or one picked from a calendar) and put in order by any number, from the highest or the lowest.
export const isDay = k => /^\d{4}-\d{2}-\d{2}$/.test(k);
const back = (today, n) => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10);

// The periods of a page with one more choice: any day, from a calendar. v is a period's key or a date
export function Periods({ items, v, set, wrap }) {
  const [open, setOpen] = useState(false), day = isDay(v), today = cairoToday();
  return <div className="col" style={{ gap: 8, width: '100%', minWidth: 0 }}>
    <Seg wrap={wrap} v={v} set={k => { setOpen(false); set(k); }} items={items} />
    <button className={`btn ${day ? '' : 'gh'}`} aria-expanded={open} onClick={() => setOpen(!open)} style={{ alignSelf: 'center' }}><Icon n="calendar" />{open ? 'اقفل التقويم' : day ? dateName('day', v) : 'اختار يوم من التقويم'}</button>
    {open && <Calendar only unit="day" date={day ? v : today} setDate={d => { set(d); setOpen(false); }} first={DAY1} days={[]} note="اختار أي يوم تشوف أرقامه." />}
  </div>;
}

const RANGES = [['3', 'آخر 3 أيام'], ['7', 'آخر 7 أيام'], ['30', 'آخر 30 يوم'], ['all', 'من الأول']];

// days: [{ day, ...numbers }], the newest first. cols: [{ k, name, say }], and avg: true for a number that is not added up.
// more: something under a day's numbers. top: something under the total, from the days that are shown
export function DayList({ days, cols, id, more, top }) {
  const [range, setRange] = useKept(`${id}.range`, '7'), [by, setBy] = useKept(`${id}.by`, 'day'), [low, setLow] = useKept(`${id}.low`, false), [shown, setShown] = useState(14);
  const today = cairoToday(), one = isDay(range), col = cols.find(c => c.k === by);
  const list = days.filter(d => d.day >= DAY1 && (one ? d.day === range : range === 'all' || d.day > back(today, +range)));
  const rows = [...list].sort((a, b) => ((col ? (a[col.k] || 0) - (b[col.k] || 0) : 0) || a.day.localeCompare(b.day)) * (low ? 1 : -1));
  const total = c => { const sum = list.reduce((a, d) => a + (d[c.k] || 0), 0); return c.avg ? list.length ? Math.round(sum / list.length) : 0 : sum; };
  const facts = (d, big) => <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(100px,30%),1fr))', gap: '12px 8px', margin: 0 }}>{cols.map(c => <div key={c.k}><dt className="mut" style={{ fontSize: 13 }}>{big && c.avg ? `${c.name} (متوسط اليوم)` : c.name}</dt><dd style={{ margin: 0, fontWeight: 600, fontSize: big ? 22 : c.k === by ? 20 : 16, color: !big && c.k === by ? 'var(--pri)' : undefined }}>{(c.say || num)(d[c.k] || 0)}</dd></div>)}</dl>;
  const pick = k => { setRange(k); setShown(14); };
  return <section className="card col" style={{ gap: 14 }}><h2>يوم بيوم بالتواريخ</h2>
    <Periods wrap items={RANGES} v={range} set={pick} />
    {!list.length ? <p className="mut">مفيش أرقام في اليوم ده.</p> : <>
      {!one && <div className="col" style={{ gap: 12, padding: 14, borderRadius: 12, background: 'var(--soft)' }}>
        <div className="row sp wrap"><strong style={{ fontSize: 18 }}>الإجمالي</strong><span className="mut">{`عدد الأيام: ${num(list.length)}`}</span></div>
        {facts(Object.fromEntries(cols.map(c => [c.k, total(c)])), true)}{top?.(list)}</div>}
      {!one && <div className="row wrap" style={{ gap: 8 }}>
        <select aria-label="رتّب على حسب" value={by} onChange={e => setBy(e.target.value)} style={{ flex: '1 1 180px' }}><option value="day">رتّب بالتاريخ</option>{cols.map(c => <option key={c.k} value={c.k}>{`رتّب بـ: ${c.name}`}</option>)}</select>
        <div style={{ flex: '1 1 260px', minWidth: 0 }}><Seg v={low} set={setLow} items={by === 'day' ? [[false, 'الأحدث الأول'], [true, 'الأقدم الأول']] : [[false, 'من الأعلى للأقل'], [true, 'من الأقل للأعلى']]} /></div></div>}
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{rows.slice(0, shown).map(d => <li key={d.day} className="line col" style={{ gap: 10, paddingBlock: 14 }}>
        <div className="row wrap" style={{ gap: 8 }}><strong style={{ fontSize: 17 }}>{dateName('day', d.day)}</strong>{d.day === today && <span className="chip">النهارده</span>}</div>
        {facts(d)}{more?.(d)}</li>)}</ol>
      {rows.length > shown && <button className="btn gh" onClick={() => setShown(shown + 14)}>اعرض كمان</button>}</>}
  </section>;
}
