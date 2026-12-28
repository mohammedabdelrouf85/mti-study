import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useKept } from './spot.js';
import { rpc, content } from './api.js';
import { Icon, Html, Seg, num, ago, Owner } from './ui.jsx';
import { fmt, body } from './format.js';
import { Pic } from './lessons.jsx';
import { Tables } from './study.jsx';
import { SUBJECTS } from './pages.jsx';
import { DonateCard } from './donate.jsx';

const WHY = { answer: 'الإجابة غلط', text: 'غلطة في الكتابة', unclear: 'مش مفهوم', pic: 'الصورة أو الشكل فيه مشكلة', other: 'حاجة تانية', site: 'مشكلة في الموقع', account: 'مشكلة في حسابي', idea: 'اقتراح' };
const KIND = { q: 'سؤال', card: 'كارت', slide: 'سلايد', essay: 'سؤال مقالي', support: 'رسالة' };
const when = at => { const s = (Date.now() - new Date(at)) / 1000; return s < 120 ? 'دلوقتي' : ago(s); }, link = { minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 };

// ---------- the mark beside every question, card and slide ----------
export const Reports = createContext({ open: () => {}, sent: () => false });
export function Flag({ k, id, style }) {
  const { open, sent } = useContext(Reports), done = sent(`${k}:${id}`);
  return <button type="button" className="flag" style={style} onClick={() => open({ k, id })}><Icon n="flag" s={16} />{done ? 'بلّغت عنها' : 'فيه غلطة؟'}</button>;
}
export function ReportBox({ app, item, close }) {
  const [why, setWhy] = useState(''), [text, setText] = useState(''), [busy, setBusy] = useState(false), [ok, setOk] = useState(false), box = useRef(null), again = item.again;
  useEffect(() => {
    const from = document.activeElement; box.current?.focus();
    // the page under it answers to keys (1, A, space, arrows), so no key gets past this box
    const key = e => {
      e.stopPropagation(); if (e.key === 'Escape') return close(); if (e.key !== 'Tab') return;
      const l = [...box.current.querySelectorAll('button:not(:disabled),textarea')], i = l.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === l.length - 1) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0]?.focus(); }
    };
    addEventListener('keydown', key, true); return () => { removeEventListener('keydown', key, true); from?.focus?.({ preventScroll: true }); };
  }, []);
  const send = e => { e.preventDefault(); if (!busy) app.act(async () => { const support = await rpc('ticket_send', { p_kind: item.k, p_ref: String(item.id), p_why: why, p_body: text }); app.setMe(m => m && { ...m, support }); item.done(); setOk(true); box.current?.focus(); }, setBusy); };
  const list = ['answer', 'text', 'unclear', 'pic', 'other'].filter(k => k !== 'answer' || item.k !== 'slide');
  return <div className="veil" onClick={e => e.target === e.currentTarget && !text && close()}><form ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="بلّغ عن غلطة" className="card col" onSubmit={send} style={{ margin: 'auto', maxWidth: 480, width: '100%', outline: 0 }}>
    {ok ? <><h2 role="status">وصل، شكرًا ليك</h2><p>هنراجعه، والرد هيجيلك في الجرس فوق.</p><button type="button" className="btn" onClick={close}>كمّل مذاكرة</button></> : <>
      <div className="row sp"><h2>إيه الغلط هنا؟</h2><button type="button" onClick={close} aria-label="اقفل" style={{ width: 44, height: 44, display: 'grid', placeItems: 'center' }}><Icon n="x" s={22} /></button></div>
      {again && <p className="mut">بلّغت عنها قبل كده. لو عندك حاجة تزودها اكتبها هنا.</p>}
      <div className="row wrap" style={{ gap: 8 }} role="group" aria-label="نوع الغلطة">{list.map(k => <button type="button" key={k} className="tag" aria-pressed={why === k} onClick={() => setWhy(k)}>{WHY[k]}</button>)}</div>
      <textarea value={text} onChange={e => setText(e.target.value)} maxLength={1000} rows={3} placeholder={why === 'other' ? 'اكتب إيه الغلط' : 'اشرح أكتر لو حابب'} aria-label="تفاصيل" />
      <button className="btn" disabled={busy || !why || (why === 'other' && !text.trim())}>ابعت البلاغ</button></>}
  </form></div>;
}

// ---------- the student's page ----------
const Msgs = ({ t, me }) => <div className="col" style={{ gap: 10 }}>{t.msgs.map(m => <div key={m.id} className={`bubble ${m.admin === me ? 'own' : ''}`}><span className="mut">{m.admin ? 'الأدمن' : me ? t.u : 'انت'} · {when(m.at)}</span>{m.why && <strong style={{ display: 'block', fontWeight: 600 }}>{WHY[m.why] || m.why}</strong>}{m.body && <span className="say">{m.body}</span>}</div>)}</div>;
const Title = ({ t }) => t.title ? <Html as="span" dir="auto" className="ttl" h={fmt(t.title, !/[\u0600-\u06ff]/.test(t.title))} /> : <span dir="auto" className="ttl">{t.msgs[0]?.body}</span>;
const state = t => t.state === 'wait' ? 'مستني الرد' : t.msgs.at(-1)?.admin ? 'اترد عليك' : 'اتراجع';

function Mine({ t, app, load, start }) {
  const [on, setOn] = useState(start), [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const say = e => { e.preventDefault(); if (!busy && text.trim()) app.act(async () => { await rpc('ticket_say', { p_id: t.id, p_body: text }); setText(''); await load(); }, setBusy); };
  return <div className="line"><button className="row sp" aria-expanded={on} onClick={() => setOn(!on)} style={{ width: '100%', minHeight: 44 }}><span style={{ flex: 1 }}><span className="mut">{t.kind === 'support' ? WHY[t.msgs[0]?.why] : `بلاغ عن ${KIND[t.kind]}`} · {when(t.at)}</span><Title t={t} /></span><span className="chip" style={t.state === 'done' ? { color: 'var(--ok)' } : undefined}>{state(t)}</span></button>
    {on && <div className="col" style={{ paddingTop: 12 }}><Msgs t={t} me={false} /><form className="row wrap" onSubmit={say}><textarea value={text} onChange={e => setText(e.target.value)} maxLength={1000} rows={1} placeholder="اكتب رد" aria-label="اكتب رد" style={{ flex: '1 1 220px' }} /><button className="btn gh" disabled={busy || !text.trim()}>ابعت</button></form></div>}</div>;
}

export function Support({ app }) {
  const { me, act } = app, [v, setV] = useState(null), [bad, setBad] = useState(false), [why, setWhy] = useState('site'), [text, setText] = useState(''), [busy, setBusy] = useState(false), [ok, setOk] = useState(false), list = useRef(null), jump = useRef(app.want === 'mine'), [liked, setLiked] = useState(false);   // just rated very good or excellent
  const load = () => rpc('my_support').then(x => { setV(x); setBad(false); }).catch(() => setBad(true));
  useEffect(() => { load(); const i = setInterval(() => !document.hidden && load(), 60000); return () => clearInterval(i); }, [me.bell?.last?.id]);
  useEffect(() => { if (v && jump.current) { jump.current = false; list.current?.scrollIntoView({ block: 'start' }); } }, [v]);
  const send = e => { e.preventDefault(); if (busy || !text.trim()) return; setOk(false); act(async () => { await rpc('ticket_send', { p_kind: 'support', p_ref: null, p_why: why, p_body: text }); setText(''); setOk(true); await load(); }, setBusy); };
  return <><div><h1>الدعم والتقييم</h1><p className="mut">كلامك بيوصل للأدمن بس، ومحدش من الطلاب بيشوفه.</p></div>
    <div className="g2"><div className="col" style={{ gap: 24 }}>
      <form className="card col" onSubmit={send}><div><h2>ابعت رسالة للأدمن</h2><p className="mut">الرد هيجيلك في الجرس فوق وهنا. لو الغلطة في سؤال أو كارت أو سلايد، دوس على "فيه غلطة؟" اللي جنبه.</p></div>
        <div className="row wrap" style={{ gap: 8 }} role="group" aria-label="الرسالة عن إيه">{['site', 'account', 'idea', 'other'].map(k => <button type="button" key={k} className="tag" aria-pressed={why === k} onClick={() => setWhy(k)}>{WHY[k]}</button>)}</div>
        <textarea value={text} onChange={e => { setText(e.target.value); setOk(false); }} maxLength={1000} rows={4} placeholder={why === 'idea' ? 'إيه اللي نفسك يبقى موجود؟' : 'اكتب رسالتك'} aria-label="الرسالة" />
        <div className="row wrap"><button className="btn" disabled={busy || !text.trim()}>ابعت</button><span role="status">{ok && 'وصلت للأدمن.'}</span></div></form>
      <section className="card" ref={list} style={{ scrollMarginTop: 12 }}><h2>رسايلك وبلاغاتك</h2>{!v ? <p className="mut" style={{ padding: '12px 0' }}>{bad ? 'النت فصل. هنجرّب تاني كمان دقيقة.' : 'ثواني...'}</p> : v.list.length ? v.list.map((t, i) => <Mine key={t.id} t={t} app={app} load={load} start={i === 0 && app.want === 'mine'} />) : <p className="mut" style={{ padding: '12px 0' }}>لسه مابعتش حاجة.</p>}</section></div>
      <div className="col" style={{ gap: 24 }}>{v && <Rate key={v.feedback ? 'old' : 'new'} app={app} f={v.feedback} load={load} sent={n => setLiked(n >= 4)} />}
        {liked && <section className="card col" role="status"><h2>مبسوطين إن الموقع عاجبك 💙</h2><p>لو حابب تساعده يكمّل، تقدر تدعمه بأي مبلغ. ده اختياري تمامًا.</p><button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => app.setModal('donate')}>ادعم الموقع</button></section>}
        <DonateCard /></div></div></>;
}

// ---------- the rating ----------
const STARS = ['', 'وحش', 'مش قوي', 'كويس', 'جميل', 'ممتاز'];
const LEAD = ['', 'الموقع وحش عشان ', 'الموقع مش قوي عشان ', 'الموقع كويس بس ', 'الموقع جميل بس ', 'الموقع ممتاز، وعاجبني '];
const TAG = { slow: 'بطيء', few: 'الأسئلة قليلة', many: 'الأسئلة كتير', hard: 'الأسئلة صعبة', wrong: 'فيه إجابات غلط', lesson: 'الشرح مش واضح', lost: 'بتوه فيه', phone: 'شكله مش مظبوط على الموبايل', points: 'النقط مش عادلة', bug: 'بيعلّق', l_lesson: 'الشرح', l_qs: 'الأسئلة', l_exams: 'الامتحانات', l_points: 'النقط والترتيب', l_look: 'شكله', l_all: 'إن كل حاجة في مكان واحد' };
const tags = n => Object.keys(TAG).filter(k => k.startsWith('l_') === (n === 5)), line = (n, l) => l.length ? `${LEAD[n]}${l.map(k => TAG[k]).join('، و')}.` : '';
const Star = ({ on, s = 34 }) => <svg viewBox="0 0 24 24" width={s} height={s} aria-hidden="true" style={{ flex: 'none' }} fill={on ? 'var(--pri)' : 'none'} stroke={on ? 'var(--pri)' : 'var(--mut)'} strokeWidth="1.6" strokeLinejoin="round"><path d="M12 3l2.7 5.7 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z" /></svg>;
function Rate({ app, f, load, sent }) {
  const [n, setN] = useState(f?.stars || 0), [l, setL] = useState(f?.tags || []), [text, setText] = useState(f?.body || ''), [edit, setEdit] = useState(!f), [busy, setBusy] = useState(false);
  // the chosen reasons are written into the comment as one sentence, and what the student wrote around it stays
  const write = (n2, l2) => { const a = line(n, l), b = line(n2, l2); setText(t => (a && t.includes(a) ? t.replace(a, () => b) : b ? (t.trim() ? `${b}\n${t}` : b) : t).replace(/^\n+/, '').slice(0, 1000)); setN(n2); setL(l2); };
  const star = i => i !== n && write(i, l.filter(k => tags(i).includes(k))), tap = k => write(n, l.includes(k) ? l.filter(x => x !== k) : [...l, k]);
  const send = e => { e.preventDefault(); if (n && !busy) app.act(async () => { await rpc('feedback_send', { p_stars: n, p_tags: l, p_body: text }); await load(); setEdit(false); sent(n); }, setBusy); };
  if (!edit) return <section className="card col"><h2>تقييمك للموقع</h2><div className="row" style={{ gap: 2 }} role="img" aria-label={`${n} من 5`}>{[1, 2, 3, 4, 5].map(i => <Star key={i} on={i <= n} s={28} />)}</div>{text && <span className="say">{text}</span>}<p className="mut" role="status">وصل للأدمن، شكرًا ليك.</p><button onClick={() => setEdit(true)} style={{ ...link, alignSelf: 'flex-start' }}>غيّر تقييمك</button></section>;
  return <form className="card col" onSubmit={send}><div><h2>إيه رأيك في الموقع؟</h2><p className="mut">بصراحة، عشان نعرف نصلّح إيه.</p></div>
    <div><div className="row" style={{ gap: 0, marginInlineStart: -7 }} role="group" aria-label="التقييم من 5">{[1, 2, 3, 4, 5].map(i => <button type="button" key={i} aria-label={`${i} من 5، ${STARS[i]}`} aria-pressed={n === i} onClick={() => star(i)} style={{ width: 48, height: 48, display: 'grid', placeItems: 'center' }}><Star on={i <= n} /></button>)}</div><strong style={{ fontWeight: 600, minHeight: 26, display: 'block' }}>{STARS[n]}</strong></div>
    {n > 0 && <><p style={{ fontWeight: 600 }}>{n === 5 ? 'إيه أكتر حاجة عاجباك؟' : n > 2 ? 'إيه اللي ناقصه؟' : 'ليه؟'} <span className="mut" style={{ fontWeight: 400 }}>دوس وهتتكتب لوحدها</span></p>
      <div className="row wrap" style={{ gap: 8 }}>{tags(n).map(k => <button type="button" key={k} className="tag" aria-pressed={l.includes(k)} onClick={() => tap(k)}>{TAG[k]}</button>)}</div>
      <textarea value={text} onChange={e => setText(e.target.value)} maxLength={1000} rows={4} placeholder="إيه اللي عاجبك وإيه اللي مش عاجبك؟" aria-label="تعليقك" />
      <button className="btn" disabled={busy} style={{ alignSelf: 'flex-start' }}>{f ? 'احفظ التعديل' : 'ابعت التقييم'}</button></>}</form>;
}

// ---------- the admin ----------
function Thing({ t, app }) {
  const [tables, setTables] = useState(null);   // the example tables that the question is about
  const [x, setX] = useState(undefined); useEffect(() => { rpc('admin_ticket_item', { p_id: t.id }).then(setX).catch(() => setX(false)); }, [t.id]);
  const db = x?.d.db; useEffect(() => { if (db) content(t.subject, app.me.subs[t.subject]?.version).then(c => setTables(c.extra.tables?.[db])).catch(() => {}); }, [db]);
  if (x === undefined) return <p className="mut">ثواني...</p>; if (!x) return <p className="mut">{x === false ? 'النت فصل. اقفله وافتحه تاني.' : 'مابقاش موجود على الموقع.'}</p>; const d = x.d;
  return <div className="thing col" style={{ gap: 10 }}>
    {t.kind === 'q' && <><Html className="q" lang="en" h={fmt(d.q, 1)} />{d.code && <pre className="code">{d.code}</pre>}<div className={d.tf ? 'tf' : 'col'} style={{ gap: 8 }}>{d.o.map((o, i) => <div key={i} className={`opt ${i === x.ans ? 'good' : ''}`} style={{ minHeight: 44, padding: '8px 14px' }}>{!d.tf && <strong>{'ABCD'[i]}</strong>}<Html as="span" style={{ flex: 1 }} h={fmt(o, 1)} />{i === x.ans && <span style={{ direction: 'rtl', fontSize: 14, fontWeight: 600 }}>الإجابة عندنا</span>}</div>)}</div>{x.why && <Html style={{ whiteSpace: 'pre-line' }} dir="auto" h={fmt(x.why)} />}</>}
    {t.kind === 'card' && <><Html className="q" lang="en" h={fmt(d.q[0], 1)} /><Html h={fmt(d.q[1])} /><Html lang="en" style={{ direction: 'ltr', textAlign: 'left' }} h={body(d.a[0], 1)} /><Html h={body(d.a[1])} /></>}
    {t.kind === 'slide' && <><p className="mut">من شرح <Html as="span" h={fmt(x.lesson[1])} /></p><div className="slide" style={{ maxWidth: 520, cursor: 'var(--cur, default)' }}><Pic p={d} /></div><Html className="says" h={body(d.ex.map(s => '- ' + s))} /><Html className="tran" h={body(d.tr)} /></>}
    {t.kind === 'essay' && <><Html className="q" lang="en" h={fmt(d.q[0], 1)} /><Html h={fmt(d.q[1])} />{d.s ? <pre className="code">{d.s}</pre> : d.a && <><Html lang="en" style={{ direction: 'ltr', textAlign: 'left' }} h={body(d.a[0], 1)} /><Html h={body(d.a[1])} /></>}</>}
    <Tables t={tables} />
    <span className="mut">الكود بتاعه: <bdi className="en">{t.ref}</bdi></span></div>;
}
const QUICK = { report: ['اتصلحت، شكرًا إنك بلّغت.', 'راجعناها وطلعت صح زي ما هي. لو لسه شايفها غلط قولنا ليه.'], support: ['اتحلت. جرّب تاني وقولنا.', 'وصلت، وهنشتغل عليها.'] };

function Ticket({ t, all, app, load }) {
  const [on, setOn] = useState(false), [text, setText] = useState(''), [every, setEvery] = useState(true), [busy, setBusy] = useState(false), same = t.kind === 'support' ? [] : all.filter(x => x.id !== t.id && x.state === 'wait' && x.kind === t.kind && x.ref === t.ref), who = [t, ...(every ? same : [])], early = t.kind === 'q' && who.some(x => x.solved === null);
  const reply = b => app.act(async () => { await rpc('admin_reply', { p_id: t.id, p_body: b, p_all: every && same.length > 0 }); setText(''); setOn(false); await load(); app.refresh(); }, setBusy);
  return <div className="line"><button className="row sp wrap" aria-expanded={on} onClick={() => setOn(!on)} style={{ width: '100%', minHeight: 44 }}><span style={{ flex: '1 1 260px' }}><span className="mut"><bdi className="en">{t.u}</bdi><Owner u={t.u} small /> · {when(t.at)}{t.subject && <> · <bdi className="en">{SUBJECTS.find(s => s[4] === t.subject)?.[0]}</bdi></>}</span><Title t={t} /></span><span className="row wrap" style={{ gap: 6 }}><span className="chip">{KIND[t.kind]}: {WHY[t.msgs.findLast(m => m.why)?.why]}</span>{same.length > 0 && <span className="chip" style={{ color: 'var(--red)' }}>+{same.length} بلّغوا عنه</span>}</span></button>
    {on && <div className="col" style={{ paddingTop: 12 }}><Msgs t={t} me />{t.kind !== 'support' && <Thing t={t} app={app} />}
      <form className="col" onSubmit={e => { e.preventDefault(); if (text.trim() && !busy) reply(text); }}><div className="row wrap" style={{ gap: 8 }}>{QUICK[t.kind === 'support' ? 'support' : 'report'].map(x => <button type="button" key={x} className="tag" onClick={() => setText(x)}>{x}</button>)}</div>
        <textarea value={text} onChange={e => setText(e.target.value)} maxLength={1000} rows={3} placeholder={`ردك على ${t.u}`} aria-label="الرد" />
        {same.length > 0 && <label className="row" style={{ minHeight: 44, cursor: 'var(--cur-on, pointer)' }}><input type="checkbox" checked={every} onChange={e => setEvery(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--pri)' }} />{same.length === 1 ? 'والطالب التاني اللي بلّغ عن نفس الحاجة' : `و${same.length} طلاب كمان بلّغوا عن نفس الحاجة`}</label>}
        {early && <p className="mut">{who.length > 1 ? 'فيهم حد' : 'الطالب ده'} لسه ماحلش السؤال، فبلاش تكتب الإجابة في الرد.</p>}
        <div className="row wrap"><button className="btn" disabled={busy || !text.trim()}>ابعت الرد</button>{t.state === 'wait' && <button type="button" disabled={busy} onClick={() => reply('')} style={link}>اقفله من غير رد</button>}</div></form></div>}</div>;
}

export function Inbox({ app }) {
  const [l, setL] = useState(null), [bad, setBad] = useState(false), [f, setF] = useKept('inbox.f', 'wait'), [n, setN] = useState(30), box = useRef(null), jump = useRef(app.want === 'inbox');
  const load = () => rpc('admin_tickets').then(x => { setL(x); setBad(false); }).catch(() => setBad(true));
  useEffect(() => { load(); const i = setInterval(() => !document.hidden && load(), 30000); return () => clearInterval(i); }, []);
  useEffect(() => { if (l && jump.current) { jump.current = false; box.current?.scrollIntoView({ block: 'start' }); } }, [l]);
  const of = k => (l || []).filter(t => k === 'done' ? t.state === 'done' : t.state === 'wait' && (k === 'wait' || (t.kind === 'support') === (k === 'support'))), rows = of(f);
  return <section className="card col" ref={box} style={{ scrollMarginTop: 12 }}><div><h2>البلاغات والرسايل</h2><p className="mut">دوس على أي واحد تشوف السؤال بإجابته وترد. ردك بيوصل للطالب في الجرس.</p></div>
    <Seg v={f} set={k => { setF(k); setN(30); }} items={[['wait', `مستنية ردك (${of('wait').length})`], ['report', `بلاغات (${of('report').length})`], ['support', `رسايل (${of('support').length})`], ['done', 'خلصت']]} />
    {!l ? <p className="mut">{bad ? 'النت فصل. هنجرّب تاني لوحدنا.' : 'ثواني...'}</p> : rows.length ? <div>{rows.slice(0, n).map(t => <Ticket key={t.id} t={t} all={l} app={app} load={load} />)}{rows.length > n && <button onClick={() => setN(n + 30)} style={link}>اعرض كمان</button>}</div> : <p className="mut">{f === 'done' ? 'لسه مفيش حاجة خلصت.' : 'مفيش حاجة مستنية.'}</p>}</section>;
}

export function Ratings() {
  const [v, setV] = useState(null), [n, setN] = useState(10); useEffect(() => { rpc('admin_feedback').then(setV).catch(() => {}); }, []);
  if (!v) return null; const max = Math.max(1, ...v.stars);
  return <section className="card col"><div><h2>تقييم الموقع</h2><p className="mut">بيظهر للأدمن بس. المتوسط من تقييمات الطلاب.</p></div>
    {!v.list.length ? <p className="mut">لسه محدش قيّم.</p> : <>{v.n > 0 && <div className="row wrap" style={{ gap: '20px 40px', alignItems: 'flex-start' }}><div><strong style={{ fontSize: 40, lineHeight: 1.2 }}>{v.avg}</strong><div className="mut">من 5، {v.n === 1 ? 'تقييم واحد' : v.n === 2 ? 'تقييمين' : `${num(v.n)} ${v.n < 11 ? 'تقييمات' : 'تقييم'}`}</div></div>
      <div style={{ flex: '1 1 220px' }}>{[5, 4, 3, 2, 1].map(i => <div key={i} className="row" style={{ gap: 8 }}><span style={{ width: 74, fontSize: 14 }}>{STARS[i]}</span><span className="meter" style={{ flex: 1 }}><i style={{ '--p': 100 * v.stars[i - 1] / max }} /></span><span className="en" style={{ width: 28, fontSize: 14 }}>{v.stars[i - 1]}</span></div>)}</div>
      {v.tags.length > 0 && <div style={{ flex: '1 1 260px' }}><h3>أكتر حاجات اختاروها</h3><div className="row wrap" style={{ gap: 8, paddingTop: 8 }}>{v.tags.map(([k, c]) => <span key={k} className="chip">{k.startsWith('l_') ? 'عاجبهم ' : ''}{TAG[k] || k} <span className="en">{c}</span></span>)}</div></div>}</div>}
      <div>{v.list.slice(0, n).map(x => <div key={x.u} className="line"><div className="row wrap" style={{ gap: 10 }}><bdi className="en" style={{ fontWeight: 600 }}>{x.u}</bdi><Owner u={x.u} />{x.admin && <span className="chip">أدمن</span>}<span className="row" style={{ gap: 0 }} role="img" aria-label={`${x.stars} من 5`}>{[1, 2, 3, 4, 5].map(i => <Star key={i} on={i <= x.stars} s={18} />)}</span><span className="mut">{when(x.at)}</span></div>{x.body && <span className="say">{x.body}</span>}</div>)}{v.list.length > n && <button onClick={() => setN(n + 30)} style={link}>اعرض كمان</button>}</div></>}</section>;
}
