import { I3 } from './fx.jsx';
import { useEffect, useRef, useState } from 'react';
import { rpc } from './api.js';
import { SUBJECTS } from './pages.jsx';
import { REFUSED, adminWhy } from './review.js';
import { Icon, Seg, num, pts, ago } from './ui.jsx';

const PLACE = ['الأول', 'التاني', 'التالت', 'الرابع', 'الخامس', 'السادس', 'السابع', 'التامن', 'التاسع', 'العاشر'];
// the server keeps what happened, and the words are written here. to: the page it opens
const say = x => {
  if (x.kind === 'place') return { t: `بقيت ${PLACE[x.n - 1]} في الترتيب الكلي`, d: x.n === 1 ? 'محدش قدامك دلوقتي. حافظ عليه.' : 'كمّل واطلع كمان.', m: ['🥇', '🥈', '🥉'][x.n - 1], i: 'cup', to: 'board' };
  if (x.kind === 'day') return { t: `قفلت اليوم وانت ${PLACE[x.n - 1]}`, d: `كسبت ${pts(x.pts)} زيادة.`, m: ['🥇', '🥈', '🥉'][x.n - 1], i: 'cup', to: 'board' };
  if (x.kind === 'score') return { t: `وصلت ${num(x.n)} نقطة`, d: 'مجهود يستاهل. كمّل على الرقم الجاي.', i: 'chart', to: 'account' };
  if (x.kind === 'duel') { const u = `\u2068${x.title}\u2069`, s = `\u2068${SUBJECTS.find(y => y[4] === x.body)?.[0] || x.body}\u2069`, p = x.pts ? ` كسبت ${pts(x.pts)}.` : ''; return { i: 'duo', to: 'duels', ...[{ t: `${u} بيتحداك`, d: `10 أسئلة في ${s}. عندك يوم تلعب فيه.` }, { t: `كسبت ${u}`, d: `في تحدي ${s}.${p}` }, { t: `${u} كسبك المرة دي`, d: `في تحدي ${s}.${p}` }, { t: `تعادلت مع ${u}`, d: `في تحدي ${s}.${p}` }, { t: `${u} مالعبش`, d: `وقت تحدي ${s} خلص من غير كسبان.` }, { t: `${u} رفض التحدي`, d: `كان في ${s}. اتحدى حد تاني.` }, { t: `${u} دخل تحديك`, d: `بالكود، في ${s}.` }][x.n] }; }
  if (x.kind === 'chal') return { t: 'خلّصت التحدي', d: `${x.title ? `\u2068${x.title}\u2069. ` : ''}كسبت ${pts(x.pts)}.`, i: 'cup', to: 'challenges' };
  if (x.kind === 'friend') { const u = `\u2068${x.title}\u2069`; return { to: 'friends', ...[{ i: 'user', t: `طلب صداقة من ${u}`, d: 'وافق أو ارفض من صفحة أصحابي.' }, { i: 'user', t: `بقيت انت و${u} أصحاب`, d: 'شوف ترتيبك بين أصحابك.' }, { i: 'pen', t: `${u} شارك معاك نوتة`, d: `في \u2068${SUBJECTS.find(y => y[4] === x.body)?.[0] || x.body}\u2069. هتلاقيها في صفحة أصحابي.` }][x.n] }; }
  if (x.kind === 'msg') return { t: x.title || 'رسالة من الأدمن', d: x.body, i: 'mail', from: x.title ? 'رسالة من الأدمن' : '' };
  if (x.kind === 'ask') return { t: 'طلب تغيير اسم', d: `\u2068${x.title}\u2069 عايز يبقى \u2068${x.body}\u2069. وافق أو ارفض من صفحة الأدمن.`, i: 'shield', to: 'admin' };
  if (x.kind === 'reset') return { t: x.n ? 'الباسورد بتاعك اتغير' : 'اتعمل كود رجوع جديد لحسابك', d: x.n ? 'اتغير بكود الرجوع، والأجهزة التانية خرجت من حسابك.' : 'الكود القديم وقف. لو مش انت اللي عملته، اعمل واحد جديد من صفحة حسابي.', i: 'lock', to: 'mydata' };
  if (x.kind === 'name') return x.n ? { t: 'اتوافق على اسمك الجديد', d: `بقيت \u2068${x.body}\u2069. لو بتدخل باسم وباسورد، ادخل بالاسم ده من دلوقتي.`, i: 'shield', to: 'profile' } : { t: 'اسمك الجديد اترفض', d: `الاسم \u2068${x.body}\u2069 ماتقبلش، واسمك فضل زي ما هو. تقدر تختار اسم تاني.`, i: 'x', to: 'profile' };
  if (x.kind === 'ticket') return { t: x.n === 1 ? 'في بلاغ أو رسالة مستنية ردك' : `في ${num(x.n)} ${x.n < 11 ? 'بلاغات ورسايل مستنية' : 'بلاغ ورسالة مستنيين'} ردك`, d: 'دوس هنا تشوفهم وترد.', i: 'flag', to: 'inbox' };
  if (x.kind === 'reply') return { t: x.title === 'report' ? 'الأدمن رد على بلاغك' : 'الأدمن رد على رسالتك', d: x.body, i: 'mail', to: 'support' };
  if (x.kind === 'post') { const q = `\u2068${x.body}\u2069`; return [{ t: x.title === 'sad' || x.title === 'care' ? 'رسالة ليك' : 'كلامك مانزلش', d: x.title === 'sad' || x.title === 'care' ? REFUSED[x.title] : `${REFUSED[x.title] || ''}\n${q}`, i: x.title === 'sad' || x.title === 'care' ? 'mail' : 'x', to: x.title === 'sad' ? 'support' : 'posts' }, { t: 'الأدمن وافق على كلامك', d: q, i: 'check', to: 'posts' }, { t: 'الأدمن مسح كلام ليك', d: q, i: 'trash', to: 'posts' }][x.n]; }
  if (x.kind === 'help') {   // questions between students. 6 and up are for the admins
    const u = `\u2068${x.title}\u2069`, s = `\u2068${SUBJECTS.find(y => y[4] === x.body)?.[0] || x.body}\u2069`, q = `\u2068${x.body}\u2069`, soft = x.title === 'sad' || x.title === 'care', [why, ...b] = x.body.split('\n'), d = `${adminWhy(why)}\n\u2068${b.join('\n')}\u2069`;
    return [{ t: `${u} بيسألك سؤال`, d: `في ${s}. جاوبه لو تعرف.`, i: 'help', to: 'asks' }, { t: `${u} جاوب على سؤالك`, d: `في ${s}.`, i: 'check', to: 'asks' }, { t: soft ? 'رسالة ليك' : 'كلامك ماتبعتش', d: soft ? REFUSED[x.title] : `${REFUSED[x.title] || ''}\n${q}`, i: soft ? 'mail' : 'x', to: x.title === 'sad' ? 'support' : 'asks' }, { t: 'الأدمن وافق على كلامك واتبعت', d: q, i: 'check', to: 'asks' }, { t: 'الأدمن مسح كلام ليك', d: q, i: 'trash', to: 'asks' }, { t: `إجابتك فادت ${u}`, d: `في ${s}. تسلم.`, i: 'check', to: 'asks' },
      { t: `اترفض سؤال أو إجابة من ${u}`, d, i: 'x', to: 'modasks' }, { t: `سؤال أو إجابة من ${u} مستني مراجعتك`, d, i: 'shield', to: 'modasks' }, { t: `بلاغ عن كلام ${u} لزميله`, d, i: 'flag', to: 'modasks' }, { t: `${u} محتاج حد يطمن عليه`, d, i: 'flag', to: 'modasks' }][x.n];
  }
  if (x.kind === 'mod') { const [why, ...b] = x.body.split('\n'); return { t: [`اترفض كلام من \u2068${x.title}\u2069`, `كلام من \u2068${x.title}\u2069 مستني مراجعتك`, `بلاغ عن كلام \u2068${x.title}\u2069`, `\u2068${x.title}\u2069 محتاج حد يطمن عليه`][x.n], d: `${adminWhy(why)}\n\u2068${b.join('\n')}\u2069`, i: x.n > 1 ? 'flag' : x.n ? 'shield' : 'x', to: 'mod' }; }
  return { t: x.title || 'جديد في الموقع', d: x.body, i: 'bell', from: x.title ? 'جديد في الموقع' : '' };
};
const when = at => { const s = (Date.now() - new Date(at)) / 1000; return s < 60 ? 'دلوقتي' : s < 120 ? 'من دقيقة' : ago(s); };
const Item = ({ x, fresh, go }) => {
  const s = say(x), T = s.to && go ? 'button' : 'div';
  return <T className="row notice" onClick={s.to && go ? () => go(s.to) : undefined}><span className={`mark ${fresh ? 'new' : ''}`}>{s.m ? <span aria-hidden="true" style={{ fontSize: 24 }}>{s.m}</span> : <Icon n={s.i} s={21} />}</span>
    <span style={{ flex: 1 }}><strong style={{ display: 'block', fontWeight: 600 }}>{s.t}</strong>{s.d && <span className="say">{s.d}</span>}<span className="mut" style={{ display: 'block', fontSize: 13 }}>{fresh && <strong style={{ color: 'var(--pri)' }}>جديد · </strong>}{s.from && `${s.from} · `}{when(x.at)}</span></span></T>;
};

// quiet: focus mode. Nothing of the bell is on the page, and what arrives meanwhile is kept and shown after it
export function Bell({ me, setMe, go, load: again, quiet }) {
  const [on, setOn] = useState(false), [v, setV] = useState(null), [bad, setBad] = useState(false), [pop, setPop] = useState(null), box = useRef(null), btn = useRef(null), told = useRef(me.bell.last?.id || 0), asked = useRef(0), n = me.bell.n, last = me.bell.last;
  const load = () => rpc('notices').then(x => {
    setBad(false); setV(o => ({ ...x, seen: o ? Math.min(o.seen, x.seen) : x.seen })); const id = x.list[0]?.id; told.current = Math.max(told.current, id || 0);
    if (id > x.seen) reading.current = rpc('notices_seen', { p_id: id }).then(() => setMe(m => m && { ...m, bell: { n: 0, last: null } })).catch(() => {});
  }).catch(() => setBad(true));
  // mark all, or take one out of my list. Both answer with the new count of the bell
  const [busy, setBusy] = useState(false), [fail, setFail] = useState(false), reading = useRef(null);   // a mark waits for the one that opening sends
  const change = (name, args, shown) => { setBusy(true); setFail(false); Promise.resolve(reading.current).then(() => rpc(name, args)).then(b => { setMe(m => m && { ...m, bell: b }); setV(shown); }).catch(() => setFail(true)).finally(() => setBusy(false)); };
  const mark = read => change('notices_mark', { p_read: read }, o => o && { ...o, seen: read ? o.list[0]?.id || 0 : 0 });
  const hide = id => change('notices_hide', { p_id: id }, o => o && { ...o, list: o.list.filter(x => x.id !== id) });
  const open = () => { setPop(null); setV(null); setOn(true); load(); }, close = () => { setOn(false); btn.current?.focus({ preventScroll: true }); }, visit = p => { setOn(false); go(p); };
  // new points may bring a notice, so the server is asked soon after them. Otherwise it comes with the report of every minute
  const first = useRef(me.total);
  useEffect(() => { if (me.total === first.current) return; const t = setTimeout(() => { asked.current = Date.now(); first.current = me.total; rpc('bell').then(b => setMe(m => m && { ...m, bell: b })).catch(() => {}); }, Math.max(2000, asked.current + 15000 - Date.now())); return () => clearTimeout(t); }, [me.total, setMe]);
  useEffect(() => { if (!last || last.id <= told.current) return; told.current = last.id; if (on) load(); else setPop(last); }, [last?.id]);
  useEffect(() => { if (last && ['name', 'ask', 'ticket', 'reply', 'friend', 'help'].includes(last.kind)) again(); }, [last?.id]);   // the name, or the count of waiting names or friend requests, is not the one on the page any more
  useEffect(() => { if (pop && !quiet) { const t = setTimeout(() => setPop(null), 7000); return () => clearTimeout(t); } }, [pop, quiet]);
  useEffect(() => { if (quiet) setOn(false); }, [quiet]);
  useEffect(() => {
    if (!on) return; box.current?.focus({ preventScroll: true });
    const key = e => e.key === 'Escape' && close(), out = e => !box.current?.contains(e.target) && !btn.current?.contains(e.target) && setOn(false);
    addEventListener('keydown', key); addEventListener('pointerdown', out); return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', out); };
  }, [on]);
  if (quiet) return null;
  return <><button ref={btn} className="ring3" onClick={() => on ? close() : open()} aria-expanded={on} aria-label={n ? `الإشعارات، ${n} جديد` : 'الإشعارات'} style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', position: 'relative' }}><I3 n="bell" />{n > 0 && <span className="badge en" aria-hidden="true">{n > 9 ? '9+' : n}</span>}</button>
    {on && <section ref={box} tabIndex={-1} role="dialog" aria-label="الإشعارات" className="card panel pop"><div className="row sp"><h2>الإشعارات</h2><button onClick={close} aria-label="اقفل" style={{ width: 44, height: 44, display: 'grid', placeItems: 'center' }}><Icon n="x" s={20} /></button></div>
      {v?.list.length > 0 && <div className="row wrap" style={{ gap: 16 }}><button className="link" disabled={busy || !v.list.some(x => x.id > v.seen)} onClick={() => mark(true)}>علّم الكل مقروء</button><button className="link" disabled={busy || v.list.every(x => x.id > v.seen)} onClick={() => mark(false)}>علّم الكل غير مقروء</button></div>}
      {fail && <p className="err" role="alert">ماحصلش. اتأكد من النت وجرّب تاني.</p>}
      <div className="scroll">{!v ? bad ? <p style={{ padding: '14px 0' }}>النت فصل. <button onClick={load} style={{ minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5, fontWeight: 600 }}>جرّب تاني</button></p> : <p className="mut" style={{ padding: '14px 0' }}>ثواني...</p> : v.list.length ? v.list.map(x => <div key={x.id} className="row line" style={{ alignItems: 'flex-start', gap: 4 }}><Item x={x} fresh={x.id > v.seen} go={visit} /><button className="del" disabled={busy} onClick={() => hide(x.id)} aria-label={`امسح الإشعار: ${say(x).t}`} title="امسح"><Icon n="trash" s={18} /></button></div>) : <p className="mut" style={{ padding: '14px 0' }}>لسه مفيش إشعارات. أول ما تدخل في أول 10 أو توصل 100 نقطة هتلاقيها هنا.</p>}</div></section>}
    {pop && !on && <button className="card popup pop" role="status" onClick={open}><Item x={pop} fresh /></button>}</>;
}

// the admin writes to one student or to everyone
export function Send({ app, users, to, setTo, area }) {
  const [kind, setKind] = useState('msg'), [title, setTitle] = useState(''), [body, setBody] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState(null), [done, setDone] = useState(''), [sure, setSure] = useState(0);
  const load = () => rpc('admin_notices').then(setSent).catch(() => {}); useEffect(() => { load(); const i = setInterval(() => !document.hidden && load(), 30000); return () => clearInterval(i); }, []);
  const send = e => { e.preventDefault(); if (busy || !body.trim()) return; setDone(''); app.act(async () => { const n = await rpc('admin_notify', { p_to: to || null, p_kind: kind, p_title: title, p_body: body }); setDone(to ? `اتبعتت لـ ${to}.` : `اتبعتت للكل (${n}).`); setTitle(''); setBody(''); load(); }, setBusy); };
  const drop = id => sure !== id ? setSure(id) : app.act(async () => { await rpc('admin_unnotify', { p_id: id }); setSure(0); await load(); }, setBusy);
  return <section className="card col" ref={area}><div><h2>ابعت إشعار</h2><p className="mut">بيظهر في الجرس فوق. رسالة الطالب الواحد محدش من الطلاب غيره بيشوفها.</p></div>
    <form className="col" onSubmit={send}><div className="row wrap"><label className="row" style={{ flex: '1 1 240px' }}><span style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>لمين</span><select value={to} onChange={e => { setTo(e.target.value); setDone(''); }} style={{ flex: 1 }}><option value="">الكل</option>{users.map(u => <option key={u.u} value={u.u}>{u.u}</option>)}</select></label><div style={{ flex: '1 1 260px' }}><Seg v={kind} set={setKind} items={[['msg', 'رسالة'], ['update', 'جديد في الموقع']]} /></div></div>
      <input type="text" value={title} onChange={e => setTitle(e.target.value)} maxLength={80} placeholder="العنوان (لو حابب)" aria-label="العنوان" />
      <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={1000} rows={4} placeholder="اكتب الرسالة" aria-label="الرسالة" />
      <div className="row wrap"><button className="btn" disabled={busy || !body.trim()}>{to ? <>ابعت لـ <span className="en">{to}</span></> : 'ابعت للكل'}</button><span role="status">{done}</span></div></form>
    {sent?.length > 0 && <div><h3>اللي اتبعت</h3>{sent.map(x => <div key={x.id} className="row line sp" style={{ alignItems: 'flex-start' }}><div style={{ flex: 1 }}><strong style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{say(x).t}</strong><span className="say">{x.body}</span><span className="mut">{x.to ? <>لـ <span className="en">{x.to}</span>، {x.opened ? 'فتحها' : 'لسه مافتحهاش'}</> : `للكل، فتحها ${x.opened} من ${x.got}`} · {when(x.at)}</span></div><button disabled={busy} onClick={() => drop(x.id)} style={{ minHeight: 44, color: 'var(--red)', textDecoration: 'underline', textUnderlineOffset: 5, whiteSpace: 'nowrap' }}>{sure === x.id ? 'متأكد؟ امسح' : 'امسح'}</button></div>)}</div>}</section>;
}
