import { useEffect, useState } from 'react';
import { Icon } from './ui.jsx';

// The achievement card for stories. It is drawn on this device from the student's own numbers and goes nowhere unless the student shares it.
export const storyOpen = me => me.admin;   // only the admin until it is tried on a real phone
const FIRST = { ward: 'ward', bow: 'bow', moon: 'moon' };
export function StoryCard({ app }) {
  return storyOpen(app.me) && <section className="card row sp wrap"><div style={{ flex: '1 1 240px' }}><h2>كارت إنجازك للاستوري</h2><p className="mut">صورة بأرقامك الحقيقية، بخمس أشكال، جاهزة للمشاركة.</p></div><button className="btn" onClick={() => app.go('story')}><Icon n="share" />اعمل الكارت</button></section>;
}

export function Story({ app }) {
  const { me, look, flush, refresh, go } = app, [lib, setLib] = useState(null), [ready, setReady] = useState(false), [bad, setBad] = useState(''), [k, setK] = useState(FIRST[look] || 'board'), [name, setName] = useState(true), [rank, setRank] = useState(true), [pics, setPics] = useState({}), [said, setSaid] = useState('');
  const load = () => { setBad(''); import('./story.js').then(setLib).catch(() => setBad('الأشكال ماحملتش. اتأكد من النت.')); };
  useEffect(() => { load(); flush().then(refresh).catch(() => {}).finally(() => setReady(true)); }, []);
  const d = lib && ready ? lib.facts(me, { name, rank }) : null, key = JSON.stringify(d);
  useEffect(() => {   // the chosen look first. All are ready before the tap, because the share menu opens only right after one
    if (!d) return; let on = true; const urls = [];
    (async () => { for (const x of [k, ...Object.keys(lib.CARDS).filter(x => x !== k)]) { const file = await lib.drawCard(x, d); if (!on) return; const url = URL.createObjectURL(file); urls.push(url); setPics(p => ({ ...p, [x]: { file, url } })); } })().catch(() => on && setBad('الكارت مااترسمش على المتصفح ده. جرّب متصفح تاني.'));
    return () => { on = false; setPics({}); urls.forEach(u => URL.revokeObjectURL(u)); };
  }, [key]);
  const top = <div className="row sp wrap"><h1>كارت إنجازك</h1><button onClick={() => go('progress')} style={{ minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 }}>ارجع لتقدمي</button></div>;
  if (bad) return <>{top}<section className="card row sp wrap"><p role="alert">{bad}</p>{!lib && <button className="btn gh" onClick={load}>جرّب تاني</button>}</section></>;
  if (!lib || !ready) return <>{top}<p className="mut" aria-live="polite">بنجهّز الكارت...</p></>;
  if (!d) return <>{top}<section className="card col"><p>لسه مفيش أرقام تتحط على الكارت. ذاكر دقيقة أو حل سؤال صح وارجع هنا.</p><button className="btn" onClick={() => go('home')} style={{ alignSelf: 'flex-start' }}>ابدأ مذاكرة</button></section></>;
  const pic = pics[k], can = !!(pic && navigator.canShare?.({ files: [pic.file] }));
  const share = async () => { setSaid(''); try { await navigator.share({ files: [pic.file] }); } catch (e) { if (e.name !== 'AbortError') setSaid('المشاركة ماشتغلتش هنا. احفظ الصورة وحطها في الاستوري.'); } };
  const save = () => { const a = document.createElement('a'); a.href = pic.url; a.download = 'mti-study.png'; a.click(); setSaid('الصورة بتتحفظ. لو ماظهرتش عندك، دوس عليها دوسة طويلة واحفظها.'); };
  const copy = async () => { try { await navigator.clipboard.writeText(`https://${lib.SITE}/`); setSaid('اللينك اتنسخ. الزقه في الاستوري كستيكر لينك.'); } catch { setSaid(`النسخ ماشتغلش. اللينك: ${lib.SITE}`); } };
  return <>{top}<div className="story"><div className="storypic">{pic ? <img src={pic.url} alt={`كارت الإنجاز بشكل ${lib.CARDS[k].name}: ${d.main.big} ${d.main.tail}`} /> : <p className="mut" aria-live="polite">بنرسم الكارت...</p>}</div>
    <div className="col" style={{ minWidth: 0 }}><h2>اختار الشكل</h2><div className="storylooks">{Object.entries(lib.CARDS).map(([x, c]) => <button key={x} aria-pressed={k === x} onClick={() => { setK(x); setSaid(''); }}><span>{pics[x] && <img src={pics[x].url} alt="" />}</span>{c.name}</button>)}</div>
      {me.name === 'wait' ? <p className="mut">اسمك لسه بيتراجع، فمش هيتكتب على الكارت دلوقتي.</p> : <label className="row" style={{ minHeight: 44 }}><input type="checkbox" checked={name} onChange={e => setName(e.target.checked)} />اكتب اسمي على الكارت</label>}
      <label className="row" style={{ minHeight: 44 }}><input type="checkbox" checked={rank} onChange={e => setRank(e.target.checked)} />اكتب مركزي في الترتيب</label>
      {can ? <><button className="btn" onClick={share}><Icon n="share" />شارك الكارت</button><p className="mut">هتفتحلك قايمة موبايلك: اختار واتساب أو انستجرام أو فيسبوك أو تيك توك أو سناب شات. لو التطبيق مش ظاهر، احفظ الصورة وحطها في الاستوري.</p></> : <p className="mut">{pic ? 'المتصفح ده مابيشاركش صور. احفظ الصورة، أو افتح الموقع من موبايلك وشاركها على طول.' : ''}</p>}
      <div className="row wrap"><button className={can ? 'btn gh' : 'btn'} disabled={!pic} onClick={save}>احفظ الصورة</button><button className="btn gh" onClick={copy}>انسخ لينك الموقع</button></div>
      <p aria-live="polite" style={{ minHeight: 24 }}>{said}</p><p className="mut">الصورة بتتعمل على جهازك، ومفيهاش رقمك ولا غلطاتك.</p></div></div></>;
}
