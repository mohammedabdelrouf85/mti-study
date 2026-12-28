import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { Meter, num, dur } from './ui.jsx';
import { SUBJECTS } from './pages.jsx';

// The badges of a profile (0066). Others get the earned ones only; the owner also sees how to get the rest.
const sub = k => SUBJECTS.find(s => s[4] === k)?.[0] || k;
const BADGES = {
  fast: ['⚡', s => `أسرع واحد خلّص ${sub(s)}`],
  done: ['✅', s => `خلّص ${sub(s)} كلها 100%`],
  week: ['⭐', () => 'نجم الأسبوع'],
  major: ['🎓', s => s === 'acc' ? 'أحسن طالب في المحاسبة' : 'أحسن طالب في نظم المعلومات'],
  rate: ['🎯', () => 'أعلى نسبة إجابات صح'],
  study_time: ['📚', () => 'أكتر واحد ذاكر'],
  site_time: ['⏱️', () => 'أكتر وقت على الموقع'],
  streak: ['🔥', () => 'أطول ستريك'],
};
const Medal = ({ e, off }) => <span aria-hidden="true" style={{ flex: 'none', display: 'grid', placeItems: 'center', width: 44, height: 44, borderRadius: '50%', fontSize: 22, background: 'var(--soft)', border: `2px solid ${off ? 'transparent' : 'var(--pri)'}`, filter: off ? 'grayscale(1)' : 'none', opacity: off ? .55 : 1 }}>{e}</span>;

// how each one is won, where the student stands, and p: how close (0 to 1). No p where it cannot be said without telling others' numbers.
const part = (a, b) => Math.min(1, a / Math.max(b, 1));
function ways(m) {
  const { need } = m, lead = Math.max(m.lead_study || 0, need.study), j = m.major, d = m.done;
  return [
    { k: 'week', title: 'نجم الأسبوع', how: 'أكتر واحد زاد وقت مذاكرته الأسبوع اللي فات عن اللي قبله. الأسبوع بيبدأ السبت.',
      ...(m.week < need.week ? { p: part(m.week, need.week), you: `فاضلك ${dur(need.week - m.week)} مذاكرة الأسبوع ده عشان تدخل المنافسة.` } : { you: `الأسبوع ده ذاكرت ${dur(m.week)}، وانت داخل المنافسة.` }) },
    { k: 'major', title: 'أحسن طالب في التخصص', how: 'أعلى نقط في مواد تخصصك.',
      ...(j ? { p: part(j.me, j.lead), you: `فاضلك ${num(Math.max(j.lead - j.me, 0) + 1)} نقطة وتعدّي الأول.` } : {}) },
    { k: 'study_time', title: 'أكتر واحد ذاكر', how: 'أكتر وقت مذاكرة فعلية.', p: part(m.study, lead), you: `وقت مذاكرتك ${dur(m.study)}، وفاضلك ${dur(Math.max(lead - m.study, 60))}.` },
    { k: 'rate', title: 'أعلى نسبة إجابات صح', how: 'أعلى نسبة إجابات صح من أول مرة.',
      ...(m.answered < need.rate ? { p: part(m.answered, need.rate), you: `فاضلك ${num(need.rate - m.answered)} سؤال عشان تدخل المنافسة.` } : { you: `نسبتك ${m.rate}%.` }) },
    { k: 'site_time', title: 'أكتر وقت على الموقع', how: 'أكتر وقت على الموقع، ووقت الخمول مش محسوب.',
      ...(m.site < need.site ? { p: part(m.site, need.site), you: `فاضلك ${dur(need.site - m.site)} عشان تدخل المنافسة.` } : { you: `وقتك على الموقع ${dur(m.site)}.` }) },
    { k: 'streak', title: 'أطول ستريك', how: `أطول أيام مذاكرة ورا بعض، من ${need.streak} أيام.`,
      ...(m.streak < need.streak ? { p: part(m.streak, need.streak), you: `أطول ستريك ليك: ${m.streak}. عايز ${need.streak} عشان تدخل المنافسة.` } : { you: `أطول ستريك ليك: ${m.streak}.` }) },
    { k: 'done', title: 'خلّص مادة 100%', how: `كل كروت المادة وكويزاتها، وكل أسئلتها تتحل صح، و${need.done}% منها على الأقل صح من أول مرة.`,
      ...(d ? { p: part(d.n, d.of), you: `أقرب مادة ليك ${sub(d.s)}: فاضلك ${num(d.of - d.n)} بين كروت وأسئلة.` } : {}) },
    { k: 'fast', title: 'أسرع واحد يخلّص مادة', how: 'اللي يخلّص المادة 100% في أقل وقت مذاكرة.' },
  ];
}
const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(230px,100%),1fr))', gap: 12, margin: 0, padding: 0, listStyle: 'none' };

export function Badges({ who }) {
  const [v, setV] = useState(null);
  useEffect(() => { let on = true; setV(null); rpc('badges', { p_name: who || null }).then(x => on && setV(x)).catch(() => {}); return () => { on = false; }; }, [who]);
  if (!v || !v.list.length && !v.mine) return null;
  // closest first; the ones with no honest measure go last
  const rest = v.mine?.need ? ways(v.mine).filter(w => w.k === 'done' || w.k === 'fast' && !v.list.some(b => b.k === 'fast') || w.k !== 'fast' && !v.list.some(b => b.k === w.k)).sort((a, b) => (b.p ?? -1) - (a.p ?? -1)) : [];
  return <section className="card col" style={{ gap: 14 }}><h2>البادجات</h2>
    {v.list.length > 0 && <ul style={grid}>{v.list.map(b => BADGES[b.k] && <li key={b.k + b.s} className="row" style={{ gap: 10 }}><Medal e={BADGES[b.k][0]} /><strong style={{ fontWeight: 600, minWidth: 0 }}>{BADGES[b.k][1](b.s)}</strong></li>)}</ul>}
    {rest.length > 0 && <><ul style={{ ...grid, gridTemplateColumns: 'repeat(auto-fill,minmax(min(300px,100%),1fr))', gap: 18 }}>{rest.map(w => <li key={w.k} className="row" style={{ gap: 12, alignItems: 'flex-start' }}><Medal e={BADGES[w.k][0]} off />
      <div className="col" style={{ flex: 1, minWidth: 0, gap: 4, color: 'var(--mut)' }}><strong style={{ fontWeight: 600 }}>{w.title}</strong><span style={{ fontSize: 14 }}>{w.how}</span>{w.you && <span style={{ color: 'var(--ink)' }}>{w.you}</span>}{w.p != null && <Meter p={Math.floor(100 * w.p)} />}</div></li>)}</ul>
      <p className="mut" style={{ fontSize: 14 }}>البادجات بتتحدّث كل 10 دقايق، وكل بادج منافسة بيروح للأول بس.</p></>}
  </section>;
}
