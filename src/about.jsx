import { useState } from 'react';
import { rpc } from './api.js';
import { failText } from './ui.jsx';

// Nationality and study year, on the student's own account and on the page other students open
const YEARS = ['سنة أولى', 'سنة تانية', 'سنة تالتة', 'سنة رابعة'];

export function AboutChips({ v }) {
  const list = [v?.nat && (v.nat === 'eg' ? 'الجنسية: مصري' : 'الجنسية: أجنبي'), v?.year && YEARS[v.year - 1]].filter(Boolean);
  return list.length > 0 && <div className="row wrap" style={{ gap: 8, paddingTop: 6 }}>{list.map(x => <span key={x} className="chip">{x}</span>)}</div>;
}

// optional, and seen by everyone. Pressing the chosen answer again takes it back
export function About({ v, save }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), nat = v.nat || null, year = v.year || null;
  const set = async (n, y) => { if (busy) return; setBusy(true); setErr(''); try { await rpc('set_about', { p_nationality: n, p_year: y }); save({ nat: n, year: y }); } catch (x) { setErr(failText(x)); } setBusy(false); };
  const seg = (label, cur, items, pick) => <div className="col" style={{ gap: 6 }}><strong style={{ fontWeight: 600 }}>{label}</strong><div className="seg" role="group" aria-label={label} style={{ flexWrap: 'wrap' }}>{items.map(([k, n]) => <button key={k} type="button" aria-pressed={cur === k} disabled={busy} onClick={() => pick(cur === k ? null : k)} style={{ flex: '1 1 110px' }}>{n}</button>)}</div></div>;
  return <section className="card col"><div><h2>الجنسية وسنة الدراسة</h2><p className="mut">اختياري. اللي تختاره بيظهر لكل الطلاب في بروفايلك، ودوس عليه تاني لو عايز تشيله.</p></div>
    {seg('الجنسية', nat, [['eg', 'مصري'], ['foreign', 'أجنبي']], n => set(n, year))}
    {seg('سنة الدراسة', year, YEARS.map((n, i) => [i + 1, n]), y => set(nat, y))}
    {err && <p className="err" role="alert">{err}</p>}</section>;
}
