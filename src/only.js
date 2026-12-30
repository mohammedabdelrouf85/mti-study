// Subjects without MCQ and true/false (asked by Raouf, 2026-12-30: they will not come in the Finance final). The explanation comes first there, then the
// cards and the written questions. Nothing is deleted: questions, answers and points stay as they are. To bring everything back, take the subject out of
// this list. Nothing else changes with it.
export const NO_MCQ = ['fin'];
// Subjects whose page goes: exam-night review (shown with its opening time before it opens), study plan, then the cards with the explanation as the first one
// (asked by Raouf, 2026-12-30). To give a coming subject the same order, add it here.
export const NIGHT_FIRST = ['fin'];
export const noMcq = sub => NO_MCQ.includes(sub);
// the pages that are closed there. The quiz after 10 cards is not one of them: the database gives no new cards before it.
// 'exams' stays reachable only for a paper that is already open (it locks the other questions), and 'duel' because another student is waiting in it
const SHUT = ['mcq', 'tf', 'again', 'weak', 'hard', 'game', 'tables'];
export const inside = (sub, page) => noMcq(sub) && SHUT.includes(page) ? 'subject' : page;
// the steps of a study plan that are only made of these questions
export const shutStep = (sub, k) => noMcq(sub) && ['due', 'mcq', 'tf', 'wrong', 'exam'].includes(k);
