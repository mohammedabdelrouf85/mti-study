import { useState } from 'react';
import { Html, num, Owner } from './ui.jsx';
import { fmt } from './format.js';
import { SUBJECTS } from './pages.jsx';
import { useAsk, people, Boxes } from './stats.jsx';
import { RATES } from './easy.jsx';
import { MOODS } from './mood.jsx';

// The analysis tab "رأي الطلاب": the survey after a study plan, and the faces on the questions
const ASK = [['questions', 'الأسئلة'], ['explain', 'الشرح'], ['plan', 'ترتيب الخطة']];
const name = k => SUBJECTS.find(s => s[4] === k)?.[0] || k;
const Counts = ({ set, n }) => <span className="row wrap" style={{ gap: 6 }}>{set.map(([, e, t], i) => <span key={t} className="chip"><span aria-hidden="true">{e}</span>{t} <strong>{num(n[i])}</strong></span>)}</span>;
const face = n => { const r = RATES.find(x => x[0] === n); return r ? `${r[1]} ${r[2]}` : ''; };
export function Opinions({ admins }) {
  const [sub, setSub] = useState('all'), [more, setMore] = useState(20), [said, setSaid] = useState(20), [v, wait] = useAsk('admin_opinions', { p_subject: sub === 'all' ? null : sub, p_admins: admins });
  return <><select aria-label="المادة" value={sub} onChange={e => { setSub(e.target.value); setMore(20); setSaid(20); }}>{[['all', 'كل المواد'], ...SUBJECTS.map(s => [s[4], s[0]])].map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
    {!v ? wait : <>
      <section className="card col"><div><h2>استبيان آخر خطة المذاكرة</h2><p className="mut">بيظهر للطالب لما يخلّص خطة المادة. اختياري.</p></div>
        {!v.survey.n ? <p>لسه محدش رد.</p> : <>{ASK.map(([k, n]) => <div key={k} className="line row sp wrap" style={{ gap: 8 }}><strong style={{ fontWeight: 600 }}>{n}</strong><Counts set={RATES} n={v.survey[k]} /></div>)}
          {v.survey.list.slice(0, said).map(x => <div key={x.u + x.s} className="line col" style={{ gap: 4 }}><div className="row sp wrap"><strong className="en" style={{ overflowWrap: 'anywhere' }}>{x.u}</strong><Owner u={x.u} /><span className="chip en">{name(x.s)}</span></div>
            <div className="row wrap mut" style={{ gap: '2px 14px' }}>{ASK.filter(([k]) => x[k]).map(([k, n]) => <span key={k}>{n}: {face(x[k])}</span>)}</div>{x.note && <p dir="auto" style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{x.note}</p>}</div>)}
          {v.survey.list.length > said && <button className="btn gh" onClick={() => setSaid(said + 20)}>اعرض كمان</button>}</>}</section>
      <Boxes list={[['طلاب قيّموا أسئلة', num(v.moods.users)], ['تقييمات الأسئلة', num(v.moods.n)]]} />
      <section className="card col"><div><h2>تقييم الأسئلة</h2><p className="mut">من اللي أخد "لا بأس به" أكتر للأقل.</p></div>
        {v.moods.n > 0 && <Counts set={MOODS} n={v.moods.all} />}
        {v.moods.list.slice(0, more).map((x, i) => <div key={x.id} className="line col" style={{ gap: 8 }}>
          <div className="row sp wrap"><strong>{i + 1}. قيّمه {people(x.great + x.mid + x.low)}</strong><span className="row wrap" style={{ gap: 6 }}>{sub === 'all' && <span className="chip en">{name(x.s)}</span>}{x.topic && <span className="chip">{x.topic}</span>}{x.tf && <span className="chip">صح وغلط</span>}</span></div>
          <Html lang="en" style={{ direction: 'ltr', textAlign: 'left', fontWeight: 600 }} h={fmt(x.q, 1)} />{x.code && <pre className="code">{x.code}</pre>}<Counts set={MOODS} n={[x.great, x.mid, x.low]} /></div>)}
        {!v.moods.list.length && <p>لسه محدش قيّم سؤال هنا.</p>}{v.moods.list.length > more && <button className="btn gh" onClick={() => setMore(more + 20)}>اعرض كمان</button>}</section></>}
  </>;
}
