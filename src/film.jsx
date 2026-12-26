import { useEffect, useRef, useState } from 'react';
import { Icon } from './ui.jsx';

const FILE = `${import.meta.env.BASE_URL}tour/how-to`, tell = n => window.dispatchEvent(new Event(n));

// the 90-second film on how to use the site. Nothing but its small picture is downloaded before a press; the study music waits while it plays
export function Film() {
  const [st, setSt] = useState('off'), loud = useRef(false);
  const sound = on => { if (loud.current !== on) { loud.current = on; tell(on ? 'voice-on' : 'voice-off'); } };
  useEffect(() => () => sound(false), []);
  const box = { display: 'block', width: '100%', aspectRatio: '16/9', borderRadius: 12, border: '1px solid var(--line)', background: '#0b1c19' };
  if (st === 'off') return <button className="cover" onClick={() => setSt('on')} aria-label="شغّل الفيديو" style={{ ...box, position: 'relative', overflow: 'hidden', padding: 0 }}>
    <img src={`${FILE}.jpg`} alt="" loading="lazy" decoding="async" width="960" height="540" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
    <span style={{ position: 'absolute', insetInlineStart: 12, bottom: 12, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 16px', borderRadius: 999, background: 'var(--pri)', color: 'var(--onpri)', fontWeight: 600 }}><Icon n="play" s={18} />شغّل الفيديو</span></button>;
  return <>{st === 'bad' ? <div role="alert" className="row wrap"><p>الفيديو مانزلش. اتأكد من النت وجرّب تاني.</p><button className="btn gh" onClick={() => setSt('on')}>جرّب تاني</button></div>
    : <video src={`${FILE}.mp4`} poster={`${FILE}.jpg`} controls autoPlay playsInline preload="auto" style={box} onPlay={() => sound(true)} onPause={() => sound(false)} onEnded={() => sound(false)} onError={() => { sound(false); setSt('bad'); }} />}</>;
}
