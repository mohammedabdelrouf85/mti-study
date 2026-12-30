import { useEffect, useRef, useState } from 'react';
import { rpc, sb, URL_, KEY } from './api.js';
import { timed } from './net.js';
import { EN } from './lang.js';
import { Icon, Wait, Seg } from './ui.jsx';
import { full, road } from './chapters.js';

// The explanation films: one short film for one idea, in the private storage bucket "films" (0095_films.sql). They speak Egyptian Arabic, so the English site
// does not show them. Nothing is downloaded before a press, and then the film plays while it comes, so it does not wait for the whole file.
const lists = {}, tell = n => window.dispatchEvent(new Event(n)), long = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const films = sub => EN ? Promise.resolve([]) : lists[sub] ||= rpc('film_list', { p_subject: sub }).then(l => Array.isArray(l) ? l : []).catch(() => { delete lists[sub]; return []; });
const useFilms = sub => { const [l, setL] = useState([]); useEffect(() => { let on = true; films(sub).then(x => on && setL(x)); return () => { on = false; }; }, [sub]); return l; };
// for the plan and the exam night: null until the list came. A slow net does not hold the page: after 6 seconds it goes on without films
export const useRoad = sub => { const [l, setL] = useState(null); useEffect(() => { let on = true; const t = setTimeout(() => on && setL(x => x || []), 6000); films(sub).then(x => on && setL(road(x))); return () => { on = false; clearTimeout(t); }; }, [sub]); return l; };

const PICK = 'film-old';
export const wantOld = () => { try { return localStorage.getItem(PICK) === '1'; } catch { return false; } }, setOld = v => { try { v ? localStorage.setItem(PICK, '1') : localStorage.removeItem(PICK); } catch { /* private window */ } };
export const version = (x, old = wantOld()) => (old ? x.old || x.now : x.now || x.old);
export const filmMins = (l, old) => l.reduce((a, x) => a + version(x, old).secs / 60, 0);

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

// on top of the explanation of a subject: first the full films (files under v3/: the problem read out, its parts in Arabic, the formula, the solution), then the shorter earlier ones
export function Films({ sub }) {
  const l = useFilms(sub), [open, setOpen] = useState(null);
  const part = (h, p, x) => x.length > 0 && <section className="card" style={{ padding: '16px 20px 6px' }}><h2>{h}</h2><p className="mut">{p}</p>{x.map(f => <Row key={f.id} f={f} open={open === f.id} set={setOpen} />)}</section>;
  const a = l.filter(full), b = l.filter(f => !full(f));
  return l.length ? <>{part('شرح المسائل خطوة خطوة', 'المسألة بالإنجليزي، ومعناها بالعربي، وبعدها القانون والحل.', a)}{part(a.length ? 'فيديوهات أقصر' : 'المسائل بالفيديو', 'كل فيديو بيبسط فكرة مسألة واحدة.', b)}</> : null;
}
// after a written question was marked: the film of this question, beside its model answer
export function FilmOf({ sub, id }) {
  const l = useFilms(sub).filter(x => x.essays.includes(id)), f = l.find(full) || l[0], [open, setOpen] = useState(null);
  return f ? <Row f={{ ...f, title: 'شوف حل السؤال ده بالفيديو' }} open={!!open} set={setOpen} /> : null;
}

// the films of one step of a plan or of an exam-night stop, one after another. ids: from road(). A film that is no longer there is passed over
export function Watch({ sub, ids, at, onAt, last, children }) {
  const l = useRoad(sub), [old, putOld] = useState(wantOld), x = l?.find(f => f.id === ids[at]), f = x && version(x, old);
  if (!l) return <Wait />;
  const move = n => { onAt(n); scrollTo(0, 0); };
  return <section className="card col" style={{ maxWidth: 820, width: '100%', margin: '0 auto' }}>
    {at >= ids.length ? <div className="col" style={{ alignItems: 'center', textAlign: 'center', padding: '20px 0' }}><h2>خلصت فيديوهات الشابتر</h2>{children}</div> : <>
      <div><p className="mut">فيديو {at + 1} من {ids.length}</p>{f && <h2>{f.title}</h2>}</div>
      {x?.now && x.old && <Seg v={old ? 'old' : 'new'} set={v => { setOld(v === 'old'); putOld(v === 'old'); }} items={[['new', 'الشرح بالتفصيل'], ['old', 'النسخة القصيرة']]} />}
      {f ? <Player key={f.path} f={f} /> : <p>{EN ? 'الفيديوهات بالعربي بس.' : 'الفيديو ده مش متاح دلوقتي. كمّل للي بعده.'}</p>}
      <div className="row sp wrap"><button className="btn gh" disabled={!at} onClick={() => move(at - 1)}>اللي قبله</button><button className="btn" onClick={() => move(at + 1)}>{at + 1 >= ids.length ? last : 'اللي بعده'}</button></div></>}
  </section>;
}
// the page of a plan's step
export function FilmStep({ app }) {
  const s = app.step?.k === 'film' ? app.step : null;
  useEffect(() => { if (!s) app.go('subject'); }, [!s]);
  return s && <Watch sub={app.sub} ids={s.ids} at={Math.min(s.done, s.ids.length)} onAt={n => app.did('film', n - s.done)} last="خلصت الفيديوهات"><button className="btn" onClick={app.advance}>الخطوة الجاية</button></Watch>;
}
