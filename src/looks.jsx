import { createContext, useContext, useEffect, useState } from 'react';
import { Icon, Seg } from './ui.jsx';
import { cursors } from './cursors.js';

// The looks. "def" is the blackboard in style.css; the others are in looks.css, and their fonts load only when they are chosen.
export const LOOKS = { moon: ['القمر', 'f', () => import('./looks/moon.js')], def: ['السبورة'], pitch: ['الملعب', 'm', () => import('./looks/pitch.js')], arcade: ['الأركيد', 'm', () => import('./looks/arcade.js')], race: ['السباق', 'm', () => import('./looks/race.js')], ward: ['الورد', 'f', () => import('./looks/ward.js')], bow: ['الفيونكة والقطة', 'f', () => import('./looks/bow.js')] };
export const FIRST = 'moon';   // what everyone sees until they choose (Raouf's choice), and the sign-in page
const read = k => { try { return localStorage.getItem(k); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };
export const Look = createContext(FIRST);

// kept on this device for each account, so nobody sees the choice of another student who signs in here. on: the site is open, not the sign-in page
export function useLook(user, on, theme) {
  const key = `look:${user}`, [v, setV] = useState({}), saved = v.key === key ? v.look : read(key), look = on && Object.hasOwn(LOOKS, saved || '') ? saved : FIRST;
  useEffect(() => { LOOKS[look][2]?.().catch(() => { /* no net: the usual font stays */ }); if (look === 'def') delete document.documentElement.dataset.look; else document.documentElement.dataset.look = look; }, [look]);
  useEffect(() => { const [a, b] = cursors(look, theme === 'light'), s = document.documentElement.style; s.setProperty('--cur', a); s.setProperty('--cur-on', b); }, [look, theme]);
  return [look, l => { write(key, l); setV({ key, look: l }); }];
}

let all = null;   // the drawings, once they are here
function useArt(need) {
  const [art, setArt] = useState(all);
  useEffect(() => { let here = true; if (need && !all) import('./looks/art.js').then(m => { all = m.ART; if (here) setArt(all); }).catch(() => { /* no net: no drawing */ }); return () => { here = false; }; }, [need]);
  return art || all;
}
const Draw = ({ k, art }) => <svg className={`art art-${k}`} viewBox="0 0 360 200" preserveAspectRatio="xMidYMax meet" aria-hidden="true" dangerouslySetInnerHTML={{ __html: art?.[k] || '' }} />;   // our own drawings
export function Art() { const k = useContext(Look), art = useArt(k !== 'def'); return k === 'def' ? null : <Draw k={k} art={art} />; }

// the answer to "boy or girl" only decides which looks come first. Everyone can take any of them
const Tiles = ({ app, art, list }) => <div className="looks">{list.map(k => <button key={k} style={{ cursor: cursors(k, app.theme === 'light')[1] }} aria-pressed={app.look === k} onClick={() => app.setLook(k)}><span className={`sw ${k} ${app.theme === 'light' ? 'light' : ''}`} aria-hidden="true">{k === 'def' ? 'سبورة' : <Draw k={k} art={art} />}</span>{LOOKS[k][0]}</button>)}</div>;
export function Looks({ app, close }) {
  const art = useArt(true), g = app.me.gender, keys = Object.keys(LOOKS), first = keys.filter(k => g && LOOKS[k][1] === g), rest = keys.filter(k => !first.includes(k));
  return <><div className="row sp"><h2>شكل الموقع</h2><button onClick={close} aria-label="اقفل" style={{ width: 44, height: 44, display: 'grid', placeItems: 'center' }}><Icon n="x" s={22} /></button></div>
    <Seg v={app.theme} set={app.setTheme} items={[['dark', 'دارك'], ['light', 'لايت']]} />
    {first.length > 0 && <><h3>مقترحة ليك</h3><Tiles app={app} art={art} list={first} /><h3>باقي الثيمات</h3></>}<Tiles app={app} art={art} list={rest} />
    <p className="mut">اختيارك بيتحفظ على الجهاز ده، وتقدر تغيّره في أي وقت من صفحة حسابي.</p><button className="btn" onClick={close}>تمام</button></>;
}
// said once on the home page, until the student opens it or closes it
export function LookCard({ app }) {
  const k = `look-card:${app.me.id}`, [off, setOff] = useState(() => read(k) || read(`look:${app.me.id}`)); if (off) return null;
  const done = () => { write(k, '1'); setOff('1'); };
  return <section className="card row sp wrap"><div style={{ flex: '1 1 240px' }}><h2>اختار شكل الموقع</h2><p className="mut">بقى فيه 7 ثيمات، وكل واحد دارك ولايت.</p></div><div className="row"><button className="btn" onClick={() => { done(); app.setModal('look'); }}><Icon n="brush" />شوف الثيمات</button><button onClick={done} style={{ minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 }}>مش دلوقتي</button></div></section>;
}
