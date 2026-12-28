import { useEffect, useRef, useState } from 'react';
import { Icon } from './ui.jsx';
import { NIGHT } from './night-maps.js';

// the Pomodoro rounds of the study plan: minutes of study, then minutes of rest
export const ROUNDS = { 25: 5, 45: 15 };
// minutes for one of each step, the numbers of the exam night (night-maps.js) except the slide: 1.5 here (asked by Raouf), 1 there. A full exam takes 60
export const cost = (k, sub) => { const N = NIGHT[sub] || NIGHT.db1; return k === 'lesson' ? 1.5 : k === 'tf' ? 1 / 3 : k === 'essay' ? N.e : k === 'exam' ? 60 : ['mcq', 'due', 'wrong'].includes(k) ? N.q : 1; };
// the counts that can be picked inside a round: smaller ones than usual, so small things can fill it together
export const SHORT = { lesson: [5, 10, 15, 20, 25, 30, 35, 40, 45], due: [5, 10, 15, 20, 30, 40, 60], learn: [10, 20, 30, 40], cards: [10, 20, 30, 40], mcq: [5, 10, 15, 20, 30, 40, 60], tf: [5, 10, 20, 30, 45, 60, 75, 90, 135], wrong: [5, 10, 15, 20, 30, 40, 60], essay: [1, 2, 3, 4, 7], exam: [1] };

const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }, write = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch { /* private window */ } };
// the student's own numbers (asked by Raouf): minutes of study, minutes of a break, and how many breaks. Each break comes after its own study time
export const LIMITS = { len: [5, 180], rest: [1, 60], n: [1, 10] };
export const clamp = (k, v) => Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], Math.round(+v) || LIMITS[k][0]));
// a timer that was started with 25 or 45 keeps no rest and no number: it is one round with its usual break
const restOf = t => t.rest || ROUNDS[t.len], many = t => t.n || 1;
// where a timer is at a time. end: when the first study time ends. The breaks and the next study times follow by themselves
export const at = (t, now = Date.now()) => {
  const L = t.len * 60000, C = L + restOf(t) * 60000, gone = (t.paused || now) - (t.end - L), i = Math.max(0, Math.floor(gone / C)), r = gone - i * C;
  return i >= many(t) ? { phase: 'over', left: 0, i: many(t) - 1 } : r < L ? { phase: 'study', left: L - r, i } : { phase: 'rest', left: C - r, i };
};

// the sound is made ready by the press that starts the round: browsers refuse it otherwise
let ear;
const ready = () => { try { ear ||= new (window.AudioContext || window.webkitAudioContext)(); ear.resume?.(); } catch { /* no sound here */ } };
const ring = () => {
  navigator.vibrate?.([200, 100, 200]); if (!ear) return;
  [0, .25, .5].forEach(w => { const o = ear.createOscillator(), g = ear.createGain(), t = ear.currentTime + w; o.frequency.value = 880; g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(.2, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .2); o.connect(g).connect(ear.destination); o.start(t); o.stop(t + .22); });
};
// focus mode (asked by Raouf): while the study time of a round runs, what calls the student away is hidden. It is part of the timer, so it ends with it
export const focused = t => !!t?.focus && at(t).phase === 'study';
export const round = (len, sub, rest = ROUNDS[len], n = 1) => { ready(); return { len, rest, n, sub, end: Date.now() + len * 60000 }; };

// kept on this device for the account, so it goes on after the page is loaded again
// read while the page is drawn, not after it: focus mode has to be known before anything asks to show itself
const fine = x => x && x.len >= 1 && restOf(x) >= 1 && many(x) >= 1 && x.end > 0;
const load = key => { const x = key && read(key); return !fine(x) || !(x.paused || Date.now() < x.end - x.len * 60000 + many(x) * (x.len + restOf(x)) * 60000 + 3600000) ? null : x; };   // one that ended an hour ago is forgotten
export function useTimer(id) {
  const key = id ? `pomo:${id}` : '', [s, put] = useState(() => ({ key, t: load(key) }));
  if (s.key !== key) put({ key, t: load(key) });
  return [s.key === key ? s.t : null, v => { if (key) write(key, v); put({ key, t: v }); }];
}

const clock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const span = x => x === 1 ? 'دقيقة' : x === 2 ? 'دقيقتين' : `${x} ${x < 11 ? 'دقايق' : 'دقيقة'}`;

// outside the clock, so a press is not lost when the clock is drawn again
const Small = ({ label, icon, on }) => <button onClick={on} aria-label={label} title={label} style={{ width: 44, height: 44, flex: 'none', display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'var(--soft)' }}><Icon n={icon} s={18} /></button>;

// stays at the bottom of every page while a timer runs
export function Clock({ app }) {
  const { timer: t, setTimer, plan, sub } = app, [, tick] = useState(0), was = useRef(''), [said, say] = useState(false);
  useEffect(() => { if (said) { const i = setTimeout(() => say(false), 4000); return () => clearTimeout(i); } }, [said]);
  useEffect(() => { if (!t || t.paused) return; const i = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(i); }, [t]);
  const now = t && at(t), phase = now?.phase || '', step = now ? `${phase} ${now.i}` : '';
  // it rings when the time itself moves on, not when the student skips to the break
  useEffect(() => { const before = was.current; was.current = step; if (before && step && before !== step && !(phase === 'rest' && t.early === now.i + 1)) ring(); }, [step]);
  if (!t) return null;
  const mine = t.sub === sub && plan, done = mine && plan.end, rest = restOf(t), n = many(t);
  const fresh = s => round(t.len, s, rest, n);
  const again = () => {
    if (mine && !done) { setTimer(fresh(sub)); app.runPlan(plan, plan.i); return; }
    if (mine) { app.setPlan(null); app.go('subject'); return; }
    setTimer(fresh(t.sub)); app.open(t.sub);
  };
  const hold = () => { ready(); setTimer(t.paused ? { ...t, end: t.end + Date.now() - t.paused, paused: 0 } : { ...t, paused: Date.now() }); };
  // the time that is running (study or break) starts again from its beginning. A paused timer stays paused
  const redo = () => { ready(); setTimer({ ...t, end: t.end + (phase === 'study' ? t.len : rest) * 60000 - at(t).left }); };
  const skip = () => setTimer({ ...t, end: t.end - at(t).left, paused: 0, early: now.i + 1 });
  const focus = () => { say(!t.focus); setTimer({ ...t, focus: !t.focus }); };
  return <div className={`pomo card ${phase === 'study' && !done ? '' : 'big'}`} role="group" aria-label="تايمر المذاكرة">
    <div className="row wrap" style={{ gap: 8, justifyContent: 'center' }}>
      <span className="col" style={{ gap: 0, alignItems: 'center', lineHeight: 1.25 }}><strong role="timer" className="en" style={{ fontSize: 22, fontVariantNumeric: 'tabular-nums' }}>{phase === 'over' ? '0:00' : clock(now.left)}</strong><span className="mut" style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{phase === 'over' ? '' : t.paused ? 'واقف' : phase === 'study' ? 'مذاكرة' : 'راحة'}{phase !== 'over' && n > 1 && <bdi className="en" dir="ltr" style={{ margin: '0 4px' }}>{now.i + 1}/{n}</bdi>}</span></span>
      {phase !== 'over' && <Small label={t.paused ? 'كمّل التايمر' : 'وقّف التايمر'} icon={t.paused ? 'play' : 'pause'} on={hold} />}
      {phase !== 'over' && <Small label={phase === 'study' ? 'عيد وقت المذاكرة من الأول' : 'عيد الراحة من الأول'} icon="redo" on={redo} />}
      {(t.paused || phase !== 'study') && <Small label="اقفل التايمر" icon="x" on={() => setTimer(null)} />}
      {phase === 'study' && <button className="focusbtn" onClick={focus} aria-pressed={!!t.focus}><Icon n="focus" s={18} />فوكس مود</button>}
    </div>
    <p role="status" className="mut focussay">{said && t.focus && phase === 'study' ? 'الإشعارات والأونلاين مستخبيين لحد ما وقت المذاكرة يخلص.' : ''}</p>
    <div aria-live="polite">{phase === 'study' && done && <div className="col" style={{ gap: 8, alignItems: 'center' }}><p>خلصت خطتك قبل الوقت. عاش!</p><button className="btn" onClick={skip}>ابدأ الراحة</button></div>}
      {phase === 'rest' && <p>{t.early === now.i + 1 ? 'وقت الراحة.' : `خلصت مذاكرة ${span(t.len)}.`} قوم خد راحة {span(rest)}.</p>}
      {phase === 'over' && <div className="col" style={{ gap: 8, alignItems: 'center' }}><p>الراحة خلصت.</p><button className="btn" onClick={again}>جولة جديدة</button></div>}</div>
  </div>;
}
