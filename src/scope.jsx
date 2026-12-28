// What the final of a subject covers, as the class was told. Nothing is hidden or deleted: what the exam covers comes first, and the rest carries a note.
// The server has the same list in app.exam_scope (speed game, challenges, hardest questions, readiness). The two change together.
export const EXAM = {
  isa: { only: ['uc', 'act', 'seq'], say: 'الامتحان في شابتر 3 و4 و5 بس: Use Case وActivity وSequence Diagram.',
    // the written questions of these chapters, by a short print of their English text
    essays: 'ih4l79 19q47q9 40mbv7 1iaepbs xttrgu amw00a y5r9bp et9bpt fiw64v 2utaqb 8ycftc jmvro8 1sfi3br vzh5n9 1ywblts 1b4vvud'.split(' ') },
};
export const isOut = (sub, t) => !!EXAM[sub] && !EXAM[sub].only.includes(t);
export const print = s => { let h = 5381; for (const c of s) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); };
export const essayOut = (sub, w) => !!EXAM[sub] && !EXAM[sub].essays.includes(print(w.q[0]));
// the same list, with what comes in the exam first. The order inside each half stays
export const aim = (sub, list, out = x => isOut(sub, x.t)) => EXAM[sub] ? [...list.filter(x => !out(x)), ...list.filter(out)] : list;

export const Out = ({ on }) => on ? <span className="chip out">مش في الامتحان</span> : null;
// on top of a page: what the exam covers
export const ExamNote = ({ sub, children }) => EXAM[sub] ? <div className="card col examnote" role="note" style={{ gap: 4 }}><strong>{EXAM[sub].say}</strong><p className="mut">{children || 'الجزء ده بييجي الأول في كل حاجة. الباقي لسه موجود، وعليه علامة «مش في الامتحان».'}</p></div> : null;
