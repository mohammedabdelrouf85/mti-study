// Subjects that show their written questions only (asked by Raouf, 2026-12-30). Nothing is deleted: cards, questions, answers, plans and exam-night
// maps all stay as they are. To bring everything back, take the subject out of this list. Nothing else changes with it.
export const ONLY_ESSAY = ['fin'];
export const onlyEssay = sub => ONLY_ESSAY.includes(sub);
// what still opens there: the subject itself, its written questions, and what a student may already be in the middle of
// (an open exam closes the written questions until it is handed in, and a challenge has another student waiting in it)
const STAY = ['subject', 'essay', 'exams', 'duel'];
export const inside = (sub, page, study) => onlyEssay(sub) && study.includes(page) && !STAY.includes(page) ? 'essay' : page;
