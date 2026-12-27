import { useState } from 'react';
import { Html, num } from './ui.jsx';
import { fmt } from './format.js';
import { SUBJECTS } from './pages.jsx';
import { useAsk, people, Boxes } from './stats.jsx';

// The analysis tab "مش فاهم": the questions students pressed the button on, how many of them, and what they said was not clear
const WHY = [['words', 'كلام السؤال'], ['english', 'الإنجليزي'], ['answer', 'ليه دي الإجابة'], ['slide', 'السلايد مش كفاية']];
export function Confused({ admins }) {
  const [sub, setSub] = useState('all'), [more, setMore] = useState(20), [v, wait] = useAsk('admin_confused', { p_subject: sub === 'all' ? null : sub, p_admins: admins });
  return <><select aria-label="المادة" value={sub} onChange={e => { setSub(e.target.value); setMore(20); }}>{[['all', 'كل المواد'], ...SUBJECTS.map(s => [s[4], s[0]])].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
    {!v ? wait : <><Boxes list={[['طلاب داسوا "مش فاهم"', num(v.users)], ['أسئلة اتداس عليها', num(v.questions)]]} />
      <section className="card col"><h2>الأسئلة اللي مش مفهومة</h2><p className="mut">من أكتر طلاب للأقل. السبب اختياري، فممكن طالب يدوس من غير ما يقول ليه.</p>
        {v.list.slice(0, more).map((x, i) => <div key={x.id} className="line col" style={{ gap: 8 }}>
          <div className="row sp wrap"><strong>{i + 1}. داس عليه {people(x.n)}</strong><span className="row wrap" style={{ gap: 6 }}>{sub === 'all' && <span className="chip en">{SUBJECTS.find(s => s[4] === x.s)?.[0] || x.s}</span>}{x.topic && <span className="chip">{x.topic}</span>}{x.tf && <span className="chip">صح وغلط</span>}</span></div>
          <Html lang="en" style={{ direction: 'ltr', textAlign: 'left', fontWeight: 600 }} h={fmt(x.q, 1)} />{x.code && <pre className="code">{x.code}</pre>}
          {WHY.some(([k]) => x.why[k]) && <div className="row wrap" style={{ gap: 8 }}><span className="mut">ليه:</span>{WHY.filter(([k]) => x.why[k]).map(([k, n]) => <span key={k} className="chip">{n} <strong>{num(x.why[k])}</strong></span>)}</div>}</div>)}
        {!v.list.length && <p>لسه محدش داس "مش فاهم" هنا.</p>}{v.list.length > more && <button className="btn gh" onClick={() => setMore(more + 20)}>اعرض كمان</button>}</section></>}
  </>;
}
