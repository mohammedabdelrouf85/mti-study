import { useState } from 'react';
import { rpc, setPassword, login } from './api.js';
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
