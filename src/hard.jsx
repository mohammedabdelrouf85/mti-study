import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { Html, num } from './ui.jsx';
import { fmt } from './format.js';

// The 10 questions the class gets wrong most in this subject, counted again every day. No name and no answer: solving shows it.
export function HardCard({ app }) {
  const [list, setList] = useState(null), [more, setMore] = useState(false), { sub, data } = app;
  useEffect(() => { let on = true; setList(null); app.flush().then(() => rpc('hardest', { p_subject: sub })).then(l => on && setList(l)).catch(() => { /* the page works without it */ }); return () => { on = false; }; }, [sub]);
  const qs = (list || []).map(x => ({ ...x, q: data.all.find(q => q.id === x.id) })).filter(x => x.q);
  return list && <section className="card col" style={{ gap: 6 }}>
    <div className="row sp wrap"><div style={{ flex: '1 1 220px' }}><h2><span aria-hidden="true">🔥</span> أصعب 10 أسئلة في المادة</h2><p className="mut">أكتر أسئلة الدفعة بتغلط فيها. بتتجدد كل يوم.</p></div>{qs.length > 0 && <button className="btn" onClick={() => app.go('hard', 'all')}>حلهم</button>}</div>
    {!qs.length ? <p className="mut">لسه الإجابات هنا قليلة. أول ما الدفعة تحل أكتر، الأسئلة هتظهر.</p> : <>
      {qs.slice(0, more ? 10 : 3).map((x, i) => <div key={x.id} className="row line" style={{ gap: 12, alignItems: 'flex-start' }}><strong className="mut" style={{ width: 24, flex: 'none', textAlign: 'center' }}>{num(i + 1)}</strong>
        <div className="col" style={{ flex: 1, minWidth: 0, gap: 4 }}><Html lang="en" style={{ direction: 'ltr', textAlign: 'left', fontWeight: 600, overflowWrap: 'anywhere' }} h={fmt(x.q.q, 1)} />{x.q.code && <pre className="code">{x.q.code}</pre>}
          <div className="row wrap" style={{ gap: 8 }}><span className="mut">{x.pct}% من الإجابات غلط</span>{x.q.tf && <span className="chip">صح وغلط</span>}{app.me.qs[x.id] === 0 && <span className="chip">وقعت فيه انت كمان</span>}</div></div></div>)}
      {qs.length > 3 && <button className="btn gh" onClick={() => setMore(!more)} style={{ alignSelf: 'center' }}>{more ? 'اقفل' : 'اعرض كلهم'}</button>}</>}</section>;
}
