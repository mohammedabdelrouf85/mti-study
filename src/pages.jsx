import { Scene, pic, I3 } from './fx.jsx';
import { Suspense, useEffect, useRef, useState } from 'react';
import { later } from './load.jsx';
import { rpc, removeAccount } from './api.js';
import { Plan } from './plan.jsx';
import { Countdown } from './countdown.jsx';
import { StreakCard } from './streak.jsx';
import { Ready } from './ready.jsx';
import { Send } from './notify.jsx';
import { Topics, slides } from './topic.jsx';
import { Art, Looks } from './looks.jsx';
import { Intro } from './intro.jsx';
import { AfterExam, AfterAnswers } from './after.jsx';
import { HoursAsk, HourAnswers } from './hours.jsx';
import { ResultAsk, ResultsAdmin } from './goal.jsx';
import { ClosingCard, ClosingPopup, ClosingPreview } from './closing.jsx';
import { InviteCard, SourceAsk, Invites } from './invite.jsx';
import { Tip } from './tips.jsx';
import { Film } from './film.jsx';
import { NightCard, nightOpen } from './night.jsx';
import { Code } from './reset.jsx';
import { SearchBar } from './search.jsx';
import { Inbox, Ratings } from './support.jsx';
import { EasyCard } from './easy.jsx';
import { HardCard } from './hard.jsx';
import { MineCard, RedoCard } from './mine.jsx';
import { Notes } from './notes.jsx';
import { MyNotes } from './mynotes.jsx';
import { FriendNotes } from './friends.jsx';
import { People, Online } from './people.jsx';
import { stamp } from './stamp.js';
import { useKept } from './spot.js';
import { EN, setLang } from './lang.js';
import { up, Icon, Wait, Avatar, Meter, Seg, num, pts, ago, dur, FAIL } from './ui.jsx';

const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
export const SUBJECTS = [
  ['Database 1', '2026-12-27', '#b8402c', 'M30 20c0-12 60-12 60 0s-60 12-60 0v40c0 12 60 12 60 0V20 M30 34c0 12 60 12 60 0 M30 47c0 12 60 12 60 0', 'db1'],
  ['Information Systems Analysis', '2026-12-29', '#256489', 'M8 12h32v20H8z M40 22h22 M56 16l6 6-6 6 M78 22m-14 0a14 14 0 1 0 28 0a14 14 0 1 0-28 0 M78 36v14 M62 50h32v20H62z', 'isa'],
  ['Finance and Financial Management', '2026-12-31', '#28704f', 'M14 8v62h94 M22 60c22-2 30-18 44-22s24-18 36-28 M90 10h12v12', 'fin'],
  ['Money and Banking', '2027-01-04', '#80531b', 'M14 30L60 8l46 22z M24 36v26 M44 36v26 M76 36v26 M96 36v26 M12 70h96', 'money'],
  ['Cost Accounting', '2027-01-10', '#743a6c', 'M36 6h48v68H36z M43 14h34v12H43z M45 38h4 M58 38h4 M71 38h4 M45 50h4 M58 50h4 M71 50h4 M45 62h4 M58 62h4 M71 62h4', 'cost'],
  ['Introduction to Computer Programming', '2027-01-12', '#34495e', 'M40 14c-14 0-6 22-18 26 12 4 4 26 18 26 M80 14c14 0 6 22 18 26-12 4-4 26-18 26 M54 58l12-36', 'prog'],
  // Accounting. An afternoon exam carries its time; a date alone means 10 in the morning
  ['Fundamentals of Audit', '2026-12-27T13:00', '#2f6b5e', 'M26 8h50v62H26z M36 22h30 M36 34h18 M78 48m-13 0a13 13 0 1 0 26 0a13 13 0 1 0-26 0 M88 58l14 14', 'audit', 'acc']];
export const at = (d = '') => new Date((d.includes('T') ? d : d + 'T10:00') + ':00+02:00'), when = d => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', ...(d.includes('T') && { hour: 'numeric', minute: '2-digit' }), timeZone: 'Africa/Cairo' }).format(at(d));
const days = n => n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : `${n} ${n < 11 ? 'أيام' : 'يوم'}`;
// days in a row, and what is missing for today
export const Streak = ({ s }) => { const ok = s.secs >= s.need, left = Math.ceil((s.need - s.secs) / 60); return <>{s.n ? <>بقالك <strong>{days(s.n)}</strong> ورا بعض. </> : ''}{ok ? `تعالى بكرة تاخد ${pts(s.next)}.` : s.next ? `ذاكر ${left} ${left > 2 && left < 11 ? 'دقايق' : 'دقيقة'} كمان النهارده تاخد ${pts(s.next)}.` : `ذاكر ${left} ${left > 2 && left < 11 ? 'دقايق' : 'دقيقة'} النهارده يتحسبلك أول يوم، ومن بكرة فيه نقط زيادة.`}</>; };
const progress = s => pct(s.known + s.ok, s.cards + s.qs);

const MAJORS = [['mis', 'MIS'], ['acc', 'Accounting']];
// the choice is kept on the device too, so the page opens right before the server answers
function useMajor() {
  const [m, set] = useState(() => { try { return localStorage.getItem('major') === 'acc' ? 'acc' : 'mis'; } catch { return 'mis'; } });
  const keep = v => { set(v); try { localStorage.setItem('major', v); } catch { /* private window */ } };
  useEffect(() => { rpc('my_major').then(v => v && keep(v)).catch(() => { /* stays as on this device */ }); }, []);
  return [m, v => { keep(v); rpc('set_major', { p_major: v }).catch(() => { /* kept on this device */ }); }];
}

export function Home({ app }) {
  const { go, me, open, setModal } = app, [now, setNow] = useState(Date.now()), [top, setTop] = useState(null), [major, setMajor] = useMajor();
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 30000); rpc('board', { p_span: 'day' }).then(setTop).catch(() => setTop({ rows: [] })); return () => clearInterval(i); }, []);
  const mine = k => Object.values(me.subs).reduce((a, x) => a + x[k], 0);
  const next = SUBJECTS.find(s => at(s[1]) > now), ready = next && me.subs[next[4]] ? next[4] : SUBJECTS.find(s => me.subs[s[4]])?.[4], ms = next ? at(next[1]) - now : 0, count = [['يوم', Math.floor(ms / 864e5)], ['ساعة', Math.floor(ms / 36e5) % 24], ['دقيقة', Math.floor(ms / 6e4) % 60]];
  return <>
    <section className="board hiboard"><div className="col" style={{ gap: 12 }}><h1>كل مواد الفاينل<br />في مكان واحد</h1><p style={{ fontSize: 17 }}>لطلبة الجامعة الحديثة للتكنولوجيا والمعلومات، MTI.</p>
      <div className="nums">{[[Object.keys(me.subs).length, 'مواد'], [mine('cards'), 'فلاش كارد'], [mine('qs'), 'سؤال بإجابته']].map(([v, t]) => <span key={t}><b>{num(v)}</b>{t}</span>)}</div></div><Scene /></section>
    <ClosingCard app={app} />
    <StreakCard s={me.streak} />
    <section className="col"><h2>التخصص</h2><div className="picks">{MAJORS.map(([k, n]) => <button key={k} className="pic" aria-pressed={major === k} onClick={() => setMajor(k)}><img src={pic(k)} alt="" /><span className="in"><strong className="en">{n}</strong><span className="mut">{k === 'mis' ? 'نظم المعلومات الإدارية' : 'المحاسبة'}</span></span></button>)}</div></section>
    <section className="col"><h2>المواد</h2><div className="subs">{SUBJECTS.filter(x => (x[5] || 'mis') === major).map(([en, d, , , k]) => { const s = me.subs[k]; return <button key={en} className="pic" disabled={!s} onClick={() => open(k)}><img src={pic(k)} alt="" /><span className="in"><strong className="en">{en}</strong>{d && <span className="mut">{when(d)}</span>}{s ? <><span className="row sp"><span style={{ fontWeight: 600 }}>{s.secs ? `ذاكرت ${dur(s.secs)}` : 'لسه ماذاكرتهاش'}</span><span className="mut">{progress(s)}%</span></span><Meter p={progress(s)} /></> : <span className="row" style={{ gap: 6, fontWeight: 600 }}><Icon n="lock" s={17} />قريب</span>}</span></button>; })}</div></section>
    {!(app.focus && me.duels > 0) && <button className="card row cover" onClick={() => app.dare()} style={{ gap: 16, width: '100%', ...(me.duels > 0 && { borderColor: 'var(--pri)' }) }}><I3 n="people" /><span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>{!me.duels ? 'اتحدى صاحبك' : me.duels === 1 ? 'عندك تحدي مستنيك' : me.duels === 2 ? 'عندك تحديين مستنيينك' : `عندك ${me.duels} تحديات مستنياك`}</strong><span className="mut">نفس الأسئلة، والأسرع يكسب.</span></span></button>}
    <FriendsCard app={app} />
    {!app.focus && <AskCard app={app} />}
    {!app.focus && <button className="card row cover" onClick={() => go('posts')} style={{ gap: 16, width: '100%' }}><I3 n="people" /><span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>بوستات الدفعة</strong><span className="mut">اقرا كلمة تشجعك، واكتب واحدة لزمايلك.</span></span></button>}
    <section className="col wide"><h2 style={{ fontSize: 28 }}>إزاي تستخدم الموقع</h2><Film /></section>
    <section className="card"><div className="row sp"><h2>أوائل النهارده</h2><button onClick={() => go('board')} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>الترتيب كله</button></div>{!top ? <div style={{ paddingTop: 12 }}><Wait /></div> : top.rows.length ? top.rows.slice(0, 5).map(p => <Row key={p.r} p={p} see={app.see} />) : <p className="mut" style={{ padding: '12px 0' }}>لسه محدش جمع نقط النهارده. ابدأ انت.</p>}</section>
  </>;
}
// the way to the friends page, from the home page and the rankings. What waits for an answer stays out of it in focus mode
const FriendsCard = ({ app }) => { const n = app.focus ? 0 : app.me.friend_asks || 0; return <button className="card row cover" onClick={() => app.go('friends')} style={{ gap: 16, width: '100%', ...(n > 0 && { borderColor: 'var(--pri)' }) }}><I3 n="cup" /><span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>{!n ? 'أصحابي' : n === 1 ? 'عندك طلب صداقة مستني ردك' : n === 2 ? 'عندك طلبين صداقة مستنيين ردك' : `عندك ${n} طلبات صداقة مستنية ردك`}</strong><span className="mut">ضيف أصحابك، وشوف ترتيبك بينهم وإزاي تبقى الأول.</span></span></button>; };
// questions between students. Not on the page in focus mode
const AskCard = ({ app }) => { const n = app.me.asks || 0; return <button className="card row cover" onClick={() => app.askTo()} style={{ gap: 16, width: '100%', ...(n > 0 && { borderColor: 'var(--pri)' }) }}><I3 n="people" /><span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>{!n ? 'اسأل زميلك' : n === 1 ? 'عندك سؤال مستني إجابتك' : n === 2 ? 'عندك سؤالين مستنيين إجابتك' : `عندك ${n} أسئلة مستنية إجابتك`}</strong><span className="mut">حاجة مش فاهمها في مادة؟ اسأل حد من زمايلك.</span></span></button>; };
export const Rules = () => <ul style={{ margin: 0, paddingInlineStart: 20, display: 'grid', gap: 6 }}>
  <li><strong>الوقت:</strong> 20 نقطة في الساعة وانت بتحل أو بتقلب كروت. لو وقفت مفيش نقط.</li>
  <li><strong>كل يوم:</strong> لو ذاكرت 10 دقايق كل يوم بتاخد 5 نقط تاني يوم، وبتزيد 5 كل يوم لحد 30.</li>
  <li><strong>أسئلة بترجعلك:</strong> بعد يوم، وبعدها 3 أيام، وبعدها أسبوع. الصح بـ 4 وبعدها 8 وبعدها 15، وفي صح وغلط بـ 2 وبعدها 4 وبعدها 7.</li>
  <li><strong>غلطاتك:</strong> لو رجعت حليتها صح بعد 10 دقايق أو أكتر بتاخد نص نقط السؤال، مرة واحدة.</li>
  <li><strong>أول 10 كل يوم:</strong> من 50 نقطة للأول لحد 3 للعاشر.</li>
  <li><strong>الكروت:</strong> نقطها بتتثبت بعد الكويز.</li></ul>;
const MEDALS = [['🥇', 'الأول', '#f6d860'], ['🥈', 'التاني', '#d9dfdc'], ['🥉', 'التالت', '#e0a173'], ['', 'الرابع', '#9fc6e8']];
export const Row = ({ p, see }) => <button className="row line" onClick={() => see(p.u)} style={{ width: p.me ? 'calc(100% + 20px)' : '100%', ...(p.me && { background: 'var(--soft)', borderRadius: 10, paddingInline: 10, marginInline: -10 }) }}><span style={{ width: 34, fontWeight: 700, fontSize: p.r < 4 ? 24 : 17, textAlign: 'center', flex: 'none' }}>{p.r < 4 ? <span role="img" aria-label={MEDALS[p.r - 1][1]}>{MEDALS[p.r - 1][0]}</span> : p.r}</span><Avatar u={p.u} /><span className="en" style={{ flex: 1, fontWeight: 500, textAlign: 'right', overflowWrap: 'anywhere' }}>{p.u}{p.me && <span className="mut"> (انت)</span>}</span><strong className={p.secs === undefined ? 'en' : ''}>{p.secs === undefined ? num(p.pts) : dur(p.secs)}</strong></button>;

export function Subject({ app }) {
  const { data, me, go } = app, s = me.subs[app.sub], exam = SUBJECTS.find(x => x[4] === app.sub)[1], seen = Object.keys(me.cards).length, known = Object.values(me.cards).filter(v => v).length, ok = data.qs.filter(q => me.qs[q.id]).length, tf = data.tf.filter(q => me.qs[q.id]).length;
  const read = data.lessons?.open, pages = (data.lessons?.list || []).reduce((n, l) => n + l.n, 0);
  const kinds = [...(read || me.admin ? [['book', 'شرح المادة', null, 'السلايد نفسه، وترجمته، والشرح في نقط', null, read ? slides(pages) : 'للأدمن بس', 'lessons']] : []), ['cards', 'فلاش كاردز', data.cards.length, 'كويز بعد كل 10 كروت', pct(known, data.cards.length), `حفظت ${num(known)}، شفت ${num(seen)}`, 'flash'], ['list', 'أسئلة MCQ', data.qs.length, 'من الأهم للأقل، والشرح بعد كل سؤال', pct(ok, data.qs.length), `جاوبت ${num(ok)} صح`, 'mcq'], ...(data.tf.length ? [['check', 'صح وغلط', data.tf.length, 'من الأهم للأقل، ومع كل جملة غلط تصحيحها', pct(tf, data.tf.length), `جاوبت ${num(tf)} صح`, 'tf']] : []), ['bolt', 'لعبة الأسرع', '10', '10 أسئلة بالوقت. كل ما تجاوب أسرع نقطك تزيد', null, 'الجوائز قريبًا', 'game'], ['duo', 'تحدي اتنين', '10', 'انت وصاحبك نفس الأسئلة، والأصح والأسرع يكسب', null, 'الجوائز قريبًا', 'duels'], ['paper', 'امتحانات شاملة', 'x10', 'بتغطي المادة كلها بوقت محدد، ومعاهم 5 للأوائل', null, 'من الأكتر توقعًا للأقل', 'exams'], ['pen', 'مقالي بالكاميرا', app.sub === 'db1' ? 'x60' : 'x40', app.sub === 'db1' ? 'منهم 20 سؤال جداول. حل في ورقة وصوّرها، وتتصحح من 10' : 'حل في ورقة وصوّرها، وتتصحح من 10', null, 'تصحيح بالذكاء الاصطناعي', 'essay']];
  const tile = ([ic, n, c, d, p, f, to]) => <button key={n} className={`card col ${to ? 'cover' : ''}`} disabled={!to} onClick={() => to === 'duels' ? app.dare() : go(to)} style={{ gap: 10 }}><span className="row sp" style={{ width: '100%', color: 'var(--pri)' }}><Icon n={ic} s={30} />{to ? c !== null && <strong style={{ fontSize: 26, lineHeight: 1.2, color: 'var(--ink)' }}>{c === '10' ? '20 ث' : String(c)[0] === 'x' ? c.slice(1) : num(c)}</strong> : <span className="chip" style={{ color: 'var(--ink)' }}>قريب</span>}</span><strong style={{ fontSize: 18, fontWeight: 600 }}>{n}</strong><span className="mut" style={{ flex: 1 }}>{d}</span>{to && <>{p !== null && <Meter p={p} />}<span className="mut">{f}</span></>}</button>;
  return <><div className="col" style={{ gap: 8 }}><button onClick={() => go('home')} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)' }}><Icon n="back" s={18} />كل المواد</button><div className="row sp wrap"><h1 className="en">{app.name}</h1></div>{exam && <Countdown start={at(exam)} date={when(exam)} />}<p>وقت مذاكرتك هنا: <strong>{dur(s.secs)}</strong>، منهم النهارده <strong>{dur(s.secs_today)}</strong>. <span className="mut">بيتحسب وانت بتستخدم المادة بس، ويقف لو سبتها دقيقة.</span></p>{s.due > 0 && <p>رجعلك <strong>{num(s.due)}</strong> سؤال النهارده. <button onClick={() => { go('again', 'due'); }} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>حلهم</button></p>}</div>
    {exam && <NightCard app={app} exam={app.exam} />}
    <RedoCard app={app} />
    <Ready key={app.sub} app={app} />
    <Plan key={app.plan ? 'on' : 'off'} app={app} days={exam ? Math.max(1, Math.floor((at(exam) - Date.now()) / 864e5)) : 0} />
    <SearchBar app={app} />
    <h2>أو ادخل على حاجة معينة</h2>
    <div className="kinds">{kinds.map(tile)}</div>
    <HardCard key={'hard' + app.sub} app={app} />
    <EasyCard app={app} />
    <MineCard app={app} />
    <MyNotes key={'n' + app.sub} app={app} subject={app.sub} />
    <FriendNotes key={'f' + app.sub} app={app} subject={app.sub} />
    <Topics app={app} /></>;
}

export function Board({ app }) {
  const { people, me } = app, [span, setSpan] = useKept('board.span', 'day'), [by, setBy] = useKept('board.by', 'pts'), study = by === 'study', [b, setB] = useState(null), [bad, setBad] = useState(false);
  // a list of its own for the site, for each major and for each subject
  const [kind, setKind] = useKept('board.kind', 'site'), [major, setMajor] = useKept('board.major', () => { try { return localStorage.getItem('major') === 'acc' ? 'acc' : 'mis'; } catch { return 'mis'; } }), [sub, setSub] = useKept('board.sub', null);
  const subs = SUBJECTS.filter(x => me.subs[x[4]]), subject = subs.find(x => x[4] === sub) || subs.find(x => (x[5] || 'mis') === major) || subs[0], scope = kind === 'major' ? major : kind === 'sub' ? subject?.[4] : null;
  useEffect(() => { let on = true; setB(null); setBad(false); const load = () => rpc(study ? 'study_board' : 'board', { p_span: span, ...(scope && { p_scope: scope }) }).then(x => on && (setB(x), setBad(false))).catch(() => on && setBad(true)); load(); const i = setInterval(() => !document.hidden && load(), 60000); return () => { on = false; clearInterval(i); }; }, [span, scope, study]);
  const mine = b && (study ? b.me.secs >= 60 : b.me.pts > 0), top3 = b?.rows.slice(0, 3) || [], top = top3.length === 3 ? [top3[1], top3[0], top3[2]] : top3, NAME = { day: 'أوائل النهارده', week: 'أوائل الأسبوع', month: 'أوائل الشهر', all: 'الأوائل لحد آخر امتحان' }, H = [176, 146, 126, 104];
  return <><div className="row sp wrap"><h1>لوحة الشرف</h1><span className="mut">الترتيب ده للموقع بس، مالوش علاقة بالجامعة. دوس على أي اسم تفتح بروفايله</span></div>
    <Seg v={by} set={v => { if (v !== by) { setB(null); setBy(v); } }} items={[['pts', 'بالنقط'], ['study', 'بوقت المذاكرة']]} />
    {study && <p className="mut">الترتيب هنا بوقت المذاكرة الفعلي مش بعدد الأسئلة. بيتحسب وانت بتحل أسئلة أو بتقلّب كروت، ووقت الخمول مايتحسبش، وبحد أقصى 10 ساعات في اليوم.</p>}
    <FriendsCard app={app} />
    <div className="col" style={{ gap: 8 }}><Seg v={kind} set={setKind} items={[['site', 'الموقع كله'], ['major', 'كل تخصص'], ['sub', 'كل مادة']]} />
      {kind === 'major' && <Seg v={major} set={setMajor} items={MAJORS.map(([k, n]) => [k, <span className="en">{n}</span>])} />}
      {kind === 'sub' && <div role="group" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(148px,1fr))', gap: 8 }}>{subs.map(([en, , , , k]) => <button key={k} className={`btn en ${k === subject[4] ? '' : 'gh'}`} aria-pressed={k === subject[4]} onClick={() => setSub(k)} style={{ fontSize: 13, lineHeight: 1.35, padding: '6px 8px', justifyContent: 'center', textAlign: 'center', whiteSpace: 'normal' }}>{en}</button>)}</div>}
      {scope && !study && <p className="mut">{kind === 'major' ? 'هنا نقط مواد التخصص ده بس.' : 'هنا نقط المادة دي بس.'} نقط الوقت والأيام ورا بعض وأول 10 بتتحسب في ترتيب الموقع كله.</p>}</div>
    <Seg v={span} set={setSpan} items={[['day', up('النهارده')], ['week', 'الأسبوع'], ['month', 'الشهر'], ['all', 'لحد الامتحانات']]} />
    <section className="board" style={{ padding: '24px 22px 0' }}><div className="row sp wrap" style={{ marginBottom: 18 }}><h2 className="ruq" style={{ fontSize: 36 }}>{NAME[span]}{scope && <> <span className="en" style={{ display: 'block', fontSize: 20 }}>{kind === 'major' ? MAJORS.find(x => x[0] === major)[1] : subject[0]}</span></>}</h2>{b && <span style={{ fontSize: 15 }}>{b.people} على الموقع</span>}</div>
      {!b ? <p style={{ padding: '30px 0 50px', textAlign: 'center' }}>{bad ? FAIL.net : 'ثواني...'}</p> : top.length ? <div className="steps">{top.map(p => { const i = p.r - 1, [e, l, c] = MEDALS[i]; return <button key={p.u} className="st" onClick={() => app.see(p.u)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 4 }}>
        <span style={{ border: `4px solid ${c}`, borderRadius: '50%' }}><Avatar u={p.u} s={i ? 70 : 88} /></span><strong className="en" style={{ fontSize: 18, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{p.u}</strong><strong className={study ? '' : 'en'} style={{ fontSize: study ? 20 : 24, lineHeight: 1.2, color: `var(--podium,${c})` }}>{study ? dur(p.secs) : num(p.pts)}</strong>
        <div style={{ marginTop: 8, width: '100%', minHeight: H[i], background: c, color: '#23260c', borderRadius: '8px 8px 0 0', padding: '12px 6px 14px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}><span className="medal">{e && <i aria-hidden="true">{e}</i>}<b style={{ background: c, marginTop: 4 }}>{l}</b></span>{study ? span !== 'day' && <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.5 }}>{`أيام المذاكرة: ${p.n}`}</span> : <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.5 }}>جمع نقط {p.n} {p.n > 1 && p.n < 11 ? 'مرات' : 'مرة'}</span>}{!study && !scope && span === 'day' && p.pts >= b.min && <span style={{ fontSize: 14, fontWeight: 700 }}>+{b.bonus[i]} لو فضل هنا</span>}</div></button>; })}</div> : <p style={{ padding: '30px 0 50px', textAlign: 'center' }}>{study ? 'لسه محدش ذاكر هنا. المركز الأول مستنيك.' : 'لسه محدش جمع نقط هنا. المركز الأول مستنيك.'}</p>}</section>
    {b && !study && !scope && <section className="card col" style={{ gap: 10 }}><h2>نقط زيادة لأول 10 كل يوم</h2><div className="ex" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(58px,1fr))', gap: 8 }}>{b.bonus.map((x, i) => <div key={i} style={{ textAlign: 'center', borderRadius: 10, padding: '8px 4px', background: MEDALS[i]?.[2] || 'var(--soft)', color: i < 4 ? '#23260c' : 'var(--ink)' }}><div style={{ fontSize: 13 }}>المركز {i + 1}</div><strong className="en" style={{ fontSize: 20 }}>+{x}</strong></div>)}</div><p className="mut">بتتحسب الساعة 12 بالليل، ولازم تكون جمعت {b.min} نقطة في اليوم. بتدخل في الترتيب الكلي بس، عشان كل يوم وأسبوع وشهر يبدأ والكل زي بعض.</p></section>}
    <div className="g2"><section className="card" style={{ padding: '8px 20px' }}>{b?.rows.slice(3).map(p => <Row key={p.u} p={p} see={app.see} />)}{b && (mine ? b.me.r > 50 && <Row p={{ ...b.me, u: app.me.username, a: app.me.avatar, me: true }} see={app.see} /> : <p className="mut" style={{ padding: '12px 0' }}>{study ? 'ملكش وقت مذاكرة في الفترة دي لسه.' : 'ملكش نقط في الفترة دي لسه.'}</p>)}{b && b.rows.length <= 3 && mine && <p className="mut" style={{ padding: '12px 0' }}>لسه مفيش حد بعد الأول 3.</p>}</section>
      {!app.focus && <Here people={people} see={app.see} />}</div></>;
}
function Here({ people, see }) {
  const [open, setOpen] = useState(false), rest = people.list.length - 5;
  return <section className="card"><h2>مين هنا</h2>{people.list.slice(0, open ? undefined : 5).map(p => <button key={p.u} className="row line" onClick={() => see(p.u)} style={{ width: '100%' }}><Avatar u={p.u} /><div style={{ flex: 1 }}><strong className="en" style={{ fontWeight: 500, display: 'block', textAlign: 'right', overflowWrap: 'anywhere' }}>{p.u}</strong><div className="mut">{p.ago < 120 ? DOING[p.doing] || '' : ''}</div></div><span className="chip"><Dot on={p.ago < 120} />{ago(p.ago)}</span></button>)}{rest > 0 && <button onClick={() => setOpen(o => !o)} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>{open ? 'اقفل' : `كمان ${num(rest)}`}</button>}</section>;
}
export const DOING = { cards: 'في الفلاش كاردز', quiz: 'في الكويز', mcq: 'بيحل أسئلة', game: 'بيلعب الأسرع', duel: 'في تحدي', exam: 'في امتحان', essay: 'بيحل مقالي', board: 'بيبص على الترتيب', home: 'على الموقع' };
export const Dot = ({ on }) => <span style={{ width: 9, height: 9, borderRadius: '50%', flex: 'none', background: on ? 'var(--ok)' : '#8b8f9c' }} />;

export const FROM = { mcq: 'أسئلة MCQ وصح وغلط', card: 'فلاش كاردز', time: 'وقت المذاكرة', streak: 'أيام ورا بعض', space: 'أسئلة رجعت في معادها', fix: 'غلطات صلّحتها', rank: 'من أول 10 في اليوم', game: 'لعبة الأسرع', duel: 'تحديات', exam: 'امتحانات شاملة', top: 'امتحانات الأوائل', essay: 'مقالي' };
export function Account({ app }) {
  const { me, setModal, out } = app;
  const d = me.today - me.yesterday, S = Object.values(me.subs), sum = k => S.reduce((a, s) => a + s[k], 0), right = sum('ok'), n = sum('done'), day = sum('secs_today'), studied = SUBJECTS.filter(s => me.subs[s[4]]);
  const box = [['نقطك', num(me.total), `المركز ${me.rank} من ${me.people}`], [up('النهارده'), num(me.today), d === 0 ? 'زي امبارح' : <><span className="en">{num(Math.abs(d))}</span> {d > 0 ? 'أكتر من امبارح' : 'أقل من امبارح'}</>], ['كروت حفظتها', num(sum('known')), `من ${num(sum('seen'))} شفتهم`], ['أسئلة صح', num(right), n ? `${pct(right, n)}% من اللي حليته` : 'لسه ماحلتش']];
  return <><div className="row" style={{ gap: 16 }}><Avatar u={me.username} s={72} /><div><h1 className="en" style={{ textAlign: 'right', overflowWrap: 'anywhere' }}>{me.username}</h1><div className="row wrap" style={{ gap: '0 20px' }}><button onClick={() => app.see('')} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>افتح بروفايلك وتحليل وقتك</button><button onClick={() => app.go('progress')} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>شوف تقدمك ساعة بساعة</button></div></div></div>
    <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(150px,45%),1fr))', gap: 20 }}>{box.map(([a, b, c]) => <div key={a}><div className="mut">{a}</div><strong style={{ fontSize: 34, lineHeight: 1.3 }}>{b}</strong><div className="mut">{c}</div></div>)}</div>
    <section className="card"><div className="row sp wrap"><h2>وقت المذاكرة</h2><span className="mut">النهارده {dur(day)}، وامبارح {dur(me.secs_yesterday)}</span></div>{studied.map(([en, , , , k]) => <div key={k} className="row line sp wrap"><strong className="en" style={{ fontWeight: 600 }}>{en}</strong><span>{dur(me.subs[k].secs)}{me.subs[k].secs_today > 0 && <span className="mut">، منهم {dur(me.subs[k].secs_today)} النهارده</span>}</span></div>)}<p className="mut">بيتعد وانت بتذاكر فعلًا، ويقف لو سبت الموقع دقيقة من غير ما تلمسه.</p></section>
    <section className="card"><h2>نقطك جت منين</h2><p style={{ paddingBottom: 6 }}><Streak s={me.streak} /></p>{Object.entries(FROM).filter(([k]) => me.from[k]).sort((x, y) => me.from[y[0]] - me.from[x[0]]).map(([k, n]) => <div key={k} className="row line sp"><span style={{ fontWeight: 600 }}>{n}</span><strong className="en">{num(me.from[k])}</strong></div>)}{!me.total && <p className="mut">لسه مفيش نقط. ابدأ بأي مادة.</p>}</section>
    <InviteCard />
    <section className="card row sp wrap"><div style={{ flex: '1 1 260px' }}><h3>الدعم والتقييم</h3><p className="mut">ابعت للأدمن مشكلة أو اقتراح، وشوف الرد على بلاغاتك، وقيّم الموقع.</p></div><button className="btn gh" onClick={() => app.go('support')}><Icon n="mail" />افتح الدعم</button></section>
    <section className="card row sp wrap"><div style={{ flex: '1 1 260px' }}><h3>شكل الموقع</h3><p className="mut">اختار الثيم اللي يعجبك، دارك أو لايت.</p></div><button className="btn gh" onClick={() => setModal('look')}><Icon n="brush" />غيّر الثيم</button></section>
    <section className="card row sp wrap"><div style={{ flex: '1 1 260px' }}><h3>لغة الموقع</h3><p className="mut">نفس حسابك ونقطك في النسختين، وتقدر ترجع في أي وقت.</p></div><Seg v={EN ? 'en' : 'ar'} set={l => l !== (EN ? 'en' : 'ar') && setLang(l)} items={[['ar', '\u0639\u0631\u0628\u064a'], ['en', 'English']]} /></section>
    <section className="card row sp wrap"><div><h3>حسابي</h3><p className="mut">رقم الواتساب <span className="en">{me.phone}</span>، والأدمن بس بيشوفه.</p></div><div className="row wrap">{!me.google && <button className="btn gh" onClick={() => setModal('code')}><Icon n="lock" />{app.noCode ? 'اعمل كود رجوع الباسورد' : 'كود رجوع جديد'}</button>}<button className="btn gh" onClick={out}>تسجيل الخروج</button>{!me.admin && <button className="btn gh" onClick={() => setModal('del')} style={{ color: 'var(--red)', borderColor: 'var(--red)' }}><Icon n="trash" />امسح حسابي</button>}</div></section></>;
}

const OPENS = { 0: ['users', 'all'], 1: ['online'], 3: ['users', 'today'], 7: ['users', 'gone'] };
// in its own file: only the admin ever needs it
const UpdatesLog = later(() => import('./log.jsx'), 'UpdatesLog', 1), AdminPosts = later(() => import('./posts.jsx'), 'AdminPosts', 1), AdminAsks = later(() => import('./asks.jsx'), 'AdminAsks', 1);
export function Admin({ app }) {
  const [v, setV] = useState(null), [busy, setBusy] = useState(false), again = useRef(() => {}), [to, setTo] = useState(''), area = useRef(null), [tab, setTab] = useKept('admin.tab', 'home'), [view, setView] = useKept('admin.view', 'recent'), write = useRef(false);
  useEffect(() => { if (app.want === 'inbox') setTab('home'); if (app.want === 'posts') setTab('posts'); if (app.want === 'asks') setTab('asks'); }, [app.want]);
  useEffect(() => { if (tab === 'home' && write.current && area.current) { write.current = false; area.current.scrollIntoView({ behavior: 'smooth' }); } }, [tab]);
  useEffect(() => { let on = true; const load = () => rpc('admin_view').then(x => on && setV(x)).catch(() => {}); load(); again.current = load; const i = setInterval(() => !document.hidden && load(), 30000); return () => { on = false; clearInterval(i); }; }, []);
  if (!v) return <Wait />;
  const big = [['كل اليوزرز', v.users, `${v.new_today} جديد النهارده`], ['أونلاين دلوقتي', v.online, `${pct(v.online, v.users)}% من اليوزرز`], ['أوفلاين', v.users - v.online, ''], ['دخلوا النهارده', v.active_today, ''], ['مذاكرة النهارده', dur(v.secs_today), 'مجموع كل الطلاب'], ['موبايل / لابتوب', `${v.phones} / ${v.laptops}`, 'آخر جهاز استخدموه'], ['الأدمنز', v.admins, ''], ['حسابات اتمسحت', v.deleted, '']];
  const wait = v.list.filter(u => u.name === 'wait' && u.role !== 'admin');
  const asks = v.list.filter(u => u.ask), left = (l, k) => app.setMe(m => ({ ...m, names: l + k }));
  const answer = (u, ok) => app.act(async () => { try { await rpc('admin_rename', { p_username: u.u, p_name: u.ask, p_ok: ok }); } finally { await again.current(); } left(wait.length, asks.length - 1); }, setBusy);
  const judge = (u, ok) => app.act(async () => { await rpc('admin_name', { p_username: u, p_ok: ok }); await again.current(); left(wait.filter(x => x.u !== u).length, asks.length); }, setBusy);
  const message = u => { setTo(u); write.current = true; setTab('home'); };
  const save = () => app.act(async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(await rpc('admin_backup'))], { type: 'application/json' })); a.download = `backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }, setBusy);
  return <><div className="row sp wrap"><h1>داشبورد الأدمن</h1><span className="chip" style={{ fontSize: 14 }}><Icon n="lock" s={16} />بيظهر للأدمن بس</span></div>
    <Seg wrap v={tab} set={setTab} items={[['home', 'الملخص'], ['users', 'اليوزرز'], ['online', `أونلاين (${num(v.online)})`], ['posts', 'البوستات'], ['asks', 'أسئلة الزمايل'], ['invite', 'الدعوات'], ['log', 'التحديثات']]} />
    {tab === 'log' && <Suspense fallback={<Wait />}><UpdatesLog /></Suspense>}
    {tab === 'posts' && <Suspense fallback={<Wait />}><AdminPosts app={app} /></Suspense>}
    {tab === 'asks' && <Suspense fallback={<Wait />}><AdminAsks app={app} /></Suspense>}
    {tab === 'invite' && <Invites />}
    {tab === 'users' && <People v={v} view={view} setView={setView} message={message} judge={judge} busy={busy} />}
    {tab === 'online' && <Online app={app} v={v} message={message} judge={judge} busy={busy} />}
    {tab === 'home' && <><div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(150px,45%),1fr))', gap: 20 }}>{big.map(([a, b, c], i) => { const to = OPENS[i], Box = to ? 'button' : 'div'; return <Box key={a} {...(to && { onClick: () => { setTab(to[0]); if (to[1]) setView(to[1]); scrollTo(0, 0); }, style: { textAlign: 'start', display: 'flex', flexDirection: 'column' } })}><div className="mut" style={to && { textDecoration: 'underline', textUnderlineOffset: 5 }}>{a}</div><strong style={{ display: 'block', fontSize: i < 3 ? 40 : 28, lineHeight: 1.3, color: i === 1 ? 'var(--ok)' : 'inherit' }}>{b}</strong><div className="mut">{c}</div></Box>; })}</div>
    <Notes />
    <AfterAnswers />
    <HourAnswers />
    <ResultsAdmin />
    <Inbox app={app} />
    {wait.length > 0 && <section className="card"><h2>أسماء مستنية مراجعتك</h2><p className="mut">المراجعة الأوتوماتيك ماقدرتش تحكم عليها، ومحدش من الطلاب شايفها.</p>{wait.map(u => <div key={u.u} className="row line sp wrap"><span><strong className="en">{u.u}</strong> <span className="mut">سجّل {stamp(u.created_at)}</span></span><div className="row"><button className="btn" disabled={busy} onClick={() => judge(u.u, true)}>وافق</button><button className="btn gh" disabled={busy} onClick={() => judge(u.u, false)}>ارفض</button></div></div>)}</section>}
    {asks.length > 0 && <section className="card"><h2>طلبات تغيير الاسم</h2><p className="mut">المراجعة الأوتوماتيك ماقبلتش الأسماء دي. الاسم القديم شغال لحد ما ترد، والطالب بيوصله إشعار بردك.</p>{asks.map(u => <div key={u.u} className="row line sp wrap"><span><strong className="en">{u.u}</strong> عايز يبقى <strong className="en">{u.ask}</strong></span><div className="row"><button className="btn" disabled={busy} onClick={() => answer(u, true)}>وافق</button><button className="btn gh" disabled={busy} onClick={() => answer(u, false)}>ارفض</button></div></div>)}</section>}
    <ClosingPreview app={app} />
    <Ratings />
    <Send app={app} users={v.list} to={to} setTo={setTo} area={area} />
    <section className="card row sp wrap"><div style={{ flex: '1 1 300px' }}><h3>النسخ الاحتياطي</h3><p className="mut">بياخد نسخة كل 6 ساعات لوحده{v.snapshot ? `، آخرها يوم ${v.snapshot}` : ''}. نزّل نسخة عندك كل يوم للأمان، ومتبعتهاش لحد لأن فيها أرقام الطلاب.</p></div><button className="btn gh" disabled={busy} onClick={save}>نزّل نسخة</button></section></>}</>;
}

export function Modal({ app, kind }) {
  const { setModal, me, act } = app, [busy, setBusy] = useState(false), held = useRef(false), close = () => { if (!held.current) setModal(''); };
  useEffect(() => { const k = e => e.key === 'Escape' && kind !== 'intro' && kind !== 'source' && kind !== 'closing' && !/^(after|result|hours):/.test(kind) && close();   /* the tour and the exam questions have their own keys */ addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  if (kind === 'intro') return <Intro app={app} close={close} />;
  if (kind === 'closing') return <ClosingPopup app={app} close={close} />;
  if (kind === 'source') return <SourceAsk close={close} />;
  if (kind === 'tip') return <Tip close={close} />;
  if (kind.startsWith('after:')) return <AfterExam subject={kind.slice(6)} close={close} />;
  if (kind.startsWith('hours:')) return <HoursAsk mark={+kind.slice(6)} close={close} />;
  if (kind.startsWith('result:')) return <ResultAsk me={me.id} subject={kind.slice(7)} close={close} />;
  return <div style={{ position: 'fixed', inset: 0, background: 'rgba(4,12,10,.72)', display: 'flex', padding: 16, overflowY: 'auto', zIndex: 9 }} className="scrim" onClick={e => e.target === e.currentTarget && close()}><div role="dialog" aria-modal="true" className="card col" style={{ margin: 'auto', maxWidth: 540, width: '100%', padding: '28px 26px', gap: 16 }}>
    {kind === 'look' ? <Looks app={app} close={close} />
      : kind === 'code' ? <Code app={app} close={close} hold={x => { held.current = x; }} />
      : <><h2>تمسح حسابك نهائي؟</h2><p>حسابك ورقمك وإيميلك والباسورد ورسايلك هيتمسحوا، ومش هتظهر لزمايلك تاني، ومش هينفع ترجّع الحساب.</p><p>بيانات مذاكرتك هتفضل محفوظة عند أدمن الموقع بس، باسم المستخدم بتاعك: وقتك، ونقطك وترتيبك، وإجاباتك، وامتحاناتك.</p><div className="row wrap"><button className="btn" disabled={busy} onClick={() => act(() => removeAccount(me), setBusy)} style={{ background: '#b9271b', color: '#fff' }}>امسح الحساب</button><button className="btn gh" autoFocus onClick={close}>سيبه</button></div></>}
  </div></div>;
}
