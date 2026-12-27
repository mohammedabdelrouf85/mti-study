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
// where a round is at a time. The rest follows the study by itself
export const at = (t, now = Date.now()) => { const n = t.paused || now, study = t.end - n, rest = study + ROUNDS[t.len] * 60000; return study > 0 ? { phase: 'study', left: study } : rest > 0 ? { phase: 'rest', left: rest } : { phase: 'over', left: 0 }; };

// the sound is made ready by the press that starts the round: browsers refuse it otherwise
let ear;
const ready = () => { try { ear ||= new (window.AudioContext || window.webkitAudioContext)(); ear.resume?.(); } catch { /* no sound here */ } };
const ring = () => {
  navigator.vibrate?.([200, 100, 200]); if (!ear) return;
  [0, .25, .5].forEach(w => { const o = ear.createOscillator(), g = ear.createGain(), t = ear.currentTime + w; o.frequency.value = 880; g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(.2, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .2); o.connect(g).connect(ear.destination); o.start(t); o.stop(t + .22); });
};
// focus mode (asked by Raouf): while the study time of a round runs, what calls the student away is hidden. It is part of the timer, so it ends with it
export const focused = t => !!t?.focus && at(t).phase === 'study';
export const round = (len, sub) => { ready(); return { len, sub, end: Date.now() + len * 60000 }; };

// kept on this device for the account, so it goes on after the page is loaded again
// read while the page is drawn, not after it: focus mode has to be known before anything asks to show itself
const load = key => { const x = key && read(key); return !x || !ROUNDS[x.len] || !(x.paused || Date.now() < x.end + (ROUNDS[x.len] + 60) * 60000) ? null : x; };   // a round that ended an hour ago is forgotten
export function useTimer(id) {
  const key = id ? `pomo:${id}` : '', [s, put] = useState(() => ({ key, t: load(key) }));
  if (s.key !== key) put({ key, t: load(key) });
  return [s.key === key ? s.t : null, v => { if (key) write(key, v); put({ key, t: v }); }];
}

const clock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// stays at the bottom of every page while a round runs
export function Clock({ app }) {
  const { timer: t, setTimer, plan, sub } = app, [, tick] = useState(0), was = useRef(''), [said, say] = useState(false);
  useEffect(() => { if (said) { const i = setTimeout(() => say(false), 4000); return () => clearTimeout(i); } }, [said]);
  useEffect(() => { if (!t || t.paused) return; const i = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(i); }, [t]);
  const now = t && at(t), phase = now?.phase || '';
  useEffect(() => { const before = was.current; was.current = phase; if (before === 'study' && phase === 'rest' && !t.early || before === 'rest' && phase === 'over') ring(); }, [phase]);
  if (!t) return null;
  const mine = t.sub === sub && plan, done = mine && plan.end, rest = ROUNDS[t.len];
  const again = () => {
    if (mine && !done) { setTimer(round(t.len, sub)); app.runPlan(plan, plan.i); return; }
    if (mine) { app.setPlan(null); app.go('subject'); return; }
    setTimer(round(t.len, t.sub)); app.open(t.sub);
  };
  const hold = () => { ready(); setTimer(t.paused ? { ...t, end: t.end + Date.now() - t.paused, paused: 0 } : { ...t, paused: Date.now() }); };
  const focus = () => { say(!t.focus); setTimer({ ...t, focus: !t.focus }); };
  const Small = ({ label, icon, on }) => <button onClick={on} aria-label={label} style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'var(--soft)' }}><Icon n={icon} s={18} /></button>;
  return <div className={`pomo card ${phase === 'study' && !done ? '' : 'big'}`} role="group" aria-label="تايمر المذاكرة">
    <div className="row" style={{ gap: 10, justifyContent: 'center' }}>
      <span className="col" style={{ gap: 0, alignItems: 'center', lineHeight: 1.25 }}><strong role="timer" className="en" style={{ fontSize: 22, fontVariantNumeric: 'tabular-nums' }}>{phase === 'over' ? '0:00' : clock(now.left)}</strong><span className="mut" style={{ fontSize: 13 }}>{phase === 'over' ? '' : t.paused ? 'واقف' : phase === 'study' ? 'مذاكرة' : 'راحة'}</span></span>
      {phase !== 'over' && <Small label={t.paused ? 'كمّل التايمر' : 'وقّف التايمر'} icon={t.paused ? 'play' : 'pause'} on={hold} />}
      {(t.paused || phase !== 'study') && <Small label="اقفل التايمر" icon="x" on={() => setTimer(null)} />}
      {phase === 'study' && <button className="focusbtn" onClick={focus} aria-pressed={!!t.focus}><Icon n="focus" s={18} />فوكس مود</button>}
    </div>
    <p role="status" className="mut focussay">{said && t.focus && phase === 'study' ? 'الإشعارات والأونلاين مستخبيين لحد ما وقت المذاكرة يخلص.' : ''}</p>
    <div aria-live="polite">{phase === 'study' && done && <div className="col" style={{ gap: 8, alignItems: 'center' }}><p>خلصت خطتك قبل الوقت. عاش!</p><button className="btn" onClick={() => setTimer({ ...t, end: Date.now(), paused: 0, early: true })}>ابدأ الراحة</button></div>}
      {phase === 'rest' && <p>{t.early ? 'وقت الراحة.' : `خلصت الـ ${t.len} دقيقة.`} قوم خد راحة {rest} {rest < 11 ? 'دقايق.' : 'دقيقة.'}</p>}
      {phase === 'over' && <div className="col" style={{ gap: 8, alignItems: 'center' }}><p>الراحة خلصت.</p><button className="btn" onClick={again}>جولة جديدة</button></div>}</div>
  </div>;
}
