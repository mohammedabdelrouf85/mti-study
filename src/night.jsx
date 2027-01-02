import { useEffect, useRef, useState } from 'react';
import { rpc } from './api.js';
import { carried } from './carry.js';
import { EN } from './lang.js';
import { Sure, Wait, Icon, Html, Meter, num, failText, main } from './ui.jsx';
import { fmt, body } from './format.js';
import { Back, Flash, Bank } from './study.jsx';
import { Slide } from './lessons.jsx';
import { Essay, TYPED } from './essay.jsx';
import { ExamNote, essayOut } from './scope.jsx';
import { cardEssay, isDone } from './chapters.js';
import { isWritten } from './only.js';
import { HOURS, NIGHT, map, slides } from './night-maps.js';
import { Watch, useRoad, filmMins, Newer } from './films.jsx';

// The exam night: a timed road through the most important parts of a subject, topic by topic. It opens 24 hours before the exam.
const DAY = 864e5, MIN = 6e4, say = { 2: 'ساعتين', 3: '3 ساعات', 4: '4 ساعات', 6: '6 ساعات', 8: '8 ساعات', 10: '10 ساعات' };
export const nightOpen = (exam, now = Date.now()) => now >= exam - DAY && now < exam;
const mins = n => { const m = Math.max(1, Math.round(n)); return m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : `${m} ${m < 11 ? 'دقايق' : 'دقيقة'}`; };
const clock = t => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(t);
const NAME = { rest: 'راحة', essay: 'مقالي على ورقة', fix: 'صلّح غلطاتك', mini: 'بروفة بالوقت', exam: 'امتحان شامل كامل', sheet: 'ورقة آخر لحظة', films: 'الفيديوهات', slides: 'الشرح', cards: 'الكروت بالكويز', mcq: 'أسئلة MCQ', tf: 'صح وغلط' };
const title = (sub, b) => b.k === 'stop' ? NIGHT[sub].stops[b.i][0] : b.k === 'films' ? NIGHT[sub].first?.names?.[0] || 'فيديوهات القوانين وأكتر 3 مسائل متوقعة' : b.lead ? NIGHT[sub].first.names?.[1] || 'أكتر 3 مسائل متوقعة' : b.k === 'essay' && TYPED.includes(sub) ? 'أسئلة المقالي' : NAME[b.k], items = n => n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالين' : `${n} ${n < 11 ? 'أسئلة' : 'سؤال'}`;

// what this student does at each stop: what went wrong before comes first, then new things by importance, and what is known only fills the gaps
// the films of each stop: a film goes to the first stop that has its chapter
const filmsOf = (sub, road) => isWritten(sub) && road?.length ? NIGHT[sub].stops.map((s, i, a) => road.filter(x => !isDone(x) && !NIGHT[sub].first?.films.includes(x.id) && a.findIndex(y => y[1].split(' ').includes(x.t)) === i)) : null, minsOf = l => l?.map(s => s.map(x => filmMins([x])));
// the films that open the map, and their minutes. Those that were finished are left out
const firstOf = (sub, road) => isWritten(sub) && road?.length ? (NIGHT[sub].first?.films || []).map(id => road.find(x => x.id === id)).filter(x => x && !isDone(x)) : null, openMins = l => l ? Math.ceil(filmMins(l)) : undefined;
function build(app, h, films, first) {
  const { sub, data, me } = app, N = NIGHT[sub], used = new Set();
  const take = (list, state, n) => { const rank = x => state[x.id] === 0 ? 0 : state[x.id] === undefined ? 1 : 2, l = list.filter(x => !used.has(x.id)).map((x, i) => [rank(x), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, n).map(x => x[2].id); l.forEach(id => used.add(id)); return l; };
  const steps = [], blocks = map(sub, h, minsOf(films), openMins(first)), have = new Set((data.lessons?.list || []).map(l => l.id));
  blocks.forEach((b, i) => {
    if (b.k !== 'stop') { steps.push({ b: i, k: b.k, mins: b.mins, n: b.n || 0, ids: b.k === 'mini' ? null : b.k === 'films' ? first.map(x => x.id) : b.lead ? N.first.essays : [] }); return; }
    const s = N.stops[b.i], t = s[1].split(' '), of = a => a.filter(x => t.includes(x.t)), [l, c, q, f] = b.n;
    [['films', films ? films[b.i].slice(0, b.f || 0).map(x => x.id) : [], b.fm], ['slides', slides(sub, s).slice(0, l).filter(x => have.has(x[0])), b.sm ?? l], ['cards', take(of(data.cards), me.cards, c), c], ['mcq', take(of(data.qs), me.qs, q), q * N.q], ['tf', take(of(data.tf), me.qs, f), f / 3]].forEach(([k, ids, m]) => ids.length && steps.push({ b: i, k, ids, mins: m }));
  });
  // the trial mixes the topics: every third one is true/false
  steps.filter(s => s.k === 'mini').forEach(s => { const per = Array.from({ length: s.n }, (_, i) => { const t = N.stops[i % N.stops.length][1].split(' '); return take((i % 3 === 2 ? data.tf : data.qs).filter(x => t.includes(x.t)), me.qs, 1); }); s.ids = per.flat(); });
  return { h, cut: N.rev, born: Date.now(), v: data.version, t0: Date.now(), seen: Date.now(), i: 0, at: 0, in: Date.now(), blocks, steps, bad: {} };
}
const planned = r => r.steps.slice(0, r.i).reduce((a, s) => a + s.mins, 0) + (r.steps[r.i]?.ids?.length ? r.steps[r.i].mins * Math.min(1, r.at / r.steps[r.i].ids.length) : 0);
const late = (r, now) => { const s = r.steps[r.i], open = s.ids?.length ? 0 : Math.min(s.mins, (now - r.in) / MIN); return (now - r.t0) / MIN - planned(r) - open; };
export const running = r => !!r && !r.end;

// kept on the device and on the account. A break of more than 3 minutes away from the page moves the clock of the map
const maps = carried({
  fn: 'night_sync', valid: x => !!(x.steps?.[x.i] && x.blocks), moves: x => [x.born, x.h, x.v, x.i, x.at, x.end, x.bad, x.steps],
  // a map from before it was saved on the account: one that was never used gives way to any other
  legacy: x => x.i || x.at || x.end || Object.keys(x.bad || {}).length ? x.seen : 1,
  show: x => { const gap = Date.now() - x.seen; return gap > 3 * MIN ? { ...x, t0: x.t0 + gap, in: x.in + gap, seen: Date.now() } : x; },
  leave: x => !x.end,
});
export const sendNight = maps.send;
export function useNight(key, read, write) {
  const [r, set, pull, ready] = maps.useCarried(key, read, write), ref = useRef(null); ref.current = r;
  useEffect(() => { const i = setInterval(() => { const x = ref.current; if (!running(x) || !key || document.hidden) return; const now = Date.now(), gap = now - x.seen; set(o => o && (gap > 3 * MIN ? { ...o, t0: o.t0 + gap, in: o.in + gap, seen: now } : { ...o, seen: now })); }, 30000); return () => clearInterval(i); }, [key]);
  return [r, set, pull, ready];
}

export function NightBar({ app, page }) {
  const { night, go, setNight } = app; if (!running(night) || night.off || page === 'quiz') return null;   // the quiz has its own way back
  return <div className="card row wrap sp" role="status" style={{ maxWidth: 820, width: '100%', margin: '0 auto', padding: '10px 16px', borderColor: 'var(--pri)' }}><strong style={{ fontWeight: 600 }}>مراجعة ليلة الامتحان شغالة</strong><div className="row"><button className="btn" onClick={() => go('night')}>ارجع للمراجعة</button><button aria-label="اخفي التنبيه" onClick={() => setNight(r => ({ ...r, off: 1 }))} style={{ width: 44, height: 44, display: 'grid', placeItems: 'center' }}><Icon n="x" /></button></div></div>;
}
// soon: before it opens, students see the card with the time it opens at
const opens = t => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(t);
let fresh = false;   // "new review" on the card opens the choice of hours. The map that runs stays until the new one starts
export function NightCard({ app, exam, soon }) {
  const { night, go, me } = app, open = nightOpen(exam); if (!open && !me.admin && !(soon && Date.now() < exam)) return null;
  return <section className="board col" style={{ padding: '22px 24px', gap: 10 }}><h2 className="ruq" style={{ fontSize: 34, color: 'var(--hi)' }}>مراجعة ليلة الامتحان</h2><p>{running(night) ? 'خريطتك شغالة. كمّل من مكانك.' : 'قول معاك كام ساعة، وهنمشي معاك في أهم الأجزاء بالترتيب والوقت.'}</p>{!open && (soon ? <p><strong>{`بتفتح ${opens(exam - DAY)}`}</strong></p> : <p style={{ fontSize: 14 }}>ظاهرة للأدمن بس. بتفتح للطلاب قبل الامتحان بـ 24 ساعة.</p>)}{(open || me.admin) && <div className="row wrap"><button className="btn" onClick={() => go('night')} style={{ background: 'var(--hb)', color: 'var(--onhb)' }}>{running(night) ? 'كمّل المراجعة' : night ? 'افتح المراجعة' : 'ابدأ المراجعة'}</button>{night && <Sure ask="متأكد؟ دوس تاني" on={() => { fresh = true; go('night'); }} style={{ color: 'var(--hi)', borderColor: 'var(--hline)' }}>مراجعة جديدة</Sure>}</div>}</section>;
}

export function Night({ app }) {
  const { night: r, nightReady, exam, me, go, name } = app, [sheet, setSheet] = useState(false), [pick, setPick] = useState(() => fresh);
  useEffect(() => { fresh = false; }, []);
  if (!nightOpen(exam) && !me.admin) return <div className="col"><Back go={go}><span className="en">{name}</span></Back><p className="card">المراجعة دي بتفتح قبل الامتحان بـ 24 ساعة، وبتقفل مع بدايته.</p></div>;
  if (!nightReady) return <div className="col"><Back go={go}><span className="en">{name}</span></Back><Wait /></div>;
  if (sheet && r) return <div className="col"><button onClick={() => setSheet(false)} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)' }}><Icon n="back" s={18} />ارجع للمراجعة</button><Sheet app={app} /></div>;
  if (!r || pick) return <Pick app={app} close={r && (() => setPick(false))} done={() => setPick(false)} />;
  if (r.v !== app.data.version && r.steps.some(s => ['cards', 'mcq', 'tf', 'mini'].includes(s.k) && s.ids?.some(id => !(s.k === 'cards' ? app.data.cards : app.data.all).some(x => x.id === id)))) return <Pick app={app} done={() => {}} note="نزل محتوى جديد في المادة. اعمل خريطة جديدة، واللي حليته محفوظ." />;
  if (!r.end && r.cut !== NIGHT[app.sub].rev || r.end && r.blocks.some(b => b.k === 'stop' && !NIGHT[app.sub].stops[b.i])) return <Pick app={app} done={() => {}} note="الخريطة اتحدثت على أجزاء الامتحان. اعمل خريطة جديدة، واللي حليته محفوظ." />;
  if (r.end) return <><Back go={go}><span className="en">{name}</span></Back><section className="card col" style={{ alignItems: 'center', textAlign: 'center', padding: '32px 20px' }}><h1>خلصت مراجعتك. عاش!</h1><p>نام كويس، والصبح افتح ورقة آخر لحظة وراجعها قبل ما تدخل.</p><div className="row wrap" style={{ justifyContent: 'center' }}><button className="btn" onClick={() => { setSheet(true); scrollTo(0, 0); }}>ورقة آخر لحظة</button><button className="btn gh" onClick={() => setPick(true)}>خريطة جديدة</button></div></section></>;
  return <Run app={app} sheet={() => { setSheet(true); scrollTo(0, 0); }} again={() => setPick(true)} />;
}

function Pick({ app, close, done, note }) {
  const road = useRoad(app.sub), films = filmsOf(app.sub, road), first = firstOf(app.sub, road), { sub, exam, name, go, setNight } = app, now = Date.now(), fits = h => now + h * 60 * MIN <= exam, near = nightOpen(exam), bed = h => (exam - 2 * 60 * MIN - now - h * 60 * MIN) / (60 * MIN), left = HOURS.filter(h => !near || fits(h)), [h, setH] = useState(left.includes(3) ? 3 : left.at(-1) || 2);
  const m = map(sub, h, minsOf(films), openMins(first)), sleepy = near && bed(h) < 6, better = [...left].reverse().find(x => x < h && bed(x) >= 6); let t = now;
  return <div className="col" style={{ gap: 24, maxWidth: 820, width: '100%', margin: '0 auto' }}><Back go={close ? close : go}><span className="en">{name}</span></Back>
    <ExamNote sub={sub}>الخريطة كلها من الشباتر دي بس.</ExamNote>
    <section className="board col" style={{ padding: '22px 22px', gap: 16 }}><h1 className="ruq" style={{ fontSize: 42, color: 'var(--hi)' }}>مراجعة ليلة الامتحان</h1>{note && <p>{note}</p>}<p>معاك كام ساعة مذاكرة؟</p>
      <div role="group" aria-label="معاك كام ساعة" style={{ display: 'grid', gridTemplateColumns: 'repeat(6,minmax(0,1fr))', gap: 8 }}>{HOURS.map(x => <button key={x} aria-pressed={h === x} disabled={!left.includes(x)} onClick={() => setH(x)} style={{ minHeight: 60, textAlign: 'center', fontSize: 24, fontWeight: 700, lineHeight: 1.1, borderRadius: 10, border: '1.5px solid var(--hline)', ...(h === x && { background: 'var(--hb)', borderColor: 'var(--hb)', color: 'var(--onhb)' }) }}>{x}<span style={{ display: 'block', fontSize: 13, fontWeight: 400 }}>{x === 2 ? 'ساعة' : 'ساعات'}</span></button>)}</div>
      {!left.length ? <p><strong>الامتحان قرب.</strong> فاضل أقل من ساعتين، فابدأ بأول محطة ووقف وقت ما تحب.</p> : <p>لو بدأت دلوقتي هتخلص الساعة <strong>{clock(now + h * 60 * MIN)}</strong>.</p>}
      {sleepy && left.length > 0 && <p role="status" style={{ background: '#0f201d', color: '#f4f2ff', borderRadius: 8, padding: '10px 14px' }}>المدة دي هتسيبلك أقل من 6 ساعات نوم. {better ? `الأحسن تختار ${say[better]} وتنام.` : 'خد أقصر مدة ونام اللي تقدر عليه.'}</p>}
      <button className="btn" disabled={isWritten(sub) && !road} onClick={() => { setNight(build(app, h, films, first)); done(); scrollTo(0, 0); }} style={{ background: 'var(--hb)', color: 'var(--onhb)', alignSelf: 'flex-start', minWidth: 200 }}>ابدأ {say[h]}</button></section>
    <section><h2>خريطة {say[h]}</h2><ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{m.map((b, i) => { const at = t; t += b.mins * MIN; const n = b.n; return <li key={i} className="row line" style={{ alignItems: 'flex-start' }}><span style={{ width: 84, flex: 'none' }}><strong style={{ display: 'block', whiteSpace: 'nowrap' }}>{clock(at)}</strong><span className="mut">{mins(b.mins)}</span></span><span style={{ flex: 1 }}><strong style={{ fontWeight: b.k === 'rest' ? 400 : 600 }}>{title(sub, b)}</strong>{b.k === 'stop' && <span className="mut" style={{ display: 'block' }}>{b.f > 0 && <>{num(b.f)} فيديو، </>}{n[0]} سلايد{n[1] ? `، ${n[1]} كارت` : ''}{n[2] > 0 && <>، {n[2]} MCQ، {n[3]} صح وغلط</>}</span>}{(b.k === 'essay' || b.k === 'mini') && <span className="mut" style={{ display: 'block' }}>{items(n)}</span>}</span></li>; })}</ol></section></div>;
}

function Run({ app, sheet, again }) {
  const { night: r, setNight, sub, go, name } = app, s = r.steps[r.i], b = r.blocks[s.b], [now, setNow] = useState(Date.now()), [list, setList] = useState(false);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 10000); setNight(x => x?.off ? { ...x, off: 0 } : x); return () => clearInterval(i); }, []);
  const next = () => { setNight(x => x.i + 1 >= x.steps.length ? { ...x, end: Date.now() } : { ...x, i: x.i + 1, at: 0, in: Date.now(), seen: Date.now() }); setNow(Date.now()); scrollTo(0, 0); };
  const at = n => setNight(x => ({ ...x, at: n }));
  const jump = () => { setNight(x => { const j = x.steps.findIndex((y, i) => i > x.i && y.b !== s.b && y.k !== 'rest'); return j < 0 ? { ...x, end: Date.now() } : { ...x, i: j, at: 0, in: Date.now() }; }); scrollTo(0, 0); };
  const l = Math.round(late(r, now)), all = r.steps.reduce((a, x) => a + x.mins, 0), P = { app, s, r, at, next, now, sheet, key: r.i }, mine = r.steps.filter(x => x.b === s.b), after = r.blocks.slice(s.b + 1).find(x => x.k !== 'rest');
  const Step = { films: Videos, slides: Slides, cards: Cards, mcq: Ask, tf: Ask, mini: Ask, fix: Fix, essay: Write, rest: Rest, exam: Full, sheet: Last }[s.k];
  return <><section className="card col" style={{ maxWidth: 820, width: '100%', margin: '0 auto', gap: 10, borderColor: 'var(--pri)', padding: '14px 18px' }}>
    <div className="row sp wrap" style={{ gap: '4px 14px' }}><strong style={{ fontSize: 18 }}>{title(sub, b)}</strong><span className="mut" role="status">{l > 4 ? `متأخر ${mins(l)}` : l < -4 ? `سابق بـ ${mins(-l)}` : 'ماشي على الوقت'}، وهتخلص حوالي {clock(now + Math.max(0, all - planned(r)) * MIN)}</span></div>
    <Meter p={Math.min(100, 100 * planned(r) / all)} />
    {mine.length > 1 && <p className="mut">{mine.map((x, i) => <span key={x.k} style={x === s ? { color: 'var(--ink)', fontWeight: 700 } : undefined}>{i ? (EN ? ' → ' : ' ← ') : ''}{x.k === 'cards' && cardEssay(sub) ? 'الكروت' : NAME[x.k]} {x === s ? `${Math.min(r.at + 1, x.ids.length)} من ${x.ids.length}` : r.steps.indexOf(x) < r.i ? '✓' : ''}</span>)}</p>}
    {l > 10 && after && b.k === 'stop' && <div className="row wrap sp"><span>عشان تلحق الأهم، ممكن تعدّي لـ <strong>{title(sub, after)}</strong>.</span><button className="btn gh" onClick={jump}>عدّي للي بعده</button></div>}
    <div className="row wrap" style={{ gap: '0 18px' }}><button onClick={next} style={{ minHeight: 44, color: 'var(--mut)', fontSize: 14 }}>عدّي الخطوة دي</button><button aria-expanded={list} onClick={() => setList(!list)} style={{ minHeight: 44, color: 'var(--mut)', fontSize: 14 }}>الخريطة كلها</button><button onClick={sheet} style={{ minHeight: 44, color: 'var(--mut)', fontSize: 14 }}>ورقة آخر لحظة</button><button onClick={() => go('subject')} style={{ minHeight: 44, color: 'var(--mut)', fontSize: 14 }}>اخرج</button></div>
    {list && <><ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>{r.blocks.map((x, i) => <li key={i} className="row line" style={{ padding: '6px 0' }}><button onClick={() => { const j = r.steps.findIndex(y => y.b === i); if (j >= 0) { setNight(o => ({ ...o, i: j, at: 0, in: Date.now() })); setList(false); } }} aria-current={i === s.b ? 'step' : undefined} style={{ flex: 1, minHeight: 44, fontWeight: i === s.b ? 700 : 400 }}>{i < s.b ? '✓ ' : ''}{title(sub, x)}</button><span className="mut">{mins(x.mins)}</span></li>)}</ol><button className="btn gh" onClick={again} style={{ alignSelf: 'flex-start' }}>غيّر عدد الساعات</button></>}
    {!EN && isWritten(sub) && !r.steps.some(x => x.k === 'films') && <Newer sub={sub}>الخريطة الجديدة بتبدأ كل محطة بفيديوهاتها. لو عايزها، افتح الخريطة كلها ودوس "غيّر عدد الساعات". اللي حليته محفوظ.</Newer>}
  </section><Step {...P} /></>;
}

const Center = ({ children }) => <div className="card col" style={{ maxWidth: 720, width: '100%', margin: '0 auto', alignItems: 'center', textAlign: 'center', padding: '32px 20px' }}>{children}</div>;
const getLesson = {}, lesson = id => getLesson[id] ??= rpc('lesson', { p_id: id }).catch(e => { delete getLesson[id]; throw e; });

const Videos = ({ app, s, r, at, next }) => <Watch app={app} ids={s.ids} at={Math.min(r.at, s.ids.length - 1)} onAt={n => n >= s.ids.length ? next() : at(n)} last="كمّل" />;
function Slides({ s, r, at, next }) {
  const [p, setP] = useState(null), [bad, setBad] = useState(''), [again, setAgain] = useState(0), n = Math.min(r.at, s.ids.length - 1), [id, i] = s.ids[n];
  useEffect(() => { let on = true; setP(null); setBad(''); lesson(id).then(d => on && setP(d.pages[i])).catch(e => on && setBad(failText(e))); if (s.ids[n + 1]) lesson(s.ids[n + 1][0]).catch(() => {}); return () => { on = false; }; }, [id, i, again]);
  const move = x => { x >= s.ids.length ? next() : at(x); scrollTo(0, 0); };
  return <div className="col" style={{ gap: 18 }}>{p ? <Slide key={id + i} p={p} /> : <div className="col"><Wait bad={bad} again={() => setAgain(again + 1)} /></div>}
    <div className="row sp"><button className="btn gh" disabled={!n} onClick={() => move(n - 1)}>اللي قبله</button><button className="btn" onClick={() => move(n + 1)}>{n + 1 === s.ids.length ? 'خلصت الشرح' : 'اللي بعده'}</button></div></div>;
}
const Cards = ({ app, s, r, at, next }) => r.at >= s.ids.length && (cardEssay(app.sub) || app.me.waiting.n < 10 && !app.me.quiz) ? <Center><h2>خلصت كروت المحطة</h2><button className="btn" onClick={next}>كمّل</button></Center> : <Flash app={app} ids={s.ids} at={r.at} onAt={at} />;
function Ask({ app, s, r, at, next, now }) {
  const left = s.k === 'mini' ? s.mins - (now - r.in) / MIN : 0;
  return <>{s.k === 'mini' && <p style={{ textAlign: 'center' }} role="status">{left > 0 ? <>فاضل <strong>{mins(left)}</strong> للبروفة</> : 'وقت البروفة خلص. في الامتحان حاول تبقى أسرع شوية.'}</p>}<Bank app={app} kind={s.k} title={NAME[s.k]} list0={app.data.all} ids={s.ids} from={r.at} onAt={at} onEnd={next} /></>;
}
// the questions missed tonight, then older ones, as many as the time allows
function Fix({ app, s, r, at, next }) {
  const { me, setNight, data, sub } = app;
  useEffect(() => { if (s.ids.length || s.set) return; const t = Object.keys(r.bad), old = data.all.filter(q => me.qs[q.id] === 0 && !t.includes(q.id)).map(q => q.id), ids = [...t.filter(id => me.qs[id] === 0), ...old].slice(0, Math.max(4, Math.floor(s.mins / NIGHT[sub].q))); setNight(x => ({ ...x, steps: x.steps.map((y, i) => i === x.i ? { ...y, ids, set: 1 } : y) })); }, []);
  return !s.set ? null : !s.ids.length ? <Center><h2>مفيش غلطات تتصلح</h2><p>كل اللي حليته الليلة صح.</p><button className="btn" onClick={next}>كمّل</button></Center> : <Bank app={app} kind="fix" title={NAME.fix} list0={data.all} ids={s.ids} from={r.at} onAt={at} onEnd={next} />;
}
function Write({ app, s, r, at, next }) {
  const { sub } = app, [l, setL] = useState(null), [bad, setBad] = useState(''), [e, setE] = useState(null), load = () => { setBad(''); rpc('essay_list', { p_subject: sub }).then(setL).catch(x => setBad(failText(x))); };
  useEffect(() => { if (!e) load(); }, [e]);
  useEffect(() => { if (!l || s.ids.length) return; const had = new Set(r.steps.filter(x => x.k === 'essay' && x !== s).flatMap(x => x.ids)), list = l.list.filter(x => !essayOut(sub, x) && !had.has(x.id)), first = NIGHT[sub].essays || [], ids = [...first.filter(id => list.some(x => x.id === id)), ...list.filter(x => !first.includes(x.id)).sort((a, b) => (a.tries > 0) - (b.tries > 0)).map(x => x.id)].slice(0, s.n); app.setNight(x => ({ ...x, steps: x.steps.map((y, i) => i === x.i ? { ...y, ids } : y) })); }, [l]);
  const q = l?.list.find(x => x.id === s.ids[r.at]);
  const end = r.at + 1 >= s.ids.length, on = () => { const n = r.at + 1, x = l?.list.find(y => y.id === s.ids[n]); scrollTo(0, 0); setE(!end && x ? { ...x, i: n } : null); end ? next() : at(n); };   // after an answer: the next question opens by itself
  if (e) return <Essay key={e.id} app={app} e={e} next={on} nextName={end ? 'الخطوة الجاية' : 'السؤال اللي بعده'} onMark={() => {}} close={() => { setE(null); scrollTo(0, 0); }} back="ارجع للمراجعة" />;
  if (!q) return l && s.ids.length ? <Center><h2>خلصت المقالي</h2><button className="btn" onClick={next}>كمّل</button></Center> : <div className="col"><Wait bad={bad} again={load} /></div>;
  return <section className="col" style={{ maxWidth: 820, width: '100%', margin: '0 auto' }}><strong>سؤال {r.at + 1} من {s.ids.length}</strong><Html className="q" lang="en" h={fmt(q.q[0], 1)} /><Html lang="ar" h={fmt(q.q[1])} /><p className="mut">{TYPED.includes(sub) ? 'حله كأنك في الامتحان. اكتب إجابتك أو صوّر ورقتك، وهتتصحح وتشوف الإجابة النموذجية.' : 'حله في ورقة كأنك في الامتحان. لو صوّرته هيتصحح وهتشوف الإجابة النموذجية.'}</p><div className="row wrap"><button className="btn" onClick={() => { setE({ ...q, i: r.at }); scrollTo(0, 0); }}>{TYPED.includes(sub) ? 'جاوب وصحّح' : 'صوّره وصححه'}</button><button className="btn gh" onClick={() => { r.at + 1 >= s.ids.length ? next() : at(r.at + 1); scrollTo(0, 0); }}>{r.at + 1 >= s.ids.length ? 'خلصت المقالي' : 'السؤال اللي بعده'}</button></div></section>;
}
const Rest = ({ s, r, next, now }) => { const left = s.mins - (now - r.in) / MIN; return <Center><h1>{left > 0 ? 'راحة' : 'الراحة خلصت'}</h1><p>{left > 0 ? `فاضل ${mins(left)}. اشرب مية واتحرك شوية.` : 'يلا نكمّل.'}</p><button className="btn" onClick={next}>كمّل المراجعة</button></Center>; };
const Full = ({ app, r, next }) => <Center><h1>امتحان شامل كامل</h1><p>{r.at ? 'سلّمت الامتحان. كمّل على تصليح غلطاتك.' : 'اختار امتحان ماحلتوش قبل كده، وحله بوقته. ولما تسلّم ارجع هنا.'}</p><div className="row wrap" style={{ justifyContent: 'center' }}>{r.at ? <button className="btn" onClick={next}>كمّل المراجعة</button> : <button className="btn" onClick={() => app.go('exams')}>افتح الامتحانات</button>}</div></Center>;
const Last = ({ app, next }) => <><Sheet app={app} /><button className="btn" onClick={next} style={{ alignSelf: 'center', minWidth: 220 }}>خلصت المراجعة</button></>;

// the exam tips of tonight's slides, the cards that are still hard, and the corrections of tonight's mistakes
function Sheet({ app }) {
  const { night: r, sub, data, me } = app, [tips, setTips] = useState(null), [bad, setBad] = useState(''), Q = new Map(data.all.map(q => [q.id, q]));
  const load = () => { setBad(''); const all = r.steps.filter(s => s.k === 'slides'); Promise.all([...new Set(all.flatMap(s => s.ids.map(x => x[0])))].map(async id => [id, await lesson(id)])).then(x => { const L = Object.fromEntries(x); setTips(Object.fromEntries(all.map(s => [s.b, s.ids.map(([id, i]) => L[id].pages[i]).filter(p => p?.tip.length)]))); }).catch(e => setBad(failText(e))); };
  useEffect(load, []);
  const wrong = Object.entries(r.bad).filter(([id]) => Q.has(id));
  return <div className="col last" style={{ gap: 26, maxWidth: 820, width: '100%', margin: '0 auto' }}><div><h1>ورقة آخر لحظة</h1><p className="mut">اقراها قبل ما تنام، ومرة كمان الصبح.</p></div>
    {wrong.length > 0 && <section><h2>غلطاتك الليلة دي</h2>{wrong.map(([id, w]) => { const q = Q.get(id), [fix, ...ar] = (w.why || '').split('\n'), two = q.tf && ar.length > 0; return <div key={id} className="line"><Html lang="en" style={{ direction: 'ltr', textAlign: 'left', overflowWrap: 'anywhere' }} h={fmt(q.q, 1)} />{q.code && <pre className="code" style={{ margin: '8px 0' }}>{q.code}</pre>}<Html className="fix" lang="en" style={{ color: 'var(--ok)', padding: '4px 0' }} h={fmt(two ? fix : q.o[w.right] ?? '', 1)} />{w.why && <Html className="mut" h={fmt(two ? ar.join(' ') : w.why)} />}</div>; })}</section>}
    {!tips && <div className="col"><p className="mut" aria-live="polite">{bad || 'بنجهز الورقة...'}</p>{bad && <button className="btn gh" onClick={load} style={{ alignSelf: 'flex-start' }}>جرّب تاني</button>}</div>}
    {r.blocks.map((b, i) => { if (b.k !== 'stop') return null; const c = r.steps.find(s => s.b === i && s.k === 'cards')?.ids.map(id => data.cards.find(x => x.id === id)).filter(Boolean) || [], hard = c.filter(x => me.cards[x.id] !== 1), show = (hard.length ? hard : c).slice(0, 6), t = tips?.[i] || []; return !t.length && !show.length ? null : <section key={i}><h2>{title(sub, b)}</h2>
      {t.map((p, j) => <div key={'t' + j} className="line"><strong className="en" style={{ display: 'block', textAlign: 'left' }}>{p.t}</strong><Html style={{ overflowWrap: 'anywhere' }} h={body(p.tip)} /></div>)}
      {show.map(x => <div key={x.id} className="line" style={{ overflowWrap: 'anywhere' }}><Html style={{ fontWeight: 600 }} h={fmt(main(x.q))} /><Html h={body(main(x.a))} /></div>)}</section>; })}</div>;
}
