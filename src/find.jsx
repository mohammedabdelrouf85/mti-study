import { useEffect, useRef, useState } from 'react';
import { rpc } from './api.js';
import { useKept } from './spot.js';
import { Icon, Avatar, num, pts, ago, dur, failText, Wait, Owner } from './ui.jsx';
import { SUBJECTS, FROM } from './pages.jsx';
import { stamp } from './stamp.js';

// The admin's search (0086): a phone number or a name, and everything the site keeps about that account. Admin only, checked by the server.
const sub = k => SUBJECTS.find(s => s[4] === k)?.[0] || k || '-';
const wa = p => /^0\d{10}$/.test(p) ? `https://wa.me/2${p}` : '';
const sex = g => g === 'm' ? 'ولد' : g === 'f' ? 'بنت' : 'ماختارش';
const device = d => d === 'phone' ? 'موبايل' : d === 'laptop' ? 'لابتوب' : '-';
const STATE = { ok: 'ظاهر', wait: 'مستني', no: 'مرفوض', gone: 'اتمسح', done: 'خلص', open: 'مفتوح', expired: 'وقته خلص', declined: 'اترفض', cancelled: 'اتلغى', pass: 'عدّاه', review: 'بيتراجع' };
const SOURCE = { friend: 'صاحبه أو زميله', whatsapp: 'جروب واتساب', tiktok: 'تيك توك', instagram: 'انستجرام', facebook: 'فيسبوك', other: 'حاجة تانية', skip: 'ماردّش' };
const WHY = { answer: 'الإجابة غلط', text: 'غلطة في الكتابة', unclear: 'مش مفهوم', pic: 'الصورة أو الشكل فيه مشكلة', other: 'حاجة تانية', site: 'مشكلة في الموقع', account: 'مشكلة في حسابي', idea: 'اقتراح' };
const HELPS = { quiet: 'مكان هادي', sound: 'مزيكا أو صوت طبيعة', timer: 'تايمر وبريكات', friend: 'صاحب بيذاكر معايا', points: 'النقط والترتيب', explain: 'الشرح والفيديوهات', night: 'المذاكرة بالليل', morning: 'المذاكرة الصبح' };
const BADGE = { fast: 'أسرع واحد خلّص', done: 'خلّص المادة كلها', week: 'نجم الأسبوع', major: 'أحسن طالب في التخصص', rate: 'أعلى نسبة إجابات صح', study_time: 'أكتر واحد ذاكر', site_time: 'أكتر وقت على الموقع', streak: 'أطول ستريك' };
const FEEL = { 0: 'قفل من غير ما يرد', 1: 'قفلته', 2: 'نص نص', 3: 'وحش' };

const Facts = ({ list }) => <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(150px,45%),1fr))', gap: 12, margin: 0 }}>{list.filter(Boolean).map(([a, b]) => <div key={a} style={{ minWidth: 0 }}><dt className="mut" style={{ fontSize: 13 }}>{a}</dt><dd style={{ margin: 0, fontWeight: 600, overflowWrap: 'anywhere' }}>{b}</dd></div>)}</dl>;
// a part of the file: closed until it is pressed, with how much is in it. Nothing is drawn inside before that
function Part({ name, n, children }) {
  const [open, setOpen] = useState(false);
  return <details className="line" onToggle={e => setOpen(e.currentTarget.open)}><summary>{name}{n !== undefined && <span className="mut" style={{ marginInlineStart: 8 }}>{num(n)}</span>}</summary>{open && <div className="col" style={{ gap: 10, paddingBottom: 12 }}>{n === 0 ? <p className="mut">مفيش حاجة.</p> : children}</div>}</details>;
}
const Row = ({ a, b, c }) => <div className="line"><div className="row sp wrap" style={{ gap: '2px 14px' }}><span style={{ fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>{a}</span>{b && <span className="mut">{b}</span>}</div>{c && <p style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{c}</p>}</div>;
const Table = ({ head, rows }) => <div style={{ overflowX: 'auto' }}><table style={{ minWidth: head.length * 82 }}><thead><tr>{head.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody></table></div>;
const Text = ({ children }) => <span dir="auto">{children}</span>;

function File({ id, app, message, close }) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), [again, setAgain] = useState(0);
  useEffect(() => { let on = true; setBad(''); rpc('admin_user', { p_id: id }).then(x => on && setV(x)).catch(e => on && setBad(failText(e))); return () => { on = false; }; }, [id, again]);
  if (!v) return <><Wait bad={bad} again={() => setAgain(n => n + 1)} n={4} /><button className="btn gh" onClick={close}>اقفل</button></>;
  const live = !v.gone, subs = SUBJECTS.filter(s => v.subs[s[4]]).map(s => [s[0], v.subs[s[4]]]), secs = v.days.reduce((a, d) => a + d.study, 0), study = subs.reduce((a, [, x]) => a + x.study, 0);
  const inv = v.source, friends = v.friends.filter(f => f.state === 'yes');
  return <div className="col" style={{ gap: 14 }}>
    <div className="row sp wrap"><div className="row" style={{ gap: 12, minWidth: 0 }}><Avatar u={v.u} s={52} /><div style={{ minWidth: 0 }}><h3 className="en" style={{ overflowWrap: 'anywhere' }}>{v.u}<Owner u={v.u} /></h3><p className="mut">{v.gone ? `الحساب اتمسح ${stamp(v.gone)}` : v.ago < 120 ? 'أونلاين دلوقتي' : ago(v.ago)}{v.role === 'admin' && <span className="chip" style={{ marginInlineStart: 8 }}>أدمن</span>}</p></div></div><button className="btn gh" onClick={close}>اقفل</button></div>
    {live && <div className="row wrap">{wa(v.phone) && <a className="btn" style={{ textDecoration: 'none' }} href={wa(v.phone)} target="_blank" rel="noreferrer">كلّمه واتساب</a>}{message && <button className="btn gh" onClick={() => message(v.u)}><Icon n="mail" />ابعتله رسالة</button>}{v.name_state === 'ok' && <button className="btn gh" onClick={() => app.see(v.u)}>افتح البروفايل</button>}</div>}
    <Facts list={[live && ['واتساب', <span className="en">{v.phone || '-'}</span>], live && ['الإيميل', v.email ? <span className="en">{v.email}</span> : 'مالوش، داخل باسم وباسورد'], ['النوع', sex(v.g)], ['الجهاز', device(v.device)], ['التخصص', v.major === 'mis' ? 'نظم المعلومات' : v.major === 'acc' ? 'المحاسبة' : 'ماختارش'],
      live && ['الجنسية', v.nat === 'eg' ? 'مصري' : v.nat === 'foreign' ? 'أجنبي' : 'ماقالش'], live && ['سنة الدراسة', v.year || 'ماقالش'], ['سجّل يوم', stamp(v.created_at)], ['آخر ظهور', stamp(v.last_seen)], ['كل النقط', num(v.total)], ['ترتيبه', v.rank ? `${num(v.rank)} من ${num(v.of)}` : '-'],
      ['كل المذاكرة', dur(study || secs)], v.streak && ['ستريك دلوقتي', num(v.streak.now)], v.streak && ['أطول ستريك', num(v.streak.best)], live && ['حالة الاسم', STATE[v.name_state]], v.ask && ['طالب اسم جديد', <span className="en">{v.ask}</span>]]} />
    <div>
      <Part name="المواد" n={subs.length}><Table head={['المادة', 'مذاكرة', 'أسئلة', 'صح دلوقتي', 'مرات الغلط', 'كروت', 'حافظها']} rows={subs.map(([name, x]) => [<span className="en">{name}</span>, dur(x.study), num(x.qs), num(x.right), num(x.misses), num(x.cards), num(x.known)])} /></Part>
      <Part name="النقط جت منين" n={Object.keys(v.kinds).length}>{Object.entries(v.kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => <Row key={k} a={FROM[k] || k} b={pts(n)} />)}</Part>
      <Part name="يوم بيوم" n={v.days.length}><Table head={['اليوم', 'مذاكرة', 'على الموقع', 'نقط', 'أسئلة', 'غلط', 'كروت']} rows={v.days.map(d => [<span className="en">{d.day}</span>, dur(d.study), dur(d.site), num(d.pts), num(d.answers), num(d.wrong), num(d.cards)])} /></Part>
      <Part name="أكتر حاجات بيغلط فيها" n={v.missed.length}>{v.missed.map((m, i) => <Row key={i} a={<Text>{m.q}</Text>} b={`${sub(m.s)}، غلط ${num(m.n)}${m.still ? '، لسه ماصلّحهاش' : ''}`} />)}</Part>
      <Part name="الامتحانات" n={v.exams.length}>{v.exams.map((x, i) => <Row key={i} a={`${sub(x.s)}، ${x.kind === 'full' ? 'امتحان' : 'الأوائل'} ${x.n}`} b={`${x.done ? `${x.pct}% (${x.hits} من ${x.of})` : 'ماخلصش'}، ${stamp(x.at)}`} />)}</Part>
      <Part name="المقالي" n={v.essays.length}>{v.essays.map((x, i) => <Row key={i} a={sub(x.s)} b={`${x.state === 'done' ? `${x.score} من 10` : 'ماتصححش'}، ${stamp(x.at)}`} />)}</Part>
      <Part name="لعبة الأسرع" n={v.games.length}>{v.games.map((x, i) => <Row key={i} a={sub(x.s)} b={`${num(x.score)} نقطة سرعة، ${num(x.hits)} صح، ${stamp(x.at)}`} />)}</Part>
      <Part name="تحديات مع زمايله" n={v.duels.length}>{v.duels.map((x, i) => <Row key={i} a={<><span className="en">{x.other || '-'}</span>، {sub(x.s)}</>} b={`${x.won === 'won' ? 'كسب' : x.won === 'lost' ? 'خسر' : x.won === 'draw' ? 'تعادل' : STATE[x.state]}${x.hits !== null ? `، ${x.hits} قصاد ${x.theirs ?? '-'}` : ''}، ${stamp(x.at)}`} />)}</Part>
      <Part name="تحديات المذاكرة" n={v.challenges.length}>{v.challenges.map((x, i) => <Row key={i} a={x.solo ? 'تحدي مع نفسه' : x.name || 'تحدي عام'} b={`${x.hours} ساعة × ${x.need} يوم، ${x.done ? `خلّصه (${pts(x.paid)})` : `لحد ${x.ends}`}`} />)}</Part>
      <Part name="البادجات" n={v.badges.length}>{v.badges.map((x, i) => <Row key={i} a={`${BADGE[x.k] || x.k}${x.s ? `، ${x.k === 'major' ? (x.s === 'acc' ? 'محاسبة' : 'نظم المعلومات') : sub(x.s)}` : ''}`} b={stamp(x.since)} />)}</Part>
      <Part name="أصحابه وطلبات الصحوبية" n={v.friends.length}><p className="mut">أصحابه: {num(friends.length)}</p>{v.friends.map((f, i) => <Row key={i} a={<span className="en">{f.u}</span>} b={f.state === 'yes' ? 'صحاب' : `${f.mine ? 'هو اللي بعت' : 'اتبعتله'}، ${f.state === 'sent' ? 'مستني' : f.state === 'no' ? 'اترفض' : 'اتلغى'}`} />)}</Part>
      <Part name="بوستاته وتعليقاته" n={v.posts.length}>{v.posts.map((x, i) => <Row key={i} a={x.comment ? 'تعليق' : 'بوست'} b={`${STATE[x.state]}، ${stamp(x.at)}`} c={<Text>{x.body}</Text>} />)}</Part>
      <Part name="أسئلة الزمايل" n={v.asks.length}>{v.asks.map((x, i) => <Row key={i} a={<>{x.sent ? 'سأل ' : 'اتسأل من '}<span className="en">{x.other}</span></>} b={`${sub(x.s)}، ${STATE[x.state]}، ${stamp(x.at)}`} c={x.texts.map((t, n) => <span key={n} dir="auto" style={{ display: 'block' }}>{t.mine ? '← ' : '→ '}{t.body}</span>)} />)}</Part>
      <Part name="بلاغاته ورسايله ليك" n={v.tickets.length}>{v.tickets.map((t, i) => <Row key={i} a={<Text>{t.title || 'رسالة'}</Text>} b={`${t.state === 'done' ? 'اترد' : 'مستني'}، ${stamp(t.at)}`} c={t.msgs.map((m, n) => <span key={n} dir="auto" style={{ display: 'block' }}><strong>{m.admin ? 'الأدمن: ' : 'هو: '}</strong>{[WHY[m.why], m.body].filter(Boolean).join('، ')}</span>)} />)}</Part>
      <Part name="رسايل بعتها له" n={v.sent.length}>{v.sent.map((x, i) => <Row key={i} a={<Text>{x.title || 'رسالة'}</Text>} b={stamp(x.at)} c={<Text>{x.body}</Text>} />)}</Part>
      <Part name="آراؤه وردوده">
        {v.feedback ? <Row a="تقييمه للموقع" b={`${v.feedback.stars} من 5، ${stamp(v.feedback.at)}`} c={v.feedback.body && <Text>{v.feedback.body}</Text>} /> : <p className="mut">ماقيّمش الموقع.</p>}
        {v.surveys.map((x, i) => <Row key={i} a={`استبيان ${sub(x.s)}`} b={`الأسئلة ${x.questions || '-'}، الشرح ${x.explain || '-'}، الخطة ${x.plan || '-'} (من 3)`} c={x.note && <Text>{x.note}</Text>} />)}
        {v.feels.map((x, i) => <Row key={i} a={`امتحان ${sub(x.s)}`} b={FEEL[x.rate]} c={x.note && <Text>{x.note}</Text>} />)}
        {v.grades.map((x, i) => <Row key={i} a={`درجة ${sub(x.s)}`} b={`نفسه في ${x.want ?? '-'}، جاب ${x.got ?? (x.declined ? 'ماحبش يقول' : '-')}`} />)}
        {v.helps.map((x, i) => <Row key={i} a={`بيساعده يذاكر (عند ${x.mark} ساعة)`} b={(x.helps || []).map(h => HELPS[h]).join('، ')} c={x.note && <Text>{x.note}</Text>} />)}
        <Facts list={[['تقييمات الشرح', num(v.votes)], ['إيموجي على الأسئلة', num(v.moods)], ['مش فاهم', num(v.confused)]]} />
      </Part>
      <Part name="الدعوة وعرفنا منين">
        <Facts list={[['عرفنا منين', inv?.k ? `${SOURCE[inv.k]}${inv.note ? `: ${inv.note}` : ''}` : 'ماقالش'], ['جه من دعوة', inv?.by ? <span className="en">{inv.by}</span> : 'لأ'], ['دعا', num(v.invited.length)]]} />
        {v.invited.length > 0 && <p className="en" style={{ overflowWrap: 'anywhere' }}>{v.invited.join(', ')}</p>}
      </Part>
      <Part name="الدخول والخروج" n={v.events.length}>{v.events.map((x, i) => <Row key={i} a={x.kind === 'in' ? 'دخول' : 'خروج'} b={`${device(x.device)}، ${stamp(x.at)}`} />)}</Part>
      <Part name="حاجات تانية"><Facts list={[['أهداف يومية حطها', num(v.goals.set)], ['خلّص منها', num(v.goals.done)], ['لفات العجلة', num(v.spins.n)], ['تحديات العجلة اللي خلّصها', num(v.spins.done)], ['نوتاته الخاصة', num(v.notes)]]} />
        {v.renames.map((x, i) => <Row key={i} a={<span className="en">{x.old} → {x.name}</span>} b={`طلب تغيير اسم، ${stamp(x.at)}`} />)}</Part>
    </div>
    <p className="mut" style={{ fontSize: 13 }}>الباسورد وكود الرجوع مش بيظهروا لحد. ونص النوتات الخاصة مش معروض، لأن الموقع واعد الطلاب إن صفحة الأدمن مابتعرضوش.</p></div>;
}

export function Find({ app, message, where }) {
  const [q, setQ] = useKept(`${where}.find`, ''), [id, setId] = useKept(`${where}.file`, ''), [list, setList] = useState(null), [bad, setBad] = useState(''), [again, setAgain] = useState(0), top = useRef(null);
  useEffect(() => {
    const t = q.trim(); setBad(''); if (t.length < 2) { setList(null); return; }
    let on = true; const wait = setTimeout(() => rpc('admin_find', { p_q: t }).then(l => { if (on) setList(l); }).catch(e => on && setBad(failText(e))), 400);   // not at every letter
    return () => { on = false; clearTimeout(wait); };
  }, [q, again]);
  const open = x => { setId(x); top.current?.scrollIntoView({ block: 'start' }); };
  return <section ref={top} className="card col" style={{ gap: 12, scrollMarginTop: 80 }} data-find><h2>كل داتا يوزر</h2>
    <input type="search" value={q} onChange={e => { setQ(e.target.value); setId(''); }} placeholder="اكتب رقم الموبايل أو الاسم" aria-label="اكتب رقم الموبايل أو الاسم" autoComplete="off" />
    {id ? <File key={id} id={id} app={app} message={message} close={() => setId('')} />
      : bad ? <Wait bad={bad} again={() => setAgain(n => n + 1)} />
      : q.trim().length < 2 ? <p className="mut">اكتب رقمين أو حرفين على الأقل.</p>
      : !list ? <Wait n={2} />
      : list.length ? <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{list.map(x => <li key={x.id} className="line"><button onClick={() => open(x.id)} className="row" style={{ width: '100%', gap: 10, minHeight: 52, textAlign: 'start' }}><Avatar u={x.u} s={40} /><span style={{ flex: 1, minWidth: 0 }}><strong className="en" style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{x.u}</strong><Owner u={x.u} />{x.role === 'admin' && <span className="chip" style={{ marginInlineStart: 6 }}>أدمن</span>}<span className="mut en" style={{ display: 'block', fontSize: 14, overflowWrap: 'anywhere' }}>{x.gone ? '' : x.phone || x.email}</span></span><span className="mut" style={{ flex: 'none', fontSize: 14, textAlign: 'end' }}>{x.gone ? 'اتمسح' : x.ago < 120 ? 'أونلاين' : ago(x.ago)}<br />{pts(x.total)}</span></button></li>)}</ul>
      : <p className="mut">مالقيناش حد بالرقم أو الاسم ده.</p>}
  </section>;
}
