import { useState } from 'react';
import { Icon, num, Sure } from './ui.jsx';
import { EN } from './lang.js';
import { unread } from './read.js';
import { ExamNote, isOut } from './scope.jsx';
import { carried } from './carry.js';
import { ROUNDS, SHORT, cost, round, LIMITS, clamp } from './timer.jsx';
import PlanSurvey from './survey.jsx';
import { noMcq, shutStep } from './only.js';
import { CHAPTERS, cardEssay, written, isDone } from './chapters.js';
import { useRoad, wantOld, setOld, filmMins, Newer } from './films.jsx';

// The steps of a study session, in the order that they are done. Each one opens its page and counts only what was really done there.
export const STEP = {
  lesson: { page: 'lessons', name: 'الشرح', how: 'ابدأ بالفهم: السلايد وترجمته وشرحه في نقط. هتكمّل من آخر سلايد وقفت عنده.', unit: 'سلايد' },
  film: { page: 'films', name: 'الفيديوهات', how: '', unit: 'فيديو' },   // ids: which ones. Only in a plan that goes chapter by chapter
  due: { page: 'again', name: 'أسئلة رجعت في معادها', how: 'حليتها قبل كده ورجعتلك عشان تثبت، ونقطها بتزيد كل مرة.', unit: 'سؤال', opts: [10, 20, 40, 100] },
  learn: { page: 'flash', name: 'راجع كروت لسه بتتعلمها', how: 'ابدأ باللي كان صعب عليك المرة اللي فاتت.', unit: 'كارت', opts: [10, 20, 40] },
  cards: { page: 'flash', name: 'فلاش كاردز جديدة', how: 'جاوب في دماغك الأول وبعدين اقلب الكارت. بعد كل 10 كروت كويز يثبّتهم.', unit: 'كارت', opts: [10, 20, 40, 60, 100] },
  mcq: { page: 'mcq', name: 'أسئلة MCQ', how: 'حل من غير ما تبص على الكروت، واقرا الشرح حتى لو جاوبت صح.', unit: 'سؤال', opts: [10, 20, 50, 100] },
  tf: { page: 'tf', name: 'صح وغلط', how: 'لو الجملة غلط، صححها في دماغك قبل ما تشوف التصحيح.', unit: 'سؤال', opts: [10, 20, 50, 100] },
  wrong: { page: 'again', name: 'راجع غلطاتك', how: 'حل تاني الأسئلة اللي غلطت فيها، وليك نص نقطها.', unit: 'سؤال', opts: [10, 20, 40] },
  essay: { page: 'essay', name: 'مقالي بالكاميرا', how: 'حل في ورقة وصوّرها، وشوف ناقصك إيه.', unit: 'سؤال', opts: [1, 2, 3] },
  exam: { page: 'exams', name: 'امتحان شامل', how: 'لما تكون ذاكرت معظم المادة. الوقت شغال وعلى قد أسئلته.', unit: 'امتحان', opts: [1] },
};
const mins = x => Math.ceil(x - 1e-6), minutes = x => x === 1 ? 'دقيقة' : x === 2 ? 'دقيقتين' : `${x} ${x < 11 ? 'دقايق' : 'دقيقة'}`;
const mode = () => { try { const v = localStorage.getItem('pomo-mode'); return v === 'c' ? 'c' : ROUNDS[+v] ? +v : 0; } catch { return 0; } };
const own = () => { let x = {}; try { x = JSON.parse(localStorage.getItem('pomo-own') || '{}') || {}; } catch { /* the usual numbers */ } return { len: clamp('len', x.len || 30), rest: clamp('rest', x.rest || 5), n: clamp('n', x.n || 2) }; };
// one of the student's own numbers: minus, the number (which can be typed), plus. What is typed counts when the box is left
function Stepper({ name, v, k, by, set }) {
  const [text, setText] = useState(null), put = x => { setText(null); set(clamp(k, x)); };
  const side = (to, label, sign) => <button type="button" aria-label={label} disabled={clamp(k, to) === v} onClick={() => put(to)} style={{ width: 44, height: 44, flex: 'none', display: 'grid', placeItems: 'center', padding: 0, borderRadius: '50%', background: 'var(--soft)', fontSize: 22, opacity: clamp(k, to) === v ? .35 : 1 }}>{sign}</button>;
  return <div className="row sp wrap" style={{ gap: 8 }}><span>{name}</span><span className="row" dir="ltr" style={{ gap: 6 }}>
    {side(v % by ? Math.floor(v / by) * by : v - by, `قلّل: ${name}`, '−')}
    <input type="number" inputMode="numeric" className="en" aria-label={name} min={LIMITS[k][0]} max={LIMITS[k][1]} value={text ?? v} onChange={e => setText(e.target.value)} onBlur={() => text !== null && put(text)} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} onFocus={e => e.target.select()} style={{ width: 68, minHeight: 44, textAlign: 'center', font: 'inherit', fontWeight: 700, color: 'var(--ink)', background: 'var(--bg)', border: '1.5px solid var(--line)', borderRadius: 10 }} />
    {side(Math.floor(v / by) * by + by, `زوّد: ${name}`, '+')}</span></div>;
}
// the subjects whose exam is still to come lean on the written questions (asked by Raouf, 2026-12-30): more to pick from, more picked from the start, and
// also some inside a timed round (share: the most of its study time). Finance most of all: there they come right after the explanation.
// Up to 24 are marked in a day for the subject whose exam is next, and 8 for the others together (supabase/migrations/0094)
const WRITE = { opts: [1, 2, 3, 5, 8], start: 2, share: .4 };
const WRITTEN = { essay: { opts: [1, 3, 5, 10, 15, 20], start: 5, share: .7, name: 'أسئلة المقالي', how: 'ركّز هنا، الامتحان مقالي. اكتب إجابتك أو صوّر ورقتك، وشوف ناقصك إيه.' } };
const MORE = { fin: WRITTEN, money: WRITTEN, cost: { essay: WRITE }, prog: { essay: WRITE } };
const EARLY = { fin: ['lesson', 'essay'], money: ['lesson', 'essay'] }, order = sub => [...new Set([...(EARLY[sub] || []), ...Object.keys(STEP)])].filter(k => k !== 'film'), called = (sub, k) => MORE[sub]?.[k]?.name || STEP[k].name;
// a step of a chapter carries it as t
const label = ({ sub, data }, s) => s.t ? `${called(sub, s.k)}: ${data.extra.topics[s.t] || ''}` : called(sub, s.k);
// how many cards of a chapter are taken: half of it is never less than 20, where the chapter has them
const PART = { half: n => Math.max(20, Math.ceil(n / 2)), all: n => n };
const START = { lesson: 10, due: 10, learn: 10, cards: 10, mcq: 10, tf: 10, wrong: 10, essay: 1, exam: 0 };
// slides count only where the explanation is open to this student
// new things, and the ones still being learned or got wrong, are counted only from what the exam covers
// t: only from this chapter
export const count = (k, { me, data }, t) => { const inside = l => l.filter(x => !isOut(data.sub, x.t) && (!t || x.t === t)); return shutStep(data.sub, k) ? 0 : k === 'lesson' ? (data.lessons?.list || []).filter(l => !isOut(data.sub, l.topic)).reduce((a, l) => a + unread(me, l), 0) : k === 'due' ? Object.keys(me.due).length : k === 'learn' ? inside(data.cards).filter(c => me.cards[c.id] === 0).length : k === 'cards' ? inside(data.cards).filter(c => me.cards[c.id] === undefined).length : k === 'mcq' ? inside(data.qs).filter(q => me.qs[q.id] === undefined).length : k === 'tf' ? inside(data.tf).filter(q => me.qs[q.id] === undefined).length : k === 'wrong' ? inside(data.all).filter(q => me.qs[q.id] === 0).length : 99; };
export const full = s => s.done >= s.n;
// the running plan of a subject, kept on the device and on the account. A closed one is kept as {gone}, so it closes everywhere
const plans = carried({
  fn: 'plan_sync', valid: x => !!(x.gone || x.steps?.[x.i] && x.steps.every(s => STEP[s.k])), moves: x => [x.gone, x.i, x.end, x.steps],
  // a plan from before it was saved on the account: of two, the one that got further stays, and any later move beats both
  legacy: x => 1 + x.i * 1e5 + x.steps.reduce((a, s) => a + s.done, 0) + (x.end ? 1e7 : 0),
  show: x => x.gone ? null : x,
});
export const usePlan = plans.useCarried, sendPlan = plans.send;
// a plan made before some of its steps were closed: they stay in it, but it goes on from the next open one
export const openPlan = (p, sub) => { if (!p || p.end || !p.steps.some(s => shutStep(sub, s.k))) return p; if (p.steps.every(s => shutStep(sub, s.k))) return null; if (!shutStep(sub, p.steps[p.i].k)) return p; const i = p.steps.findIndex((s, i) => i > p.i && !shutStep(sub, s.k)); return i < 0 ? { ...p, end: true } : { ...p, i }; };
// the next step that still has something in it, or -1
export const nextStep = (p, app, from = p.i + 1) => p.steps.findIndex((s, i) => i >= from && !full(s) && count(s.k, app, s.t) > 0);
const Num = ({ children, on }) => <span className="en" aria-hidden="true" style={{ width: 34, height: 34, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center', fontWeight: 700, background: on ? 'var(--pri)' : 'var(--soft)', color: on ? 'var(--onpri)' : 'var(--ink)' }}>{children}</span>;

export function Plan({ app, days, second }) {
  const { plan, setPlan, runPlan } = app, kinds = order(app.sub).filter(k => !shutStep(app.sub, k)).filter(k => k !== 'lesson' && k !== 'due' && k !== 'learn' && k !== 'cards' && k !== 'mcq' && k !== 'tf' || count(k, app) > 0);
  // the explanation goes up by 10 to the last slide of the subject, the other steps have their own short lists. With a timer only what fits in its study time
  const [pick, setPick] = useState(mode), [mine, setMine] = useState(own);
  const time = (p, o = mine) => p === 'c' ? o.len * o.n : p;   // all the study minutes of the timer
  const len = time(pick), opts = (k, m = len) => {
    const c = k === 'wrong' ? 99 : count(k, app), usualList = k === 'lesson' ? Array.from({ length: Math.ceil(c / 10) }, (_, i) => 10 * (i + 1)) : MORE[app.sub]?.[k]?.opts || STEP[k].opts;
    const all = !m ? usualList : pick === 'c' ? [...new Set([...SHORT[k], ...usualList])].sort((a, b) => a - b) : SHORT[k], o = all.filter(x => x <= c), list = [0, ...o, ...(c < all.at(-1) && !o.includes(c) ? [c] : [])];
    return m ? list.filter(x => x * cost(k, app.sub) <= m + 1e-6) : list;
  };
  const usual = m => Object.fromEntries(kinds.map(k => [k, m ? opts(k, m).filter(x => x * cost(k, app.sub) <= m * (MORE[app.sub]?.[k]?.share || 0)).at(-1) || 0 : opts(k, 0).filter(x => x <= (MORE[app.sub]?.[k]?.start || START[k])).at(-1)]));
  const sum = x => kinds.reduce((a, k) => a + (x[k] || 0) * cost(k, app.sub), 0);
  const [n, setN] = useState(() => usual(len)), any = kinds.some(k => n[k]), first = kinds.find(k => n[k]);
  const used = sum(n), fits = (k, x) => !len || used - (n[k] || 0) * cost(k, app.sub) + x * cost(k, app.sub) <= len + 1e-6;
  const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };
  const pickLen = p => { setPick(p); setN(usual(time(p))); keep('pomo-mode', p); };
  // a shorter time than what is already picked clears the picks, a longer one keeps them
  const change = (k, v) => { const o = { ...mine, [k]: v }; setMine(o); keep('pomo-own', JSON.stringify(o)); if (sum(n) > time('c', o) + 1e-6) setN(usual(time('c', o))); };
  const left = count('cards', app), qs = count('mcq', app) + count('tf', app), day = x => Math.ceil(x / days);
  if (plan) { const now = plan.end ? -1 : plan.i; return <><section className="card col" style={{ borderColor: 'var(--pri)' }}><div><h2>{plan.end ? 'خلصت خطتك. عاش!' : 'خطتك شغالة'}</h2></div>
    <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{plan.steps.filter(s => !shutStep(app.sub, s.k)).map((s, i) => <li key={s.k + (s.t || '')} className="row line"><Num on={s === plan.steps[now] || full(s)}>{full(s) ? '✓' : i + 1}</Num><strong style={{ flex: 1, fontWeight: 600 }}>{label(app, s)}</strong><span className="mut">{full(s) ? `${num(s.n)} ${STEP[s.k].unit}` : `${num(s.done)} من ${num(s.n)}`}</span></li>)}</ol>
    <div className="row wrap">{!plan.end && <button className="btn" onClick={() => runPlan(plan, plan.i)}>كمّل من مكانك</button>}{plan.end ? <button className="btn" onClick={() => setPlan(null)}>خطة جديدة</button> : <Sure ask="متأكد؟ دوس تاني" on={() => setPlan(null)}>خطة جديدة</Sure>}</div>
    {!plan.end && CHAPTERS[app.sub] && !EN && !plan.steps.some(s => s.k === 'film') && <Newer sub={app.sub}>الخطة الجديدة بتبدأ كل شابتر بفيديوهاته. لو عملتها، اللي ذاكرته محفوظ.</Newer>}</section>
    {plan.end && plan.steps.some(s => s.done > 0) && <PlanSurvey key={app.sub} app={app} />}</>; }
  const timer = <><strong style={{ fontWeight: 600 }}>تايمر المذاكرة (بومودورو)</strong>
      <div className="seg" role="group" aria-label="تايمر المذاكرة" style={{ flexWrap: 'wrap' }}>{[[0, 'من غير تايمر'], [25, '25 دقيقة + 5 راحة'], [45, '45 دقيقة + 15 راحة'], ['c', 'على مزاجك']].map(([m, name]) => <button key={m} aria-pressed={pick === m} onClick={() => pickLen(m)}>{name}</button>)}</div>
      {pick === 'c' && <div className="col" style={{ gap: 8, maxWidth: 360 }}><Stepper name="دقايق المذاكرة" k="len" by={5} v={mine.len} set={v => change('len', v)} /><Stepper name="دقايق البريك" k="rest" by={5} v={mine.rest} set={v => change('rest', v)} /><Stepper name="عدد البريكات" k="n" by={1} v={mine.n} set={v => change('n', v)} />
        <p className="mut">كل جولة {mine.len} دقيقة مذاكرة وبعدها {mine.rest} دقيقة بريك. عدد الجولات: {mine.n}.</p></div>}</>;
  const start = steps => { if (pick === 'c') app.setTimer(round(mine.len, app.sub, mine.rest, mine.n)); else if (pick) app.setTimer(round(pick, app.sub)); runPlan({ i: 0, steps }, 0); };
  if (CHAPTERS[app.sub]) return <ByChapter app={app} timer={timer} start={start} pick={pick === 'c' ? mine.len : pick} />;
  return <section className="card col" style={{ borderColor: 'var(--pri)' }}>
    <ExamNote sub={app.sub}>الخطة بتختار من الشباتر دي بس.</ExamNote>
    <div><h2>{second ? 'أو اعمل خطة مذاكرة' : 'تبدأ منين؟'}</h2><p>اختار العدد ودوس ابدأ، وهتدخل خطوة ورا خطوة بالترتيب ده. الأهم والمتوقع بييجي الأول.</p>{days > 0 && left + qs > 0 && <p className="mut">{days > 1 ? `فاضل ${days} ${days > 10 ? 'يوم' : days === 2 ? 'يومين' : 'أيام'} على الامتحان. `.replace('2 يومين', 'يومين') : 'الامتحان قرب جدًا. '}عشان تلحق المادة كلها محتاج {num(day(left))} {noMcq(app.sub) ? 'كارت في اليوم.' : <>كارت و{num(day(qs))} سؤال في اليوم.</>}</p>}</div>
    <div className="col" style={{ gap: 8 }}>{timer}
      {len > 0 && <><p className="mut">ولما الجولة تبدأ، زرار فوكس مود في التايمر بيخفي الإشعارات والأونلاين لحد ما وقت المذاكرة يخلص.</p><p className="mut">اختار اللي يكفي الجولة. اللي مايدخلش في الوقت الفاضل مش هتقدر تختاره.</p><p role="status">اخترت حوالي <strong>{minutes(mins(used))}</strong> من {len}، وفاضل <strong>{minutes(len - mins(used))}</strong>.</p><span className="meter" style={{ display: 'block' }}><i style={{ '--p': Math.min(100, 100 * used / len) }} /></span></>}
    </div>
    <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{kinds.map((k, i) => <li key={k} className="row line wrap" style={{ alignItems: 'flex-start', gap: '10px 14px' }}><Num on={n[k] > 0}>{i + 1}</Num><div style={{ flex: '1 1 220px' }}><strong style={{ fontWeight: 600 }}>{called(app.sub, k)}</strong><p className="mut">{MORE[app.sub]?.[k]?.how || STEP[k].how}</p>{len > 0 && <p className="mut">{n[k] ? `حوالي ${minutes(mins(n[k] * cost(k, app.sub)))}` : opts(k).length < 2 && count(k, app) > 0 ? 'أطول من الجولة دي' : ''}</p>}</div>
      <div className="row" role="group" aria-label={`عدد: ${called(app.sub, k)}`} style={{ gap: 6, flexWrap: 'wrap' }}>{opts(k).map(x => <button key={x} disabled={!fits(k, x)} aria-pressed={n[k] === x} aria-label={x ? `${x} ${STEP[k].unit}` : 'من غير'} onClick={() => setN({ ...n, [k]: x })} style={{ opacity: fits(k, x) ? 1 : .35, minWidth: 48, minHeight: 44, padding: '4px 10px', textAlign: 'center', borderRadius: 9, fontWeight: 600, border: `1.5px solid ${n[k] === x ? 'var(--pri)' : 'var(--line)'}`, background: n[k] === x ? 'var(--pri)' : 'transparent', color: n[k] === x ? 'var(--onpri)' : 'var(--ink)' }}>{x || 'لأ'}</button>)}</div></li>)}</ol>
    <button className="btn" disabled={!any} onClick={() => start(kinds.filter(k => n[k]).map(k => ({ k, n: n[k], done: 0 })))} style={{ alignSelf: 'flex-start', minWidth: 220 }}>{any ? pick ? `ابدأ الجولة: ${pick === 'c' ? mine.len : pick} دقيقة` : `ابدأ بـ ${num(n[first])} ${STEP[first].unit}` : 'اختار حاجة واحدة على الأقل'}</button>
  </section>;
}

// the plan of a subject that goes chapter by chapter: the films of a chapter (since later that day), cards of a chapter, written questions on it, then the next one (asked by Raouf, 2026-12-30)
function ByChapter({ app, timer, start, pick }) {
  const { plan, more } = CHAPTERS[app.sub], { data } = app, all = [...plan, ...more], slides = count('lesson', app), road = useRoad(app.sub);
  const [cards, setCards] = useState('half'), [essays, setEssays] = useState(3), [lesson0, setLesson] = useState(null), [on, setOn] = useState(plan), [film, putFilm] = useState(() => wantOld() ? 'old' : 'new');
  // the slides start only where there are no films (the English site): the films explain first
  const films = !!road?.length, lesson = lesson0 ?? (films ? 0 : Math.min(10, slides)), setFilm = v => { putFilm(v); if (v) setOld(v === 'old'); }, filmsOf = t => film ? (road || []).filter(x => x.t === t && !isDone(x)) : [];   // like the cards: only what is not done yet
  // new cards first. A chapter without new ones goes over the cards that are still being learned
  const cardsOf = t => { const k = count('cards', app, t) ? 'cards' : 'learn', left = count(k, app, t), want = PART[cards]?.(data.cards.filter(c => c.t === t).length) ?? cards; return { k, t, n: Math.min(want, left), done: 0 }; };
  const of = t => [{ k: 'film', t, ids: filmsOf(t).map(x => x.id), n: filmsOf(t).length, done: 0 }, cardsOf(t), { k: 'essay', t, n: Math.min(essays, written(app.sub, t)), done: 0 }].filter(s => s.n), road1 = all.filter(t => on.includes(t)).flatMap(of), lead = road1[0]?.k === 'film' ? 1 : 0;
  // slides that were asked for come after the first films
  const steps = [...road1.slice(0, lead), ...(lesson ? [{ k: 'lesson', n: lesson, done: 0 }] : []), ...road1.slice(lead)];
  const sum = steps.reduce((a, s) => a + (s.k === 'film' ? filmMins(filmsOf(s.t), film === 'old') : s.n * cost(s.k, app.sub)), 0), asks = steps.filter(s => s.k === 'essay').reduce((a, s) => a + s.n, 0), hours = Math.floor(sum / 60), rest = Math.round(sum % 60);
  const Row = ({ name, v, set, items }) => <div className="row wrap line" style={{ gap: '8px 14px' }}><strong style={{ flex: '1 1 180px', fontWeight: 600 }}>{name}</strong><div className="row wrap" role="group" aria-label={name} style={{ gap: 6 }}>{items.map(([x, n]) => <button key={x} aria-pressed={v === x} onClick={() => set(x)} style={{ minWidth: 48, minHeight: 44, padding: '4px 12px', textAlign: 'center', borderRadius: 9, fontWeight: 600, border: `1.5px solid ${v === x ? 'var(--pri)' : 'var(--line)'}`, background: v === x ? 'var(--pri)' : 'transparent', color: v === x ? 'var(--onpri)' : 'var(--ink)' }}>{n}</button>)}</div></div>;
  const chap = t => { const s = of(t), c = s.find(x => x.k === 'cards' || x.k === 'learn')?.n, v = s.find(x => x.k === 'film')?.n, e = s.find(x => x.k === 'essay')?.n, yes = on.includes(t); return <button key={t} className="row line" role="checkbox" aria-checked={yes} onClick={() => setOn(yes ? on.filter(x => x !== t) : [...on, t])} style={{ width: '100%', gap: 14 }}><Num on={yes}>{yes ? '✓' : ''}</Num><span style={{ flex: 1, opacity: yes ? 1 : .65 }}><strong style={{ display: 'block', fontWeight: 600 }}><bdi className="en">{data.extra.topics[t]}</bdi></strong><span className="mut">{v ? `${num(v)} فيديو` : ''}{v && (c || e) ? ' + ' : ''}{c ? `${num(c)} كارت` : ''}{c && e ? ' + ' : ''}{e ? `${num(e)} مقالي` : ''}{!c && !e && !v ? 'خلصت كروته' : ''}</span></span></button>; };
  return <section className="card col" style={{ borderColor: 'var(--pri)' }}>
    <div><h2>خطة شابتر شابتر</h2><p>{films ? 'فيديوهات الشابتر الأول، وبعدها كروته، وبعدها أسئلة مقالي عليه، وبعدها الشابتر اللي بعده. غيّر الأعداد زي ما تحب.' : 'كروت من الشابتر، وبعدها أسئلة مقالي عليه، وبعدها الشابتر اللي بعده. غيّر الأعداد زي ما تحب.'}</p></div>
    <div>
      {films && <Row name="فيديوهات كل شابتر" v={film} set={setFilm} items={[['new', 'الشرح بالتفصيل'], ['old', 'النسخة القصيرة'], ['', 'لأ']]} />}
      {films && film === 'new' && road.some(x => !x.now) && <p className="mut">المسألة اللي لسه مالهاش شرح بالتفصيل بتيجي بالنسخة القصيرة.</p>}
      {slides > 0 && <Row name={films ? 'سلايدات شرح بعد أول فيديوهات' : 'سلايدات شرح في الأول'} v={lesson} set={setLesson} items={[[0, 'لأ'], ...[10, 20, 40].filter(x => x < slides).map(x => [x, x]), ...(slides <= 40 ? [[slides, slides]] : [])]} />}
      <Row name="كروت من كل شابتر" v={cards} set={setCards} items={[[10, 10], [20, 20], ['half', 'نص الشابتر'], ['all', 'كله']]} />
      <Row name="مقالي بعد كروت كل شابتر" v={essays} set={setEssays} items={[[0, 'لأ'], [1, 1], [2, 2], [3, 3], [5, 5]]} />
    </div>
    <div>{plan.map(chap)}</div>
    <details><summary>باقي المنهج (مش في ملف المراجعة)</summary>{more.map(chap)}</details>
    <div className="col" style={{ gap: 8 }}>{timer}</div>
    {steps.length > 0 && <p role="status">الخطة كلها حوالي <strong>{hours ? `${hours} س ${rest} د` : minutes(Math.max(1, rest))}</strong>. تقدر تقف وتكمّل من مكانك.</p>}
    {asks > 24 && <p className="mut">التصحيح 24 إجابة في اليوم، فالباقي هيستنى بكرة.</p>}
    <button className="btn" disabled={!steps.length || !road} onClick={() => start(steps)} style={{ alignSelf: 'flex-start', minWidth: 220 }}>{!steps.length ? 'اختار حاجة واحدة على الأقل' : pick ? `ابدأ الجولة: ${pick} دقيقة` : `ابدأ بـ ${num(steps[0].n)} ${STEP[steps[0].k].unit}`}</button>
  </section>;
}

// stays on top of the study pages while a plan runs
export function PlanBar({ app, page }) {
  const { plan, me, runPlan, advance, setPlan } = app; if (!plan || plan.end) return null;
  const steps = plan.steps.filter(x => !shutStep(app.sub, x.k)), s = plan.steps[plan.i], T = STEP[s.k], here = page === T.page || page === 'quiz' && T.page === 'flash', quiz = T.page === 'flash' && !cardEssay(app.sub) && (me.waiting.n >= 10 || !!me.quiz), ok = full(s) || count(s.k, app, s.t) === 0 && !(['mcq', 'tf', 'again'].includes(T.page) && s.done), j = nextStep(plan, app);
  return <div className="card row wrap" role="status" style={{ maxWidth: 820, width: '100%', margin: '0 auto', padding: '10px 16px', gap: '8px 14px', borderColor: 'var(--pri)' }}>
    <div style={{ flex: '1 1 210px' }}><div className="row sp" style={{ gap: 8 }}><strong style={{ fontWeight: 600 }}>خطوة {steps.indexOf(s) + 1} من {steps.length}: {label(app, s)}</strong><span className="mut" style={{ whiteSpace: 'nowrap', flex: 'none' }}>{num(Math.min(s.done, s.n))} من {num(s.n)}</span></div><span className="meter" style={{ display: 'block', marginTop: 6 }}><i style={{ '--p': Math.min(100, 100 * s.done / s.n) }} /></span></div>
    {!here ? <button className="btn" onClick={() => runPlan(plan, plan.i)}>ارجع للخطة</button> : ok ? quiz ? <span className="mut">خلّص الكويز وبعدها الخطوة الجاية</span> : <button className="btn" onClick={advance}>{j < 0 ? 'خلصت الخطة' : `اللي بعدها: ${label(app, plan.steps[j])}`}</button>
      : <button onClick={advance} style={{ minHeight: 44, color: 'var(--mut)', fontSize: 14, whiteSpace: 'nowrap', flex: 'none' }}>عدّي الخطوة</button>}
    {!here && <button aria-label="اقفل الخطة" onClick={() => setPlan(null)} style={{ width: 44, height: 44, display: 'grid', placeItems: 'center' }}><Icon n="x" /></button>}
  </div>;
}
