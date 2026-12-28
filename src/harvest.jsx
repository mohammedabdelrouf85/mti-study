import { useEffect, useState } from 'react';
import { useKept, recall } from './spot.js';
import { rpc } from './api.js';
import { Wait, Icon, Seg, num, pts, dur, failText } from './ui.jsx';
import { SUBJECTS } from './pages.jsx';

// "حصادك": a short look back at the day, the week and the month. The server answers about the one who asks only.
const date = (d, o) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { ...o, timeZone: 'UTC' }).format(new Date(d));
const short = d => date(d, { day: 'numeric', month: 'long' });
const NAMES = { day: ['النهارده', 'امبارح'], week: ['الأسبوع ده', 'الأسبوع اللي فات'], month: ['الشهر ده', 'الشهر اللي فات'] };
const days = n => n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : `${num(n)} ${n > 2 && n < 11 ? 'أيام' : 'يوم'}`;
const nothing = x => !x.secs && !x.answers && !x.cards && !x.pts;

// one kind sentence at the top, from what really happened
function line(k, old, x) {
  if (nothing(x)) return old ? 'مفيش مذاكرة متسجلة هنا.' : k === 'day' ? 'لسه النهارده مابدأش. 10 دقايق تكفي تبدأ بيها.' : 'لسه مفيش مذاكرة هنا. ابدأ النهارده.';
  if (k === 'day') return x.secs >= 7200 ? 'يوم تقيل. عاش بجد!' : x.days ? 'يوم حلو. كمّل كده.' : 'بداية كويسة. كل دقيقة بتفرق.';
  return x.days ? `ذاكرت ${days(x.days)} من ${num(x.len)}. عاش!` : 'بداية كويسة. كل دقيقة بتفرق.';
}

export function Harvest({ app }) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), [k, setK] = useKept('harvest.k', () => app.topic.split(':')[0] || 'day'), [old, setOld] = useKept('harvest.old', () => app.topic.endsWith(':1') ? 1 : 0), { flush } = app;
  useEffect(() => {
    let on = true; const load = () => flush().then(() => rpc('my_harvest')).then(x => { if (on) { setV(x); setBad(''); } }).catch(e => on && setBad(failText(e)));
    load(); const back = () => !document.hidden && load(); document.addEventListener('visibilitychange', back);
    return () => { on = false; document.removeEventListener('visibilitychange', back); };
  }, [flush]);
  const head = <div className="row sp wrap"><h1>حصادك</h1><span className="chip" style={{ fontSize: 14 }}><Icon n="lock" s={16} />ليك انت بس</span></div>;
  if (!v) return <>{head}<Wait bad={bad} /></>;
  const x = v[k][old], other = v[k][1 - old], top = x.top && SUBJECTS.find(s => s[4] === x.top.s), more = x.secs - other.secs, right = x.answers - x.wrong;
  const extra = [x.exams && `امتحانات: ${num(x.exams)}`, x.essays && `مقالي: ${num(x.essays)}`, x.games && `ألعاب سرعة: ${num(x.games)}`].filter(Boolean);
  const when = k === 'day' ? date(x.from, { weekday: 'long', day: 'numeric', month: 'long' }) : k === 'month' ? date(x.from, { month: 'long', year: 'numeric' }) : `من ${short(x.from)} لـ ${short(x.to)}`;
  return <>{head}{bad && <p className="err" role="alert">{bad}</p>}
    <Seg v={k} set={n => { setK(n); setOld(0); }} items={[['day', 'اليوم'], ['week', 'الأسبوع'], ['month', 'الشهر']]} />
    <Seg v={old} set={setOld} items={NAMES[k].map((n, i) => [i, n])} />
    <section className="card col" aria-live="polite" style={{ gap: 16 }}>
      <div style={{ textAlign: 'center' }}><div className="mut">{when}</div>
        <strong style={{ display: 'block', fontSize: 'clamp(34px,11vw,52px)', lineHeight: 1.35 }}>{dur(x.secs)}</strong>
        <div className="mut">مذاكرة</div>
        <p style={{ fontSize: 18, fontWeight: 600, paddingTop: 8 }}>{line(k, old, x)}</p></div>
      {!nothing(x) && <><div className="facts trio">{[['أسئلة حليتها', num(x.answers), x.answers ? `${num(right)} صح و${num(x.wrong)} غلط` : ''], ['كروت راجعتها', num(x.cards), ''], ['النقط', num(x.pts), '']].map(([a, b, c]) => <div key={a}><div className="mut">{a}</div><strong style={{ fontSize: 'clamp(22px,6vw,30px)', display: 'block' }}>{b}</strong>{c && <div className="mut" style={{ fontSize: 13 }}>{c}</div>}</div>)}</div>
        {top && <p>أكتر مادة: <strong className="en">{top[0]}</strong> ({dur(x.top.secs)})</p>}
        {k !== 'day' && x.best && <p>أحسن يوم: <strong>{date(x.best.day, { weekday: 'long', day: 'numeric', month: 'long' })}</strong> ({dur(x.best.secs)})</p>}
        {extra.length > 0 && <p>{extra.join('، ')}</p>}</>}
      {!old && !nothing(other) && <p className="note">{k === 'day' ? (more > 59 ? `ذاكرت أكتر من امبارح بـ ${dur(more)}.` : `امبارح: ${dur(other.secs)} مذاكرة و${pts(other.pts)}.`) : k === 'week' ? `الأسبوع اللي فات كله: ${dur(other.secs)} مذاكرة و${pts(other.pts)}.` : `الشهر اللي فات كله: ${dur(other.secs)} مذاكرة و${pts(other.pts)}.`}</p>}
    </section>
    <button className="btn gh" onClick={() => app.go('progress')} style={{ alignSelf: 'center' }}>التفاصيل في تقدمي</button></>;
}
