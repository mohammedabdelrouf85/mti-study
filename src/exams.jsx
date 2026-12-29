import { useEffect, useRef, useState } from 'react';
import { rpc, subjectState } from './api.js';
import { Icon, Drain, Wait, Html, pts, num, dur, failText } from './ui.jsx';
import { fmt, body } from './format.js';
import { Back, Question, Tables, tick } from './study.jsx';
import { Flag } from './support.jsx';
import { EXAM, Out, ExamNote, essayOut } from './scope.jsx';
import { Asked } from './why.jsx';
import { Mood } from './mood.jsx';
import { recall, keep } from './spot.js';
import { onlyEssay } from './only.js';

const NAME = { full: 'امتحان شامل', top: 'امتحان الأوائل' };
const clock = s => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
// the time that fits a question, in words
const long = s => s < 60 ? `${s} ثانية` : `${s < 120 ? 'دقيقة' : s < 180 ? 'دقيقتين' : `${Math.floor(s / 60)} دقايق`}${s % 60 ? ` و${s % 60} ثانية` : ''}`, mins = s => { const m = Math.round(s / 60); return `${m} ${m > 2 && m < 11 ? 'دقايق' : 'دقيقة'}`; };
const Center = ({ children }) => <div className="card col" style={{ alignItems: 'center', textAlign: 'center', padding: '32px 20px' }}>{children}</div>;
const q = i => ({ ...i.d, id: i.id, m: i.m, t: i.t });

export function Exams({ app }) {
  const { sub, name, go, act } = app, [l, setL] = useState(null), [bad, setBad] = useState(''), [x, setX] = useState(null), [ask, setAsk] = useState(null), [busy, setBusy] = useState(false), [coming, setComing] = useState(() => !!recall('exam'));
  // a refresh in the middle of a paper opens the same paper again
  useEffect(() => { if (coming) rpc('exam_state', { p_try: recall('exam') }).then(setX).catch(() => {}).finally(() => setComing(false)); }, []);
  useEffect(() => { if (x) keep('exam', x.id); }, [x]);
  const load = () => rpc('exam_list', { p_subject: sub }).then(r => { setL(r); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { if (!x) load(); }, [x]);
  // where only the written questions are open, this page is just the way back to a paper that was already started
  const only = onlyEssay(sub); useEffect(() => { if (only && l && !l.open && !x && !coming) go('essay'); }, [l, x, coming]);
  const start = e => act(async () => { const r = await rpc('start_exam', { p_exam: e.id }); setAsk(null); setX(r); scrollTo(0, 0); }, setBusy), review = id => act(async () => { setX(await rpc('exam_state', { p_try: id })); scrollTo(0, 0); }, setBusy);
  const close = () => { keep('exam', null); setX(null); scrollTo(0, 0); };
  if (x) return x.done ? <Paper app={app} x={x} close={close} /> : x.kind === 'top' ? <Top app={app} x={x} setX={setX} /> : <Full app={app} x={x} setX={setX} />;
  if (coming) return <Wait />;
  const full = l?.list.filter(e => e.kind === 'full') || [], top = l?.list.filter(e => e.kind === 'top') || [], here = l?.open?.subject === sub;
  const Tile = ({ e, lock }) => { const on = l.open?.exam === e.id; return <div className="card col" style={{ gap: 10, opacity: lock ? .72 : 1, borderColor: on ? 'var(--pri)' : undefined }}>
    <div className="row sp"><h3>{e.kind === 'full' ? 'امتحان' : 'الأوائل'} {e.n}</h3>{e.best !== null ? <strong className="en" style={{ fontSize: 24, lineHeight: 1.2, color: e.best >= l.need ? 'var(--ok)' : 'var(--ink)' }}>{e.best}%</strong> : lock ? <Icon n="lock" s={20} /> : <span className="chip">{e.tries ? 'اتحل' : 'جديد'}</span>}</div>
    <p className="mut" style={{ flex: 1 }}>{e.kind === 'full' ? `${e.qs - (e.tf || 0)} اختيار من متعدد${e.tf ? ` و${e.tf} صح وغلط` : ''} و${e.written} مقالي في ${mins(e.secs)}` : `${e.qs} أسئلة صعبة في ${mins(e.secs)}، وكل سؤال ليه وقته`}</p>
    <div className="row wrap" style={{ gap: 8 }}><button className={`btn ${e.tries && !on ? 'gh' : ''}`} disabled={lock || busy || (l.open && !on)} onClick={() => on ? start(e) : setAsk(e)}>{on ? 'كمّل الامتحان' : e.tries ? 'امتحن تاني' : 'ابدأ'}</button>{e.last && <button disabled={busy} onClick={() => review(e.last)} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>راجع آخر ورقة</button>}</div></div>; };
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(230px,100%),1fr))', gap: 14 };
  return <><div className="col" style={{ gap: 6 }}><Back go={go}><span className="en">{name}</span></Back><h1>الامتحانات</h1></div>
    <ExamNote sub={sub}>أسئلة الامتحانات الشاملة، والمقالي كمان، كلها من الشباتر دي.</ExamNote>
    {!l ? <Wait bad={bad} again={load} /> : <>
      {l.open && <div className="card row sp wrap" style={{ borderColor: 'var(--pri)' }}><div style={{ flex: '1 1 260px' }}><h2>عندك امتحان مفتوح والوقت شغال</h2><p className="mut">{NAME[l.open.kind]} {l.open.n}{here ? '' : ' في مادة تانية'}. كمّله أو سلّمه قبل ما تبدأ غيره.</p></div><button className="btn" disabled={busy} onClick={() => act(async () => { const r = await rpc('exam_state', { p_try: l.open.id }); if (here || r.done) setX(r); else app.open(l.open.subject, 'exams'); }, setBusy)}>كمّل</button></div>}
      {!only && <><section className="col"><div><h2>10 امتحانات شاملة</h2><p className="mut">{EXAM[sub] ? 'من الأكتر توقعًا للأقل، من أجزاء الامتحان. أول مرة تجيب 50% أو أكتر بتاخد نقطة عن كل درجة.' : 'من الأكتر توقعًا للأقل، وكل امتحان بيغطي المادة كلها. أول مرة تجيب 50% أو أكتر بتاخد نقطة عن كل درجة.'}</p></div><div style={grid}>{full.map(e => <Tile key={e.id} e={e} />)}</div></section>
      <section className="col"><div><h2>5 امتحانات للأوائل</h2><p className="mut">{l.avg >= l.need ? 'مفتوحة ليك. أسئلة صعبة، وكل ما تجاوب أسرع نقطك تزيد.' : `بتفتح لما متوسطك في العشرة يوصل ${l.need}%. متوسطك دلوقتي ${l.avg}%، والامتحان اللي ماحلتوش بصفر.`}</p></div>{top.length ? <div style={grid}>{top.map(e => <Tile key={e.id} e={e} lock={l.avg < l.need} />)}</div> : <p className="card mut">بنجهز أسئلة الأوائل للمادة دي.</p>}</section></>}</>}
    {ask && <div className="modal" role="dialog" aria-modal="true" aria-labelledby="exam-ask" style={{ position: 'fixed', inset: 0, zIndex: 50, background: '#000a', display: 'grid', placeItems: 'center', padding: 16, overflowY: 'auto' }}><div className="card col" style={{ maxWidth: 480, width: '100%' }}>
      <h2 id="exam-ask">{NAME[ask.kind]} {ask.n}</h2>{ask.kind === 'full' ? <ul style={{ paddingInlineStart: 22, display: 'grid', gap: 8 }}><li>معاك {mins(ask.secs)}، محسوبة على قد طول كل سؤال وصعوبته ومعاها 10 ثواني زيادة للسؤال.</li><li>الوقت بيكمل حتى لو قفلت الصفحة.</li><li>إجاباتك بتتحفظ لوحدها، وتقدر تغيرها لحد ما تسلّم.</li><li>جهّز ورقة وقلم للجزء المقالي.</li><li>طول ما الامتحان مفتوح، باقي الأسئلة على الموقع مقفولة.</li></ul> : <ul style={{ paddingInlineStart: 22, display: 'grid', gap: 8 }}><li>{ask.qs} أسئلة، وكل سؤال ليه وقت على قد طوله وصعوبته، ومعاه 10 ثواني زيادة.</li><li>الإجابة الصح من 20 نقطة، وتنزل مع الوقت لحد 5.</li><li>النقط بتتحسب في أول مرة بس، ولازم نص الأسئلة صح.</li></ul>}
      {ask.tries > 0 && <p className="mut">دي إعادة، فمن غير نقط. نسبتك الجديدة بتتحسب لو عدّى 12 ساعة على آخر مرة.</p>}
      <div className="row wrap"><button className="btn" autoFocus disabled={busy} onClick={() => start(ask)}>ابدأ الوقت</button><button className="btn gh" onClick={() => setAsk(null)}>مش دلوقتي</button></div></div></div>}
  </>;
}

const Written = ({ w, i, data, exam }) => <div className="card col" style={{ gap: 12 }}><div className="row sp"><span className="row" style={{ gap: 8 }}><strong>مقالي {i + 1}</strong><Out on={essayOut(data.sub, w)} /></span>{w.secs && <span className="chip"><Icon n="clock" s={15} />وقته {long(w.secs)}</span>}<Flag k="written" id={`${exam}:${i}`} /></div><Html className="q" lang="en" style={{ whiteSpace: 'pre-line' }} h={fmt(w.q[0], 1)} /><Html lang="ar" style={{ whiteSpace: 'pre-line' }} h={fmt(w.q[1])} />{w.db && <Tables t={data.extra.tables?.[w.db]} />}
  {(w.s || w.a) && <details><summary>الإجابة النموذجية</summary>{w.s ? <pre className="code" style={{ marginTop: 10 }}>{w.s}</pre> : <div className="col" style={{ paddingTop: 10 }}><Html lang="en" style={{ direction: 'ltr', textAlign: 'left' }} h={body(w.a[0], 1)} /><Html lang="ar" h={body(w.a[1])} /></div>}</details>}</div>;

const useClock = until => { const [now, setNow] = useState(Date.now()); useEffect(() => { const i = setInterval(() => setNow(v => tick(until, v)), 250); return () => clearInterval(i); }, []); return Math.max(0, (until - now) / 1000); };

function Full({ app, x, setX }) {
  const { data, act, setMe } = app, [until] = useState(() => Date.now() + x.left * 1000), left = useClock(until), [items, setItems] = useState(x.items), [at, setAt] = useState(() => { const w = recall('exam.at'); return w && w.id === x.id ? w.at : Math.max(0, x.items.findIndex(i => i.choice === null)); }), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [unsaved, setUnsaved] = useState({});
  useEffect(() => keep('exam.at', { id: x.id, at }), [at]);
  const it = items[at], n = items.filter(i => i.choice !== null).length, waiting = useRef({}), sending = useRef(false), ended = useRef(false);
  // every pick is sent at once; one that fails is sent again until it is saved
  const flush = async () => {
    if (sending.current) return; sending.current = true;
    try { for (const p of Object.keys(waiting.current)) { const c = waiting.current[p]; try { await rpc('save_exam', { p_try: x.id, p_pos: +p, p_choice: c }); if (waiting.current[p] === c) delete waiting.current[p]; } catch (e) { if (e.message === 'exam_over') waiting.current = {}; break; } } }
    finally { sending.current = false; setUnsaved({ ...waiting.current }); }
  };
  useEffect(() => { const i = setInterval(() => { if (Object.keys(waiting.current).length) flush(); }, 4000); return () => clearInterval(i); }, []);
  const pick = c => { setItems(l => l.map((i, k) => k === at ? { ...i, choice: c } : i)); waiting.current[it.pos] = c; setUnsaved({ ...waiting.current }); flush(); };
  const finish = () => act(async () => {
    while (sending.current) await new Promise(r => setTimeout(r, 60)); await flush(); if (Object.keys(waiting.current).length) throw new Error('net');
    const r = await rpc('finish_exam', { p_try: x.id }); ended.current = true; const s = await subjectState(app.sub).catch(() => ({})); setMe(m => ({ ...m, ...s, total: r.total })); app.addPts(r.paid); app.did('exam'); setX(r); scrollTo(0, 0);
  }, setBusy);
  useEffect(() => { if (left <= 0 && !busy && !ended.current) finish(); }, [left <= 0, Math.floor(-(until - Date.now()) / 5000)]);
  const show = i => { setAt(i); setSure(false); scrollTo(0, 0); }, last = items.length;
  return <div style={{ maxWidth: 820, width: '100%', margin: '0 auto' }} className="col">
    <div className="card row sp wrap" style={{ position: 'sticky', top: 8, zIndex: 5, padding: '10px 18px' }}><strong>{NAME.full} {x.n}</strong><span className="mut">{Object.keys(unsaved).length ? 'بنحفظ إجابتك...' : `جاوبت ${n} من ${last}`}</span><strong role="timer" className="en" style={{ fontSize: 24, lineHeight: 1.2, color: left < 300 ? 'var(--red)' : 'var(--pri)' }}>{clock(left)}</strong></div>
    <details open={innerWidth > 820}><summary>كل الأسئلة ({n} من {last} اتجاوبوا)</summary><div style={{ paddingTop: 8, display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(44px,1fr))', gap: 6 }} role="group" aria-label="أرقام الأسئلة">{items.map((i, k) => <button key={i.pos} aria-label={`سؤال ${k + 1}${i.choice !== null ? '، اتجاوب' : ''}`} aria-current={k === at ? 'true' : undefined} onClick={() => show(k)} className="en" style={{ minHeight: 44, textAlign: 'center', borderRadius: 9, fontWeight: 600, border: `2px solid ${k === at ? 'var(--pri)' : 'var(--line)'}`, background: i.choice !== null ? 'var(--soft)' : 'transparent' }}>{k + 1}</button>)}<button onClick={() => show(last)} aria-current={at === last ? 'true' : undefined} style={{ gridColumn: 'span 2', minHeight: 44, textAlign: 'center', borderRadius: 9, fontWeight: 600, border: `2px solid ${at === last ? 'var(--pri)' : 'var(--line)'}` }}>مقالي</button></div></details>
    {it ? <Question key={it.pos} q={q(it)} data={data} busy={busy} choice={it.choice ?? -1} pick={pick} chips={<><span className="chip">سؤال {at + 1} من {last}</span><span className="chip"><Icon n="clock" s={15} />وقته {long(it.secs)}</span></>} />
      : <><p>حل الأسئلة دي على الورق. بعد التسليم هتظهرلك الإجابة النموذجية تقارن بيها، ومش داخلة في النسبة.</p>{x.written.map((w, i) => <Written key={i} w={w} i={i} data={data} exam={x.exam} />)}</>}
    <div className="row sp wrap"><button className="btn gh" disabled={!at} onClick={() => show(at - 1)}>السابق</button>{at < last ? <button className="btn" onClick={() => show(at + 1)}>{at + 1 < last ? 'التالي' : 'الجزء المقالي'}</button> : null}</div>
    {sure ? <div className="card row sp wrap" style={{ borderColor: 'var(--pri)' }}><strong style={{ flex: '1 1 240px' }}>{n < last ? `فاضل ${last - n} من غير إجابة، وهيتحسبوا غلط. تسلّم؟` : 'جاوبت كله. تسلّم؟'}</strong><div className="row wrap"><button className="btn" disabled={busy} onClick={finish}>سلّم الورقة</button><button className="btn gh" onClick={() => setSure(false)}>كمّل حل</button></div></div>
      : <button disabled={busy} onClick={() => setSure(true)} style={{ minHeight: 44, alignSelf: 'center', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>خلصت، عايز أسلّم</button>}
  </div>;
}

function Top({ app, x, setX }) {
  const { data, act, setMe } = app, [it, setIt] = useState(null), [res, setRes] = useState(null), [choice, setChoice] = useState(-1), [busy, setBusy] = useState(false), [sum, setSum] = useState(() => { const w = recall('exam.sum'); return w && w.id === x.id ? w.sum : 0; }), sent = useRef(false), left = useClock(it?.until || 0);
  useEffect(() => keep('exam.sum', { id: x.id, sum }), [sum]);
  const next = () => act(async () => {
    const r = await rpc('next_top', { p_try: x.id }); scrollTo(0, 0);
    if (r.end) { const z = await rpc('finish_exam', { p_try: x.id }); setMe(m => ({ ...m, total: z.total })); app.addPts(z.paid); setX(z); return; }
    setRes(null); setChoice(-1); sent.current = false; setIt({ ...r, until: Date.now() + r.left * 1000 });
  }, setBusy);
  useEffect(() => { next(); }, []);
  const pick = c => { if (sent.current) return; sent.current = true; setChoice(c); act(async () => { const r = await rpc('answer_top', { p_try: x.id, p_pos: it.pos, p_choice: c }); setRes(r); setSum(s => s + r.pts); }, setBusy).then(ok => { if (!ok) sent.current = false; }); };
  useEffect(() => { if (it && !res && Date.now() >= it.until) pick(-1); }, [it, res, Math.ceil(left)]);
  if (!it) return <div className="col" style={{ maxWidth: 760, width: '100%', margin: '0 auto' }}>{busy && <Wait />}{!busy && <button className="btn" onClick={next}>جرّب تاني</button>}</div>;
  return <div style={{ maxWidth: 760, width: '100%', margin: '0 auto' }} className="col">
    <div className="row sp"><strong>{NAME.top} {x.n}: سؤال {it.pos} من {x.count}</strong><strong>{pts(sum)}</strong></div>
    <div className="row" style={{ gap: 12 }}><Drain key={it.pos} left={it.left} of={it.secs} low={left < 15} held={!!res} /><strong role="timer" style={{ minWidth: 52, textAlign: 'center', fontSize: 22, lineHeight: 1 }}>{clock(left)}</strong></div>
    <Question key={it.pos} q={q(it)} data={data} timed busy={busy} res={res} choice={choice} pick={pick} next={next} on={!res ? '' : res.ok ? `صح في ${res.secs} ث، +${res.pts}` : choice < 0 ? 'الوقت خلص' : 'غلط'} cta={it.pos < x.count ? 'السؤال اللي بعده' : 'شوف النتيجة'} />
  </div>;
}

function Paper({ app, x, close }) {
  const { data } = app, [only, setOnly] = useState(true), list = x.items.filter(i => !only || !i.ok);
  return <div style={{ maxWidth: 820, width: '100%', margin: '0 auto' }} className="col">
    <button onClick={close} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)' }}><Icon n="back" s={18} />كل الامتحانات</button>
    <Center><span className="mut">{NAME[x.kind]} {x.n}</span><div className="ruq en" style={{ fontSize: 72, fontWeight: 700, color: x.pct >= 50 ? 'var(--ok)' : 'var(--red)', lineHeight: 1.2 }}>{x.pct}%</div><h1>{x.hits} صح من {x.count}</h1><p>خلصت في {dur(x.took)}. {x.paid ? `كسبت ${pts(x.paid)}.` : x.first ? 'النقط بتيجي من 50%.' : 'الإعادة من غير نقط.'}</p>{!x.first && !x.counts && <p className="mut">النسبة دي مش محسوبة، لأنك شفت الإجابات من أقل من 12 ساعة.</p>}</Center>
    {x.written.length > 0 && <section className="col"><h2>الجزء المقالي</h2><p className="mut">افتح الإجابة النموذجية وقارنها بورقتك.</p>{x.written.map((w, i) => <Written key={i} w={w} i={i} data={data} exam={x.exam} />)}</section>}
    <div className="row sp wrap"><h2>{only ? `راجع اللي غلطت فيه (${num(x.count - x.hits)})` : 'كل الأسئلة'}</h2><button onClick={() => setOnly(!only)} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>{only ? 'اعرض الكل' : 'الغلط بس'}</button></div>
    {list.length ? list.map(i => <section key={i.pos} className="card col"><Asked app={app} q={q(i)} wrong={!i.ok && x.kind === 'full'} ask><Question q={q(i)} data={data} still res={i} choice={i.choice ?? -1} pick={() => {}} on={i.ok ? 'صح' : i.choice === null ? 'ماجاوبتش عليه' : i.choice < 0 ? 'الوقت خلص' : 'غلط'} /></Asked><Mood id={i.id} /></section>) : <p className="card">مفيش ولا غلطة.</p>}
    <button className="btn" onClick={close} style={{ alignSelf: 'center' }}>ارجع للامتحانات</button>
  </div>;
}
