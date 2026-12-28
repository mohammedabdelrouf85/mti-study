import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { Icon, Meter, num, failText } from './ui.jsx';
import { Goal } from './goal.jsx';
import { isOut, EXAM } from './scope.jsx';

const asked = n => `${num(n)} ${n > 2 && n < 11 ? 'أسئلة' : 'سؤال'}`;
// How ready the student is for the open subject, from real answers only. The server gives it to its owner and to nobody else.
export function Ready({ app }) {
  const { sub, data, go } = app, [r, setR] = useState(null), [bad, setBad] = useState('');
  const load = () => { setBad(''); rpc('readiness').then(x => setR(x[sub] || null)).catch(e => setBad(failText(e))); };
  useEffect(load, [sub]);
  if (!r) return bad ? <section className="card row sp wrap"><p className="mut">{bad}</p><button className="btn gh" onClick={load}>جرّب تاني</button></section> : <section className="card" style={{ minHeight: 150 }}><h2>أنا جاهز قد إيه؟</h2><p className="mut" aria-live="polite">بنحسبها...</p></section>;
  const T = data.extra.topics, weak = r.topics.filter(t => T[t.t] && !isOut(sub, t.t) && t.pct < 100).slice(0, 3), start = l => go('weak', '', l.map(t => t.t));
  return <><section className="card col"><div className="row sp wrap"><h2>أنا جاهز قد إيه؟</h2><span className="chip"><Icon n="lock" s={15} />ليك انت بس</span></div>
    {EXAM[sub] && <p className="mut">محسوبة على أجزاء الامتحان بس.</p>}
    {r.pct === null ? <><p>{r.n ? <>جاوبت على {asked(r.n)} لحد دلوقتي، ودول قليلين على إننا نحكم. </> : 'لسه ماجاوبتش على أسئلة في المادة دي. '}حل <strong>{asked(r.min - r.n)}</strong> كمان وهتظهرلك نسبتك وأضعف 3 مواضيع عندك.</p><button className="btn" onClick={() => go('mcq')} style={{ alignSelf: 'flex-start' }}>حل أسئلة</button></>
      : <><div className="row" style={{ gap: 18 }}><strong className="en" style={{ fontSize: 56, lineHeight: 1.1, flex: 'none' }}>{r.pct}%</strong><div style={{ flex: 1 }}><Meter p={r.pct} /><p style={{ paddingTop: 8 }}>من {asked(r.n)} جاوبت عليهم، {num(r.ok)} منهم صح دلوقتي.</p></div></div>
        {weak.length ? <><h3>أضعف {weak.length > 2 ? '3 مواضيع' : weak.length === 2 ? 'موضوعين' : 'موضوع'} عندك</h3><div>{weak.map(t => <button key={t.t} className="row line wrap" onClick={() => start([t])} style={{ width: '100%', gap: '4px 16px' }}><strong style={{ flex: '1 1 170px', fontWeight: 600 }}>{T[t.t]}</strong><span className="mut">{t.n ? `${num(t.ok)} صح من ${num(t.n)}` : 'لسه ماحلتش فيه'}</span><span style={{ flex: '0 1 130px', minWidth: 90 }}><Meter p={t.pct} /></span><span className="mut en" style={{ width: 40 }}>{t.pct}%</span></button>)}</div>
          <button className="btn" onClick={() => start(weak)} style={{ alignSelf: 'flex-start' }}>{weak.length > 1 ? 'ابدأ بيهم' : 'ابدأ بيه'}</button></> : <p>كل المواضيع مغطياها إجابات صح. راجع غلطاتك وادخل امتحان شامل.</p>}</>}
    <details><summary>بتتحسب إزاي؟</summary><ul className="mut" style={{ margin: 0, paddingBlockStart: 10, paddingInlineStart: 20, display: 'grid', gap: 6 }}><li>كل موضوع ليه وزن على قد أسئلته، والمتوقع جدًا وزنه أعلى.</li><li>الموضوع يبقى جاهز لما تحل فيه عدد كفاية ويبقوا كلهم صح. المادة كلها محتاجة حوالي 120 سؤال متوزعين على مواضيعها.</li><li>آخر إجابة ليك على السؤال هي اللي بتتحسب. والغلطة تتشال لما تصلحها بعد 10 دقايق أو أكتر.</li><li>الأسئلة اللي سبتها فاضية مابتدخلش. والنسبة بتقيس حلّك على الموقع، مش درجتك في الامتحان.</li></ul></details>
  </section><Goal app={app} r={r} /></>;
}

// the questions of a few topics, taken in turn, MCQ before true/false, most expected first
export function inTurn(all, topics) {
  const piles = topics.map(t => all.filter(q => q.t === t)), out = [];
  for (let i = 0; piles.some(p => i < p.length); i++) piles.forEach(p => i < p.length && out.push(p[i]));
  return out;
}
