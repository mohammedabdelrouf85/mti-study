import { useEffect, useState } from 'react';
import { rpc, rename, setGender, setPicture } from './api.js';
import { PICS, picFile, usePic, setPic, askPic } from './pics.js';
import { Wait, Icon, Avatar, Meter, num, dur, FAIL, Gender, failText } from './ui.jsx';
import { SUBJECTS, FROM, Streak } from './pages.jsx';
import { SignIn } from './reset.jsx';
import { MyNotes } from './mynotes.jsx';
import { StreakCard } from './streak.jsx';

const pct = (a, b) => b ? Math.round(100 * a / b) : 0, sum = l => l.reduce((a, b) => a + b, 0), subjects = n => n === 1 ? 'مادة واحدة' : n === 2 ? 'مادتين' : `${n} مواد`;
const date = (d, o) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { ...o, timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
const Private = () => <span className="chip"><Icon n="lock" s={15} />ليك انت بس</span>;
const Boxes = ({ list }) => <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(140px,45%),1fr))', gap: 20 }}>{list.map(([a, b, c]) => <div key={a}><div className="mut">{a}</div><strong style={{ fontSize: 'clamp(21px,5.6vw,28px)', lineHeight: 1.35, display: 'block' }}>{b}</strong>{c && <div className="mut">{c}</div>}</div>)}</div>;

// Everyone's page, opened from the rankings. The server sends "mine" to the owner only.
export function Profile({ app }) {
  const { go, who } = app, [v, setV] = useState(null), [bad, setBad] = useState(''), [again, setAgain] = useState(0);
  useEffect(() => { let on = true; setV(null); setBad(''); rpc('profile', { p_name: who || null }).then(x => on && setV(x)).catch(e => on && setBad(e.message === 'no_student' ? 'البروفايل ده مش موجود. ممكن يكون اسمه اتغير أو مسح حسابه.' : failText(e))); return () => { on = false; }; }, [who, again]);
  const back = <button onClick={() => go('board')} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)', alignSelf: 'flex-start' }}><Icon n="back" s={18} />الترتيب</button>;
  if (!v) return <>{back}<Wait bad={bad} again={() => setAgain(again + 1)} /></>;
  const list = SUBJECTS.filter(s => v.subs[s[4]]).sort((a, b) => v.subs[b[4]] - v.subs[a[4]]), rest = v.total - sum(Object.values(v.subs)), u = v.me ? app.me.username : v.u, most = Math.max(rest, ...list.map(s => v.subs[s[4]]));
  const about = [v.nat && (v.nat === 'eg' ? 'الجنسية: مصري' : 'الجنسية: أجنبي'), v.year && YEARS[v.year - 1]].filter(Boolean);
  return <>{back}
    <div className="row" style={{ gap: 16 }}><Avatar u={u} s={72} /><div><h1 className="en" style={{ textAlign: 'right', overflowWrap: 'anywhere' }}>{u}</h1>{v.me && <p className="mut">ده بروفايلك</p>}{about.length > 0 && <div className="row wrap" style={{ gap: 8, paddingTop: 6 }}>{about.map(x => <span key={x} className="chip">{x}</span>)}</div>}</div></div>
    {!v.me && <button className="btn" onClick={() => app.dare(v.u)} style={{ alignSelf: 'flex-start' }}><Icon n="duo" />اتحداه</button>}
    {v.me && <Pictures app={app} />}
    {v.me && <EditName app={app} />}
    {v.me && <About v={v} save={x => setV(o => ({ ...o, ...x }))} />}
    {v.me && <SignIn app={app} />}
    <Boxes list={[['كل النقط', num(v.total)], ['الترتيب الكلي', v.rank, `من ${num(v.people)}`], ['جمع نقط في', list.length ? subjects(list.length) : 'لسه مفيش', `من ${Object.keys(app.me.subs).length} مواد`]]} />
    <section className="card"><h2>{v.me ? 'نقطك في كل مادة' : 'النقط في كل مادة'}</h2>{v.me && <p className="mut">الجزء ده زمايلك بيشوفوه لما يدوسوا على اسمك.</p>}
      {list.map(([en, , , , k]) => <div key={k} className="line"><div className="row sp" style={{ paddingBottom: 6 }}><strong className="en" style={{ fontWeight: 600 }}>{en}</strong><strong className="en">{num(v.subs[k])}</strong></div><Meter p={pct(v.subs[k], most)} /></div>)}
      {rest > 0 && <div className="line"><div className="row sp" style={{ paddingBottom: 6 }}><span><strong style={{ fontWeight: 600 }}>نقط عامة</strong> <span className="mut">مش تابعة لمادة</span></span><strong className="en">{num(rest)}</strong></div><Meter p={pct(rest, most)} /></div>}
      {!v.total && <p className="mut" style={{ paddingTop: 10 }}>لسه مفيش نقط.</p>}</section>
    {v.me && <StreakCard s={app.me.streak} />}
    {v.me && <MyNotes app={app} />}
    {v.mine && <Mine v={v} me={app.me} />}</>;
}

const YEARS = ['سنة أولى', 'سنة تانية', 'سنة تالتة', 'سنة رابعة'];

// optional, and seen by everyone. Pressing the chosen answer again takes it back
function About({ v, save }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), nat = v.nat || null, year = v.year || null;
  const set = async (n, y) => { if (busy) return; setBusy(true); setErr(''); try { await rpc('set_about', { p_nationality: n, p_year: y }); save({ nat: n, year: y }); } catch (x) { setErr(failText(x)); } setBusy(false); };
  const seg = (label, cur, items, pick) => <div className="col" style={{ gap: 6 }}><strong style={{ fontWeight: 600 }}>{label}</strong><div className="seg" role="group" aria-label={label} style={{ flexWrap: 'wrap' }}>{items.map(([k, n]) => <button key={k} type="button" aria-pressed={cur === k} disabled={busy} onClick={() => pick(cur === k ? null : k)} style={{ flex: '1 1 110px' }}>{n}</button>)}</div></div>;
  return <section className="card col"><div><h2>الجنسية وسنة الدراسة</h2><p className="mut">اختياري. اللي تختاره بيظهر لكل الطلاب في بروفايلك، ودوس عليه تاني لو عايز تشيله.</p></div>
    {seg('الجنسية', nat, [['eg', 'مصري'], ['foreign', 'أجنبي']], n => set(n, year))}
    {seg('سنة الدراسة', year, YEARS.map((n, i) => [i + 1, n]), y => set(nat, y))}
    {err && <p className="err" role="alert">{err}</p>}</section>;
}

// six cartoon pictures to choose from. Photos are not allowed
function Pictures({ app }) {
  const u = app.me.username, mine = usePic(u), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const pick = async k => { if (busy || k === mine) return; setBusy(true); setErr(''); try { await setPicture(k); setPic(u, k); } catch (x) { setErr(failText(x)); } setBusy(false); };
  return <section className="card col"><div><h2>صورتك</h2><p className="mut">اختار الصورة اللي تعجبك. زمايلك بيشوفوها جنب اسمك.</p></div>
    <div role="group" aria-label="صورتك" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 96px))', gap: 14, justifyContent: 'center' }}>{PICS.map((k, i) => <button key={k} type="button" aria-pressed={mine === k} aria-label={`صورة رقم ${i + 1}`} disabled={busy} onClick={() => pick(k)} style={{ padding: 3, borderRadius: '50%', aspectRatio: '1', border: `3px solid ${mine === k ? 'var(--pri)' : 'transparent'}` }}><img src={picFile(k)} alt="" width="96" height="96" style={{ display: 'block', width: '100%', height: 'auto', borderRadius: '50%' }} /></button>)}</div>
    {err && <p className="err" role="alert">{err}</p>}</section>;
}

// a name that the review accepts changes at once. Any other one waits for the admin, and the old name stays
function EditName({ app }) {
  const { me, refresh } = app, [on, setOn] = useState(false), [u, setU] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState('');
  const run = async f => { if (busy) return; setBusy(true); setErr(''); setDone(''); try { await f(); await refresh(); } catch (x) { setErr(failText(x)); } setBusy(false); };
  const save = e => { e.preventDefault(); const n = u.trim().toLowerCase(); if (!/^[a-z0-9_.]{3,20}$/.test(n)) return setErr(FAIL.username);
    run(async () => { const r = await rename(n); setOn(false); setU(''); if (!r.wait) setDone(me.google ? 'اسمك اتغير.' : 'اسمك اتغير. ادخل الموقع بعد كده بالاسم الجديد وبنفس الباسورد.'); }); };
  return <section className="card col"><div className="row sp wrap"><div><h2>اسمك على الموقع</h2><strong className="en">{me.username}</strong></div>{!on && <button className="btn gh" onClick={() => { setOn(true); setDone(''); setErr(''); }}>{me.ask ? 'غيّر الطلب' : 'عدّل الاسم'}</button>}</div>
    {me.ask && <div className="row sp wrap" role="status"><p style={{ flex: '1 1 260px' }}>الاسم <span className="en">{me.ask}</span> مستني موافقة الأدمن، وهيوصلك إشعار بالرد. لحد وقتها اسمك زي ما هو{!me.google && '، وادخل بيه عادي'}.</p><button disabled={busy} onClick={() => run(() => rpc('name_cancel'))} style={{ minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 }}>الغي الطلب</button></div>}
    {on && <form className="col" onSubmit={save} noValidate><label className="col" style={{ gap: 6 }}><span>الاسم الجديد</span><input type="text" className="en" name="newname" autoComplete="off" autoCapitalize="none" spellCheck="false" maxLength={20} placeholder="menna_ali" value={u} onChange={e => { setU(e.target.value); setErr(''); }} /><span className="mut">اسمك الحقيقي بالإنجليزي. لو مناسب هيتغير على طول، ولو لأ الأدمن هيراجعه الأول.{!me.google && ' وأول ما يتغير هتدخل الموقع بيه، وبنفس الباسورد.'}</span></label>
      <div className="row wrap"><button className="btn" disabled={busy || !u.trim()}>{busy ? 'ثواني...' : 'احفظ الاسم'}</button><button type="button" className="btn gh" disabled={busy} onClick={() => { setOn(false); setErr(''); }}>إلغاء</button></div></form>}
    {err && <p className="err" role="alert">{err}</p>}{done && <p role="status" style={{ color: 'var(--ok)' }}>{done}</p>}
    <div className="row line sp wrap"><div><strong style={{ fontWeight: 600 }}>ولد ولا بنت؟</strong><div className="mut">لو ما اخترتش صورة، صورتك بتتحدد على أساسه.</div></div><div style={{ flex: '0 1 240px' }}><Gender v={me.gender} busy={busy} set={g => g !== me.gender && run(async () => { await setGender(g); askPic(me.username); })} /></div></div></section>;
}

function Mine({ v, me }) {
  const { from, secs, days } = v.mine, parts = [...SUBJECTS.map(s => [s[4], s[0]]), [null, 'نقط عامة']].map(([k, n]) => [k, n, from.filter(x => x.s === k)]).filter(x => x[2].length).sort((a, b) => (a[0] === null) - (b[0] === null) || sum(b[2].map(x => x.n)) - sum(a[2].map(x => x.n)));
  const site = sum(days.map(d => d.site)), study = sum(days.map(d => d.study)), used = days.filter(d => d.site), best = used.reduce((a, d) => !a || d.study > a.study ? d : a, null), today = days.at(-1), line = days.slice(-14), top = Math.max(1, ...line.map(d => d.site)), subs = SUBJECTS.filter(s => secs[s[4]]).sort((a, b) => secs[b[4]] - secs[a[4]]);
  return <>
    <section className="card"><div className="row sp wrap"><h2>نقطك جت منين</h2><Private /></div><p style={{ padding: '6px 0' }}><Streak s={me.streak} /></p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(300px,100%),1fr))', gap: '20px 36px', paddingTop: 8 }}>{parts.map(([k, n, l]) => <div key={k || 'all'}><h3 className={k ? 'en' : ''} style={{ textAlign: 'right' }}>{n}</h3>{l.map(x => <div key={x.k} className="row line sp" style={{ paddingBlock: 8 }}><span>{FROM[x.k] || x.k}</span><strong className="en">{num(x.n)}</strong></div>)}</div>)}</div>
      {!parts.length && <p className="mut">لسه مفيش نقط. ابدأ بأي مادة.</p>}</section>
    <div className="row sp wrap"><h2>تحليل وقتك</h2><Private /></div>
    {!used.length ? <p className="mut">لسه مفيش وقت محسوب. هيظهر هنا أول ما تذاكر.</p> : <>
      <Boxes list={[['على الموقع', dur(site), `النهارده ${dur(today.site)}`], ['منه مذاكرة', dur(study), `${pct(study, site)}% من وقتك`], ['متوسط اليوم', dur(study / used.length), `مذاكرة، في ${used.length} ${used.length > 2 && used.length < 11 ? 'أيام دخلتها' : used.length === 1 ? 'يوم دخلته' : 'يوم دخلتهم'}`], ['أكتر يوم ذاكرت', best.study ? dur(best.study) : '-', best.study ? date(best.day, { weekday: 'long', day: 'numeric', month: 'long' }) : '']]} />
      <div className="g2" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(320px,100%),1fr))' }}>
        <section className="card"><h2>وقتك في كل مادة</h2>{subs.length ? subs.map(([en, , , , k]) => <div key={k} className="line"><div className="row sp wrap" style={{ gap: '2px 12px', paddingBottom: 6 }}><strong className="en" style={{ fontWeight: 600 }}>{en}</strong><span>{dur(secs[k])} <span className="mut">({pct(secs[k], study)}%)</span></span></div><Meter p={pct(secs[k], secs[subs[0][4]])} /></div>) : <p className="mut" style={{ paddingTop: 10 }}>لسه ماذاكرتش أي مادة.</p>}</section>
        <section className="card"><h2>يوم بيوم</h2><div className="row mut" style={{ gap: 16, padding: '4px 0 8px' }}>{[['var(--pri)', 'مذاكرة'], ['var(--mut)', 'باقي وقت الموقع']].map(([c, n]) => <span key={n} className="row" style={{ gap: 6 }}><i style={{ width: 12, height: 12, borderRadius: 3, background: c }} />{n}</span>)}</div>
          {[...line].reverse().map(d => <div key={d.day} className="line" style={{ paddingBlock: 9 }}><div className="row sp wrap" style={{ gap: '0 12px', fontSize: 14, paddingBottom: 4 }}><span>{date(d.day, { weekday: 'long', day: 'numeric', month: 'short' })}</span><span>{d.site ? <>{dur(d.study)} مذاكرة <span className="mut">من {dur(d.site)}</span></> : <span className="mut">مادخلتش</span>}</span></div><div style={{ display: 'flex', gap: 2, height: 8 }} aria-hidden="true"><i style={{ width: `${100 * d.study / top}%`, background: 'var(--pri)', borderRadius: 4 }} /><i style={{ width: `${100 * (d.site - d.study) / top}%`, background: 'var(--mut)', borderRadius: 4 }} /></div></div>)}</section></div>
      <p className="mut">وقت المذاكرة بيتعد وانت جوه مادة، ويقف لو سبت الموقع دقيقة من غير ما تلمسه. الوقت على الموقع بدأ يتحسب يوم 25 ديسمبر.</p></>}</>;
}
