import { onlyEssay } from './only.js';
import { useContext, useEffect, useRef } from 'react';
import { Look } from './looks.jsx';
import { Glass } from './intro.jsx';
import './fx.css';

export function Scene() {
  const look = useContext(Look), ref = useRef(null);
  useEffect(() => { let s, gone; import('./scene3d.js').then(() => { if (!gone) s = window.MTI3D(ref.current, look); }).catch(() => { /* no 3D on this device, or no net: the banner stays without it */ }); return () => { gone = true; s?.stop(); }; }, [look]);
  return <canvas key={look} ref={ref} className="fx3d" aria-hidden="true" />;
}
// the coffee of the tour, the same drawing
export const Cup = () => <div className="fxcup"><Glass n={99} /></div>;
const PICS = import.meta.glob('./pics/*', { eager: true, query: '?url', import: 'default' });
export const pic = n => PICS[`./pics/${n}.svg`];
export const I3 = ({ n }) => <img className="i3" src={PICS[`./pics/${n}.webp`]} alt="" width="30" height="30" />;

const TITLES = { board: ['لوحة الشرف', 'نقطك على مذاكرتك الحقيقية.'], progress: ['تقدمي', 'ذاكرت قد إيه، وناقصك إيه.'], harvest: ['حصادك', 'عملت إيه، في دقيقة.'], numbers: ['تحليل', 'أرقام الموقع كله.'], story: ['كارت الإنجاز', 'شارك اللي وصلتله.'], closing: ['خلّصت الترم', 'مذاكرتك كلها في صفحة واحدة.'], account: ['حسابي', 'مذاكرتك وبياناتك في مكان واحد.'], support: ['الدعم والتقييم', 'بلاغ أو رسالة أو تقييم.'], posts: ['بوستات الدفعة', 'كلمة حلوة بتفرق.'], streak: ['الستريك بتاعك', 'كل يوم مذاكرة بيتحسب.'],
  profile: ['بروفايل الطالب', 'النقط في كل مادة.'], subject: ['يلا نذاكر', 'اختار الطريقة اللي تريحك.'], part: ['المواضيع', 'ذاكر موضوع موضوع.'], easy: ['الشرح الأسهل', 'للمواضيع الصعبة.'], mine: ['غلطاتك', 'ليك انت بس.'], exams: ['الامتحانات', 'امتحن نفسك بوقت.'], lessons: ['شرح المادة', 'السلايد وترجمته والشرح.'], night: ['ليلة الامتحان', 'خريطة بالساعة.'],
  challenges: ['تحديات المذاكرة', 'ساعات مذاكرة كل يوم، ونقط زيادة.'], friends: ['أصحابي', 'ذاكروا سوا، ونافسوا بعض.'], duels: ['اتحدى صاحبك', 'نفس الأسئلة، والأسرع يكسب.'], duel: ['التحدي', 'نفس الأسئلة، والأسرع يكسب.'], stats: ['تحليل الموقع', 'أرقام الموقع.'], admin: ['داشبورد الأدمن', 'إدارة الموقع.'] };
const FOCUS = { flash: 'فلاش كاردز', quiz: 'كويز', mcq: 'أسئلة MCQ', tf: 'صح وغلط', again: 'راجع غلطاتك', weak: 'نقط ضعفك', hard: 'أصعب 10 أسئلة', game: 'لعبة السرعة', essay: 'الأسئلة المقالية', tables: 'جداول', listen: 'اسمع الكروت' };

export function Banner({ page, app }) {
  if (page === 'subject') return <div className="board fxban own"><div><h1 className="en">{app.name}</h1><p>{onlyEssay(app.sub) ? 'الأسئلة المقالي، من الأكتر توقعًا للأقل.' : 'اختار الطريقة اللي تريحك.'}</p></div><img className="bpic" src={pic(app.sub)} alt="" /></div>;
  if (FOCUS[page]) return <div className="board fxstrip"><Cup /><strong>{FOCUS[page]}</strong></div>;
  if (!TITLES[page]) return null;
  const [t, s] = TITLES[page];
  return <div className={`board fxban ${['board', 'progress', 'harvest', 'support', 'exams', 'numbers', 'admin', 'stats'].includes(page) ? 'own' : ''}`}><div><h1>{t}</h1><p>{s}</p></div><div className="fxside"><Scene /></div></div>;
}
