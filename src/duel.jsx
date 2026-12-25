import { useEffect, useMemo, useRef, useState } from 'react';
import { rpc } from './api.js';
import { Icon, Avatar, pts, num, dur, failText } from './ui.jsx';
import { SUBJECTS, Dot } from './pages.jsx';
import { Question } from './study.jsx';

const name = k => SUBJECTS.find(s => s[4] === k)?.[0] || k, wide = { maxWidth: 760, width: '100%', margin: '0 auto' }, link = { minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 };
const RES = { win: ['كسبت', 'var(--ok)'], loss: ['خسرت', 'var(--red)'], draw: ['تعادل', 'var(--pri)'] }, right = n => `${n} صح`, secs = n => `${n} ث`;
const Name = ({ u }) => <bdi style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{u}</bdi>;
const url = code => /^https?:$/.test(location.protocol) ? `${location.origin}${location.pathname}?join=${code}` : '';

// a challenge without a name on it: whoever opens the link or writes the code plays it
function Code({ code }) {
  const [said, setSaid] = useState(''), u = url(code);
  const send = async () => { const text = `بتحداك على MTI-Study. الكود: ${code}`; try { if (navigator.share && u) await navigator.share({ text, url: u }); else { await navigator.clipboard.writeText(u ? `${text}\n${u}` : text); setSaid('اتنسخ. ابعته لصاحبك.'); } } catch (e) { if (e.name !== 'AbortError') setSaid('انسخ الكود من هنا وابعته لصاحبك.'); } };
  return <div className="row wrap" style={{ gap: 14 }}><strong className="en" style={{ fontSize: 30, letterSpacing: 4, lineHeight: 1.3, userSelect: 'all' }}>{code}</strong><button className="btn gh" onClick={send}>{u ? 'ابعت اللينك لصاحبك' : 'انسخ الكود'}</button><span role="status">{said}</span></div>;
}

export function Duels({ app }) {
  const { me, act, people, fight, foe, join } = app, subs = SUBJECTS.filter(s => me.subs[s[4]]), [v, setV] = useState(null), [bad, setBad] = useState(false), [sub, setSub] = useState(app.sub || (subs.find(s => new Date(s[1] + 'T10:00:00+02:00') > Date.now()) || subs[0])[4]), [who, setWho] = useState(foe), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [said, setSaid] = useState(''), [sure, setSure] = useState('');
  const load = () => rpc('duels').then(x => { setV(x); setBad(false); }).catch(() => setBad(true));
  useEffect(() => { load(); const i = setInterval(() => !document.hidden && load(), 20000); return () => clearInterval(i); }, []);
  const n = v?.num, near = people.list.filter(p => p.u !== me.username).slice(0, 12);
  const send = to => act(async () => { setSaid(''); const d = await rpc('duel_new', { p_subject: sub, p_to: to || null }); await load(); setWho(''); if (to) fight(d); else { setSaid('الكود جاهز فوق في تحدياتك المفتوحة.'); } }, setBusy);
  const drop = d => sure !== d.id ? setSure(d.id) : act(async () => { try { await rpc('duel_drop', { p_id: d.id }); } finally { setSure(''); await load(); } }, setBusy);
  return <div style={wide} className="col">
    <section className="board col" style={{ padding: '28px 26px', gap: 12 }}><h1 className="ruq" style={{ fontSize: 44 }}>تحدي اتنين</h1><p style={{ fontSize: 17 }}>انت وصاحبك نفس الـ 10 أسئلة وبنفس الترتيب، و{n?.secs || 20} ثانية للسؤال. اللي يجاوب صح أكتر يكسب، ولو اتساويتوا يكسب الأسرع.</p><p>مش لازم تبقوا أونلاين مع بعض. كل واحد يلعب في وقته خلال يوم، والنتيجة تظهر لما الاتنين يخلصوا.</p>
      {n && <div className="row wrap" style={{ gap: '6px 22px', color: 'var(--hi)', fontWeight: 600 }}><span>الفوز {pts(n.win)}</span><span>التعادل {pts(n.draw)}</span><span>الخسارة {pts(n.loss)}</span></div>}</section>
    {!v ? <p className="mut">{bad ? failText() : 'ثواني...'}</p> : <>
      {v.open.length > 0 && <section className="card"><h2>تحدياتك المفتوحة</h2>{v.open.map(d => { const played = d.me?.done, late = `فاضل ${dur(Math.max(60, d.left))}`; return <div key={d.id} className="line col" style={{ gap: 8 }}><div className="row wrap sp"><div style={{ flex: '1 1 220px' }}><div>{!d.u ? 'مستني حد يدخل بالكود' : d.mine ? <>تحديت <Name u={d.u} /></> : <><Name u={d.u} /> بيتحداك</>}</div><span className="mut"><span className="en">{name(d.s)}</span> · {played ? `لعبت: ${right(d.me.hits)}. ${d.u ? 'مستنيين التاني' : ''}` : d.them?.done ? 'خلص ومستنيك' : late}</span></div>
          <div className="row">{!d.me && <button disabled={busy} onClick={() => drop(d)} style={{ ...link, color: 'var(--red)' }}>{sure === d.id ? 'متأكد؟' : d.mine ? 'الغيه' : 'ارفض'}</button>}<button className={`btn ${played ? 'gh' : ''}`} disabled={busy} onClick={() => fight(d)}>{played ? 'افتحه' : d.me ? 'كمّل' : 'العب'}</button></div></div>{d.code && <Code code={d.code} />}</div>; })}</section>}
      <section className="card col"><h2>اتحدى حد</h2>
        <label className="col" style={{ gap: 6 }}><span>المادة</span><select value={sub} onChange={e => setSub(e.target.value)}>{subs.map(s => <option key={s[4]} value={s[4]}>{s[0]}</option>)}</select></label>
        <form className="col" style={{ gap: 10 }} onSubmit={e => { e.preventDefault(); if (who.trim() && !busy) send(who.trim()); }}><label className="col" style={{ gap: 6 }}><span>اسمه على الموقع</span><input type="text" className="en" value={who} onChange={e => setWho(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck="false" maxLength={30} placeholder="nour" /></label>
          {near.length > 0 && <div className="row wrap" style={{ gap: 8 }} role="group" aria-label="آخر ناس كانوا هنا">{near.map(p => <button type="button" key={p.u} aria-pressed={who === p.u} onClick={() => setWho(p.u)} className="row" style={{ gap: 8, minHeight: 44, padding: '4px 12px', borderRadius: 99, border: `1.5px solid ${who === p.u ? 'var(--pri)' : 'var(--line)'}` }}><Dot on={p.ago < 120} /><bdi>{p.u}</bdi></button>)}</div>}
          <div className="row wrap"><button className="btn" disabled={busy || !who.trim()}>ابعت التحدي</button><button type="button" className="btn gh" disabled={busy} onClick={() => send('')}>أو اعمل كود لأي حد</button></div></form>{said && <p role="status">{said}</p>}</section>
      <section className="card col"><h2>معاك كود؟</h2><form className="row wrap" onSubmit={e => { e.preventDefault(); if (code.trim() && !busy) act(() => join(code), setBusy); }}><input type="text" className="en" aria-label="كود التحدي" value={code} onChange={e => setCode(e.target.value.toUpperCase())} autoComplete="off" spellCheck="false" maxLength={8} placeholder="K7M2QX" style={{ flex: '1 1 160px', width: 'auto', letterSpacing: 3, fontWeight: 600 }} /><button className="btn" disabled={busy || !code.trim()}>ادخل التحدي</button></form></section>
      {v.old.length > 0 && <section className="card"><div className="row sp wrap"><h2>نتايجك</h2><span className="mut">كسبت {num(v.win)}، وخسرت {num(v.loss)}</span></div>{v.old.map(d => <button key={d.id} className="row line" onClick={() => fight(d)} style={{ width: '100%' }}><Avatar u={d.u} /><span style={{ flex: 1 }}><Name u={d.u} /><span className="mut" style={{ display: 'block' }}><span className="en">{name(d.s)}</span>{d.res && ` · ${d.me.hits} ضد ${d.them.hits}`}</span></span><span style={{ textAlign: 'center' }}><strong style={{ color: d.res ? RES[d.res][1] : 'var(--mut)' }}>{d.res ? RES[d.res][0] : d.state === 'declined' ? 'اترفض' : 'وقته خلص'}</strong>{d.me?.paid > 0 && <span className="mut" style={{ display: 'block' }}>+{d.me.paid}</span>}</span></button>)}</section>}
      <section className="card"><h2>النقط بتتحسب إزاي</h2><ul style={{ margin: 0, paddingInlineStart: 20, display: 'grid', gap: 6 }}><li>لازم تجاوب {n.min} صح على الأقل عشان تاخد نقط، حتى لو كسبت.</li><li>لازم التاني يلعب بجد ويجاوب {n.other} صح على الأقل.</li><li>انت ونفس الشخص نقطكم بتتحسب مرة واحدة في اليوم، وتقدروا تلعبوا تاني من غير نقط.</li><li>أول {n.day} تحديات ليك في اليوم هي اللي عليها نقط. النهارده اتحسبلك {v.paid}.</li><li>محدش بيشوف التاني غلط في إيه، النتيجة والوقت بس.</li></ul></section>
      <section className="card row" style={{ gap: 16 }}><span aria-hidden="true" style={{ fontSize: 34, lineHeight: 1 }}>🎁</span><div><h2>الجوائز قريبًا</h2><p className="mut">هنعلن عنها هنا.</p></div></section></>}
  </div>;
}

const WHY = { few: n => `النقط بتبدأ من ${n.min} إجابات صح.`, other: () => 'من غير نقط، عشان التاني ماجاوبش كفاية.', pair: () => 'من غير نقط، عشان اتحسبتلكم نقط مع بعض النهارده.', cap: n => `من غير نقط، عشان خدت نقط ${n.day} تحديات النهارده.` };
export const Duel = ({ app }) => app.duel ? <Round key={app.duel} app={app} id={app.duel} /> : null;
// one challenge: before, during, waiting for the other one, and the result. The server keeps the clock
function Round({ app, id }) {
  const { data, go, act, setMe, refresh, fight } = app, [v, setV] = useState(null), [bad, setBad] = useState(''), [it, setIt] = useState(null), [res, setRes] = useState(null), [choice, setChoice] = useState(-1), [hits, setHits] = useState(0), [busy, setBusy] = useState(false), [now, setNow] = useState(0), sent = useRef(false), polls = useRef(0), qs = useMemo(() => new Map(data.all.map(q => [q.id, q])), [data]);
  const mix = (q, m) => ({ ...q, o: m.map(i => q.o[i]) }), load = () => rpc('duel_view', { p_id: id }).then(x => { setV(x); setBad(''); return x; }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); }, []);
  const wait = v?.state === 'open' && v.me?.done && !it;
  useEffect(() => { if (!wait) return; const i = setInterval(() => { if (!document.hidden && polls.current++ < 120) load().then(x => x && x.state !== 'open' && refresh()); }, 5000); return () => clearInterval(i); }, [wait]);
  const next = () => act(async () => {
    const r = await rpc('duel_next', { p_id: id }); setRes(null); setChoice(-1); sent.current = false; scrollTo(0, 0);
    if (r.end) { await load(); setIt(null); refresh(); } else { setHits(r.hits); setNow(Date.now()); setIt({ ...r, until: Date.now() + r.left * 1000 }); }
  }, setBusy);
  const pick = i => { if (sent.current) return; sent.current = true; setChoice(i); act(async () => { let r; try { r = await rpc('duel_answer', { p_id: id, p_pos: it.pos, p_choice: i }); } catch (e) { if (e.message === 'duel_over') return next(); throw e; } setRes({ ...r, right: r.ok ? i : -1 }); if (r.ok) setHits(h => h + 1); else setMe(m => ({ ...m, qs: { [it.q]: 0, ...m.qs } })); }, setBusy).then(ok => { if (!ok) setTimeout(() => { sent.current = false; }, 1500); }); };
  const left = it ? Math.max(0, (it.until - now) / 1000) : 0;
  useEffect(() => { if (!it || res) return; const i = setInterval(() => { setNow(Date.now()); if (Date.now() >= it.until) pick(-1); }, 100); return () => clearInterval(i); }, [it, res]);
  if (it && !qs.has(it.q)) return <div className="card col" style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}><h2>نزلت أسئلة جديدة</h2><p>حدّث الصفحة وكمّل التحدي.</p><button className="btn" onClick={() => location.reload()}>حدّث الصفحة</button></div>;
  if (it) return <div style={wide} className="col">
    <div className="row sp"><strong>سؤال {it.pos} من 10</strong><span>{v.u && <>ضد <Name u={v.u} />، </>}<strong>{right(hits)}</strong></span></div>
    <div className="row" style={{ gap: 12 }}><div style={{ flex: 1, height: 12, borderRadius: 6, background: 'var(--soft)', overflow: 'hidden' }} aria-hidden="true"><div style={{ width: `${left * 5}%`, height: '100%', background: left < 5 ? 'var(--red)' : 'var(--pri)' }} /></div><strong role="timer" style={{ width: 34, textAlign: 'center', fontSize: 22, lineHeight: 1 }}>{Math.ceil(left)}</strong></div>
    <Question key={it.pos} q={mix(qs.get(it.q), it.mix)} data={data} timed busy={busy} res={res} choice={choice} pick={pick} next={next} on={!res ? '' : res.ok ? `صح في ${secs(res.secs)}` : choice < 0 ? 'الوقت خلص' : 'غلط، والإجابة هتشوفها لما التاني يخلص'} cta={it.pos < 10 ? 'السؤال اللي بعده' : 'خلصت'} />
  </div>;
  const back = <button onClick={() => go('duels')} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)', alignSelf: 'flex-start' }}><Icon n="back" s={18} />كل التحديات</button>;
  if (!v) return <div style={wide} className="col">{back}<p className="mut" aria-live="polite">{bad || 'ثواني...'}</p></div>;
  const mid = { alignItems: 'center', textAlign: 'center', padding: '32px 20px' }, over = v.state !== 'open';
  const again = v.u && <button className="btn" disabled={busy} onClick={() => act(async () => fight(await rpc('duel_new', { p_subject: v.s, p_to: v.u })), setBusy)}>اتحداه تاني</button>;
  return <div style={wide} className="col">{back}
    {!over && !v.me?.done ? <section className="board col" style={{ padding: '28px 26px', gap: 12 }}><h1 className="ruq" style={{ fontSize: 38 }}>{v.u ? <>انت و<bdi>{v.u}</bdi></> : 'تحدي بالكود'}</h1><p className="en" style={{ textAlign: 'right', fontWeight: 600 }}>{name(v.s)}</p><p>10 أسئلة، والوقت بيبدأ أول ما تدوس. {v.them?.done ? 'التاني خلص، والنتيجة هتظهر أول ما تخلص.' : 'خلّصهم مرة واحدة، ولو النت فصل هتكمّل من السؤال اللي وقفت عنده.'}</p><button className="btn" disabled={busy} onClick={next} style={{ background: 'var(--hb)', color: 'var(--onhb)', alignSelf: 'flex-start' }}>{v.me ? 'كمّل' : 'ابدأ'}</button></section>
      : !over ? <section className="card col" style={mid}><div className="ruq en" style={{ fontSize: 64, fontWeight: 700, color: 'var(--pri)', lineHeight: 1.2 }}>{v.me.hits}/10</div><h1>خلصت دورك</h1><p>{v.u ? <>{v.them ? <><Name u={v.u} /> بيلعب دلوقتي.</> : <>مستنيين <Name u={v.u} /> يلعب.</>} النتيجة هتظهر هنا، وهتوصلك في الجرس.</> : 'ابعت الكود لصاحبك عشان يلعب نفس الأسئلة.'}</p><p className="mut">فاضل {dur(Math.max(60, v.left))}</p></section>
      : v.res ? <section className="card col pop" style={mid}><h1 style={{ fontSize: 40, color: RES[v.res][1] }}>{RES[v.res][0]}</h1>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto minmax(0,1fr)', gap: 16, alignItems: 'center', width: '100%', maxWidth: 440 }}>{[[app.me.username, v.me], null, [v.u, v.them]].map((x, i) => x ? <div key={i} className="col" style={{ alignItems: 'center', gap: 4 }}><Avatar u={x[0]} s={56} /><Name u={i ? x[0] : 'انت'} /><strong style={{ fontSize: 32, lineHeight: 1.2 }}>{x[1].hits}</strong><span className="mut">في {secs(x[1].secs)}</span></div> : <span key={i} className="mut">ضد</span>)}</div>
          {v.me.hits === v.them.hits && v.res !== 'draw' && <p>نفس عدد الإجابات الصح، والأسرع كسب.</p>}<p>{v.me.paid ? <strong>اتضافلك {pts(v.me.paid)}.</strong> : WHY[v.me.why]?.({ min: 6, day: 3 })}</p>{again}</section>
        : <section className="card col" style={mid}><h1>{v.state === 'expired' ? 'وقت التحدي خلص' : v.state === 'declined' ? 'التحدي اترفض' : 'التحدي اتلغى'}</h1>{v.state === 'expired' && <p>{v.me ? 'التاني مالعبش، فمفيش كسبان ولا نقط.' : 'التحدي ده ماتلعبش في وقته.'}</p>}{v.state === 'expired' && again}</section>}
    {v.code && !over && <section className="card col"><h2>كود التحدي</h2><Code code={v.code} /></section>}
    {v.items?.length > 0 && <section className="card"><div className="row sp wrap"><h2>أسئلتك</h2><span className="chip"><Icon n="lock" s={15} />ليك انت بس</span></div>{v.items.map((x, i) => { const q = qs.get(x.q); return q && <details key={i} className="line"><summary style={{ color: 'inherit', gap: 10 }}><span style={{ color: x.ok ? 'var(--ok)' : 'var(--red)', flex: 'none', width: 90 }}>{x.ok ? `صح، ${secs(x.secs)}` : x.choice === null || x.choice < 0 ? 'من غير إجابة' : 'غلط'}</span><span className="en" style={{ flex: 1, textAlign: 'left', fontWeight: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{q.q.replace(/[\^`]/g, '')}</span></summary><div className="col" style={{ padding: '8px 0 12px' }}><Question q={mix(q, x.mix)} data={data} still res={x} choice={x.choice ?? -1} pick={() => {}} on={x.ok ? 'صح' : 'الإجابة الصح باللون الأخضر'} /></div></details>; })}</section>}
  </div>;
}
