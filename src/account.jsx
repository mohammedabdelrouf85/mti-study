import { useEffect, useState } from 'react';
import { rpc, rename, setGender, setPicture } from './api.js';
import { PICS, picFile, usePic, setPic, askPic } from './pics.js';
import { up, Wait, Icon, Avatar, Meter, Seg, num, dur, FAIL, Gender, failText, Owner } from './ui.jsx';
import { SUBJECTS, FROM } from './pages.jsx';
import { EN, setLang } from './lang.js';
import { useKept } from './spot.js';
import { SignIn } from './reset.jsx';
import { MyNotes } from './mynotes.jsx';
import { StreakCard } from './streak.jsx';
import { InviteCard } from './invite.jsx';
import { OnProfile } from './challenges.jsx';
import { Badges } from './badges.jsx';
import { About, AboutChips } from './about.jsx';
import { MyStudyStats } from './study-stats.jsx';

const pct = (a, b) => b ? Math.round(100 * a / b) : 0, sum = l => l.reduce((a, b) => a + b, 0), subjects = n => n === 1 ? 'مادة واحدة' : n === 2 ? 'مادتين' : `${n} مواد`;
const date = (d, o) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { ...o, timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
const Private = () => <span className="chip"><Icon n="lock" s={15} />ليك انت بس</span>;
const Boxes = ({ list }) => <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(140px,45%),1fr))', gap: 20 }}>{list.map(([a, b, c]) => <div key={a}><div className="mut">{a}</div><strong style={{ fontSize: 'clamp(21px,5.6vw,28px)', lineHeight: 1.35, display: 'block' }}>{b}</strong>{c && <div className="mut">{c}</div>}</div>)}</div>;
const link = { minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5, alignSelf: 'flex-start' };

// "My account": the student's own profile and account in one page. What other students see is in profile.jsx.
// The numbers kept on the device show at once; the rest comes with the answer of the server.
export function Account({ app }) {
  const { me, want } = app, [tab, setTab] = useKept('account.tab', 'me'), [v, setV] = useState(null), [bad, setBad] = useState(''), [again, setAgain] = useState(0);
  useEffect(() => { let on = true; setBad(''); rpc('profile', { p_name: null }).then(x => on && setV(x)).catch(e => on && setBad(failText(e))); return () => { on = false; }; }, [again]);
  useEffect(() => { if (want === 'data') setTab('data'); }, [want]);
  return <>
    <div className="row" style={{ gap: 16 }}><Avatar u={me.username} s={72} /><div style={{ minWidth: 0 }}><h1 className="en" style={{ textAlign: 'right', overflowWrap: 'anywhere' }}>{me.username}<Owner u={me.username} /></h1><p className="mut">{`${num(me.total)} نقطة، المركز ${me.rank} من ${me.people}`}</p><AboutChips v={v} /></div></div>
    <StreakCard s={me.streak} />
    <Badges who="" />
    <Seg wrap v={tab} set={setTab} items={[['me', 'مذاكرتي'], ['data', 'بياناتي'], ['set', 'الإعدادات']]} />
    {tab === 'data' ? <Data app={app} v={v} save={x => setV(o => ({ ...o, ...x }))} wait={!v && <Wait bad={bad} again={() => setAgain(again + 1)} />} /> : tab === 'set' ? <Settings app={app} /> : <Study app={app} v={v} save={x => setV(o => ({ ...o, ...x }))} wait={!v && <Wait bad={bad} again={() => setAgain(again + 1)} n={2} />} />}</>;
}

function Study({ app, v, save, wait }) {
  const { me, go } = app, [by, setBy] = useKept('account.by', 'kind');
  const d = me.today - me.yesterday, S = Object.values(me.subs), all = k => S.reduce((a, s) => a + s[k], 0), right = all('ok'), n = all('done'), studied = SUBJECTS.filter(s => me.subs[s[4]]), most = Math.max(1, ...studied.map(s => me.subs[s[4]].secs));
  const list = v ? SUBJECTS.filter(s => v.subs[s[4]]).sort((a, b) => v.subs[b[4]] - v.subs[a[4]]) : [], rest = v ? v.total - sum(Object.values(v.subs)) : 0, top = v ? Math.max(rest, ...list.map(s => v.subs[s[4]])) : 0;
  return <>
    <Boxes list={[['نقطك', num(me.total), `المركز ${me.rank} من ${me.people}`], [up('النهارده'), num(me.today), d === 0 ? 'زي امبارح' : <><span className="en">{num(Math.abs(d))}</span> {d > 0 ? 'أكتر من امبارح' : 'أقل من امبارح'}</>], ['كروت حفظتها', num(all('known')), `من ${num(all('seen'))} شفتهم`], ['أسئلة صح', num(right), n ? `${pct(right, n)}% من اللي حليته` : 'لسه ماحلتش']]} />
    <button onClick={() => go('progress')} style={link}>شوف تقدمك ساعة بساعة</button>
    {wait || <section className="card"><div className="row sp wrap"><h2>نقطك في كل مادة</h2><span className="mut">{list.length ? `جمع نقط في ${subjects(list.length)} من ${S.length}` : ''}</span></div><p className="mut">الجزء ده زمايلك بيشوفوه لما يدوسوا على اسمك.</p>
      {list.map(([en, , , , k]) => <div key={k} className="line"><div className="row sp" style={{ paddingBottom: 6 }}><strong className="en" style={{ fontWeight: 600 }}>{en}</strong><strong className="en">{num(v.subs[k])}</strong></div><Meter p={pct(v.subs[k], top)} /></div>)}
      {rest > 0 && <div className="line"><div className="row sp" style={{ paddingBottom: 6 }}><span><strong style={{ fontWeight: 600 }}>نقط عامة</strong> <span className="mut">مش تابعة لمادة</span></span><strong className="en">{num(rest)}</strong></div><Meter p={pct(rest, top)} /></div>}
      {!v.total && <p className="mut" style={{ paddingTop: 10 }}>لسه مفيش نقط.</p>}</section>}
    {v?.stats?.show && <MyStudyStats s={v.stats} saved={stats => save({ stats })} />}
    {v && <OnProfile list={v.chals} own go={go} />}
    <section className="card col" style={{ gap: 10 }}><div className="row sp wrap"><h2>نقطك جت منين</h2><Private /></div>
      {v?.mine && <Seg v={by} set={setBy} items={[['kind', 'حسب النوع'], ['subject', 'حسب المادة']]} />}
      {by === 'subject' && v?.mine ? <BySubject from={v.mine.from} /> : <div>{Object.entries(FROM).filter(([k]) => me.from[k]).sort((x, y) => me.from[y[0]] - me.from[x[0]]).map(([k, n]) => <div key={k} className="row line sp"><span style={{ fontWeight: 600 }}>{n}</span><strong className="en">{num(me.from[k])}</strong></div>)}</div>}
      {!me.total && <p className="mut">لسه مفيش نقط. ابدأ بأي مادة.</p>}</section>
    <section className="card"><div className="row sp wrap"><h2>وقت المذاكرة</h2><span className="mut">النهارده {dur(all('secs_today'))}، وامبارح {dur(me.secs_yesterday)}</span></div>{studied.map(([en, , , , k]) => <div key={k} className="line"><div className="row sp wrap" style={{ gap: '2px 12px', paddingBottom: 6 }}><strong className="en" style={{ fontWeight: 600 }}>{en}</strong><span>{dur(me.subs[k].secs)}{me.subs[k].secs_today > 0 && <span className="mut">، منهم {dur(me.subs[k].secs_today)} النهارده</span>}</span></div><Meter p={pct(me.subs[k].secs, most)} /></div>)}<p className="mut" style={{ paddingTop: 8 }}>بيتعد وانت بتذاكر فعلًا، ويقف لو سبت الموقع دقيقة من غير ما تلمسه.</p></section>
    {v?.mine && <Time days={v.mine.days} />}
    <MyNotes app={app} /></>;
}

function BySubject({ from }) {
  const parts = [...SUBJECTS.map(s => [s[4], s[0]]), [null, 'نقط عامة']].map(([k, n]) => [k, n, from.filter(x => x.s === k)]).filter(x => x[2].length).sort((a, b) => (a[0] === null) - (b[0] === null) || sum(b[2].map(x => x.n)) - sum(a[2].map(x => x.n)));
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(300px,100%),1fr))', gap: '20px 36px', paddingTop: 8 }}>{parts.map(([k, n, l]) => <div key={k || 'all'}><h3 className={k ? 'en' : ''} style={{ textAlign: 'right' }}>{n}</h3>{l.map(x => <div key={x.k} className="row line sp" style={{ paddingBlock: 8 }}><span>{FROM[x.k] || x.k}</span><strong className="en">{num(x.n)}</strong></div>)}</div>)}</div>;
}

function Time({ days }) {
  const site = sum(days.map(d => d.site)), study = sum(days.map(d => d.study)), used = days.filter(d => d.site), best = used.reduce((a, d) => !a || d.study > a.study ? d : a, null), today = days.at(-1), line = days.slice(-14), top = Math.max(1, ...line.map(d => d.site));
  return <>
    <div className="row sp wrap"><h2>تحليل وقتك</h2><Private /></div>
    {!used.length ? <p className="mut">لسه مفيش وقت محسوب. هيظهر هنا أول ما تذاكر.</p> : <>
      <Boxes list={[['على الموقع', dur(site), `النهارده ${dur(today.site)}`], ['منه مذاكرة', dur(study), `${pct(study, site)}% من وقتك`], ['متوسط اليوم', dur(study / used.length), `مذاكرة، في ${used.length} ${used.length > 2 && used.length < 11 ? 'أيام دخلتها' : used.length === 1 ? 'يوم دخلته' : 'يوم دخلتهم'}`], ['أكتر يوم ذاكرت', best.study ? dur(best.study) : '-', best.study ? date(best.day, { weekday: 'long', day: 'numeric', month: 'long' }) : '']]} />
        <section className="card"><h2>يوم بيوم</h2><div className="row mut" style={{ gap: 16, padding: '4px 0 8px' }}>{[['var(--pri)', 'مذاكرة'], ['var(--mut)', 'باقي وقت الموقع']].map(([c, n]) => <span key={n} className="row" style={{ gap: 6 }}><i style={{ width: 12, height: 12, borderRadius: 3, background: c }} />{n}</span>)}</div>
          {[...line].reverse().map(d => <div key={d.day} className="line" style={{ paddingBlock: 9 }}><div className="row sp wrap" style={{ gap: '0 12px', fontSize: 14, paddingBottom: 4 }}><span>{date(d.day, { weekday: 'long', day: 'numeric', month: 'short' })}</span><span>{d.site ? <>{dur(d.study)} مذاكرة <span className="mut">من {dur(d.site)}</span></> : <span className="mut">مادخلتش</span>}</span></div><div style={{ display: 'flex', gap: 2, height: 8 }} aria-hidden="true"><i style={{ width: `${100 * d.study / top}%`, background: 'var(--pri)', borderRadius: 4 }} /><i style={{ width: `${100 * (d.site - d.study) / top}%`, background: 'var(--mut)', borderRadius: 4 }} /></div></div>)}</section>
      <p className="mut">وقت المذاكرة بيتعد وانت جوه مادة، ويقف لو سبت الموقع دقيقة من غير ما تلمسه. الوقت على الموقع بدأ يتحسب يوم 25 ديسمبر.</p></>}</>;
}

// who the student is: picture, name, how to sign in, the number, the invite link
function Data({ app, v, save, wait }) {
  const { me, setModal } = app;
  return <>
    <Pictures app={app} />
    <EditName app={app} />
    {wait || <About v={v} save={save} />}
    <SignIn app={app} />
    <section className="card row sp wrap"><div style={{ flex: '1 1 240px' }}><h3>رقم الواتساب</h3><p className="mut"><span className="en">{me.phone}</span>، والأدمن بس بيشوفه.</p></div>{!me.google && <button className="btn gh" onClick={() => setModal('code')}><Icon n="lock" />{app.noCode ? 'اعمل كود رجوع الباسورد' : 'كود رجوع جديد'}</button>}</section>
    <InviteCard /></>;
}

function Settings({ app }) {
  const { me, go, setModal, out } = app, card = 'card row sp wrap', text = { flex: '1 1 260px' };
  return <>
    <section className={card}><div style={text}><h3>شكل الموقع</h3><p className="mut">اختار الثيم اللي يعجبك، دارك أو لايت.</p></div><button className="btn gh" onClick={() => setModal('look')}><Icon n="brush" />غيّر الثيم</button></section>
    <section className={card}><div style={text}><h3>لغة الموقع</h3><p className="mut">نفس حسابك ونقطك في النسختين، وتقدر ترجع في أي وقت.</p></div><Seg v={EN ? 'en' : 'ar'} set={l => l !== (EN ? 'en' : 'ar') && setLang(l)} items={[['ar', '\u0639\u0631\u0628\u064a'], ['en', 'English']]} /></section>
    <section className={card}><div style={text}><h3>الدعم والتقييم</h3><p className="mut">ابعت للأدمن مشكلة أو اقتراح، وشوف الرد على بلاغاتك، وقيّم الموقع.</p></div><button className="btn gh" onClick={() => go('support')}><Icon n="mail" />افتح الدعم</button></section>
    <div className="row wrap"><button className="btn gh" onClick={out}><Icon n="out" />تسجيل الخروج</button>{!me.admin && <button className="btn gh" onClick={() => setModal('del')} style={{ color: 'var(--red)', borderColor: 'var(--red)' }}><Icon n="trash" />امسح حسابي</button>}</div></>;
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
  return <section className="card col"><div className="row sp wrap"><div><h2>اسمك على الموقع</h2><strong className="en">{me.username}</strong><Owner u={me.username} /></div>{!on && <button className="btn gh" onClick={() => { setOn(true); setDone(''); setErr(''); }}>{me.ask ? 'غيّر الطلب' : 'عدّل الاسم'}</button>}</div>
    {me.ask && <div className="row sp wrap" role="status"><p style={{ flex: '1 1 260px' }}>الاسم <span className="en">{me.ask}</span> مستني موافقة الأدمن، وهيوصلك إشعار بالرد. لحد وقتها اسمك زي ما هو{!me.google && '، وادخل بيه عادي'}.</p><button disabled={busy} onClick={() => run(() => rpc('name_cancel'))} style={{ minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 }}>الغي الطلب</button></div>}
    {on && <form className="col" onSubmit={save} noValidate><label className="col" style={{ gap: 6 }}><span>الاسم الجديد</span><input type="text" className="en" name="newname" autoComplete="off" autoCapitalize="none" spellCheck="false" maxLength={20} placeholder="menna_ali" value={u} onChange={e => { setU(e.target.value); setErr(''); }} /><span className="mut">اسمك الحقيقي بالإنجليزي. لو مناسب هيتغير على طول، ولو لأ الأدمن هيراجعه الأول.{!me.google && ' وأول ما يتغير هتدخل الموقع بيه، وبنفس الباسورد.'}</span></label>
      <div className="row wrap"><button className="btn" disabled={busy || !u.trim()}>{busy ? 'ثواني...' : 'احفظ الاسم'}</button><button type="button" className="btn gh" disabled={busy} onClick={() => { setOn(false); setErr(''); }}>إلغاء</button></div></form>}
    {err && <p className="err" role="alert">{err}</p>}{done && <p role="status" style={{ color: 'var(--ok)' }}>{done}</p>}
    <div className="row line sp wrap"><div><strong style={{ fontWeight: 600 }}>ولد ولا بنت؟</strong><div className="mut">لو ما اخترتش صورة، صورتك بتتحدد على أساسه.</div></div><div style={{ flex: '0 1 240px' }}><Gender v={me.gender} busy={busy} set={g => g !== me.gender && run(async () => { await setGender(g); askPic(me.username); })} /></div></div></section>;
}
