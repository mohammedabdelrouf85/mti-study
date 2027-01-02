import { useEffect, useRef, useState } from 'react';
import { shows, show } from './api.js';
import { Icon, failText } from './ui.jsx';
import './show.css';

const RATES = [1, 1.25, 1.5], SLOWER = ['money', 'cost', 'prog'], clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
// 0.75 is only for the subjects whose exam was still ahead when it was added: a finished subject stays as it was
// a moment of silence, played inside the tap: phones then let the same player start later, when the voice has arrived
const HUSH = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

// the animated explanation of a slide, when it has one. Nothing is downloaded before the student asks for it
export function Show({ id, label = 'اسمع الشرح بالصوت والحركة' }) {
  const [info, setInfo] = useState(null), [st, setSt] = useState('off'), [bad, setBad] = useState(''), [full, setFull] = useState(false), [small, setSmall] = useState(false), [rate, setRate] = useState(1);
  const root = useRef(null), box = useRef(null), stage = useRef(null), say = useRef(null), bar = useRef(null), au = useRef(null), sc = useRef(null), alive = useRef(true);
  useEffect(() => { let on = true; shows(id.split('_')[0]).then(s => on && setInfo(s[id] || null)); return () => { on = false; }; }, [id]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; const a = au.current; if (a) { a.pause(); if (a.src.startsWith('blob:')) URL.revokeObjectURL(a.src); } }; }, []);
  const draw = () => { const a = au.current; sc.current.render(a.currentTime); if (bar.current) bar.current.value = 1000 * a.currentTime / (a.duration || 1); };
  // the picture follows the clock of the voice
  useEffect(() => { if (st !== 'on') return; let f = requestAnimationFrame(function go() { draw(); f = requestAnimationFrame(go); }); return () => cancelAnimationFrame(f); }, [st]);
  const open = st !== 'off' && st !== 'load';
  useEffect(() => {
    if (!open) return;
    const fit = () => { if (!box.current) return; const w = box.current.clientWidth; stage.current.style.transform = `scale(${w / 1280})`; setSmall(!full && w < 700); }, turn = () => { const p = innerHeight > innerWidth, r = root.current.style; r.setProperty('--w', `${Math.max(innerWidth, innerHeight)}px`); r.setProperty('--hh', `${Math.min(innerWidth, innerHeight)}px`); r.setProperty('--turn', p && innerWidth < 700 ? '90deg' : '0deg'); if (p && innerWidth >= 700) { r.setProperty('--w', `${innerWidth}px`); r.setProperty('--hh', `${innerHeight}px`); } };
    turn(); fit(); const o = new ResizeObserver(fit); o.observe(box.current); addEventListener('resize', turn);
    const key = e => { if (e.key === 'Escape') setFull(false); }; if (full) { addEventListener('keydown', key); document.body.style.overflow = 'hidden'; }
    return () => { o.disconnect(); removeEventListener('resize', turn); removeEventListener('keydown', key); if (full) document.body.style.overflow = ''; };
  }, [open, full]);
  const start = async () => {
    setBad(''); setSt('load'); const a = au.current ||= new Audio(); a.src = HUSH; a.play().catch(() => {});
    try {
      const [{ Scene }, d] = await Promise.all([import('./scene.js'), show(id, info[0]), document.fonts.load("500 30px 'Alexandria Variable'", String.fromCharCode(97, 1576))]); if (!alive.current) return;
      a.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(d.mp3), c => c.charCodeAt(0))], { type: 'audio/mpeg' })); a.onended = () => { draw(); setSt('end'); }; a.onpause = () => { setSt(s => s === 'on' ? 'wait' : s); dispatchEvent(new Event('voice-off')); }; a.onplay = () => { setSt('on'); dispatchEvent(new Event('voice-on')); };   // the study music waits for the voice (music.jsx)
      const s = d.scene; stage.current.replaceChildren(); sc.current = new Scene(stage.current, s, s.time); sc.current.below = say.current; sc.current.ci = -1; draw(); setSt('wait'); a.play().catch(() => {});   // refused: the play button is there
    } catch (e) { if (alive.current) { setSt('off'); setBad(failText(e)); } }
  };
  const toggle = () => st === 'on' ? au.current.pause() : au.current.play().catch(() => {}), speed = () => { const all = SLOWER.includes(id.split('_')[0]) ? [...RATES, 0.75] : RATES, r = all[(all.indexOf(rate) + 1) % all.length]; setRate(r); au.current.playbackRate = r; };
  if (!info) return null;
  return <section ref={root} className={`show ${full ? 'full' : ''} ${small ? 'small' : ''}`} aria-label="شرح بالصوت والحركة">
    {!open && <button className="btn" disabled={st === 'load'} onClick={start} style={{ width: '100%' }}><Icon n="play" />{st === 'load' ? 'الشرح بينزل...' : <>{label} <bdi>{clock(info[1])}</bdi></>}</button>}
    {bad && <p role="alert">{bad}</p>}
    <div hidden={!open} style={open ? { display: 'contents' } : undefined}>
      <div ref={box} className="box" onClick={toggle}><div ref={stage} className="vs" /></div>
      <p ref={say} className="say" hidden={!small} />
      <div className="row" style={{ gap: 8 }}><button className="btn" onClick={toggle} aria-label={st === 'on' ? 'وقّف' : 'شغّل'}><Icon n={st === 'on' ? 'pause' : 'play'} /></button><input ref={bar} type="range" min="0" max="1000" defaultValue="0" aria-label="مكانك في الشرح" onChange={e => { const a = au.current; a.currentTime = e.target.value / 1000 * (a.duration || 0); if (st === 'end') setSt('wait'); draw(); }} /><button className="btn gh" onClick={speed} aria-label="السرعة"><bdi>{rate}×</bdi></button><button className="btn gh" onClick={() => setFull(!full)}>{full ? 'صغّر' : 'كبّر'}</button></div>
    </div>
  </section>;
}
