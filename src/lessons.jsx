import { useEffect, useRef, useState } from 'react';
import { rpc, picture, shows } from './api.js';
import { EN } from './lang.js';
import { Icon, Wait, Html, main, Meter, num, LEVEL, failText } from './ui.jsx';
import { fmt, body } from './format.js';
import { Back } from './study.jsx';
import { seen, mark, unread, read, setDone, lastRead, sync } from './read.js';
import { count, full } from './plan.jsx';
import { scope } from './topic.jsx';
import { Flag } from './support.jsx';
import { Show } from './show.jsx';
import { Out, ExamNote, aim, isOut } from './scope.jsx';
import { recall, keep, useInner } from './spot.js';
import { isWritten, marks } from './only.js';
import { Films } from './films.jsx';

const slides = n => n === 1 ? 'سلايد واحد' : n === 2 ? 'سلايدين' : `${n} ${n < 11 ? 'سلايدات' : 'سلايد'}`;
const voiced = n => n === 1 ? 'فيه شرح بالصوت والحركة' : n === 2 ? 'فيه شرحين بالصوت والحركة' : `فيه ${n} ${n < 11 ? 'شروح' : 'شرح'} بالصوت والحركة`;
// how much of the explanation was read, and a way back to the slide where the student stopped
function Going({ me, list, open }) {
  const all = list.reduce((a, l) => a + l.n, 0), p = Math.floor(100 * list.reduce((a, l) => a + read(me, l), 0) / all), x = lastRead(me, list), parts = list.filter(l => !unread(me, l)).length; if (!p && !x) return null;
  return <section className="card col" style={{ gap: 10, borderColor: 'var(--pri)' }}><div className="row sp"><strong style={{ fontWeight: 600 }}>خلصت {parts} من {list.length} جزء في الشرح</strong><strong className="en">{p}%</strong></div><Meter p={p} />
    {x && <div className="row wrap"><button className="btn" onClick={() => open(x)}>كمّل من مكانك</button><span className="mut"><Html as="span" h={fmt(main(x.title))} />، سلايد {Math.min(x.n, (seen(me)[x.id]?.at || 0) + 1)}</span></div>}</section>;
}
// a running study plan opens the first part that is not finished yet
const inPlan = app => app.step?.k === 'lesson';
export function Lessons({ app }) {
  const { sub, name, go, me } = app, [l, setL] = useState(null), [bad, setBad] = useState(''), [one, setOne] = useState(null), [voice, setVoice] = useState({}), done = seen(me);
  const load = () => { setBad(''); rpc('lesson_list', { p_subject: sub }).then(x => { const r = { ...x, list: aim(sub, x.list, y => isOut(sub, y.topic)) }; setL(r); const was = recall('lesson.one'); if (was !== undefined) setOne(r.list.find(x => x.id === was) || null); else if (inPlan(app)) setOne(r.list.find(x => unread(me, x)) || null); }).catch(e => setBad(failText(e))); };
  useEffect(load, [sub]);
  useEffect(() => { if (l) keep('lesson.one', one?.id || null); }, [l, one]);
  useEffect(() => { let on = true; shows(sub).then(s => { const n = {}; for (const x of Object.values(s)) n[x[2]] = (n[x[2]] || 0) + 1; if (on) setVoice(n); }); return () => { on = false; }; }, [sub]);
  useInner(!app.topic && !!one && !inPlan(app), () => { setOne(null); scrollTo(0, 0); });
  // opened from a topic page (its own slides) or from the search (a whole lesson, at one slide)
  if (app.topic) { const s = app.topic.startsWith('l:') ? { lessons: [app.topic.slice(2)] } : scope(app.data, app.topic); return <Lesson key={app.topic + app.first} app={app} only={s} start={app.first} close={() => s.title ? go('part', '', app.topic) : go('lessons')} />; }
  if (one) return <Lesson key={one.id} app={app} id={one.id} next={(inPlan(app) && l.list.find(x => x.id !== one.id && unread(me, x))) || l.list[l.list.findIndex(x => x.id === one.id) + 1]} open={setOne} close={() => { setOne(null); scrollTo(0, 0); }} />;
  return <><div className="col" style={{ gap: 6 }}><Back go={go}><span className="en">{name}</span></Back><h1>شرح المادة</h1><p>صورة السلايد من ملفات الكورس، وتحتها ترجمتها والشرح في نقط.</p></div>
    {l && !l.open && <p className="card row" role="status"><Icon n="lock" />الشرح لسه بيتجهز، وظاهر للأدمن بس.</p>}
    <ExamNote sub={sub} />
    {l && marks(sub) && l.list.length > 0 && <Going me={me} list={l.list} open={x => { setOne(x); scrollTo(0, 0); }} />}
    <Films app={app} />
    {!l ? <div className="col"><Wait bad={bad} again={load} /></div> : !l.list.length ? <p className="mut">لسه مفيش شرح في المادة دي.</p>
      : <section className="card" style={{ padding: '4px 20px' }}>{l.list.map((x, i) => { const p = Math.round(100 * (marks(sub) ? read(me, x) : done[x.id]?.max || 0) / x.n); return <button key={x.id} onClick={() => { setOne(x); scrollTo(0, 0); }} className="row line" style={{ width: '100%', gap: 14 }}>
        <strong className="en" style={{ width: 26, color: 'var(--mut)', flex: 'none' }}>{i + 1}</strong>
        <span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}><Html as="span" h={fmt(main(x.title))} /></strong>{!EN && <span className="mut" style={{ display: 'block' }}><bdi className="en">{x.title[0]}</bdi></span>}<span className="mut">{slides(x.n)}، {LEVEL[x.imp]}</span>{isOut(sub, x.topic) && <span style={{ display: 'block', marginTop: 6 }}><Out on /></span>}{voice[x.id] > 0 && <span className="chip" style={{ marginTop: 6 }}><Icon n="play" s={14} />{voiced(voice[x.id])}</span>}</span>
        <span style={{ width: 84, flex: 'none' }}><Meter p={p} /><span className="mut">{p === 100 ? 'خلصته' : p ? `${p}%` : 'لسه'}</span></span></button>; })}</section>}
  </>;
}

export function Pic({ p, big, ...x }) {
  const [src, setSrc] = useState(''), [bad, setBad] = useState(false), [again, setAgain] = useState(0);
  useEffect(() => { let on = true; setBad(false); picture(p.pic, p.v).then(s => on && setSrc(s)).catch(() => on && setBad(true)); return () => { on = false; }; }, [p.pic, p.v, again]);
  if (bad) return <div className="col" style={{ aspectRatio: `${p.size[0]}/${p.size[1]}`, placeContent: 'center', alignItems: 'center' }}><p>الصورة مانزلتش.</p><button className="btn gh" onClick={() => setAgain(again + 1)}>جرّب تاني</button></div>;
  return src ? <img src={src} alt={`سلايد: ${p.t}`} width={p.size[0]} height={p.size[1]} {...x} /> : <div aria-live="polite" className="mut" style={{ aspectRatio: `${p.size[0]}/${p.size[1]}`, display: 'grid', placeItems: 'center' }}>الصورة بتنزل...</div>;
}

function Lesson({ app, id, only, start, next, open, close }) {
  const { me, go } = app, [d, setD] = useState(null), [bad, setBad] = useState(''), [at, setAt] = useState(0), [zoom, setZoom] = useState(false), top = useRef(null);
  // the slide that was up before a refresh
  const which = only ? app.topic : id, here = r => { const w = recall('lesson.at'); return w && w.k === which ? Math.min(w.at, r.pages.length) : null; };
  // several lessons: every slide knows where it came from, and nothing is marked as read because the lesson was not read in order
  const some = async () => { const ls = await Promise.all((only.lessons || [...new Set(only.pages.map(p => p[0]))]).map(p_id => rpc('lesson', { p_id }))), at = new Map(ls.flatMap(l => l.pages.map(p => [`${l.id}#${p.pic}`, p]))), pages = only.pages ? only.pages.map(p => at.get(`${p[0]}#${p[1]}`)).filter(Boolean) : ls.flatMap(l => l.pages); return { title: only.title || ls[0].title, topic: only.title ? app.topic : ls[0].topic, pages }; };
  const load = () => { setBad(''); if (only) some().then(r => { setAt(here(r) ?? Math.max(0, r.pages.findIndex(p => p.pic === start))); setD(r); }).catch(e => setBad(failText(e))); else rpc('lesson', { p_id: id }).then(r => { const s = seen(me)[id]; setAt(here(r) ?? (s && s.at + 1 < r.pages.length ? s.at : 0)); setD(r); }).catch(e => setBad(failText(e))); };
  useEffect(load, [id]);
  const [, redraw] = useState(0), own = !only && marks(app.sub), done = own && !!seen(me)[id]?.done;
  useEffect(() => () => { if (own) sync(me, app.sub); }, [id]);   // leaving the part: the account gets it at once
  const finish = yes => { if (yes && inPlan(app)) app.did('lesson', Math.max(0, n - Math.max(at + 1, seen(me)[id]?.max || 0))); setDone(me, id, yes); redraw(x => x + 1); if (yes) move(n); };
  useEffect(() => { if (d) keep('lesson.at', { k: which, at }); }, [d, at]);
  const n = d?.pages.length || 0, end = d && at === n, p = d?.pages[at], over = !only && inPlan(app) && (full(app.step) || count('lesson', app) === 0);
  useEffect(() => { if (!d || end) return; if (!only && at >= (seen(me)[id]?.max || 0)) app.did('lesson'); if (!only) mark(me, id, at, n); const q = d.pages[at + 1]; if (q) picture(q.pic, q.v).catch(() => {}); }, [d, at]);   // the next picture is ready before it is asked for
  const move = i => { if (i === n && own && !done) setDone(me, id, true); setAt(i); setZoom(false); top.current?.scrollIntoView({ block: 'start' }); };
  useEffect(() => { const k = e => { if (zoom || !d || e.target.closest?.('input,select')) return; const [on, off] = EN ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight']; if (e.key === on && at < n) move(at + 1); if (e.key === off && at > 0) move(at - 1); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [d, at, zoom]);
  const Top = <button onClick={close} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)' }}><Icon n="back" s={18} />{only?.title ? 'صفحة الموضوع' : 'كل الشرح'}</button>;
  if (!d) return <div className="col">{Top}<Wait bad={bad} again={load} /></div>;
  return <div ref={top} className="col" style={{ gap: 18, scrollMarginTop: 12 }}>
    <div className="col" style={{ gap: 8 }}><div className="row sp">{Top}<span className="mut">{end ? 'خلصت' : `سلايد ${at + 1} من ${n}`}</span></div><h1 style={{ fontSize: 26 }}><Html as="span" h={fmt(main(d.title))} /></h1><Meter p={Math.round(100 * Math.min(at + 1, n) / n)} />{isOut(app.sub, d.topic) && <p><Out on /></p>}</div>
    {end ? <section className="card col" style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}><h2>خلصت الجزء ده</h2>{(only || !inPlan(app)) && <p>{isWritten(app.sub) ? 'ثبّته: راجع كروت الموضوع ده دلوقتي.' : 'ثبّته بالحل: جاوب على أسئلة الموضوع ده دلوقتي.'}</p>}<div className="row wrap" style={{ justifyContent: 'center' }}>{over ? <button className="btn" onClick={app.advance}>الخطوة الجاية</button> : (only || !inPlan(app)) && <button className="btn" onClick={() => go(isWritten(app.sub) ? 'flash' : 'mcq', '', d.topic)}>{isWritten(app.sub) ? 'راجع كروته' : 'حل أسئلة MCQ'}</button>}{next && <button className={`btn ${inPlan(app) && !over ? '' : 'gh'}`} onClick={() => { open(next); scrollTo(0, 0); }}>الجزء اللي بعده</button>}<button className="btn gh" onClick={() => move(0)}>راجعه من الأول</button></div></section>
      : <><Slide p={p} zoom={zoom} setZoom={setZoom} />
        <div className="row sp wrap"><button className="btn gh" disabled={!at} onClick={() => move(at - 1)}>اللي قبله</button><div className="row wrap" style={{ whiteSpace: 'nowrap' }}><button className={`btn ${over ? 'gh' : ''}`} onClick={() => move(at + 1)}>{at + 1 === n ? 'خلصت' : 'اللي بعده'}</button>{over && <button className="btn" onClick={app.advance}>الخطوة الجاية</button>}</div></div>
        {own && (done ? <div className="row wrap"><span className="chip" style={{ color: 'var(--ok)' }}>خلصته</span><button onClick={() => finish(false)} style={{ minHeight: 44, color: 'var(--mut)', textDecoration: 'underline', textUnderlineOffset: 5 }}>شيل العلامة</button></div> : at + 1 < n && <button className="btn gh" onClick={() => finish(true)} style={{ alignSelf: 'flex-start' }}>خلصت الجزء ده كله</button>)}</>}
  </div>;
}

// one slide: its picture, the explanation, the exam tip and the translation
export function Slide({ p, zoom: z, setZoom: set }) {
  const own = useState(false), zoom = set ? z : own[0], setZoom = set || own[1];
  // for today's goal: a slide counts after it stayed in front for 10 seconds. The server says whether it does
  useEffect(() => { let t; const wait = () => { clearTimeout(t); if (!document.hidden) t = setTimeout(() => rpc('saw_slide', { p_pic: p.pic }).catch(() => {}), 10000); }; wait(); document.addEventListener('visibilitychange', wait); return () => { clearTimeout(t); document.removeEventListener('visibilitychange', wait); }; }, [p.pic]);
  return <><div className="lesson">
        <figure><button onClick={() => setZoom(true)} aria-label="كبّر السلايد" className="slide"><Pic p={p} /></button><figcaption className="mut">من ملف <bdi className="en">{p.src[0]}</bdi>، صفحة {num(p.src[1])}. دوس على الصورة تكبر.</figcaption><Show key={p.pic} id={p.pic} /><div className="row"><Flag k="slide" id={p.pic} /></div></figure>
        <div className="col" style={{ gap: 18 }}>
          <section><h2>الشرح</h2><Html className="says" h={body(p.ex.map(x => '- ' + x))} /></section>
          {p.tip.length > 0 && <section className="note"><strong>خد بالك في الامتحان</strong><Html h={body(p.tip)} /></section>}
          <section className="card" style={{ padding: '14px 18px' }}><h3>ترجمة السلايد</h3><Html className="tran" h={body(p.tr)} /></section>
        </div></div>{zoom && <Zoom p={p} close={() => setZoom(false)} />}</>;
}

// the whole slide on a dark page: wider than a phone, so it can be moved with a finger
export function Zoom({ p, close }) {
  const x = useRef(null), [big, setBig] = useState(false);
  useEffect(() => { const o = document.activeElement; x.current?.focus(); const k = e => e.key === 'Escape' && close(); addEventListener('keydown', k); document.body.style.overflow = 'hidden'; return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; o?.focus?.({ preventScroll: true }); }; }, []);
  return <div role="dialog" aria-modal="true" aria-label={p.t} className="zoom"><div className="row sp" style={{ padding: 10 }}><button className="btn gh" onClick={() => setBig(!big)}>{big ? 'صغّر' : 'كبّر أكتر'}</button><button ref={x} onClick={close} aria-label="اقفل" style={{ width: 48, height: 48, display: 'grid', placeItems: 'center' }}><Icon n="x" s={26} /></button></div><div className={big ? 'big' : ''} onClick={e => e.target === e.currentTarget && close()}><Pic p={p} /></div></div>;
}
