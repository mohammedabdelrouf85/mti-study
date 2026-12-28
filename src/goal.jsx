import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { SUBJECTS, at } from './pages.jsx';
import { num, Wait, failText, Owner } from './ui.jsx';
import { isOut } from './scope.jsx';

// "توقّع درجتك" on the subject page, "جبت كام؟" after the results, and the admin's side of both. Grades are out of 100.
const name = k => SUBJECTS.find(s => s[4] === k)?.[0] || k;
const grade = (t, min) => { const s = t.replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 0x660).trim(), n = Number(s); return /^\d{1,3}$/.test(s) && n >= min && n <= 100 ? n : null; };
const WANT = [[85, 'امتياز'], [75, 'جيد جدًا'], [65, 'جيد'], [50, 'مقبول']];
const link = { minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 };

// how many more correct answers, and in which topics, take the readiness to the wanted grade. The heaviest topics come first.
// A topic is c correct out of d, with the weight w, and a true/false answer counts half a question
export function left(topics, want) {
  let gap = want / 100 - topics.reduce((a, t) => a + t.w * t.c / t.d, 0);
  const list = [];
  for (const t of [...topics].sort((x, y) => y.w / y.d - x.w / x.d)) {
    if (gap <= 1e-9) break;
    const each = t.w / t.d, n = Math.ceil(Math.min(t.d - t.c, gap / each - 1e-9));
    if (n > 0) { list.push({ t: t.t, n }); gap -= Math.min(n, t.d - t.c) * each; }
  }
  return { list, n: list.reduce((a, x) => a + x.n, 0) };
}
const asked = n => `${num(n)} ${n > 2 && n < 11 ? 'أسئلة' : 'سؤال'}`;
const said = (got, want) => want ? got >= want ? 'عاش يا بطل، وصلت لهدفك' : 'اللي جاي أحسن' : got >= 50 ? 'مبروك' : 'اللي جاي أحسن';

// the box for the grade that came out, used by the popup and by the subject page
function GotForm({ subject, done }) {
  const [v, setV] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), n = grade(v, 0);
  const send = async e => { e.preventDefault(); if (busy || n === null) return; setBusy(true); setBad(''); try { await rpc('set_grade', { p_subject: subject, p_got: n }); done(n); } catch (x) { setBad(failText(x)); } setBusy(false); };
  return <form className="col" onSubmit={send}><label className="col" style={{ gap: 6 }}>درجتك من 100<input type="text" inputMode="numeric" maxLength={3} value={v} onChange={e => setV(e.target.value)} style={{ textAlign: 'center', fontSize: 28 }} /></label>
    {v && n === null && <p className="mut">اكتب رقم من 0 لـ 100.</p>}{bad && <p role="alert" style={{ color: 'var(--red)' }}>{bad}</p>}
    <button className="btn" disabled={busy || n === null}>ابعت</button></form>;
}

export function ResultAsk({ me, subject, close }) {
  const [got, setGot] = useState(null), [want, setWant] = useState(null);
  useEffect(() => { rpc('goals').then(g => setWant(g[subject]?.want || null)).catch(() => {}); }, []);
  // not seen yet: asked again tomorrow
  const later = () => { try { localStorage.setItem(`result-later:${me}:${subject}`, new Date().toDateString()); } catch { /* private window */ } close(); };
  const never = () => { rpc('set_grade', { p_subject: subject, p_got: null }).catch(() => {}); close(); };
  useEffect(() => { const k = e => e.key === 'Escape' && (got === null ? later() : close()); addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  return <div className="veil pop"><div role="dialog" aria-modal="true" aria-labelledby="got-title" className="card col" style={{ margin: 'auto', maxWidth: 440, width: '100%', gap: 16, textAlign: 'center', padding: '26px 22px' }}>
    <div><h2 id="got-title" className="ruq" style={{ fontSize: 32 }}>النتيجة ظهرت، جبت كام؟</h2><p className="mut en">{name(subject)}</p></div>
    {got === null ? <><GotForm subject={subject} done={setGot} /><p className="mut">درجتك بتشوفها انت والأدمن بس.</p>
      <div className="row wrap" style={{ justifyContent: 'center', gap: '0 22px' }}><button onClick={later} style={link}>لسه ماشفتهاش</button><button onClick={never} style={link}>مش عايز أقول</button></div></>
      : <div className="col pop" aria-live="polite"><strong className="en" style={{ fontSize: 56, lineHeight: 1.1 }}>{got}</strong><h3 style={{ fontSize: 24 }}>{said(got, want)}</h3>{want && <p className="mut">هدفك كان {want}.</p>}<button className="btn" onClick={close}>تمام</button></div>}
  </div></div>;
}

export function Goal({ app, r }) {
  const { sub, data, me, go } = app, [g, setG] = useState(null), [edit, setEdit] = useState(false), [v, setV] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const load = () => rpc('goals').then(x => setG(x[sub] || false)).catch(() => setG(false));
  useEffect(() => { load(); }, [sub]);
  if (!g || g.ended && !g.want && !g.got && !g.open) return null;
  const want = g.want, exam = SUBJECTS.find(s => s[4] === sub)?.[1], days = exam ? Math.ceil((at(exam) - Date.now()) / 864e5) : 0;
  const save = async n => { if (busy) return; setBusy(true); setBad(''); try { await rpc('set_goal', { p_subject: sub, p_want: n }); await load(); setEdit(false); setV(''); } catch (e) { setBad(failText(e)); } setBusy(false); };
  const head = <div className="row sp wrap"><h2>توقّع درجتك</h2><span className="chip">ليك انت بس</span></div>;
  if (g.ended) return <section className="card col">{head}
    {g.got !== null ? <><p>جبت <strong className="en" style={{ fontSize: 28 }}>{g.got}</strong> من 100{want ? <>، وهدفك كان {want}</> : null}.</p><p>{said(g.got, want)}.</p></>
      : <>{want && <p>هدفك كان <strong>{want}</strong> من 100.</p>}{g.open ? <><h3>النتيجة ظهرت، جبت كام؟</h3><GotForm subject={sub} done={load} /></> : <p className="mut">أول ما النتيجة تظهر هنسألك جبت كام.</p>}</>}</section>;
  if (!want || edit) { const n = grade(v, 50);
    return <section className="card col">{head}<p>عايز تجيب كام في المادة دي؟ اكتب الدرجة، وهنقولك فاضلك إيه عشان توصلها.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(104px,1fr))', gap: 8 }}>{WANT.map(([w, t]) => <button key={w} className="btn gh" disabled={busy} onClick={() => save(w)} style={{ flexDirection: 'column', gap: 0, justifyContent: 'center' }}><strong className="en" style={{ fontSize: 24 }}>{w}</strong>{t}</button>)}</div>
      <form className="row wrap" onSubmit={e => { e.preventDefault(); n !== null && save(n); }}><input type="text" inputMode="numeric" maxLength={3} value={v} onChange={e => setV(e.target.value)} aria-label="درجة تانية" placeholder="درجة تانية، من 50 لـ 100" style={{ flex: '1 1 160px', minWidth: 0 }} /><button className="btn" disabled={busy || n === null}>احفظ</button></form>
      {bad && <p role="alert" style={{ color: 'var(--red)' }}>{bad}</p>}
      {want && <div className="row wrap" style={{ gap: '0 22px' }}><button onClick={() => setEdit(false)} style={link}>رجوع</button><button onClick={() => save(null)} disabled={busy} style={link}>امسح الهدف</button></div>}</section>; }
  const T = data.extra.topics, todo = left(r.topics.filter(t => T[t.t]), want), cards = data.cards.filter(c => !isOut(sub, c.t) && !me.cards[c.id]).length;
  return <section className="card col">{head}
    <div className="row sp wrap"><p>هدفك <strong className="en" style={{ fontSize: 32 }}>{want}</strong> من 100{r.pct !== null && <>، وجاهزيتك دلوقتي <strong className="en">{r.pct}%</strong></>}</p><button onClick={() => { setV(''); setEdit(true); }} style={link}>غيّر الهدف</button></div>
    {todo.n ? <><h3>فاضلك حوالي {asked(todo.n)} صح{days > 1 ? <>، يعني {asked(Math.ceil(todo.n / days))} في اليوم</> : null}</h3>
      <p className="mut">ابدأ بالمواضيع دي، وزنها أعلى:</p>
      <div>{todo.list.slice(0, 4).map(x => <button key={x.t} className="row line sp wrap" onClick={() => go('weak', '', [x.t])} style={{ width: '100%', gap: '4px 16px' }}><strong style={{ flex: '1 1 170px', fontWeight: 600 }}>{T[x.t]}</strong><span className="mut">{asked(x.n)} صح</span></button>)}</div>
      {todo.list.length > 4 && <p className="mut">وبعدهم باقي المواضيع: {num(todo.list.length - 4)}.</p>}</>
      : <h3>جاهزيتك على الموقع وصلت لهدفك. حافظ عليها.</h3>}
    {cards > 0 && <button className="row line sp wrap" onClick={() => go('flash')} style={{ width: '100%' }}><span>كروت لسه ماحفظتهاش</span><strong className="en">{num(cards)}</strong></button>}
    <button className="btn gh" onClick={() => go('exams')} style={{ alignSelf: 'flex-start' }}>اختبر نفسك بامتحان شامل</button>
    <p className="mut">ده دليل مذاكرة محسوب من حلّك على الموقع، مش وعد بالدرجة.</p></section>;
}

// numbers: targets and results, for the analysis page. Without it, the switch of the question, for the admin page
export function ResultsAdmin({ numbers }) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), [sure, setSure] = useState(''), [busy, setBusy] = useState(false);
  const load = () => rpc('admin_results').then(x => { setV(x); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); }, []);
  if (!v) return <Wait bad={bad} again={load} n={1} />;
  const turn = async (s, on) => { setBusy(true); try { await rpc('admin_results_open', { p_subject: s, p_on: on }); await load(); } catch (e) { setBad(failText(e)); } setSure(''); setBusy(false); };
  return <section className="card col"><div><h2>{numbers ? 'الدرجات: المتوقعة واللي جابوها' : 'سؤال "جبت كام؟"'}</h2><p className="mut">{numbers ? 'تشغيل سؤال "جبت كام؟" من الأدمن، تاب الرسايل والإعدادات.' : 'لما نتيجة مادة تظهر، شغّل "جبت كام؟" بتاعتها، وكل طالب هيتسأل أول ما يفتح الموقع.'}</p></div>
    {bad && <p role="alert" style={{ color: 'var(--red)' }}>{bad}</p>}
    {v.map(x => { const got = x.who.filter(w => w.got !== null), want = x.who.filter(w => w.want !== null), avg = l => l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : 0;
      return <details key={x.s}><summary><span><strong className="en">{name(x.s)}</strong><span className="mut" style={{ display: 'block' }}>{x.open ? 'شغال' : x.ended ? 'مقفول' : 'الامتحان لسه'}، هدف: {num(want.length)}، نتيجة: {num(got.length)}</span></span></summary>
        <div className="col" style={{ paddingBlock: 10 }}>
          {!numbers && (!x.ended ? <p className="mut">تقدر تشغّله بعد ما الامتحان يخلص.</p> : x.open ? <button className="btn gh" disabled={busy} onClick={() => turn(x.s, false)} style={{ alignSelf: 'flex-start' }}>وقّف السؤال</button>
            : sure === x.s ? <div className="row wrap"><button className="btn" disabled={busy} onClick={() => turn(x.s, true)}>أيوه، النتيجة ظهرت</button><button onClick={() => setSure('')} style={link}>رجوع</button></div>
              : <button className="btn" onClick={() => setSure(x.s)} style={{ alignSelf: 'flex-start' }}>شغّل "جبت كام؟"</button>)}
          {numbers && want.length > 0 && <p className="mut">متوسط الأهداف: {num(avg(want.map(w => w.want)))}</p>}{numbers && got.length > 0 && <p className="mut">متوسط النتايج: {num(avg(got.map(w => w.got)))}</p>}{numbers && x.declined > 0 && <p className="mut">مش عايزين يقولوا: {num(x.declined)}</p>}
          {numbers && x.who.map(w => <div key={w.u} className="row line sp wrap"><strong className="en" style={{ overflowWrap: 'anywhere' }}>{w.u}</strong><Owner u={w.u} /><span>هدفه: {w.want ?? '-'}، جاب: {w.got ?? '-'}</span></div>)}</div></details>; })}</section>;
}
