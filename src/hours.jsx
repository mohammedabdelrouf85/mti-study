import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { num, Wait, failText, Owner } from './ui.jsx';

// The question at 10, 50 and 100 study hours, and what the admin reads from it.
const HELPS = [['quiet', 'مكان هادي'], ['sound', 'مزيكا أو صوت طبيعة'], ['timer', 'تايمر وبريكات'], ['friend', 'صاحب بيذاكر معايا'], ['points', 'النقط والترتيب'], ['explain', 'الشرح والفيديوهات'], ['night', 'المذاكرة بالليل'], ['morning', 'المذاكرة الصبح']];
const hours = m => m === 10 ? '10 ساعات' : m === 50 ? '50 ساعة' : '100 ساعة';
const link = { alignSelf: 'center', minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 };

export function HoursAsk({ mark, close }) {
  const [helps, setHelps] = useState([]), [note, setNote] = useState(''), [step, setStep] = useState('ask'), [share, setShare] = useState(null), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  useEffect(() => { rpc('hour_answer', { p_mark: mark }).catch(() => {}); }, []);   // shown once, answered or not
  useEffect(() => { const k = e => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const send = async (more, then) => { if (busy) return; setBusy(true); setBad(''); try { await rpc('hour_answer', { p_mark: mark, ...more }); then(); } catch (e) { setBad(failText(e)); } setBusy(false); };
  const next = () => setStep(mark > 10 ? 'share' : 'done');
  const answer = e => { e.preventDefault(); if (helps.length || note.trim()) send({ p_helps: helps, p_note: note.trim() || null }, next); };
  const tell = yes => send({ p_share: yes }, () => { setShare(yes); setStep('done'); });
  const flip = k => setHelps(h => h.includes(k) ? h.filter(x => x !== k) : [...h, k]);
  return <div className="veil pop" onClick={e => e.target === e.currentTarget && !note && !helps.length && close()}><div role="dialog" aria-modal="true" aria-labelledby="hours-title" className="card col" style={{ margin: 'auto', maxWidth: 440, width: '100%', gap: 16, textAlign: 'center', padding: '26px 22px' }}>
    <div><span aria-hidden="true" style={{ fontSize: 44, lineHeight: 1.2 }}>{mark === 100 ? '🏆' : mark === 50 ? '🔥' : '🎉'}</span>
      <h2 id="hours-title" className="ruq" style={{ fontSize: 30 }}>وصلت {hours(mark)} مذاكرة</h2></div>
    {step === 'ask' && <form className="col" onSubmit={answer}><h3>إيه اللي بيساعدك تذاكر؟</h3>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>{HELPS.map(([k, t]) => <button type="button" key={k} className={helps.includes(k) ? 'btn' : 'btn gh'} aria-pressed={helps.includes(k)} onClick={() => flip(k)} style={{ justifyContent: 'center', whiteSpace: 'normal', lineHeight: 1.4, padding: '8px 6px' }}>{t}</button>)}</div>
      <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={500} rows={3} aria-label="حاجة تانية بتساعدك؟" placeholder="حاجة تانية بتساعدك؟ (لو حابب)" />
      <p className="mut">إجابتك بيشوفها الأدمن بس.</p>
      <button className="btn" disabled={busy || !(helps.length || note.trim())}>ابعت</button>
      <button type="button" onClick={mark > 10 ? next : close} style={link}>مش دلوقتي</button></form>}
    {step === 'share' && <div className="col pop" aria-live="polite"><h3>تحب الكل يعرف إنك وصلت {hours(mark)}؟</h3>
      <p className="mut">لو وافقت ممكن يوصل للكل إشعار باسمك. لو لأ، مفيش أي حاجة هتتبعت.</p>
      <button className="btn" disabled={busy} onClick={() => tell(true)}>موافق، عرّفهم</button>
      <button className="btn gh" disabled={busy} onClick={() => tell(false)}>لأ، خليها بيني وبينك</button></div>}
    {step === 'done' && <div className="col pop" aria-live="polite"><h3 style={{ fontSize: 22 }}>{share === false ? 'تمام، مش هنقول لحد' : 'عاش، كمّل كده'}</h3><button className="btn" onClick={close}>تمام</button></div>}
    {bad && <p role="alert" style={{ color: 'var(--red)' }}>{bad}</p>}
  </div></div>;
}

// numbers: what the students answered, for the analysis page. Without it, the switch of the notice, for the admin page
export function HourAnswers({ numbers }) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), [busy, setBusy] = useState(false), [sure, setSure] = useState(false), [went, setWent] = useState(null);
  const load = () => rpc('admin_hour_marks').then(x => { setV(x); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); const i = setInterval(() => !document.hidden && load(), 60000); return () => clearInterval(i); }, []);
  if (!v) return <Wait bad={bad} again={load} n={1} />;
  const flip = async on => { if (on && !sure) return setSure(true); setBusy(true); setSure(false); try { setWent(await rpc('admin_hour_notice', { p_on: on })); await load(); } catch (e) { setBad(failText(e)); } setBusy(false); };
  const count = HELPS.map(([k, t]) => [k, t, v.who.filter(w => w.helps.includes(k)).length]).filter(x => x[2]).sort((a, b) => b[2] - a[2]);
  return <section className="card col"><div><h2>{numbers ? 'إيه اللي بيساعدهم يذاكروا' : 'إشعار ساعات المذاكرة'}</h2><p className="mut">{numbers ? <>البوب أب اللي بيظهر عند 10 و50 و100 ساعة مذاكرة. ظهر {num(v.shown)} مرة.</> : <>وافقوا على الإعلان ولسه ما اتبعتش: {num(v.waiting)}.</>}</p></div>
    {!numbers && <div className="row sp wrap line"><span style={{ flex: '1 1 260px' }}><strong>إشعار للكل لما الطالب يوافق: {v.live ? 'شغال' : 'مقفول'}</strong><span className="mut" style={{ display: 'block' }}>{v.live ? 'أي طالب يوافق بيتبعت إشعار باسمه للكل.' : 'مفيش حاجة بتتبعت. لما تشغّله بيتبعت كمان للي وافقوا قبل كده.'}</span></span>
      <button className={v.live ? 'btn gh' : 'btn'} disabled={busy} onClick={() => flip(!v.live)}>{v.live ? 'اقفله' : sure ? 'متأكد؟ شغّله' : 'شغّله'}</button></div>}
    {went > 0 && <p role="status">اتبعت {num(went)} إشعار.</p>}
    {bad && <p role="alert" style={{ color: 'var(--red)' }}>{bad}</p>}
    {numbers && count.map(([k, t, n]) => <div key={k} className="row line sp"><span style={{ fontWeight: 600 }}>{t}</span><strong className="en">{num(n)}</strong></div>)}
    {numbers && v.who.length > 0 && <details><summary>كل رد لوحده <span className="mut" style={{ marginInlineStart: 8 }}>({num(v.who.length)})</span></summary>{v.who.map(w => <div key={`${w.u}${w.mark}`} className="line"><div className="row sp wrap" style={{ gap: '2px 14px' }}><strong className="en" style={{ overflowWrap: 'anywhere' }}>{w.u}</strong><Owner u={w.u} /><span className="mut">{hours(w.mark)}</span></div>
      {w.helps.length > 0 && <p>{HELPS.filter(([k]) => w.helps.includes(k)).map(([k, t]) => <span key={k} className="chip" style={{ marginInlineEnd: 6 }}>{t}</span>)}</p>}
      {w.note && <p dir="auto" style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{w.note}</p>}
      {w.mark > 10 && <p className="mut">{w.sent ? 'وافق، واتبعت للكل' : w.share ? w.review ? 'وافق، واسمه مستني مراجعتك' : 'وافق، ولسه ماتبعتش' : w.share === false ? 'مارضيش يتقال للكل' : 'ماردش على سؤال الإعلان'}</p>}</div>)}</details>}</section>;
}
