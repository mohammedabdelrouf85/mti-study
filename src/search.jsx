import { I3 } from './fx.jsx';
import { useEffect, useRef, useState } from 'react';
import { rpc } from './api.js';
import { EN } from './lang.js';
import { Icon, Html, main, Seg, num, failText } from './ui.jsx';
import { fmt } from './format.js';
import { SUBJECTS } from './pages.jsx';
import { has } from './topic.jsx';
import { onlyEssay } from './only.js';

// subjects that show their written questions only stay out of the results. The rest keep their count from the server
const open1 = r => { if (r.short) return r; let cut = 0; const f = l => l.filter(x => !onlyEssay(x.s) || (cut++, false)), g = o => { const list = f(o.list); return { list, n: list.length < o.list.length ? list.length : o.n }; }; return { ...r, parts: f(r.parts), pages: g(r.pages), cards: g(r.cards), qs: g(r.qs), cut }; };

const TRY = ['JOIN', 'Normalization', 'Use case', 'NPV', 'نقطة التعادل', 'Money multiplier', 'Recursion'];
// what students studied and searched for most this week, from the server (short names). Empty until it comes, or when nobody has studied yet
const short = l => [...new Set(l.map(x => x.split(':')[0].trim()))];
export function useHot(id) {
  const [hot, setHot] = useState([]);
  useEffect(() => { setHot([]); if (id) rpc('hot').then(x => Array.isArray(x) && setHot(short(x))).catch(() => { /* the fixed examples stay */ }); }, [id]);
  return hot;
}
// one example at a time, changing every few seconds
function Example({ app }) {
  const list = app.hot.length ? app.hot : TRY, [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => !document.hidden && setI(n => n + 1), 3500); return () => clearInterval(t); }, []);
  const x = list[i % list.length]; return <span className="eg" aria-hidden="true"><span>{'مثلًا:'}</span><bdi key={x}>{x}</bdi></span>;
}
export const TopSearch = ({ app }) => <div className="findwrap"><button className="find" onClick={app.search} aria-label="بحث"><I3 n="search" /><span className="lbl" aria-hidden="true">دوّر</span><Example app={app} /></button></div>;
export const SearchBar = ({ app }) => <button className="findbar" onClick={app.search}><Icon n="search" s={22} /><span className="say1">دوّر على أي حاجة</span><Example app={app} /></button>;

// The server finds, and it looks at what is shown before answering only. Results open in the same pages, so points work as always.
export function Search({ app, close }) {
  const { data, go, open } = app, sub = onlyEssay(app.sub) ? '' : app.sub, [q, setQ] = useState(''), [all, setAll] = useState(!sub), [r, setR] = useState(null), [bad, setBad] = useState(''), box = useRef(null), input = useRef(null), word = q.trim();
  useEffect(() => { const o = document.activeElement; input.current?.focus(); document.body.style.overflow = 'hidden'; const k = e => { if (e.key === 'Escape') close(); if (e.key === 'Tab') { const f = [...box.current.querySelectorAll('button,input')], a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } }; addEventListener('keydown', k); return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; o?.focus?.({ preventScroll: true }); }; }, []);
  useEffect(() => { setBad(''); if (word.length < 2) { setR(null); return; } let on = true; const t = setTimeout(() => rpc('search', { p_q: word, p_subject: all ? null : sub }).then(x => on && setR(open1(x))).catch(e => on && setBad(failText(e))), 250); return () => { on = false; clearTimeout(t); }; }, [word, all]);
  const to = (s, page, about, one = '') => { if (page === 'part') rpc('found', { p_part: about.slice(2) }).catch(() => {}); close(); if (s === sub && data) go(page, '', about, one); else open(s, page, about, one); };
  const from = x => (all || !sub) && <span className="chip en from">{SUBJECTS.find(s => s[4] === x.s)?.[0]}</span>, none = r && !r.short && !r.parts.length && !r.pages.n && !r.cards.n && !r.qs.n;
  const Group = ({ title, g, children }) => g.n > 0 && <section><h3 style={{ paddingTop: 14 }}>{title} <span className="mut">{g.n > g.list.length ? `أول ${g.list.length} من ${num(g.n)}` : num(g.n)}</span></h3>{children}</section>;
  return <div className="sheetbox" role="dialog" aria-modal="true" aria-label="بحث" onClick={e => e.target === e.currentTarget && close()}><div ref={box}>
    <form className="col" style={{ padding: 16, gap: 10, borderBottom: '1px solid var(--line)' }} onSubmit={e => { e.preventDefault(); const p = r?.parts?.[0]; if (p) to(p.s, 'part', 'p:' + p.id); }}><div className="row"><input ref={input} type="search" value={q} maxLength={80} onChange={e => setQ(e.target.value)} placeholder="اكتب اسم الموضوع بالعربي أو الإنجليزي" aria-label="بتدوّر على إيه؟" /><button type="button" onClick={close} aria-label="اقفل البحث" style={{ width: 48, height: 48, display: 'grid', placeItems: 'center', flex: 'none' }}><Icon n="x" s={24} /></button></div>
      {sub && <Seg v={all ? 'all' : 'one'} set={v => setAll(v === 'all')} items={[['one', 'المادة دي'], ['all', 'كل المواد']]} />}</form>
    <div style={{ overflowY: 'auto', padding: '4px 20px 24px' }} aria-live="polite">
      {bad ? <p style={{ paddingTop: 16 }}>{bad}</p> : word.length < 2 ? <div className="col" style={{ paddingTop: 16 }}><p className="mut">هتلاقي شرح الموضوع وكروته وأسئلته في مكان واحد. {(all || !sub) && app.hot.length ? 'أكتر حاجة الناس ذاكرتها ودوّرت عليها الأسبوع ده:' : 'جرّب:'}</p><div className="row wrap">{(sub && !all ? data?.parts?.slice(0, 8).map(p => p.title[0]) || [] : app.hot.length ? app.hot : TRY).map(x => <button key={x} className="btn gh en" style={{ minHeight: 44, padding: '4px 16px' }} onClick={() => { setQ(x); input.current?.focus(); }}>{x}</button>)}</div></div>
        : !r ? <p className="mut" style={{ paddingTop: 16 }}>ثواني...</p> : r.short ? <p style={{ paddingTop: 16 }}>اكتب كلمة أوضح شوية.</p> : none && r.cut ? <p style={{ paddingTop: 16 }}>الموضوع ده في مادة مفتوح فيها الأسئلة المقالي بس دلوقتي. ادخل المادة وهتلاقيها.</p> : none ? <p style={{ paddingTop: 16 }}>مالقيناش حاجة بالكلمة دي. جرّب كلمة واحدة، أو اكتبها بالإنجليزي.{sub && !all && ' أو دوّر في كل المواد.'}</p> : <>
          {r.parts.length > 0 && <section><h3 style={{ paddingTop: 14 }}>مواضيع</h3>{r.parts.map(p => <button key={p.id} className="hit" onClick={() => to(p.s, 'part', 'p:' + p.id)}><span style={{ flex: 1 }}><strong className="en" style={{ display: 'block', textAlign: 'right' }}>{p.title[0]}</strong><span className="mut">{EN ? '' : `${p.title[1]}. `}{has(p.pages, p.cards, p.qs)}</span></span>{from(p)}</button>)}</section>}
          <Group title="من الشرح" g={r.pages}>{r.pages.list.map(x => <button key={x.l + x.p} className="hit" onClick={() => to(x.s, 'lessons', 'l:' + x.l, x.p)}><Icon n="book" s={18} /><span style={{ flex: 1 }}><strong className="en two" style={{ fontWeight: 500, textAlign: 'right' }}>{x.t}</strong><Html as="span" className="mut" h={fmt(main(x.title))} /></span>{from(x)}</button>)}</Group>
          <Group title="كروت" g={r.cards}>{r.cards.list.map(x => <button key={x.id} className="hit" onClick={() => to(x.s, 'flash', x.t, x.id)}><Icon n="cards" s={18} /><span style={{ flex: 1 }}><Html as="strong" className="two" lang="en" style={{ fontWeight: 500, direction: 'ltr', textAlign: 'left' }} h={fmt(x.q[0], 1)} /><Html as="span" className="mut two" h={fmt(x.q[1])} /></span>{from(x)}</button>)}</Group>
          <Group title="أسئلة" g={r.qs}>{r.qs.list.map(x => <button key={x.id} className="hit" onClick={() => to(x.s, x.tf ? 'tf' : 'mcq', x.t, x.id)}><Icon n={x.tf ? 'check' : 'list'} s={18} /><span style={{ flex: 1, direction: 'ltr', textAlign: 'left' }}><Html as="strong" className="two" lang="en" style={{ fontWeight: 500 }} h={fmt(x.q, 1)} />{x.code && <code className="mut two">{x.code}</code>}</span>{from(x)}</button>)}</Group></>}
    </div></div></div>;
}
