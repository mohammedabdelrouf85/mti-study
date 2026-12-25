import { useEffect, useMemo, useRef, useState } from 'react';
import { rpc } from './api.js';
import { Html, main, pts, failText } from './ui.jsx';
import { fmt, body } from './format.js';
import { Pic, Zoom } from './lessons.jsx';
import { Question, answered, worthOf } from './study.jsx';

// One question on the page at a time: a question like it takes the place of the one that was wrong. Without next it goes back to that one. Give it the question's id as key
export function Asked({ app, q, wrong, ask, next, cta, children }) {
  const [like, setLike] = useState(null);
  if (like) return <Alike app={app} q={q} ids={like} next={next} back={() => setLike(null)} cta={cta} />;
  return <>{children}{wrong && <WhyWrong app={app} q={q} ask={ask} like={setLike} />}</>;
}

// After a wrong answer: the slide that covers the question, then a question like it. The server gives both only for a question that was answered.
function WhyWrong({ app, q, ask, like }) {
  const [on, setOn] = useState(!ask), [w, setW] = useState(null), [bad, setBad] = useState(''), [zoom, setZoom] = useState(false);
  const load = () => { setBad(''); rpc('why_wrong', { p_q: q.id }).then(setW).catch(e => setBad(failText(e))); };
  useEffect(() => { if (on) load(); }, [on]);
  if (!on) return <button className="btn gh" onClick={() => setOn(true)} style={{ alignSelf: 'flex-start' }}>ليه غلط؟</button>;
  if (!w) return <div className="row sp wrap"><p className="mut" aria-live="polite">{bad || 'بنجيب الشرح...'}</p>{bad && <button className="btn gh" onClick={load}>جرّب تاني</button>}</div>;
  const p = w.page;
  return <>
    {p && <section className="card col" aria-label="شرح النقطة دي"><div><h2>{w.sure ? 'السلايد اللي بيشرح النقطة دي' : 'أقرب سلايد للنقطة دي'}</h2><p className="mut"><Html as="span" h={fmt(main(w.lesson.title))} /></p><p className="mut" dir="ltr" style={{ textAlign: 'right' }}>{p.t}</p></div>
      <div className="lesson" style={{ gap: 16 }}><button onClick={() => setZoom(true)} aria-label="كبّر السلايد" className="slide"><Pic p={p} /></button>
        <div className="col"><Html className="says" h={body(p.ex.map(x => '- ' + x))} />{p.tip.length > 0 && <div className="note"><strong>خد بالك في الامتحان</strong><Html h={body(p.tip)} /></div>}<details><summary>ترجمة السلايد</summary><Html className="tran" style={{ paddingTop: 10 }} h={body(p.tr)} /></details></div></div>
      {zoom && <Zoom p={p} close={() => setZoom(false)} />}</section>}
    {like && <button className="btn gh" onClick={() => like(w.alike)} style={{ alignSelf: 'flex-start' }}>جرّب سؤال شبهه</button>}
  </>;
}

// one question at a time, the closest first. Points are the same as in the question's own section
function Alike({ app, q, ids, next, back, cta }) {
  const { data, me, act, setMe, addPts } = app, [res, setRes] = useState(null), [choice, setChoice] = useState(-1), [busy, setBusy] = useState(false), [n, setN] = useState(0);
  const list = useMemo(() => { const by = new Map(data.all.map(x => [x.id, x])), l = ids.map(i => by.get(i)).filter(Boolean), open = new Set((me.quiz?.items || []).map(i => i.q)); return l.length ? l : data.all.filter(x => x.t === q.t && !x.tf === !q.tf && x.id !== q.id && me.qs[x.id] === undefined && !open.has(x.id)).slice(0, 6); }, []);
  const x = list[n], box = useRef(null), go = next || back, label = next ? cta : 'ارجع لسؤال الامتحان';
  useEffect(() => { if (next) scrollTo(0, 0); else box.current?.scrollIntoView({ block: 'start' }); }, [n]);
  if (!x) return <section ref={box} className="col" style={{ scrollMarginTop: 90 }}><p className="mut">مفيش أسئلة تانية شبهه دلوقتي.</p><button className="btn" onClick={go} style={{ alignSelf: 'flex-start' }}>{label}</button></section>;
  const { worth, fresh, fixed } = res || worthOf(me, x);
  const pick = i => { setChoice(i); act(async () => { const r = await rpc('answer_question', { p_q: x.id, p_choice: i }); setRes({ ...r, worth, fresh, fixed }); addPts(r.pts); setMe(m => answered(m, x, r)); app.missed(x.id, r); if (fresh) app.did(x.tf ? 'tf' : 'mcq'); }, setBusy).then(ok => { if (!ok) setChoice(-1); }); };
  return <section ref={box} className="col" aria-label="سؤال شبهه" style={{ gap: 14, scrollMarginTop: 90 }}><h2>سؤال شبهه</h2>
    <Question key={x.id} q={x} data={data} busy={busy} res={res} choice={choice} pick={pick} next={go} cta={label} on={!res ? '' : res.ok ? `صح، كده فهمتها${res.pts ? `. +${res.pts}` : ''}` : 'غلط'} chips={<span className="chip">{worth ? pts(worth) : 'اتحل قبل كده، من غير نقط'}</span>} />
    {!res && <button onClick={go} disabled={busy} style={{ minHeight: 44, color: 'var(--mut)', alignSelf: 'flex-end' }}>{next ? 'عدّيه دلوقتي' : label}</button>}
    {res && !res.ok && <WhyWrong key={x.id} app={app} q={x} like={n + 1 < list.length ? () => { setN(n + 1); setRes(null); setChoice(-1); } : null} />}</section>;
}
