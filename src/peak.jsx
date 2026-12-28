import { useState } from 'react';
import { useKept } from './spot.js';
import { Seg, Meter, dur } from './ui.jsx';
import { dateName } from './calendar.jsx';
import { Periods, isDay } from './daylist.jsx';
import { Clock, span, allHours, top, long } from './days.jsx';

// The busiest hour of the students, for any stretch of days: today, the last 3, the week, the month, or a day, a week or a
// month picked from the calendar. Built from what the study days tab already asked for, so it costs no call of its own.
const WEEK = [6, 0, 1, 2, 3, 4, 5], weekday = d => new Date(d + 'T00:00:00Z').getUTCDay();
const move = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const name = w => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 2 + w)));
const RANGES = [['today', 'النهارده'], ['yest', 'امبارح'], ['3', 'آخر 3 أيام'], ['7', 'آخر 7 أيام'], ['month', 'الشهر ده'], ['all', 'من الأول']];

// is a day inside the picked stretch. unit is for a picked date: the day itself, its week (Saturday first) or its month
export function within(today, range, unit) {
  if (isDay(range)) {
    if (unit === 'month') return d => d.slice(0, 7) === range.slice(0, 7);
    if (unit === 'week') { const a = move(range, -((weekday(range) + 1) % 7)), b = move(a, 6); return d => d >= a && d <= b; }
    return d => d === range;
  }
  if (range === 'today') return d => d === today;
  if (range === 'yest') return d => d === move(today, -1);
  if (range === 'month') return d => d.slice(0, 7) === today.slice(0, 7);
  if (range === 'all') return () => true;
  return d => d > move(today, -range) && d <= today;
}

// the hours of some days added up, and the one hour of one day that had the most
export function add(days) {
  const hours = Array(24).fill(0); let one = null;
  for (const d of days) allHours(d.hours).forEach((s, h) => { hours[h] += s; if (s > 0 && (!one || s > one.secs)) one = { day: d.day, h, secs: s }; });
  const known = hours.reduce((a, b) => a + b, 0);
  return { hours, one, known, peak: known ? top(hours) : null, secs: days.reduce((a, d) => a + d.secs, 0) };
}

export function PeakHours({ v }) {
  const [range, setRange] = useKept('peak.range', 'today'), [unit, setUnit] = useKept('peak.unit', 'day'), [open, setOpen] = useState(null);
  const of = (r, u) => { const has = within(v.today, r, u); return add(v.days.filter(d => has(d.day))); };
  const now = of(range, unit), has = within(v.today, range, unit), list = v.days.filter(d => has(d.day));
  const many = isDay(range) ? unit !== 'day' : !['today', 'yest'].includes(range);
  const ranked = now.hours.map((s, h) => [h, s]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const pick = r => { setRange(r); setOpen(null); };
  return <section className="card col" style={{ gap: 16 }}><h2>أكتر ساعة مذاكرة</h2>
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{[['today', 'النهارده'], ['3', 'آخر 3 أيام'], ['7', 'آخر 7 أيام'], ['month', 'الشهر ده']].map(([k, n]) => { const x = of(k); return <li key={k} className="line">
      <button onClick={() => pick(k)} aria-pressed={range === k} className="row sp wrap" style={{ width: '100%', minHeight: 44, gap: '2px 12px', textAlign: 'start' }}>
        <span style={{ fontWeight: range === k ? 700 : 400, color: range === k ? 'var(--pri)' : undefined }}>{n}</span>
        {x.peak === null ? <span className="mut">مفيش مذاكرة</span> : <span><strong>{span(x.peak)}</strong> <span className="mut">{dur(x.hours[x.peak])}</span></span>}</button></li>; })}</ul>
    <Periods wrap items={RANGES} v={range} set={pick} />
    {isDay(range) && <Seg v={unit} set={u => { setUnit(u); setOpen(null); }} items={[['day', 'اليوم ده'], ['week', 'أسبوعه'], ['month', 'شهره']]} />}
    {isDay(range) && <p className="mut">{unit === 'day' ? dateName('day', range) : unit === 'month' ? dateName('month', range) : `أسبوع ${long(move(range, -((weekday(range) + 1) % 7)))}`}</p>}
    {now.peak === null ? <p className="mut">{now.secs ? 'فيه مذاكرة، بس ساعاتها مش متسجلة.' : 'مفيش مذاكرة في الفترة دي.'}</p> : <>
      <div className="col" style={{ gap: 4, padding: 14, borderRadius: 12, background: 'var(--soft)' }}><span className="mut">أكتر ساعة بيذاكروا فيها</span>
        <strong style={{ fontSize: 'clamp(21px,5.6vw,28px)' }}>{span(now.peak)}</strong><span className="mut">{`${dur(now.hours[now.peak])} من ${dur(now.known)} مذاكرة`}</span></div>
      <Clock list={now.hours} h={120} />
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{ranked.map(([h, s], i) => <li key={h} className="row sp wrap" style={{ gap: '2px 12px', padding: '6px 0' }}><span className="row" style={{ gap: 8 }}><strong className="mut" style={{ width: 24, textAlign: 'center' }}>{i + 1}</strong>{span(h)}</span><strong>{dur(s)}</strong></li>)}</ol>
      {many && <p className="mut">{`أعلى ساعة في يوم لوحده: ${long(now.one.day)}، ${span(now.one.h)} (${dur(now.one.secs)})`}</p>}</>}
    {many && list.length > 0 && <><h3 style={{ margin: 0 }}>كل يوم في الأسبوع بيذاكروا امتى</h3>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{WEEK.map(w => { const x = add(list.filter(d => weekday(d.day) === w)); return <li key={w} className="line col" style={{ gap: 8 }}>
        <button disabled={x.peak === null} onClick={() => setOpen(open === w ? null : w)} aria-expanded={open === w} className="col" style={{ width: '100%', minHeight: 44, gap: 6, textAlign: 'start' }}>
          <span className="row sp wrap" style={{ width: '100%', gap: '2px 12px' }}><strong>{name(w)}</strong>{x.peak === null ? <span className="mut">مفيش مذاكرة</span> : <span>{span(x.peak)} <span className="mut">{dur(x.hours[x.peak])}</span></span>}</span>
          {x.peak !== null && <Meter p={Math.round(100 * x.hours[x.peak] / now.hours[now.peak])} />}</button>
        {open === w && x.peak !== null && <Clock list={x.hours} />}</li>; })}</ul></>}
    {v.from && <p className="mut">{`الساعات متسجلة من يوم ${long(v.from)}. الساعة بتوقيت القاهرة.`}</p>}
  </section>;
}
