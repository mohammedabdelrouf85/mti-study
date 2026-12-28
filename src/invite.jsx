import { useEffect, useRef, useState } from 'react';
import { rpc } from './api.js';
import { num, Wait, failText, Owner } from './ui.jsx';
import { stamp } from './stamp.js';

// The invite link of a student, "how did you hear about us?", and what the admin reads from both.
const SITE = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : 'https://mohammedabdelrouf85.github.io/mti-study/';
const SOURCES = [['friend', 'صاحبي أو زميلي'], ['whatsapp', 'جروب واتساب'], ['tiktok', 'تيك توك'], ['instagram', 'انستجرام'], ['facebook', 'فيسبوك'], ['other', 'حاجة تانية']];
const TEXT = 'بذاكر على MTI-Study، ادخل من اللينك ده:';

export function InviteCard() {
  const [url, setUrl] = useState(''), [bad, setBad] = useState(''), [done, setDone] = useState(false), box = useRef(null);
  const load = () => rpc('my_invite').then(c => { setUrl(`${SITE}?ref=${c}`); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); }, []);
  const copy = async () => { try { await navigator.clipboard.writeText(url); setDone(true); } catch { box.current.select(); /* copied by hand */ } };
  const share = () => navigator.share({ text: TEXT, url }).catch(() => { /* closed */ });
  return <section className="card col"><div><h3>اعزم صحابك</h3><p className="mut">ده لينك الدعوة بتاعك. اللي يعمل حساب جديد منه بيتسجل إنه جه عن طريقك، والأدمن بس بيشوف ده.</p></div>
    {!url ? <Wait bad={bad} again={load} n={1} /> : <><input ref={box} type="text" readOnly value={url} dir="ltr" className="en" aria-label="لينك الدعوة" onFocus={e => e.target.select()} />
      <div className="row wrap"><button className="btn" onClick={copy}>{done ? 'اتنسخ' : 'انسخ اللينك'}</button>{!!navigator.share && <button className="btn gh" onClick={share}>ابعته</button>}<a className="btn gh" href={`https://wa.me/?text=${encodeURIComponent(`${TEXT} ${url}`)}`} target="_blank" rel="noreferrer">واتساب</a></div></>}
  </section>;
}

export function SourceAsk({ close }) {
  const [pick, setPick] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), [sent, setSent] = useState(false);
  useEffect(() => { rpc('source_answer', { p_source: 'skip' }).catch(() => {}); }, []);   // shown once, answered or not
  useEffect(() => { const k = e => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const send = async (s, n) => { if (busy) return; setBusy(true); setBad(''); try { await rpc('source_answer', { p_source: s, p_note: n || null }); setSent(true); } catch (e) { setBad(failText(e)); } setBusy(false); };
  return <div className="veil pop" onClick={e => e.target === e.currentTarget && !note && close()}><div role="dialog" aria-modal="true" aria-labelledby="source-title" className="card col" style={{ margin: 'auto', maxWidth: 440, width: '100%', gap: 16, textAlign: 'center', padding: '26px 22px' }}>
    <div><h2 id="source-title" className="ruq" style={{ fontSize: 32 }}>عرفتنا منين؟</h2>{!sent && <p className="mut">اختياري، ومش هنسألك تاني. إجابتك بيشوفها الأدمن بس.</p>}</div>
    {sent ? <div className="col pop" aria-live="polite"><h3 style={{ fontSize: 22 }}>شكرًا إنك قلتلنا</h3><button className="btn" onClick={close}>تمام</button></div>
      : <><div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>{SOURCES.map(([k, t]) => <button key={k} className={pick === k ? 'btn' : 'btn gh'} aria-pressed={k === 'other' ? pick === k : undefined} disabled={busy} onClick={() => { setPick(k); if (k !== 'other') send(k); }}>{t}</button>)}</div>
        {pick === 'other' && <form className="col pop" onSubmit={e => { e.preventDefault(); send('other', note.trim()); }}><input type="text" value={note} onChange={e => setNote(e.target.value)} maxLength={200} autoFocus aria-label="منين بالظبط؟" placeholder="منين بالظبط؟ (لو حابب)" /><button className="btn" disabled={busy}>ابعت</button></form>}
        {bad && <p role="alert" style={{ color: 'var(--red)' }}>{bad}</p>}
        <button onClick={close} style={{ alignSelf: 'center', minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 }}>اقفل</button></>}
  </div></div>;
}

export function Invites() {
  const [v, setV] = useState(null), [bad, setBad] = useState('');
  const load = () => rpc('admin_invites').then(x => { setV(x); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); const i = setInterval(() => !document.hidden && load(), 60000); return () => clearInterval(i); }, []);
  if (!v) return <Wait bad={bad} again={load} n={2} />;
  const S = v.sources, answered = SOURCES.reduce((a, [k]) => a + (S[k] || 0), 0);
  return <><section className="card col"><div><h2>عرفونا منين</h2><p className="mut">ردوا {num(answered)}، وقفلوا السؤال من غير رد {num(S.skip || 0)}.</p></div>
    {SOURCES.map(([k, t]) => <div key={k} className="row line sp"><span style={{ fontWeight: 600 }}>{t}</span><strong className="en">{num(S[k] || 0)}</strong></div>)}
    {v.notes.length > 0 && <details><summary>اللي اتكتب في "حاجة تانية" <span className="mut" style={{ marginInlineStart: 8 }}>({num(v.notes.length)})</span></summary>{v.notes.map(x => <div key={x.u} className="line"><strong className="en" style={{ overflowWrap: 'anywhere' }}>{x.u}</strong><Owner u={x.u} /><p dir="auto" style={{ overflowWrap: 'anywhere' }}>{x.note}</p></div>)}</details>}</section>
    <section className="card col"><div><h2>مين جاب مين</h2><p className="mut">{num(v.invited)} حساب جديد جه من لينك دعوة.</p></div>
      {!v.who.length && <p className="mut">لسه محدش دخل من لينك دعوة.</p>}
      {v.who.map(w => <details key={w.u}><summary><strong className="en" style={{ overflowWrap: 'anywhere' }}>{w.u}</strong><Owner u={w.u} /> <span className="mut" style={{ marginInlineStart: 10 }}>جاب {num(w.list.length)}</span></summary>{w.list.map(x => <div key={x.u} className="row line sp wrap"><strong className="en" style={{ overflowWrap: 'anywhere', fontWeight: 600 }}>{x.u}</strong><Owner u={x.u} /><span className="mut">{stamp(x.at)}</span></div>)}</details>)}</section></>;
}
