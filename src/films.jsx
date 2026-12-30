import { useEffect, useMemo, useRef, useState } from 'react';
import { rpc, sb, URL_, KEY } from './api.js';
import { timed } from './net.js';
import { EN } from './lang.js';
import { Icon, Wait, Seg, Meter, pts } from './ui.jsx';
import { full, road, same, isDone } from './chapters.js';
import { marks } from './only.js';

// The explanation films: one short film for one idea, in the private storage bucket "films" (0095_films.sql). They speak Egyptian Arabic, so the English site
// does not show them. Nothing is downloaded before a press, and then the film plays while it comes, so it does not wait for the whole file.
const lists = {}, tell = n => window.dispatchEvent(new Event(n)), long = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
// n: the number a film has on the explanation page. The full ones come first, and the shorter ones go on counting
const films = sub => EN ? Promise.resolve([]) : lists[sub] ||= rpc('film_list', { p_subject: sub }).then(l => Array.isArray(l) ? [...l.filter(full), ...l.filter(f => !full(f))].map((f, i) => ({ ...f, n: i + 1 })) : []).catch(() => { delete lists[sub]; return []; });
const useList = (sub, first) => { const [l, setL] = useState(first); useEffect(() => { let on = true; const get = () => films(sub).then(x => on && setL(x)), t = setTimeout(() => on && setL(x => x || []), 6000); get(); addEventListener('film-marked', get); return () => { on = false; clearTimeout(t); removeEventListener('film-marked', get); }; }, [sub]); return l; }, useFilms = sub => useList(sub, []);
// for the plan and the exam night: null until the list came. A slow net does not hold the page: after 6 seconds it goes on without films
export const useRoad = sub => { const l = useList(sub, null); return useMemo(() => l && road(l), [l]); };
// marks a film as done. The other film of the same problem is done with it. watched: it was really played, and then it pays once
async function finish(app, f, watched) {
  const r = await rpc('film_done', { p_id: f.id, p_watched: watched }), l = await films(app.sub);
  lists[app.sub] = Promise.resolve(l.map(x => same(x, f) ? { ...x, done: true, paid: r.paid } : x)); tell('film-marked');
  if (r.got) { app.setMe(m => ({ ...m, total: m.total + r.got })); app.addPts(r.got); }
}
// a line on a running plan or map that was made before the films. Not for a student who finished them all
export const Newer = ({ sub, children }) => useRoad(sub)?.some(x => !isDone(x)) ? <p className="mut">{children}</p> : null;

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

const played = v => { let s = 0; for (let i = 0; i < v.played.length; i++) s += v.played.end(i) - v.played.start(i); return s; };
// onSeen: 80% of it was played. What was played before the file was loaded again is lost, so it is kept in had
function Player({ f, onSeen }) {
  const told = useRef(false), had = useRef(0), begun = useRef(false);
  const [src, setSrc] = useState(''), [bad, setBad] = useState(false), loud = useRef(false), at = useRef(0), box = useRef(null);
  const sound = on => { if (loud.current !== on) { loud.current = on; tell(on ? 'voice-on' : 'voice-off'); } };
  const load = () => { setBad(false); setSrc(''); link(`${f.path}.mp4`).then(setSrc).catch(() => setBad(true)); };
  useEffect(() => { load(); box.current?.scrollIntoView({ block: 'center' }); return () => sound(false); }, []);
  const look = { display: 'block', width: '100%', aspectRatio: '16/9', borderRadius: 12, border: '1px solid var(--line)', background: '#13163d' };
  return <div ref={box}>{bad ? <div role="alert" className="row wrap" style={{ padding: '10px 0' }}><p>الفيديو مانزلش. اتأكد من النت وجرّب تاني.</p><button className="btn gh" onClick={load}>جرّب تاني</button></div>
    : !src ? <div style={{ ...look, display: 'grid', placeItems: 'center', color: '#f4f2ff' }} aria-live="polite">الفيديو بيفتح...</div>
    : <video src={src} controls autoPlay playsInline preload="auto" controlsList="nodownload" aria-label={f.title} style={look} onLoadedMetadata={e => { if (at.current) e.target.currentTime = at.current; }} onTimeUpdate={e => { const v = e.target; at.current = v.currentTime; if (!told.current && v.duration && had.current + played(v) >= v.duration * .8) { told.current = true; onSeen?.(); } }}
        onPlay={() => { sound(true); if (onSeen && !begun.current) { begun.current = true; rpc('film_start', { p_id: f.id }).catch(() => { begun.current = false; }); } }} onPause={() => sound(false)} onEnded={() => { sound(false); at.current = 0; }} onError={e => { had.current += played(e.target); sound(false); setBad(true); }} />}</div>;
}

const PAYS = 5;   // film_done in migration 0098
// a film with its "done" button. The film stays open and can be watched again after it. nav: what stands beside the button. after: what the button does next
function Film({ app, f, nav, after }) {
  const [seen, setSeen] = useState(false), [busy, setBusy] = useState(false), on = marks(app.sub);
  useEffect(() => { if (on && seen && f.done && !f.paid) finish(app, f, true).catch(() => {}); }, [seen]);   // it was marked first and watched later
  const press = () => app.act(async () => { await finish(app, f, seen); after?.(); }, setBusy);
  return <div className="col" style={{ gap: 10 }}><Player f={f} onSeen={on ? () => setSeen(true) : undefined} />
    {on && <p className="mut" role="status">{f.paid ? 'خلصته ونقطه وصلتك. تقدر تتفرج عليه تاني في أي وقت.' : f.done ? `اتسجل إنك خلصته. لو اتفرجت عليه للآخر هتاخد ${pts(PAYS)}.` : seen ? `اتفرجت عليه. دوس خلصت وخد ${pts(PAYS)}.` : `لما تخلص دوس خلصت. لو اتفرجت عليه للآخر هتاخد ${pts(PAYS)}.`}</p>}
    <div className="row sp wrap">{nav}{on && !f.done && <button className="btn" disabled={busy} onClick={press}>خلصت</button>}</div></div>;
}
const Row = ({ app, f, open, set, nav }) => <div className="line" id={`film-${f.id}`} style={{ padding: '10px 0', scrollMarginTop: 90 }}>
  <button className="row" onClick={() => set(open ? null : f.id)} aria-expanded={open} style={{ width: '100%', gap: 12, minHeight: 44 }}><strong className="en" style={{ minWidth: 22, flex: 'none', textAlign: 'center', color: 'var(--mut)' }}>{f.n}</strong><span style={{ color: 'var(--pri)', flex: 'none', display: 'grid' }}><Icon n="play" s={22} /></span><strong style={{ flex: 1, fontWeight: 600 }}>{f.title}</strong>{f.done && <span className="chip" style={{ color: 'var(--ok)' }}>خلصته</span>}<span className="mut en">{long(f.secs)}</span></button>
  {open && <div style={{ marginTop: 10 }}><Film key={f.path} app={app} f={f} nav={nav} /></div>}</div>;

// how many of the problems were finished, in either version
export function FilmMeter({ l }) {
  const r = road(l), n = r.filter(isDone).length, p = Math.round(100 * n / r.length);
  return <section className="card col" style={{ gap: 8 }}><div className="row sp"><strong style={{ fontWeight: 600 }}>خلصت {n} من {r.length} فيديو</strong><strong className="en">{p}%</strong></div><Meter p={p} /></section>;
}

// on top of the explanation of a subject: first the full films (files under v3/: the problem read out, its parts in Arabic, the formula, the solution), then the shorter earlier ones
export function Films({ app }) {
  const { sub } = app, l = useFilms(sub), [open, setOpen] = useState(null), jump = id => { setOpen(id); requestAnimationFrame(() => document.getElementById(`film-${id}`)?.scrollIntoView({ block: 'start' })); };
  const part = (h, p, x) => x.length > 0 && <section className="card" style={{ padding: '16px 20px 6px' }}><h2>{h}</h2><p className="mut">{p}</p>{x.map((f, i) => <Row key={f.id} app={app} f={f} open={open === f.id} set={setOpen} nav={<div className="row wrap"><button className="btn gh" disabled={!i} onClick={() => jump(x[i - 1].id)}>اللي قبله</button><button className="btn gh" disabled={i + 1 >= x.length} onClick={() => jump(x[i + 1].id)}>اللي بعده</button></div>} />)}</section>;
  const a = l.filter(full), b = l.filter(f => !full(f));
  return l.length ? <>{marks(sub) && <FilmMeter l={l} />}{part('شرح المسائل خطوة خطوة', 'المسألة بالإنجليزي، ومعناها بالعربي، وبعدها القانون والحل.', a)}{part(a.length ? 'فيديوهات أقصر' : 'المسائل بالفيديو', 'كل فيديو بيبسط فكرة مسألة واحدة.', b)}</> : null;
}
// after a written question was marked: the film of this question, beside its model answer
export function FilmOf({ app, id }) {
  const l = useFilms(app.sub).filter(x => x.essays.includes(id)), f = l.find(full) || l[0], [open, setOpen] = useState(null);
  return f ? <Row app={app} f={{ ...f, title: 'شوف حل السؤال ده بالفيديو' }} open={!!open} set={setOpen} /> : null;
}

// the films of one step of a plan or of an exam-night stop, one after another. ids: from road(). A film that is no longer there is passed over
export function Watch({ app, ids, at, onAt, last, children }) {
  const l = useRoad(app.sub), was = useRef(false), [old, putOld] = useState(wantOld), x = l?.find(f => f.id === ids[at]), f = x && version(x, old);
  // opened on a film that is done already: it goes on from the next one that is not. After that nothing is passed over
  useEffect(() => { if (!l || was.current) return; was.current = true; if (!x || !isDone(x)) return; const n = ids.findIndex((id, i) => i > at && l.some(y => y.id === id && !isDone(y))); if (n > 0) onAt(n); }, [l]);
  if (!l) return <Wait />;
  const move = n => { onAt(n); scrollTo(0, 0); }, prev = <button className="btn gh" disabled={!at} onClick={() => move(at - 1)}>اللي قبله</button>, next = plain => <button className={`btn ${plain ? 'gh' : ''}`} onClick={() => move(at + 1)}>{at + 1 >= ids.length ? last : 'اللي بعده'}</button>;
  return <section className="card col" style={{ maxWidth: 820, width: '100%', margin: '0 auto' }}>
    {at >= ids.length ? <div className="col" style={{ alignItems: 'center', textAlign: 'center', padding: '20px 0' }}><h2>خلصت فيديوهات الشابتر</h2>{children}</div> : <>
      <div><p className="mut">فيديو {at + 1} من {ids.length}</p>{f && <h2><span className="en">{f.n}</span> · {f.title}</h2>}</div>
      {x?.now && x.old && <Seg v={old ? 'old' : 'new'} set={v => { setOld(v === 'old'); putOld(v === 'old'); }} items={[['new', 'الشرح بالتفصيل'], ['old', 'النسخة القصيرة']]} />}
      {f ? <Film key={f.path} app={app} f={{ ...f, done: isDone(x), paid: !!(x.now?.paid || x.old?.paid) }} after={() => move(at + 1)} nav={<div className="row wrap">{prev}{next(marks(app.sub) && !isDone(x))}</div>} />
        : <><p>{EN ? 'الفيديوهات بالعربي بس.' : 'الفيديو ده مش متاح دلوقتي. كمّل للي بعده.'}</p><div className="row sp wrap">{prev}{next()}</div></>}</>}
  </section>;
}
// the page of a plan's step
export function FilmStep({ app }) {
  const s = app.step?.k === 'film' ? app.step : null;
  useEffect(() => { if (!s) app.go('subject'); }, [!s]);
  return s && <Watch app={app} ids={s.ids} at={Math.min(s.done, s.ids.length)} onAt={n => app.did('film', n - s.done)} last="كمّل"><button className="btn" onClick={app.advance}>الخطوة الجاية</button></Watch>;
}
