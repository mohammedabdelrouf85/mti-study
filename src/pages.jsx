import { Scene, pic, I3 } from './fx.jsx';
import { Suspense, useEffect, useRef, useState } from 'react';
import { later } from './load.jsx';
import { rpc, removeAccount } from './api.js';
import { Plan } from './plan.jsx';
import { StartHere } from './start.jsx';
import { EXAM } from './scope.jsx';
import { Countdown } from './countdown.jsx';
import { Calendar, cairoToday, dateName, stillOpen } from './calendar.jsx';
import { StreakCard } from './streak.jsx';
import { WheelCard } from './wheel.jsx';
import { Ready } from './ready.jsx';
import { Send } from './notify.jsx';
import { Topics, slides } from './topic.jsx';
import { Art, Looks } from './looks.jsx';
import { Intro } from './intro.jsx';
import { Donate, donateDue } from './donate.jsx';
import { AfterExam } from './after.jsx';
import { HoursAsk, HourAnswers } from './hours.jsx';
import { ResultAsk, ResultsAdmin } from './goal.jsx';
import { ClosingCard, ClosingPopup, ClosingPreview } from './closing.jsx';
import { SourceAsk } from './invite.jsx';
import { Tip } from './tips.jsx';
import { WhatsNew } from './whatsnew.jsx';
import { Film } from './film.jsx';
import { NightCard, nightOpen } from './night.jsx';
import { TYPED } from './essay.jsx';
import { Code } from './reset.jsx';
import { SearchBar } from './search.jsx';
import { Inbox } from './support.jsx';
import { EasyCard } from './easy.jsx';
import { HardCard } from './hard.jsx';
import { MineCard, RedoCard } from './mine.jsx';
import { GoalCard } from './dailygoal.jsx';
import { MyNotes } from './mynotes.jsx';
import { FriendNotes } from './friends.jsx';
import { People, Online } from './people.jsx';
import { stamp } from './stamp.js';
import { useKept } from './spot.js';
import { unread } from './read.js';
import { AUDIO, voiced } from './audio.js';
import { noMcq, isWritten, NIGHT_FIRST } from './only.js';
import { up, Icon, Wait, Avatar, Meter, Seg, num, pts, ago, dur, FAIL, Owner } from './ui.jsx';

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
const progress = (s, k) => isWritten(k) ? pct(s.known, s.cards) : pct(s.known + s.ok, s.cards + s.qs);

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
  const mine = k => Object.entries(me.subs).reduce((a, [s, x]) => a + (k === 'qs' && noMcq(s) ? 0 : x[k]), 0);
  const next = SUBJECTS.find(s => at(s[1]) > now), ready = next && me.subs[next[4]] ? next[4] : SUBJECTS.find(s => me.subs[s[4]])?.[4], ms = next ? at(next[1]) - now : 0, count = [['يوم', Math.floor(ms / 864e5)], ['ساعة', Math.floor(ms / 36e5) % 24], ['دقيقة', Math.floor(ms / 6e4) % 60]];
  return <>
    <section className="board hiboard"><div className="col" style={{ gap: 12 }}><h1>كل مواد الفاينل<br />في مكان واحد</h1><p style={{ fontSize: 17 }}>لطلبة الجامعة الحديثة للتكنولوجيا والمعلومات، MTI.</p>
      <div className="nums">{[[Object.keys(me.subs).length, 'مواد'], [mine('cards'), 'فلاش كارد'], [mine('qs'), 'سؤال بإجابته']].map(([v, t]) => <span key={t}><b>{num(v)}</b>{t}</span>)}</div></div><Scene /></section>
    <section className="col"><h2>التخصص</h2><div className="picks">{MAJORS.map(([k, n]) => <button key={k} className="pic" aria-pressed={major === k} onClick={() => setMajor(k)}><img src={pic(k)} alt="" /><span className="in"><strong className="en">{n}</strong><span className="mut">{k === 'mis' ? 'نظم المعلومات الإدارية' : 'المحاسبة'}</span></span></button>)}</div></section>
    <section className="col"><h2>المواد</h2><div className="subs">{SUBJECTS.filter(x => (x[5] || 'mis') === major).map(([en, d, , , k]) => { const s = me.subs[k]; return <button key={en} className="pic" disabled={!s} onClick={() => open(k)}><img src={pic(k)} alt="" /><span className="in"><strong className="en">{en}</strong>{d && <span className="mut">{when(d)}</span>}{s ? <><span className="row sp"><span style={{ fontWeight: 600 }}>{s.secs ? `ذاكرت ${dur(s.secs)}` : 'لسه ماذاكرتهاش'}</span><span className="mut">{progress(s, k)}%</span></span><Meter p={progress(s, k)} /></> : <span className="row" style={{ gap: 6, fontWeight: 600 }}><Icon n="lock" s={17} />قريب</span>}</span></button>; })}</div></section>
    {app.cards}
    <ClosingCard app={app} />
    <StreakCard s={me.streak} />
    <GoalCard app={app} />
    {!(app.focus && me.duels > 0) && <button className="card row cover" onClick={() => app.dare()} style={{ gap: 16, width: '100%', ...(me.duels > 0 && { borderColor: 'var(--pri)' }) }}><I3 n="people" /><span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>{!me.duels ? 'اتحدى صاحبك' : me.duels === 1 ? 'عندك تحدي مستنيك' : me.duels === 2 ? 'عندك تحديين مستنيينك' : `عندك ${me.duels} تحديات مستنياك`}</strong><span className="mut">نفس الأسئلة، والأسرع يكسب.</span></span></button>}
    <button className="card row cover" onClick={() => go('challenges')} style={{ gap: 16, width: '100%' }}><I3 n="cup" /><span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>تحديات المذاكرة</strong><span className="mut">{me.chals?.on > 0 ? `تحدياتك الشغالة: ${num(me.chals.on)}. شوف وصلت لفين.` : me.chals?.new > 0 ? `تحديات عامة مفتوحة: ${num(me.chals.new)}. ادخل مع زمايلك.` : 'ذاكر ساعات معينة، ولف عجلة الحظ، وخد نقط زيادة.'}</span></span></button>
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
  <li><strong>عجلة الحظ:</strong> كل ساعة مذاكرة في اليوم بلفة، وكل لفة تحدي صغير بـ 5 أو 8 نقط.</li>
  <li><strong>أول 10 كل يوم:</strong> من 50 نقطة للأول لحد 3 للعاشر.</li>
  <li><strong>هدف النهارده:</strong> لو خلصت الهدف اللي حددته كله بتاخد نقط زيادة، لحد 150 في اليوم.</li>
  <li><strong>الكروت:</strong> نقطها بتتثبت بعد الكويز. وفي Finance وMoney كل سؤال مقالي تجيب فيه 5 أو أكتر بيثبّت نقط 10 كروت.</li>
  <li><strong>فيديوهات Finance وMoney:</strong> 5 نقط لكل مسألة لما تتفرج على الفيديو وتدوس خلصت، مرة واحدة.</li></ul>;
const MEDALS = [['🥇', 'الأول', '#f6d860'], ['🥈', 'التاني', '#d9dfdc'], ['🥉', 'التالت', '#e0a173'], ['', 'الرابع', '#9fc6e8']];
export const Row = ({ p, see }) => <button className="row line" onClick={() => see(p.u)} style={{ width: p.me ? 'calc(100% + 20px)' : '100%', ...(p.me && { background: 'var(--soft)', borderRadius: 10, paddingInline: 10, marginInline: -10 }) }}><span style={{ width: 34, fontWeight: 700, fontSize: p.r < 4 ? 24 : 17, textAlign: 'center', flex: 'none' }}>{p.r < 4 ? <span role="img" aria-label={MEDALS[p.r - 1][1]}>{MEDALS[p.r - 1][0]}</span> : p.r}</span><Avatar u={p.u} /><span className="en" style={{ flex: 1, fontWeight: 500, textAlign: 'right', overflowWrap: 'anywhere' }}>{p.u}<Owner u={p.u} />{p.me && <span className="mut"> (انت)</span>}</span><strong className={p.secs === undefined ? 'en' : ''}>{p.secs === undefined ? num(p.pts) : dur(p.secs)}</strong></button>;

export function Subject({ app }) {
  const { data, me, go } = app, s = me.subs[app.sub], exam = SUBJECTS.find(x => x[4] === app.sub)[1], seen = Object.keys(me.cards).length, known = Object.values(me.cards).filter(v => v).length, ok = data.qs.filter(q => me.qs[q.id]).length, tf = data.tf.filter(q => me.qs[q.id]).length;
  const read = data.lessons?.open, pages = (data.lessons?.list || []).reduce((n, l) => n + l.n, 0);
  const less = noMcq(app.sub), first = NIGHT_FIRST.includes(app.sub), wheel = <WheelCard app={app} compact />, read1 = first && read ? (data.lessons.list || []).reduce((n, l) => n + l.n - unread(me, l), 0) : null, kinds = [...(read || me.admin ? [['book', 'شرح المادة', null, 'السلايد نفسه، وترجمته، والشرح في نقط', read1 === null ? null : pct(read1, pages), read1 !== null ? `شفت ${num(read1)} من ${slides(pages)}` : read ? slides(pages) : 'للأدمن بس', 'lessons']] : []), ['cards', 'فلاش كاردز', data.cards.length, isWritten(app.sub) ? 'سؤال مقالي بعد كل 10 كروت' : 'كويز بعد كل 10 كروت', pct(known, data.cards.length), `حفظت ${num(known)}، شفت ${num(seen)}`, 'flash'], ...(AUDIO.includes(app.sub) ? [['play', 'اسمع الكروت', voiced(app.sub, data.cards).length, 'ذاكر وانت ماشي: السؤال، وقت تفكر، وبعدين الإجابة', null, 'بيشتغل والشاشة مقفولة', 'listen']] : []), ['list', 'أسئلة MCQ', data.qs.length, 'من الأهم للأقل، والشرح بعد كل سؤال', pct(ok, data.qs.length), `جاوبت ${num(ok)} صح`, 'mcq'], ...(data.tf.length ? [['check', 'صح وغلط', data.tf.length, 'من الأهم للأقل، ومع كل جملة غلط تصحيحها', pct(tf, data.tf.length), `جاوبت ${num(tf)} صح`, 'tf']] : []), ['bolt', 'لعبة الأسرع', '10', '10 أسئلة بالوقت. كل ما تجاوب أسرع نقطك تزيد', null, 'الجوائز قريبًا', 'game'], ['duo', 'تحدي اتنين', '10', 'انت وصاحبك نفس الأسئلة، والأصح والأسرع يكسب', null, 'الجوائز قريبًا', 'duels'], ['paper', 'امتحانات شاملة', 'x10', EXAM[app.sub] ? 'من أجزاء الامتحان بوقت محدد، ومعاهم 5 للأوائل' : 'بتغطي المادة كلها بوقت محدد، ومعاهم 5 للأوائل', null, 'من الأكتر توقعًا للأقل', 'exams'], ['pen', TYPED.includes(app.sub) ? 'مقالي: اكتب أو صوّر' : 'مقالي بالكاميرا', app.sub === 'db1' ? 'x60' : app.sub === 'isa' ? 'x64' : app.sub === 'fin' ? 'x200' : app.sub === 'money' ? 'x97' : 'x40', app.sub === 'db1' ? 'منهم 20 سؤال جداول. حل في ورقة وصوّرها، وتتصحح من 10' : TYPED.includes(app.sub) ? 'اكتب إجابتك أو صوّر ورقتك، وتتصحح من 10' : 'حل في ورقة وصوّرها، وتتصحح من 10', null, 'تصحيح بالذكاء الاصطناعي', 'essay']];
  // one button to the next step, while the exam is still to come. In its last 24 hours the exam-night review is that button
  const start = exam && at(exam) > Date.now() && !nightOpen(+at(exam));
  // where the exam is written, the written questions come before the MCQ and what is made of them
  const last = k => +['mcq', 'tf', 'game', 'duels', 'exams'].includes(k[6]);
  const tile = ([ic, n, c, d, p, f, to]) => <button key={n} className={`card col ${to ? 'cover' : ''}`} disabled={!to} onClick={() => to === 'duels' ? app.dare() : go(to)} style={{ gap: 10 }}><span className="row sp" style={{ width: '100%', color: 'var(--pri)' }}><Icon n={ic} s={30} />{to ? c !== null && <strong style={{ fontSize: 26, lineHeight: 1.2, color: 'var(--ink)' }}>{c === '10' ? '20 ث' : String(c)[0] === 'x' ? c.slice(1) : num(c)}</strong> : <span className="chip" style={{ color: 'var(--ink)' }}>قريب</span>}</span><strong style={{ fontSize: 18, fontWeight: 600 }}>{n}</strong><span className="mut" style={{ flex: 1 }}>{d}</span>{to && <>{p !== null && <Meter p={p} />}<span className="mut">{f}</span></>}</button>;
  return <><div className="col" style={{ gap: 8 }}><button onClick={() => go('home')} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)' }}><Icon n="back" s={18} />كل المواد</button><div className="row sp wrap"><h1 className="en">{app.name}</h1></div>{start && <StartHere app={app} />}{exam && <Countdown start={at(exam)} date={when(exam)} />}<p>وقت مذاكرتك هنا: <strong>{dur(s.secs)}</strong>، منهم النهارده <strong>{dur(s.secs_today)}</strong>. <span className="mut">بيتحسب وانت بتستخدم المادة بس، ويقف لو سبتها دقيقة.</span></p>{s.due > 0 && !less && <p>رجعلك <strong>{num(s.due)}</strong> سؤال النهارده. <button onClick={() => { go('again', 'due'); }} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>حلهم</button></p>}</div>
    {exam && <NightCard app={app} exam={app.exam} soon={first} />}
    {!less && !first && <RedoCard app={app} />}
    {!first && wheel}
    {!less && !first && <Ready key={app.sub} app={app} />}
    <Plan key={app.plan ? 'on' : 'off'} app={app} second={start} days={exam ? Math.max(1, Math.floor((at(exam) - Date.now()) / 864e5)) : 0} />
    {!first && <SearchBar app={app} />}
    <h2>أو ادخل على حاجة معينة</h2>
    <div className="kinds">{kinds.filter(k => !less || !['mcq', 'game', 'duels', 'exams'].includes(k[6])).sort((a, b) => isWritten(app.sub) ? last(a) - last(b) : 0).map(tile)}</div>
    {!less && first && <><RedoCard app={app} /><Ready key={app.sub} app={app} /></>}
    {first && <><SearchBar app={app} />{wheel}</>}
    {!less && <HardCard key={'hard' + app.sub} app={app} />}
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
  // the calendar: the list of any day, month or year
  const cal = span === 'cal', [unit, setUnit] = useKept('board.unit', 'day'), [date, setDate] = useKept('board.date', cairoToday), [seen, setSeen] = useState(null);
  const open = !cal || stillOpen(unit, date);
  useEffect(() => { let on = true; setB(null); setBad(false); const load = () => (cal ? rpc('past_board', { p_unit: unit, p_date: date, p_by: by, ...(scope && { p_scope: scope }) }) : rpc(study ? 'study_board' : 'board', { p_span: span, ...(scope && { p_scope: scope }) })).then(x => { if (!on) return; setB(x); setBad(false); if (cal) setSeen({ first: x.first, days: x.days }); }).catch(() => on && setBad(true)); load(); const i = open && setInterval(() => !document.hidden && load(), 60000); return () => { on = false; clearInterval(i); }; }, [span, scope, study, cal && unit, cal && date]);
  const mine = b && (study ? b.me.secs >= 60 : b.me.pts > 0), top3 = b?.rows.slice(0, 3) || [], top = top3.length === 3 ? [top3[1], top3[0], top3[2]] : top3, NAME = { day: 'أوائل النهارده', week: 'أوائل الأسبوع', month: 'أوائل الشهر', all: 'الأوائل لحد آخر امتحان' }, H = [176, 146, 126, 104];
  return <><div className="row sp wrap"><h1>لوحة الشرف</h1><span className="mut">الترتيب ده للموقع بس، مالوش علاقة بالجامعة. دوس على أي اسم تفتح بروفايله</span></div>
    <FriendsCard app={app} />
    <Seg v={by} set={v => { if (v !== by) { setB(null); setBy(v); } }} items={[['pts', 'بالنقط'], ['study', 'بوقت المذاكرة']]} />
    {study && <p className="mut">الترتيب هنا بوقت المذاكرة الفعلي مش بعدد الأسئلة. بيتحسب وانت بتحل أسئلة أو بتقلّب كروت، ووقت الخمول مايتحسبش، وبحد أقصى 10 ساعات في اليوم.</p>}
    <div className="col" style={{ gap: 8 }}><Seg v={kind} set={setKind} items={[['site', 'الموقع كله'], ['major', 'كل تخصص'], ['sub', 'كل مادة']]} />
      {kind === 'major' && <Seg v={major} set={setMajor} items={MAJORS.map(([k, n]) => [k, <span className="en">{n}</span>])} />}
      {kind === 'sub' && <div role="group" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(148px,1fr))', gap: 8 }}>{subs.map(([en, , , , k]) => <button key={k} className={`btn en ${k === subject[4] ? '' : 'gh'}`} aria-pressed={k === subject[4]} onClick={() => setSub(k)} style={{ fontSize: 13, lineHeight: 1.35, padding: '6px 8px', justifyContent: 'center', textAlign: 'center', whiteSpace: 'normal' }}>{en}</button>)}</div>}
      {scope && !study && <p className="mut">{kind === 'major' ? 'هنا نقط مواد التخصص ده بس.' : 'هنا نقط المادة دي بس.'} نقط الوقت والأيام ورا بعض وأول 10 بتتحسب في ترتيب الموقع كله.</p>}</div>
    <Seg v={span} set={setSpan} items={[['day', up('النهارده')], ['week', 'الأسبوع'], ['month', 'الشهر'], ['all', 'لحد الامتحانات']]} />
    <button className={`btn ${cal ? '' : 'gh'}`} aria-pressed={cal} onClick={() => setSpan(cal ? 'day' : 'cal')} style={{ alignSelf: 'center' }}><Icon n="calendar" />{cal ? 'اقفل التقويم' : 'أوائل يوم أو شهر أو سنة من التقويم'}</button>
    {cal && <Calendar unit={unit} setUnit={setUnit} date={date} setDate={setDate} first={seen?.first} days={seen?.days || []} />}
    <section className="board" style={{ padding: '24px 22px 0' }}><div className="row sp wrap" style={{ marginBottom: 18 }}><h2 className="ruq" style={{ fontSize: cal ? 28 : 36 }}>{cal ? `أوائل ${dateName(unit, date)}` : NAME[span]}{scope && <> <span className="en" style={{ display: 'block', fontSize: 20 }}>{kind === 'major' ? MAJORS.find(x => x[0] === major)[1] : subject[0]}</span></>}</h2>{b && <span style={{ fontSize: 15 }}>{b.people} {cal ? 'في القائمة' : 'على الموقع'}</span>}</div>
      {!b ? <p style={{ padding: '30px 0 50px', textAlign: 'center' }}>{bad ? FAIL.net : 'ثواني...'}</p> : top.length ? <div className="steps">{top.map(p => { const i = p.r - 1, [e, l, c] = MEDALS[i]; return <button key={p.u} className="st" onClick={() => app.see(p.u)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 4 }}>
        <span style={{ border: `4px solid ${c}`, borderRadius: '50%' }}><Avatar u={p.u} s={i ? 70 : 88} /></span><strong className="en" style={{ fontSize: 18, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{p.u}</strong><Owner u={p.u} /><strong className={study ? '' : 'en'} style={{ fontSize: study ? 20 : 24, lineHeight: 1.2, color: `var(--podium,${c})` }}>{study ? dur(p.secs) : num(p.pts)}</strong>
        <div style={{ marginTop: 8, width: '100%', minHeight: H[i], background: c, color: '#23260c', borderRadius: '8px 8px 0 0', padding: '12px 6px 14px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}><span className="medal">{e && <i aria-hidden="true">{e}</i>}<b style={{ background: c, marginTop: 4 }}>{l}</b></span>{study ? span !== 'day' && !(cal && unit === 'day') && <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.5 }}>{`أيام المذاكرة: ${p.n}`}</span> : <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.5 }}>جمع نقط {p.n} {p.n > 1 && p.n < 11 ? 'مرات' : 'مرة'}</span>}{!study && !scope && span === 'day' && p.pts >= b.min && <span style={{ fontSize: 14, fontWeight: 700 }}>+{b.bonus[i]} لو فضل هنا</span>}</div></button>; })}</div> : <p style={{ padding: '30px 0 50px', textAlign: 'center' }}>{!open ? (study ? 'محدش ذاكر في الفترة دي.' : 'محدش جمع نقط في الفترة دي.') : study ? 'لسه محدش ذاكر هنا. المركز الأول مستنيك.' : 'لسه محدش جمع نقط هنا. المركز الأول مستنيك.'}</p>}</section>
    {b?.bonus && !study && !scope && <section className="card col" style={{ gap: 10 }}><h2>نقط زيادة لأول 10 كل يوم</h2><div className="ex" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(58px,1fr))', gap: 8 }}>{b.bonus.map((x, i) => <div key={i} style={{ textAlign: 'center', borderRadius: 10, padding: '8px 4px', background: MEDALS[i]?.[2] || 'var(--soft)', color: i < 4 ? '#23260c' : 'var(--ink)' }}><div style={{ fontSize: 13 }}>المركز {i + 1}</div><strong className="en" style={{ fontSize: 20 }}>+{x}</strong></div>)}</div><p className="mut">بتتحسب الساعة 12 بالليل، ولازم تكون جمعت {b.min} نقطة في اليوم. بتدخل في الترتيب الكلي بس، عشان كل يوم وأسبوع وشهر يبدأ والكل زي بعض.</p></section>}
    <div className="g2"><section className="card" style={{ padding: '8px 20px' }}>{b?.rows.slice(3).map(p => <Row key={p.u} p={p} see={app.see} />)}{b && (mine ? b.me.r > 50 && <Row p={{ ...b.me, u: app.me.username, a: app.me.avatar, me: true }} see={app.see} /> : <p className="mut" style={{ padding: '12px 0' }}>{!open ? (study ? 'ماكانش ليك وقت مذاكرة في الفترة دي.' : 'ماكانش ليك نقط في الفترة دي.') : study ? 'ملكش وقت مذاكرة في الفترة دي لسه.' : 'ملكش نقط في الفترة دي لسه.'}</p>)}{b && b.rows.length <= 3 && mine && <p className="mut" style={{ padding: '12px 0' }}>لسه مفيش حد بعد الأول 3.</p>}</section>
      {!app.focus && <Here people={people} see={app.see} />}</div></>;
}
function Here({ people, see }) {
  const [open, setOpen] = useState(false), rest = people.list.length - 5;
  return <section className="card"><h2>مين هنا</h2>{people.list.slice(0, open ? undefined : 5).map(p => <button key={p.u} className="row line" onClick={() => see(p.u)} style={{ width: '100%' }}><Avatar u={p.u} /><div style={{ flex: 1 }}><strong className="en" style={{ fontWeight: 500, display: 'block', textAlign: 'right', overflowWrap: 'anywhere' }}>{p.u}<Owner u={p.u} /></strong><div className="mut">{p.ago < 120 ? DOING[p.doing] || '' : ''}</div></div><span className="chip"><Dot on={p.ago < 120} />{ago(p.ago)}</span></button>)}{rest > 0 && <button onClick={() => setOpen(o => !o)} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>{open ? 'اقفل' : `كمان ${num(rest)}`}</button>}</section>;
}
export const DOING = { cards: 'في الفلاش كاردز', quiz: 'في الكويز', mcq: 'بيحل أسئلة', game: 'بيلعب الأسرع', duel: 'في تحدي', exam: 'في امتحان', essay: 'بيحل مقالي', board: 'بيبص على الترتيب', home: 'على الموقع' };
export const Dot = ({ on }) => <span style={{ width: 9, height: 9, borderRadius: '50%', flex: 'none', background: on ? 'var(--ok)' : '#8b8f9c' }} />;

export const FROM = { film: 'فيديوهات الشرح', mcq: 'أسئلة MCQ وصح وغلط', card: 'فلاش كاردز', time: 'وقت المذاكرة', streak: 'أيام ورا بعض', space: 'أسئلة رجعت في معادها', fix: 'غلطات صلّحتها', rank: 'من أول 10 في اليوم', game: 'لعبة الأسرع', duel: 'تحدي اتنين', chal: 'تحديات المذاكرة', exam: 'امتحانات شاملة', top: 'امتحانات الأوائل', essay: 'مقالي', goal: 'هدف النهارده', wheel: 'عجلة الحظ' };
// in their own files: only the admin ever needs them
const Find = later(() => import('./find.jsx'), 'Find', 1), UpdatesLog = later(() => import('./log.jsx'), 'UpdatesLog', 1), AdminPosts = later(() => import('./posts.jsx'), 'AdminPosts', 1), AdminAsks = later(() => import('./asks.jsx'), 'AdminAsks', 1), AdminChallenges = later(() => import('./challenges.jsx'), 'AdminChallenges', 1);
export function Admin({ app }) {
  const [v, setV] = useState(null), [busy, setBusy] = useState(false), again = useRef(() => {}), [to, setTo] = useState(''), area = useRef(null), [tab, setTab] = useKept('admin.tab', 'home'), [view, setView] = useKept('admin.view', 'recent'), write = useRef(false);
  useEffect(() => { if (app.want === 'inbox') setTab('home'); if (app.want === 'posts') setTab('posts'); if (app.want === 'asks') setTab('asks'); }, [app.want]);
  useEffect(() => { if (tab === 'home' && write.current && area.current) { write.current = false; area.current.scrollIntoView({ behavior: 'smooth' }); } }, [tab]);
  useEffect(() => { let on = true; const load = () => rpc('admin_view').then(x => on && setV(x)).catch(() => {}); load(); again.current = load; const i = setInterval(() => !document.hidden && load(), 30000); return () => { on = false; clearInterval(i); }; }, []);
  if (!v) return <Wait />;
  const wait = v.list.filter(u => u.name === 'wait' && u.role !== 'admin');
  const asks = v.list.filter(u => u.ask), left = (l, k) => app.setMe(m => ({ ...m, names: l + k }));
  const answer = (u, ok) => app.act(async () => { try { await rpc('admin_rename', { p_username: u.u, p_name: u.ask, p_ok: ok }); } finally { await again.current(); } left(wait.length, asks.length - 1); }, setBusy);
  const judge = (u, ok) => app.act(async () => { await rpc('admin_name', { p_username: u, p_ok: ok }); await again.current(); left(wait.filter(x => x.u !== u).length, asks.length); }, setBusy);
  const message = u => { setTo(u); write.current = true; setTab('home'); };
  const save = () => app.act(async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(await rpc('admin_backup'))], { type: 'application/json' })); a.download = `backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }, setBusy);
  return <><div className="row sp wrap"><h1>داشبورد الأدمن</h1><span className="chip" style={{ fontSize: 14 }}><Icon n="lock" s={16} />بيظهر للأدمن بس</span></div>
    <Suspense fallback={<Wait n={2} />}><Find app={app} message={message} where="admin" /></Suspense>
    {wait.length > 0 && <section className="card"><h2>أسماء مستنية مراجعتك</h2><p className="mut">المراجعة الأوتوماتيك ماقدرتش تحكم عليها، ومحدش من الطلاب شايفها.</p>{wait.map(u => <div key={u.u} className="row line sp wrap"><span><strong className="en">{u.u}</strong> <span className="mut">سجّل {stamp(u.created_at)}</span></span><div className="row"><button className="btn" disabled={busy} onClick={() => judge(u.u, true)}>وافق</button><button className="btn gh" disabled={busy} onClick={() => judge(u.u, false)}>ارفض</button></div></div>)}</section>}
    {asks.length > 0 && <section className="card"><h2>طلبات تغيير الاسم</h2><p className="mut">المراجعة الأوتوماتيك ماقبلتش الأسماء دي. الاسم القديم شغال لحد ما ترد، والطالب بيوصله إشعار بردك.</p>{asks.map(u => <div key={u.u} className="row line sp wrap"><span><strong className="en">{u.u}</strong> عايز يبقى <strong className="en">{u.ask}</strong></span><div className="row"><button className="btn" disabled={busy} onClick={() => answer(u, true)}>وافق</button><button className="btn gh" disabled={busy} onClick={() => answer(u, false)}>ارفض</button></div></div>)}</section>}
    {tab === 'home' && !wait.length && !asks.length && <p className="card mut" role="status">مفيش أسامي مستنية موافقتك دلوقتي.</p>}
    <Seg wrap v={tab} set={setTab} items={[['home', 'الرسايل والإعدادات'], ['users', 'اليوزرز'], ['online', `أونلاين (${num(v.online)})`], ['chal', 'التحديات'], ['posts', 'البوستات'], ['asks', 'أسئلة الزمايل'], ['log', 'التحديثات']]} />
    {tab === 'log' && <Suspense fallback={<Wait />}><UpdatesLog /></Suspense>}
    {tab === 'posts' && <Suspense fallback={<Wait />}><AdminPosts app={app} /></Suspense>}
    {tab === 'chal' && <Suspense fallback={<Wait />}><AdminChallenges app={app} /></Suspense>}
    {tab === 'asks' && <Suspense fallback={<Wait />}><AdminAsks app={app} /></Suspense>}
    {tab === 'users' && <People v={v} view={view} setView={setView} see={app.see} me={app.me.username} message={message} judge={judge} busy={busy} />}
    {tab === 'online' && <Online app={app} v={v} see={app.see} me={app.me.username} message={message} judge={judge} busy={busy} />}
    {tab === 'home' && <>
    <HourAnswers />
    <ResultsAdmin />
    <Inbox app={app} />
    <ClosingPreview app={app} />
    <Send app={app} users={v.list} to={to} setTo={setTo} area={area} />
    <section className="card row sp wrap"><div style={{ flex: '1 1 300px' }}><h3>النسخ الاحتياطي</h3><p className="mut">بياخد نسخة كل 6 ساعات لوحده{v.snapshot ? `، آخرها يوم ${v.snapshot}` : ''}. نزّل نسخة عندك كل يوم للأمان، ومتبعتهاش لحد لأن فيها أرقام الطلاب.</p></div><button className="btn gh" disabled={busy} onClick={save}>نزّل نسخة</button></section></>}</>;
}

export function Modal({ app, kind }) {
  const { setModal, me, act } = app, [busy, setBusy] = useState(false), held = useRef(false), next = useRef(''), close = () => { if (!held.current) setModal(next.current); };
  // the one pair in one visit: the support popup comes as the update is closed. Asked for beforehand, so there is no wait
  useEffect(() => { if (kind === 'news') donateDue(me).then(k => { next.current = k || ''; }).catch(() => { /* it comes on a later visit */ }); }, []);
  useEffect(() => { const k = e => e.key === 'Escape' && kind !== 'intro' && kind !== 'source' && kind !== 'closing' && !kind.startsWith('donate') && !/^(after|result|hours):/.test(kind) && close();   /* the tour and the exam questions have their own keys */ addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  if (kind === 'intro') return <Intro app={app} close={close} />;
  if (kind === 'closing') return <ClosingPopup app={app} close={close} />;
  if (kind === 'source') return <SourceAsk close={close} />;
  if (kind === 'donate' || kind === 'donate:auto') return <Donate key={kind} me={me.id} close={close} auto={kind === 'donate:auto'} />;
  if (kind === 'tip') return <Tip close={close} />;
  if (kind === 'news') return <WhatsNew app={app} close={close} />;
  if (kind.startsWith('after:')) return <AfterExam subject={kind.slice(6)} close={close} />;
  if (kind.startsWith('hours:')) return <HoursAsk mark={+kind.slice(6)} close={close} />;
  if (kind.startsWith('result:')) return <ResultAsk me={me.id} subject={kind.slice(7)} close={close} />;
  return <div style={{ position: 'fixed', inset: 0, background: 'rgba(4,12,10,.72)', display: 'flex', padding: 16, overflowY: 'auto', zIndex: 9 }} className="scrim" onClick={e => e.target === e.currentTarget && close()}><div role="dialog" aria-modal="true" className="card col" style={{ margin: 'auto', maxWidth: 540, width: '100%', padding: '28px 26px', gap: 16 }}>
    {kind === 'look' ? <Looks app={app} close={close} />
      : kind === 'code' ? <Code app={app} close={close} hold={x => { held.current = x; }} />
      : <><h2>تمسح حسابك نهائي؟</h2><p>حسابك ورقمك وإيميلك والباسورد ورسايلك هيتمسحوا، ومش هتظهر لزمايلك تاني، ومش هينفع ترجّع الحساب.</p><p>بيانات مذاكرتك هتفضل محفوظة عند أدمن الموقع بس، باسم المستخدم بتاعك: وقتك، ونقطك وترتيبك، وإجاباتك، وامتحاناتك.</p><div className="row wrap"><button className="btn" disabled={busy} onClick={() => act(() => removeAccount(me), setBusy)} style={{ background: '#b9271b', color: '#fff' }}>امسح الحساب</button><button className="btn gh" autoFocus onClick={close}>سيبه</button></div></>}
  </div></div>;
}
