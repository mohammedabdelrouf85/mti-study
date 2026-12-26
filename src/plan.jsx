import { useState } from 'react';
import { Icon, num } from './ui.jsx';
import { unread } from './read.js';

// The steps of a study session, in the order that they are done. Each one opens its page and counts only what was really done there.
export const STEP = {
  lesson: { page: 'lessons', name: 'الشرح', how: 'ابدأ بالفهم: السلايد وترجمته وشرحه في نقط. هتكمّل من آخر سلايد وقفت عنده.', unit: 'سلايد' },
  due: { page: 'again', name: 'أسئلة رجعت في معادها', how: 'حليتها قبل كده ورجعتلك عشان تثبت، ونقطها بتزيد كل مرة.', unit: 'سؤال', opts: [10, 20, 40, 100] },
  learn: { page: 'flash', name: 'راجع كروت لسه بتتعلمها', how: 'ابدأ باللي كان صعب عليك المرة اللي فاتت.', unit: 'كارت', opts: [10, 20, 40] },
  cards: { page: 'flash', name: 'فلاش كاردز جديدة', how: 'جاوب في دماغك الأول وبعدين اقلب الكارت. بعد كل 10 كروت كويز يثبّتهم.', unit: 'كارت', opts: [10, 20, 40, 60, 100] },
  mcq: { page: 'mcq', name: 'أسئلة MCQ', how: 'حل من غير ما تبص على الكروت، واقرا الشرح حتى لو جاوبت صح.', unit: 'سؤال', opts: [10, 20, 50, 100] },
  tf: { page: 'tf', name: 'صح وغلط', how: 'لو الجملة غلط، صححها في دماغك قبل ما تشوف التصحيح.', unit: 'سؤال', opts: [10, 20, 50, 100] },
  wrong: { page: 'again', name: 'راجع غلطاتك', how: 'حل تاني الأسئلة اللي غلطت فيها، وليك نص نقطها.', unit: 'سؤال', opts: [10, 20, 40] },
  essay: { page: 'essay', name: 'مقالي بالكاميرا', how: 'حل في ورقة وصوّرها، وشوف ناقصك إيه.', unit: 'سؤال', opts: [1, 2, 3] },
  exam: { page: 'exams', name: 'امتحان شامل', how: 'لما تكون ذاكرت معظم المادة. الوقت شغال وعلى قد أسئلته.', unit: 'امتحان', opts: [1] },
};
const START = { lesson: 10, due: 10, learn: 10, cards: 10, mcq: 10, tf: 10, wrong: 10, essay: 1, exam: 0 };
// slides count only where the explanation is open to this student
export const count = (k, { me, data }) => k === 'lesson' ? (data.lessons?.list || []).reduce((a, l) => a + unread(me, l), 0) : k === 'due' ? Object.keys(me.due).length : k === 'learn' ? data.cards.filter(c => me.cards[c.id] === 0).length : k === 'cards' ? data.cards.filter(c => me.cards[c.id] === undefined).length : k === 'mcq' ? data.qs.filter(q => me.qs[q.id] === undefined).length : k === 'tf' ? data.tf.filter(q => me.qs[q.id] === undefined).length : k === 'wrong' ? data.all.filter(q => me.qs[q.id] === 0).length : 99;
export const full = s => s.done >= s.n;
// the next step that still has something in it, or -1
export const nextStep = (p, app, from = p.i + 1) => p.steps.findIndex((s, i) => i >= from && !full(s) && count(s.k, app) > 0);
const Num = ({ children, on }) => <span className="en" aria-hidden="true" style={{ width: 34, height: 34, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center', fontWeight: 700, background: on ? 'var(--pri)' : 'var(--soft)', color: on ? 'var(--onpri)' : 'var(--ink)' }}>{children}</span>;

export function Plan({ app, days }) {
  const { plan, setPlan, runPlan } = app, kinds = Object.keys(STEP).filter(k => k !== 'lesson' && k !== 'due' && k !== 'learn' && k !== 'cards' && k !== 'mcq' && k !== 'tf' || count(k, app) > 0);
  // the explanation goes up by 10 to the last slide of the subject, the other steps have their own short lists
  const opts = k => { const c = k === 'wrong' ? 99 : count(k, app), all = k === 'lesson' ? Array.from({ length: Math.ceil(c / 10) }, (_, i) => 10 * (i + 1)) : STEP[k].opts, o = all.filter(x => x <= c); return [0, ...o, ...(c < all.at(-1) && !o.includes(c) ? [c] : [])]; };
  const [n, setN] = useState(() => Object.fromEntries(kinds.map(k => [k, opts(k).filter(x => x <= START[k]).at(-1)]))), any = kinds.some(k => n[k]), first = kinds.find(k => n[k]);
  const left = count('cards', app), qs = count('mcq', app) + count('tf', app), day = x => Math.ceil(x / days);
  if (plan) { const now = plan.end ? -1 : plan.i; return <section className="card col" style={{ borderColor: 'var(--pri)' }}><div><h2>{plan.end ? 'خلصت خطتك. عاش!' : 'خطتك شغالة'}</h2></div>
    <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{plan.steps.map((s, i) => <li key={s.k} className="row line"><Num on={i === now || full(s)}>{full(s) ? '✓' : i + 1}</Num><strong style={{ flex: 1, fontWeight: 600 }}>{STEP[s.k].name}</strong><span className="mut">{full(s) ? `${num(s.n)} ${STEP[s.k].unit}` : `${num(s.done)} من ${num(s.n)}`}</span></li>)}</ol>
    <div className="row wrap">{!plan.end && <button className="btn" onClick={() => runPlan(plan, plan.i)}>كمّل من مكانك</button>}<button className={`btn ${plan.end ? '' : 'gh'}`} onClick={() => setPlan(null)}>خطة جديدة</button></div></section>; }
  return <section className="card col" style={{ borderColor: 'var(--pri)' }}>
    <div><h2>تبدأ منين؟</h2><p>اختار العدد ودوس ابدأ، وهتدخل خطوة ورا خطوة بالترتيب ده. الأهم والمتوقع بييجي الأول.</p>{days > 0 && left + qs > 0 && <p className="mut">{days > 1 ? `فاضل ${days} ${days > 10 ? 'يوم' : days === 2 ? 'يومين' : 'أيام'} على الامتحان. `.replace('2 يومين', 'يومين') : 'الامتحان قرب جدًا. '}عشان تلحق المادة كلها محتاج {num(day(left))} كارت و{num(day(qs))} سؤال في اليوم.</p>}</div>
    <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{kinds.map((k, i) => <li key={k} className="row line wrap" style={{ alignItems: 'flex-start', gap: '10px 14px' }}><Num on={n[k] > 0}>{i + 1}</Num><div style={{ flex: '1 1 220px' }}><strong style={{ fontWeight: 600 }}>{STEP[k].name}</strong><p className="mut">{STEP[k].how}</p></div>
      <div className="row" role="group" aria-label={`عدد: ${STEP[k].name}`} style={{ gap: 6, flexWrap: 'wrap' }}>{opts(k).map(x => <button key={x} aria-pressed={n[k] === x} aria-label={x ? `${x} ${STEP[k].unit}` : 'من غير'} onClick={() => setN({ ...n, [k]: x })} style={{ minWidth: 48, minHeight: 44, padding: '4px 10px', textAlign: 'center', borderRadius: 9, fontWeight: 600, border: `1.5px solid ${n[k] === x ? 'var(--pri)' : 'var(--line)'}`, background: n[k] === x ? 'var(--pri)' : 'transparent', color: n[k] === x ? 'var(--onpri)' : 'var(--ink)' }}>{x || 'لأ'}</button>)}</div></li>)}</ol>
    <button className="btn" disabled={!any} onClick={() => { const p = { i: 0, steps: kinds.filter(k => n[k]).map(k => ({ k, n: n[k], done: 0 })) }; runPlan(p, 0); }} style={{ alignSelf: 'flex-start', minWidth: 220 }}>{any ? `ابدأ بـ ${num(n[first])} ${STEP[first].unit}` : 'اختار حاجة واحدة على الأقل'}</button>
  </section>;
}

// stays on top of the study pages while a plan runs
export function PlanBar({ app, page }) {
  const { plan, me, runPlan, advance, setPlan } = app; if (!plan || plan.end) return null;
  const s = plan.steps[plan.i], T = STEP[s.k], here = page === T.page || page === 'quiz' && T.page === 'flash', quiz = T.page === 'flash' && (me.waiting.n >= 10 || !!me.quiz), ok = full(s) || count(s.k, app) === 0 && !(['mcq', 'tf', 'again'].includes(T.page) && s.done), j = nextStep(plan, app);
  return <div className="card row wrap" role="status" style={{ maxWidth: 820, width: '100%', margin: '0 auto', padding: '10px 16px', gap: '8px 14px', borderColor: 'var(--pri)' }}>
    <div style={{ flex: '1 1 210px' }}><div className="row sp" style={{ gap: 8 }}><strong style={{ fontWeight: 600 }}>خطوة {plan.i + 1} من {plan.steps.length}: {T.name}</strong><span className="mut" style={{ whiteSpace: 'nowrap', flex: 'none' }}>{num(Math.min(s.done, s.n))} من {num(s.n)}</span></div><span className="meter" style={{ display: 'block', marginTop: 6 }}><i style={{ '--p': Math.min(100, 100 * s.done / s.n) }} /></span></div>
    {!here ? <button className="btn" onClick={() => runPlan(plan, plan.i)}>ارجع للخطة</button> : ok ? quiz ? <span className="mut">خلّص الكويز وبعدها الخطوة الجاية</span> : <button className="btn" onClick={advance}>{j < 0 ? 'خلصت الخطة' : `اللي بعدها: ${STEP[plan.steps[j].k].name}`}</button>
      : <button onClick={advance} style={{ minHeight: 44, color: 'var(--mut)', fontSize: 14, whiteSpace: 'nowrap', flex: 'none' }}>عدّي الخطوة</button>}
    {!here && <button aria-label="اقفل الخطة" onClick={() => setPlan(null)} style={{ width: 44, height: 44, display: 'grid', placeItems: 'center' }}><Icon n="x" /></button>}
  </div>;
}
