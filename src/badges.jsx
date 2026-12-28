import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { dur } from './ui.jsx';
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

// how each one is won, and where the student stands
function ways(m) {
  const { need } = m;
  return [
    ['week', 'أكتر واحد زاد وقت مذاكرته الأسبوع اللي فات عن اللي قبله. الأسبوع بيبدأ السبت.', `الأسبوع ده ذاكرت ${dur(m.week)}. أقل حاجة ${dur(need.week)} في الأسبوع.`],
    ['major', 'أعلى نقط في مواد تخصصك.'],
    ['rate', 'أعلى نسبة إجابات صح من أول مرة.', m.answered < need.rate ? `جاوبت ${m.answered} من ${need.rate} سؤال المطلوبين عشان تدخل المنافسة.` : `نسبتك ${m.rate}%.`],
    ['study_time', 'أكتر وقت مذاكرة فعلية.', `وقت مذاكرتك ${dur(m.study)}.`],
    ['site_time', 'أكتر وقت على الموقع، ووقت الخمول مش محسوب.', `وقتك على الموقع ${dur(m.site)}.`],
    ['streak', `أطول أيام مذاكرة ورا بعض، من ${need.streak} أيام.`, `أطول ستريك ليك: ${m.streak}.`],
    ['done', `كل كروت المادة وكويزاتها، وكل أسئلتها تتحل صح، و${need.done}% منها على الأقل صح من أول مرة.`],
    ['fast', 'اللي يخلّص المادة 100% في أقل وقت مذاكرة.'],
  ];
}

export function Badges({ who }) {
  const [v, setV] = useState(null);
  useEffect(() => { let on = true; setV(null); rpc('badges', { p_name: who || null }).then(x => on && setV(x)).catch(() => {}); return () => { on = false; }; }, [who]);
  if (!v || !v.list.length && !v.mine) return null;
  const rest = v.mine ? ways(v.mine).filter(([k]) => k === 'done' || k === 'fast' || !v.list.some(b => b.k === k)) : [];
  const title = k => k === 'done' ? 'خلّص مادة 100%' : k === 'fast' ? 'أسرع واحد يخلّص مادة' : k === 'major' ? 'أحسن طالب في التخصص' : BADGES[k][1]();
  return <section className="card col" style={{ gap: 14 }}><h2>البادجات</h2>
    {v.list.length ? <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(230px,100%),1fr))', gap: 12, margin: 0, padding: 0, listStyle: 'none' }}>
      {v.list.map(b => BADGES[b.k] && <li key={b.k + b.s} className="row" style={{ gap: 10 }}><Medal e={BADGES[b.k][0]} /><strong style={{ fontWeight: 600, minWidth: 0 }}>{BADGES[b.k][1](b.s)}</strong></li>)}</ul>
      : <p className="mut">لسه مفيش بادجات. تحت هتلاقي إزاي تاخدها.</p>}
    {v.mine && <details><summary style={{ cursor: 'pointer', minHeight: 44, display: 'flex', alignItems: 'center', fontWeight: 600 }}>إزاي تاخد البادجات</summary>
      {rest.map(([k, how, you]) => <div key={k} className="row line" style={{ gap: 12, alignItems: 'flex-start' }}><Medal e={BADGES[k][0]} off /><div style={{ minWidth: 0 }}><strong style={{ fontWeight: 600 }}>{title(k)}</strong><div className="mut">{how}</div>{you && <div>{you}</div>}</div></div>)}
      <p className="mut" style={{ paddingTop: 8, fontSize: 14 }}>البادجات بتتحدّث كل 10 دقايق، وكل بادج منافسة بيروح للأول بس.</p></details>}
  </section>;
}
