import { useEffect, useState } from 'react';
import { EN } from './lang.js';
import { login, register, googleOn, google, finish, rename, setGender } from './api.js';
import { Icon, FAIL, Gender, failText, Lang } from './ui.jsx';
import { Forgot } from './reset.jsx';
const digits = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d+]/g, '').replace(/^(\+|00)?20(?=1)/, '0');

const Name = ({ v, put }) => <label className="col" style={{ gap: 6 }}><span>اسم المستخدم</span><input type="text" className="en" name="username" autoComplete="username" autoCapitalize="none" spellCheck="false" placeholder="menna_ali" value={v} onChange={put} /><span className="mut">اسمك الحقيقي بالإنجليزي. بيتراجع قبل ما يظهر لزمايلك.</span></label>;
const Phone = ({ v, put }) => <label className="col" style={{ gap: 6 }}><span>رقم الواتساب</span><input type="tel" className="en" name="tel" autoComplete="tel" placeholder="01012345678" value={v} onChange={put} /><span className="mut">مش بيظهر لحد من الطلاب. الأدمن بس بيشوفه.</span></label>;

const Who = ({ v, set }) => <div className="col" style={{ gap: 6 }}><span>ولد ولا بنت؟</span><Gender v={v} set={set} /><span className="mut">زمايلك مش بيشوفوه.</span></div>;

// after the first Google sign-in
export function Finish({ done, out }) {
  const [u, setU] = useState(''), [ph, setPh] = useState(''), [sex, setSex] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async e => { e.preventDefault(); if (busy) return; if (!sex) return setErr(FAIL.bad_gender); setBusy(true); setErr(''); try { await finish(u.trim().toLowerCase(), digits(ph)); await setGender(sex).catch(() => { /* the home page asks again */ }); done(); } catch (x) { setErr(failText(x)); setBusy(false); } };
  return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '32px 20px' }}><form className="col" style={{ width: '100%', maxWidth: 420, gap: 16 }} onSubmit={go} noValidate>
    <h1 className="ruq" style={{ fontSize: 36 }}>فاضل خطوة واحدة</h1><p>اختار الاسم اللي هيظهر لزمايلك في الترتيب.</p>
    <Name v={u} put={e => { setU(e.target.value); setErr(''); }} /><Phone v={ph} put={e => { setPh(e.target.value); setErr(''); }} /><Who v={sex} set={g => { setSex(g); setErr(''); }} />
    {err && <p className="err" role="alert">{err}</p>}<button className="btn" disabled={busy}>{busy ? 'ثواني...' : 'ادخل الموقع'}</button><button type="button" onClick={out} style={{ minHeight: 44, color: 'var(--mut)' }}>ارجع لصفحة الدخول</button></form></div>;
}

// the admin refused the name: nobody else sees it, and the student picks another one
export function Rename({ old, google, done, out }) {
  const [u, setU] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async e => { e.preventDefault(); if (busy) return; setBusy(true); setErr(''); try { await rename(u.trim().toLowerCase()); await done(); } catch (x) { setErr(failText(x)); setBusy(false); } };
  return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '32px 20px' }}><form className="col" style={{ width: '100%', maxWidth: 420, gap: 16 }} onSubmit={go} noValidate>
    <h1 className="ruq" style={{ fontSize: 36 }}>غيّر اسمك</h1><p>الاسم <span className="en">{old}</span> اترفض. اكتب اسمك الحقيقي عشان تكمّل، ونقطك وتقدمك زي ما هم.</p>
    <Name v={u} put={e => { setU(e.target.value); setErr(''); }} />{!google && <p className="mut">هتدخل الموقع بعد كده بالاسم الجديد وبنفس الباسورد.</p>}
    {err && <p className="err" role="alert">{err}</p>}<button className="btn" disabled={busy}>{busy ? 'ثواني...' : 'احفظ الاسم'}</button><button type="button" onClick={out} style={{ minHeight: 44, color: 'var(--mut)' }}>تسجيل الخروج</button></form></div>;
}

export default function Auth({ onNew }) {
  const [g, setG] = useState(false); useEffect(() => { googleOn().then(setG); }, []);
  const [reg, setReg] = useState(true), [forgot, setForgot] = useState(false), [f, setF] = useState({ username: '', password: '', phone: '', gender: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const put = k => e => { setF({ ...f, [k]: e.target.value }); setErr(''); };
  const go = async e => {
    e.preventDefault(); if (busy) return;
    const u = f.username.trim().toLowerCase(), phone = digits(f.phone);
    if (!/^[a-z0-9_.]{3,20}$/.test(u)) return setErr(FAIL.username);
    if (f.password.length < 8) return setErr(FAIL.password);
    if (reg && !/^01[0125]\d{8}$/.test(phone)) return setErr(FAIL.phone);
    if (reg && !f.gender) return setErr(FAIL.bad_gender);
    setBusy(true); setErr('');
    try { if (reg) { onNew(true); await register({ username: u, password: f.password, phone, gender: f.gender }); } else await login(u, f.password); } catch (x) { if (reg) onNew(false); setErr(failText(x)); setBusy(false); }
  };
  return <div className="auth" style={{ display: 'flex', flexWrap: 'wrap', minHeight: '100vh' }}>
    <div className="board authart" style={{ flex: '1 1 440px', borderRadius: 0, padding: 48, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 28 }}>
      <div><div className="row sp"><div className="en" style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.3 }}>MTI-Study</div><Lang className="btn gh" style={{ color: 'inherit', borderColor: 'var(--hline)', minHeight: 44 }} /></div><p className="mut">موقع عامله طالب للدفعة، ومش تابع رسميًا للجامعة.</p></div>
      <svg className="chalkart" viewBox="0 0 460 260" role="img" aria-label="رسم طباشير لجدول طلاب ومواد" style={{ width: '100%', maxWidth: 560, alignSelf: 'center' }} fill="none" stroke="#f4f2e8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 32c40-3 92-1 126 0 1 30 0 72-1 104-40 2-86 0-126 0 1-34 0-70 1-104z M22 62c44 2 84-1 126 0" /><path d="M312 34c42-2 88 0 126-1 1 34-1 68 0 103-42 1-84-1-126 1 0-36 1-70 0-103z M312 63c42 1 86-1 126 0" />
        <path d="M230 52l54 34-54 34-54-34z M148 86h28 M284 86h28" stroke="#f6d860" /><path d="M168 176c40-2 84 0 124-1 1 22 0 46 1 68-42 1-84-1-126 0 1-22 0-44 1-67z M230 120v55" />
        <g fill="#f4f2e8" stroke="none" fontFamily="Caveat, cursive" fontSize="23" textAnchor="middle" style={{ direction: 'ltr' }}><text x="85" y="54">Student</text><text x="85" y="90">student_id</text><text x="85" y="118">gpa</text><text x="375" y="55">Course</text><text x="375" y="91">course_id</text><text x="375" y="118">credits</text><text x="230" y="93" fill="#f6d860">takes</text><text x="230" y="204">grade</text><text x="230" y="230">A+</text></g><path d="M34 97h102 M324 98h102" strokeWidth="1.5" />
      </svg>
      <div className="col" style={{ gap: 8 }}><h1 className="ruq" style={{ fontSize: 'clamp(28px,5vw,42px)' }}>ذاكر مع دفعتك، وادخل الفاينل وانت جاهز</h1><p style={{ fontSize: 17 }}>لطلاب سنة تالتة MTI. كل مواد الفاينل بترتيب الامتحانات، ومن غير فلوس.</p></div>
    </div>
    <div style={{ flex: '1 1 400px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 20px' }}>
      {forgot ? <Forgot start={f.username} back={() => { setForgot(false); setReg(false); }} /> : <form className="col" style={{ width: '100%', maxWidth: 420, gap: 16 }} onSubmit={go} noValidate>
        <div className="seg"><button type="button" aria-pressed={reg} onClick={() => { setReg(true); setErr(''); }}>حساب جديد</button><button type="button" aria-pressed={!reg} onClick={() => { setReg(false); setErr(''); }}>تسجيل الدخول</button></div>
        {g && <><button type="button" className="btn gh" onClick={() => google().catch(x => setErr(failText(x)))}><svg viewBox="0 0 18 18" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" /><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" /><path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" /><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" /></svg>كمّل بجوجل</button><div className="row" style={{ gap: 12, color: 'var(--mut)', fontSize: 14 }}><span style={{ flex: 1, height: 1, background: 'var(--line)' }} />أو باسم وباسورد<span style={{ flex: 1, height: 1, background: 'var(--line)' }} /></div></>}
        <Name v={f.username} put={put('username')} />
        <label className="col" style={{ gap: 6 }}><span>الباسورد</span><input type="password" name="password" autoComplete={reg ? 'new-password' : 'current-password'} placeholder="8 حروف أو أكتر" value={f.password} onChange={put('password')} /></label>
        {reg && <><Phone v={f.phone} put={put('phone')} /><Who v={f.gender} set={g => { setF({ ...f, gender: g }); setErr(''); }} /></>}
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn" disabled={busy}>{busy ? 'ثواني...' : reg ? 'اعمل الحساب' : 'ادخل'}</button>
        {!reg && <button type="button" onClick={() => { setErr(''); setForgot(true); }} style={{ minHeight: 44, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 5 }}>نسيت الباسورد؟</button>}
        <p className="mut">{reg ? 'احفظ الباسورد كويس. أول ما تدخل هتعمل كود يرجّعك لو نسيته.' : 'بياناتك وتقدمك محفوظين على حسابك، على الموبايل واللابتوب.'}</p>
        <p className="mut"><a href={`https://mohammedabdelrouf85.github.io/mti-study/privacy${EN ? '-en' : ''}.html`} target="_blank" rel="noreferrer">خصوصيتك وبياناتك</a></p>
      </form>}
    </div>
  </div>;
}
