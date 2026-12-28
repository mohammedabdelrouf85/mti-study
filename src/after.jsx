import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { SUBJECTS, at } from './pages.jsx';
import { num, Wait, failText, Owner } from './ui.jsx';

// "How did it go?" after a final, and what the students answered, for the admin.
const name = k => SUBJECTS.find(s => s[4] === k)?.[0] || k;
const day = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const FEEL = [[1, 'قفلته', '🔥'], [2, 'نص نص', '😐'], [3, 'وحش', '😔']];
const send = (s, rate, note) => rpc('exam_answer', { p_subject: s, p_rate: rate, p_note: note || null }).then(() => true).catch(() => false);
const big = { fontSize: 40, lineHeight: 1.2 };

export function AfterExam({ subject, close }) {
  const [rate, setRate] = useState(0), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState(false), [sent, setSent] = useState(false);
  const today = day(at(SUBJECTS.find(s => s[4] === subject)?.[1])) === day(Date.now());
  // closed without a tap: kept on the server, so this exam is not asked about again
  const shut = () => { if (!rate) send(subject, 0); close(); };
  useEffect(() => { const k = e => e.key === 'Escape' && shut(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const pick = r => { setRate(r); setBad(false); send(subject, r).then(ok => setBad(!ok)); };
  const write = async e => { e.preventDefault(); if (busy || !note.trim()) return; setBusy(true); setBad(false); const ok = await send(subject, 3, note); setBusy(false); ok ? setSent(true) : setBad(true); };
  return <div className="veil pop" onClick={e => e.target === e.currentTarget && !note && shut()}><div role="dialog" aria-modal="true" aria-labelledby="after-title" className="card col" style={{ margin: 'auto', maxWidth: 440, width: '100%', gap: 16, textAlign: 'center', padding: '26px 22px' }}>
    <div><h2 id="after-title" className="ruq" style={{ fontSize: 32 }}>{today ? 'عملت إيه في امتحان النهارده؟' : 'عملت إيه في الامتحان؟'}</h2><p className="mut en">{name(subject)}</p></div>
    {!rate ? <><div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>{FEEL.map(([r, t, m]) => <button key={r} className="btn gh" onClick={() => pick(r)} style={{ flexDirection: 'column', gap: 4, minHeight: 104, padding: '10px 4px', justifyContent: 'center' }}><span aria-hidden="true" style={big}>{m}</span>{t}</button>)}</div>
      <button onClick={shut} style={{ alignSelf: 'center', minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 }}>مش دلوقتي</button></>
      : <div className="col pop" aria-live="polite">
        <span aria-hidden="true" style={big}>{rate === 1 ? '🏆' : rate === 2 ? '💪' : '🤝'}</span>
        {rate < 3 ? <h3 style={{ fontSize: 24 }}>{rate === 1 ? 'عاش يا بطل' : 'اللي جاي أحسن'}</h3>
          : sent ? <><h3 style={{ fontSize: 22 }}>وصلتنا، شكرًا إنك قلتلنا</h3><p className="mut">اللي جاي أحسن.</p></>
            : <form className="col" onSubmit={write}><h3>ليه كده؟ ممكن تقول لنا إيه اللي وقف معاك؟</h3><textarea value={note} onChange={e => setNote(e.target.value)} maxLength={500} rows={4} aria-label="إيه اللي وقف معاك؟" placeholder="اكتب هنا (لو حابب)" /><p className="mut">اللي هتكتبه بيشوفه الأدمن بس.</p><button className="btn" disabled={busy || !note.trim()}>ابعت</button></form>}
        {bad && <p role="alert" style={{ color: 'var(--red)' }}>ماوصلش، النت فصل. جرّب تاني.</p>}
        {bad && rate < 3 && <button className="btn gh" onClick={() => pick(rate)}>ابعت تاني</button>}
        <button className={rate < 3 || sent ? 'btn' : ''} onClick={close} style={{ minHeight: 44 }}>{rate < 3 || sent ? 'تمام' : 'اقفل'}</button></div>}
  </div></div>;
}

export function AfterAnswers() {
  const [v, setV] = useState(null), [bad, setBad] = useState('');
  const load = () => rpc('admin_after').then(x => { setV(x); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); const i = setInterval(() => !document.hidden && load(), 60000); return () => clearInterval(i); }, []);
  if (!v) return <Wait bad={bad} again={load} n={1} />;
  if (!v.length) return null;
  return <section className="card col"><div><h2>عملوا إيه في الامتحانات</h2><p className="mut">ردود الطلاب على البوب أب اللي بيظهر بعد كل امتحان.</p></div>
    {v.map((x, i) => <details key={x.s} open={!i}><summary><strong className="en">{name(x.s)}</strong> <span className="mut">({num(x.who.length)})</span></summary>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, textAlign: 'center', padding: '10px 0' }}>{FEEL.map(([r, t, m]) => <div key={r}><strong style={{ fontSize: 28 }}>{num(x.n[r - 1])}</strong><div className="mut"><span aria-hidden="true">{m} </span>{t}</div></div>)}</div>
      <p className="mut">قفلوه من غير رد: {num(x.closed)}</p>
      {x.who.map(w => <div key={w.u} className="line"><div className="row sp wrap" style={{ gap: '2px 14px' }}><strong className="en" style={{ overflowWrap: 'anywhere' }}>{w.u}</strong><Owner u={w.u} /><span>{FEEL[w.rate - 1][1]}</span></div>{w.note && <p dir="auto" style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{w.note}</p>}</div>)}</details>)}</section>;
}
