import { useEffect, useRef, useState } from 'react';
import { rpc, sb, URL_, KEY } from './api.js';
import { timed } from './net.js';
import { EN } from './lang.js';
import { Icon } from './ui.jsx';

// The explanation films: one short film for one idea, in the private storage bucket "films" (0095_films.sql). They speak Egyptian Arabic, so the English site
// does not show them. Nothing is downloaded before a press, and then the film plays while it comes, so it does not wait for the whole file.
const lists = {}, tell = n => window.dispatchEvent(new Event(n)), long = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const films = sub => EN ? Promise.resolve([]) : lists[sub] ||= rpc('film_list', { p_subject: sub }).then(l => Array.isArray(l) ? l : []).catch(() => { delete lists[sub]; return []; });
const useFilms = sub => { const [l, setL] = useState([]); useEffect(() => { let on = true; films(sub).then(x => on && setL(x)); return () => { on = false; }; }, [sub]); return l; };

// an address that opens this one file for two hours
async function link(path) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await timed(20000)(`${URL_}/storage/v1/object/sign/films/${path}`, { method: 'POST', headers: { apikey: KEY, authorization: `Bearer ${session?.access_token}`, 'content-type': 'application/json' }, body: '{"expiresIn":7200}' });
  if (!r.ok) throw new Error('net');
  return `${URL_}/storage/v1${(await r.json()).signedURL}`;
}

function Player({ f }) {
  const [src, setSrc] = useState(''), [bad, setBad] = useState(false), loud = useRef(false), at = useRef(0), box = useRef(null);
  const sound = on => { if (loud.current !== on) { loud.current = on; tell(on ? 'voice-on' : 'voice-off'); } };
  const load = () => { setBad(false); setSrc(''); link(`${f.path}.mp4`).then(setSrc).catch(() => setBad(true)); };
  useEffect(() => { load(); box.current?.scrollIntoView({ block: 'center' }); return () => sound(false); }, []);
  const look = { display: 'block', width: '100%', aspectRatio: '16/9', borderRadius: 12, border: '1px solid var(--line)', background: '#13163d' };
  return <div ref={box}>{bad ? <div role="alert" className="row wrap" style={{ padding: '10px 0' }}><p>الفيديو مانزلش. اتأكد من النت وجرّب تاني.</p><button className="btn gh" onClick={load}>جرّب تاني</button></div>
    : !src ? <div style={{ ...look, display: 'grid', placeItems: 'center', color: '#f4f2ff' }} aria-live="polite">الفيديو بيفتح...</div>
    : <video src={src} controls autoPlay playsInline preload="auto" controlsList="nodownload" aria-label={f.title} style={look} onLoadedMetadata={e => { if (at.current) e.target.currentTime = at.current; }} onTimeUpdate={e => { at.current = e.target.currentTime; }}
        onPlay={() => sound(true)} onPause={() => sound(false)} onEnded={() => { sound(false); at.current = 0; }} onError={() => { sound(false); setBad(true); }} />}</div>;
}

const Row = ({ f, open, set }) => <div className="line" style={{ padding: '10px 0' }}>
  <button className="row" onClick={() => set(open ? null : f.id)} aria-expanded={open} style={{ width: '100%', gap: 12, minHeight: 44 }}><span style={{ color: 'var(--pri)', flex: 'none', display: 'grid' }}><Icon n="play" s={22} /></span><strong style={{ flex: 1, fontWeight: 600 }}>{f.title}</strong><span className="mut en">{long(f.secs)}</span></button>
  {open && <div style={{ marginTop: 10 }}><Player f={f} /></div>}</div>;

// on top of the explanation of a subject: all its films
export function Films({ sub }) {
  const l = useFilms(sub), [open, setOpen] = useState(null);
  return l.length ? <section className="card" style={{ padding: '16px 20px 6px' }}><h2>المسائل بالفيديو</h2><p className="mut">كل فيديو بيبسط فكرة مسألة واحدة.</p>{l.map(f => <Row key={f.id} f={f} open={open === f.id} set={setOpen} />)}</section> : null;
}
// after a written question was marked: the film of this question, beside its model answer
export function FilmOf({ sub, id }) {
  const f = useFilms(sub).find(x => x.essays.includes(id)), [open, setOpen] = useState(null);
  return f ? <Row f={{ ...f, title: 'شوف حل السؤال ده بالفيديو' }} open={!!open} set={setOpen} /> : null;
}
