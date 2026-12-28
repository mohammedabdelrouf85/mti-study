import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { StreakCard } from './streak.jsx';
import { Wait, failText, num, pts } from './ui.jsx';

// The student's own streak in numbers: the card of the day, the last 12 weeks, the best weekday and the past runs.
const DAY = 864e5, fmt = o => d => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { ...o, timeZone: 'UTC' }).format(d);
const date = fmt({ day: 'numeric', month: 'long' }), weekday = fmt({ weekday: 'long' }), letter = fmt({ weekday: 'narrow' });
const mins = s => Math.round(s / 60);
const Fact = ({ v, children }) => <div className="sp-fact"><strong>{v}</strong><span>{children}</span></div>;

export function StreakPage({ app }) {
  const [v, setV] = useState(null), [bad, setBad] = useState('');
  const load = () => rpc('my_streak').then(x => { setV(x); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); }, [app.me.today]);
  if (!v) return <><StreakCard s={app.me.streak} /><Wait bad={bad} again={load} /></>;

  const today = Date.parse(v.day), sat = (new Date(today).getUTCDay() + 1) % 7;   // the week starts on Saturday
  const at = i => today - i * DAY, secs = t => v.days[new Date(t).toISOString().slice(0, 10)] || 0;
  const cells = Array.from({ length: 77 + sat + 1 }, (_, i) => { const t = at(77 + sat - i), s = secs(t); return { t, s, k: s >= v.need * 3 ? 3 : s >= v.need ? 2 : s > 0 ? 1 : 0 }; });
  const month = Array.from({ length: 30 }, (_, i) => secs(at(i))), done = month.filter(s => s >= v.need).length;
  const used = month.filter(s => s > 0), average = used.length ? mins(used.reduce((a, b) => a + b, 0) / used.length) : 0;
  const byDay = Array.from({ length: 7 }, () => 0); cells.forEach(c => { byDay[new Date(c.t).getUTCDay()] += c.s; });
  const top = Math.max(...byDay), week = Array.from({ length: 7 }, (_, i) => (6 + i) % 7), sunday = Date.UTC(2023, 0, 1);

  return <div className="streakpage">
    <StreakCard s={v} />
    <section className="card sp-facts">
      <Fact v={num(v.total)}>أيام اتحسبت من الأول</Fact>
      <Fact v={num(done)}>أيام اتحسبت في آخر 30 يوم</Fact>
      <Fact v={num(average)}>متوسط الدقايق في يوم المذاكرة</Fact>
      <Fact v={num(v.pts)}>نقط جت من الستريك</Fact>
    </section>

    <section className="card col">
      <div><h2>آخر 12 أسبوع</h2><p className="mut">كل مربع يوم. كل ما اللون يقوى، ذاكرت أكتر.</p></div>
      <div className="sp-map" role="img" aria-label="خريطة أيام المذاكرة في آخر 12 أسبوع">
        {week.map(d => <small key={d} style={{ gridRow: week.indexOf(d) + 1 }}>{letter(sunday + d * DAY)}</small>)}
        {cells.map((c, i) => <i key={c.t} className={`k${c.k}${c.t === today ? ' now' : ''}`} style={{ gridRow: i % 7 + 1, gridColumn: Math.floor(i / 7) + 2 }} title={`${date(c.t)}: ${mins(c.s)} دقيقة`} />)}
      </div>
      <div className="sp-key"><span><i className="k0" />مفيش</span><span><i className="k1" />أقل من اليوم المحسوب</span><span><i className="k2" />يوم محسوب</span><span><i className="k3" />3 أضعاف أو أكتر</span></div>
    </section>

    <section className="card col">
      <div><h2>بتذاكر أكتر يوم إيه؟</h2><p className="mut">{top ? <>أكتر يوم: <strong>{weekday(sunday + byDay.indexOf(top) * DAY)}</strong></> : 'لسه مفيش مذاكرة تتحسب.'}</p></div>
      {week.map(d => <div key={d} className="sp-bar"><span>{weekday(sunday + d * DAY)}</span><b><i style={{ width: `${top ? 100 * byDay[d] / top : 0}%` }} /></b><small>{mins(byDay[d])} دقيقة</small></div>)}
    </section>

    <section className="card col">
      <h2>الستريكات اللي عملتها</h2>
      {v.runs.map(r => <div key={r.a} className="row line sp"><span>{r.n === 1 ? date(Date.parse(r.a)) : `${date(Date.parse(r.a))} - ${date(Date.parse(r.b))}`}</span><strong>{r.n === 1 ? 'يوم واحد' : r.n === 2 ? 'يومين' : `${r.n} ${r.n < 11 ? 'أيام' : 'يوم'}`}</strong></div>)}
      {!v.runs.length && <p className="mut">لسه ماعملتش ستريك. أول يوم محسوب هيظهر هنا.</p>}
      {v.next > 0 && <p className="mut">اليوم الجاي في الستريك بيديك {pts(v.next)}.</p>}
    </section>
  </div>;
}
