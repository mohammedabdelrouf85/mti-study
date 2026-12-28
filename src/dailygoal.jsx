import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { Wait, Icon, Meter, num, pts, failText } from './ui.jsx';
import './dailygoal.css';

// "هدف النهارده": the student picks today's goal, the ring fills while they study, and the bonus comes when all of it is done.
// The counting, the numbers and the payment are on the server. key, name, step, most
const PARTS = [['mins', 'دقايق مذاكرة', 15, 600], ['mcq', 'أسئلة MCQ', 10, 300], ['tf', 'صح وغلط', 10, 300], ['cards', 'فلاش كاردز', 10, 300], ['slides', 'سلايدات شرح', 5, 100]];
const EASY = [['خفيف', { mins: 30, mcq: 20, tf: 10, cards: 10, slides: 0 }], ['متوسط', { mins: 60, mcq: 40, tf: 20, cards: 30, slides: 5 }], ['تقيل', { mins: 120, mcq: 80, tf: 40, cards: 50, slides: 20 }]];
const NONE = Object.fromEntries(PARTS.map(p => [p[0], 0]));
// the size of a goal is the points of its parts. A bigger one is paid more for each: tiers are [from this size, percent paid]
const size = (v, w) => Math.floor(PARTS.reduce((n, [k]) => n + w[k] * v.rates[k], 0));
const tier = (v, n) => (v.tiers || [[0, 100]]).filter(t => t[0] <= n).pop()[1];
const worth = (v, w) => Math.floor(size(v, w) * tier(v, size(v, w)) / 100);
const next = (v, w) => (v.tiers || []).find(t => t[0] > size(v, w));
const times = p => <bdi className="en">×{p / 100}</bdi>;
const least = (v, w) => Math.max(w.mins, Math.ceil(PARTS.reduce((n, [k]) => n + w[k] * (v.secs[k] || 0), 0) / 60));
const share = (have, want) => want ? Math.min(1, have / want) : 1;

function Ring({ p, done }) {
  const R = 52, C = 2 * Math.PI * R;
  return <div className="goalring" role="img" aria-label={`${p}%`}>
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r={R} className="goaltrack" />{p > 0 && <circle cx="60" cy="60" r={R} className="goalfill" strokeDasharray={C} strokeDashoffset={C * (1 - p / 100)} transform="rotate(-90 60 60)" />}</svg>
    <strong>{done ? <Icon n="tick" s={46} /> : <bdi className="en">{p}%</bdi>}</strong></div>;
}

export function GoalCard({ app }) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), [w, setW] = useState(null), [busy, setBusy] = useState(false), { flush, refresh } = app;
  const take = x => { setV(x); setBad(''); if (x.total > app.me.total) refresh(); };
  useEffect(() => {
    let on = true; const load = () => flush().then(() => rpc('my_goal')).then(x => on && take(x)).catch(e => on && setBad(failText(e)));
    load(); const i = setInterval(() => !document.hidden && load(), 60000);
    return () => { on = false; clearInterval(i); };
  }, []);
  if (!v) return bad ? null : <section className="card"><h2>هدف النهارده</h2><Wait n={2} /></section>;   /* no answer, or a database without it yet: the home page stays as it was */
  const g = v.goal;
  if (w) {
    const got = worth(v, w), up = next(v, w), now = tier(v, size(v, w)), need = least(v, w), low = g?.want || NONE, same = g && PARTS.every(([k]) => w[k] === g.want[k]);
    const put = (k, n, most) => setW(o => ({ ...o, [k]: Math.max(low[k], Math.min(most, n || 0)) }));
    const save = () => app.act(async () => { await flush(); take(await rpc('set_goal', Object.fromEntries(PARTS.map(([k]) => ['p_' + k, w[k]])))); setW(null); }, setBusy);
    return <section className="card col"><h2>{g ? 'كبّر هدف النهارده' : 'حدد هدف النهارده'}</h2>
      {!g && <div className="row wrap">{EASY.map(([n, x]) => <button key={n} className="btn gh" onClick={() => setW(x)}>{n}</button>)}</div>}
      <div>{PARTS.map(([k, n, step, most]) => <div key={k} className="row line sp goalset"><label htmlFor={`goal-${k}`}>{n}</label><span className="row" style={{ gap: 6 }}>
        <button type="button" className="goalstep" aria-label={`قلّل: ${n}`} disabled={w[k] <= low[k]} onClick={() => put(k, w[k] - step, most)}>−</button>
        <input id={`goal-${k}`} className="en" inputMode="numeric" value={w[k]} onChange={e => setW(o => ({ ...o, [k]: Math.min(most, +e.target.value.replace(/\D/g, '') || 0) }))} onBlur={() => put(k, w[k], most)} />
        <button type="button" className="goalstep" aria-label={`زوّد: ${n}`} disabled={w[k] >= most} onClick={() => put(k, w[k] + step, most)}>+</button></span></div>)}</div>
      <p aria-live="polite">لو خلصته كله تاخد <strong>{pts(got)}</strong> زيادة.{now > 100 && <span> فيها مكافأة الهدف الكبير {times(now)}.</span>}{need > w.mins && <span className="mut"> وأقل وقت مذاكرة للهدف ده: {num(need)} دقيقة.</span>}</p>
      {up && <p className="mut">كبّر الهدف لحد {pts(Math.floor(up[0] * up[1] / 100))} أو أكتر، وكل جزء فيه يتحسب {times(up[1])}.</p>}
      <p className="note">مفيش نقط على نص الهدف. وبعد ما تبدأ تقدر تكبّره، بس مش هتقدر تصغّره النهارده.</p>
      <div className="row wrap"><button className="btn" disabled={busy || same || got < v.least || PARTS.some(([k]) => w[k] < low[k])} onClick={save}>{g ? 'كبّره' : 'ابدأ'}</button><button className="btn gh" onClick={() => setW(null)}>إلغاء</button></div></section>;
  }
  if (!g) return <section className="card row sp wrap"><div style={{ flex: '1 1 240px' }}><h2>هدف النهارده</h2><p className="mut">حدد هتذاكر قد إيه النهارده، ولو خلصته كله تاخد نقط زيادة. كل ما الهدف يكبر النقط تزيد.</p></div><button className="btn" onClick={() => setW(EASY[1][1])}>حدد الهدف</button></section>;
  const want = { ...g.want, mins: g.need }, rows = PARTS.filter(([k]) => want[k] > 0), done = g.paid != null;
  const p = done ? 100 : Math.min(99, Math.floor(100 * rows.reduce((n, [k]) => n + share(g.have[k], want[k]), 0) / rows.length));
  return <section className="card col"><div className="row sp wrap"><h2>هدف النهارده</h2><span className="chip" style={{ fontSize: 14 }}>{done ? `خدت ${pts(g.paid)}` : `مكافأته ${pts(g.pts)}`}</span></div>
    <div className="goalbody"><Ring p={p} done={done} /><div className="col" style={{ gap: 10, flex: '1 1 220px', minWidth: 0 }}>{rows.map(([k, n]) => <div key={k}><div className="row sp" style={{ gap: 8 }}><span>{n}</span><bdi className="en">{num(Math.min(g.have[k], want[k]))} / {num(want[k])}</bdi></div><Meter p={done ? 100 : Math.floor(100 * share(g.have[k], want[k]))} /></div>)}</div></div>
    {done ? <p role="status">خلصت هدف النهارده. تعالى بكرة حدد هدف جديد.</p> : <div className="row sp wrap"><span className="mut">بيتحسب اللي تعمله بعد ما حددت الهدف.</span><button className="btn gh" onClick={() => setW(g.want)}>كبّر الهدف</button></div>}</section>;
}
