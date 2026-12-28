import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { Wait, num, pts, dur, failText, Owner } from './ui.jsx';
import { BORN } from './news.js';

// The notes of the admin: all the hours since the site was made, and what every deleted account was. The server refuses it to anyone else.
const stamp = t => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(new Date(t));
const people = n => n === 1 ? 'طالب واحد' : n === 2 ? 'طالبين' : `${num(n)} ${n < 11 && n > 0 ? 'طلاب' : 'طالب'}`, each = (s, n) => n ? `${dur(s / n)} للواحد في المتوسط` : '';
export function Notes() {
  const [v, setV] = useState(null), [bad, setBad] = useState('');
  const load = () => rpc('admin_notes').then(x => { setV(x); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); const i = setInterval(() => !document.hidden && load(), 60000); return () => clearInterval(i); }, []);
  if (!v) return <Wait bad={bad} again={load} n={2} />;
  const [site, study] = v.live, box = [['على الموقع من يوم ما اتعمل', dur(v.site), each(site, v.came)], ['منه مذاكرة', dur(v.study), each(study, v.studied)], ['مذاكرة النهارده', dur(v.today[0]), v.today[1] ? `${people(v.today[1])}، ${each(...v.today)}` : 'لسه محدش ذاكر'], ['مذاكرة آخر 7 أيام', dur(v.week[0]), v.week[1] ? `${people(v.week[1])}، ${each(...v.week)}` : 'لسه محدش ذاكر'],
    ['على الموقع النهارده', dur(v.site_today[0]), people(v.site_today[1])], ['على الموقع آخر 7 أيام', dur(v.site_week[0]), people(v.site_week[1])], ['دخلوا الموقع', people(v.came), `من ${num(v.users)} حساب`], ['منهم ذاكروا', people(v.studied), v.came ? `${Math.round(100 * v.studied / v.came)}% من اللي دخلوا` : '']];
  return <section className="card col" style={{ gap: 18 }}><div><h2>مذكرة الأدمن</h2><p className="mut">كل الطلاب مع بعض، من يوم {stamp(BORN)}.</p></div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(170px,45%),1fr))', gap: 20 }}>{box.map(([a, b, c]) => <div key={a}><div className="mut">{a}</div><strong style={{ fontSize: 'clamp(20px,5.4vw,27px)', lineHeight: 1.35, display: 'block' }}>{b}</strong>{c && <div className="mut">{c}</div>}</div>)}</div>
    <details open={v.gone.length > 0 && v.gone.length < 6}><summary>الحسابات اللي اتمسحت ({num(v.gone.length)})</summary>{v.gone.map(g => <div key={g.u + g.at} className="line"><div className="row sp wrap" style={{ gap: '2px 14px' }}><strong className="en">{g.u}</strong><Owner u={g.u} /><span className="mut">اتمسح {stamp(g.at)}</span></div><p className="mut">{g.u === 'loader_tmp' ? 'حساب مؤقت اتعمل عشان تحميل محتوى مادة Audit واتمسح بعدها، مش طالب.' : g.total === null ? 'اتمسح قبل ما نبدأ نسجل تفاصيل الحسابات، فمعروف اسمه وميعاده بس.' : <>سجّل {stamp(g.from)}. كان معاه {pts(g.total)}، وذاكر {dur(g.study)}، وقعد على الموقع {dur(g.site)}. {g.kept && (g.self ? 'مسح حسابه بنفسه، وبياناته محفوظة.' : 'اتمسح من الأدمن، وبياناته محفوظة.')}</>}</p></div>)}<p className="mut" style={{ paddingTop: 8 }}>{v.gone.length ? 'التفاصيل الكاملة في اليوزرز، تحت "اتمسحوا".' : 'محدش مسح حسابه.'}</p></details></section>;
}
