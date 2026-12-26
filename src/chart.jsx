import { useEffect, useRef, useState } from 'react';
import { num } from './ui.jsx';

// One line over time, the oldest on the left. points: [{ key, tick, name, v, news: [titles] }]. say: how a value is written. axis: the short form on the side, in units
const H = 210, TOP = 14, L = 44, R = 14;
const round = n => { const p = 10 ** Math.floor(Math.log10(n)); return [1, 2, 4, 5, 10].map(x => x * p).find(x => x >= n); };
export function Line({ points, say, label, axis = num, unit = 1 }) {
  const box = useRef(null), [w, setW] = useState(0), [at, setAt] = useState(-1);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width))); o.observe(box.current); return () => o.disconnect(); }, []);
  useEffect(() => setAt(-1), [points.length, label]);
  const n = points.length, top = unit * Math.max(4, round(Math.max(1, ...points.map(p => p.v / unit)))), x = i => n < 2 ? (L + w - R) / 2 : L + (w - L - R) * i / (n - 1), y = v => TOP + (H - TOP) * (1 - v / top), i = at >= 0 && at < n ? at : n - 1, p = points[i];
  const d = points.map((q, j) => `${j ? 'L' : 'M'}${x(j).toFixed(1)} ${y(q.v).toFixed(1)}`).join(''), every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((w - L) / 76)))), shown = j => (n - 1 - j) % every === 0;
  const near = e => { const r = box.current.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left - L) / Math.max(1, w - L - R) * (n - 1))))); };
  const key = e => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s) { e.preventDefault(); setAt(Math.max(0, Math.min(n - 1, i + s))); } };
  return <div className="col" style={{ gap: 10 }}>
    <div aria-live="polite" style={{ minHeight: 58 }}><span className="mut">{p.name}</span><strong style={{ display: 'block', fontSize: 24, lineHeight: 1.35 }}>{say(p.v)}</strong>{p.news?.length > 0 && <span className="mut">نزل: {p.news.slice(-3).join('، ')}{p.news.length > 3 && ` (و${num(p.news.length - 3)} كمان في التحديثات تحت)`}</span>}</div>
    <div ref={box} className="line-box" style={{ direction: 'ltr', minHeight: H + 44 }}>{w > 0 && <svg width={w} height={H + 44} role="img" tabIndex={0} aria-label={`${label}. ${p.name}: ${say(p.v)}`} onPointerMove={near} onPointerDown={near} onPointerLeave={e => e.pointerType === 'mouse' && setAt(-1)} onKeyDown={key} style={{ display: 'block', touchAction: 'pan-y' }}>
      {[0, .5, 1].map(f => <g key={f}><line x1={L} x2={w - R} y1={y(top * f)} y2={y(top * f)} stroke="var(--line)" /><text x={L - 8} y={y(top * f) + 4} textAnchor="end" fontSize="12" fill="var(--mut)">{axis(top * f)}</text></g>)}
      <line x1={x(i)} x2={x(i)} y1={TOP} y2={H} stroke="var(--mut)" strokeDasharray="3 4" />
      <path d={`${d}L${x(n - 1).toFixed(1)} ${H}L${x(0).toFixed(1)} ${H}Z`} fill="var(--pri)" opacity=".1" /><path d={d} fill="none" stroke="var(--pri)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {n <= 31 && points.map((q, j) => j !== i && <circle key={q.key} cx={x(j)} cy={y(q.v)} r="4" fill="var(--pri)" stroke="var(--card)" strokeWidth="2" />)}
      <circle cx={x(i)} cy={y(p.v)} r="6.5" fill="var(--pri)" stroke="var(--card)" strokeWidth="2" />
      {points.map((q, j) => q.news?.length > 0 && <path key={q.key} d={`M${x(j)} ${H + 5}l5 8h-10z`} fill="var(--mut)" />)}
      {points.map((q, j) => shown(j) && <text key={q.key} x={Math.min(w - 4, Math.max(L - 10, x(j)))} y={H + 34} textAnchor={n > 1 && j === n - 1 ? 'end' : 'middle'} fontSize="12" fill="var(--mut)">{q.tick}</text>)}
    </svg>}</div></div>;
}
