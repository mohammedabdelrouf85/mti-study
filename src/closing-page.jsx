import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { SUBJECTS } from './pages.jsx';
import { Icon, Meter, Seg, Wait, num, pts, dur, failText } from './ui.jsx';
import { Share } from './story.jsx';

// The closing page: what the student did on the site until the last final, and a card of it to share. Only the student gets these numbers.
const pct = (a, b) => b ? Math.round(100 * a / b) : 0, FIRST = { ward: 'rose', bow: 'rose', moon: 'night' };
const day = d => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d));

export function Closing({ app }) {
  const { me, look, flush, refresh, go } = app, [v, setV] = useState(null), [lib, setLib] = useState(null), [bad, setBad] = useState('');
  const load = () => { setBad(''); flush().then(refresh).then(() => Promise.all([rpc('my_closing'), import('./story-closing.js')])).then(([x, l]) => { setLib(l); setV(x); }).catch(e => setBad(e.message === 'not_yet' ? 'الصفحة دي بتفتح بعد آخر امتحان.' : failText(e))); };
  useEffect(load, []);
  if (!v) return <Wait bad={bad} again={load} />;
  const S = Object.values(me.subs), sum = k => S.reduce((a, s) => a + s[k], 0), secs = sum('secs'), ok = sum('ok');
  if (secs < 60 && !ok) return <section className="card col"><p>لسه مفيش مذاكرة على حسابك تتلخص هنا.</p><button className="btn" onClick={() => go('home')} style={{ alignSelf: 'flex-start' }}>ابدأ مذاكرة</button></section>;
  const { long, days, clock, many } = lib, right = v.answers - v.wrong, best = v.days.reduce((a, b) => b[1] > a[1] ? b : a, ['', 0]), subs = SUBJECTS.filter(s => me.subs[s[4]]?.secs >= 60).map(s => [s[0], me.subs[s[4]].secs, s[4]]).sort((a, b) => b[1] - a[1]);
  const boxes = [['وقت المذاكرة', dur(secs), v.days.length > 1 && `حوالي ${dur(secs / v.days.length)} في اليوم`], ['أيام ذاكرت فيها', num(v.days.length), v.best > 1 && `أطول ستريك ${days(v.best)}`], ['أسئلة حليتها', num(v.answers), v.answers > 0 && `${pct(right, v.answers)}% منها صح`],
    ['كروت حفظتها', num(sum('known')), sum('seen') > 0 && `من ${num(sum('seen'))} شفتهم`], ['نقطك', num(me.total), me.total > 0 && `المركز ${num(me.rank)} من ${num(me.people)}`], ['امتحانات شاملة', num(v.exams.n), v.exams.best > 0 && `أحسن نتيجة ${v.exams.best}%`]].filter(x => x[1] !== '0');
  const top = Math.max(...v.hours), hour = v.hours.indexOf(top);
  const notes = [best[1] > 0 && v.days.length > 1 && <>أكتر يوم ذاكرت فيه: <strong>{day(best[0])}</strong>، {dur(best[1])}.</>, v.ahead === 100 ? <strong>انت أكتر واحد ذاكر على الموقع.</strong> : v.ahead >= 50 && <>ذاكرت أكتر من <strong>{v.ahead}%</strong> من زمايلك على الموقع.</>].filter(Boolean);
  return <>{!v.open && <p className="card" role="status">دي معاينة ليك انت كأدمن بأرقامك. الطلاب هتفتحلهم بعد آخر امتحان.</p>}
    <Card app={app} v={v} lib={lib} first={FIRST[look] || 'desk'} />
    <section className="card col"><div className="row sp wrap"><h2>الترم في أرقام</h2><span className="chip" style={{ fontSize: 14 }}><Icon n="lock" s={16} />ليك انت بس</span></div>
      <div className="facts">{boxes.map(([a, b, c]) => <div key={a}><div className="mut">{a}</div><strong style={{ fontSize: 'clamp(21px,5.6vw,30px)', lineHeight: 1.35, display: 'block' }}>{b}</strong>{c && <div className="mut">{c}</div>}</div>)}</div>
      {notes.map((n, i) => <p key={i}>{n}</p>)}</section>
    <div className="g2" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(320px,100%),1fr))' }}>
      {subs.length > 0 && <section className="card"><h2>وقتك راح فين</h2>{subs.map(([en, n, k]) => <div key={k} className="line"><div className="row sp wrap" style={{ gap: '2px 12px', paddingBottom: 6 }}><strong className="en" style={{ fontWeight: 600 }}>{en}</strong><span>{dur(n)}</span></div><Meter p={pct(n, subs[0][1])} /></div>)}</section>}
      {top >= 60 && <Hours list={v.hours} top={top} hour={hour} clock={clock} />}</div>
    <p style={{ textAlign: 'center' }}>شكرًا إنك ذاكرت معانا. إجازة سعيدة.</p></>;
}

// the hours of the day, all the days together
function Hours({ list, top, hour, clock }) {
  const [at, setAt] = useState(-1), i = at < 0 ? hour : at;
  return <section className="card col"><h2>بتذاكر إمتى</h2><p aria-live="polite">{at < 0 && 'أكتر وقت: '}الساعة {clock(i)}، <strong>{list[i] ? dur(list[i]) : 'مفيش'}</strong></p>
    <div style={{ direction: 'ltr' }}><div className="bars" onPointerLeave={e => e.pointerType === 'mouse' && setAt(-1)}>{list.map((x, j) => <button key={j} onPointerEnter={() => setAt(j)} onFocus={() => setAt(j)} onClick={() => setAt(j)} aria-label={`الساعة ${clock(j)}: ${x ? dur(x) : 'مفيش'}`}><i style={{ height: x ? `max(4px,${100 * x / top}%)` : 1, background: x ? 'var(--pri)' : 'var(--line)', opacity: i === j ? 1 : .55 }} /></button>)}</div>
      <div style={{ display: 'flex', borderTop: '1px solid var(--line)', paddingTop: 6 }} aria-hidden="true">{[0, 6, 12, 18].map(x => <span key={x} className="mut en" style={{ flex: 1, fontSize: 12 }}>{`${x % 12 || 12} ${x < 12 ? 'AM' : 'PM'}`}</span>)}</div></div></section>;
}

function Card({ app, v, lib, first }) {
  const { me } = app, [k, setK] = useState(first), [tall, setTall] = useState('1'), [name, setName] = useState(true), [rank, setRank] = useState(true), [pics, setPics] = useState({}), [bad, setBad] = useState(false);
  const d = lib.answers(me, v, { name, rank }), key = JSON.stringify([d, tall]);
  useEffect(() => {   // the chosen paper first. All are ready before the tap, because the share menu opens only right after one
    let on = true; const urls = []; setBad(false);
    (async () => { for (const x of [k, ...Object.keys(lib.PAPERS).filter(x => x !== k)]) { const file = await lib.drawClosing(x, d, tall === '1'); if (!on) return; const url = URL.createObjectURL(file); urls.push(url); setPics(p => ({ ...p, [x]: { file, url } })); } })().catch(() => on && setBad(true));
    return () => { on = false; setPics({}); urls.forEach(u => URL.revokeObjectURL(u)); };
  }, [key]);
  const pic = pics[k], shape = { aspectRatio: tall === '1' ? '9/16' : '4/5' };
  return <div className="story"><div className="storypic" style={shape}>{pic ? <img src={pic.url} alt={`كارت ختام الترم: ${d.list.map(x => `${x[0]} ${x[1]}`).join('، ')}`} /> : <p className="mut" aria-live="polite">{bad ? 'الكارت مااترسمش على المتصفح ده. جرّب متصفح تاني.' : 'بنرسم الكارت...'}</p>}</div>
    <div className="col" style={{ minWidth: 0 }}><h2>كارت ختام الترم</h2><Seg v={tall} set={setTall} items={[['1', 'استوري'], ['0', 'بوست']]} />
      <div className="storylooks">{Object.entries(lib.PAPERS).map(([x, c]) => <button key={x} aria-pressed={k === x} onClick={() => setK(x)}><span style={shape}>{pics[x] && <img src={pics[x].url} alt="" />}</span>{c.name}</button>)}</div>
      {me.name === 'wait' ? <p className="mut">اسمك لسه بيتراجع، فمش هيتكتب على الكارت دلوقتي.</p> : <label className="row" style={{ minHeight: 44 }}><input type="checkbox" checked={name} onChange={e => setName(e.target.checked)} />اكتب اسمي على الكارت</label>}
      {me.total > 0 && <label className="row" style={{ minHeight: 44 }}><input type="checkbox" checked={rank} onChange={e => setRank(e.target.checked)} />اكتب مركزي في الترتيب</label>}
      <Share pic={pic} site={lib.SITE} /><p className="mut">الصورة بتتعمل على جهازك، ومفيهاش رقمك ولا غلطاتك.</p></div></div>;
}
