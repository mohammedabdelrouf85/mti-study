import { I3 } from './fx.jsx';
import { useEffect, useRef, useState } from 'react';
import { useOpen } from './bar.jsx';
import { Icon } from './ui.jsx';
import { slow } from './net.js';

// the study music: file, name, instruments. The names stay in English in both versions. The first one is the default
const TRACKS = [   // the first five are by Kevin MacLeod, CC BY 4.0: the credit under the list has to stay
  ['cool-vibes', 'Cool Vibes', 'Vibraphone, double bass, drums'], ['study-and-relax', 'Study And Relax', 'Saxophone, piano'], ['past-sadness', 'Past Sadness', 'Electric piano, bass'], ['just-as-soon', 'Just As Soon', 'Guitar, saxophone, brushes'], ['night-on-the-docks', 'Night on the Docks', 'Solo electric piano'],
  ['quiet-trio', 'Quiet Trio', 'Piano, double bass, brushes'], ['warm-keys', 'Warm Keys', 'Electric piano, soft beat'], ['soft-bossa', 'Soft Bossa', 'Guitar, bossa nova'], ['midnight-vibes', 'Midnight Vibes', 'Vibraphone, piano'], ['still-piano', 'Still Piano', 'Solo piano']];
// حلال بيتس: nature sounds, no instruments (asked by Raouf). From the open-source app Blanket; the waves are CC BY 4.0, so the credit has to stay. No rain
const NATURE = [['birdsong', 'Birdsong', 'Birds in the trees'], ['sea-waves', 'Sea Waves', 'Waves on the shore'], ['stream', 'Stream', 'Running water'], ['night-crickets', 'Night Crickets', 'A summer night'], ['wind', 'Wind', 'Soft wind']];
const ALL = [...TRACKS, ...NATURE];
const read = (k, v) => { try { return localStorage.getItem(k) ?? v; } catch { return v; } }, write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };
const Bars = () => <span className="eq" aria-hidden="true"><i /><i /><i /><i /></span>;

// a small round button in the bottom left corner, with bars that move while the music plays. Its panel has the on/off button, the volume and the list. It repeats the chosen piece until the student stops it. The choices are kept on this device.
// It starts when the site opens, or with the first press where the browser refuses sound before one
export function Music() {
  const { on: open, set, box, btn } = useOpen(), [want, setWant] = useState(read('music', '1') === '1'), [live, setLive] = useState(false), [bad, setBad] = useState(false);
  const [id, setId] = useState(() => { const k = read('music-track', ''); return ALL.some(t => t[0] === k) ? k : TRACKS[0][0]; }), [vol, setVol] = useState(() => { const v = +read('music-vol', 50); return v >= 0 && v <= 100 ? v : 50; });
  const au = useRef(null), now = useRef({}), fade = useRef(0), voice = useRef(false), tabs = useRef(null), track = ALL.find(t => t[0] === id);
  now.current = { want, id, level: vol / 100 };

  const slide = (to, end) => {   // the sound comes and goes softly
    clearInterval(fade.current); const a = au.current, from = a.volume; let i = 0;
    fade.current = setInterval(() => { i++; a.volume = from + (to - from) * i / 12; if (i === 12) { clearInterval(fade.current); end?.(); } }, 35);
  };
  const play = () => {
    const a = au.current, src = `${import.meta.env.BASE_URL}music/${now.current.id}.mp3`; if (voice.current) return;
    if (a.getAttribute('src') !== src) { a.src = src; a.volume = 0; }
    clearInterval(fade.current); setBad(false);
    a.play().then(() => { tabs.current?.postMessage('play'); slide(now.current.level); }).catch(e => { if (e.name !== 'AbortError' && e.name !== 'NotAllowedError') setBad(true); });
  };
  const stop = () => slide(0, () => au.current.pause());
  const turn = v => { setWant(v); write('music', v ? '1' : '0'); now.current.want = v; if (v) play(); else stop(); };
  const pick = k => { setId(k); write('music-track', k); now.current.id = k; turn(true); };
  const loud = v => { setVol(v); write('music-vol', v); clearInterval(fade.current); if (!au.current.paused) au.current.volume = v / 100; };

  useEffect(() => {
    const a = au.current = new Audio(); a.loop = true; a.preload = 'none'; a.onplaying = () => setLive(true); a.onpause = () => setLive(false); a.onerror = () => { setLive(false); setBad(true); };
    // it starts with the site. Where the browser refuses sound before a press, every press tries again until it plays
    const first = e => { if (!slow() && now.current.want && a.paused && !e.target.closest?.('#mupop')) play(); }, ON = ['pointerdown', 'pointerup', 'click', 'keydown'], off = () => ON.forEach(k => removeEventListener(k, first));
    ON.forEach(k => addEventListener(k, first)); a.addEventListener('playing', off, { once: true }); const soon = slow() ? 0 : setTimeout(() => { if (now.current.want && a.paused) play(); }, 1500);   // the page and its numbers first. On a very weak net it plays only when it is asked for
    // the voice of an animated explanation comes first
    const hush = () => { voice.current = true; stop(); }, back = () => { if (!voice.current) return; voice.current = false; if (now.current.want) play(); };
    addEventListener('voice-on', hush); addEventListener('voice-off', back);
    // the site open twice: only the last one plays
    if (window.BroadcastChannel) { tabs.current = new BroadcastChannel('music'); tabs.current.onmessage = () => { if (!a.paused) { stop(); setWant(false); now.current.want = false; } }; }
    return () => { clearTimeout(soon); off(); removeEventListener('voice-on', hush); removeEventListener('voice-off', back); clearInterval(fade.current); tabs.current?.close(); a.onerror = a.onpause = null; a.pause(); a.removeAttribute('src'); };
  }, []);

  const row = ([k, n, d], i) => <button key={k} dir="ltr" lang="en" style={{ '--i': i }} onClick={() => pick(k)} aria-pressed={k === id}><span className="mk">{k === id && live && want ? <Bars /> : <Icon n="play" s={18} />}</span><span className="nm"><span>{n}</span><small>{d}</small></span></button>;
  return <div className={`onbox mubox ${open ? 'open' : ''} ${live && want ? 'live' : ''}`} ref={box}>
    <div className="onpop" id="mupop" role="group" aria-label="موسيقى المذاكرة">
      <div className="muhead"><button className="pw" onClick={() => turn(!(want && live))} aria-label={want && live ? 'اقفل الموسيقى' : 'شغّل الموسيقى'}><span className="ic"><Icon n="play" s={22} /><Icon n="pause" s={22} /></span></button><h2>موسيقى المذاكرة</h2></div>
      <label className="muvol"><span>الصوت</span><input type="range" min="0" max="100" value={vol} onChange={e => loud(+e.target.value)} /></label>
      <h3 className="muh">حلال بيتس<small>أصوات طبيعة من غير آلات</small></h3>
      {NATURE.map(row)}
      <h3 className="muh">ألحان هادية</h3>
      {TRACKS.map(row)}
      <p className="mut cred" dir="ltr" lang="en">The first five melodies are by <a href="https://incompetech.com" target="_blank" rel="noopener noreferrer">Kevin MacLeod (incompetech.com)</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>, volume adjusted. Nature sounds from <a href="https://github.com/rafaelmardojai/blanket/blob/master/SOUNDS_LICENSING.md" target="_blank" rel="noopener noreferrer">Blanket</a>: Sea Waves by <a href="https://freesound.org/people/Luftrum/sounds/48412/" target="_blank" rel="noopener noreferrer">Luftrum</a> (CC BY 4.0, edited), the others are public domain or CC0.</p>
    </div>
    <button ref={btn} className="mufab" onClick={() => set(!open)} aria-expanded={open} aria-controls="mupop" aria-label={live && want ? `الموسيقى شغالة: ${track[1]}` : 'موسيقى المذاكرة'}><span className="ic"><I3 n="music" /><Bars /><Icon n="x" s={20} /></span></button>
    {bad && <p className="mubad" role="alert">الموسيقى مش بتشتغل. اتأكد من النت.</p>}
  </div>;
}
