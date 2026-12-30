import { useEffect, useRef, useState } from 'react';
import { sb, URL_, KEY } from './api.js';
import { timed } from './net.js';
import { Icon, Html, Meter, num } from './ui.jsx';
import { fmt, body } from './format.js';
import { EN } from './lang.js';
import { useKept } from './spot.js';
import { voiced } from './audio.js';
import { scope } from './topic.jsx';
import { topicList } from './only.js';
import { EXAM, isOut, aim, Out } from './scope.jsx';
import './listen.css';

// The cards read aloud, one file per card (made ahead with the voices of the explanations: Salma for the Arabic, Clara for the English, kept in the private storage bucket "cards-audio").
// Arabic site: the question in English and Arabic, three seconds to think, the answer in both. English site: English only.
// One player is used for the whole list and the next file is already on the device, so it goes on with the screen locked.
const RATES = [1, 1.25, 1.5, 0.85];
const HUSH = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';   // played inside the tap, so a phone lets the same player start later
const read = (k, v) => { try { return +localStorage.getItem(k) || v; } catch { return v; } }, write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };
const path = (sub, id) => `${sub}/${EN ? 'en' : 'ar'}/${id}.mp3`;

// the file is kept on the device after the first time, so hearing it again costs no data
// v2: the voices the owner kept (the first set, in another voice, is not played any more)
const clip = p => fetchClip(`v2/${p}`);
async function fetchClip(p) {
  const url = `${URL_}/storage/v1/object/authenticated/cards-audio/${p}`, box = await window.caches?.open('cards-audio').catch(() => null);
  let r = await box?.match(url).catch(() => null);
  if (!r) {
    const { data: { session } } = await sb.auth.getSession();
    r = await timed(30000)(url, { headers: { apikey: KEY, authorization: `Bearer ${session?.access_token}` } });
    if (!r.ok) throw new Error(r.status === 400 || r.status === 404 ? 'none' : 'net');
    box?.put(url, r.clone()).catch(() => { /* no room on the device */ });
  }
  return URL.createObjectURL(await r.blob());
}

export function Listen({ app }) {
  const { data, go, sub, name } = app, exam = EXAM[sub], all = voiced(sub, data.cards);
  const [about, setAbout] = useKept('listen.about', exam ? 'exam' : 'all'), [at, setAt] = useKept('listen.at', 0), [rate, setRate] = useState(() => read('listen-rate', 1)), [playing, setPlaying] = useState(false), [wait, setWait] = useState(false), [bad, setBad] = useState('');
  const list = about === 'exam' && exam ? exam.only.flatMap(t => all.filter(c => c.t === t)) : aim(sub, all.filter(scope(data, about).has));
  const i = Math.min(at, Math.max(0, list.length - 1)), c = list[i];
  const au = useRef(null), urls = useRef(new Map()), want = useRef(false), turn = useRef(0), now = useRef({});
  now.current = { list, i, rate, c };

  const get = id => { const p = path(sub, id), m = urls.current; if (!m.has(p)) { const x = { url: null }; x.job = clip(p).then(u => (x.url = u), e => { m.delete(p); throw e; }); m.set(p, x); } return m.get(p); };
  // the next two are brought ahead, and what is far behind is let go
  const ahead = k => {
    const l = now.current.list; l.slice(k, k + 3).forEach(x => get(x.id).job.catch(() => {}));
    const near = new Set(l.slice(Math.max(0, k - 2), k + 3).map(x => path(sub, x.id)));
    urls.current.forEach((x, p) => { if (!near.has(p)) { urls.current.delete(p); x.job.then(URL.revokeObjectURL, () => {}); } });
  };
  const run = a => { a.defaultPlaybackRate = a.playbackRate = now.current.rate; a.play().catch(() => setPlaying(false)); };
  const start = k => {
    const a = au.current, x = get(now.current.list[k].id), mine = ++turn.current; setBad('');
    if (x.url) { setWait(false); a.src = x.url; run(a); ahead(k); return; }   // already here: no pause between the cards
    setWait(true); a.src = HUSH; a.play().catch(() => {});
    x.job.then(u => { if (mine !== turn.current) return; setWait(false); if (!want.current) return; a.src = u; run(a); ahead(k); })
      .catch(e => { if (mine !== turn.current) return; want.current = false; setWait(false); setPlaying(false); setBad(e.message === 'none' ? 'الكارت ده لسه مالوش صوت.' : 'الصوت مانزلش. اتأكد من النت وجرّب تاني.'); });
  };
  const move = k => { const l = now.current.list; if (k < 0 || k >= l.length) return; setAt(k); now.current.i = k; setBad(''); if (want.current) start(k); else { turn.current++; setWait(false); au.current.removeAttribute('src'); ahead(k); } };
  const stop = () => { want.current = false; turn.current++; setWait(false); setPlaying(false); au.current.pause(); };
  const play = () => { want.current = true; const a = au.current, x = urls.current.get(path(sub, now.current.c.id)); if (x?.url && a.src === x.url && !a.ended) run(a); else start(now.current.i); };
  const act = useRef({}); act.current = { play, stop, move };

  useEffect(() => {
    const a = au.current = new Audio(), quiet = () => dispatchEvent(new Event('voice-off'));
    a.onplay = () => { if (a.src !== HUSH) { setPlaying(true); dispatchEvent(new Event('voice-on')); } };   // the study music waits for the voice (music.jsx)
    a.onpause = () => { if (a.src === HUSH || a.ended) return; setPlaying(false); quiet(); };
    a.onended = () => { if (a.src === HUSH) return; const k = now.current.i + 1; if (k < now.current.list.length && want.current) act.current.move(k); else { want.current = false; setPlaying(false); quiet(); } };
    const ms = navigator.mediaSession, keys = [['play', () => act.current.play()], ['pause', () => act.current.stop()], ['previoustrack', () => act.current.move(now.current.i - 1)], ['nexttrack', () => act.current.move(now.current.i + 1)]];
    keys.forEach(([k, f]) => { try { ms?.setActionHandler(k, f); } catch { /* not on this phone */ } });
    return () => { want.current = false; turn.current++; a.onplay = a.onpause = a.onended = null; a.pause(); a.removeAttribute('src'); quiet(); urls.current.forEach(x => x.job.then(URL.revokeObjectURL, () => {})); urls.current.clear(); keys.forEach(([k]) => { try { ms?.setActionHandler(k, null); } catch { /* not on this phone */ } }); if (ms) ms.metadata = null; };
  }, []);
  useEffect(() => { if (c) ahead(i); }, [c?.id]);
  // the card's name on the lock screen
  useEffect(() => { if (c && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: c.q[0].replace(/[\^`]|\[\[|\]\]/g, ''), artist: `MTI-Study · ${name}`, album: `${i + 1} / ${list.length}`, artwork: [{ src: new URL('icon.svg', document.baseURI).href, type: 'image/svg+xml' }] }); }, [c?.id, list.length]);

  const speed = () => { const r = RATES[(RATES.indexOf(rate) + 1) % RATES.length]; setRate(r); write('listen-rate', r); au.current.defaultPlaybackRate = au.current.playbackRate = r; };
  const pick = v => { stop(); setAbout(v); setAt(0); };
  return <div className="col listen">
    <div className="row sp wrap"><button onClick={() => go('subject')} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)' }}><Icon n="back" s={18} /><span className="en">{name}</span></button><span className="mut">{c ? `كارت ${num(i + 1)} من ${num(list.length)}` : ''}</span></div>
    <select aria-label="الموضوع" value={about} onChange={e => pick(e.target.value)}>{exam && <option value="exam">اللي في الامتحان بس</option>}<option value="all">كل الكروت</option>{topicList(sub, data.extra.topics).filter(([t]) => all.some(x => x.t === t)).map(([t, n]) => <option key={t} value={t}>{n}</option>)}</select>
    <Meter p={list.length ? Math.round(100 * (i + 1) / list.length) : 0} />
    <div className="lctl" dir="ltr">
      <button className="btn gh round" onClick={() => move(i - 1)} disabled={i <= 0} aria-label="الكارت اللي قبله"><span className="mirror"><Icon n="skip" /></span></button>
      <button className="btn round big" onClick={() => playing || wait ? stop() : play()} disabled={!c} aria-label={playing || wait ? 'وقّف' : 'شغّل'}><Icon n={playing || wait ? 'pause' : 'play'} s={34} /></button>
      <button className="btn gh round" onClick={() => move(i + 1)} disabled={i >= list.length - 1} aria-label="الكارت اللي بعده"><Icon n="skip" /></button>
    </div>
    <div className="row" style={{ justifyContent: 'center', gap: 12 }}><button className="btn gh" onClick={speed} aria-label="السرعة"><bdi>{rate}×</bdi></button><button className="btn gh" onClick={() => move(0)} disabled={i <= 0}>من الأول</button></div>
    {c ? <div className="paper still" key={c.id}>
      <div className="face"><Out on={isOut(sub, c.t)} /><Html className="enq" lang="en" h={fmt(c.q[0], 1)} /><Html className="arq" lang="ar" h={fmt(c.q[1])} /><hr /><Html className="ena" lang="en" h={body(c.a[0], 1)} /><Html lang="ar" h={body(c.a[1])} /></div>
    </div> : <p className="card mut">مفيش كروت هنا.</p>}
    <p className="mut" role="status">{bad || (wait ? 'الصوت بينزل...' : 'السؤال، وبعدين 3 ثواني تفكر، وبعدين الإجابة. بيكمل لوحده والشاشة مقفولة، ومن غير نقط.')}</p>
  </div>;
}
