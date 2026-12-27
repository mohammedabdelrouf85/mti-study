import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { Icon, Html, Wait, Meter, num, failText } from './ui.jsx';
import { fmt } from './format.js';
import { SUBJECTS } from './pages.jsx';

// The student's own mistakes in one subject: how often, the one missed most, the topic missed most and what to work on.
// Only the signed-in student's come from the server, and no answer is shown: solving again shows it.
export const MineCard = ({ app }) => <button className="card row cover" onClick={() => app.go('mine')} style={{ gap: 16, width: '100%' }}><span aria-hidden="true" style={{ fontSize: 30, lineHeight: 1 }}>📌</span><span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>الحاجات اللي انت وقعت فيها</strong><span className="mut">بتظهر لك انت بس، وتركز على إيه</span></span></button>;

// "ثبّت معلوماتك": the wrong questions that are back today. On a subject page it opens them; on the home page it lists the subjects that have some.
const Redo = ({ children }) => <><span aria-hidden="true" style={{ fontSize: 30, lineHeight: 1 }}>🔁</span><span style={{ flex: 1, textAlign: 'right' }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>ثبّت معلوماتك</strong><span className="mut">{children}</span></span></>;
const WRAP = { gap: 16, width: '100%', borderColor: 'var(--pri)' };
export function RedoCard({ app }) {
  const n = Object.keys(app.me.redo || {}).length, later = app.me.subs[app.sub].later || 0;
  if (n) return <button className="card row cover" onClick={() => app.go('again', 'redo')} style={WRAP}><Redo>أسئلة غلطت فيها ورجعتلك النهارده: <strong>{num(n)}</strong>. حلها دلوقتي.</Redo></button>;
  return later > 0 ? <div className="card row" style={{ gap: 16 }}><Redo>أسئلة غلطت فيها وهترجعلك الأيام الجاية: <strong>{num(later)}</strong>.</Redo></div> : null;
}
export function RedoHome({ app }) {
  const list = SUBJECTS.filter(s => app.me.subs[s[4]]?.redo > 0);
  return list.length > 0 && <section className="card col" style={{ gap: 12, borderColor: 'var(--pri)' }}><div className="row" style={{ gap: 16 }}><Redo>أسئلة غلطت فيها ورجعتلك النهارده. دوس على المادة وحلها.</Redo></div>
    <div className="row wrap" style={{ gap: 8 }}>{list.map(([en, , , , k]) => <button key={k} className="btn gh" onClick={() => app.open(k, 'again')}><span className="en">{en}</span><strong>{num(app.me.subs[k].redo)}</strong></button>)}</div></section>;
}

const times = n => `${num(n)} ${n > 2 && n < 11 ? 'مرات' : 'مرة'}`;
const Q = ({ h }) => <Html lang="en" style={{ direction: 'ltr', textAlign: 'left', fontWeight: 600 }} h={fmt(h, 1)} />;

export function Mine({ app }) {
  const { sub, name, go } = app, [v, setV] = useState(null), [bad, setBad] = useState('');
  const load = () => { setBad(''); app.flush().then(() => rpc('my_misses', { p_subject: sub })).then(setV).catch(e => setBad(failText(e))); };
  useEffect(load, [sub]);
  const all = v ? [...v.qs, ...v.cards] : [], sum = l => l.reduce((a, x) => a + Math.max(1, x.n), 0), worst = [...all].sort((a, b) => b.n - a.n)[0];
  // every topic with its misses, the most missed first; "still" is what has not been put right yet
  const topics = Object.entries(all.reduce((o, x) => { if (v.names?.[x.t]) { const t = o[x.t] ||= { n: 0, still: 0 }; t.n += Math.max(1, x.n); if (x.still) t.still++; } return o; }, {})).sort((a, b) => b[1].n - a[1].n || b[1].still - a[1].still);
  const focus = [...topics].filter(t => t[1].still).sort((a, b) => b[1].still - a[1].still || b[1].n - a[1].n).slice(0, 3);
  const again = v?.qs.some(x => app.me.qs[x.id] === 0), card = v?.cards.find(x => x.still);
  return <><button onClick={() => go('subject')} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)' }}><Icon n="back" s={18} /><span className="en">{name}</span></button>
    <p className="row" style={{ gap: 8 }}><Icon n="lock" s={16} />الغلطات دي بتظهر لك انت بس من بين الطلاب.</p>
    {!v ? <Wait bad={bad} again={load} /> : !all.length ? <p className="card">لسه ماوقعتش في حاجة في المادة دي.</p> : <>
      <div className="card col" style={{ gap: 16 }}>
        <div><div className="mut">غلطت في المادة دي</div><strong style={{ fontSize: 28 }}>{times(sum(all))}</strong><div className="mut">{num(v.qs.length)} سؤال و{num(v.cards.length)} كارت</div></div>
        <div className="col" style={{ gap: 6 }}><div className="mut">أكتر حاجة وقعت فيها ({times(Math.max(1, worst.n))})</div><Q h={worst.q} /></div>
        {topics.length > 0 && <div><div className="mut">أكتر موضوع وقعت فيه</div><strong style={{ fontSize: 20 }}>{v.names[topics[0][0]]}</strong> <span className="mut">({times(topics[0][1].n)})</span></div>}
      </div>
      {focus.length > 0 && <section className="card col" style={{ gap: 6 }}><h2>ركز على إيه</h2><p className="mut">المواضيع اللي لسه فيها حاجات ماظبطتهاش.</p>{focus.map(([t, x], i) => <button key={t} className="row line" onClick={() => go('part', '', t)} style={{ width: '100%', gap: 12 }}><strong className="mut" style={{ width: 22, flex: 'none' }}>{i + 1}</strong><strong style={{ flex: 1, fontWeight: 600 }}>{v.names[t]}</strong><span className="mut">{num(x.still)} لسه غلط</span><Icon n="back" s={18} /></button>)}</section>}
      {topics.length > 1 && <section className="card col" style={{ gap: 10 }}><h2>غلطاتك في كل موضوع</h2>{topics.map(([t, x]) => <div key={t} className="col" style={{ gap: 4 }}><div className="row sp" style={{ gap: 12 }}><span>{v.names[t]}</span><span className="mut">{times(x.n)}</span></div><Meter p={Math.round(100 * x.n / topics[0][1].n)} /></div>)}</section>}
      {v.qs.length > 0 && <List title="أسئلة وقعت فيها" list={v.qs} names={v.names} act={again && <button className="btn" onClick={() => go('again', 'wrong')}>حل الغلط تاني</button>} />}
      {v.cards.length > 0 && <List title="كروت وقعت فيها" list={v.cards} names={v.names} act={card && <button className="btn" onClick={() => go('flash', '', '', card.id)}>راجع الكروت</button>} />}</>}</>;
}

function List({ title, list, names, act }) {
  const [more, setMore] = useState(10), still = list.filter(x => x.still).length;
  return <section className="card col" style={{ gap: 6 }}><div className="row sp wrap"><div><h2>{title} ({num(list.length)})</h2>{still > 0 && <p className="mut">منهم {num(still)} لسه ماظبطوش.</p>}</div>{act}</div>
    {list.slice(0, more).map(x => <div key={x.id} className="line col" style={{ gap: 8 }}><Q h={x.q} />{x.code && <pre className="code">{x.code}</pre>}
      <div className="row wrap" style={{ gap: 8 }}>{names?.[x.t] && <span className="chip">{names[x.t]}</span>}<span className="mut">غلطت فيه {times(Math.max(1, x.n))}</span>{x.still === false && <span className="chip" style={{ color: 'var(--ok)' }}>صلّحتها</span>}</div></div>)}
    {list.length > more && <button className="btn gh" onClick={() => setMore(more + 10)} style={{ alignSelf: 'center' }}>اعرض كمان</button>}</section>;
}
