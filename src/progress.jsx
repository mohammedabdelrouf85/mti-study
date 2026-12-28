import { useEffect, useState } from 'react';
import { useKept } from './spot.js';
import { rpc } from './api.js';
import { Wait, Icon, Meter, Seg, num, pts, dur, failText } from './ui.jsx';
import { SUBJECTS, FROM } from './pages.jsx';
import { EN } from './lang.js';
import { StoryCard } from './story.jsx';
import { I3 } from './fx.jsx';
import { DayList } from './daylist.jsx';

// The student's own progress: the last hour, 3 hours and 6 hours, and today against yesterday. The server answers about the one who asks only.
const pct = (a, b) => b ? Math.round(100 * a / b) : 0, clock = t => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(new Date(t));
const day = t => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' }).format(new Date(t));
const some = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : `${num(n)} ${n > 2 && n < 11 || EN ? few : many}`;
const SPANS = [['h1', 'آخر ساعة', 'الساعة اللي قبلها'], ['h3', 'آخر 3 ساعات', 'الـ 3 ساعات اللي قبلهم'], ['h6', 'آخر 6 ساعات', 'الـ 6 ساعات اللي قبلهم'], ['day', 'النهارده', 'امبارح كله']];
const questions = n => some(n, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال'), cards = n => some(n, 'كارت واحد', 'كارتين', 'كروت', 'كارت');

export function Progress({ app }) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), [k, setK] = useKept('progress.k', 'h1'), { flush } = app;
  useEffect(() => {
    let on = true; const load = () => flush().then(() => rpc('my_progress')).then(x => { if (on) { setV(x); setBad(''); } }).catch(e => on && setBad(failText(e)));
    load(); const i = setInterval(() => !document.hidden && load(), 60000), back = () => !document.hidden && load(); document.addEventListener('visibilitychange', back);
    return () => { on = false; clearInterval(i); document.removeEventListener('visibilitychange', back); };
  }, [flush]);
  const head = <div className="row sp wrap"><h1>تقدمي</h1><span className="chip" style={{ fontSize: 14 }}><Icon n="lock" s={16} />ليك انت بس</span></div>;
  if (!v) return <>{head}<Wait bad={bad} /></>;
  return <>{head}<button className="card row cover" onClick={() => app.go('harvest')} style={{ gap: 14, width: '100%' }}><I3 n="chart" /><span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>حصادك</strong><span className="mut">ملخص سريع لليوم والأسبوع والشهر.</span></span></button>{bad && <p className="err" role="alert">{bad} الأرقام دي من الساعة {clock(v.now)}.</p>}
    <div className="spans">{SPANS.map(([id, name]) => <button key={id} className="card span" aria-pressed={k === id} onClick={() => setK(id)}><span className="mut">{name}</span><strong>{num(v[id].pts)}</strong><span>{v[id].pts > 2 && v[id].pts < 11 ? 'نقط' : 'نقطة'}</span><span className="mut">{dur(v[id].study)} مذاكرة</span></button>)}</div>
    <Window v={v} k={k} card={<StoryCard app={app} />} />
    <MyDays flush={flush} /></>;
}

// every day of the student, with its date and numbers
const COLS = [{ k: 'pts', name: 'النقط' }, { k: 'study', name: 'وقت المذاكرة', say: dur }, { k: 'site', name: 'على الموقع', say: dur }, { k: 'answers', name: 'أسئلة حليتها' }, { k: 'right', name: 'إجابات صح' }, { k: 'cards', name: 'كروت راجعتها' }];
function MyDays({ flush }) {
  const [days, setDays] = useState(null);
  useEffect(() => { let on = true; flush().then(() => rpc('my_days')).then(x => on && setDays(x.days.map(d => ({ ...d, right: d.answers - d.wrong })))).catch(() => { /* the page works without it */ }); return () => { on = false; }; }, [flush]);
  return days && <DayList id="progress.days" days={days} cols={COLS} />;
}

function Window({ v, k, card }) {
  const w = v[k], [, name, before] = SPANS.find(s => s[0] === k), whole = k === 'day', since = new Date(v.since), late = since > new Date(w.from), old = whole || since <= new Date(w.prev.from);   // old: the window before was counted in full too
  const than = (now, then, f = num) => { const d = now - then; return `${before}: ${f(then)}${d && !whole ? ` (${d > 0 ? 'زدت' : 'قلّيت'} ${f(Math.abs(d))})` : ''}`; }, prev = (key, f) => old ? than(w[key], w.prev[key], f) : null;
  const right = w.answers - w.wrong, done = [[w.exams, ['امتحان', 'امتحانين', 'امتحانات', 'امتحان']], [w.essays, ['مقالي', 'مقالي', 'مقالي', 'مقالي']], [w.games, ['لعبة', 'لعبتين', 'ألعاب', 'لعبة']]].filter(x => x[0]).map(([n, l]) => n === 2 && l[0] === 'مقالي' ? '2 مقالي' : some(n, ...l));
  const boxes = [['النقط', num(w.pts), than(w.pts, w.prev.pts)], ['وقت المذاكرة', dur(w.study), prev('study', dur)], ['على الموقع كله', dur(w.site), prev('site', dur)], ['أسئلة حليتها', num(w.answers), prev('answers')],
    ['إجابات صح', w.answers ? `${pct(right, w.answers)}%` : '-', w.answers ? `${num(right)} صح و${num(w.wrong)} غلط${old && w.prev.answers ? `. ${before}: ${pct(w.prev.answers - w.prev.wrong, w.prev.answers)}%` : ''}` : 'لسه ماحلتش'], ['كروت راجعتها', num(w.cards), prev('cards')]];
  const subs = SUBJECTS.filter(s => w.subs[s[4]]).map(s => [s[0], w.subs[s[4]], s[4]]).sort((a, b) => b[1].secs - a[1].secs || b[1].pts - a[1].pts), most = Math.max(1, ...subs.map(s => s[1].secs));
  return <>
    <section className="card col"><h2>{name}</h2>
      {whole && <p>امبارح لحد نفس الوقت ده كنت جمعت <strong>{pts(v.then)}</strong>، والنهارده جمعت <strong>{pts(w.pts)}</strong>.</p>}
      <div className="facts">{boxes.map(([a, b, c]) => <div key={a}><div className="mut">{a}</div><strong style={{ fontSize: 'clamp(21px,5.6vw,28px)', lineHeight: 1.35, display: 'block' }}>{b}</strong>{c && <div className="mut">{c}</div>}</div>)}</div>
      {done.length > 0 && <p>خلصت كمان: {done.join('، و')}.</p>}
      {late && <p className="note">{whole ? `تقسيم الوقت بالساعة، والأسئلة والكروت على المواد، بدأ يتحسب الساعة ${clock(since)}. باقي أرقام النهارده كاملة من أول اليوم.` : `الوقت والأسئلة والكروت بدأوا يتحسبوا بالساعة يوم ${day(since)} الساعة ${clock(since)}، فاللي عملته قبلها مش داخل هنا. النقط كاملة.`}</p>}</section>
    {card}
    <Chart key={k} w={w} now={v.now} />
    <div className="g2" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(320px,100%),1fr))' }}>
      <section className="card"><h2>كل مادة لوحدها</h2>{subs.map(([en, x, id]) => <div key={id} className="line"><div className="row sp wrap" style={{ gap: '2px 12px', paddingBottom: 6 }}><strong className="en" style={{ fontWeight: 600 }}>{en}</strong><span>{dur(x.secs)}</span></div><Meter p={pct(x.secs, most)} /><p className="mut" style={{ paddingTop: 6 }}>{[pts(x.pts), x.answers && `${questions(x.answers)} (${pct(x.answers - x.wrong, x.answers)}% صح)`, x.cards && cards(x.cards)].filter(Boolean).join('، ')}</p></div>)}{!subs.length && <p className="mut" style={{ paddingTop: 10 }}>ماذاكرتش أي مادة في المدة دي.</p>}</section>
      <section className="card"><h2>النقط جت منين</h2>{w.kinds.map(x => <div key={x.k} className="row line sp"><span>{FROM[x.k] || x.k}{!['time', 'streak', 'rank'].includes(x.k) && x.n > 1 && <span className="mut"> ({some(x.n, 'مرة', 'مرتين', 'مرات', 'مرة')})</span>}</span><strong className="en">{num(x.pts)}</strong></div>)}{!w.kinds.length && <p className="mut" style={{ paddingTop: 10 }}>مفيش نقط في المدة دي.</p>}</section></div></>;
}

const SHOW = [['0', 'نقط', pts], ['1', 'وقت مذاكرة', dur], ['2', 'أسئلة', questions]];
function Chart({ w, now }) {
  const [m, setM] = useState('0'), [at, setAt] = useState(-1), say = SHOW[+m][2], list = w.bars.map(b => b[+m]), top = Math.max(...list), t = i => new Date(w.from).getTime() + i * w.step * 1000, best = list.indexOf(top), i = at >= 0 ? at : best, every = list.length / 4;
  const span = x => `من ${clock(t(x))} لـ ${clock(t(x + 1))}`;
  return <section className="card col"><h2>{w.step === 3600 ? 'ساعة بساعة' : `كل ${w.step / 60} دقيقة`.replace('كل 5 دقيقة', 'كل 5 دقايق')}</h2><Seg v={m} set={x => { setM(x); setAt(-1); }} items={SHOW} />
    <p aria-live="polite">{top ? <>{at < 0 && 'أعلى وقت: '}{span(i)}، <strong>{list[i] ? say(list[i]) : 'مفيش'}</strong></> : 'مفيش حاجة في المدة دي لسه.'}</p>
    <div style={{ direction: 'ltr' }}><div className="bars" onPointerLeave={e => e.pointerType === 'mouse' && setAt(-1)}>{list.map((x, j) => <button key={j} disabled={t(j) > new Date(now).getTime()} onPointerEnter={() => setAt(j)} onFocus={() => setAt(j)} onClick={() => setAt(j)} aria-label={`${span(j)}: ${x ? say(x) : 'مفيش'}`}><i style={{ height: x ? `max(4px,${100 * x / top}%)` : 1, background: x ? 'var(--pri)' : 'var(--line)', opacity: at < 0 || at === j ? 1 : .55 }} /></button>)}</div>
      <div style={{ display: 'flex', borderTop: '1px solid var(--line)', paddingTop: 6 }} aria-hidden="true">{[0, 1, 2, 3].map(x => <span key={x} className="mut" style={{ flex: 1, direction: 'rtl', textAlign: 'left', fontSize: 12 }}>{clock(t(x * every))}</span>)}</div></div></section>;
}
