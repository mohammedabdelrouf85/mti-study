import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { Wait, Seg, num, failText, Owner } from './ui.jsx';

// The analysis page: who the support popup appeared to, and who closed it (asked by Raouf). The server refuses it to anyone who is not an admin.
const when = t => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(new Date(t));
const state = x => !x.shown ? 'before' : x.closed ? 'closed' : 'open';
export function SupportSeen() {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), [only, setOnly] = useState('all');
  const load = () => rpc('admin_support_seen').then(x => { setV(x); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); const i = setInterval(() => !document.hidden && load(), 60000); return () => clearInterval(i); }, []);
  if (!v) return <Wait bad={bad} again={load} n={1} />;
  const n = k => v.filter(x => state(x) === k).length, list = only === 'all' ? v : v.filter(x => state(x) === only);
  return <section className="card col"><div><h2>بوب أب الدعم</h2><p className="mut">ظهر لمين، ومين قفله. اللي ظهر من نفسه بس، مش اللي الطالب فتحه من زرار ادعم الموقع.</p></div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(140px,45%),1fr))', gap: 16, textAlign: 'center' }}>{[['ظهر لكام طالب', v.length], ['قفلوه', n('closed')], ['ماقفلوهوش', n('open')], ['قبل ما التسجيل يبدأ', n('before')]].map(([t, c]) => <div key={t}><strong style={{ fontSize: 28 }}>{num(c)}</strong><div className="mut">{t}</div></div>)}</div>
    <p className="mut">«ماقفلوهوش» يعني ظهرله وخرج من الموقع أو من الصفحة من غير ما يقفله، أو لسه مفتوح قدامه. و«قبل ما التسجيل يبدأ» ظهرلهم أو فتحوه بنفسهم قبل ما نسجّل، ومش معروف قفلوه ولا لأ.</p>
    <Seg wrap v={only} set={setOnly} items={[['all', 'الكل'], ['closed', 'قفلوه'], ['open', 'ماقفلوهوش'], ['before', 'قبل التسجيل']]} />
    {!list.length ? <p className="mut">لسه مفيش حد هنا.</p> : <div>{list.map(x => <div key={x.u} className="line row sp wrap" style={{ gap: '2px 14px' }}><strong className="en" style={{ overflowWrap: 'anywhere' }}>{x.u}</strong><Owner u={x.u} />
      <span className="mut">{!x.shown ? 'مش معروف امتى' : <><span>ظهر: </span><span>{when(x.shown)}</span></>}</span>
      <span>{!x.shown ? 'مش معروف' : x.closed ? <><span>✓ قفله: </span><span>{when(x.closed)}</span></> : 'ماقفلوش'}</span></div>)}</div>}</section>;
}
