// Subjects without MCQ and true/false (asked by Raouf, 2026-12-30: they will not come in the Finance final). The explanation comes first there, then the
// cards and the written questions. Nothing is deleted: questions, answers and points stay as they are. To bring everything back, take the subject out of
// this list. Nothing else changes with it. Money and Banking was here from 2026-12-31 to 2027-01-02, when Raouf asked for its MCQ and true/false back.
export const NO_MCQ = ['fin'];
// Subjects with a written exam: a written question after every 10 cards in place of the quiz, the plan chapter by chapter, and an exam-night map made of
// films, cards and written questions. The database has the same list (app.no_mcq, migration 0100): change both together
export const WRITTEN = ['fin', 'money'];
export const isWritten = sub => WRITTEN.includes(sub);
// Subjects whose page goes: exam-night review (shown with its opening time before it opens), study plan, then the cards with the explanation as the first one
// (asked by Raouf, 2026-12-30). To give a coming subject the same order, add it here.
export const NIGHT_FIRST = ['fin', 'money'];
// Subjects with the "done" buttons on the films and on the parts of the explanation (asked by Raouf, 2026-12-30). A coming subject is added when its turn starts
export const MARKS = ['fin', 'money'];
export const marks = sub => MARKS.includes(sub);
export const noMcq = sub => NO_MCQ.includes(sub);
// the pages that are closed there. The quiz after 10 cards is not one of them: the database gives no new cards before it.
// 'exams' stays reachable only for a paper that is already open (it locks the other questions), and 'duel' because another student is waiting in it
const SHUT = ['mcq', 'tf', 'again', 'weak', 'hard', 'game', 'tables'];
export const inside = (sub, page) => noMcq(sub) && SHUT.includes(page) ? 'subject' : page;
// the steps of a study plan that are only made of these questions
export const shutStep = (sub, k) => noMcq(sub) && ['due', 'mcq', 'tf', 'wrong', 'exam'].includes(k);
// The big topics from most to least important for the exam (asked by Raouf for Finance, 2026-12-30): the chapters of the final revision file first.
// The database can't keep an order of its own for them. A subject not here keeps the order it has
const TOPIC_ORDER = { fin: ['coc', 'lev', 'tvm', 'wc', 'cb', 'cf', 'ov', 'div', 'hyb'], money: ['ms', 'mc', 'cb', 'comm', 'em', 'debt', 'nat', 'dem', 'fin', 'egy'] };
export const topicList = (sub, topics) => { const o = TOPIC_ORDER[sub], at = t => { const i = o.indexOf(t); return i < 0 ? 99 : i; }, l = Object.entries(topics); return o ? l.sort((a, b) => at(a[0]) - at(b[0])) : l; };
