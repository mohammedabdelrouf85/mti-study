import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ICONS } from './icons.js';
import { roll } from './motion.js';
import { EN, setLang } from './lang.js';
import { usePic, useOwner, picFile } from './pics.js';
export const Icon = ({ n, s = 20 }) => <svg viewBox="0 0 24 24" width={s} height={s} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none', ...(EN && n === 'back' && { transform: 'scaleX(-1)' }) }}><path d={ICONS[n]} /></svg>;
const TONES = ['#e9b44c', '#7fb7a3', '#d98c7a', '#9db4d8', '#c9c2ae', '#b98fb3', '#8fc1d4', '#d9b48c'];
export function Avatar({ u = '', s = 40 }) {
  const k = usePic(u), t = TONES[[...u].reduce((n, c) => n + c.charCodeAt(0), 0) % 8];
  return <span aria-hidden="true" style={{ width: s, height: s, borderRadius: '50%', flex: 'none', display: 'grid', position: 'relative', overflow: 'hidden', placeItems: 'center', background: t, color: '#1c2420', fontWeight: 700, fontSize: s * .44, lineHeight: 1 }}>{u.slice(0, 1).toUpperCase()}{k && <img src={picFile(k)} alt="" width={s} height={s} onError={e => { e.currentTarget.style.display = 'none'; }} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />}</span>;
}
// beside the name of the owner of the site, wherever a name appears. small: the crown alone, for a tight place
export function Owner({ u, small }) {
  if (!useOwner(u)) return null;
  return <span className={small ? 'owner small' : 'owner'} role="img" aria-label="الأونر" title="الأونر"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="currentColor"><path d="M3 7.5 7.6 11 12 4l4.4 7L21 7.5 19.2 17H4.8zM5 18.5h14V21H5z" /></svg>{!small && <span aria-hidden="true">الأونر</span>}</span>;
}
export const Html = ({ h, as: T = 'div', ...p }) => EN && p.lang === 'ar' ? null : <T {...p} dangerouslySetInnerHTML={{ __html: h }} />;   // the Arabic half of a text is left out of the English version.
// a title is kept as [English, Arabic]: the one for this version
export const up = s => s[0].toUpperCase() + s.slice(1); // a sentence word at the start of a label
export const main = t => t[EN ? 0 : 1];
// the button that opens the site in the other language
export const Lang = p => <button lang={EN ? 'ar' : 'en'} aria-label={EN ? '\u0639\u0631\u0628\u064a' : 'English'} onClick={() => setLang(EN ? 'ar' : 'en')} {...p}>{EN ? '\u0639\u0631\u0628\u064a' : 'English'}</button>;
// Html: h always comes from format.js, which escapes it
export const Meter = ({ p, ...x }) => <span className="meter" style={{ display: 'block', width: '100%' }} {...x}><i style={{ '--p': p }} /></span>;
// a button that starts something over: the first press asks, the second one does it. Without a second press it goes back by itself
export function Sure({ children, ask, on, cls = 'btn gh', style }) {
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 5000); return () => clearTimeout(t); }, [sure]);
  return <button className={cls} style={{ ...style, ...(sure && { borderColor: 'var(--red)' }) }} aria-live="polite" onClick={() => { if (sure) { setSure(false); on(); } else setSure(true); }}>{sure ? ask : children}</button>;
}
export const Seg = ({ items, v, set, wrap }) => <div className={wrap ? 'seg wrap' : 'seg'}>{items.map(([k, n]) => <button key={k} aria-pressed={v === k} onClick={() => set(k)}>{n}</button>)}</div>;
export const num = n => (n || 0).toLocaleString('en');
// a number that runs to its new value. The first seconds of a visit only bring the page up to date, so nothing is shown as earned then
export function Count({ n = 0 }) {
  const el = useRef(null), was = useRef(n);
  useLayoutEffect(() => { const from = was.current; was.current = n; if (from !== n) return roll(el.current, from, n, num, performance.now() > 9000); }, [n]);
  return <span className="num en"><span ref={el}>{num(n)}</span></span>;
}
// the shape of what is coming, while it is on its way
// bad: why it did not come. again: asks for it once more
export const Wait = ({ say = 'ثواني...', n = 4, bad, again }) => bad ? <div className="row wrap" role="alert"><p>{bad}</p>{again && <button className="btn gh" onClick={again}>جرّب تاني</button>}</div> : <div className="bones" role="status" aria-label={say}>{Array.from({ length: n }, (_, i) => <div key={i} className="bone" style={{ width: `${[62, 100, 88, 74][i % 4]}%`, height: i ? 18 : 30 }} />)}</div>;
// the time left of a question. left: seconds at the start of it, held: it was answered
export const Drain = ({ left, of, low, held }) => <div className={`drain ${low ? 'low' : ''} ${held ? 'held' : ''}`} aria-hidden="true"><i style={{ '--left': `${left}s`, '--gone': `${100 - 100 * Math.min(left, of) / of}%` }} /></div>;
export const pts = n => `${num(n)} ${n > 2 && n < 11 ? 'نقط' : 'نقطة'}`;
export function ago(s) {
  if (s < 120) return 'أونلاين';
  const m = Math.floor(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return m < 60 ? `من ${m} د` : h < 24 ? (h === 1 ? 'من ساعة' : h === 2 ? 'من ساعتين' : `من ${h} ${h < 11 ? 'ساعات' : 'ساعة'}`) : d === 1 ? 'من يوم' : d === 2 ? 'من يومين' : `من ${d} ${d < 11 ? 'أيام' : 'يوم'}`;
}
export function dur(s = 0) {   // time that was really measured
  const m = Math.floor(s / 60), h = Math.floor(m / 60);
  return !s ? '0 دقيقة' : m < 1 ? 'أقل من دقيقة' : h ? `${h} س${m % 60 ? ` و${m % 60} د` : ''}` : `${m} ${m > 2 && m < 11 ? 'دقايق' : 'دقيقة'}`;
}
export const LEVEL = { 1: 'متوقع جدًا', 2: 'متوقع', 3: 'أقل توقعًا' };
export const FAIL = { ask_self: 'مش هينفع تسأل نفسك. اكتب اسم حد تاني.', ask_closed: 'مابيستقبلش أسئلة دلوقتي. اسأل حد تاني.', ask_blocked: 'انت مانعه يسألك. اسمحله الأول من تحت.', ask_limit: 'سألت 5 أسئلة النهارده. كمّل بكرة.', ask_pair: 'عندك سؤالين عنده لسه ماجاوبش عليهم. استنى رده.', ask_busy: 'عنده أسئلة كتير مستنية. اسأل حد تاني.', ask_gone: 'السؤال ده اتغير أو اتمسح.', bad_ask: 'اكتب سؤالك الأول، وماتزيدش عن 300 حرف.', bad_answer: 'اكتب إجابتك الأول، وماتزيدش عن 500 حرف.', chal_late: 'الوقت الفاضل مايكفيش عشان تخلّص التحدي ده.', chal_gone: 'التحدي ده مابقاش موجود.', chal_one: 'عندك تحدي مع نفسك شغال. خلّصه أو اخرج منه الأول.', chal_bad: 'راجع الساعات والأيام والتواريخ.', wheel_open: 'خلص التحدي اللي معاك الأول.', wheel_none: 'لسه مفيش لفة. ذاكر كمان شوية.', goal_small: 'الهدف صغير أوي. زوّده شوية.', goal_paid: 'خلصت هدف النهارده خلاص.', goal_down: 'مش هينفع تصغّر الهدف النهارده.', goal_bad: 'راجع أرقام الهدف.', friend_self: 'مش هينفع تضيف نفسك. اكتب اسم حد تاني.', friend_no: 'طلبك اللي فات ماتقبلش. لو حابب يضيفك، هو اللي يبعتلك.', friend_again: 'لغيت الطلب ده النهارده. ابعته تاني بكرة.', friend_open: 'عندك 20 طلب مستنيين رد. استنى حد منهم يرد أو الغي طلب.', friend_day: 'بعت 20 طلب النهارده. كمّل بكرة.', friend_full: 'فيه حد فيكم وصل لـ 50 صاحب، وده أكتر عدد.', friend_gone: 'الموضوع ده اتغير. حدّثنا الصفحة.', note_contact: 'النوتة المشتركة ماينفعش يبقى فيها رقم موبايل أو إيميل أو لينك حساب. شيله وجرّب تاني.', note_lewd: 'فيه كلام مش لائق في النوتة دي، فماينفعش تتشارك. شيله وجرّب تاني.', note_dating: 'المشاركة هنا للمذاكرة بس، مش للتعارف. شيل الكلام ده وجرّب تاني.', note_insult: 'فيه كلمة فيها إهانة في النوتة دي، فماينفعش تتشارك. شيلها وجرّب تاني.', note_politics: 'مفيش كلام في السياسة هنا، فالنوتة دي ماينفعش تتشارك. لو ده من المنهج، كلّمنا من صفحة الدعم.', note_care: 'سلامتك أهم من أي امتحان. لو بتفكر تأذي نفسك، كلّم دلوقتي حد بتثق فيه من أهلك أو أصحابك، أو دكتور نفسي. ولو في خطر دلوقتي روح أقرب مستشفى. النوتة ماتشاركتش ومحدش قراها.', bad_post: 'اكتب كلامك الأول، وماتزيدش عن 200 حرف.', post_gone: 'البوست ده مابقاش موجود. حدّث الصفحة.', post_limit: 'وصلت لحد النهارده. كمّل بكرة.', post_same: 'كتبت نفس الكلام ده قبل كده النهارده.', bad_note: 'اكتب النوتة الأول، وماتزيدش عن 5000 حرف.', note_limit: 'وصلت لـ 100 نوتة. امسح حاجة قديمة الأول.', net: 'النت فصل. جرّب تاني.', wrong: 'اسم المستخدم أو الباسورد غلط.', wrong_now: 'الباسورد الحالي غلط.', same_password: 'ده نفس الباسورد الحالي. اختار واحد تاني.', weak: 'الباسورد ده سهل. اختار واحد أقوى.', taken: 'الاسم ده متاخد. اختار اسم تاني.', username: 'اسم المستخدم من 3 لـ 20 حرف إنجليزي أو رقم، ومن غير مسافات.', password: 'الباسورد لازم يبقى 8 حروف أو أكتر.', code: 'الاسم أو الكود غلط. راجعهم وجرّب تاني.', phone: 'اكتب رقم مصري صح، زي 01012345678.', slow: 'محاولات كتير. استنى شوية وجرّب تاني.', server: 'حصلت مشكلة عندنا. جرّب كمان دقيقة.', not_google: 'ادخل بجوجل من الأول.', photo: 'الصورة ماترفعتش. جرّب صورة تانية.', name: 'الاسم ده مش مقبول. اكتب اسمك الحقيقي بالإنجليزي، زي ahmed أو menna_ali.', no_student: 'مالقيناش الطالب ده. ممكن يكون غيّر اسمه أو مسح حسابه.', bad_notice: 'اكتب الرسالة الأول، وماتزيدش عن 1000 حرف.', ticket_limit: 'بعتّ رسايل كتير النهارده. كمّل بكرة.', bad_ticket: 'اكتب رسالتك الأول، وماتزيدش عن 1000 حرف.', bad_item: 'الحاجة دي اتغيرت أو اتشالت. حدّث الصفحة.', bad_feedback: 'اختار النجوم الأول، وماتزيدش عن 1000 حرف.', name_same: 'ده اسمك دلوقتي. اكتب اسم تاني.', name_slow: 'غيّرت اسمك كتير النهارده. جرّب بكرة.', name_gone: 'الطلب ده اتغير أو اتلغى. حدّثنا الصفحة.', name_taken: 'الاسم ده بقى مع طالب تاني. ارفض الطلب وهو يختار غيره.', bad_gender: 'اختار ولد أو بنت.', duel_self: 'مش هينفع تتحدى نفسك. اختار حد تاني.', duel_open: 'عندك 5 تحديات مفتوحة. خلّص منهم الأول.', duel_day: 'بعت 10 تحديات النهارده. كمّل بكرة.', duel_pair: 'فيه تحدي مفتوح بينكم. خلّصوه الأول.', duel_again: 'كفاية تحديات للشخص ده النهارده. اختار حد تاني.', duel_code: 'الكود ده غلط أو وقته خلص.', duel_taken: 'حد تاني دخل التحدي ده قبلك.', duel_gone: 'التحدي ده مابقاش موجود.', duel_over: 'التحدي ده اتقفل، أو السؤال اتجاوب من جهاز تاني.', duel_started: 'التحدي بدأ خلاص، مش هينفع يتلغى.', no_session: 'ادخل من الأول وجرّب تاني.', essay_unread: 'مقدرناش نقرا إجابة في الصورة. صوّرها من قريب وفي نور أحسن.', essay_busy: 'خدمة التصحيح مشغولة أو خلص حدها المجاني النهارده. جرّب بعد شوية، والمحاولة دي ماتحسبتش عليك.', essay_wait: 'لسه بنصحح الإجابة اللي فاتت. استنى دقيقة.', essay_limit: 'خلصت محاولات التصحيح بتاعة النهارده. ارجع بكرة.', bad_typed: 'اكتب إجابتك الأول، وماتزيدش عن 4000 حرف.', essay_off: 'التصحيح لسه ماشتغلش. جرّب بعدين.' };
export const Gender = ({ v, set, busy }) => <div className="seg" role="group" aria-label="ولد ولا بنت">{[['m', 'ولد'], ['f', 'بنت']].map(([k, n]) => <button key={k} type="button" aria-pressed={v === k} disabled={busy} onClick={() => set(k)}>{n}</button>)}</div>;
export const failText = e => FAIL[e?.message] || FAIL.net;
