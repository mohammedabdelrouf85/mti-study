import { useEffect, useState } from 'react';
import { noMcq } from './only.js';
import { rpc } from './api.js';
import { server, local } from './pics.js';
import { Icon, Avatar, Seg, Wait, num, pts, dur, FAIL, failText, Owner } from './ui.jsx';
import { SUBJECTS, at } from './pages.jsx';

// Friends: requests, the full ranking of the student's own circle, what is left to pass the next one, and the notes friends shared.
// No messages between students. In focus mode the requests are not on the page (app.focus), like everything else that calls for attention.
const link = { minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }, red = { ...link, color: 'var(--red)' };
const nameOf = k => SUBJECTS.find(s => s[4] === k)?.[0] || k, Name = ({ u }) => <><bdi style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{u}</bdi><Owner u={u} /></>;
const MEDAL = ['🥇', '🥈', '🥉'], some = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : `${num(n)} ${n < 11 ? few : many}`;
const send = (name, u, x) => rpc(name, { p_name: server(u), ...x });

// one badge for each student, from what everyone can see already: the place on the site, or their strongest subject
function Badge({ b }) {
  const s = b?.s && <bdi className="en">{nameOf(b.s)}</bdi>;
  return <span className="chip" style={{ whiteSpace: 'normal', textAlign: 'start', border: '1px solid var(--line)' }}>{!b ? 'لسه بيبدأ' : b.k === 'site' ? <>{MEDAL[b.n - 1] || <Icon n="cup" s={15} />}{`رقم ${b.n} على الموقع`}</> : b.k === 'top' ? <><Icon n="bolt" s={15} /><span>الأول بينكم في {s}</span></> : <><Icon n="book" s={15} /><span>أقوى مادة: {s}</span></>}</span>;
}

// how many points are missing, and ways to earn them that are really on the site for this student
function Up({ app, v, span }) {
  const next = SUBJECTS.find(s => at(s[1]) > Date.now() && app.me.subs[s[4]]), mine = v.rows.find(r => r.me), up = v.up, second = v.rows[1], k = v.subject;
  if (!v.rows.some(r => r.pts > 0)) return <p>لسه محدش فيكم جمع نقط في الفترة دي. أول واحد يذاكر هيبقى الأول.</p>;
  if (!up) return <p>انت الأول بين أصحابك. أقرب واحد ليك <Name u={second.u} />، والفرق بينكم {pts(mine.pts - second.pts)}. كمّل عشان تفضل فوق.</p>;
  const left = Math.max(1, Math.ceil((at(SUBJECTS.filter(s => app.me.subs[s[4]]).reduce((a, s) => at(s[1]) > at(a) ? s[1] : a, '2000-01-01')) - Date.now()) / 864e5)), w = up.ways, due = Object.entries(app.me.subs).filter(([s, x]) => x.due > 0 && !noMcq(s)).sort((a, b) => b[1].due - a[1].due)[0];
  const ways = [w.mcq && !noMcq(k) && ['list', `حل ${some(w.mcq, 'سؤال MCQ واحد جديد', 'سؤالين MCQ جداد', 'أسئلة MCQ جديدة', 'سؤال MCQ جديد')}، صح من أول مرة`, 'mcq'], w.card && ['cards', `احفظ ${some(w.card, '', '', 'كروت جديدة', 'كارت جديد')}، وعدّي الكويز بتاعهم`, 'flash'], w.secs && ['clock', `ذاكر ${dur(w.secs)} وانت بتحل أو بتقلب كروت`, 'subject']].filter(Boolean);
  return <><p>عشان تعدّي <Name u={up.u} /> محتاج <strong>{pts(up.gap)}</strong>.{mine.r > 2 && <> وعشان تبقى الأول محتاج <strong>{pts(up.first)}</strong>{span === 'all' && next && up.first > left * 10 && <>، يعني حوالي {pts(Math.ceil(up.first / left))} كل يوم لحد آخر امتحان</>}.</>}</p>
    {ways.length > 0 && <div><p className="mut">{up.goal < up.gap ? `الفرق كبير، فخده على خطوات. أي طريقة من دول لوحدها تجيبلك أول ${pts(up.goal)}` : 'أي طريقة من دول لوحدها تكفي'}، في <span className="en">{nameOf(k)}</span>:</p>
      {ways.map(([ic, t, to]) => <button key={to} className="row line" onClick={() => app.open(k, to)} style={{ width: '100%', gap: 12, minHeight: 52, textAlign: 'start' }}><span style={{ color: 'var(--pri)', display: 'flex' }}><Icon n={ic} s={22} /></span><span style={{ flex: 1 }}>{t}</span><strong style={{ textDecoration: 'underline', textUnderlineOffset: 5 }}>يلا</strong></button>)}</div>}
    {due && <p>وعندك {some(due[1].due, 'سؤال واحد رجعلك', 'سؤالين رجعولك', 'أسئلة رجعولك', 'سؤال رجعلك')} في <span className="en">{nameOf(due[0])}</span>، ونقطهم زيادة. <button style={link} onClick={() => app.open(due[0])}>افتح المادة</button></p>}
    <p className="mut">الأرقام دي دلوقتي، وأصحابك كمان بيذاكروا.</p></>;
}

// what the search found: my friends at once from the list that is here already, with their place, then other students from the server.
// By the name on the site only. The server keeps phones and emails out of it
function Found({ app, v, word, busy, ask, yes }) {
  const [r, setR] = useState(null), [bad, setBad] = useState(''), [again, setAgain] = useState(0), low = word.toLowerCase(), pals = v.rows.filter(x => !x.me && x.u.toLowerCase().includes(low));
  useEffect(() => { let on = true; setBad(''); const t = setTimeout(() => rpc('friend_search', { p_q: server(word) }).then(x => on && setR(x)).catch(e => on && setBad(failText(e))), 300); return () => { on = false; clearTimeout(t); }; }, [low, v, again]);
  const more = (r || []).filter(x => x.s !== 'yes' && x.u.toLowerCase().includes(low));
  const row = (x, side) => <li key={x.u} className="row line sp wrap" style={{ gap: 10 }}><button className="row" onClick={() => app.see(x.u)} style={{ minHeight: 44, minWidth: 0, flex: '1 1 150px', textAlign: 'start' }}><Avatar u={x.u} /><Name u={x.u} /></button>{side}</li>;
  return <div aria-live="polite"><ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
    {pals.map(x => row(x, <span className="chip"><Icon n="user" s={15} />{`صاحبك، رقم ${x.r} بينكم`}</span>))}
    {more.map(x => row(x, x.s === 'got' && !app.focus ? <button className="btn" disabled={busy} onClick={() => yes(x.u)}>وافق على طلبه</button> : x.s === 'sent' ? <span className="chip"><Icon n="clock" s={15} />الطلب اتبعت</span> : x.s === 'no' ? <span className="mut">طلبك اللي فات ماتقبلش</span> : <button className="btn gh" disabled={busy} onClick={() => ask(x.u)}><Icon n="user" />ضيفه</button>))}</ul>
    {bad ? <div className="row wrap"><p className="err" role="alert">{bad}</p><button style={link} onClick={() => setAgain(again + 1)}>جرّب تاني</button></div> : !r ? <p className="mut">بندوّر...</p> : !pals.length && !more.length ? <p>مفيش طالب بالاسم ده. اتأكد من اسمه على الموقع.</p> : null}</div>;
}

// the challenges that the number on the tab counts: the ones this student has not finished, each with its way out of the count.
// The other one can refuse until they start, and the sender can take it back until either of them starts
function Waiting({ app }) {
  const { me, act, fight, refresh } = app, [list, setList] = useState(null), [bad, setBad] = useState(''), [busy, setBusy] = useState(false), [sure, setSure] = useState('');
  const load = () => rpc('duels').then(x => { setList(x.open.filter(d => d.u && !d.me?.done)); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); }, [me.duels]);
  const drop = d => sure !== d.id ? setSure(d.id) : act(async () => { try { await rpc('duel_drop', { p_id: d.id }); } finally { setSure(''); await load(); refresh(); } }, setBusy);
  if (list && !list.length) return null;
  return <section className="card" style={{ borderColor: 'var(--pri)' }}><h2>تحديات مستنية لعبك</h2>
    {!list ? <Wait bad={bad} again={load} n={1} /> : list.map(d => <div key={d.id} className="row line sp wrap" style={{ gap: 10 }}><div className="row" style={{ minWidth: 0, flex: '1 1 200px' }}><Avatar u={d.u} /><div style={{ minWidth: 0 }}><div>{d.mine ? <>تحديت <Name u={d.u} /></> : <><Name u={d.u} /> بيتحداك</>}</div><span className="mut" style={{ display: 'block' }}><span className="en">{nameOf(d.s)}</span></span><span className="mut">{d.them?.done ? 'خلص ومستنيك' : `فاضل ${dur(Math.max(60, d.left))}`}</span></div></div>
      <div className="row">{!d.me && !(d.mine && d.them) && <button disabled={busy} onClick={() => drop(d)} style={red}>{sure === d.id ? 'متأكد؟' : d.mine ? 'الغيه' : 'ارفض'}</button>}<button className="btn" disabled={busy} onClick={() => fight(d)}>{d.me ? 'كمّل' : 'العب'}</button></div></div>)}</section>;
}

export function Friends({ app }) {
  const { me, act, people, focus } = app, [v, setV] = useState(null), [bad, setBad] = useState(''), [span, setSpan] = useState('week'), [who, setWho] = useState(''), [busy, setBusy] = useState(false), [said, setSaid] = useState(''), [edit, setEdit] = useState(false), [sure, setSure] = useState('');
  const subs = SUBJECTS.filter(s => me.subs[s[4]]), subject = (subs.find(s => at(s[1]) > Date.now()) || subs.at(-1))?.[4] || null;
  const load = () => rpc('friends', { p_span: span, p_subject: subject }).then(x => { setBad(''); setV({ ...x, span, subject }); }).catch(e => setBad(failText(e)));
  useEffect(() => { let on = true; const get = () => rpc('friends', { p_span: span, p_subject: subject }).then(x => on && (setBad(''), setV({ ...x, span, subject }))).catch(e => on && setBad(failText(e))); get(); const i = setInterval(() => !document.hidden && get(), 60000); return () => { on = false; clearInterval(i); }; }, [span, me.friend_asks]);
  const run = f => act(async () => { setSaid(''); try { await f(); } finally { setSure(''); await load(); app.refresh(); } }, setBusy);
  const ask = u => run(async () => { const s = await send('friend_ask', u); setWho(''); setSaid(s === 'yes' ? `بقيت انت و\u2068${u}\u2069 أصحاب.` : `الطلب اتبعت لـ \u2068${u}\u2069. أول ما يوافق هتبقوا أصحاب.`); });
  const drop = u => sure !== u ? setSure(u) : run(() => send('friend_drop', u));
  if (!v) return <Wait bad={bad} again={load} />;
  const taken = new Set([...v.rows, ...v.got, ...v.sent].map(x => x.u)), near = focus ? [] : people.list.filter(p => !taken.has(p.u) && p.u !== me.username).slice(0, 10), alone = v.rows.length === 1, mine = v.rows.find(r => r.me), word = who.trim();
  return <>
    {!focus && me.duels > 0 && <Waiting app={app} />}
    <div className="kinds">{[['bolt', 'تحدي اتنين', me.duels > 0 && !focus ? `${some(me.duels, 'تحدي واحد مستنيك', 'تحديين مستنيينك', 'تحديات مستنياك', 'تحدي مستنيك')}` : 'نفس الأسئلة، والأسرع يكسب.', () => app.dare()], ['cup', 'تحديات المذاكرة', 'ساعات مذاكرة كل يوم، ونقط زيادة.', () => app.go('challenges')]].map(([ic, t, d, f]) => <button key={ic} className="card row cover" onClick={f} style={{ gap: 14, textAlign: 'start' }}><span style={{ color: 'var(--pri)', display: 'flex' }}><Icon n={ic} s={30} /></span><span style={{ flex: 1 }}><strong style={{ display: 'block', fontSize: 18, fontWeight: 600 }}>{t}</strong><span className="mut">{d}</span></span></button>)}</div>
    {!focus && v.got.length > 0 && <section className="card"><h2>طلبات مستنية ردك</h2><p className="mut">لو رفضت، اللي بعت مش هيوصله إشعار ومش هيقدر يبعتلك تاني.</p>{v.got.map(x => <div key={x.u} className="row line sp wrap"><button className="row" onClick={() => app.see(x.u)} style={{ minHeight: 44, minWidth: 0, flex: '1 1 160px' }}><Avatar u={x.u} /><Name u={x.u} /></button><div className="row"><button className="btn" disabled={busy} onClick={() => run(() => send('friend_answer', x.u, { p_ok: true }))}>وافق</button><button className="btn gh" disabled={busy} onClick={() => run(() => send('friend_answer', x.u, { p_ok: false }))}>ارفض</button></div></div>)}</section>}

    <section className="card col" style={{ gap: 12 }}><div><h2>دوّر على صاحبك</h2><p className="mut">اكتب اسمه على الموقع. لو لسه مش صاحبك ابعتله طلب، ومش هتبقوا أصحاب غير لما يوافق.</p></div>
      <div className="row" style={{ position: 'relative' }}><span aria-hidden="true" style={{ position: 'absolute', insetInlineStart: 14, display: 'flex', color: 'var(--mut)' }}><Icon n="search" s={20} /></span><input type="text" enterKeyHint="search" aria-label="دوّر على صاحبك بالاسم" placeholder="nour" value={who} onChange={e => { setWho(e.target.value); setSaid(''); }} autoComplete="off" autoCapitalize="none" spellCheck="false" maxLength={30} style={{ width: '100%', paddingInlineStart: 44 }} /></div>
      {word.length > 1 ? <Found app={app} v={v} word={word} busy={busy} ask={ask} yes={u => run(async () => { await send('friend_answer', u, { p_ok: true }); setWho(''); setSaid(`بقيت انت و\u2068${u}\u2069 أصحاب.`); })} />
        : near.length > 0 && <div className="row wrap" style={{ gap: 8 }} role="group" aria-label="آخر ناس كانوا هنا">{near.map(p => <button type="button" key={p.u} className="tag row" onClick={() => { setWho(p.u); setSaid(''); }} style={{ gap: 8 }}><Avatar u={p.u} s={26} /><bdi>{p.u}</bdi><Owner u={p.u} small /></button>)}</div>}
      {said && <p role="status">{said}</p>}
      {v.sent.length > 0 && <div><h3>طلبات مستني ردها</h3>{v.sent.map(x => <div key={x.u} className="row line sp"><span className="row" style={{ minWidth: 0 }}><Avatar u={x.u} s={32} /><Name u={x.u} /></span><button disabled={busy} onClick={() => drop(x.u)} style={{ ...red, flex: 'none' }}>{sure === x.u ? 'متأكد؟' : 'الغي الطلب'}</button></div>)}</div>}</section>

    <section className="card col" style={{ gap: 14 }}><div className="row sp wrap"><div><h2>ترتيبك بين أصحابك</h2>{!alone && <p className="mut">{`انت رقم ${mine.r} من ${v.rows.length}. محدش غيرك بيشوف القايمة دي.`}</p>}</div>{!alone && <button style={link} aria-pressed={edit} onClick={() => { setEdit(!edit); setSure(''); }}>{edit ? 'خلصت' : 'عدّل القايمة'}</button>}</div>
      {alone ? <p>لسه ماضفتش حد. دوّر عليهم من فوق، وأول ما يوافقوا هتشوف ترتيبكم كله هنا.</p> : <>
        <Seg v={span} set={setSpan} items={[['day', 'النهارده'], ['week', 'الأسبوع'], ['month', 'الشهر'], ['all', 'لحد الامتحانات']]} />
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, opacity: v.span === span ? 1 : .5 }}>{v.rows.map(p => <li key={p.u} className="line" style={p.me ? { background: 'var(--soft)', borderRadius: 10, paddingInline: 10, marginInline: -10 } : undefined}><div className="row" style={{ gap: 12 }}>
          <button className="row" onClick={() => app.see(p.me ? '' : p.u)} style={{ flex: 1, minWidth: 0, gap: 12, textAlign: 'start' }}><span style={{ width: 30, flex: 'none', textAlign: 'center', fontWeight: 700, fontSize: p.r < 4 ? 24 : 17 }}>{p.r < 4 ? <span role="img" aria-label={`رقم ${p.r}`}>{MEDAL[p.r - 1]}</span> : p.r}</span><Avatar u={p.u} />
            <span className="col" style={{ flex: 1, minWidth: 0, gap: 4, alignItems: 'flex-start' }}><span><Name u={p.u} />{p.me && <span className="mut"> (انت)</span>}</span><Badge b={p.b} /></span><strong className="en">{num(p.pts)}</strong></button>
          {!edit && !p.me && <button className="tag row" onClick={() => app.dare(p.u)} aria-label={`اتحدى ${p.u}`} style={{ flex: 'none', gap: 6, minWidth: 44, justifyContent: 'center' }}><Icon n="bolt" s={18} /><span className="dare">اتحداه</span></button>}
          {edit && !p.me && <button disabled={busy} onClick={() => drop(p.u)} style={{ ...red, flex: 'none' }}>{sure === p.u ? 'متأكد؟' : 'شيله'}</button>}</div></li>)}</ol>
        {edit && <p className="mut">اللي هتشيله مش هيوصله إشعار، والنوتات اللي بينكم هتقف من الناحيتين.</p>}</>}
      {bad && <p className="err" role="alert">{bad}</p>}</section>

    {!alone && v.span === span && <section className="card col" style={{ gap: 12 }}><h2>إزاي تبقى الأول</h2><Up app={app} v={v} span={span} /></section>}

    <FriendNotes app={app} all /></>;
}

// the button on the page of another student. s: what is between the two now
export function FriendButton({ app, u, s: first }) {
  const [s, setS] = useState(first), [busy, setBusy] = useState(false), [sure, setSure] = useState(false);
  const run = (f, to) => app.act(async () => { const x = await f(); setS(to === undefined ? x : to); setSure(false); app.refresh(); }, setBusy), drop = () => sure ? run(() => send('friend_drop', u), null) : setSure(true);
  if (s === 'got' && app.focus) return null;
  if (s === 'no') return <p className="mut">طلبك اللي فات ماتقبلش. لو حابب يضيفك، هو اللي يبعتلك.</p>;
  if (s === 'got') return <div className="row wrap"><span>عايز يضيفك لأصحابه.</span><button className="btn" disabled={busy} onClick={() => run(() => send('friend_answer', u, { p_ok: true }), 'yes')}>وافق</button><button className="btn gh" disabled={busy} onClick={() => run(() => send('friend_answer', u, { p_ok: false }), null)}>ارفض</button></div>;
  if (s) return <div className="row wrap" style={{ gap: 16 }}><span className="chip" style={{ fontSize: 15, padding: '6px 14px' }}><Icon n={s === 'yes' ? 'user' : 'clock'} s={17} />{s === 'yes' ? 'صاحبك' : 'الطلب اتبعت'}</span><button disabled={busy} onClick={drop} style={red}>{sure ? 'متأكد؟' : s === 'yes' ? 'شيله من أصحابك' : 'الغي الطلب'}</button></div>;
  return <button className="btn gh" disabled={busy} onClick={() => run(() => send('friend_ask', u))}><Icon n="user" />ضيفه لأصحابك</button>;
}

// what friends shared with me: of one subject, or all of it. On the subject page it shows only when there is something
export function FriendNotes({ app, subject, all }) {
  const [list, setList] = useState(null), [bad, setBad] = useState(''), [more, setMore] = useState(5);
  const load = () => { setBad(''); rpc('friend_notes', { p_subject: subject || null }).then(setList).catch(e => setBad(failText(e))); }; useEffect(load, []);
  if (!all && !list?.length) return null;
  return <section className="card col" style={{ gap: 12 }}><div><h2>نوتات أصحابك</h2><p className="mut">نوتات اختاروا يشاركوها معاك.</p></div>
    {!list ? <Wait bad={bad} again={load} n={2} /> : !list.length ? <p className="mut">لسه محدش شارك معاك حاجة. ولو عايز تشارك نوتة من عندك، افتحها ودوس «شارك مع أصحابك».</p> : <div>{list.slice(0, more).map(n => <Shared key={n.id} n={n} app={app} subject={subject} gone={() => setList(l => l.filter(x => x.id !== n.id))} />)}{list.length > more && <button className="btn gh" onClick={() => setMore(more + 10)} style={{ marginTop: 12 }}>اعرض كمان</button>}</div>}</section>;
}
function Shared({ n, app, subject, gone }) {
  const [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), u = local(n.u);
  return <details className="line mynote"><summary><Avatar u={u} s={32} /><span className="col" style={{ gap: 2, flex: 1, minWidth: 0 }}><strong dir="auto" className="one">{n.t || n.b.split('\n')[0]}</strong><span className="mut"><bdi>{u}</bdi><Owner u={u} small />{!subject && <> · <span className="en">{nameOf(n.s)}</span></>}</span></span><span className="chev"><Icon n="back" s={18} /></span></summary>
    <p dir="auto" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', paddingBlock: 8 }}>{n.b}</p>
    {ask ? <div className="row wrap" style={{ gap: 16 }}><span>النوتة هتتبعت للأدمن وتتشال من عندك.</span><button disabled={busy} style={red} onClick={() => app.act(async () => { await rpc('note_report', { p_id: n.id }); gone(); }, setBusy)}>بلّغ</button><button disabled={busy} style={link} onClick={() => setAsk(false)}>إلغاء</button></div> : <button style={link} onClick={() => setAsk(true)}>بلّغ عن النوتة</button>}</details>;
}

// who can read one of my notes: a tick beside each friend. done gets the note back with its new list
export function Share({ n, done, close }) {
  const [list, setList] = useState(null), [on, setOn] = useState(n.w || []), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const load = () => { setErr(''); rpc('friends', { p_span: 'all' }).then(x => setList(x.rows.filter(r => !r.me).map(r => server(r.u)))).catch(e => setErr(failText(e))); }; useEffect(load, []);
  const save = async () => { setBusy(true); setErr(''); try { done(await rpc('note_share', { p_id: n.id, p_names: on.filter(u => list.includes(u)) })); } catch (e) { setErr(failText(e)); setBusy(false); if (e.message === 'friend_gone') load(); } };
  return <div className="col" style={{ gap: 10, paddingBlock: 8 }}><strong style={{ fontWeight: 600 }}>مين يقدر يقراها؟</strong>
    {!list ? <Wait bad={err} again={load} n={2} /> : !list.length ? <p className="mut">لسه ماعندكش أصحاب على الموقع. ضيفهم من صفحة أصحابي الأول.</p> : <>
      <div className="row wrap" style={{ gap: 8 }} role="group" aria-label="مين يقدر يقراها؟">{list.map(u => <button type="button" key={u} className="tag row" aria-pressed={on.includes(u)} disabled={busy} onClick={() => setOn(o => o.includes(u) ? o.filter(x => x !== u) : [...o, u])} style={{ gap: 8 }}><Avatar u={local(u)} s={26} /><bdi>{local(u)}</bdi><Owner u={local(u)} small />{on.includes(u) && <span aria-hidden="true">✓</span>}</button>)}</div>
      <p className="mut">يقروها بس، ومايقدروش يعدّلوا فيها. تقدر توقف المشاركة في أي وقت.</p>{err && <p className="err" role="alert">{err}</p>}</>}
    <div className="row wrap">{list?.length > 0 && <button className="btn" disabled={busy} onClick={save}>{busy ? 'ثواني...' : 'احفظ'}</button>}<button className="btn gh" disabled={busy} onClick={close}>إلغاء</button></div></div>;
}
