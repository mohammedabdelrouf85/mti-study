import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { failText } from './ui.jsx';
import { RATES } from './easy.jsx';

// Asked in the card of a study plan that was finished, until the student answers it once for that subject. Optional.
const ASK = [['questions', 'الأسئلة'], ['explain', 'الشرح'], ['plan', 'ترتيب الخطة']];
export default function PlanSurvey({ app }) {
  const [due, setDue] = useState(false), [v, setV] = useState({}), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState(false), [bad, setBad] = useState('');
  useEffect(() => { let on = true; rpc('survey_due', { p_subject: app.sub }).then(x => on && setDue(x)).catch(() => {}); return () => { on = false; }; }, [app.sub]);
  if (!due) return null;
  if (sent) return <section className="card" role="status">وصل، شكرًا ليك.</section>;
  const send = async e => { e.preventDefault(); if (busy) return; setBusy(true); setBad(''); try { await rpc('survey_send', { p_subject: app.sub, p_questions: v.questions || 0, p_explain: v.explain || 0, p_plan: v.plan || 0, p_note: note }); setSent(true); } catch (x) { setBad(failText(x)); } setBusy(false); };
  return <form className="card col" style={{ gap: 14 }} onSubmit={send}><div><h2>رأيك في المادة إيه؟</h2><p className="mut">اختياري، واختار اللي تحبه بس. بيشوفه الأدمن لوحده.</p></div>
    {ASK.map(([k, name]) => <div key={k} className="col" style={{ gap: 8 }}><strong style={{ fontWeight: 600 }}>{name}</strong>
      <div className="faces" role="group" aria-label={name}>{RATES.map(([n, e, t]) => <button type="button" key={n} aria-pressed={v[k] === n} onClick={() => setV({ ...v, [k]: v[k] === n ? 0 : n })}><span aria-hidden="true">{e}</span>{t}</button>)}</div></div>)}
    <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={500} rows={2} aria-label="حاجة تانية" placeholder="حاجة تانية عايز تقولها؟ (لو حابب)" />
    {bad && <p role="alert" style={{ color: 'var(--red)' }}>{bad}</p>}
    <div className="row wrap"><button className="btn" disabled={busy || !(v.questions || v.explain || v.plan || note.trim())}>ابعت</button><button type="button" onClick={() => setDue(false)} style={{ minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 }}>مش دلوقتي</button></div></form>;
}
