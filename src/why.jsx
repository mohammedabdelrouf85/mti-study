import { useEffect, useMemo, useRef, useState } from 'react';
import { rpc } from './api.js';
import { EN } from './lang.js';
import { Html, Icon, main, pts, failText } from './ui.jsx';
import { fmt, body } from './format.js';
import { Pic, Zoom } from './lessons.jsx';
import { Show } from './show.jsx';
import { Question, answered, worthOf } from './study.jsx';
import { Mood } from './mood.jsx';

// One question on the page at a time: a question like it takes the place of the one that was wrong. Without next it goes back to that one. Give it the question's id as key
// video: the explaining video beside the correction of a wrong answer, also where "مش فاهم؟" is not (quizzes)
export function Asked({ app, q, wrong, ask, next, cta, explain, video = explain, children }) {
  const [like, setLike] = useState(null);
  if (like) return <Alike app={app} q={q} ids={like} next={next} back={() => setLike(null)} cta={cta} explain={explain} video={video} />;
  return <>{children}{explain && !wrong && <Explain q={q} app={app} />}{wrong && <WhyWrong app={app} q={q} ask={ask} like={setLike} video={video} />}{explain && wrong && <AskAbout app={app} q={q} />}{explain && <Mood id={q.id} />}</>;
}

// After a wrong answer: the slide that covers the question, then a question like it. The server gives both only for a question that was answered.
function WhyWrong({ app, q, ask, like, video }) {
  const [on, setOn] = useState(!ask), [w, setW] = useState(null), [bad, setBad] = useState('');
  const load = () => { setBad(''); rpc('why_wrong', { p_q: q.id }).then(setW).catch(e => setBad(failText(e))); };
  useEffect(() => { if (on) load(); }, [on]);
  if (!on) return <button className="btn gh" onClick={() => setOn(true)} style={{ alignSelf: 'flex-start' }}>ليه غلط؟</button>;
  if (!w) return <div className="row sp wrap"><p className="mut" aria-live="polite">{bad || 'بنجيب الشرح...'}</p>{bad && <button className="btn gh" onClick={load}>جرّب تاني</button>}</div>;
  return <>
    {video && <Video w={w} />}
    {video && w.note && <Note note={w.note} />}
    {w.page && <SlideCard w={w} />}
    {like && <button className="btn gh" onClick={() => like(w.alike)} style={{ alignSelf: 'flex-start' }}>جرّب سؤال شبهه</button>}
  </>;
}

// the animated video of the question's slide, when it has one. It comes first, so it is seen without going down the page
const Video = ({ w }) => w.page ? <Show key={w.page.pic} id={w.page.pic} label={w.sure ? 'فيديو الشرح' : 'فيديو أقرب سلايد'} /> : null;

// the slide that covers a question, with its points
function SlideCard({ w }) {
  const p = w.page, [zoom, setZoom] = useState(false);
  return <section className="card col" aria-label="شرح النقطة دي"><div><h2>{w.sure ? 'السلايد اللي بيشرح النقطة دي' : 'أقرب سلايد للنقطة دي'}</h2><p className="mut"><Html as="span" h={fmt(main(w.lesson.title))} /></p><p className="mut" dir="ltr" style={{ textAlign: 'right' }}>{p.t}</p></div>
    <div className="lesson" style={{ gap: 16 }}><div className="col"><button onClick={() => setZoom(true)} aria-label="كبّر السلايد" className="slide"><Pic p={p} /></button></div>
      <div className="col"><Html className="says" h={body(p.ex.map(x => '- ' + x))} />{p.tip.length > 0 && <div className="note"><strong>خد بالك في الامتحان</strong><Html h={body(p.tip)} /></div>}<details><summary>ترجمة السلايد</summary><Html className="tran" style={{ paddingTop: 10 }} h={body(p.tr)} /></details></div></div>
    {zoom && <Zoom p={p} close={() => setZoom(false)} />}</section>;
}

// the written explanation of a question whose slide is missing or only near. Both languages come from the server
function Note({ note }) {
  return <section className="card col" aria-label="الشرح ببساطة"><h2>الشرح ببساطة</h2><Html className="says" h={body((EN ? note.en : note.ar).split('\n'))} /></section>;
}

// a question of the site goes with what the student asks. Only where "مش فاهم؟" is, so never in an exam, a quiz or a game
const AskAbout = ({ app, q }) => app.focus ? null : <button className="btn gh" onClick={() => app.askTo({ s: app.sub, q: { id: q.id, q: q.q, code: q.code, o: q.o, tf: q.tf } })} style={{ alignSelf: 'flex-start' }}><Icon n="help" />اسأل زميلك</button>;
// "مش فاهم؟" on a practice question, before or after answering. Never in an exam, a quiz or a game
export function Explain({ q, app }) {
  const [on, setOn] = useState(false), [w, setW] = useState(null), [bad, setBad] = useState('');
  const load = () => { setBad(''); rpc('explain', { p_q: q.id }).then(setW).catch(e => setBad(e.message === 'exam_open' ? 'عندك امتحان مفتوح. كمّله أو سلّمه الأول.' : e.message === 'not_answered' ? 'السؤال ده في كويز لسه ماخلصتوش.' : failText(e))); };
  const toggle = () => { if (!on && !w) load(); setOn(!on); };
  return <>
    <div className="row wrap"><button className="btn gh" aria-expanded={on} onClick={toggle}>{on ? 'اقفل الشرح' : 'مش فاهم؟'}</button><AskAbout app={app} q={q} /></div>
    {on && (!w ? <div className="row sp wrap"><p className="mut" aria-live="polite">{bad || 'بنجيب الشرح...'}</p>{bad && <button className="btn gh" onClick={load}>جرّب تاني</button>}</div>
      : <><Video w={w} />{w.note && <Note note={w.note} />}{w.page ? <SlideCard w={w} /> : !w.note && <p className="card mut" role="status">مفيش سلايد في ملفات الكورس بيشرح السؤال ده.</p>}</>)}
    {on && w && <WhyNot q={q} page={w.page} />}
  </>;
}

// optional: what was not clear. Only the admin sees it
const UNCLEAR = [['words', 'كلام السؤال'], ['english', 'الإنجليزي'], ['answer', 'ليه دي الإجابة'], ['slide', 'السلايد مش كفاية']];
function WhyNot({ q, page }) {
  const [why, setWhy] = useState(''), [bad, setBad] = useState('');
  const say = k => { setWhy(k); setBad(''); rpc('explain_why', { p_q: q.id, p_why: k }).catch(e => { setWhy(''); setBad(failText(e)); }); };
  return <div className="col" style={{ gap: 8 }}><p className="mut">لسه مش فاهم إيه؟ (اختياري)</p>
    <div className="row wrap" style={{ gap: 8 }} role="group" aria-label="إيه اللي مش مفهوم">{UNCLEAR.filter(([k]) => page || k !== 'slide').map(([k, n]) => <button key={k} className="tag" aria-pressed={why === k} onClick={() => say(k)}>{n}</button>)}</div>
    {(why || bad) && <p className="mut" role="status">{bad || 'وصل، شكرًا.'}</p>}</div>;
}

// one question at a time, the closest first. Points are the same as in the question's own section
function Alike({ app, q, ids, next, back, cta, explain, video }) {
  const { data, me, act, setMe, addPts } = app, [res, setRes] = useState(null), [choice, setChoice] = useState(-1), [busy, setBusy] = useState(false), [n, setN] = useState(0);
  const list = useMemo(() => { const by = new Map(data.all.map(x => [x.id, x])), l = ids.map(i => by.get(i)).filter(Boolean), open = new Set((me.quiz?.items || []).map(i => i.q)); return l.length ? l : data.all.filter(x => x.t === q.t && !x.tf === !q.tf && x.id !== q.id && me.qs[x.id] === undefined && !open.has(x.id)).slice(0, 6); }, []);
  const x = list[n], box = useRef(null), go = next || back, label = next ? cta : 'ارجع لسؤال الامتحان';
  useEffect(() => { if (next) scrollTo(0, 0); else box.current?.scrollIntoView({ block: 'start' }); }, [n]);
  if (!x) return <section ref={box} className="col" style={{ scrollMarginTop: 90 }}><p className="mut">مفيش أسئلة تانية شبهه دلوقتي.</p><button className="btn" onClick={go} style={{ alignSelf: 'flex-start' }}>{label}</button></section>;
  const { worth, fresh, fixed } = res || worthOf(me, x);
  const pick = i => { setChoice(i); act(async () => { const r = await rpc('answer_question', { p_q: x.id, p_choice: i }); setRes({ ...r, worth, fresh, fixed }); addPts(r.pts); setMe(m => answered(m, x, r)); app.missed(x.id, r); if (fresh) app.did(x.tf ? 'tf' : 'mcq'); }, setBusy).then(ok => { if (!ok) setChoice(-1); }); };
  return <section ref={box} className="col" aria-label="سؤال شبهه" style={{ gap: 14, scrollMarginTop: 90 }}><h2>سؤال شبهه</h2>
    <Question key={x.id} q={x} data={data} busy={busy} res={res} choice={choice} pick={pick} next={go} cta={label} on={!res ? '' : res.ok ? `صح، كده فهمتها${res.pts ? `. +${res.pts}` : ''}` : 'غلط'} chips={<span className="chip">{worth ? pts(worth) : 'اتحل قبل كده، من غير نقط'}</span>} />
    {explain && !(res && !res.ok) && <Explain key={'x' + x.id} q={x} app={app} />}
    {explain && <Mood key={'m' + x.id} id={x.id} />}
    {!res && <button onClick={go} disabled={busy} style={{ minHeight: 44, color: 'var(--mut)', alignSelf: 'flex-end' }}>{next ? 'عدّيه دلوقتي' : label}</button>}
    {res && !res.ok && <WhyWrong key={x.id} app={app} q={x} video={video} like={n + 1 < list.length ? () => { setN(n + 1); setRes(null); setChoice(-1); } : null} />}</section>;
}
