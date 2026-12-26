import { useEffect, useRef, useState } from 'react';
import { EN } from './lang.js';
import { Icon, Seg } from './ui.jsx';
import { LOOKS } from './looks.jsx';
import './intro.css';

// The tour of the site, over a coffee. Every step pours some more into the glass, so the glass is also the progress.
// The small screens are drawn with the site's own colours, so they follow the look the student chose. They show how a page works, never anyone's numbers.
const K = id => `tour:${id}`;
export const toured = id => { try { return !!localStorage.getItem(K(id)); } catch { return true; } };
const done = id => { try { localStorage.setItem(K(id), '1'); } catch { /* private window */ } };

const Win = ({ c = '', children }) => <div className={`win ${c}`}>{children}</div>;
const Lesson = () => <Win c="w-lesson"><div className="mslide" dir="ltr"><b>Primary Key</b><table><tbody><tr><th>ID</th><th>Name</th></tr><tr><td>101</td><td>Ahmed</td></tr><tr><td>102</td><td>Menna</td></tr><tr><td>103</td><td>Ahmed</td></tr></tbody></table></div>
  <div className="mplay"><span className="pw"><Icon n="play" s={16} /></span><span className="wave">{[5, 9, 14, 8, 12, 16, 10, 6, 13, 9, 15, 7, 11, 5].map((h, i) => <i key={i} style={{ height: h, '--i': i }} />)}</span></div>
  <ul><li>رقم مايتكررش أبدًا</li><li>ومايبقاش فاضي</li><li>الاسم ممكن يتكرر، الرقم لأ</li></ul></Win>;
const Cards = () => <div className="deck"><i /><i /><div className="flip"><div className="side"><strong className="en">What is a foreign key?</strong><span className="tap">اقلب الكارت</span></div><div className="side back"><p>عمود في جدول، بيشاور على المفتاح الأساسي في جدول تاني.</p><div className="two"><span>لسه بتعلمها</span><span className="yes"><Icon n="tick" s={15} />حفظتها</span></div></div></div></div>;
const Quest = () => <Win c="w-quest"><strong className="en q1">Which command reads data from a table?</strong>{[['INSERT', 'no'], ['SELECT', 'yes'], ['DELETE', '']].map(([t, k]) => <div key={t} className={`mopt ${k}`} dir="ltr"><span className="en">{t}</span>{k && <Icon n={k === 'yes' ? 'tick' : 'x'} s={17} />}</div>)}<p className="mwhy"><b>ليه غلط؟</b> الأمر ده بيضيف صف جديد، مش بيقرا.</p></Win>;
const Exam = () => <><Win c="w-exam"><div className="row sp"><b>امتحان شامل</b><Icon n="clock" s={18} /></div><div className="mline" /><div className="mline s" />{[0, 1, 2].map(i => <div key={i} className="mrow"><i className={i === 1 ? 'on' : ''} /><span /></div>)}</Win>
  <div className="shot"><div className="note2" dir="ltr">1NF: no groups<br />2NF: full key<br />3NF: key only</div><svg viewBox="0 0 24 24" className="marks" aria-hidden="true"><path d="M4 13l5 5L20 6" /></svg><span className="snap"><Icon n="cam" s={20} /></span></div></>;
const Night = () => <Win c="w-night"><b className="ruq">معاك كام ساعة؟</b><div className="hrs">{[2, 3, 4, 6, 8, 10].map(h => <span key={h} className={h === 4 ? 'on' : ''}>{h}</span>)}</div><ol>{[['book', 'الشرح'], ['cards', 'الكروت'], ['list', 'الأسئلة'], ['cup2', 'راحة وقهوة'], ['clock', 'بروفة بالوقت']].map(([i, t], n) => <li key={t} style={{ '--i': n }}><span><Icon n={i} s={16} /></span>{t}</li>)}</ol></Win>;
const Game = () => <div className="pod">{[['🥈', 'التاني', 88], ['🥇', 'الأول', 124], ['🥉', 'التالت', 64]].map(([m, t, h], i) => <div key={t} style={{ '--h': `${h}px`, '--i': [1, 2, 0][i] }}><i>{m}</i><span>{t}</span></div>)}<b className="tvs"><Icon n="bolt" s={18} />تحدي اتنين</b></div>;

// what matters most comes first
const STEPS = [
  [null, 'اعمل قهوتك، والفاينل علينا', 'شرح وكروت وأسئلة وامتحانات لكل المواد، في مكان واحد وببلاش. خد جولة سريعة، وكل خطوة هتصبّلك شوية.'],
  [Lesson, 'افهمها قبل ما تحفظها', 'سلايدات المادة نفسها، ومعاها الترجمة والخلاصة في نقط. وفي سلايدات بتتشرح قدامك بالصوت والحركة.'],
  [Cards, 'عشر كروت مع كل كوباية', 'اقلب الكارت وشوف نفسك حافظه ولا لسه. وبعد كل 10 كروت كويز صغير يثبّت المعلومة ونقطك.'],
  [Quest, 'ابدأ بالأهم', 'مش أقل من 1500 سؤال في كل مادة، مترتبين من الأهم للأقل. ولو غلطت، هتعرف ليه وترجع تصلّحها.'],
  [Exam, 'جرّب الفاينل قبل الفاينل', '10 امتحانات شاملة لكل مادة، بالوقت. والمقالي حلّه في ورقة وصوّره، والذكاء الاصطناعي يصححه.'],
  [Night, 'ليلة الامتحان من غير توتر', 'قول معاك كام ساعة، وخد خريطة ماشية بالدقيقة، وفيها وقت للقهوة. بتفتح قبل كل امتحان بـ 24 ساعة.'],
  [Game, 'ذاكر، والعب، واكسب', 'وقتك وإجاباتك عليهم نقط. اتحدى صاحبك في نفس الأسئلة، وزاحم على المراكز الأولى كل يوم.'],
  [null, 'القهوة جاهزة. وانت؟', 'مزيكا هادية في الخلفية، وشكل الموقع على مزاجك. اختار اللي يفتح نفسك، وابدأ.']];
const LAST = STEPS.length - 1;

export function Glass({ n: at }) {
  const n = Math.min(at, LAST);
  const y = 158 - 86 * n / LAST;
  return <svg className={`glass ${n ? '' : 'first'}`} viewBox="0 0 220 240" aria-hidden="true">
    <defs><linearGradient id="cof" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#7a4322" /><stop offset=".35" stopColor="#4a2413" /><stop offset="1" stopColor="#2a120a" /></linearGradient><clipPath id="in"><path d="M46 52h108l-11 134q-1 10-11 10H68q-10 0-11-10z" /></clipPath></defs>
    <ellipse cx="102" cy="214" rx="92" ry="15" className="saucer" /><ellipse cx="102" cy="210" rx="58" ry="8" className="saucer in" />
    <path d="M150 82c44-8 48 66-4 66" className="ear" /><path d="M46 52h108l-11 134q-1 10-11 10H68q-10 0-11-10z" className="body" />
    <g clipPath="url(#in)"><g className="fill" style={{ transform: `translateY(${y}px)` }}><path className="surf" d="M-60 6q14-7 28 0t28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0V170H-60z" fill="url(#cof)" /><path className="foam" d="M-60 6q14-7 28 0t28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0v9H-60z" />{n === LAST && <g className="bubs"><circle cx="70" cy="8" r="4" /><circle cx="92" cy="11" r="2.500" /><circle cx="118" cy="8" r="3.500" /><circle cx="137" cy="11" r="2" /></g>}</g></g>
    <path d="M62 66l7 108" className="shine" /><path d="M46 52h108" className="rim" />
    <g className="steam"><path d="M78 40c-10-12 8-18 0-32" /><path d="M102 38c-10-13 9-20 0-36" /><path d="M126 40c-10-12 8-18 0-32" /></g>
    {n > 0 && <rect key={n} className="pour" x="97" y="-60" width="8" height="250" rx="4" />}
  </svg>;
}
// the Turkish coffee pot of the first screen
const Pot = () => <svg className="pot" viewBox="0 0 240 150" aria-hidden="true"><path d="M136 62L232 40" stroke="#8a5633" strokeWidth="11" strokeLinecap="round" /><path d="M48 30h84l-6 22q18 26 16 58-1 18-20 18H58q-19 0-20-18-2-32 16-58z" fill="#c0713c" /><path d="M48 30L30 24l12 24z" fill="#c0713c" /><path d="M56 60q-10 22-8 46" stroke="#f0b27e" strokeWidth="6" strokeLinecap="round" fill="none" /><path d="M54 52h72" stroke="#8d4a22" strokeWidth="5" /><ellipse cx="90" cy="30" rx="42" ry="7" fill="#3b1c0f" /></svg>;

export function Intro({ app, close: shut }) {
  const [n, setN] = useState(0), box = useRef(null), next = useRef(null), x0 = useRef(null), [Scene, title, text] = STEPS[n], big = !Scene;
  const close = () => { done(app.me.id); shut(); }, move = d => { const to = n + d; if (to > LAST) close(); else if (to >= 0) setN(to); }, live = useRef({}); live.current = { close, move };
  useEffect(() => {
    const was = document.activeElement, keep = document.body.style.overflow; document.body.style.overflow = 'hidden'; next.current.focus({ preventScroll: true });
    const k = e => {
      if (e.key === 'Escape') live.current.close(); else if (e.key === (EN ? 'ArrowRight' : 'ArrowLeft')) live.current.move(1); else if (e.key === (EN ? 'ArrowLeft' : 'ArrowRight')) live.current.move(-1);
      else if (e.key === 'Tab') { const l = [...box.current.querySelectorAll('button')], a = document.activeElement, to = !box.current.contains(a) ? l[0] : e.shiftKey && a === l[0] ? l.at(-1) : !e.shiftKey && a === l.at(-1) ? l[0] : null; if (to) { e.preventDefault(); to.focus(); } }
    };
    addEventListener('keydown', k); return () => { removeEventListener('keydown', k); document.body.style.overflow = keep; was?.focus?.({ preventScroll: true }); };
  }, []);
  const swipe = e => { const d = e.changedTouches[0].clientX - x0.current; if (Math.abs(d) > 50) { const to = (d > 0) === !EN ? 1 : -1; if (n + to <= LAST) move(to); } };
  return <div className="tourveil" onClick={e => e.target === e.currentTarget && close()}><div ref={box} role="dialog" aria-modal="true" aria-label="جولة في الموقع" className={`tour ${big ? 'big' : ''}`} onTouchStart={e => { x0.current = e.touches[0].clientX; }} onTouchEnd={swipe}>
    <div className="stage" aria-hidden="true"><span className="ring" /><span className="ring b" />{Scene && <div className="scene" key={n}><Scene /></div>}{n === 0 && <><span className="stream" /><Pot /></>}<div className="cup"><Glass n={n} /></div></div>
    <div className="talk"><div className="row sp"><span className="mut">{n ? `${n} من ${LAST}` : 'MTI-Study'}</span><button className="skip" onClick={close}>{n < LAST ? 'تخطي' : 'اقفل'}</button></div>
      <div className="words" key={n} aria-live="polite"><h2 className="ruq">{title}</h2><p>{text}</p>
        {n === LAST && <div className="mood"><div className="dots7" role="group" aria-label="شكل الموقع">{Object.keys(LOOKS).map(k => <button key={k} className={`sw ${k} ${app.theme === 'light' ? 'light' : ''}`} aria-label={LOOKS[k][0]} title={LOOKS[k][0]} aria-pressed={app.look === k} onClick={() => app.setLook(k)} />)}</div><Seg v={app.theme} set={app.setTheme} items={[['dark', 'دارك'], ['light', 'لايت']]} /></div>}</div>
      <div className="row steps2">{n > 0 && <button className="btn gh" onClick={() => move(-1)}>رجوع</button>}<button ref={next} className="btn" onClick={() => move(1)}>{!n ? 'ابدأ الجولة' : n < LAST ? 'التالي' : 'يلا نذاكر'}</button></div></div>
  </div></div>;
}
