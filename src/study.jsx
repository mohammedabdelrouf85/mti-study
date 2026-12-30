import { useEffect, useMemo, useRef, useState } from 'react';
import { rpc } from './api.js';
import { Icon, Html, LEVEL, Drain, Wait, pts, num, failText } from './ui.jsx';
import { half, toss } from './motion.js';
import { fmt, body } from './format.js';
import { DRAW } from './draw.js';
import { Row } from './pages.jsx';
import { Out, isOut } from './scope.jsx';
import { STEP, full } from './plan.jsx';
import { scope, isPart, back as goBack } from './topic.jsx';
import { Flag } from './support.jsx';
import { Asked } from './why.jsx';
import { RateList } from './mood.jsx';
import { canRetry } from './mine.jsx';
import { inTurn } from './ready.jsx';
import { useKept, recall, keep } from './spot.js';
import { topicList } from './only.js';
import { EVERY, cardEssay } from './chapters.js';
import { CardEssay } from './essay.jsx';

export const Back = ({ go, children }) => <button onClick={() => go('subject')} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)' }}><Icon n="back" s={18} />{children}</button>;
const Fig = ({ n }) => n && DRAW[n] ? <Html className="fig" h={DRAW[n]()} /> : null;
const Pick = ({ label, v, set, items }) => <select aria-label={label} value={v} onChange={e => set(e.target.value)}>{items.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>;
// about: the small topic (part) that was open, if there is one
const topicItems = (list, data, about) => { const T = data.extra.topics; return [...(isPart(about) ? [[about, scope(data, about).title[0]]] : []), ['all', 'كل المواضيع'], ...topicList(data.sub, T).map(x => x[0]).filter(t => list.some(x => x.t === t)).map(t => [t, isOut(data.sub, t) ? `${T[t]} (مش في الامتحان)` : T[t]])]; };
// the card or question that was asked for comes first
const lead = (list, id) => id && list.some(x => x.id === id) ? [list.find(x => x.id === id), ...list.filter(x => x.id !== id)] : list;

const told = { line: Promise.resolve(), n: 0 };   // the cards that were judged and not confirmed yet
// ids: the cards of an exam-night stop, in place of the piles
export function Flash({ app, ids, at, onAt }) {
  const { data, me, go, act, setMe } = app, inStep = !ids && app.step && STEP[app.step.k].page === 'flash' && app.step, k = v => !ids && `flash.${v}`, [pile, setPile] = useKept(k('pile'), () => app.first ? me.cards[app.first] === undefined ? 'new' : me.cards[app.first] ? 'known' : 'learn' : app.step?.k === 'learn' ? 'learn' : 'new'), [topic, setTopic] = useKept(k('topic'), inStep?.t || app.topic || 'all'), [skip, setSkip] = useKept(k('skip'), []), [put, setPut] = useKept(k('put'), []), [back, setBack] = useKept(k('back'), false), [busy, setBusy] = useState(false), [here] = useState(() => recall(k('card')));   // here: the card that was up before a refresh. put: cards passed without an answer, they come again at the end
  const inTopic = useMemo(() => lead(lead(data.cards.filter(scope(data, topic).has), app.first), here), [data, topic]), of = k => inTopic.filter(c => k === 'new' ? me.cards[c.id] === undefined : me.cards[c.id] === (k === 'known' ? 1 : 0));
  const rest = ids ? [] : of(pile).filter(c => !skip.includes(c.id)), left = ids ? ids.slice(at).map(id => data.cards.find(c => c.id === id)).filter(Boolean) : put.length ? [...rest.filter(c => !put.includes(c.id)), ...put.map(id => rest.find(c => c.id === id)).filter(Boolean)] : rest, c = left[0], w = me.waiting, written = cardEssay(app.sub), [since, setSince] = useKept(k('since'), 0), [lastT, setLastT] = useKept(k('last'), ''), stop = written && !ids && !inStep && since >= EVERY, due = written ? stop : w.n >= 10 || !!me.quiz, over = !ids && !due && !isPart(topic) && app.step && STEP[app.step.k].page === 'flash' && full(app.step);
  const change = f => v => { f(v); setSkip([]); setPut([]); setBack(false); };
  const pass = d => { if (turning.current) return; setPut(l => d > 0 ? [...l.filter(x => x !== c.id), c.id] : l.slice(0, -1)); setBack(false); };
  useEffect(() => { if (c) keep(k('card'), c.id); }, [c?.id]);
  // the next card comes at once, and the server is told behind it, one card after the other. If it could not be told, the card comes back
  const paper = useRef(null), last = useRef(''), how = useMemo(() => last.current === c?.id ? 'turn' : 'deal', [c?.id, back]), turning = useRef(false); useEffect(() => { last.current = c?.id; }, [c?.id]);
  const flip = async () => { if (turning.current) return; turning.current = true; await half(paper.current); turning.current = false; setBack(b => !b); };
  const rate = known => {
    if (turning.current) return; const { id } = c, was = me.cards[id], n = ids?.indexOf(id), step = !ids && pile !== 'known' && (pile === 'new' ? 'cards' : 'learn'), worth = c.m === 1 ? (known ? 6 : 2) : known ? 4 : 1;
    toss(paper.current, known === (document.documentElement.dir === 'ltr') ? 1 : -1); setSkip(s => [...s, id]); setBack(false); setSince(x => x + 1); setLastT(c.t); if (ids) onAt(n + 1); else if (step) app.did(step);
    setMe(m => ({ ...m, waiting: was === undefined ? { n: m.waiting.n + 1, pts: m.waiting.pts + worth } : m.waiting, cards: { ...m.cards, [id]: known ? 1 : 0 } })); told.n++;
    told.line = told.line.then(async () => {
      let waiting; const ok = await act(async () => { waiting = await rpc('rate_card', { p_card: id, p_known: known }); }); told.n--;
      if (ok) { if (!told.n) setMe(m => m && { ...m, waiting }); return; }
      setSkip(s => s.filter(x => x !== id)); setSince(x => Math.max(0, x - 1)); if (ids) onAt(n); else if (step) app.did(step, -1);
      setMe(m => { if (!m?.cards) return m; const { [id]: _, ...rest } = m.cards; return { ...m, waiting: was === undefined ? { n: Math.max(0, m.waiting.n - 1), pts: Math.max(0, m.waiting.pts - worth) } : m.waiting, cards: was === undefined ? rest : { ...rest, [id]: was } }; });
    });
  };
  const start = () => act(async () => { await told.line; const quiz = await rpc('start_quiz', { p_subject: app.sub, p_version: data.version }); setMe(m => ({ ...m, quiz })); go('quiz', '', topic === 'all' ? '' : topic); }, setBusy);
  useEffect(() => { const k = e => { if (e.target.closest('input,select,button') || busy || due || !c) return; if (e.key === ' ') { e.preventDefault(); flip(); } else if (back && e.key === '1') rate(false); else if (back && e.key === '2') rate(true); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const [p1, p2] = c?.m === 1 ? [2, 6] : [1, 4];
  return <div style={{ maxWidth: 720, width: '100%', margin: '0 auto' }} className="col">
    <div className="row sp">{ids ? <span /> : <Back go={goBack(app)}><span className="en">{isPart(app.topic) ? scope(data, app.topic).title[0] : app.name}</span></Back>}<span className="mut">{written ? ids || inStep ? '' : stop ? 'وقت سؤال مقالي' : `كارت ${since + 1} من ${EVERY} قبل السؤال المقالي` : due ? 'الكويز جاهز' : `كارت ${w.n + 1} من 10 قبل الكويز`}</span></div>
    {!(written && (ids || inStep)) && <div className="row" style={{ gap: 5 }} aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <span key={i} style={{ flex: 1, height: 8, borderRadius: 4, background: i < (written ? since : w.n) ? 'var(--pri)' : 'var(--soft)' }} />)}</div>}
    {stop ? <CardEssay app={app} t={topic === 'all' || isPart(topic) ? lastT : topic} done={() => { setSince(0); scrollTo(0, 0); }} /> : due ? <div className="card col" style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}><h1>{me.quiz ? 'عندك كويز ماكملش' : 'خلصت 10 كروت'}</h1><p>عندك <strong>{pts(w.pts)}</strong> مستنية الكويز. جاوب صح عشان تتثبت.</p><button className="btn" disabled={busy} onClick={start}>{me.quiz ? 'كمّل الكويز' : 'ابدأ الكويز'}</button></div> : over ? <div className="card col" style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}><h1>خلصت كروت الخطوة دي</h1>{w.n > 0 && (written ? <p>عندك {pts(w.pts)} مستنية. كل سؤال مقالي تجيب فيه 5 أو أكتر بيثبّت نقط 10 كروت.</p> : <p>عندك {pts(w.pts)} مستنية كويز. تقدر تحله دلوقتي أو تسيبه لحد ما تكمّل 10.</p>)}<div className="row wrap" style={{ justifyContent: 'center' }}><button className="btn" onClick={app.advance}>الخطوة الجاية</button>{w.n > 0 && !written && <button className="btn gh" disabled={busy} onClick={start}>ابدأ الكويز</button>}</div></div> : <>
      {!ids && !inStep?.t && <div className="row wrap"><div style={{ flex: '1 1 300px' }} className="seg">{[['new', 'جديدة'], ['learn', 'لسه بتعلمها'], ['known', 'حفظتها']].map(([k, n]) => <button key={k} aria-pressed={pile === k} onClick={() => change(setPile)(k)}>{n} ({of(k).length})</button>)}</div><Pick label="الموضوع" v={topic} set={change(setTopic)} items={topicItems(data.cards, data, app.topic)} /></div>}
      {c ? <>
        <div ref={paper} className={`paper ${how}`} key={c.id + back} role="button" tabIndex={0} aria-label="اقلب الكارت" onClick={flip} onKeyDown={e => { if (e.key === 'Enter') flip(); }}>
          <div className="row sp"><span className="row" style={{ gap: 6 }}><span className="chip" style={{ background: '#17224d', color: '#fff' }}>{LEVEL[c.m]}</span><Out on={isOut(data.sub, c.t)} /></span><span style={{ fontSize: 14, color: '#4a5480' }}>{data.extra.topics[c.t]} · {back ? 'الإجابة' : 'السؤال'}</span></div>
          <div className="face">{back ? <><Html className="ena" lang="en" h={body(c.a[0], 1)} /><hr /><Html lang="ar" h={body(c.a[1])} /><Fig n={c.b || c.f} />{c.n && <Html className="note" h={fmt(c.n[1])} />}</> : <><Html className="enq" lang="en" h={fmt(c.q[0], 1)} /><Html className="arq" lang="ar" h={fmt(c.q[1])} /><Fig n={c.f} /></>}</div>
          <span style={{ textAlign: 'center', color: '#4a5480', fontSize: 14 }}>{back ? 'اضغط عشان ترجع للسؤال' : 'فكّر في الإجابة، وبعدها اضغط عشان تقلبه'}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 12 }}>
          <button className="btn gh" disabled={!back || busy} onClick={() => rate(false)} style={{ flexDirection: 'column', gap: 0, minHeight: 68, padding: 8 }}>لسه بتعلمها<span style={{ fontSize: 13, fontWeight: 400 }}>{pts(p1)}</span></button>
          <button className="btn" disabled={!back || busy} onClick={() => rate(true)} style={{ flexDirection: 'column', gap: 0, minHeight: 68, padding: 8 }}>حفظتها<span style={{ fontSize: 13, fontWeight: 400 }}>{written ? <>{pts(p2)} بعد المقالي</> : <>{pts(p2)} بعد الكويز</>}</span></button></div>
        {!ids && <div className="row sp"><button className="btn gh" disabled={!put.length || busy} onClick={() => pass(-1)}>الكارت اللي قبله</button><button className="btn gh" disabled={left.length < 2 || busy} onClick={() => pass(1)}>الكارت اللي بعده</button></div>}
      </> : <div className="card col" style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}><h2>{pile === 'new' ? 'مفيش كروت جديدة هنا' : pile === 'learn' ? 'مفيش كروت لسه بتتعلمها' : 'مفيش كروت محفوظة تانية'}</h2><p className="mut">{pile === 'new' ? 'راجع اللي لسه بتتعلمه، أو غيّر الموضوع.' : 'ارجع للكروت الجديدة.'}</p></div>}
      <div className="row sp wrap"><p className="mut">{written ? <>مستنية سؤال مقالي: {pts(w.pts)}</> : <>مستنية الكويز: {pts(w.pts)}</>}</p>{written ? !ids && !inStep && since > 0 && <button onClick={() => setSince(EVERY)} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>سؤال مقالي دلوقتي</button> : w.n > 0 && <button disabled={busy} onClick={start} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>ابدأ الكويز دلوقتي</button>}{c && <Flag k="card" id={c.id} />}</div>
    </>}
  </div>;
}

export const Tables = ({ t, open }) => t ? <details open={open}><summary>الجداول اللي السؤال بيتكلم عنها</summary><div className="tbls">{Object.entries(t).map(([n, x]) => <div key={n}><strong>{n}</strong><table><thead><tr>{x.c.map(c => <th key={c} style={{ textDecoration: x.pk.includes(c) ? 'underline' : 'none' }}>{c}</th>)}</tr></thead><tbody>{x.r.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v === null ? <em className="mut">NULL</em> : v}</td>)}</tr>)}</tbody></table></div>)}</div></details> : null;

// a false statement comes with its correction on the first line
const Why = ({ q, why }) => { const [fix, ...ar] = why.split('\n'); return q.tf && ar.length ? <><div className="mut">التصحيح:</div><Html className="fix" lang="en" h={fmt(fix, 1)} /><Html h={fmt(ar.join(' '))} /></> : <Html h={fmt(why)} />; };

export function Question({ q, data, res, pick, busy, choice, on, next, cta, chips, timed, still }) {
  const box = useRef(null); useEffect(() => { if (res && !still) box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [res]);
  useEffect(() => { if (still) return; const k = e => { if (e.target.closest('input,select')) return; const i = 'abcd'.indexOf(e.key.toLowerCase()) >= 0 ? 'abcd'.indexOf(e.key.toLowerCase()) : '1234'.indexOf(e.key); if (!res && !busy && i >= 0 && i < q.o.length && e.key.length === 1) pick(i); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  return <>
    <div className="row wrap"><span className="chip" style={{ background: 'var(--pri)', color: 'var(--onpri)' }}>{LEVEL[q.m]}</span><span className="chip">{data.extra.topics[q.t]}</span><Out on={isOut(data.sub, q.t)} />{q.tf && <span className="chip">صح وغلط</span>}{chips}{(!timed || res) && <Flag k="q" id={q.id} />}</div>
    <Html className="q" lang="en" h={fmt(q.q, 1)} />{q.code && <pre className="code">{q.code}</pre>}
    <Tables t={data.extra.tables?.[q.db]} open={timed || innerWidth > 820} />
    <div className={q.tf ? 'tf' : 'col'} style={{ gap: 10 }}>{q.o.map((o, i) => <button key={i} className={`opt ${res ? (i === res.right ? 'good' : i === choice ? 'bad' : '') : i === choice ? 'sel' : ''}`} disabled={!!res || busy} onClick={() => pick(i)}>{!q.tf && <strong>{'ABCD'[i]}</strong>}<Html as="span" style={{ flex: 1 }} h={fmt(o, 1)} />{res && (i === res.right || i === choice) && <span style={{ fontWeight: 600, fontSize: 14, direction: 'rtl' }}>{i !== res.right ? 'إجابتك' : q.tf ? 'الإجابة' : 'صح'}</span>}</button>)}</div>
    {res && <div ref={box} className="card row sp wrap came" aria-live={still ? undefined : 'polite'} style={{ scrollMarginBottom: 80 }}><div style={{ flex: '1 1 280px' }}><h3>{q.tf && /^(صح|غلط)/.test(on) ? `إجابتك ${on}` : on}</h3>{res.why && <Why q={q} why={res.why} />}</div>{next && <button className="btn" autoFocus onClick={next}>{cta}</button>}</div>}
  </>;
}

export function Quiz({ app }) {
  const { data, me, go, act, setMe, addPts } = app, [z, setZ] = useState(me.quiz), first = z ? z.items.findIndex(i => i.choice === null) : -1, [at, setAt] = useState(() => { const w = recall('quiz.at'); return w && w.id === z?.id ? w.at : Math.max(first, 0); }), [busy, setBusy] = useState(false), [choice, setChoice] = useState(-1);
  useEffect(() => { if (z) keep('quiz.at', { id: z.id, at }); }, [at]);
  const qs = useMemo(() => new Map(data.all.map(q => [q.id, q])), [data]);
  const night = app.night && !app.night.end && !app.night.off, home = night ? 'night' : 'flash';
  useEffect(() => { if (!z) go(home); }, []);
  if (!z) return null;
  if (z.items.some(i => !qs.has(i.q))) return <div className="card col" style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}><h2>نزلت أسئلة جديدة</h2><p>حدّث الصفحة عشان تكمّل الكويز. إجاباتك محفوظة.</p><button className="btn" onClick={() => location.reload()}>حدّث الصفحة</button></div>;
  const over = at >= z.items.length, it = z.items[at], q = it && qs.get(it.q), got = z.items.reduce((n, i) => n + i.pts, 0), right = z.items.filter(i => i.ok).length, slip = z.items.some(i => i.choice !== null && !i.ok && !qs.get(i.q)?.tf);
  const pick = i => { setChoice(i); act(async () => {
    const r = await rpc('answer_quiz', { p_quiz: z.id, p_pos: it.pos, p_choice: i }), items = z.items.map(x => x === it ? { ...x, choice: i, ok: r.ok, right: r.right, why: r.why, pts: r.pts } : x), done = items.every(x => x.choice !== null); app.missed(it.q, r);
    setZ({ ...z, items }); addPts(r.pts);
    setMe(m => ({ ...m, total: r.total, waiting: r.waiting, quiz: done ? null : { ...z, items }, due: without(m.due, it.q), redo: without(m.redo || {}, it.q), fix: wait(r.ok && ready(m.fix?.[it.q]) ? without(m.fix, it.q) : m.fix, it.q, r.ok, m.qs[it.q] === undefined), qs: { ...m.qs, [it.q]: r.ok ? 1 : 0 }, cards: r.back ? { ...m.cards, [r.back]: 0 } : m.cards }));
  }, setBusy).then(ok => { if (!ok) setChoice(-1); }); };
  const next = () => { setChoice(-1); setAt(at + 1); scrollTo(0, 0); };
  return <div style={{ maxWidth: 760, width: '100%', margin: '0 auto' }} className="col">
    <div className="row sp wrap"><Back go={goBack(app)}>كويز الكروت</Back><span className="mut">{over ? '' : `سؤال ${at + 1} من ${z.items.length}`}</span></div>
    {over ? <div className="card col" style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}><div className="ruq en" style={{ fontSize: 72, fontWeight: 700, color: 'var(--red)', lineHeight: 1.2 }}>{right}/{z.items.length}</div><h1>{got ? `اتثبتلك ${pts(got)}` : 'المرة الجاية أحسن'}</h1><p>{right === z.items.length ? 'كله صح. كمّل كده.' : !slip ? 'راجع تصحيح الجمل اللي غلطت فيها.' : 'الكروت اللي غلطت فيها رجعت لخانة "لسه بتعلمها" عشان تراجعها.'}</p><div className="row wrap" style={{ justifyContent: 'center' }}>{night ? <button className="btn" onClick={() => go('night')}>كمّل المراجعة</button> : app.step && full(app.step) ? <button className="btn" onClick={app.advance}>الخطوة الجاية</button> : <button className="btn" onClick={() => go('flash', '', app.topic)}>{app.step || app.topic ? 'كمّل الكروت' : '10 كروت كمان'}</button>}<button className="btn gh" onClick={() => goBack(app)()}>{isPart(app.topic) ? 'ارجع للموضوع' : 'ارجع للمادة'}</button></div></div>
      : <Asked key={it.pos} app={app} q={q} wrong={it.choice !== null && !it.ok} video next={next} cta={at + 1 < z.items.length ? 'السؤال اللي بعده' : 'شوف النتيجة'}><Question q={q} data={data} busy={busy} choice={it.choice ?? choice} res={it.choice !== null ? it : null} pick={pick} next={next} on={it.ok ? `صح، +${it.pts}` : q.tf ? 'غلط' : 'غلط، والكارت رجعلك تراجعه'} cta={at + 1 < z.items.length ? 'السؤال اللي بعده' : 'شوف النتيجة'} /></Asked>}
    {over && <RateList list={z.items.map(i => qs.get(i.q))} />}
  </div>;
}

// when the points of a mistake can be taken: 10 minutes after it, once a question
const wait = (fix, id, ok, isNew) => ok ? fix : isNew || fix?.[id] !== undefined ? { ...fix, [id]: Date.now() + 600000 } : fix, ready = t => t !== undefined && t <= Date.now();
const without = (o, k) => { const { [k]: _, ...x } = o; return x; };
// what a question pays now, and what changes for the student after an answer to it
export const worthOf = (me, q) => { const fresh = me.qs[q.id] === undefined, back = me.due[q.id], all = q.tf ? (q.m === 1 ? 4 : 2) : q.m === 1 ? 10 : 6, at = me.fix?.[q.id], fixed = !fresh && ready(at), soon = !fresh && at !== undefined && !fixed; return { fresh, fixed, soon, worth: fresh ? all : fixed ? all / 2 : back !== undefined ? (q.tf ? [2, 4, 7] : [4, 8, 15])[back] : 0 }; };
export const answered = (m, q, r) => ({ ...m, total: r.total, due: without(m.due, q.id), redo: without(m.redo || {}, q.id), fix: wait(r.ok && m.qs[q.id] !== undefined && ready(m.fix?.[q.id]) ? without(m.fix, q.id) : m.fix, q.id, r.ok, m.qs[q.id] === undefined), qs: { ...m.qs, [q.id]: r.ok ? 1 : 0 } });
export const Mcq = ({ app }) => <Bank app={app} kind="mcq" list0={app.data.qs} title="أسئلة MCQ" />;
export const TrueFalse = ({ app }) => <Bank app={app} kind="tf" list0={app.data.tf} title="صح وغلط" />;
// questions to do again, of both kinds
export const Again = ({ app }) => <Bank app={app} kind="again" list0={app.data.all} title="أسئلة للمراجعة" />;
// the class's 10 hardest questions, in the order the server gave them. They are fixed when the page opens
export const Hard = ({ app }) => { const [list, setList] = useState(null), [bad, setBad] = useState(''), load = () => { setBad(''); rpc('hardest', { p_subject: app.sub }).then(l => setList(l.map(x => app.data.all.find(q => q.id === x.id)).filter(Boolean))).catch(e => setBad(failText(e))); }; useEffect(load, []); return list ? <Bank app={app} kind="hard" list0={list} title="أصعب 10 أسئلة" /> : <Wait bad={bad} again={load} />; };
// the weakest topics, chosen by the readiness card: app.topic is a list here
export const Weak = ({ app }) => { const [list] = useState(() => inTurn(app.data.all, [].concat(app.topic || []))); return <Bank app={{ ...app, topic: '' }} kind="weak" list0={list} title="أضعف مواضيعك" />; };
// ids: the questions of an exam-night step. from: how many of them are done
export function Bank({ app, kind, list0, title, ids, from = 0, onAt, onEnd }) {
  const { data, me, go, act, setMe, addPts } = app, k = v => !ids && `${kind}.${v}`, [here] = useState(() => recall(k('q'))), used = useRef(false), [pool, setPool] = useKept(k('pool'), () => app.want || (kind === 'weak' && !list0.some(q => me.qs[q.id] === undefined) ? 'wrong' : (app.first ? me.qs[app.first] === undefined ? 'new' : 'all' : '') || (kind !== 'again' ? 'new' : app.step?.k === 'wrong' ? 'wrong' : app.step?.k !== 'due' && Object.keys(me.redo || {}).length ? 'redo' : 'due'))), [topic, setTopic] = useKept(k('topic'), app.topic || 'all'), [list, setList] = useState([]), [at, setAt] = useState(0), [res, setRes] = useState(null), [choice, setChoice] = useState(-1), [busy, setBusy] = useState(false), [run, setRun] = useKept(k('run'), { n: 0, ok: 0, pts: 0 }), [round, setRound] = useState(0);
  const inTopic = lead(list0.filter(scope(data, topic).has), app.first), of = k => inTopic.filter(q => k === 'all' || (k === 'redo' ? me.redo?.[q.id] !== undefined : k === 'due' ? me.due[q.id] !== undefined : k === 'new' ? me.qs[q.id] === undefined : me.qs[q.id] === 0));
  useEffect(() => { if (ids) { setList(ids.map(id => list0.find(q => q.id === id)).filter(Boolean)); setAt(from); return; } const l = of(pool), out = pool === 'wrong' ? [...l.filter(q => ready(me.fix?.[q.id])), ...l.filter(q => !ready(me.fix?.[q.id]))] : l; let i = 0, shown = null;
    // the first list after a refresh opens on the same question, with its answer if it had one
    if (here && !used.current) { const p = inTopic.findIndex(q => q.id === here.id), after = () => out.findIndex(q => inTopic.indexOf(q) > p); if (here.res && p >= 0 && !out.some(q => q.id === here.id)) out.splice(after() < 0 ? out.length : after(), 0, inTopic[p]); i = out.findIndex(q => q.id === here.id); if (i < 0) i = Math.max(0, after()); else if (here.res) shown = here; }
    used.current = true; setList(out); setAt(i); setRes(shown?.res || null); setChoice(shown ? shown.choice : -1); }, [pool, topic, round]);   // the list stays still while answering
  const q = list[at], { fresh, soon, worth } = q ? worthOf(me, q) : {};
  useEffect(() => { if (q) keep(k('q'), { id: q.id, res, choice }); }, [q?.id, res]);
  const pick = i => { setChoice(i); act(async () => {
    const r = await rpc('answer_question', { p_q: q.id, p_choice: i }); setRes({ ...r, worth, soon, redo: me.redo?.[q.id] !== undefined }); addPts(r.pts); setRun(x => ({ n: x.n + 1, ok: x.ok + r.ok, pts: x.pts + r.pts }));
    setMe(m => answered(m, q, r)); app.missed(q.id, r); if (ids) onAt(at + 1); else if (pool === 'wrong' || pool === 'due') app.did(pool); else if (pool === 'redo') app.did('wrong'); else if (fresh) app.did(q.tf ? 'tf' : 'mcq');
  }, setBusy).then(ok => { if (!ok) setChoice(-1); }); };
  const end = !ids && !isPart(topic) && app.step && STEP[app.step.k].page === kind && full(app.step);
  const move = d => { if (ids) { if (at + d >= list.length) return onEnd(); onAt(at + d); } let i = at + d; if (!ids && pool === 'new' && d > 0) while (list[i] && me.qs[list[i].id] !== undefined) i++;   /* answered as a question like another one */ setAt(i); setRes(null); setChoice(-1); scrollTo(0, 0); };
  const left = !ids && !q && pool === 'wrong' && canRetry(app.sub) ? of('wrong').length : 0;   // still wrong at the end of the list
  const next = end ? app.advance : () => move(1), cta = end || ids && at + 1 >= list.length ? 'الخطوة الجاية' : 'السؤال اللي بعده';
  return <div style={{ maxWidth: 760, width: '100%', margin: '0 auto' }} className="col">
    <div className="row sp wrap">{ids ? <strong>{title}</strong> : <Back go={goBack(app)}>{title}{isPart(app.topic) && <>: <bdi className="en">{scope(data, app.topic).title[0]}</bdi></>}</Back>}<span className="mut">{ids && !run.n ? `سؤال ${at + 1} من ${list.length}` : run.n ? `${run.ok} صح من ${run.n}، ${pts(run.pts)}` : `اتحل ${num(list0.filter(q => me.qs[q.id] !== undefined).length)} من ${num(list0.length)}`}</span></div>
    {!ids && !app.hello && kind !== 'hard' && <div className="row wrap"><div style={{ flex: '1 1 300px', ...(kind === 'again' && { flexWrap: 'wrap' }) }} className="seg">{[['redo', 'ثبّت معلوماتك'], ['new', 'جديدة'], ['due', 'رجعت النهارده'], ['wrong', 'غلطت فيها'], ['all', 'الكل']].filter(([k]) => kind === 'again' ? k === 'redo' || k === 'due' || k === 'wrong' : k !== 'redo').map(([k, n]) => <button key={k} aria-pressed={pool === k} onClick={() => setPool(k)}>{n} ({num(of(k).length)})</button>)}</div><Pick label="الموضوع" v={topic} set={setTopic} items={topicItems(list0, data, app.topic)} /></div>}
    {!ids && pool === 'redo' && <p className="mut">دي أسئلة غلطت فيها ورجعتلك. حلها صح تخرج من هنا، ولو غلطت ترجعلك بعد 3 أيام.</p>}
    {(ids ? kind === 'fix' : pool === 'wrong') && q && <p className="mut">كل غلطة تصلحها بنص نقط السؤال، مرة واحدة، وبعد 10 دقايق على الأقل من ما غلطت فيه.</p>}
    {q ? <><Asked key={q.id} app={app} q={q} wrong={res && !res.ok} next={next} cta={cta} explain={kind !== 'mini'} video><Question q={q} data={data} busy={busy} res={res} choice={choice} pick={pick} next={next} on={!res ? '' : res.redo ? (!res.ok ? 'غلط، وهيرجعلك بعد 3 أيام' : res.pts ? `صح، ثبتت +${res.pts}` : 'صح، ثبتت') : res.ok ? (res.pts ? `صح، +${res.pts}` : res.soon ? 'صح، ونقطه هتاخدها لما يرجعلك بكرة' : 'صح') : 'غلط'} cta={cta} chips={<span className="chip">{(res || { worth }).worth ? pts((res || { worth }).worth) : (res || { soon }).soon ? 'نقطه بعد 10 دقايق من الغلطة' : 'اتحل قبل كده، من غير نقط'}</span>} /></Asked>
      <div className="row sp">{at > 0 ? <button onClick={() => move(-1)} style={{ minHeight: 44, color: 'var(--mut)' }}>السؤال اللي قبله</button> : <span />}{!res && <button onClick={() => move(1)} style={{ minHeight: 44, color: 'var(--mut)' }}>عدّيه دلوقتي</button>}</div></>
      : ids ? list.length > 0 && <div className="card col" style={{ alignItems: 'center', padding: '36px 20px' }}><h2>خلصت أسئلة الخطوة دي</h2><button className="btn" onClick={onEnd}>الخطوة الجاية</button></div> : left > 0 ? <div className="card col" style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}><h2>وصلت لآخر الأسئلة</h2><p>لسه فاضل <strong>{num(left)}</strong> ماظبطتهاش.</p><div className="row wrap" style={{ justifyContent: 'center' }}><button className="btn" onClick={() => { setRound(round + 1); scrollTo(0, 0); }}>عيدهم تاني</button><button className="btn gh" onClick={goBack(app)}>{isPart(app.topic) ? 'ارجع للموضوع' : 'ارجع للمادة'}</button></div></div>
      : <div className="card col" style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}><h2>{pool === 'wrong' ? 'مفيش أسئلة غلطت فيها' : pool === 'redo' ? 'مفيش أسئلة راجعة دلوقتي' : 'خلصت الأسئلة دي'}</h2><p className="mut">اختار خانة أو موضوع تاني.</p></div>}
  </div>;
}

// the clock on the page: a new value only when the second changes, so the page is not drawn again ten times a second
export const tick = (until, was) => { const now = Date.now(); return Math.ceil((until - was) / 1000) === Math.ceil((until - now) / 1000) ? was : now; };
// the server keeps the clock; the bar here only shows it
export function Game({ app }) {
  const { data, go, act, sub, setMe, addPts } = app, [span, setSpan] = useState('day'), [b, setB] = useState(null), [g, setG] = useState(null), [it, setIt] = useState(null), [res, setRes] = useState(null), [choice, setChoice] = useState(-1), [end, setEnd] = useState(null), [sum, setSum] = useState({ pts: 0, hits: 0 }), [busy, setBusy] = useState(false), [now, setNow] = useState(0), played = useRef([]);
  const qs = useMemo(() => new Map(data.all.map(q => [q.id, q])), [data]), sent = useRef(false), playing = it && !end;
  useEffect(() => { let on = true; if (!playing) rpc('game_board', { p_subject: sub, p_span: span }).then(x => on && setB(x)).catch(() => on && setB({ rows: [], bad: 1 })); return () => { on = false; }; }, [span, end, !playing]);
  const next = id => act(async () => {
    const r = await rpc('next_game', { p_game: id }); setRes(null); setChoice(-1); sent.current = false; scrollTo(0, 0);
    if (r.end) { setEnd(r.end); if (r.end.paid) { addPts(r.end.paid); setMe(m => ({ ...m, total: m.total + r.end.paid })); } } else { played.current.push(r.q); setNow(Date.now()); setIt({ ...r, until: Date.now() + r.left * 1000 }); }
  }, setBusy);
  const start = () => act(async () => { const x = await rpc('start_game', { p_subject: sub }); setG(x.id); setEnd(null); setSum({ pts: 0, hits: 0 }); played.current = []; await next(x.id); }, setBusy);
  const pick = i => { if (sent.current) return; sent.current = true; setChoice(i); act(async () => { const r = await rpc('answer_game', { p_game: g, p_pos: it.pos, p_choice: i }); setRes(r); if (!r.ok) setMe(m => ({ ...m, qs: { [it.q]: 0, ...m.qs } })); setSum(s => ({ pts: s.pts + r.pts, hits: s.hits + (r.ok ? 1 : 0) })); }, setBusy).then(ok => { if (!ok) sent.current = false; }); };
  const left = it ? Math.max(0, (it.until - now) / 1000) : 0;
  useEffect(() => { if (!playing || res) return; const i = setInterval(() => { setNow(v => tick(it.until, v)); if (Date.now() >= it.until) pick(-1); }, 100); return () => clearInterval(i); }, [playing, res, it]);
  if (playing) return <div style={{ maxWidth: 760, width: '100%', margin: '0 auto' }} className="col">
    <div className="row sp"><strong>سؤال {it.pos} من 10</strong><span>{sum.hits} صح، <strong>{pts(sum.pts)}</strong></span></div>
    <div className="row" style={{ gap: 12 }}><Drain key={it.pos} left={it.left} of={20} low={left < 5} held={!!res} /><strong role="timer" style={{ width: 34, textAlign: 'center', fontSize: 22, lineHeight: 1 }}>{Math.ceil(left)}</strong></div>
    <Question key={it.pos} q={qs.get(it.q)} data={data} timed busy={busy} res={res} choice={choice} pick={pick} next={() => next(g)} on={!res ? '' : res.ok ? `صح في ${res.secs} ث، +${res.pts}` : choice < 0 ? 'الوقت خلص' : 'غلط'} cta={it.pos < 10 ? 'السؤال اللي بعده' : 'شوف النتيجة'} />
  </div>;
  return <div style={{ maxWidth: 760, width: '100%', margin: '0 auto' }} className="col">
    <Back go={go}><span className="en">{app.name}</span></Back>
    {end ? <section className="card col" style={{ alignItems: 'center', textAlign: 'center', padding: '32px 20px' }}><div className="ruq en" style={{ fontSize: 72, fontWeight: 700, color: 'var(--pri)', lineHeight: 1.2 }}>{end.score}</div><h1>{end.hits} صح من 10</h1><p>{end.paid ? `اتضافلك ${pts(end.paid)}.` : end.hits >= 6 ? 'الأسئلة دي أخدت نقطها قبل كده.' : 'النقط بتتثبت من 6 إجابات صح. جرّب تاني.'}</p><button className="btn" disabled={busy} onClick={start}>العب تاني</button></section>
      : <section className="board col" style={{ padding: '28px 26px', gap: 12 }}><h1 className="ruq" style={{ fontSize: 44 }}>الأسرع</h1><p style={{ fontSize: 17 }}>10 أسئلة، وكل سؤال 20 ثانية. الإجابة الصح بتبدأ من 15 نقطة وتنزل مع الوقت لحد 3.</p><p>لازم 6 صح على الأقل عشان النقط تتثبت، وكل سؤال نقطه بتتحسب مرة واحدة. لو خرجت في النص الجولة بتخلص.</p><button className="btn" disabled={busy} onClick={start} style={{ background: 'var(--hb)', color: 'var(--onhb)', alignSelf: 'flex-start' }}>ابدأ الجولة</button></section>}
    {end && <RateList list={played.current.map(id => qs.get(id)).filter(Boolean)} />}
    <section className="card row" style={{ gap: 16 }}><span aria-hidden="true" style={{ fontSize: 34, lineHeight: 1 }}>🎁</span><div><h2>الجوائز قريبًا</h2><p className="mut">هنعلن عنها هنا.</p></div></section>
    <section className="card col"><div className="row sp wrap"><h2>أسرع الجولات</h2><div className="seg">{[['day', 'النهارده'], ['week', 'الأسبوع'], ['all', 'الكل']].map(([k, n]) => <button key={k} aria-pressed={span === k} onClick={() => setSpan(k)}>{n}</button>)}</div></div>
      {!b ? <Wait /> : b.bad ? <p className="mut">{failText()}</p> : b.rows.length ? <div>{b.rows.map(p => <Row key={p.r} p={p} see={app.see} />)}{b.me?.r > 10 && <p className="mut" style={{ paddingTop: 12 }}>ترتيبك {b.me.r} بـ {pts(b.me.pts)}.</p>}</div> : <p className="mut">لسه محدش كمّل جولة بـ 6 صح. ابدأ انت.</p>}</section>
  </div>;
}
