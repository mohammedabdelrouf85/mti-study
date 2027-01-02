import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import '@fontsource-variable/alexandria'; import '@fontsource/aref-ruqaa/arabic-700.css'; import '@fontsource/aref-ruqaa/latin-700.css'; import '@fontsource/caveat/latin-500.css'; import './style.css'; import './looks.css'; import './motion.css';
import { sb, rpc, content, warm, subjectState, justMade, setGender, savedUser, lastHome, keepHome, writes } from './api.js';
import { askPic } from './pics.js';
import { Icon, Gender, Count, Wait, num, failText } from './ui.jsx';
import { later, Safe, Lost, idle } from './load.jsx';
import { reveal, watch } from './motion.js';
import Auth, { Finish, Rename } from './auth.jsx';
import { Flash, Quiz, Mcq, TrueFalse, Again, Weak, Hard, Game } from './study.jsx';
import { Essays, TableEssays } from './essay.jsx';
import { Lessons } from './lessons.jsx';
import { FilmStep } from './films.jsx';
import { take } from './read.js';
import { Bell } from './notify.jsx';
import { StreakPill } from './streak.jsx';
import { Me, Online } from './bar.jsx';
import { Music } from './music.jsx';
import { Part } from './topic.jsx';
import { Search, TopSearch, useHot } from './search.jsx';
import { Look, LookCard, useLook } from './looks.jsx';
import { Support, Reports, ReportBox } from './support.jsx';
import { PlanBar, STEP, count, full, nextStep, usePlan, sendPlan, openPlan } from './plan.jsx';
import { Clock, useTimer, focused, at } from './timer.jsx';
import { Night, NightBar, useNight, running, sendNight } from './night.jsx';
import { Banner, I3 } from './fx.jsx';
import { spot, place, leave, forget, keepScroll, restore, track, canBack, before, closeInner } from './spot.js';
import { popup, stillHere } from './popups.js';
import { aim, isOut } from './scope.jsx';
import { inside, noMcq } from './only.js';
import { visit } from './start.jsx';
import { SUBJECTS, at as examAt, Home, Subject, Board, Admin, Modal } from './pages.jsx';

// pages that are not needed to start: each one is its own small file, brought when the site is calm or when it is opened
const Exams = later(() => import('./exams.jsx'), 'Exams'), Stats = later(() => import('./stats.jsx'), 'Stats', 1), Profile = later(() => import('./profile.jsx'), 'Profile'), Account = later(() => import('./account.jsx'), 'Account'), Progress = later(() => import('./progress.jsx'), 'Progress'), Duels = later(() => import('./duel.jsx'), 'Duels'), Duel = later(() => import('./duel.jsx'), 'Duel'), Challenges = later(() => import('./challenges.jsx'), 'Challenges'), Story = later(() => import('./story.jsx'), 'Story'), Closing = later(() => import('./closing-page.jsx'), 'Closing'), Easy = later(() => import('./easy.jsx'), 'Easy'), Posts = later(() => import('./posts.jsx'), 'Posts'), Asks = later(() => import('./asks.jsx'), 'Asks'), StreakPage = later(() => import('./streakpage.jsx'), 'StreakPage'), Harvest = later(() => import('./harvest.jsx'), 'Harvest'), Listen = later(() => import('./listen.jsx'), 'Listen');
import { Mine } from './mine.jsx';
import { Friends } from './friends.jsx';
import { HarvestCard } from './harvestcard.jsx';
const device = () => /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 900) ? 'phone' : 'laptop';
const PIC3 = { home: 'home', friends: 'friends', board: 'cup', progress: 'chart', numbers: 'pie', stats: 'trend', admin: 'shield' };
const STUDY = ['subject', 'part', 'flash', 'quiz', 'mcq', 'tf', 'again', 'weak', 'game', 'exams', 'essay', 'tables', 'lessons', 'films', 'night', 'duel', 'easy', 'mine', 'hard', 'listen'], DOES = { listen: 'cards', night: 'cards', flash: 'cards', quiz: 'quiz', mcq: 'mcq', tf: 'mcq', again: 'mcq', weak: 'mcq', hard: 'mcq', game: 'game', duel: 'duel', exams: 'exam', essay: 'essay', tables: 'essay', board: 'board' }, PAGES = { home: Home, subject: Subject, part: Part, flash: Flash, quiz: Quiz, mcq: Mcq, tf: TrueFalse, again: Again, weak: Weak, hard: Hard, game: Game, exams: Exams, essay: Essays, tables: TableEssays, lessons: Lessons, films: FilmStep, night: Night, duels: Duels, duel: Duel, challenges: Challenges, board: Board, account: Account, admin: Admin, stats: Stats, profile: Profile, support: Support, progress: Progress, story: Story, closing: Closing, easy: Easy, mine: Mine, friends: Friends, posts: Posts, asks: Asks, streak: StreakPage, harvest: Harvest, listen: Listen };
const BY = ['part', 'lessons', 'flash', 'mcq', 'tf', 'asks'];   // pages that can be opened again on something else
const read = (k, v) => { try { return localStorage.getItem(k) ?? v; } catch { return v; } }, write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };

// a challenge link: the code is kept until the student is signed in
try { const u = new URL(location), c = u.searchParams.get('join'); if (c) { u.searchParams.delete('join'); history.replaceState(null, '', u); write('join', c.slice(0, 8)); } } catch { /* a file on the device */ }

// an invite link: kept until the student is signed in, also through the sign-in with Google
try { const u = new URL(location), r = u.searchParams.get('ref'); if (r) { u.searchParams.delete('ref'); history.replaceState(null, '', u); write('ref', r.slice(0, 8)); } } catch { /* a file on the device */ }

// asked here and not in the sign-up, which stays short. "Not now" is kept on this device
function AskGender({ app }) {
  const k = `gender-later:${app.me.id}`, [off, setOff] = useState(read(k, '')), [busy, setBusy] = useState(false); if (off) return null;
  return <section className="card row sp wrap"><div style={{ flex: '1 1 240px' }}><h2>ولد ولا بنت؟</h2><p className="mut">على أساسه بتتحدد صورة حسابك لو ما اخترتش، وتقدر تغيّره من صفحة حسابي.</p></div><div style={{ flex: '0 1 240px' }}><Gender busy={busy} set={g => app.act(async () => { await setGender(g); askPic(app.me.username); app.setMe(m => ({ ...m, gender: g })); }, setBusy)} /></div><button onClick={() => { write(k, '1'); setOff('1'); }} style={{ minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 }}>مش دلوقتي</button></section>;
}

// where a new account starts: a question of the subject whose exam is next. START: a subject that opens on another page than its questions
const START = { fin: 'essay', money: 'essay' }, firstStop = m => { const s = !read('join', '') && SUBJECTS.find(s => examAt(s[1]) > Date.now() && m.subs[s[4]]?.version); return s ? [s[4], START[s[4]] || 'mcq'] : null; };
const Hello = ({ app, page }) => <section className="card row sp wrap" role="status" style={{ gap: '0 16px', padding: '12px 16px' }}><p style={{ flex: '1 1 260px' }}><strong>أهلًا. ده أول سؤال ليك في <bdi className="en">{app.name}</bdi>، أقرب امتحان.</strong><br />{page === 'essay' ? 'اكتب إجابتك، وهتتصحح من 10 وتعرف ناقصك إيه.' : 'اختار إجابة، وهتعرف على طول صح ولا غلط وليه.'}</p><button onClick={() => app.go('home')} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>شوف كل المواد</button></section>;

function App() {
  // the place this tab was at before a refresh, if it is the same student
  const [was] = useState(() => { const s = spot(); if (s.id && s.id === savedUser() && PAGES[s.page]) return { ...s, page: inside(s.sub, s.page) }; forget(); return {}; }), inSub = STUDY.includes(was.page) && !!was.sub;
  const [user, setUser] = useState(() => savedUser() || undefined), [me, setMe] = useState(lastHome), [data, setData] = useState(null), [sub, setSub] = useState(inSub ? was.sub : ''), [need, setNeed] = useState(false), [asked0, setPage] = useState(was.page || 'home'), [people, setPeople] = useState({ online: 0, list: [] }), [theme, setTheme] = useState(read('theme', 'dark')), [modal, setModal] = useState(''), [toast, setToast] = useState(''), [lost, setLost] = useState(0), [noCode, setNoCode] = useState(false), [fresh, setFresh] = useState(null);
  const page = inside(sub, asked0);   // a page that is closed in this subject opens the subject itself
  const want = useRef(was.y && ['inbox', 'mine'].includes(was.want) ? '' : was.want || ''), topic = useRef(was.about || ''), first = useRef(was.first || ''), [live, setLive] = useState(false), [back, setBack] = useState(!!was.page), [find, setFind] = useState(false), last = useRef(Date.now()), pageRef = useRef(page); pageRef.current = page; const subRef = useRef(sub), spent = useRef({ k: '', n: 0 }); subRef.current = sub;
  const [look, setLook] = useLook(user, !!me && me.name !== 'no', theme);
  useEffect(() => { document.documentElement.classList.toggle('light', theme === 'light'); write('theme', theme); }, [theme]);
  useEffect(() => { const { data: { subscription } } = sb.auth.onAuthStateChange((e, s) => setUser(s?.user?.id || (e === 'INITIAL_SESSION' && savedUser()) || null));   /* the first answer is empty when the net is down, and that is not a sign-out */ return () => subscription.unsubscribe(); }, []);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 5000); return () => clearTimeout(t); } }, [toast]);

  const load = useCallback(async () => {
    try {
      const m = await rpc('home_state'), k = subRef.current, to = m.name !== 'no' && justMade() && firstStop(m); if (to) { setSub(to[0]); setPage(to[1]); setFresh(to); } setLost(0); setNeed(false); keepHome(m); setMe(k && m.subs[k] ? { ...m, ...await subjectState(k) } : m); setLive(true);
    } catch (e) { if (e.message === 'no_profile' && (await sb.auth.getUser()).data?.user?.app_metadata?.providers?.includes('google')) setNeed(true); else if (e.message === 'no_profile' || e.status === 'PGRST301' || e.status === 'PGRST303') await sb.auth.signOut({ scope: 'local' }); else setLost(n => n + 1); }
  }, []);
  // no answer from the server: the page keeps trying by itself, and at once when the net is back
  useEffect(() => { if (!user || !lost) return; const t = setTimeout(load, Math.min(30000, 1500 * 2 ** lost)); addEventListener('online', load); return () => { clearTimeout(t); removeEventListener('online', load); }; }, [lost, user, load]);
  const asked = useRef(0);   // the last subject that was asked for: a late answer for another one is dropped
  const open = async (k, to = 'subject', about = '', one = '') => {
    if (!me.subs[k]?.version) return; track({ page: to, sub: k, about }); leave(); want.current = ''; topic.current = about; first.current = one; setTurn(x => x + 1); scrollTo(0, 0); await bring(k, to);
  };
  const bring = async (k, to) => {
    const v = me.subs[k].version, mine = ++asked.current, n = writes.n;
    // the subject that is already here opens at once, and what changed on another device comes after it
    if (k === subRef.current && data?.version === v && me.cards) { setPage(to); subjectState(k).then(s => { take(me, s.seen); return s; }).then(s => asked.current === mine && writes.n === n && setMe(m => ({ ...m, ...s }))).catch(() => {}); return; }
    setSub(k); setData(null); setPage(to);
    try { const [d, s, lessons, parts] = await Promise.all([content(k, v), subjectState(k), rpc('lesson_list', { p_subject: k }).catch(() => null), rpc('parts', { p_subject: k }).catch(() => [])]);   /* no lessons: they are closed to this student */ if (asked.current !== mine) return; take(me, s.seen); const cards = aim(k, d.cards), qs = aim(k, d.qs), at = {}, shut = noMcq(k), show = shut ? [] : qs; cards.forEach((c, i) => { at[c.t] ??= i; }); d.extra.topics = Object.fromEntries(Object.entries(d.extra.topics).sort((x, y) => (at[x[0]] ?? 1e9) - (at[y[0]] ?? 1e9))); setData({ ...d, sub: k, cards, lessons: lessons && { ...lessons, list: aim(k, lessons.list, l => isOut(k, l.topic)) }, parts: shut ? parts.map(p => ({ ...p, qs: [] })) : parts, all: qs, show, qs: show.filter(q => !q.tf), tf: show.filter(q => q.tf) }); setMe(m => ({ ...m, ...s })); } catch (e) { if (asked.current !== mine) return; leave(); setSub(''); setPage('home'); setToast(failText(e)); }
  };
  useEffect(() => { if (user) load(); else { if (user === null) { keepHome(null); forget(); } asked.current++; setMe(null); setData(null); setSub(''); setNeed(false); spent.current = { k: '', n: 0 }; setPage('home'); setModal(''); setPeople({ online: 0, list: [] }); } }, [user, load]);

  // someone counts as online only while they are using the page
  const touch = useCallback(open => { const { k, n } = spent.current; spent.current = { k, n: 0 }; return rpc('touch', { p_device: device(), p_opening: open, p_doing: DOES[pageRef.current] || 'home', p_subject: k || null, p_secs: n }).then(r => { setPeople(r); if (r.bell) setMe(m => m && { ...m, bell: r.bell }); if (r.got) setMe(m => m && { ...m, total: r.total, today: m.today + r.got }); }).catch(() => { if (spent.current.k === k) spent.current.n += n; }); }, []);
  // study time: a second counts when the subject is open, the page is in front, and it was touched in the last minute
  const lap = useCallback(() => {
    if (document.hidden || Date.now() - last.current > 60000 || !STUDY.includes(pageRef.current) || !subRef.current) return;
    if (spent.current.k !== subRef.current) { if (spent.current.n) touch(false); spent.current = { k: subRef.current, n: 0 }; }
    spent.current.n++;
  }, [touch]);
  const flush = useCallback(() => spent.current.n ? touch(false) : Promise.resolve(), [touch]);   // sends the seconds that were not sent yet
  const id = me?.id, hot = useHot(id);
  useEffect(() => {
    if (!id) return; touch(true); last.current = Date.now();
    const hit = () => { const idle = Date.now() - last.current > 120000; last.current = Date.now(); if (idle) touch(false); };
    const i = setInterval(() => { if (!document.hidden) stillHere(id); if (!document.hidden && Date.now() - last.current < 120000 || spent.current.n) touch(false); }, 60000), s = setInterval(lap, 1000), hide = () => { if (document.hidden) stillHere(id); if (document.hidden && spent.current.n) touch(false); };
    document.addEventListener('visibilitychange', hide);
    const ev = ['pointerdown', 'pointermove', 'keydown', 'scroll']; ev.forEach(e => addEventListener(e, hit, { passive: true })); return () => { clearInterval(i); clearInterval(s); document.removeEventListener('visibilitychange', hide); ev.forEach(e => removeEventListener(e, hit)); };
  }, [id, touch, lap]);

  // a student with a password and no recovery code is asked to make one: from the line on the home page, and by a popup (popups.js)
  useEffect(() => { setNoCode(false); if (id) rpc('my_code').then(ok => ok || setNoCode(true)).catch(() => {}); }, [id]);

  // focus mode: the page is drawn again when the study time of the round is over, so what was hidden comes back
  const [timer, setTimer] = useTimer(id), focus = focused(timer), [, wake] = useState(0);
  const beat = timer && at(timer), turn0 = beat ? `${beat.phase} ${beat.i}` : '';   // study, break, study: the page follows each change
  useEffect(() => { if (!timer?.focus || timer.paused || at(timer).phase === 'over') return; const t = setTimeout(() => wake(n => n + 1), at(timer).left + 50); return () => clearTimeout(t); }, [timer, turn0]);

  // one popup per visit, on the home page, and never over a challenge link. In focus mode it waits
  const modalRef = useRef(modal); modalRef.current = modal; const focusRef = useRef(focus); focusRef.current = focus;
  useEffect(() => { if (id && page === 'home' && me.name !== 'no' && !focus) popup(me, () => pageRef.current === 'home' && !modalRef.current && !focusRef.current && !read('join', '')).then(k => k && setModal(m => m || k)); }, [id, page, focus]);

  // mistake reports: told remembers what was sent since the page opened, for the written questions of an exam
  useEffect(() => { const r = id && read('ref', ''); if (r) rpc('claim_invite', { p_code: r }).then(() => write('ref', '')).catch(() => { /* asked again at the next opening */ }); }, [id]);

  const [rep, setRep] = useState(null), [told, setTold] = useState([]), sent = k => told.includes(k) || !!me?.support?.refs.includes(k), reports = { sent, open: x => setRep({ ...x, again: sent(`${x.k}:${x.id}`), done: () => setTold(l => [...l, `${x.k}:${x.id}`]) }) };
  const [who, setWho] = useState(was.who || ''), see = u => { if (!u || u === me?.username) return go('account'); setFrom(page === 'admin' ? { k: spot().k, y: Math.round(scrollY) } : null); setWho(u); go('profile'); };   // whose profile is open. My own is my account
  const [from, setFrom] = useState(was.from || null), backToAdmin = () => { go('admin'); restore(from.k, from.y); };   // the place in the admin lists a profile was opened from
  // challenges between two students. foe: the name to start with. fight opens one
  const [duel, setDuel] = useState(was.duel || ''), [foe, setFoe] = useState(''), dare = (u = '') => { setFoe(u); go('duels'); }, fight = d => { setDuel(d.id); return open(d.s, 'duel'); }, join = async c => fight(await rpc('duel_join', { p_code: c.trim() }));
  useEffect(() => { const c = id && read('join', ''); if (c) { write('join', ''); act(() => join(c)); } }, [id]);
  // a question to another student. ask: who (u) and what it is about (s: the subject, q: a question of the site)
  const [ask, setAsk] = useState({}), askTo = (x = {}) => { setAsk(x); go('asks'); };
  const [turn, setTurn] = useState(0), go = (p, pile = '', about = '', one = '') => { track({ page: p, sub, about }); leave(); want.current = pile; topic.current = about; first.current = one; setPage(p); setTurn(n => n + 1); scrollTo(0, 0); };   // pile: the questions to start with. about: a topic, a part (p:id) or a lesson (l:id). one: the card, question or slide to start at
  // the page the student was on before this one, as it was left
  const goBack = () => {
    if (closeInner()) return; const p = before(); if (!p) return; const study = STUDY.includes(p.page), ok = PAGES[p.page] && (!study || me.subs[p.sub]?.version);
    leave(); want.current = ok && p.want || ''; topic.current = ok && p.about || ''; first.current = ok && p.first || ''; setTurn(n => n + 1); scrollTo(0, 0); if (!ok) return setPage('home');
    setWho(p.who || ''); setDuel(p.duel || ''); setFrom(p.from || null); if (study) bring(p.sub, inside(p.sub, p.page)); else { asked.current++; setPage(p.page); } restore(p.k, p.y);
  };
  useEffect(() => { if (id && sub) visit(me, sub, page); }, [page, sub]);   // for the "start from here" button
  // where this tab is, for the next refresh
  useEffect(() => { if (user) place({ id: user, page, sub, about: topic.current, first: first.current, want: want.current, who, duel, from }); }, [user, page, sub, turn, who, duel, from]);
  // back after a refresh: a page inside a subject needs the subject again. It waits for the fresh answer of the server (new content has a new version); with the net down it waits on the same page
  useEffect(() => {
    if (!back || !me || !live) return; setBack(false);
    if (page !== was.page || sub !== (inSub ? was.sub : '')) return;   // the student already went somewhere else
    if (inSub ? !me.subs[sub]?.version : STUDY.includes(page) || page === 'numbers' || ['admin', 'stats'].includes(page) && !me.admin) { leave(); setSub(''); setPage('home'); } else if (inSub && !data) bring(sub, page);
  }, [back, live, me]);
  // a new account: its first question comes at once. Home, and the tour that opens there, wait until the student goes to them
  useEffect(() => { if (fresh && me && live && !data && turn === 0) bring(...fresh); }, [fresh, live]);
  // the running study plan of the open subject, kept on this device and on the account
  const [plan0, putPlan, pullPlan] = usePlan(id && sub ? `plan:${id}:${sub}` : '', read, write);
  const plan = openPlan(plan0, sub);
  const setPlan = f => { if (f === null && timer?.sub === sub) setTimer(null);   /* a plan that is closed takes its timer with it */ putPlan(f); };
  const did = (k, d = 1) => { if (k === 'exam') setNight(x => running(x) && x.steps[x.i].k === 'exam' ? { ...x, at: 1 } : x); setPlan(p => p && !p.end && p.steps[p.i].k === k ? { ...p, steps: p.steps.map((s, i) => i === p.i ? { ...s, done: Math.max(0, s.done + d) } : s) } : p); };
  const runPlan = (p, i) => { const s = p.steps[i], left = count(s.k, { me, data }, s.t); setPlan({ ...p, i, steps: p.steps.map((x, j) => j === i && !full(x) ? { ...x, n: Math.max(1, Math.min(x.n, x.done + left)) } : x) }); go(STEP[s.k].page); };
  const advance = () => { const i = nextStep(plan, { me, data }); if (i < 0) { setPlan({ ...plan, end: true }); go('subject'); } else runPlan(plan, i); };
  const [night, setNight, pullNight, nightReady] = useNight(id && sub ? `night:${id}:${sub}` : '', read, write);   // the exam-night map of the open subject
  useEffect(() => { if (!id) return; if (page === 'night' || page === 'subject') pullNight(); if (page === 'subject') pullPlan(); }, [page]);
  useEffect(() => { if (id) SUBJECTS.forEach(s => { sendNight(`night:${id}:${s[4]}`, read, write); sendPlan(`plan:${id}:${s[4]}`, read, write); }); }, [id]);   // maps and plans still only on this device
  const missed = (q, r) => setNight(x => running(x) && !r.ok ? { ...x, bad: { ...x.bad, [q]: { right: r.right, why: r.why } } } : x);
  const refresh = useCallback(() => rpc('home_state').then(m => { keepHome(m); setMe(x => x && x.id === m.id ? { ...x, ...m } : x); }).catch(() => {}), []);
  useEffect(() => { if (id && ['account', 'home', 'subject', 'profile', 'support', 'duels', 'friends', 'asks', 'streak'].includes(page)) flush().then(refresh); }, [page]);
  // runs one request at a time, and says so when it fails. The answer was not counted in that case.
  const act = async (f, busy = () => {}) => { busy(true); try { await f(); return true; } catch (e) { if (e.message === 'exam_open') { setToast('عندك امتحان مفتوح. كمّله أو سلّمه الأول.'); go('exams'); return false; } if (e.message === 'exam_over') { setToast('الامتحان ده خلص أو اتسلّم من جهاز تاني.'); go('subject'); return false; } setToast(['quiz_due', 'answered', 'in_quiz', 'game_over'].includes(e.message) ? 'في كويز مفتوح أو اتحل من جهاز تاني. حدّثنا الصفحة.' : failText(e)); if (['quiz_due', 'answered', 'in_quiz', 'game_over'].includes(e.message)) { await load(); go('flash'); } return false; } finally { busy(false); } };
  const out = async () => { await rpc('leave').catch(() => {}); await sb.auth.signOut({ scope: 'local' }); };
  useEffect(() => { if (user === null || me || need || lost) window.splashReady?.(); }, [user, me, need, lost]);   // the opening screen (public/splash.js) can go
  // when the page is calm: the subject of the next exam comes to the device, and then the other pages of the site
  useEffect(() => { if (!id) return; return idle(() => { const s = SUBJECTS.find(s => examAt(s[1]) > Date.now() && me?.subs[s[4]]); if (s) warm(s[4], me.subs[s[4]].version); later.all(me?.admin); }); }, [id]);
  const cls = `app ${theme === 'light' ? 'light' : ''}`, skin = look === 'def' ? cls : `${cls} look ${look}`;

  if (user === undefined) return <div className={skin} style={{ display: 'grid', placeItems: 'center' }}><p className="mut" aria-live="polite">بنجهز الموقع...</p></div>;
  if (!user) return <div className={skin}><Auth /></div>;
  if (need) return <div className={skin}><Finish out={() => sb.auth.signOut({ scope: 'local' })} done={load} /></div>;
  if (!me) return <div className={skin} style={{ display: 'grid', placeItems: 'center' }}><div className="col" style={{ alignItems: 'center' }}><div className="en" style={{ fontSize: 40, fontWeight: 700 }}>MTI-Study</div>{lost ? <><p>مش قادر أوصل للسيرفر. اتأكد من النت.</p><button className="btn" onClick={load}>جرّب تاني</button><button onClick={out} style={{ minHeight: 44 }}>تسجيل الخروج</button></> : <p className="mut" aria-live="polite">بنجهز الموقع...</p>}</div></div>;

  if (me.name === 'no') return <div className={skin}><Rename old={me.username} google={me.google} out={out} done={load} /></div>;

  const hello = !!fresh && turn === 0;   // the first page of a new account: the question itself has to be seen without scrolling, so the banner and the filters wait
  const app = { hello, me, setMe, data, sub, want: want.current, topic: topic.current, first: first.current, search: () => setFind(true), hot, name: SUBJECTS.find(s => s[4] === sub)?.[0], people, who, see, from, backToAdmin, duel, foe, dare, ask, askTo, fight, join, go, open, refresh, flush, act, out, setModal, look, setLook: l => reveal(() => flushSync(() => setLook(l))), theme, setTheme: t => reveal(() => flushSync(() => setTheme(t))), noCode, setNoCode, plan, setPlan, runPlan, advance, timer, setTimer, focus, did, night, setNight, nightReady, missed, exam: +examAt(SUBJECTS.find(s => s[4] === sub)?.[1]), step: plan && !plan.end ? plan.steps[plan.i] : null, addPts: n => setMe(m => ({ ...m, today: m.today + n })) }, Page = PAGES[page] || Home, calm = !['exams', 'game', 'quiz', 'duel'].includes(page);   // no search and no online button while answers are being tested
  // on the home page these go under the subjects (Home draws them), on the other pages they stay on top
  const cards = <>{me.name === 'wait' && <p className="card" role="status">اسمك لسه بيتراجع. زمايلك هيشوفوه أول ما يتوافق عليه، ونقطك بتتحسب عادي.</p>}{noCode && !focus && ['home', 'account'].includes(page) && <button className="card row sp" onClick={() => setModal('code')} style={{ textAlign: 'right' }}><span style={{ flex: 1, minWidth: 0 }}>حسابك مالوش كود رجوع. اعمله عشان لو نسيت الباسورد ترجع لنقطك.</span><strong style={{ flex: 'none' }}>اعمله</strong></button>}{me.names > 0 && !focus && page !== 'admin' && <button className="card row sp" onClick={() => go('admin')} style={{ textAlign: 'right' }}><span>{me.names === 1 ? 'في اسم مستني مراجعتك' : me.names === 2 ? 'في اسمين مستنيين مراجعتك' : `في ${me.names} ${me.names < 11 ? 'أسماء مستنية' : 'اسم مستني'} مراجعتك`}</span><strong>راجعهم</strong></button>}{me.support?.wait > 0 && !focus && page !== 'admin' && <button className="card row sp" onClick={() => go('admin', 'inbox')} style={{ textAlign: 'right' }}><span>{me.support.wait === 1 ? 'في بلاغ أو رسالة مستنية ردك' : `البلاغات والرسايل اللي مستنية ردك: ${me.support.wait}`}</span><strong>رد عليهم</strong></button>}{page === 'home' && !focus && !me.gender && <AskGender app={app} />}{page === 'home' && !focus && <HarvestCard app={app} />}{page === 'home' && !focus && <LookCard app={app} />}</>; app.cards = cards;
  const tabs = [['home', 'الرئيسية', 'home', ['home', 'subject', 'part', 'flash', 'quiz', 'mcq', 'tf', 'again', 'weak', 'game', 'exams', 'essay', 'tables', 'lessons', 'films', 'night', 'challenges', 'easy', 'mine', 'hard', 'posts', 'asks', 'streak', 'listen']], ['friends', 'أصحابي', 'people', ['friends', 'duels', 'duel']], ['board', 'الترتيب', 'cup', ['board', 'profile']], ['progress', 'تقدمي', 'chart', ['progress', 'story', 'closing', 'harvest']], ...(me.admin ? [['stats', 'التحليل', 'list', ['stats']], ['admin', 'الأدمن', 'shield', ['admin']]] : [])];
  const waiting = focus ? 0 : (me.friend_asks || 0) + (me.duels || 0);   // friend requests and challenges that wait
  return <Reports.Provider value={reports}><Look.Provider value={look}><div className={skin}><div className="cq">
    <header className="top"><div className="barin">
      <button onClick={() => go('home')} className="en logo" aria-label="MTI-Study"><span>MTI-Study</span><img src="icon.svg" alt="" width="32" height="32" /></button>
      <nav aria-label="الصفحات">{tabs.map(([k, n, , on]) => <button key={k} onClick={() => go(k)} aria-current={on.includes(page) ? 'page' : undefined}><I3 n={PIC3[k]} />{n}{k === 'friends' && waiting > 0 && <b className="tabn en" aria-label={`${waiting} مستنيين`}>{waiting}</b>}</button>)}</nav>
      {calm && <TopSearch app={app} />}
      <div className="tools"><span className="chip"><Count n={me.total} /><span className="unit"> نقطة</span></span><StreakPill s={me.streak} on={page === 'streak'} go={() => go('streak')} />{!focus && <button className="postbtn" onClick={() => go('posts')} aria-current={page === 'posts' ? 'page' : undefined} aria-label="البوستات" title="البوستات"><I3 n="posts" /></button>}{me.bell && <Bell key={me.id} quiet={focus} me={me} setMe={setMe} load={refresh} go={p => p === 'profile' || p === 'mydata' ? go('account', 'data') : p === 'duels' ? dare() : p === 'inbox' ? go('admin', 'inbox') : p === 'mod' ? go('admin', 'posts') : p === 'modasks' ? go('admin', 'asks') : p === 'asks' ? askTo() : p === 'support' ? go('support', 'mine') : go(p)} />}<Me app={app} /></div>
    </div></header>
    <main className="page">{lost > 0 && <Lost again={load} />}{calm && !hello && canBack() && <button onClick={goBack} className="btn gh" style={{ alignSelf: 'flex-start' }}><Icon n="back" s={18} />الصفحة اللي قبلها</button>}{page !== 'home' && cards}{page !== 'home' && !hello && <Banner key={'fx' + page} page={page} app={app} />}{STUDY.includes(page) && !(data && me.cards) ? <Wait say="بنجهز الكروت والأسئلة..." /> : <>{STUDY.includes(page) && page !== 'subject' && page !== 'night' && page !== 'duel' && (running(night) && !night.off ? <NightBar app={app} page={page} /> : <PlanBar app={app} page={page} />)}{hello && <Hello app={app} page={page} />}<Safe at={page + turn}><Suspense fallback={<Wait />}><Page key={page + (STUDY.includes(page) && page !== 'subject' && plan ? plan.i : '') + (BY.includes(page) ? ':' + turn : '')} app={app} /></Suspense></Safe></>}{calm && !focus && <nav className="row wrap" style={{ gap: '0 28px', alignSelf: 'center', justifyContent: 'center' }}>{[['ادعم الموقع', () => setModal('donate')], ['شكوى أو اقتراح', () => go('support')]].map(([t, on]) => <button key={t} onClick={on} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>{t}</button>)}</nav>}</main>
    {calm && !focus && <Online app={app} />}
    <Clock app={app} />
    {import.meta.env.MODE !== 'one' && <Music />}
    <div className="tabs" role="navigation" aria-label="الصفحات">{tabs.map(([k, n, i, on]) => <button key={k} onClick={() => go(k)} aria-current={on.includes(page) ? 'page' : undefined}><I3 n={PIC3[k]} />{n}{k === 'friends' && waiting > 0 && <b className="tabn en" aria-label={`${waiting} مستنيين`}>{waiting}</b>}</button>)}</div>
  </div>{find && <Search app={app} close={() => setFind(false)} />}{modal && <Modal key={modal} app={app} kind={modal} />}{rep && <ReportBox app={app} item={rep} close={() => setRep(null)} />}{toast && <div className="toast" role="alert">{toast}</div>}</div></Look.Provider></Reports.Provider>;
}
// another site must not show this one inside a frame
if (window.top === window.self) { keepScroll(); createRoot(document.getElementById('root')).render(<Safe whole><App /></Safe>); watch(document.getElementById('root')); }
else document.body.textContent = 'افتح الموقع من اللينك بتاعه.';
