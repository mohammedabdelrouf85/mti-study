import { useEffect, useState } from 'react';
import { useKept } from './spot.js';
import { rpc } from './api.js';
import { Wait, Icon, Seg, num, dur, failText } from './ui.jsx';
import { Line } from './chart.jsx';
import { DayList } from './daylist.jsx';

// "تحليل": the numbers of the whole site, for every student. The server sends totals only, never a name.
const cairo = (t, o) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { ...o, timeZone: 'Africa/Cairo' }).format(new Date(t));
const day = (d, o) => cairo(d + 'T12:00:00Z', o);
const hour = t => cairo(t, { hour: 'numeric', minute: '2-digit' });
const students = n => n === 1 ? 'طالب واحد' : n === 2 ? 'طالبين' : `${num(n)} ${n > 2 && n < 11 ? 'طلاب' : 'طالب'}`;
const hours = s => s < 3600 ? dur(s) : `${num(Math.round(s / 360) / 10)} ساعة`;
const SPANS = [['today', 'النهارده'], ['h24', 'آخر 24 ساعة'], ['d3', 'آخر 3 أيام'], ['d7', 'آخر 7 أيام'], ['d30', 'آخر 30 يوم'], ['m3', 'آخر 3 شهور'], ['all', 'من الأول']];
const WHAT = [['study', 'المذاكرة'], ['site', 'على الموقع'], ['came', 'دخلوا']];
const cell = { padding: '10px 3px', textAlign: 'start' };

// inside: shown as a tab of the admin's analysis page, which has its own title
export function Numbers({ inside }) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), [k, setK] = useKept('numbers.k', 'study'), [by, setBy] = useKept('numbers.by', 'days');
  useEffect(() => {
    let on = true; const load = () => rpc('site_stats').then(x => { if (on) { setV(x); setBad(''); } }).catch(e => on && setBad(failText(e)));
    load(); const i = setInterval(() => !document.hidden && load(), 60000);
    return () => { on = false; clearInterval(i); };
  }, []);
  const head = !inside && <div className="row sp wrap"><h1>تحليل</h1><span className="chip" style={{ fontSize: 14 }}><Icon n="lock" s={16} />أرقام مجمّعة من غير أسماء</span></div>;
  if (!v) return <>{head}<Wait bad={bad} /></>;
  const age = v.days.length, say = k === 'came' ? students : dur;
  const points = by === 'hours'
    ? v.hours.map(h => ({ key: h.at, tick: `\u2067${cairo(h.at, { hour: 'numeric' })}\u2069`, name: `${cairo(h.at, { weekday: 'long' })}، من ${hour(h.at)} لـ ${hour(+new Date(h.at) + 36e5)}`, v: h[k] }))
    : v.days.map(d => ({ key: d.day, tick: `${+d.day.slice(8)}/${+d.day.slice(5, 7)}`, name: day(d.day, { weekday: 'long', day: 'numeric', month: 'long' }), v: d[k] }));
  const boxes = [['طلاب على الموقع', num(v.users), 'كل اللي عندهم حساب'], ['أونلاين دلوقتي', num(v.online), 'استخدموا الموقع في آخر دقيقتين'], ['ساعات المذاكرة', hours(v.spans.all.study), 'كل الطلاب، من الأول'], ['ساعات على الموقع', hours(v.spans.all.site), 'بالمذاكرة وغيرها، من الأول']];
  return <>{head}{bad && <p className="err" role="alert">{bad}</p>}
    <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(150px,45%),1fr))', gap: 20 }}>{boxes.map(([a, b, c]) => <div key={a}><div className="mut">{a}</div><strong style={{ fontSize: 'clamp(22px,6vw,32px)', lineHeight: 1.35, display: 'block' }}>{b}</strong><div className="mut">{c}</div></div>)}</div>
    <section className="card col"><h2>على حسب المدة</h2>
      <table style={{ width: '100%', fontSize: 'clamp(12px,3.3vw,16px)' }}><thead><tr>{['المدة', 'دخلوا', 'مذاكرة', 'على الموقع'].map(h => <th key={h} scope="col" style={cell}>{h}</th>)}</tr></thead>
        <tbody>{SPANS.filter(([id]) => v.spans[id]).map(([id, name]) => <tr key={id}><th scope="row" style={cell}>{name}</th><td style={cell}>{num(v.spans[id].came)}</td><td style={cell}><strong>{dur(v.spans[id].study)}</strong></td><td style={cell}>{dur(v.spans[id].site)}</td></tr>)}</tbody></table>
      {age < 90 && <p className="mut">الموقع اتفتح يوم {day(v.born, { day: 'numeric', month: 'long' })}، فأي مدة أطول من عمره هي نفسها "من الأول".</p>}</section>
    <DayList id="numbers.days" days={[...v.days].reverse()} cols={[{ k: 'study', name: 'المذاكرة', say: dur }, { k: 'site', name: 'على الموقع', say: dur }, { k: 'came', name: 'دخلوا', say: students, avg: true }]} />
    <section className="card col"><h2>الرسم البياني</h2>
      <Seg v={k} set={setK} items={WHAT} />
      <Seg v={by} set={setBy} items={[['days', 'يوم بيوم'], ['hours', 'آخر 24 ساعة']]} />
      <Line label={WHAT.find(x => x[0] === k)[1]} say={say} axis={k === 'came' ? num : x => num(Math.round(x / (by === 'hours' ? 60 : 3600)))} unit={k === 'came' ? 1 : by === 'hours' ? 60 : 3600} points={points} />
      {k !== 'came' && <p className="mut">{by === 'hours' ? 'الأرقام على الجنب بالدقايق.' : 'الأرقام على الجنب بالساعات.'}</p>}</section>
    <p className="mut">مجموع الطلاب كلهم، ومن غير حسابات الأدمن والحسابات اللي اتمسحت. المذاكرة بتتحسب وانت بتحل أو بتقلّب كروت، ووقت الخمول مايتحسبش.</p></>;
}
