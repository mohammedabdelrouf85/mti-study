import { useEffect, useState } from 'react';
import { useKept } from './spot.js';
import { rpc } from './api.js';
import { Icon, Html, Seg, Wait, failText } from './ui.jsx';
import { fmt } from './format.js';
import { EN } from './lang.js';
import { noMcq } from './only.js';

// What the class misses most in this subject, explained again in an easier way from sources outside the course. What many students missed comes first, with its share of wrong answers. The rest are the hard topics of the subject, with pct null: no number is shown for them.
export const RATES = [[3, '😍', 'جيد'], [2, '🙂', 'متوسط'], [1, '😕', 'ضعيف']];

export function EasyCard({ app }) {
  const [list, setList] = useState([]), { sub } = app, real = list.some(x => x.pct != null);
  useEffect(() => { let on = true; setList([]); rpc('easy_list', { p_subject: sub }).then(l => on && setList(l)).catch(() => { /* the page works without it */ }); return () => { on = false; }; }, [sub]);
  return list.length > 0 && <button className="card row cover" onClick={() => app.go('easy')} style={{ gap: 16, width: '100%' }}><span aria-hidden="true" style={{ fontSize: 30, lineHeight: 1 }}>🎯</span><span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>{real ? 'أكتر حاجات الدفعة بتقع فيها' : 'أكتر حاجات ممكن تقع فيها'}</strong><span className="mut">شرح تاني أسهل، للمواضيع دي بس</span></span></button>;
}

export function Easy({ app }) {
  const { sub, name, go } = app, [list, setList] = useState(null), [bad, setBad] = useState('');
  const load = () => { setBad(''); app.flush().then(() => rpc('easy_list', { p_subject: sub })).then(setList).catch(e => setBad(failText(e))); };
  useEffect(load, [sub]);
  const real = list?.filter(x => x.pct != null) || [], rest = list?.filter(x => x.pct == null) || [];
  return <><button onClick={() => go('subject')} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)' }}><Icon n="back" s={18} /><span className="en">{name}</span></button>
    <p>المواضيع الصعبة بس، بشرح أسهل من مصادر تانية.</p>
    {!list ? <Wait bad={bad} again={load} /> : list.length ? [[real, 'الدفعة بتقع فيها', 'مترتبة من أكتر موضوع وقعوا فيه للأقل.'], [rest, real.length ? 'ممكن تقع فيها كمان' : 'ممكن تقع فيها', 'إجابات الدفعة هنا لسه قليلة. كل ما يحلوا، الترتيب بيمشي من الأكتر للأقل.']].map(([l, t, say]) => l.length > 0 && <section key={t} className="col" style={{ gap: 14 }}><div><h2>{t}</h2><p className="mut">{say}</p></div>{l.map(x => <Topic key={x.id} app={app} x={x} />)}</section>) : <p className="card">لسه مفيش شرح هنا.</p>}</>;
}

function Topic({ app, x }) {
  const [say, steps, trap] = x.data[EN ? 'en' : 'ar'], [open, setOpen] = useKept(`easy.${x.id}`, false);
  return <details className="card topic" open={open} onToggle={e => setOpen(e.currentTarget.open)}><summary className="row wrap" style={{ gap: '4px 14px' }}><span style={{ flex: '1 1 200px' }}><strong className="en" style={{ display: 'block', fontSize: 18, fontWeight: 600, textAlign: 'right' }}>{x.title[0]}</strong><Html as="span" lang="ar" className="mut" h={fmt(x.title[1])} /></span>{x.pct != null && <span className="mut">{x.pct}% من الإجابات غلط</span>}{x.mine > 0 && <span className="chip">وقعت فيه انت كمان</span>}<Icon n="back" s={18} /></summary>
    <div className="col easy" style={{ gap: 14, paddingTop: 12 }}><Html as="p" h={fmt(say)} style={{ fontSize: 18 }} />
      <ol>{steps.map((s, i) => <Html as="li" key={i} h={fmt(s)} />)}</ol>
      <pre className="code">{x.data.ex}</pre>
      <p className="note"><strong>خد بالك: </strong><Html as="span" h={fmt(trap)} /></p>
      <div className="row wrap sp"><button className="btn" onClick={() => app.go('part', '', 'p:' + x.id)}>{noMcq(app.sub) ? 'ذاكر الموضوع' : 'حل أسئلته'}</button><a className="mut en" href={x.data.src[1]} target="_blank" rel="noopener noreferrer" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>{x.data.src[0]}</a></div>
      <Vote app={app} x={x} /></div></details>;
}

function Vote({ app, x }) {
  const [what, setWhat] = useState('explain'), [sent, setSent] = useState(x.votes), [pick, setPick] = useState(0), [busy, setBusy] = useState(false), v = pick || sent[what] || 0, done = !pick && sent[what] > 0;
  const send = () => app.act(async () => { await rpc('easy_rate', { p_part: x.id, p_what: what, p_rate: v }); setSent(s => ({ ...s, [what]: v })); setPick(0); }, setBusy);
  return <div className="vote col"><strong>رأيك إيه؟</strong><Seg v={what} set={k => { setWhat(k); setPick(0); }} items={[['explain', 'الشرح'], ['questions', 'الأسئلة']]} />
    <div className="faces" role="group" aria-label="رأيك إيه؟">{RATES.map(([n, e, t]) => <button key={n} aria-pressed={v === n} disabled={busy} onClick={() => setPick(n)}><span aria-hidden="true">{e}</span>{t}</button>)}</div>
    <div className="row wrap"><button className="btn" disabled={busy || !v || done} onClick={send}>ابعت</button><span role="status" className="mut">{done ? 'وصل، شكرًا.' : ''}</span></div></div>;
}
