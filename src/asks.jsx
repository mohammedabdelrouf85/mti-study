import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { fmt } from './format.js';
import { server, local } from './pics.js';
import { useKept, keep } from './spot.js';
import { FLAGS, REFUSED, adminWhy } from './review.js';
import { at, SUBJECTS } from './pages.jsx';
import { onlyEssay } from './only.js';
import { Avatar, Html, Icon, Seg, Wait, ago, failText, num, Owner } from './ui.jsx';

// A student asks another one, or a friend, about a subject. One question gets one answer: this is not a chat.
// The server reviews both texts before the other student sees them (app.ask_check), and nothing of this page shows in focus mode.
const ASK = 300, ANSWER = 500, link = { minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }, red = { ...link, color: 'var(--red)' };
const kind = r => r === 'sad' || r === 'care', nameOf = k => SUBJECTS.find(s => s[4] === k)?.[0] || k, long = s => [...s.trim()].length;
const when = t => { const s = (Date.now() - new Date(t)) / 1000; return s < 120 ? 'دلوقتي' : ago(s); };
const Name = ({ u }) => <><bdi style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{u}</bdi><Owner u={u} /></>;
const Said = ({ r, ok }) => <div role="status">{r && (r.state === 'ok' ? <p style={{ color: 'var(--ok)', fontWeight: 600 }}>{ok}</p> : r.state === 'wait' ? <p className="saybox">الأدمن هيراجعه الأول، وهيوصل أول ما يوافق عليه.</p> : <p className={`saybox ${kind(r.reason) ? 'kind' : 'no'}`}>{!kind(r.reason) && <strong>ماتبعتش. </strong>}{REFUSED[r.reason]}</p>)}</div>;
const Count = ({ n, max }) => <span className="mut" style={n > max ? { color: 'var(--red)' } : undefined}><span className="en">{n} / {max}</span></span>;

// the question of the site that it is about, without its answer
function About({ q, go }) {
  return <div className="thing col" style={{ gap: 8 }}><div className="row sp wrap" style={{ gap: 8 }}><span className="mut">{q.tf ? 'عن السؤال ده (صح وغلط)' : 'عن السؤال ده'}</span>{go && <button style={link} onClick={go}>افتحه في المادة</button>}</div>
    <Html className="q" lang="en" style={{ fontSize: 16 }} h={fmt(q.q, 1)} />{q.code && <pre className="code">{q.code}</pre>}
    {!q.tf && <div dir="ltr" className="col" style={{ gap: 4, textAlign: 'left' }}>{q.o.map((o, i) => <div key={i} className="row" style={{ gap: 8, alignItems: 'baseline' }}><strong>{'ABCD'[i]}</strong><Html as="span" h={fmt(o, 1)} /></div>)}</div>}</div>;
}

function Ask({ app, v, load }) {
  const { me, ask, act, people } = app, subs = SUBJECTS.filter(s => me.subs[s[4]]), first = ask.s || app.sub || (subs.find(s => at(s[1]) > Date.now()) || subs[0])?.[4];
  const [who, setWho] = useKept('asks.who', ask.u || ''), [sub, setSub] = useKept('asks.sub', first), [text, setText] = useKept('asks.text', ''), [q, setQ] = useKept('asks.q', ask.q || null), [busy, setBusy] = useState(false), [said, setSaid] = useState(null);
  const n = long(text), none = v.left === 0 && !me.admin, pals = v.pals.map(local), near = people.list.map(p => p.u).filter(u => u !== me.username && !pals.includes(u) && !v.blocks.map(local).includes(u)).slice(0, 8);
  const send = e => { e.preventDefault(); if (busy || none || !n || n > ASK || !who.trim()) return; setSaid(null); act(async () => { const r = await rpc('ask_send', { p_name: server(who.trim()), p_subject: sub, p_body: text, p_q: q?.id || null }); setSaid(r); if (r.state !== 'no') { setText(''); setQ(null); } await load(); }, setBusy); };
  const chips = (l, label) => l.length > 0 && <div className="row wrap" style={{ gap: 8 }} role="group" aria-label={label}><span className="mut">{label}:</span>{l.map(u => <button type="button" key={u} className="tag row" aria-pressed={who === u} onClick={() => { setWho(u); setSaid(null); }} style={{ gap: 8 }}><Avatar u={u} s={26} /><bdi>{u}</bdi><Owner u={u} small /></button>)}</div>;
  return <section className="card col"><div><h2>اسأل زميلك</h2><p className="mut">عن المذاكرة بس. كل سؤال وإجابة بيتراجعوا قبل ما يوصلوا، والأدمن يقدر يشوفهم. ممنوع التعارف والأرقام واللينكات.</p></div>
    <form className="col" onSubmit={send}>
      <label className="col" style={{ gap: 6 }}><span>هتسأل مين؟ (اسمه على الموقع)</span><input type="text" className="en" value={who} onChange={e => { setWho(e.target.value); setSaid(null); }} autoComplete="off" autoCapitalize="none" spellCheck="false" maxLength={30} placeholder="nour" /></label>
      {chips(pals, 'أصحابك')}{chips(near, 'كانوا هنا قريب')}
      {q ? <div className="col" style={{ gap: 6 }}><About q={q} /><button type="button" style={{ ...link, alignSelf: 'flex-start' }} onClick={() => setQ(null)}>شيل السؤال ده</button></div>
        : <label className="col" style={{ gap: 6 }}><span>المادة</span><select value={sub} onChange={e => setSub(e.target.value)}>{subs.map(s => <option key={s[4]} value={s[4]}>{s[0]}</option>)}</select></label>}
      <label className="col" style={{ gap: 6 }}><span>سؤالك</span><textarea dir="auto" rows={3} value={text} disabled={none} onChange={e => { setText(e.target.value); setSaid(null); }} placeholder="إيه الحتة اللي مش فاهمها؟" /></label>
      <div className="row sp wrap" style={{ gap: 10 }}><span className="mut"><Count n={n} max={ASK} />{!me.admin && <> · {v.left ? `فاضلك النهارده: ${v.left}` : 'خلصت أسئلة النهارده. ارجع بكرة.'}</>}</span><button className="btn" disabled={busy || none || !n || n > ASK || !who.trim()}>{busy ? 'بيتراجع...' : 'ابعت السؤال'}</button></div>
      <Said r={said} ok="السؤال اتبعت. هيوصلك إشعار أول ما يجاوب." /></form></section>;
}

// report and block, on what came from the other student
function Guard({ x, app, load, setBusy, busy }) {
  const [on, setOn] = useState(''), run = f => app.act(async () => { try { await f(); } finally { await load(); app.refresh(); } }, setBusy);
  return <><div className="row wrap" style={{ gap: '0 18px' }}><button className="flag" style={{ marginInlineStart: 0 }} aria-expanded={on === 'flag'} onClick={() => setOn(on === 'flag' ? '' : 'flag')}><Icon n="flag" s={16} />بلّغ</button><button className="flag" style={{ marginInlineStart: 0 }} aria-expanded={on === 'block'} onClick={() => setOn(on === 'block' ? '' : 'block')}><Icon n="lock" s={16} />امنعه يسألني</button></div>
    {on === 'flag' && <div className="col" style={{ gap: 8 }}><p className="mut">إيه المشكلة؟ البلاغ بيوصل للأدمن بس، والكلام هيتشال من عندك.</p><div className="row wrap" style={{ gap: 8 }}>{FLAGS.map(([k, n]) => <button key={k} className="tag" disabled={busy} onClick={() => run(() => rpc('ask_report', { p_id: x.id, p_why: k }))}>{n}</button>)}</div></div>}
    {on === 'block' && <div className="row wrap" style={{ gap: 16 }}><span>مش هتقدروا تسألوا بعض تاني، ومش هيعرف إنك منعته.</span><button style={red} disabled={busy} onClick={() => run(() => rpc('ask_block', { p_name: x.u, p_on: true }))}>امنعه</button><button style={link} onClick={() => setOn('')}>إلغاء</button></div>}</>;
}
const Head = ({ x, app, children }) => <div className="row wrap" style={{ gap: 10 }}><button className="row" onClick={() => app.see(local(x.u))} style={{ gap: 10, flex: '1 1 200px', minHeight: 44 }}><Avatar u={local(x.u)} s={38} /><span>{children}<span className="mut" style={{ display: 'block' }}><span className="en">{nameOf(x.s)}</span> · {when(x.at)}</span></span></button></div>;
const opener = (app, x) => x.q && app.me.subs[x.s] && !onlyEssay(x.s) && (() => app.open(x.s, x.q.tf ? 'tf' : 'mcq', '', x.q.id));

function Got({ x, app, load }) {
  const [text, setText] = useKept(`asks.a.${x.id}`, ''), [busy, setBusy] = useState(false), [said, setSaid] = useState(null), [sure, setSure] = useState(false), n = long(text), waits = x.a?.state === 'wait';
  const send = e => { e.preventDefault(); if (busy || !n || n > ANSWER) return; setSaid(null); app.act(async () => { let r; try { r = await rpc('ask_answer', { p_id: x.id, p_body: text }); } catch (e) { if (e.message === 'ask_gone') await load(); throw e; } setSaid(r); if (r.state !== 'no') { keep(`asks.a.${x.id}`, ''); setText(''); await load(r.state === 'ok'); app.refresh(); } }, setBusy); };
  const pass = () => sure ? app.act(async () => { try { await rpc('ask_pass', { p_id: x.id }); } finally { await load(); app.refresh(); } }, setBusy) : setSure(true);
  return <article className="card col" style={{ gap: 12 }}><Head x={x} app={app}><Name u={local(x.u)} /> بيسألك</Head>
    <p dir="auto" className="postb" style={{ margin: 0 }}>{x.b}</p>{x.q && <About q={x.q} go={opener(app, x)} />}
    {waits ? <div className="saybox"><p>إجابتك مستنية مراجعة الأدمن:</p><p dir="auto" className="postb" style={{ margin: 0, fontSize: 16 }}>{x.a.b}</p></div> : <form className="col" style={{ gap: 10 }} onSubmit={send}><textarea dir="auto" rows={3} value={text} onChange={e => { setText(e.target.value); setSaid(null); }} placeholder="اشرحها له بطريقتك" aria-label="إجابتك" />
      <div className="row sp wrap" style={{ gap: 10 }}><Count n={n} max={ANSWER} /><div className="row wrap"><button type="button" style={link} disabled={busy} onClick={pass}>{sure ? 'متأكد؟ مش هتجاوب' : 'مش هعرف أجاوب'}</button><button className="btn" disabled={busy || !n || n > ANSWER}>{busy ? 'بيتراجع...' : 'ابعت الإجابة'}</button></div></div></form>}
    <Said r={said} ok="إجابتك وصلت." /><Guard x={x} app={app} load={load} busy={busy} setBusy={setBusy} /></article>;
}

// one that is over, or that waits for the other student
function Old({ x, app, load }) {
  const [busy, setBusy] = useState(false), [sure, setSure] = useState(false), run = f => app.act(async () => { try { await f(); } finally { setSure(false); await load(); app.refresh(); } }, setBusy);
  const again = () => { app.askTo({ s: x.s, q: x.q }); keep('asks.text', x.b); };
  return <article className="line col" style={{ gap: 10 }}><Head x={x} app={app}>{x.mine ? <>سألت <Name u={local(x.u)} /></> : <><Name u={local(x.u)} /> سألك</>}</Head>
    <p dir="auto" className="postb" style={{ margin: 0, fontSize: 16 }}>{x.b}</p>{x.q && <About q={x.q} go={opener(app, x)} />}
    {x.state === 'done' && x.a ? <div className="saybox"><span className="mut">{x.mine ? 'إجابته' : 'إجابتك'} · {when(x.a.at)}</span><p dir="auto" className="postb" style={{ margin: 0 }}>{x.a.b}</p></div>
      : <p className="mut">{x.state === 'review' ? 'مستني مراجعة الأدمن قبل ما يوصل.' : x.state === 'pass' ? 'مش هيقدر يجاوب على ده. اسأل حد تاني.' : 'وصله، ومستني إجابته.'}</p>}
    <div className="row wrap" style={{ gap: '0 18px' }}>{x.state === 'done' && (x.mine ? x.helped ? <span className="chip"><Icon n="check" s={15} />قلتله إنها فادتك</span> : <button className="tag" disabled={busy} onClick={() => run(() => rpc('ask_helped', { p_id: x.id }))}>فادتني، شكرًا</button> : x.helped && <span className="chip"><Icon n="check" s={15} />إجابتك فادته</span>)}
      {x.mine && x.state === 'pass' && <button style={link} onClick={again}>اسأل حد تاني</button>}
      <button style={red} disabled={busy} onClick={() => sure ? run(() => rpc('ask_delete', { p_id: x.id })) : setSure(true)}>{sure ? 'متأكد؟ امسح' : x.mine ? 'امسح السؤال' : 'امسح إجابتي'}</button></div>
    {x.state === 'done' && <Guard x={x} app={app} load={load} busy={busy} setBusy={setBusy} />}</article>;
}

export function Asks({ app }) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), [tab, setTab] = useKept('asks.tab', 'mine'), [busy, setBusy] = useState(false), [note, setNote] = useState(''), hidden = app.focus;
  const load = sent => { if (sent === true) setNote('إجابتك وصلت.'); return rpc('asks').then(x => { setV(x); setBad(''); }).catch(e => setBad(failText(e))); };
  useEffect(() => { if (hidden) return; load(); const i = setInterval(() => !document.hidden && load(), 30000); return () => clearInterval(i); }, [hidden, app.me.bell?.last?.id]);
  useEffect(() => { if (note) { const t = setTimeout(() => setNote(''), 6000); return () => clearTimeout(t); } }, [note]);
  if (hidden) return <section className="card col" role="status"><h2>الأسئلة مستخبية دلوقتي</h2><p>فوكس مود شغال. هترجع أول ما وقت المذاكرة يخلص.</p></section>;
  if (!v) return <Wait bad={bad} again={load} />;
  const set = f => app.act(async () => { await f(); await load(); }, setBusy), list = v[tab];
  return <div className="posts">
    {note && <p role="status" className="saybox" style={{ borderColor: 'var(--ok)' }}>{note}</p>}
    {v.got.length > 0 && <><h2>{v.got.length === 1 ? 'سؤال مستني إجابتك' : 'أسئلة مستنية إجابتك'}</h2>{v.got.map(x => <Got key={x.id} x={x} app={app} load={load} />)}</>}
    <Ask app={app} v={v} load={load} />
    <section className="card col"><Seg v={tab} set={setTab} items={[['mine', `سألتهم (${num(v.mine.length)})`], ['old', `جاوبت عليهم (${num(v.old.length)})`]]} />
      <div>{list.map(x => <Old key={x.id} x={x} app={app} load={load} />)}{!list.length && <p className="mut" style={{ padding: '8px 0' }}>{tab === 'mine' ? 'لسه ماسألتش حد.' : 'لسه ماجاوبتش على حد.'}</p>}</div></section>
    <section className="card col"><h2>مين يقدر يسألك؟</h2><Seg wrap v={v.who} set={w => w !== v.who && !busy && set(() => rpc('ask_open_to', { p_who: w }))} items={[['all', 'كل الطلاب'], ['friends', 'أصحابي بس'], ['off', 'محدش']]} />
      <p className="mut">لو قفلتها، الأسئلة اللي وصلتك قبل كده بتفضل عندك.</p>
      {v.blocks.length > 0 && <div><h3>منعتهم يسألوك</h3>{v.blocks.map(u => <div key={u} className="row line sp"><span className="row" style={{ minWidth: 0 }}><Avatar u={local(u)} s={32} /><Name u={local(u)} /></span><button style={link} disabled={busy} onClick={() => set(() => rpc('ask_block', { p_name: u, p_on: false }))}>اسمحله تاني</button></div>)}</div>}</section>
  </div>;
}

// ---------- the admin ----------
export function AdminAsks({ app }) {
  const [l, setL] = useState(null), [bad, setBad] = useState(''), [f, setF] = useKept('admin.asks', 'wait'), [busy, setBusy] = useState(false), [sure, setSure] = useState(0);
  const load = () => rpc('admin_asks').then(x => { setL(x); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); const i = setInterval(() => !document.hidden && load(), 30000); return () => clearInterval(i); }, [app.me.bell?.last?.id]);
  if (!l) return <Wait bad={bad} again={load} />;
  const sets = { wait: l.filter(x => x.state === 'wait'), told: l.filter(x => x.flag), no: l.filter(x => x.state === 'no'), ok: l.filter(x => x.state === 'ok' && !x.flag) }, list = sets[f] || [];
  const put = (id, to) => to === 'gone' && sure !== id ? setSure(id) : app.act(async () => { try { await rpc('admin_ask', { p_id: id, p_do: to }); } finally { setSure(0); await load(); } }, setBusy);
  return <section className="card col"><div><h2>أسئلة الطلاب لبعض</h2><p className="mut">الفلتر بيوصّل الواضح ويرفض المخالف، واللي مش متأكد منه بيستناك هنا ومحدش من الطلاب شافه. المرفوض بيتمسح بعد 30 يوم.</p></div>
    <Seg wrap v={f} set={setF} items={[['wait', `مستني (${num(sets.wait.length)})`], ['told', `عليه بلاغات (${num(sets.told.length)})`], ['no', `اترفض (${num(sets.no.length)})`], ['ok', `آخر اللي وصل (${num(sets.ok.length)})`]]} />
    {!list.length && <p className="mut" style={{ padding: '12px 0' }}>مفيش حاجة هنا.</p>}
    {list.map(x => <div key={x.id} className="line col" style={{ gap: 8 }}><div className="row sp wrap" style={{ gap: '2px 14px' }}><span><strong className="en">{x.u}</strong><Owner u={x.u} /> {x.answer ? 'جاوب' : 'سأل'} <strong className="en">{x.to}</strong><Owner u={x.to} /> <span className="mut">· <span className="en">{nameOf(x.s)}</span> · {when(x.at)}</span></span>{(x.flag || x.reason) && <span className="chip" style={{ whiteSpace: 'normal', ...(kind(x.reason) && { color: 'var(--red)' }) }}>{adminWhy(x.flag || x.reason)}</span>}</div>
      {x.q && <Html className="mut" lang="en" style={{ direction: 'ltr', textAlign: 'left' }} h={fmt(x.q, 1)} />}{x.on != null && <p className="mut" dir="auto" style={{ overflowWrap: 'anywhere' }}>السؤال: {x.on}</p>}
      <p dir="auto" className="postb" style={{ margin: 0 }}>{x.b}</p>{x.hit && <p className="mut">الكلمة: <bdi>{x.hit}</bdi></p>}
      <div className="row wrap">{!kind(x.reason) && (x.state !== 'ok' || x.flag) && <button className="btn" disabled={busy} onClick={() => put(x.id, 'ok')}>{x.state === 'ok' ? 'سيبه' : 'وصّله'}</button>}{x.state === 'wait' && <button className="btn gh" disabled={busy} onClick={() => put(x.id, 'no')}>ارفض</button>}<button style={red} disabled={busy} onClick={() => put(x.id, 'gone')}>{sure === x.id ? 'متأكد؟ امسح' : 'امسح'}</button></div></div>)}</section>;
}
