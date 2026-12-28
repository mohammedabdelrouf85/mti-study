import { useEffect, useState } from 'react';
import { rpc, savedUser } from './api.js';
import { Html } from './ui.jsx';
import { fmt } from './format.js';

// Three small faces to rate a question with one tap. Optional, and only the admin reads them. A second tap takes it back.
export const MOODS = [[3, '🤩', 'ممتاز'], [2, '🙂', 'متوسط'], [1, '😐', 'لا بأس به']];
// what this student chose before is asked for once, when the first question shows
let got = null;
const mine = () => { const who = savedUser(); if (got?.who !== who) { const g = got = { who, map: {} }; g.wait = rpc('my_moods').then(m => { g.map = { ...m, ...g.map }; }).catch(() => { if (got === g) got = null; }); } return got; };

export function Mood({ id }) {
  const [v, setV] = useState(() => mine().map[id] || 0), [bad, setBad] = useState(false);
  useEffect(() => { let on = true; const g = mine(); setV(g.map[id] || 0); setBad(false); g.wait.then(() => on && setV(g.map[id] || 0)); return () => { on = false; }; }, [id]);
  const pick = n => { const g = mine(), was = v, now = n === v ? 0 : n; g.map[id] = now; setV(now); setBad(false); rpc('mood_send', { p_q: id, p_mood: now }).catch(() => { g.map[id] = was; setV(was); setBad(true); }); };
  return <div className="moods" role="group" aria-label="رأيك في السؤال (اختياري)">{MOODS.map(([n, e, t]) => <button type="button" key={n} aria-pressed={v === n} onClick={() => pick(n)}><span aria-hidden="true">{e}</span>{t}</button>)}
    {bad && <span role="alert" className="mut">ماوصلش، جرّب تاني.</span>}</div>;
}

// after a quiz or a game is over: its questions, each with its faces. Closed until the student opens it
export function RateList({ list }) {
  return list.length > 0 && <details className="card"><summary>قيّم الأسئلة (اختياري)</summary>{list.map((q, i) => <div key={q.id} className="line col" style={{ gap: 8 }}><Html lang="en" style={{ direction: 'ltr', textAlign: 'left' }} h={`${i + 1}. ${fmt(q.q, 1)}`} />{q.code && <pre className="code">{q.code}</pre>}<Mood id={q.id} /></div>)}</details>;
}
