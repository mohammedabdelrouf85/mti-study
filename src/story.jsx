import { useEffect, useRef, useState } from 'react';
import { Icon } from './ui.jsx';

// The achievement card for stories. It is drawn on this device from the student's own numbers and goes nowhere unless the student shares it.
const FIRST = { ward: 'ward', bow: 'bow', moon: 'moon' };
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), PHONE = IOS || /Android/.test(navigator.userAgent);
const EVERY = 5 * 60000, hour = t => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(t);
let last = null;   // the picture that was drawn, kept while the site is open
// under the last hour: the card itself, drawn again from the newest numbers every five minutes
export function StoryCard({ app }) {
  const { me, look, flush, refresh } = app, k = FIRST[look] || 'board', [pic, setPic] = useState(last), [turn, setTurn] = useState(0), now = useRef(me); now.current = me;
  useEffect(() => { const i = setInterval(() => !document.hidden && setTurn(t => t + 1), EVERY); return () => clearInterval(i); }, []);
  useEffect(() => {
    let on = true;
    (async () => {
      await flush(); await refresh(); await new Promise(r => setTimeout(r, 60)); if (!on) return;   // the new numbers reach the page first
      const lib = await import('./story.js'), d = lib.facts(now.current, { name: true, rank: true }); if (!d) return;
      const file = await lib.drawCard(k, d); if (!on) return;
      if (last) URL.revokeObjectURL(last.url); last = { id: now.current.id, url: URL.createObjectURL(file), at: Date.now() }; setPic(last);
    })().catch(() => { /* the last picture stays */ });
    return () => { on = false; };
  }, [turn, k]);
  const mine = pic?.id === me.id && pic;
  return <section className={`card ${mine ? 'mycard' : 'row sp wrap'}`}>{mine && <button onClick={() => app.go('story')} aria-label="افتح الكارت"><img src={mine.url} alt="" width="1080" height="1920" /></button>}<div className="col" style={{ flex: '1 1 240px', gap: 10, alignItems: 'flex-start' }}><h2>كارت إنجازك</h2><p className="mut">{mine ? `اتحدث الساعة ${hour(mine.at)}، وبيتحدث لوحده كل 5 دقايق.` : 'صورة بأرقامك الحقيقية، بخمس أشكال، جاهزة للمشاركة.'}</p><button className="btn" onClick={() => app.go('story')}><Icon n="share" />شاركه</button></div></section>;
}

// Shares, saves and copies the link. pic: { file, url }, nothing while it is still being drawn
export function Share({ pic, site }) {
  const [said, setSaid] = useState(''), can = !!(pic && navigator.canShare?.({ files: [pic.file] })); useEffect(() => setSaid(''), [pic?.url]);
  const share = async () => { setSaid(''); try { await navigator.share({ files: [pic.file] }); } catch (e) { if (e.name !== 'AbortError') setSaid('المشاركة ماشتغلتش هنا. احفظ الصورة وحطها في الاستوري.'); } };
  const save = () => { const a = document.createElement('a'); a.href = pic.url; a.download = 'mti-study.jpg'; a.click(); setSaid(IOS ? 'لو الصورة ماوصلتش لألبوم الصور، دوس عليها فوق دوسة طويلة واختار Save to Photos.' : 'الصورة بتتحفظ. لو ماظهرتش عندك، دوس عليها دوسة طويلة واحفظها.'); };
  const copy = async () => { try { await navigator.clipboard.writeText(`https://${site}/`); setSaid('اللينك اتنسخ. الزقه في الاستوري كستيكر لينك.'); } catch { setSaid(`النسخ ماشتغلش. اللينك: ${site}`); } };
  return <>{can ? <><button className="btn" onClick={share}><Icon n="share" />شارك الكارت</button><p className="mut">هتفتحلك قايمة موبايلك: اختار واتساب أو انستجرام أو فيسبوك أو تيك توك أو سناب شات. لو التطبيق مش ظاهر، احفظ الصورة وحطها في الاستوري.</p></> : <p className="mut">{pic ? 'المتصفح ده مابيشاركش صور. احفظ الصورة، أو افتح الموقع من موبايلك وشاركها على طول.' : ''}</p>}
    <div className="row wrap"><button className={can ? 'btn gh' : 'btn'} disabled={!pic} onClick={save}>احفظ الصورة</button><button className="btn gh" onClick={copy}>انسخ لينك الموقع</button></div>
    <p aria-live="polite" style={{ minHeight: 24 }}>{said}</p>
    {PHONE && <details><summary>انستجرام ماظهرش أو الصورة ماوصلتش؟</summary><ol style={{ margin: 0, paddingInlineStart: 22, paddingTop: 10, display: 'grid', gap: 8 }}><li>{IOS ? <>دوس على صورة الكارت فوق دوسة طويلة، واختار <bdi>Save to Photos</bdi>.</> : 'دوس "احفظ الصورة" واستنى لما تنزل.'}</li><li>افتح كاميرا الاستوري من الزرار ده.</li><li>افتح الصور من الكاميرا، واختار الكارت. هتلاقيه أول صورة.</li></ol><a className="btn gh" href="instagram://story-camera" style={{ marginTop: 12 }}>افتح استوري انستجرام</a></details>}</>;
}

export function Story({ app }) {
  const { me, look, flush, refresh, go } = app, [lib, setLib] = useState(null), [ready, setReady] = useState(false), [bad, setBad] = useState(''), [k, setK] = useState(FIRST[look] || 'board'), [name, setName] = useState(true), [rank, setRank] = useState(true), [pics, setPics] = useState({});
  const load = () => { setBad(''); import('./story.js').then(setLib).catch(() => setBad('الأشكال ماحملتش. اتأكد من النت.')); };
  useEffect(() => { load(); flush().then(refresh).catch(() => {}).finally(() => setReady(true)); const i = setInterval(() => !document.hidden && flush().then(refresh).catch(() => {}), EVERY); return () => clearInterval(i); }, []);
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
  const pic = pics[k];
  return <>{top}<div className="story"><div className="storypic">{pic ? <img src={pic.url} alt={`كارت الإنجاز بشكل ${lib.CARDS[k].name}: ${d.main.big} ${d.main.tail}`} /> : <p className="mut" aria-live="polite">بنرسم الكارت...</p>}</div>
    <div className="col" style={{ minWidth: 0 }}><h2>اختار الشكل</h2><div className="storylooks">{Object.entries(lib.CARDS).map(([x, c]) => <button key={x} aria-pressed={k === x} onClick={() => setK(x)}><span>{pics[x] && <img src={pics[x].url} alt="" />}</span>{c.name}</button>)}</div>
      {me.name === 'wait' ? <p className="mut">اسمك لسه بيتراجع، فمش هيتكتب على الكارت دلوقتي.</p> : <label className="row" style={{ minHeight: 44 }}><input type="checkbox" checked={name} onChange={e => setName(e.target.checked)} />اكتب اسمي على الكارت</label>}
      <label className="row" style={{ minHeight: 44 }}><input type="checkbox" checked={rank} onChange={e => setRank(e.target.checked)} />اكتب مركزي في الترتيب</label>
      <Share pic={pic} site={lib.SITE} /><p className="mut">الصورة بتتعمل على جهازك، ومفيهاش رقمك ولا غلطاتك.</p></div></div></>;
}
