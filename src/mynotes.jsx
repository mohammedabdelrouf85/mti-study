import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { Icon, Wait, num, failText } from './ui.jsx';
import { SUBJECTS } from './pages.jsx';
import { Share } from './friends.jsx';

// The student's own summaries and notes: of one subject, or of all of them on their profile (no subject). Only they can read them, and the friends they pick for a note.
// What is being written is kept on the device until it is saved, so a refresh or a press elsewhere does not lose it.
const MAX = 5000, link = { minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 };
const day = t => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' }).format(new Date(t));
const newId = () => crypto.randomUUID?.() || '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const subjectName = k => SUBJECTS.find(s => s[4] === k)?.[0] || k;
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

export function MyNotes({ app, subject }) {
  const key = `note:${app.me.id}:${subject || 'all'}`, [list, setList] = useState(null), [bad, setBad] = useState(''), [edit, putEdit] = useState(() => read(key)), [more, setMore] = useState(5);
  const setEdit = e => { putEdit(e); try { if (e) localStorage.setItem(key, JSON.stringify(e)); else localStorage.removeItem(key); } catch { /* private window */ } };
  const load = () => { setBad(''); rpc('my_notes', { p_subject: subject || null }).then(setList).catch(e => setBad(failText(e))); };
  useEffect(load, []);
  const subs = SUBJECTS.filter(s => app.me.subs[s[4]]);
  const write = n => setEdit(n ? { id: n.id, s: n.s, t: n.t, b: n.b } : { id: newId(), s: subject || subs[0]?.[4], t: '', b: '' });
  const saved = n => { setList(l => [n, ...(l || []).filter(x => x.id !== n.id)]); setEdit(null); };
  const gone = id => setList(l => l.filter(x => x.id !== id));
  return <section className="card col" style={{ gap: 12 }}>
    <div className="row sp wrap"><h2>ملخصاتي ونوتاتي</h2><span className="chip"><Icon n="lock" s={15} />ليك انت، إلا لو شاركت</span></div>
    {!edit && <><p className="mut">{subject ? 'اكتب ملخص أو ملاحظة للمادة دي، وهتلاقيها هنا وفي صفحة حسابي.' : 'كل اللي كتبته في كل المواد.'}</p><button className="btn" onClick={() => write()} style={{ alignSelf: 'flex-start' }}><Icon n="pen" />اكتب نوتة جديدة</button></>}
    {edit && <Editor edit={edit} setEdit={setEdit} subs={subject ? null : subs} done={saved} />}
    {!list ? <Wait bad={bad} again={load} n={2} /> : !list.length ? <p className="mut">لسه ماكتبتش حاجة.</p> : <div>
      {list.slice(0, more).map(n => <Note key={n.id} n={n} subject={subject} edit={() => write(n)} busy={!!edit} gone={gone} put={n => setList(l => l.map(x => x.id === n.id ? n : x))} />)}
      {list.length > more && <button className="btn gh" onClick={() => setMore(more + 10)} style={{ marginTop: 12 }}>اعرض كمان</button>}</div>}
  </section>;
}

function Editor({ edit, setEdit, subs, done }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), set = x => { setErr(''); setEdit({ ...edit, ...x }); };
  const save = async e => { e.preventDefault(); if (busy || !edit.b.trim()) return; setBusy(true); setErr('');
    try { done(await rpc('note_save', { p_id: edit.id, p_subject: edit.s, p_title: edit.t, p_body: edit.b })); } catch (x) { setErr(failText(x)); setBusy(false); } };
  return <form className="col" onSubmit={save} style={{ gap: 10 }}>
    {subs && <label className="col" style={{ gap: 6 }}><span>المادة</span><select className="en" value={edit.s} onChange={e => set({ s: e.target.value })}>{subs.map(([en, , , , k]) => <option key={k} value={k}>{en}</option>)}</select></label>}
    <input type="text" dir="auto" autoFocus maxLength={80} value={edit.t} onChange={e => set({ t: e.target.value })} placeholder="العنوان (لو حابب)" aria-label="العنوان (لو حابب)" />
    <textarea dir="auto" rows={9} maxLength={MAX} value={edit.b} onChange={e => set({ b: e.target.value })} placeholder="اكتب الملخص أو الملاحظة هنا" aria-label="اكتب الملخص أو الملاحظة هنا" />
    <span className="mut en" style={{ alignSelf: 'flex-end' }}>{num(edit.b.length)} / {num(MAX)}</span>
    {err && <p className="err" role="alert">{err}</p>}
    <div className="row wrap"><button className="btn" disabled={busy || !edit.b.trim()}>{busy ? 'ثواني...' : 'احفظ'}</button><button type="button" className="btn gh" disabled={busy} onClick={() => { if (!edit.b.trim() || confirm('تلغي اللي كتبته؟')) setEdit(null); }}>إلغاء</button></div>
  </form>;
}

function Note({ n, subject, edit, busy, gone, put }) {
  const [share, setShare] = useState(false), [ask, setAsk] = useState(false), [wait, setWait] = useState(false), [err, setErr] = useState('');
  const remove = async () => { setWait(true); setErr(''); try { await rpc('note_delete', { p_id: n.id }); gone(n.id); } catch (x) { setErr(failText(x)); setWait(false); } };
  return <details className="line mynote"><summary><span className="col" style={{ gap: 2, flex: 1 }}><strong dir="auto" className="one">{n.t || n.b.split('\n')[0]}</strong><span className="mut">{!subject && <><span className="en">{subjectName(n.s)}</span> · </>}{day(n.at)}{n.w?.length > 0 && <> · {`مشتركة مع ${n.w.length}`}</>}</span></span><span className="chev"><Icon n="back" s={18} /></span></summary>
    <p dir="auto" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', paddingBlock: 8 }}>{n.b}</p>
    {share ? <Share n={n} close={() => setShare(false)} done={x => { put(x); setShare(false); }} /> : ask ? <div className="row wrap" style={{ gap: 16 }}><span>تمسحها خالص؟</span><button disabled={wait} onClick={remove} style={{ ...link, color: 'var(--red)' }}>امسحها</button><button disabled={wait} onClick={() => setAsk(false)} style={link}>خليها</button></div>
      : <div className="row wrap" style={{ gap: '0 20px' }}><button disabled={busy} onClick={edit} style={link}>عدّل</button><button onClick={() => setShare(true)} style={link}>شارك مع أصحابك</button><button onClick={() => setAsk(true)} style={link}>امسح</button></div>}
    {err && <p className="err" role="alert">{err}</p>}
  </details>;
}
