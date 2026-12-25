import { useEffect, useMemo, useState } from 'react';
import { rpc } from './api.js';
import { Html, main, pts, num, failText } from './ui.jsx';
import { fmt, body } from './format.js';
import { Pic, Zoom } from './lessons.jsx';
import { Question, answered, worthOf } from './study.jsx';

// After a wrong answer: the slide that covers the question, then a question like it. The server gives both only for a question that was answered.
export function WhyWrong({ app, q, ask }) {
  const [on, setOn] = useState(!ask), [w, setW] = useState(null), [bad, setBad] = useState(''), [zoom, setZoom] = useState(false), [more, setMore] = useState(false);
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
    {more ? <Alike app={app} q={q} ids={w.alike} /> : <button className="btn gh" onClick={() => setMore(true)} style={{ alignSelf: 'flex-start' }}>جرّب سؤال شبهه</button>}
  </>;
}

// one question at a time, the closest first. Points are the same as in the question's own section
function Alike({ app, q, ids }) {
  const { data, me, act, setMe, addPts } = app, [res, setRes] = useState(null), [choice, setChoice] = useState(-1), [busy, setBusy] = useState(false), [n, setN] = useState(0);
  const list = useMemo(() => { const by = new Map(data.all.map(x => [x.id, x])), l = ids.map(i => by.get(i)).filter(Boolean), open = new Set((me.quiz?.items || []).map(i => i.q)); return l.length ? l : data.all.filter(x => x.t === q.t && !x.tf === !q.tf && x.id !== q.id && me.qs[x.id] === undefined && !open.has(x.id)).slice(0, 6); }, []);
  const x = list[n]; if (!x) return <p className="mut">مفيش أسئلة تانية شبهه دلوقتي.</p>;
  const { worth, fresh, fixed } = res || worthOf(me, x);
  const pick = i => { setChoice(i); act(async () => { const r = await rpc('answer_question', { p_q: x.id, p_choice: i }); setRes({ ...r, worth, fresh, fixed }); addPts(r.pts); setMe(m => answered(m, x, r)); app.missed(x.id, r); if (fresh) app.did(x.tf ? 'tf' : 'mcq'); }, setBusy).then(ok => { if (!ok) setChoice(-1); }); };
  return <section className="col" aria-label="سؤال شبهه" style={{ gap: 14, borderTop: '1px solid var(--line)', paddingTop: 18 }}><h2>سؤال شبهه</h2>
    <Question key={x.id} q={x} data={data} busy={busy} res={res} choice={choice} pick={pick} on={!res ? '' : res.ok ? `صح، كده فهمتها${res.pts ? `. +${res.pts}` : ''}` : 'غلط'} chips={<span className="chip">{worth ? pts(worth) : 'اتحل قبل كده، من غير نقط'}</span>} />
    {res && !res.ok && n + 1 < list.length && <button className="btn gh" onClick={() => { setN(n + 1); setRes(null); setChoice(-1); }} style={{ alignSelf: 'flex-start' }}>جرّب واحد كمان ({num(list.length - n - 1)})</button>}</section>;
}
