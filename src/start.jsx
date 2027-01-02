// "ابدأ من هنا": one button at the top of a subject whose exam is still to come. It opens the student's next step, so nobody has to choose
// between the tiles first: the explanation, then the cards, then the questions. A student who was here before goes back to where they stopped.
// Nothing is moved or hidden for it.
import { count, STEP } from './plan.jsx';
import { isWritten } from './only.js';
import { read, unread, lastRead } from './read.js';
import { keep } from './spot.js';
import { num } from './ui.jsx';

// the page of each step, in order. A written exam goes on to the written questions, the others to the MCQ and true/false
const order = sub => isWritten(sub) ? ['lessons', 'flash', 'essay'] : ['lessons', 'flash', 'mcq', 'tf'];
const STEPS = ['lessons', 'flash', 'mcq', 'tf', 'essay'], key = (me, sub) => `last:${me.id}:${sub}`;
// the step that was opened last in a subject, kept on this device. On another device the progress of the account says where to go
export const visit = (me, sub, page) => { if (STEPS.includes(page)) try { localStorage.setItem(key(me, sub), page); } catch { /* private window */ } };
const visited = (me, sub) => { try { return localStorage.getItem(key(me, sub)); } catch { return null; } };

export function nextUp(app) {
  const { me, data, sub } = app, list = data.lessons?.list || [], answered = l => l.some(q => me.qs[q.id] !== undefined);
  const S = {
    lessons: { done: list.some(l => read(me, l) > 0), left: count('lesson', app), say: n => `الشرح: السلايد وترجمته وشرحه في نقط. فاضلك ${num(n)} سلايد.` },
    flash: { done: Object.keys(me.cards).length > 0, left: count('cards', app), say: n => `فلاش كاردز: فاضلك ${num(n)} كارت جديد.` },
    mcq: { done: answered(data.qs), left: count('mcq', app), say: n => `أسئلة MCQ: فاضلك ${num(n)} سؤال.` },
    tf: { done: answered(data.tf), left: count('tf', app), say: n => `صح وغلط: فاضلك ${num(n)} سؤال.` },
    essay: { done: false, left: 1, say: () => 'أسئلة المقالي: اكتب إجابتك أو صوّر ورقتك، وتتصحح من 10.' },
  }, steps = order(sub), last = visited(me, sub), started = !!last || steps.some(k => S[k].done) || answered(data.all);
  const at = steps.indexOf(last), from = at >= 0 ? at : Math.max(0, ...steps.map((k, i) => S[k].done ? i : 0));
  const k = steps.slice(from).find(k => S[k].left > 0) || steps.find(k => S[k].left > 0);
  if (k) return { started, to: k, line: S[k].say(S[k].left), lesson: k === 'lessons' && !isWritten(sub) ? (lastRead(me, list) || list.find(l => unread(me, l) > 0))?.id : null };
  // everything new is done: the mistakes, then the cards that are still being learned, then a full exam
  const wrong = count('wrong', app), slow = data.cards.find(c => me.cards[c.id] === 0);
  if (wrong) return { started, to: 'again', pile: 'wrong', line: `غلطاتك: ${num(wrong)} سؤال تحلهم تاني.` };
  if (slow) return { started, to: 'flash', one: slow.id, line: 'كروت لسه بتتعلمها: راجعها تاني.' };
  return { started, to: 'exams', line: 'امتحان شامل: خلصت الجديد، جرّب نفسك بالوقت.' };
}

export function StartHere({ app }) {
  const { plan, go, runPlan } = app, running = plan && !plan.end ? plan : null, n = running ? null : nextUp(app), again = running || n.started;
  const open = () => { if (running) return runPlan(running, running.i); go(n.to, n.pile || '', '', n.one || ''); if (n.lesson) keep('lesson.one', n.lesson); };
  return <section className="card row sp wrap" style={{ borderColor: 'var(--pri)', gap: '10px 16px' }}>
    <p style={{ flex: '1 1 240px' }}>{running ? `خطتك شغالة: ${STEP[running.steps[running.i].k].name}.` : n.line}</p>
    <button className="btn" onClick={open} style={{ flex: '1 1 200px', maxWidth: 320, minHeight: 56, fontSize: 19 }}>{again ? 'كمّل من هنا' : 'ابدأ من هنا'}</button>
  </section>;
}
