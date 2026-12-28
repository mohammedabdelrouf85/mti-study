import { useEffect, useRef, useState } from 'react';
import { rpc } from './api.js';
import { EN } from './lang.js';
import { useKept } from './spot.js';
import { FLAGS, REFUSED, adminWhy } from './review.js';
import { Avatar, Icon, Seg, Wait, ago, failText, num, Owner } from './ui.jsx';

// Short posts of the students. The server reviews every text before anyone sees it (app.text_check), and says why when it refuses one.
const MAX = 200, SIGNS = [['go', '💪', 'شد حيلك'], ['clap', '👏', 'برافو'], ['fire', '🔥', 'جامد'], ['pray', '🤲', 'ربنا يوفقك']];
const kind = r => r === 'sad' || r === 'care';
const when = at => { const s = (Date.now() - new Date(at)) / 1000; return s < 120 ? 'دلوقتي' : ago(s); };
const shown = u => EN ? u.replace(/^\u0637\u0627\u0644\u0628 (\d+)$/, 'Student $1') : u;
const link = { minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 };

// the box to write in. on: the post that a comment is for
function Write({ app, on, done, left }) {
  const [text, setText] = useKept(`posts.text.${on || 0}`, ''), [busy, setBusy] = useState(false), [said, setSaid] = useState(null), n = [...text.trim()].length, none = left === 0 && !app.me.admin;
  const send = e => {
    e.preventDefault(); if (busy || !n || n > MAX || none) return; setSaid(null);
    app.act(async () => { const r = await rpc('post_send', { p_body: text, p_parent: on || null }); setSaid(r); if (r.state !== 'no') setText(''); await done(r); }, setBusy);
  };
  return <form className="col" style={{ gap: 10 }} onSubmit={send}>
    <textarea dir="auto" value={text} onChange={e => { setText(e.target.value); setSaid(null); }} rows={on ? 1 : 3} disabled={none} placeholder={on ? 'اكتب تعليق' : 'اكتب حاجة تشجّع زمايلك'} aria-label={on ? 'التعليق' : 'البوست'} />
    <div className="row sp wrap" style={{ gap: 10 }}><span className="mut" style={n > MAX ? { color: 'var(--red)' } : undefined}><span className="en">{n} / {MAX}</span>{left >= 0 && !app.me.admin && <> · {left ? `فاضلك النهارده: ${left}` : 'خلصت بوستات النهارده. ارجع بكرة.'}</>}</span><button className="btn" disabled={busy || !n || n > MAX || none}>{busy ? 'بيتراجع...' : on ? 'علّق' : 'انشر'}</button></div>
    <div role="status">{said && (said.state === 'ok' ? <p style={{ color: 'var(--ok)', fontWeight: 600 }}>نزل.</p> : said.state === 'wait' ? <p className="saybox">وصل للأدمن يراجعه. هيظهر للكل أول ما يوافق عليه.</p> : <p className={`saybox ${kind(said.reason) ? 'kind' : 'no'}`}>{!kind(said.reason) && <strong>مانزلش. </strong>}{REFUSED[said.reason]}</p>)}</div></form>;
}

function Post({ p, app, load, inside }) {
  const [x, setX] = useState(p), [busy, setBusy] = useState(false), [open, setOpen] = useKept(inside ? '' : `posts.open.${p.id}`, false), [says, setSays] = useState(null), [bad, setBad] = useState(''), [flag, setFlag] = useState(false), [sure, setSure] = useState(false), waits = p.state === 'wait';
  useEffect(() => setX(p), [p]);
  const bring = () => rpc('post_says', { p_id: p.id }).then(l => { setSays(l); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { if (open) bring(); }, [open, p.says]);
  const react = k => { const to = x.my === k ? null : k, old = x, l = { ...x.likes }; if (x.my) l[x.my]--; if (to) l[to] = (l[to] || 0) + 1; setX({ ...x, my: to, likes: l }); app.act(async () => { try { await rpc('post_react', { p_id: p.id, p_k: to }); } catch (e) { setX(old); throw e; } }, setBusy); };
  const report = why => app.act(async () => { await rpc('post_report', { p_id: p.id, p_why: why }); setX(o => ({ ...o, told: true })); setFlag(false); }, setBusy);
  const drop = () => sure ? app.act(async () => { await rpc('post_delete', { p_id: p.id }); await load(); }, setBusy) : setSure(true);
  return <article className={inside ? 'line' : 'card'}>
    <div className="row" style={{ gap: 10 }}><Avatar u={x.u} s={inside ? 32 : 40} /><div style={{ flex: 1 }}><button className="en" onClick={() => app.see(x.u)} style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{shown(x.u)}</button><Owner u={shown(x.u)} />{x.admin && <span className="chip" style={{ marginInlineStart: 8 }}>الأدمن</span>}<div className="mut">{when(x.at)}</div></div>{waits && <span className="chip">مستني المراجعة</span>}</div>
    <p dir="auto" className="postb">{x.b}</p>
    {!waits && <div className="signs">{SIGNS.map(([k, m, n]) => <button key={k} className="sign" disabled={busy} aria-pressed={x.my === k} aria-label={n} title={n} onClick={() => react(k)}><span aria-hidden="true">{m}</span>{x.likes[k] > 0 && <b className="en">{num(x.likes[k])}</b>}</button>)}</div>}
    <div className="row wrap" style={{ gap: '0 18px' }}>
      {!inside && !waits && <button style={link} aria-expanded={open} onClick={() => setOpen(!open)}>{x.says ? `التعليقات (${num(x.says)})` : 'علّق'}</button>}
      {x.mine ? <button style={{ ...link, color: 'var(--red)' }} disabled={busy} onClick={drop}>{sure ? 'متأكد؟ امسح' : 'امسح'}</button> : <button className="flag" disabled={x.told} aria-expanded={flag} onClick={() => setFlag(!flag)}><Icon n="flag" s={16} />{x.told ? 'بلّغت عنه' : 'بلّغ'}</button>}</div>
    {flag && !x.told && <div className="col" style={{ gap: 8, paddingTop: 6 }}><p className="mut">إيه المشكلة؟ البلاغ بيوصل للأدمن بس.</p><div className="row wrap" style={{ gap: 8 }}>{FLAGS.map(([k, n]) => <button key={k} className="tag" disabled={busy} onClick={() => report(k)}>{n}</button>)}</div></div>}
    {open && !inside && <div className="says2">{says ? says.map(c => <Post key={c.id} p={c} app={app} load={bring} inside />) : <Wait n={2} bad={bad} again={bring} />}<Write app={app} on={p.id} done={bring} /></div>}</article>;
}

export function Posts({ app }) {
  const [v, setV] = useState(null), [bad, setBad] = useState(''), [more, setMore] = useState(true), [busy, setBusy] = useState(false), hidden = app.focus, size = useRef(20);
  const load = async () => { try { const a = await rpc('posts'); let l = a.list; while (l.length < size.current && l.length && l.length % 20 === 0) { const b = await rpc('posts', { p_before: l.at(-1).id }); if (!b.list.length) break; l = [...l, ...b.list]; } setMore(l.length > 0 && l.length % 20 === 0); setV({ ...a, list: l }); setBad(''); } catch (e) { setBad(failText(e)); } };
  useEffect(() => { if (hidden) return; load(); const i = setInterval(() => !document.hidden && load(), 60000); return () => clearInterval(i); }, [hidden, app.me.bell?.last?.id]);
  const older = async () => { setBusy(true); size.current += 20; await load(); setBusy(false); };
  if (hidden) return <section className="card col" role="status"><h2>البوستات مستخبية دلوقتي</h2><p>فوكس مود شغال. هترجع أول ما وقت المذاكرة يخلص.</p></section>;
  return <div className="posts"><section className="card col"><div><h2>شجّع زمايلك</h2><p className="mut">كل بوست وتعليق بيتراجع لوحده قبل ما يظهر. المكان للتشجيع والمذاكرة بس: من غير سياسة ولا تعارف ولا أرقام ولينكات.</p></div>{v && <Write app={app} left={v.left} done={load} />}</section>
    {!v ? <Wait bad={bad} again={load} /> : <>{v.wait.map(p => <Post key={p.id} p={p} app={app} load={load} />)}{v.list.map(p => <Post key={p.id} p={p} app={app} load={load} />)}
      {!v.list.length && !v.wait.length && <p className="mut" style={{ textAlign: 'center', padding: '12px 0' }}>لسه مفيش بوستات. اكتب أول واحد.</p>}
      {more && <button className="btn gh" disabled={busy} onClick={older}>هات الأقدم</button>}</>}</div>;
}

// ---------- the admin ----------
export function AdminPosts({ app }) {
  const [l, setL] = useState(null), [bad, setBad] = useState(''), [f, setF] = useKept('admin.posts', 'wait'), [busy, setBusy] = useState(false), [sure, setSure] = useState(0);
  const load = () => rpc('admin_posts').then(x => { setL(x); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); const i = setInterval(() => !document.hidden && load(), 30000); return () => clearInterval(i); }, [app.me.bell?.last?.id]);
  if (!l) return <Wait bad={bad} again={load} />;
  const told = x => Object.keys(x.flags).length > 0, sets = { wait: l.filter(x => x.state === 'wait'), told: l.filter(x => x.state === 'ok' && told(x)), no: l.filter(x => x.state === 'no') }, list = sets[f] || [];
  const put = (id, to) => to === 'gone' && sure !== id ? setSure(id) : app.act(async () => { try { await rpc('admin_post', { p_id: id, p_do: to }); } finally { setSure(0); await load(); } }, setBusy);
  return <section className="card col"><div><h2>البوستات والتعليقات</h2><p className="mut">الفلتر بينزّل الواضح ويرفض المخالف، واللي مش متأكد منه بيستناك هنا. المرفوض بيتمسح بعد 30 يوم.</p></div>
    <Seg wrap v={f} set={setF} items={[['wait', `مستني (${num(sets.wait.length)})`], ['told', `عليه بلاغات (${num(sets.told.length)})`], ['no', `اترفض (${num(sets.no.length)})`]]} />
    {!list.length && <p className="mut" style={{ padding: '12px 0' }}>مفيش حاجة هنا.</p>}
    {list.map(x => <div key={x.id} className="line col" style={{ gap: 8 }}><div className="row sp wrap" style={{ gap: '2px 14px' }}><span><strong className="en">{x.u}</strong><Owner u={x.u} /> <span className="mut">· {x.on == null ? 'بوست' : 'تعليق'} · {when(x.at)}</span></span><span className="chip" style={{ whiteSpace: 'normal', ...(kind(x.reason) && { color: 'var(--red)' }) }}>{told(x) ? Object.entries(x.flags).map(([k, n]) => `${adminWhy(k)}: ${n}`).join('، ') : adminWhy(x.reason)}</span></div>
      {x.on != null && <p className="mut" dir="auto" style={{ overflowWrap: 'anywhere' }}>على: {x.on}</p>}
      <p dir="auto" className="postb" style={{ margin: 0 }}>{x.b}</p>{x.hit && <p className="mut">الكلمة: <bdi>{x.hit}</bdi></p>}
      <div className="row wrap">{!kind(x.reason) && <button className="btn" disabled={busy} onClick={() => put(x.id, 'ok')}>{x.state === 'ok' ? 'سيبه' : 'نزّله'}</button>}{x.state === 'wait' && <button className="btn gh" disabled={busy} onClick={() => put(x.id, 'no')}>ارفض</button>}<button style={{ ...link, color: 'var(--red)' }} disabled={busy} onClick={() => put(x.id, 'gone')}>{sure === x.id ? 'متأكد؟ امسح' : 'امسح'}</button></div></div>)}</section>;
}
