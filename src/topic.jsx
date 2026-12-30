import { Icon, Html, Meter, num } from './ui.jsx';
import { useKept } from './spot.js';
import { Out, ExamNote, isOut } from './scope.jsx';
import { fmt } from './format.js';
import { EN } from './lang.js';
import { noMcq, topicList } from './only.js';

// What is being studied. about: '' or 'all' (everything), a big topic by its key, or a small one (a part, like JOIN) as 'p:id'.
export const isPart = about => !!about && about.startsWith('p:');
export function scope(data, about) {
  if (!about || about === 'all') return { has: () => true };
  const p = isPart(about) && data.parts.find(x => x.id === about.slice(2));
  if (p) { const ids = new Set([...p.cards, ...p.qs]); return { title: p.title, big: p.t, pages: p.pages, n: p.pages.length, has: x => ids.has(x.id) }; }
  if (isPart(about)) return { title: ['', ''], pages: [], n: 0, has: () => false };
  const ls = (data.lessons?.list || []).filter(l => l.topic === about);
  return { title: [data.extra.topics[about], ''], big: about, lessons: ls.map(l => l.id), n: ls.reduce((n, l) => n + l.n, 0), has: x => x.t === about };
}
export const back = app => () => isPart(app.topic) ? app.go('part', '', app.topic) : app.go('subject');

const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const count = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : `${num(n)} ${n < 11 || EN ? few : many}`;
export const slides = n => count(n, 'سلايد واحد', 'سلايدين', 'سلايدات', 'سلايد'), cards = n => count(n, 'كارت واحد', 'كارتين', 'كروت', 'كارت'), asks = n => count(n, 'سؤال واحد', 'سؤالين', 'أسئلة', 'سؤال');
export const has = (pages, c, q) => [pages && slides(pages), c && cards(c), q && asks(q)].filter(Boolean).join('، ');
const done = ({ data, me }, s) => { const c = data.cards.filter(s.has), q = data.show.filter(s.has); return pct(c.filter(x => me.cards[x.id]).length + q.filter(x => me.qs[x.id]).length, c.length + q.length); };

// the end of the subject page: every big topic, and the small ones inside it
export function Topics({ app }) {
  const { data, go } = app, [open, setOpen] = useKept('topics', []);
  return <section className="card"><h2>ذاكر موضوع موضوع</h2><p className="mut" style={{ paddingBottom: 8 }}>{noMcq(data.sub) ? 'كل موضوع في صفحة واحدة: شرحه وكروته.' : 'كل موضوع في صفحة واحدة: شرحه وكروته وأسئلته.'}</p><ExamNote sub={data.sub} />
    {topicList(data.sub, data.extra.topics).map(([t, n]) => { const s = scope(data, t), p = done(app, s), list = data.parts.filter(x => x.t === t); return <details key={t} className="topic line" open={open.includes(t)} onToggle={e => { const on = e.currentTarget.open; setOpen(l => on === l.includes(t) ? l : on ? [...l, t] : l.filter(x => x !== t)); }}><summary className="row wrap" style={{ gap: '4px 16px' }}><strong style={{ flex: '1 1 170px', fontWeight: 600 }}>{n} <Out on={isOut(data.sub, t)} /></strong><span className="mut">{has(0, data.cards.filter(s.has).length, data.show.filter(s.has).length)}</span><span style={{ flex: '0 1 150px', minWidth: 90 }}><Meter p={p} /></span><span className="mut" style={{ width: 40 }}>{p}%</span><Icon n="back" s={18} /></summary>
      <div className="parts">{list.map(x => <PartCard key={x.id} app={app} p={x} />)}<button className="card cover" onClick={() => go('part', '', t)} style={{ padding: '12px 16px' }}><strong style={{ display: 'block', fontWeight: 600 }}>الموضوع كله</strong><span className="mut">كل اللي فوق، ومعاه الباقي</span></button></div></details>; })}</section>;
}
const PartCard = ({ app, p }) => { const d = done(app, scope(app.data, 'p:' + p.id)); return <button className="card cover col" onClick={() => app.go('part', '', 'p:' + p.id)} style={{ padding: '12px 16px', gap: 6 }}><strong className="en" style={{ fontWeight: 600, textAlign: 'right' }}>{p.title[0]}</strong><span className="mut">{p.title[1]}</span><span className="mut" style={{ flex: 1 }}>{has(p.pages.length, p.cards.length, p.qs.length)}</span><Meter p={d} /></button>; };

// one topic: its explanation, then its cards, then its questions
export function Part({ app }) {
  const { data, me, go, topic, name } = app, s = scope(data, topic), c = data.cards.filter(s.has), q = data.qs.filter(s.has), t = data.tf.filter(s.has), near = data.parts.filter(p => p.t === s.big && 'p:' + p.id !== topic), read = s.n > 0 && (me.admin || data.lessons?.open), p = done(app, s), known = c.filter(x => me.cards[x.id]).length, ok = l => l.filter(x => me.qs[x.id]).length;
  const steps = [read && ['book', 'الشرح', slides(s.n), 'السلايد نفسه، وترجمته، والشرح في نقط', null, 'lessons'], c.length && ['cards', 'الكروت', cards(c.length), `حفظت ${num(known)} من ${num(c.length)}`, pct(known, c.length), 'flash'], q.length && ['list', 'أسئلة MCQ', asks(q.length), `جاوبت ${num(ok(q))} صح من ${num(q.length)}`, pct(ok(q), q.length), 'mcq'], t.length && ['check', 'صح وغلط', asks(t.length), `جاوبت ${num(ok(t))} صح من ${num(t.length)}`, pct(ok(t), t.length), 'tf']].filter(Boolean);
  return <><div className="col" style={{ gap: 8 }}><button onClick={() => go('subject')} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)' }}><Icon n="back" s={18} /><span className="en">{name}</span></button>
    <h1 className="en" style={{ textAlign: 'right' }}>{s.title[0]}</h1>{s.title[1] && <p style={{ fontSize: 18 }}><Html as="span" h={fmt(s.title[1])} /></p>}{isOut(data.sub, s.big) && <p><Out on /></p>}<div className="row"><span style={{ flex: '0 1 260px' }}><Meter p={p} /></span><span className="mut">خلصت {p}% من الموضوع</span></div></div>
    <section className="card" style={{ padding: '4px 20px' }}>{steps.map(([ic, n, much, d, m, to], i) => <button key={to} className="row line" onClick={() => go(to, '', topic)} style={{ width: '100%', gap: 14, minHeight: 76 }}><strong className="en" style={{ width: 20, color: 'var(--mut)', flex: 'none' }}>{i + 1}</strong><span style={{ color: 'var(--pri)', display: 'flex' }}><Icon n={ic} s={28} /></span><span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>{n}</strong><span className="mut">{d}</span></span><span style={{ flex: '0 0 92px' }} className="col"><strong style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{much}</strong>{m !== null && <Meter p={m} />}</span></button>)}{!steps.length && <p className="mut" style={{ padding: '16px 0' }}>الموضوع ده لسه فاضي.</p>}</section>
    {read && s.pages && <section className="card"><h2 style={{ paddingBottom: 6 }}>السلايدات اللي بتشرحه</h2>{s.pages.map(x => <button key={x[0] + x[1]} className="hit" onClick={() => go('lessons', '', topic, x[1])}><Icon n="book" s={18} /><strong className="en two" style={{ fontWeight: 500, flex: 1, textAlign: 'right' }}>{x[2]}</strong></button>)}</section>}
    {near.length > 0 && <section><h2 style={{ paddingBottom: 4 }}>مواضيع قريبة منه</h2><div className="parts">{near.map(x => <PartCard key={x.id} app={app} p={x} />)}</div></section>}</>;
}
