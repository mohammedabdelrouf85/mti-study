import { useEffect, useState } from 'react';
import { rpc, sb } from './api.js';
import instapay from './pics/instapay.webp';

// The support popup and card (asked by Raouf). Paying is optional and gives nothing on the site, so nothing about it is stored or sent.
// Only that the popup appeared by itself and was closed is kept, for the admin (donated.jsx).
const NUMBER = '01098539085';
// The payment link Raouf makes inside InstaPay (QR Code, then Share link), https://ipn.eg/S/... Empty: no button that opens the app.
const INSTAPAY_LINK = 'https://ipn.eg/S/raouf.85/instapay/2QITC6';
// The code with the number and amount in it. Raouf tried it on a phone on 2026-12-28; false goes back to Vodafone's own menu
const CODE_TRIED = true;
const AMOUNTS = [5, 10, 20, 50];   // Vodafone Cash does not send less than 5 pounds
// iPhone does not dial a code that has * or # in it (Apple's rule), so there the code is copied instead
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const PHONE = IOS || /Android/i.test(navigator.userAgent);
const CASH = 'M12 0A12 12 0 0 0 0 12A12 12 0 0 0 12 24A12 12 0 0 0 24 12A12 12 0 0 0 12 0M16.25 1.12C16.57 1.12 16.9 1.15 17.11 1.22C14.94 1.67 13.21 3.69 13.22 6C13.22 6.05 13.22 6.11 13.23 6.17C16.87 7.06 18.5 9.25 18.5 12.28C18.54 15.31 16.14 18.64 12.09 18.65C8.82 18.66 5.41 15.86 5.39 11.37C5.38 8.4 7 5.54 9.04 3.85C11.04 2.19 13.77 1.13 16.25 1.12Z';
const tile = { width: 56, height: 56, borderRadius: 12, background: '#fff', display: 'grid', placeItems: 'center', flex: 'none' };
const box = { border: '1px solid var(--line)', borderRadius: 14, padding: 14, gap: 10 };
const wide = { width: '100%' };

// The popup opens by itself once for each account, ever: it is written on the account, so another device knows too
const seenHere = id => `donate:${id}`;
export async function donateDue(me) {
  try { if (localStorage.getItem(seenHere(me.id))) return ''; } catch { return ''; }
  const { data } = await sb.auth.getUser();
  return data?.user && !data.user.user_metadata?.donate_seen && 'donate:auto';
}
// a lost note must never get in the student's way
const note = closed => rpc('support_seen', { p_closed: closed }).catch(() => {});
const seen = id => { try { localStorage.setItem(seenHere(id), '1'); } catch { /* private window */ } sb.auth.updateUser({ data: { donate_seen: true } }).catch(() => { /* this device still remembers */ }); };

// The words and the two ways of paying, shown by the popup and by the card on the support page
function Pay() {
  const [amount, setAmount] = useState(10), [said, setSaid] = useState('');
  const code = `*9*7*${NUMBER}*${amount}#`;
  const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); setSaid(done); } catch { setSaid('النسخ ماشتغلش. دوس على الرقم مطوّل وانسخه.'); } };
  const number = <button className="btn gh" style={wide} onClick={() => copy(NUMBER, 'الرقم اتنسخ')}>انسخ الرقم</button>;
  return <>
    <div className="col" style={{ gap: 6, textAlign: 'center' }}>
      <p>لو فادك وحابب تساعد في مصاريف تشغيله وتطويره، تقدر تدعمه بأي مبلغ، <strong>حتى لو جنيه واحد</strong> 🪙 مفيش مبلغ قليل، وكل جنيه بيفرق.</p>
      <p className="mut">ده اختياري تمامًا، ومش هيفرق في نقطك ولا في أي حاجة على الموقع.</p>
    </div>
    <p dir="ltr" className="en" style={{ textAlign: 'center', fontSize: 30, fontWeight: 700, letterSpacing: 2, userSelect: 'all' }}>{NUMBER}</p>
    <section className="col" style={box} aria-label="InstaPay">
      <div className="row" style={{ gap: 12 }}><span style={tile}><img src={instapay} alt="" style={{ width: 46, height: 46, objectFit: 'contain' }} /></span><div><h3 className="en">InstaPay</h3><p className="mut">تنفع بأي مبلغ.</p></div></div>
      {INSTAPAY_LINK ? <><a className="btn" style={{ ...wide, textDecoration: 'none' }} href={INSTAPAY_LINK} target="_blank" rel="noopener noreferrer">افتح انستاباي وحوّل</a>{number}</>
        : <><p>افتح انستاباي، اختار التحويل لرقم موبايل، والزق الرقم.</p>{number}</>}
    </section>
    <section className="col" style={box} aria-label="Vodafone Cash">
      <div className="row" style={{ gap: 12 }}><span style={tile}><svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true" fill="#e60000"><path d={CASH} /></svg></span><div><h3 className="en">Vodafone Cash</h3><p className="mut">أقل تحويل 5 جنيه، ومن خط فودافون عليه محفظة.</p></div></div>
      {!CODE_TRIED ? <><p>اطلب <span dir="ltr" className="en" style={{ direction: 'ltr', unicodeBidi: 'isolate' }}>*9*7#</span> على موبايلك، اختار تحويل الأموال، والزق الرقم.</p>{number}</> : <>
      <div role="group" aria-label="المبلغ بالجنيه" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8 }}>{AMOUNTS.map(a => <button key={a} className={amount === a ? 'btn' : 'btn gh'} aria-pressed={amount === a} onClick={() => { setAmount(a); setSaid(''); }} style={{ padding: '4px 0', minHeight: 44 }}>{a} ج</button>)}</div>
      {PHONE && !IOS ? <><a className="btn" style={{ ...wide, textDecoration: 'none' }} href={`tel:${code.replace('#', '%23')}`}>افتح الكود في التليفون</a><p className="mut">هيفتح الاتصال والكود مكتوب. دوس اتصال، وأكد بالرقم السري بتاعك.</p></>
        : <><button className="btn" style={wide} onClick={() => copy(code, 'الكود اتنسخ')}>انسخ كود التحويل</button><p className="mut">{IOS ? 'الآيفون مابيسمحش للمواقع تفتح الكود. انسخه، والزقه في الاتصال، ودوس اتصال.' : 'اكتب الكود ده في الاتصال على موبايلك.'}</p></>}
      <p dir="ltr" className="en mut" style={{ textAlign: 'center', userSelect: 'all' }}>{code}</p>
      </>}
    </section>
    <p role="status" style={{ textAlign: 'center', color: 'var(--ok)', fontWeight: 600, marginBlock: said ? 0 : -7 }}>{said}</p>
    <p className="mut" style={{ textAlign: 'center' }}>ودعوة حلوة أو إنك تبعته لصاحبك دعم كبير برضه 🙏</p>
  </>;
}
const TITLE = 'الموقع مجاني وهيفضل مجاني لكل الناس 💙';
export const DonateCard = () => <section className="card col" style={{ gap: 14 }} aria-labelledby="donate-card"><h2 id="donate-card">ادعم الموقع 🤍</h2><p style={{ textAlign: 'center', fontWeight: 600 }}>{TITLE}</p><Pay /></section>;
export function Donate({ me, close: shut, auto }) {
  const close = () => { if (auto) note(true); shut(); };
  useEffect(() => { seen(me); if (auto) note(false); const k = e => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return <div className="veil pop" onClick={e => e.target === e.currentTarget && close()}><div role="dialog" aria-modal="true" aria-labelledby="donate-title" className="card col" style={{ margin: 'auto', maxWidth: 460, width: '100%', padding: '22px 18px', gap: 14, position: 'relative' }}>
    <button onClick={close} aria-label="اقفل" style={{ position: 'absolute', top: 8, insetInlineEnd: 8, width: 44, height: 44, fontSize: 26, color: 'var(--mut)' }}>×</button>
    <h2 id="donate-title" className="ruq" style={{ fontSize: 25, textAlign: 'center', paddingInline: 34 }}>{TITLE}</h2>
    <Pay />
    <button onClick={close} style={{ alignSelf: 'center', minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 }}>مش دلوقتي</button>
  </div></div>;
}
