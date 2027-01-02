import { useEffect, useRef, useState } from 'react';
import { useKept, recall, keep, useInner } from './spot.js';
import { rpc, page, grade, turn, join, subjectState } from './api.js';
import { cardEssay, chapter, nextEssay } from './chapters.js';
import { full } from './plan.jsx';
import { Wait, Icon, Html, Seg, pts, num, failText } from './ui.jsx';
import { fmt, body } from './format.js';
import { Back, Tables } from './study.jsx';
import { Flag } from './support.jsx';
import { Out, ExamNote, aim, essayOut } from './scope.jsx';
import { FilmOf } from './films.jsx';

const mark = n => String(Math.round(n * 2) / 2), color = n => n >= 7 ? 'var(--ok)' : n >= 5 ? 'var(--pri)' : 'var(--red)', MARK = [['none', 'ناقصة', 'var(--red)'], ['half', 'نصها', 'var(--pri)'], ['full', 'كاملة', 'var(--ok)']];

// the kinds of marks of a detailed marking (supabase/functions/grade/parts.ts), and what the student got of each
const KIND = { formula: 'القانون', numbers: 'الأرقام والتعويض', result: 'الناتج', idea: 'الفكرة' };
const Kinds = ({ l }) => { const k = Object.keys(KIND).filter(x => l.some(p => p.k === x)), sum = (x, f) => mark(l.filter(p => p.k === x).reduce((n, p) => n + p[f], 0)); return k.length > 1 && <div className="row wrap" style={{ gap: 8 }}>{k.map(x => <span key={x} className="chip" style={{ fontSize: 14 }}>{KIND[x]} <strong className="en" dir="ltr">{sum(x, 'got')}/{sum(x, 'of')}</strong></span>)}</div>; };

// finished: marked 5 or more, or the student pressed "done" on it
const isDone = x => !!x.done || x.best >= 5;
// the questions that give the tables and ask for the commands: their table sets start with T. They are a part of the essays, and older links open on them
const isTable = x => !!x.db?.startsWith('T');
// subjects where the answer can also be typed, and a paper can be several pages (the same list is in the grade function)
export const TYPED = ['fin', 'money', 'prog'];
// "write the code" questions: the answer is a program (asked by a student, 2026-12-29: most exam ideas come as writing code)
const isCode = x => x.db === 'code', KEYS = ['{', '}', '(', ')', '[', ']', ';', '<<', '>>', '<', '>', '=', '+', '-', '*', '/', '%', '"', "'", '!', '&', '|', '#'];
// which of the two lists a question belongs to, when a subject mixes them
const special = x => isTable(x) ? 'tables' : isCode(x) ? 'code' : null, pick = (l, k) => { const s = l.map(special).find(Boolean); return !s || k === 'all' || k !== 'other' && k !== s ? l : l.filter(x => k === 'other' ? !special(x) : special(x) === k); };
// on a phone the signs of C++ are two screens away on the keyboard, so they sit under the box
function Code({ text, setText, busy }) {
  const box = useRef(null), put = v => { const t = box.current, a = t.selectionStart, b = t.selectionEnd; setText(text.slice(0, a) + v + text.slice(b)); requestAnimationFrame(() => { t.focus(); t.setSelectionRange(a + v.length, a + v.length); }); };
  return <><textarea ref={box} className="code" dir="ltr" rows={14} maxLength={LONG} value={text} onChange={x => setText(x.target.value)} disabled={busy} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" placeholder="#include <iostream>" aria-label="اكتب الكود" style={{ width: '100%', textAlign: 'left' }} />
    <div className="row" dir="ltr" style={{ gap: 6, overflowX: 'auto', paddingBottom: 6 }}>{['    ', ...KEYS].map(k => <button key={k} type="button" className="btn gh" disabled={busy} onClick={() => put(k)} style={{ flex: 'none', minWidth: 44, minHeight: 44, padding: '0 10px', fontFamily: 'monospace' }}>{k === '    ' ? 'Tab' : k}</button>)}</div></>;
}
const PAGES = 3, LONG = 4000;
export const TableEssays = ({ app }) => <Essays app={app} tables />;

export function Essays({ app, tables }) {
  const { sub, name, go } = app, [l, setL] = useState(null), [bad, setBad] = useState(''), [e, setE] = useState(null), [k, setK] = useKept('essay.k', tables ? 'tables' : 'all'), was = useRef(recall('essay'));
  // a step of a chapter plan: only its questions, and they open one after the other. seen: the ones that were passed over
  const step = app.step?.k === 'essay' && app.step.t ? app.step : null, auto = useRef(!!step && !full(step)), [seen, setSeen] = useKept('essay.seen', []);
  const shown = r => step && r.some(x => chapter(x.id) === step.t) ? r.filter(x => chapter(x.id) === step.t) : r;
  const load = () => { setBad(''); rpc('essay_list', { p_subject: sub }).then(r => setL({ ...r, list: shown(aim(sub, r.list, x => essayOut(sub, x))) })).catch(x => setBad(failText(x))); }; useEffect(() => { if (!e) load(); }, [e]);
  // the question that was open before a refresh is opened again
  useEffect(() => { const id = was.current; if (!l || !id) return; was.current = null; const all = l.list, i = pick(all, k).findIndex(x => x.id === id); const x = all.find(x => x.id === id); if (x) setE({ ...x, i: Math.max(0, i) }); }, [l]);
  useEffect(() => { if (e) keep('essay', e.id); }, [e]);
  useEffect(() => { if (!l || e || was.current || !auto.current) return; auto.current = false; const x = nextEssay(l.list, step?.t, seen); if (x) setE({ ...x, i: l.list.indexOf(x) }); }, [l]);
  // a new account starts on the first question itself, not on the list
  const led = useRef(!app.hello); useEffect(() => { if (led.current || !l?.list.length) return; led.current = true; setE({ ...l.list[0], i: 0 }); }, [l]);
  const other = skip => { if (skip) setSeen(s => [...s, e.id]); auto.current = true; keep('essay', null); setL(null); setE(null); scrollTo(0, 0); };
  const mix = l?.list.map(special).find(Boolean), list = l && pick(l.list, k);
  const row = useRef(0), shut = () => { keep('essay', null); setE(null); requestAnimationFrame(() => scrollTo({ top: row.current, behavior: 'instant' })); }; useInner(!!e && !step, shut);   // the list comes back where it was
  const beside = d => { const i = e && list ? list.findIndex(x => x.id === e.id) + d : -1, x = !step && list?.[i]; return x && (() => { setE({ ...x, i }); scrollTo(0, 0); }); };
  const marked = on => { setE(x => ({ ...x, done: on })); setL(r => r && { ...r, list: r.list.map(x => x.id === e.id ? { ...x, done: on } : x) }); };
  if (e) return <Essay key={e.id} app={app} e={e} before={beside(-1)} after={beside(1)} onMark={marked} next={step && !full(step) ? () => other() : null} pass={step ? () => other(true) : null} advance={step && full(step) ? app.advance : null} close={shut} />;
  return <><div className="col" style={{ gap: 6 }}><Back go={go}><span className="en">{name}</span></Back><h1>{TYPED.includes(sub) ? 'مقالي: اكتب أو صوّر' : 'مقالي بالكاميرا'}</h1><p>{TYPED.includes(sub) ? 'اكتب إجابتك هنا، أو حلها في ورقة وصوّرها، والذكاء الاصطناعي يصححها من 10 ويقولك ناقصك إيه.' : k === 'tables' ? 'قدامك الجدول، اكتب أوامر SQL المطلوبة في ورقة وصوّرها، وهتتصحح من 10.' : 'حل السؤال في ورقة، صوّرها، والذكاء الاصطناعي يصححها من 10 ويقولك ناقصك إيه.'}</p></div>
    <ExamNote sub={sub} />
    {TYPED.includes(sub) && <p className="mut">الأسئلة مترتبة من الأكتر توقعًا في تقديرنا، فابدأ من فوق.</p>}
    {!l ? <Wait bad={bad} again={load} /> : <>
      {mix && <Seg v={k} set={setK} items={[['all', 'كل الأسئلة'], mix === 'code' ? ['code', 'اكتب الكود'] : ['tables', 'جداول'], ['other', 'باقي المقالي']]} />}
      <div className="row sp wrap"><span className="chip" style={{ fontSize: 14 }}>{TYPED.includes(sub) ? <>إجابات النهارده: فاضلك {num(l.left)} من {num(l.of || 8)}</> : <>صور النهارده: فاضلك {num(l.left)} من {num(l.of || 8)}</>}</span><span className="mut">{`خلصت ${list.filter(isDone).length} من ${list.length}`}</span></div>
      <section className="card" style={{ padding: '4px 20px' }}>{list.map((x, i) => <button key={x.id} onClick={() => { row.current = scrollY; setE({ ...x, i }); scrollTo(0, 0); }} className="row line" style={{ width: '100%', gap: 14 }}><strong className="en" style={{ width: 26, color: 'var(--mut)' }}>{i + 1}</strong><span style={{ flex: 1 }}><Html as="span" lang="en" style={{ display: 'block', direction: 'ltr', textAlign: 'left', fontWeight: 600, overflowWrap: 'anywhere', whiteSpace: 'pre-line' }} h={fmt(x.q[0], 1)} /><Html as="span" className="mut" lang="ar" style={{ display: 'block', whiteSpace: 'pre-line' }} h={fmt(x.q[1])} /></span><span className="col" style={{ gap: 6, alignItems: 'center', flex: 'none' }}>{isTable(x) && <span className="chip">جداول</span>}{isCode(x) && <span className="chip">كود</span>}<Out on={essayOut(sub, x)} />{x.tries ? <strong className="en" style={{ fontSize: 20, color: color(x.best), whiteSpace: 'nowrap' }}>{mark(x.best)}/10</strong> : !x.done && <span className="chip">جديد</span>}{isDone(x) && <span className="chip" style={{ color: 'var(--ok)' }}>خلصته</span>}</span></button>)}</section></>}
  </>;
}

// after some cards: one written question of the same chapter, in place of the quiz. Passing it over is fine, and the points of the cards keep waiting
export function CardEssay({ app, t, done }) {
  const { sub, data } = app, [l, setL] = useState(null), [bad, setBad] = useState(''), [id, setId] = useKept('flash.essay', ''), [open, setOpen] = useKept('flash.open', false), [seen, setSeen] = useKept('flash.seen', []), did = useRef(false);
  const load = () => { setBad(''); rpc('essay_list', { p_subject: sub }).then(r => { const list = r.list.filter(x => !essayOut(sub, x)); setL({ ...r, list }); setId(i => list.some(x => x.id === i) ? i : nextEssay(list, t, seen)?.id || ''); }).catch(x => setBad(failText(x))); };
  useEffect(load, []);
  // it leaves the page at once, so what is kept is cleared by hand
  const e = l?.list.find(x => x.id === id), end = () => { keep('flash.essay', ''); keep('flash.open', false); done(); }, other = () => { const s = [...seen, id]; setSeen(s); setId(nextEssay(l.list, t, s)?.id || id); };
  if (e && open) return <Essay key={id} app={app} e={{ ...e, i: l.list.indexOf(e) }} back="ارجع للكروت" onDone={() => { did.current = true; }} next={end} nextName="كمّل الكروت" close={() => { if (did.current) end(); else setOpen(false); scrollTo(0, 0); }} />;
  const Go = ({ cls = 'gh' }) => <button className={`btn ${cls}`} onClick={end}>عدّي وكمّل الكروت</button>;
  if (!l) return <div className="col"><Wait bad={bad} again={load} />{bad && <Go />}</div>;
  if (!e) return <div className="card col"><h2>خلصت المجموعة دي</h2><Go cls="" /></div>;
  return <section className="card col" style={{ borderColor: 'var(--pri)' }}><div><h2>وقت سؤال مقالي</h2><p className="mut">{data.extra.topics[chapter(e.id)]}</p></div>
    <Html className="q" lang="en" style={{ whiteSpace: 'pre-line', direction: 'ltr', textAlign: 'left' }} h={fmt(e.q[0], 1)} /><Html lang="ar" style={{ whiteSpace: 'pre-line' }} h={fmt(e.q[1])} />
    <p className="mut">{l.left > 0 ? 'لو جبت 5 أو أكتر من 10، نقط 10 كروت من اللي مستنية بتتثبت.' : 'خلصت تصحيح النهارده. حله مع نفسك وكمّل، ونقط الكروت هتفضل مستنياك.'}</p>
    <div className="row wrap">{l.left > 0 && <button className="btn" onClick={() => { did.current = false; setOpen(true); scrollTo(0, 0); }}>جاوب على السؤال</button>}<button className="btn gh" onClick={other}>سؤال تاني</button><Go /></div></section>;
}

// It stays out here on purpose: made inside Essay it was a new button at every draw, and the page draws again when the phone's camera covers it, so the photo came back to a button that was gone
const Pick = ({ cam, cls, children, take, busy }) => <label className={`btn ${cls}`} style={{ cursor: 'var(--cur-on, pointer)' }}><Icon n="camera" />{children}<input type="file" accept="image/*" {...(cam ? { capture: 'environment' } : {})} onChange={take} disabled={busy} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} /></label>;

// next: opens the question after this one. pass: another one in its place. onDone: a paper was marked
// before, after: the questions beside it in the list. onMark: "done" was pressed, or taken off
export function Essay({ app, e, close, back = 'كل الأسئلة', before, after, onMark, next, nextName = 'السؤال اللي بعده', pass, advance, onDone }) {
  const { data, act, setMe } = app, more = TYPED.includes(app.sub), [s, setS] = useState(null), [shots, setShots] = useState([]), [mode, setMode] = useKept('essay.mode', app.hello ? 'type' : 'photo'), [text, setText] = useKept(`essay.a.${e.id}`, ''), typing = more && mode === 'type', [busy, setBusy] = useState(false), [err, setErr] = useState(''), res = useRef(null);
  const load = () => rpc('essay_state', { p_id: e.id }).then(r => { setS(r); return r; });
  useEffect(() => { load().catch(x => setErr(failText(x))); }, []);
  const urls = useRef([]); urls.current = shots.map(x => x.url);
  useEffect(() => () => urls.current.forEach(u => URL.revokeObjectURL(u)), []);
  const shot = b => ({ b, url: URL.createObjectURL(b) }), drop = i => { URL.revokeObjectURL(shots[i].url); setShots(shots.filter((_, j) => j !== i)); setErr(''); };
  const rotate = async i => { setBusy(true); try { const b = await turn(shots[i].b); URL.revokeObjectURL(shots[i].url); setShots(shots.map((x, j) => j === i ? shot(b) : x)); } catch { setErr(failText(new Error('photo'))); } setBusy(false); };
  const take = async ev => { const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; setErr(''); try { const b = await page(f); setShots(l => [...l, shot(b)]); } catch { setErr(failText(new Error('photo'))); } };
  const send = () => act(async () => {
    setErr(''); let fail; const was = s?.tries.length || 0; try { await grade(e.id, typing ? text.trim() : await join(shots.map(x => x.b))); } catch (x) { fail = x; }
    if (fail?.message === 'exam_open') throw fail;
    // the answer can get lost on the way back although the paper was marked, so the server is asked again
    let r; try { r = await load(); } catch { /* still offline */ }
    if (!r || r.tries.length === was) { setErr(failText(fail)); return; }
    if (typing) setText(''); else { shots.forEach(x => URL.revokeObjectURL(x.url)); setShots([]); } app.did('essay'); onDone?.(); const t = r.tries[0], got = t.paid + (t.result.cards || 0); if (got) { setMe(m => ({ ...m, total: m.total + got })); app.addPts(got); }
    if (cardEssay(app.sub)) subjectState(app.sub).then(x => setMe(m => m?.cards ? { ...m, waiting: x.waiting } : m)).catch(() => {});
    setTimeout(() => res.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
  }, setBusy);
  const [own, setOwn] = useState(!!e.done), tick = on => act(async () => { await rpc('essay_mark', { p_id: e.id, p_on: on }); setOwn(on); onMark?.(on); }, setBusy);
  const last = s?.tries[0], good = e.best >= 5 || s?.tries.some(t => t.score >= 5);
  const Beside = (before || after) && <div className="row sp"><button className="btn gh" disabled={!before || busy} onClick={before}>اللي قبله</button><button className="btn gh" disabled={!after || busy} onClick={after}>اللي بعده</button></div>;
  // the way on after an answer was marked, or after "done" was pressed: the next step of a plan, the next question of a step, or the one after it in the list
  const onward = advance || next || after, Onward = onward && <button className="btn" disabled={busy} onClick={onward} style={{ alignSelf: 'flex-start' }}>{advance ? 'الخطوة الجاية' : next ? nextName : 'السؤال اللي بعده'}</button>;
  return <div className="col" style={{ maxWidth: 820, width: '100%', margin: '0 auto', gap: 18 }}>
    <button onClick={close} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)' }}><Icon n="back" s={18} />{back}</button>
    <div className="col"><div className="row sp"><span className="row" style={{ gap: 8 }}><strong>سؤال {e.i + 1}</strong><Out on={essayOut(app.sub, e)} /></span><Flag k="essay" id={e.id} /></div><Html className="q" lang="en" style={{ whiteSpace: 'pre-line' }} h={fmt(e.q[0], 1)} /><Html lang="ar" style={{ whiteSpace: 'pre-line' }} h={fmt(e.q[1])} /><Tables t={data.extra.tables?.[e.db]} open={innerWidth > 820 || !!e.db?.startsWith('T')} /></div>
    {s && (own || good || onMark) && (own || good ? <div className="row wrap"><span className="chip" style={{ color: 'var(--ok)' }}>خلصته</span>{own && !good && <button disabled={busy} onClick={() => tick(false)} style={{ minHeight: 44, color: 'var(--mut)', textDecoration: 'underline', textUnderlineOffset: 5 }}>شيل العلامة</button>}</div> : <div className="row wrap"><button className="btn gh" disabled={busy} onClick={() => tick(true)}>خلصت السؤال ده</button><span className="mut">لو حليته مع نفسك. النقط بتيجي بالتصحيح بس.</span></div>)}
    {own && !last && !Beside && Onward}
    {Beside}
    {pass && !last && !own && <button onClick={pass} disabled={busy} style={{ minHeight: 44, alignSelf: 'flex-start', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>سؤال تاني</button>}
    <section className="card col">
      {more && <Seg v={mode} set={v => { setMode(v); setErr(''); }} items={[['photo', 'صوّر الورقة'], ['type', 'اكتب الإجابة']]} />}
      {typing ? <><h2>{last ? 'حلها تاني' : 'اكتب إجابتك'}</h2>
        {isCode(e) ? <Code text={text} setText={setText} busy={busy} /> : <textarea dir="auto" rows={9} maxLength={LONG} value={text} onChange={x => setText(x.target.value)} disabled={busy} placeholder="عربي أو إنجليزي. في المسائل اكتب القانون والخطوات والناتج." aria-label="اكتب إجابتك" />}
        <ul style={{ paddingInlineStart: 22, margin: 0, display: 'grid', gap: 4 }}>{isCode(e) ? <li>اكتب البرنامج كامل زي ورقة الامتحان. أي حل صح بياخد الدرجة.</li> : <li>تقدر تكتب * للضرب و / للقسمة و ^ للأس.</li>}<li>ماتكتبش اسمك ولا رقمك الجامعي. الإجابة بتروح لخدمة Gemini من جوجل.</li><li>{last ? 'الإعادة من غير نقط.' : 'أول مرة تجيب 5 أو أكتر بتاخد نقطتين عن كل درجة، إلا لو شفت الإجابة في الامتحان الشامل.'}</li></ul>
        {s && s.left < 1 ? <p><strong>خلصت إجابات النهارده.</strong> ارجع بكرة.</p> : <div className="row wrap"><button className="btn" disabled={busy || !s || text.trim().length < 2} onClick={send}>{busy ? 'بيقرا إجابتك...' : 'صحّح الإجابة'}</button>{s && <span className="mut">فاضلك {num(s.left)} النهارده</span>}</div>}{busy && <p className="mut" aria-live="polite">ممكن ياخد لحد دقيقة. ماتقفلش الصفحة.</p>}</>
      : shots.length ? <>{shots.map((x, i) => <div key={x.url} className="col" style={{ gap: 8 }}><img src={x.url} alt="صورة ورقتك" style={{ maxWidth: '100%', maxHeight: 420, objectFit: 'contain', borderRadius: 8, alignSelf: 'center' }} />{more && <div className="row wrap" style={{ justifyContent: 'center' }}><button className="btn gh" disabled={busy} onClick={() => rotate(i)}>لف الصورة</button><button className="btn gh" disabled={busy} onClick={() => drop(i)}>امسحها</button></div>}</div>)}<p>الخط باين وكل الإجابة في الصورة؟</p>
        <div className="row wrap"><button className="btn" disabled={busy || !s} onClick={send}>{busy ? 'بيقرا ورقتك...' : 'صحّح الورقة'}</button>{!more ? <button className="btn gh" disabled={busy} onClick={() => drop(0)}>صوّر تاني</button> : shots.length < PAGES && <Pick take={take} busy={busy} cam cls="gh">ضيف صفحة</Pick>}{more && shots.length < PAGES && <Pick take={take} busy={busy} cls="gh">ضيف من الصور</Pick>}</div>{busy && <p className="mut" aria-live="polite">ممكن ياخد لحد دقيقة. ماتقفلش الصفحة.</p>}</>
      : <><h2>{last ? 'حلها تاني' : 'حل في ورقة وصوّرها'}</h2><ul style={{ paddingInlineStart: 22, margin: 0, display: 'grid', gap: 4 }}><li>صوّر من فوق وفي نور كويس، والورقة كلها باينة.</li>{more && <li>الحل في أكتر من ورقة؟ صوّر لحد 3 صفحات، ولو الصورة مقلوبة لفها.</li>}<li>ماتصوّرش اسمك ولا رقمك الجامعي. الصورة بتروح لخدمة Gemini من جوجل، ومابنحفظهاش عندنا.</li><li>{last ? 'الإعادة من غير نقط.' : 'أول مرة تجيب 5 أو أكتر بتاخد نقطتين عن كل درجة، إلا لو شفت الإجابة في الامتحان الشامل.'}</li></ul>
        {s && s.left < 1 ? <p><strong>{more ? 'خلصت إجابات النهارده.' : 'خلصت صور النهارده.'}</strong> ارجع بكرة.</p> : <div className="row wrap"><Pick take={take} busy={busy} cam cls="">افتح الكاميرا</Pick><Pick take={take} busy={busy} cls="gh">اختار صورة</Pick>{s && <span className="mut">فاضلك {num(s.left)} النهارده</span>}</div>}</>}
      {err && <p className="err" role="alert">{err}</p>}
    </section>
    {last && <section ref={res} className="card col" style={{ scrollMarginTop: 12 }}>
      <div className="row sp wrap"><h2>{s.tries.length > 1 ? 'آخر تصحيح' : 'التصحيح'}</h2><strong className="en" style={{ fontSize: 44, lineHeight: 1.1, color: color(last.score) }}>{mark(last.score)}/10</strong></div>
      {last.paid > 0 && <p>كسبت {pts(last.paid)}.</p>}{last.result.cards > 0 && <p>واتثبتت نقط كروتك: {pts(last.result.cards)}.</p>}
      <Kinds l={last.result.points} />
      <div>{last.result.points.map((p, i) => <div key={i} className="row line" style={{ alignItems: 'flex-start' }}><span className="chip" style={{ color: MARK[p.g][2], minWidth: 66, justifyContent: 'center', flex: 'none' }}>{p.of ? <span className="en" dir="ltr">{mark(p.got)}/{mark(p.of)}</span> : MARK[p.g][1]}</span><div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{KIND[p.k] && p.k !== 'idea' && <span className="mut" style={{ display: 'block' }}>{KIND[p.k]}</span>}<strong dir="auto" style={{ display: 'block', fontWeight: 600 }}>{p.p}</strong><span dir="auto" style={{ display: 'block' }}>{p.w}</span></div></div>)}</div>
      {last.result.mistakes.length > 0 && <div><h3>{last.result.typed ? 'غلطات في إجابتك' : 'غلطات في الورقة'}</h3><ul style={{ paddingInlineStart: 22, margin: 0 }}>{last.result.mistakes.map((m, i) => <li key={i} dir="auto">{m}</li>)}</ul></div>}
      {last.result.advice && <p dir="auto"><strong>ذاكر:</strong> {last.result.advice}</p>}
      <FilmOf app={app} id={e.id} />
      <details><summary>الإجابة النموذجية</summary>{s.model.s ? <pre className="code">{s.model.s}</pre> : <div className="col"><Html lang="en" style={{ direction: 'ltr', textAlign: 'left' }} h={body(s.model.a[0], 1)} /><Html lang="ar" h={body(s.model.a[1])} /></div>}</details>
      <details><summary>{last.result.typed ? 'إجابتك اللي كتبتها' : 'اللي اتقرا من ورقتك'}</summary>{isCode(e) ? <pre className="code">{last.result.text}</pre> : <p dir="auto" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{last.result.text}</p>}</details>
      <p className="mut">التصحيح بالذكاء الاصطناعي وممكن يغلط. قارن بالإجابة النموذجية.</p>
      {Onward}
    </section>}
    {s?.tries.length > 1 && <p className="mut">درجاتك قبل كده: {s.tries.slice(1).map(t => mark(t.score)).join('، ')}</p>}
    {last && !onward && Beside}
  </div>;
}
