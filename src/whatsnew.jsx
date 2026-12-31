// The big update, told once to every student (asked by Raouf, 2026-12-28). Once per student, not per device:
// what was seen is kept on the account itself, and on the device in case the net drops.
import { sb } from './api.js';

const ID = '2026-12-28', K = id => `news:${id}`;
const ISA = Date.parse('2026-12-29T08:00:00Z'), END = Date.parse('2027-01-04T00:00:00+02:00');   // the ISA lines end when its final starts, the whole popup a few days later

// asking whether it is due also marks it as seen: it is shown at once
export async function newsDue(me) {
  if (Date.now() > END) return false;
  try { if (localStorage.getItem(K(me.id)) === ID) return false; } catch { /* private window */ }
  const { data: { session } } = await sb.auth.getSession(); if (!session) return false;
  const seen = session.user.user_metadata?.news === ID;
  try { localStorage.setItem(K(me.id), ID); } catch { /* private window */ }
  if (seen) return false;
  sb.auth.updateUser({ data: { news: ID } }).catch(() => { /* the device still remembers */ });
  return true;
}

const NEWS = [
  ['💡', '"مش فاهم؟": شرح لأي سؤال وقفت عنده'],
  ['🎧', 'اسمع كروت نظم المعلومات في السكة، وباقي المواد جاية'],
  ['🔁', 'أسئلتك الغلط بترجعلك لحد ما تثبت'],
  ['🎯', 'هدف النهارده، والدرجة اللي عايز توصلها'],
  ['⏱️', 'تايمر مذاكرة وفوكس مود'],
  ['📝', 'نوتس وملخصات في كل مادة'],
  ['🙋', 'اسأل زميلك، وبوستات الدفعة'],
  ['👥', 'أصحابك وترتيبكم وتحدياتكم'],
  ['⚡', 'ستريك، بادجات، تحديات مذاكرة، وعجلة حظ'],
  ['📊', 'حصاد اليوم والأسبوع والشهر'],
];

export function WhatsNew({ app, close }) {
  const isa = app.me.subs?.isa?.version && Date.now() < ISA;
  return <div className="veil pop" onClick={e => e.target === e.currentTarget && close()}><div role="dialog" aria-modal="true" aria-labelledby="news-title" className="card col" style={{ margin: 'auto', maxWidth: 660, width: '100%', gap: 9, padding: '12px 16px 16px' }}>
    <div className="row sp" style={{ alignItems: 'flex-start' }}><h2 id="news-title" className="ruq" style={{ fontSize: 23, lineHeight: 1.5, paddingTop: 5 }}>🔥 تحديث كبير: ركّز على اللي جاي في الامتحان</h2><button aria-label="اقفل" onClick={close} style={{ flex: 'none', width: 44, height: 44, fontSize: 24, color: 'var(--mut)' }}>✕</button></div>
    {isa && <p style={{ border: '2px solid var(--pri)', borderRadius: 12, padding: '6px 12px', fontWeight: 700, lineHeight: 1.65, fontSize: 15 }}>🚨 نظم المعلومات: شابتر 3 و4 و5 بس في الخطط ومراجعة ليلة الامتحان</p>}
    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(270px,100%),1fr))', gap: '3px 16px', fontSize: 14.5 }}>{NEWS.map(([icon, text]) => <li key={icon} className="row" style={{ alignItems: 'flex-start', gap: 8, lineHeight: 1.6 }}><span aria-hidden="true" style={{ flex: 'none', width: 26, textAlign: 'center' }}>{icon}</span><span>{text}</span></li>)}</ul>
    <strong style={{ textAlign: 'center', fontSize: 16 }}>افتح مادتك وابدأ بأول 10 دقايق 💪</strong>
    {isa ? <button className="btn" autoFocus onClick={() => { close(); app.open('isa'); }}>يلا نذاكر نظم المعلومات 🚀</button>
      : <button className="btn" autoFocus onClick={close}>يلا نذاكر 🚀</button>}
  </div></div>;
}
