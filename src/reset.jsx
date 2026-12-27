import { useEffect, useState } from 'react';
import { rpc, setPassword, login, myEmail, changePassword } from './api.js';
import { Icon, FAIL, failText } from './ui.jsx';

// from the sign-in page: the code that the student kept, and a new password
export function Forgot({ start, back }) {
  const [u, setU] = useState(start), [code, setCode] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), put = f => e => { f(e.target.value); setErr(''); };
  const go = async e => {
    e.preventDefault(); if (busy) return; const n = u.trim().toLowerCase(), c = code.replace(/[^0-9a-z]/gi, '');
    if (!/^[a-z0-9_.]{3,20}$/.test(n)) return setErr(FAIL.username);
    if (c.length !== 12) return setErr('الكود 12 حرف ورقم، زي ABCD-1234-EFGH.');
    if (pw.length < 8) return setErr(FAIL.password);
    setBusy(true); setErr('');
    try { await setPassword(n, c, pw); await login(n, pw); } catch (x) { setErr(failText(x)); setBusy(false); }
  };
  return <form className="col" style={{ width: '100%', maxWidth: 420, gap: 16 }} onSubmit={go} noValidate>
    <h1 className="ruq" style={{ fontSize: 36 }}>نسيت الباسورد؟</h1><p>اكتب كود الرجوع اللي حفظته من الموقع، واختار باسورد جديد.</p>
    <label className="col" style={{ gap: 6 }}><span>اسم المستخدم</span><input type="text" className="en" name="username" autoComplete="username" autoCapitalize="none" spellCheck="false" placeholder="menna_ali" value={u} onChange={put(setU)} /></label>
    <label className="col" style={{ gap: 6 }}><span>كود الرجوع</span><input type="text" className="en" name="code" autoComplete="off" autoCapitalize="characters" spellCheck="false" placeholder="ABCD-1234-EFGH" maxLength={20} value={code} onChange={put(setCode)} /></label>
    <label className="col" style={{ gap: 6 }}><span>الباسورد الجديد</span><input type="password" name="password" autoComplete="new-password" placeholder="8 حروف أو أكتر" maxLength={72} value={pw} onChange={put(setPw)} /></label>
    {err && <p className="err" role="alert">{err}</p>}<button className="btn" disabled={busy}>{busy ? 'ثواني...' : 'غيّر الباسورد وادخل'}</button>
    <p className="mut">مش معاك الكود؟ لو الموقع لسه مفتوح عندك على جهاز تاني، اعمل كود جديد من صفحة حسابي. ولو حسابك بجوجل، ادخل بزرار جوجل.</p>
    <button type="button" onClick={back} style={{ minHeight: 44, color: 'var(--mut)' }}>ارجع لتسجيل الدخول</button></form>;
}

// in the student's own profile: what they sign in with, and a new password. The password itself is never shown, anywhere.
// A Google account has none here: it shows its email
export function SignIn({ app }) {
  const { me, setModal } = app, [mail, setMail] = useState(''), [on, setOn] = useState(false), [f, setF] = useState({ now: '', next: '', again: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  useEffect(() => { if (me.google) myEmail().then(setMail).catch(() => {}); }, [me.google]);
  const put = k => e => { setF({ ...f, [k]: e.target.value }); setErr(''); }, shut = () => { setOn(false); setF({ now: '', next: '', again: '' }); setErr(''); };
  const go = async e => {
    e.preventDefault(); if (busy) return;
    if (!f.now) return setErr('اكتب الباسورد الحالي.');
    if (f.next.length < 8) return setErr(FAIL.password);
    if (f.next !== f.again) return setErr('الباسورد الجديد مش زي التأكيد.');
    setBusy(true); setErr('');
    try { await changePassword(f.now, f.next); shut(); setDone(true); } catch (x) { setErr(failText(x)); }
    setBusy(false);
  };
  const field = (k, label, auto, hint) => <label className="col" style={{ gap: 6 }}><span>{label}</span><input type="password" name={k} autoComplete={auto} placeholder={hint} maxLength={72} value={f[k]} onChange={put(k)} /></label>;
  return <section className="card col"><div className="row sp wrap"><div style={{ flex: '1 1 200px', minWidth: 0 }}><h2>بيانات الدخول</h2><p className="mut">{me.google ? 'بتدخل بجوجل بالإيميل ده:' : 'بتدخل باسم المستخدم ده:'}</p><strong className="en" style={{ display: 'block', overflowWrap: 'anywhere', textAlign: 'right' }}>{me.google ? mail : me.username}</strong></div>{!me.google && !on && <button className="btn gh" onClick={() => { setOn(true); setDone(false); }}><Icon n="lock" />غيّر الباسورد</button>}</div>
    {me.google && <p className="mut">حسابك مالوش باسورد على الموقع. الباسورد بتاعه عند جوجل.</p>}
    {on && <form className="col" onSubmit={go} noValidate><input type="text" name="username" autoComplete="username" value={me.username} readOnly hidden />
      {field('now', 'الباسورد الحالي', 'current-password', '')}{field('next', 'الباسورد الجديد', 'new-password', '8 حروف أو أكتر')}{field('again', 'اكتب الباسورد الجديد تاني', 'new-password', '')}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row wrap"><button className="btn" disabled={busy}>{busy ? 'ثواني...' : 'احفظ الباسورد'}</button><button type="button" className="btn gh" disabled={busy} onClick={shut}>إلغاء</button></div>
      <button type="button" onClick={() => setModal('code')} style={{ minHeight: 44, alignSelf: 'flex-start', textDecoration: 'underline', textUnderlineOffset: 5 }}>مش فاكر الحالي؟ اعمل كود رجوع، وغيّره بيه من «نسيت الباسورد»</button></form>}
    {done && <p role="status" style={{ color: 'var(--ok)' }}>الباسورد اتغير. لو الحساب مفتوح على جهاز تاني هيطلب يدخل من الأول.</p>}</section>;
}

// inside the site: makes the code and shows it this once. busy tells the window around it not to close by a stray click
export function Code({ app, close, hold }) {
  const { me, act, setNoCode } = app, [code, setCode] = useState(''), [busy, setBusy] = useState(false), [did, setDid] = useState('');
  const text = `كود رجوع الباسورد على MTI-Study\nاسم المستخدم: ${me.username}\nالكود: ${code}\n`;
  const make = () => act(async () => { setCode(await rpc('new_code')); hold(true); setNoCode(true); }, setBusy), kept = () => act(async () => { await rpc('code_saved'); setNoCode(false); hold(false); close(); }, setBusy);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setDid('اتنسخ. الزقه في مكان مش هيضيع.'); } catch { setDid('النسخ ماشتغلش. اكتبه أو خد سكرين شوت.'); } };
  const file = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/plain' })); a.download = 'mti-study-code.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); setDid('نزل عندك في ملف.'); };
  return code ? <><h2>ده كود الرجوع بتاعك</h2><p>احفظه دلوقتي، مش هيظهر تاني. لو نسيت الباسورد هترجع بيه.</p>
    <strong className="en" style={{ fontSize: 'clamp(24px,7vw,34px)', textAlign: 'center', letterSpacing: 1, padding: '14px 8px', border: '1px solid var(--line)', borderRadius: 12, userSelect: 'all' }}>{code}</strong>
    <div className="row wrap"><button className="btn gh" onClick={copy}>انسخه</button><button className="btn gh" onClick={file}>نزّله في ملف</button></div>{did && <p role="status">{did}</p>}
    <p className="mut">ماتبعتهوش لحد. اللي معاه الكود واسمك يقدر يدخل حسابك.</p><button className="btn" disabled={busy} onClick={kept}>حفظته</button></>
    : <><h2>اعمل كود رجوع الباسورد</h2><p>لو نسيت الباسورد، الكود ده هو اللي هيرجّعك لحسابك ونقطك. بياخد نص دقيقة.</p>{!app.noCode && <p className="mut">الكود القديم هيقف أول ما تعمل واحد جديد.</p>}
      <div className="row wrap"><button className="btn" autoFocus disabled={busy} onClick={make}><Icon n="lock" />{busy ? 'ثواني...' : 'اعمل الكود'}</button><button className="btn gh" onClick={close}>بعدين</button></div></>;
}
