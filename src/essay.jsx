import { useEffect, useRef, useState } from 'react';
import { useKept, recall, keep } from './spot.js';
import { rpc, page, grade } from './api.js';
import { Wait, Icon, Html, Seg, pts, num, failText } from './ui.jsx';
import { fmt, body } from './format.js';
import { Back, Tables } from './study.jsx';
import { Flag } from './support.jsx';
import { Out, ExamNote, aim, essayOut } from './scope.jsx';

const mark = n => String(Math.round(n)), color = n => n >= 7 ? 'var(--ok)' : n >= 5 ? 'var(--pri)' : 'var(--red)', MARK = [['none', 'ناقصة', 'var(--red)'], ['half', 'نصها', 'var(--pri)'], ['full', 'كاملة', 'var(--ok)']];

// the questions that give the tables and ask for the commands: their table sets start with T. They are a part of the essays, and older links open on them
const isTable = x => !!x.db?.startsWith('T');
export const TableEssays = ({ app }) => <Essays app={app} tables />;

export function Essays({ app, tables }) {
  const { sub, name, go } = app, [l, setL] = useState(null), [bad, setBad] = useState(''), [e, setE] = useState(null), [k, setK] = useKept('essay.k', tables ? 'tables' : 'all'), was = useRef(recall('essay'));
  const load = () => { setBad(''); rpc('essay_list', { p_subject: sub }).then(r => setL({ ...r, list: aim(sub, r.list, x => essayOut(sub, x)) })).catch(x => setBad(failText(x))); }; useEffect(() => { if (!e) load(); }, [e]);
  // the question that was open before a refresh is opened again
  useEffect(() => { const id = was.current; if (!l || !id) return; was.current = null; const all = l.list, mix = all.some(isTable), i = (!mix || k === 'all' ? all : all.filter(x => isTable(x) === (k === 'tables'))).findIndex(x => x.id === id); const x = all.find(x => x.id === id); if (x) setE({ ...x, i: Math.max(0, i) }); }, [l]);
  useEffect(() => { if (e) keep('essay', e.id); }, [e]);
  if (e) return <Essay key={e.id} app={app} e={e} close={() => { keep('essay', null); setE(null); scrollTo(0, 0); }} />;
  const mix = l?.list.some(isTable), list = !mix || k === 'all' ? l?.list : l.list.filter(x => isTable(x) === (k === 'tables'));
  return <><div className="col" style={{ gap: 6 }}><Back go={go}><span className="en">{name}</span></Back><h1>مقالي بالكاميرا</h1><p>{k === 'tables' ? 'قدامك الجدول، اكتب أوامر SQL المطلوبة في ورقة وصوّرها، وهتتصحح من 10.' : 'حل السؤال في ورقة، صوّرها، والذكاء الاصطناعي يصححها من 10 ويقولك ناقصك إيه.'}</p></div>
    <ExamNote sub={sub} />
    {sub === 'fin' && <p className="mut">الأسئلة مترتبة من الأكتر توقعًا في تقديرنا، فابدأ من فوق.</p>}
    {!l ? <Wait bad={bad} again={load} /> : <>
      {mix && <Seg v={k} set={setK} items={[['all', 'كل الأسئلة'], ['tables', 'جداول'], ['other', 'باقي المقالي']]} />}
      <div className="row sp wrap"><span className="chip" style={{ fontSize: 14 }}>فاضلك النهارده {num(l.left)} من 8 صور</span><span className="mut">حليت {list.filter(x => x.tries).length} من {list.length}</span></div>
      <section className="card" style={{ padding: '4px 20px' }}>{list.map((x, i) => <button key={x.id} onClick={() => { setE({ ...x, i }); scrollTo(0, 0); }} className="row line" style={{ width: '100%', gap: 14 }}><strong className="en" style={{ width: 26, color: 'var(--mut)' }}>{i + 1}</strong><span style={{ flex: 1 }}><Html as="span" lang="en" style={{ display: 'block', direction: 'ltr', textAlign: 'left', fontWeight: 600, overflowWrap: 'anywhere', whiteSpace: 'pre-line' }} h={fmt(x.q[0], 1)} /><Html as="span" className="mut" lang="ar" style={{ display: 'block', whiteSpace: 'pre-line' }} h={fmt(x.q[1])} /></span><span className="col" style={{ gap: 6, alignItems: 'center', flex: 'none' }}>{isTable(x) && <span className="chip">جداول</span>}<Out on={essayOut(sub, x)} />{x.tries ? <strong className="en" style={{ fontSize: 20, color: color(x.best), whiteSpace: 'nowrap' }}>{mark(x.best)}/10</strong> : <span className="chip">جديد</span>}</span></button>)}</section></>}
  </>;
}

export function Essay({ app, e, close, back = 'كل الأسئلة' }) {
  const { data, act, setMe } = app, [s, setS] = useState(null), [shot, setShot] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), res = useRef(null);
  const load = () => rpc('essay_state', { p_id: e.id }).then(r => { setS(r); return r; });
  useEffect(() => { load().catch(x => setErr(failText(x))); }, []);
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);
  const take = async ev => { const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; setErr(''); try { const b = await page(f); setShot({ b, url: URL.createObjectURL(b) }); } catch { setErr(failText(new Error('photo'))); } };
  const send = () => act(async () => {
    setErr(''); let fail; const was = s?.tries.length || 0; try { await grade(e.id, shot.b); } catch (x) { fail = x; }
    if (fail?.message === 'exam_open') throw fail;
    // the answer can get lost on the way back although the paper was marked, so the server is asked again
    let r; try { r = await load(); } catch { /* still offline */ }
    if (!r || r.tries.length === was) { setErr(failText(fail)); return; }
    setShot(null); app.did('essay'); const t = r.tries[0]; if (t.paid) { setMe(m => ({ ...m, total: m.total + t.paid })); app.addPts(t.paid); }
    setTimeout(() => res.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
  }, setBusy);
  const last = s?.tries[0], Pick = ({ cam, cls, children }) => <label className={`btn ${cls}`} style={{ cursor: 'var(--cur-on, pointer)' }}><Icon n="camera" />{children}<input type="file" accept="image/*" {...(cam ? { capture: 'environment' } : {})} onChange={take} disabled={busy} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} /></label>;
  return <div className="col" style={{ maxWidth: 820, width: '100%', margin: '0 auto', gap: 18 }}>
    <button onClick={close} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)' }}><Icon n="back" s={18} />{back}</button>
    <div className="col"><div className="row sp"><span className="row" style={{ gap: 8 }}><strong>سؤال {e.i + 1}</strong><Out on={essayOut(app.sub, e)} /></span><Flag k="essay" id={e.id} /></div><Html className="q" lang="en" style={{ whiteSpace: 'pre-line' }} h={fmt(e.q[0], 1)} /><Html lang="ar" style={{ whiteSpace: 'pre-line' }} h={fmt(e.q[1])} /><Tables t={data.extra.tables?.[e.db]} open={innerWidth > 820 || !!e.db?.startsWith('T')} /></div>
    <section className="card col">
      {shot ? <><img src={shot.url} alt="صورة ورقتك" style={{ maxWidth: '100%', maxHeight: 420, objectFit: 'contain', borderRadius: 8, alignSelf: 'center' }} /><p>الخط باين وكل الإجابة في الصورة؟</p>
        <div className="row wrap"><button className="btn" disabled={busy || !s} onClick={send}>{busy ? 'بيقرا ورقتك...' : 'صحّح الورقة'}</button><button className="btn gh" disabled={busy} onClick={() => { setShot(null); setErr(''); }}>صوّر تاني</button></div>{busy && <p className="mut" aria-live="polite">ممكن ياخد لحد دقيقة. ماتقفلش الصفحة.</p>}</>
      : <><h2>{last ? 'حلها تاني' : 'حل في ورقة وصوّرها'}</h2><ul style={{ paddingInlineStart: 22, margin: 0, display: 'grid', gap: 4 }}><li>صوّر من فوق وفي نور كويس، والورقة كلها باينة.</li><li>ماتصوّرش اسمك ولا رقمك الجامعي. الصورة بتروح لخدمة Gemini من جوجل، ومابنحفظهاش عندنا.</li><li>{last ? 'الإعادة من غير نقط.' : 'أول مرة تجيب 5 أو أكتر بتاخد نقطتين عن كل درجة، إلا لو شفت الإجابة في الامتحان الشامل.'}</li></ul>
        {s && s.left < 1 ? <p><strong>خلصت الـ 8 صور بتوع النهارده.</strong> ارجع بكرة.</p> : <div className="row wrap"><Pick cam cls="">افتح الكاميرا</Pick><Pick cls="gh">اختار صورة</Pick>{s && <span className="mut">فاضلك {num(s.left)} النهارده</span>}</div>}</>}
      {err && <p className="err" role="alert">{err}</p>}
    </section>
    {last && <section ref={res} className="card col" style={{ scrollMarginTop: 12 }}>
      <div className="row sp wrap"><h2>{s.tries.length > 1 ? 'آخر تصحيح' : 'التصحيح'}</h2><strong className="en" style={{ fontSize: 44, lineHeight: 1.1, color: color(last.score) }}>{mark(last.score)}/10</strong></div>
      {last.paid > 0 && <p>كسبت {pts(last.paid)}.</p>}
      <div>{last.result.points.map((p, i) => <div key={i} className="row line" style={{ alignItems: 'flex-start' }}><span className="chip" style={{ color: MARK[p.g][2], minWidth: 66, justifyContent: 'center' }}>{MARK[p.g][1]}</span><div style={{ flex: 1, overflowWrap: 'anywhere' }}><strong dir="auto" style={{ display: 'block', fontWeight: 600 }}>{p.p}</strong><span dir="auto" style={{ display: 'block' }}>{p.w}</span></div></div>)}</div>
      {last.result.mistakes.length > 0 && <div><h3>غلطات في الورقة</h3><ul style={{ paddingInlineStart: 22, margin: 0 }}>{last.result.mistakes.map((m, i) => <li key={i} dir="auto">{m}</li>)}</ul></div>}
      {last.result.advice && <p dir="auto"><strong>ذاكر:</strong> {last.result.advice}</p>}
      <details><summary>الإجابة النموذجية</summary>{s.model.s ? <pre className="code">{s.model.s}</pre> : <div className="col"><Html lang="en" style={{ direction: 'ltr', textAlign: 'left' }} h={body(s.model.a[0], 1)} /><Html lang="ar" h={body(s.model.a[1])} /></div>}</details>
      <details><summary>اللي اتقرا من ورقتك</summary><p dir="auto" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{last.result.text}</p></details>
      <p className="mut">التصحيح بالذكاء الاصطناعي وممكن يغلط. قارن بالإجابة النموذجية.</p>
    </section>}
    {s?.tries.length > 1 && <p className="mut">درجاتك قبل كده: {s.tries.slice(1).map(t => mark(t.score)).join('، ')}</p>}
  </div>;
}
