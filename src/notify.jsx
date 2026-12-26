import { I3 } from './fx.jsx';
import { useEffect, useRef, useState } from 'react';
import { rpc } from './api.js';
import { SUBJECTS } from './pages.jsx';
import { Icon, Seg, num, pts, ago } from './ui.jsx';

const PLACE = ['الأول', 'التاني', 'التالت', 'الرابع', 'الخامس', 'السادس', 'السابع', 'التامن', 'التاسع', 'العاشر'];
// the server keeps what happened, and the words are written here. to: the page it opens
const say = x => {
  if (x.kind === 'place') return { t: `بقيت ${PLACE[x.n - 1]} في الترتيب الكلي`, d: x.n === 1 ? 'محدش قدامك دلوقتي. حافظ عليه.' : 'كمّل واطلع كمان.', m: ['🥇', '🥈', '🥉'][x.n - 1], i: 'cup', to: 'board' };
  if (x.kind === 'day') return { t: `قفلت اليوم وانت ${PLACE[x.n - 1]}`, d: `كسبت ${pts(x.pts)} زيادة.`, m: ['🥇', '🥈', '🥉'][x.n - 1], i: 'cup', to: 'board' };
  if (x.kind === 'score') return { t: `وصلت ${num(x.n)} نقطة`, d: 'مجهود يستاهل. كمّل على الرقم الجاي.', i: 'chart', to: 'account' };
  if (x.kind === 'duel') { const u = `\u2068${x.title}\u2069`, s = `\u2068${SUBJECTS.find(y => y[4] === x.body)?.[0] || x.body}\u2069`, p = x.pts ? ` كسبت ${pts(x.pts)}.` : ''; return { i: 'duo', to: 'duels', ...[{ t: `${u} بيتحداك`, d: `10 أسئلة في ${s}. عندك يوم تلعب فيه.` }, { t: `كسبت ${u}`, d: `في تحدي ${s}.${p}` }, { t: `${u} كسبك المرة دي`, d: `في تحدي ${s}.${p}` }, { t: `تعادلت مع ${u}`, d: `في تحدي ${s}.${p}` }, { t: `${u} مالعبش`, d: `وقت تحدي ${s} خلص من غير كسبان.` }, { t: `${u} رفض التحدي`, d: `كان في ${s}. اتحدى حد تاني.` }, { t: `${u} دخل تحديك`, d: `بالكود، في ${s}.` }][x.n] }; }
  if (x.kind === 'msg') return { t: x.title || 'رسالة من الأدمن', d: x.body, i: 'mail', from: x.title ? 'رسالة من الأدمن' : '' };
  if (x.kind === 'ask') return { t: 'طلب تغيير اسم', d: `\u2068${x.title}\u2069 عايز يبقى \u2068${x.body}\u2069. وافق أو ارفض من صفحة الأدمن.`, i: 'shield', to: 'admin' };
  if (x.kind === 'reset') return { t: x.n ? 'الباسورد بتاعك اتغير' : 'اتعمل كود رجوع جديد لحسابك', d: x.n ? 'اتغير بكود الرجوع، والأجهزة التانية خرجت من حسابك.' : 'الكود القديم وقف. لو مش انت اللي عملته، اعمل واحد جديد من صفحة حسابي.', i: 'lock', to: 'account' };
  if (x.kind === 'name') return x.n ? { t: 'اتوافق على اسمك الجديد', d: `بقيت \u2068${x.body}\u2069. لو بتدخل باسم وباسورد، ادخل بالاسم ده من دلوقتي.`, i: 'shield', to: 'profile' } : { t: 'اسمك الجديد اترفض', d: `الاسم \u2068${x.body}\u2069 ماتقبلش، واسمك فضل زي ما هو. تقدر تختار اسم تاني.`, i: 'x', to: 'profile' };
  if (x.kind === 'ticket') return { t: x.n === 1 ? 'في بلاغ أو رسالة مستنية ردك' : `في ${num(x.n)} ${x.n < 11 ? 'بلاغات ورسايل مستنية' : 'بلاغ ورسالة مستنيين'} ردك`, d: 'دوس هنا تشوفهم وترد.', i: 'flag', to: 'inbox' };
  if (x.kind === 'reply') return { t: x.title === 'report' ? 'الأدمن رد على بلاغك' : 'الأدمن رد على رسالتك', d: x.body, i: 'mail', to: 'support' };
  return { t: x.title || 'جديد في الموقع', d: x.body, i: 'bell', from: x.title ? 'جديد في الموقع' : '' };
};
const when = at => { const s = (Date.now() - new Date(at)) / 1000; return s < 60 ? 'دلوقتي' : s < 120 ? 'من دقيقة' : ago(s); };
const Item = ({ x, fresh, go }) => {
  const s = say(x), T = s.to && go ? 'button' : 'div';
  return <T className="row line notice" onClick={s.to && go ? () => go(s.to) : undefined}><span className={`mark ${fresh ? 'new' : ''}`}>{s.m ? <span aria-hidden="true" style={{ fontSize: 24 }}>{s.m}</span> : <Icon n={s.i} s={21} />}</span>
    <span style={{ flex: 1 }}><strong style={{ display: 'block', fontWeight: 600 }}>{s.t}</strong>{s.d && <span className="say">{s.d}</span>}<span className="mut" style={{ display: 'block', fontSize: 13 }}>{fresh && <strong style={{ color: 'var(--pri)' }}>جديد · </strong>}{s.from && `${s.from} · `}{when(x.at)}</span></span></T>;
};

export function Bell({ me, setMe, go, load: again }) {
  const [on, setOn] = useState(false), [v, setV] = useState(null), [bad, setBad] = useState(false), [pop, setPop] = useState(null), box = useRef(null), btn = useRef(null), told = useRef(me.bell.last?.id || 0), asked = useRef(0), n = me.bell.n, last = me.bell.last;
  const load = () => rpc('notices').then(x => {
    setBad(false); setV(o => ({ ...x, seen: o ? Math.min(o.seen, x.seen) : x.seen })); const id = x.list[0]?.id; told.current = Math.max(told.current, id || 0);
    if (id > x.seen) rpc('notices_seen', { p_id: id }).then(() => setMe(m => m && { ...m, bell: { n: 0, last: null } })).catch(() => {});
  }).catch(() => setBad(true));
  const open = () => { setPop(null); setV(null); setOn(true); load(); }, close = () => { setOn(false); btn.current?.focus({ preventScroll: true }); }, visit = p => { setOn(false); go(p); };
  // new points may bring a notice, so the server is asked soon after them. Otherwise it comes with the report of every minute
  const first = useRef(me.total);
  useEffect(() => { if (me.total === first.current) return; const t = setTimeout(() => { asked.current = Date.now(); first.current = me.total; rpc('bell').then(b => setMe(m => m && { ...m, bell: b })).catch(() => {}); }, Math.max(2000, asked.current + 15000 - Date.now())); return () => clearTimeout(t); }, [me.total, setMe]);
  useEffect(() => { if (!last || last.id <= told.current) return; told.current = last.id; if (on) load(); else setPop(last); }, [last?.id]);
  useEffect(() => { if (last && ['name', 'ask', 'ticket', 'reply'].includes(last.kind)) again(); }, [last?.id]);   // the name, or the count of waiting names, is not the one on the page any more
  useEffect(() => { if (pop) { const t = setTimeout(() => setPop(null), 7000); return () => clearTimeout(t); } }, [pop]);
  useEffect(() => {
    if (!on) return; box.current?.focus({ preventScroll: true });
    const key = e => e.key === 'Escape' && close(), out = e => !box.current?.contains(e.target) && !btn.current?.contains(e.target) && setOn(false);
    addEventListener('keydown', key); addEventListener('pointerdown', out); return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', out); };
  }, [on]);
  return <><button ref={btn} className="ring3" onClick={() => on ? close() : open()} aria-expanded={on} aria-label={n ? `الإشعارات، ${n} جديد` : 'الإشعارات'} style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', position: 'relative' }}><I3 n="bell" />{n > 0 && <span className="badge en" aria-hidden="true">{n > 9 ? '9+' : n}</span>}</button>
    {on && <section ref={box} tabIndex={-1} role="dialog" aria-label="الإشعارات" className="card panel pop"><div className="row sp"><h2>الإشعارات</h2><button onClick={close} aria-label="اقفل" style={{ width: 44, height: 44, display: 'grid', placeItems: 'center' }}><Icon n="x" s={20} /></button></div>
      <div className="scroll">{!v ? bad ? <p style={{ padding: '14px 0' }}>النت فصل. <button onClick={load} style={{ minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5, fontWeight: 600 }}>جرّب تاني</button></p> : <p className="mut" style={{ padding: '14px 0' }}>ثواني...</p> : v.list.length ? v.list.map(x => <Item key={x.id} x={x} fresh={x.id > v.seen} go={visit} />) : <p className="mut" style={{ padding: '14px 0' }}>لسه مفيش إشعارات. أول ما تدخل في أول 10 أو توصل 100 نقطة هتلاقيها هنا.</p>}</div></section>}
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
