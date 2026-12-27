import { useEffect, useRef, useState } from 'react';
import { rpc } from './api.js';
import { Meter, num, pts, dur, FAIL } from './ui.jsx';

// The luck wheel. The server says where it stops; the page only turns the picture to that slice.
const SHORT = { mcq: 'MCQ', tf: 'صح وغلط', cards: 'كروت', solve: 'أسئلة', time: 'دقيقة' };
const COLORS = ['#f6d860', '#9fc6e8', '#e0a173', '#93e3b4', '#d9b8e8', '#d9dfdc'];
const say = t => t.what === 'mcq' ? `حل ${t.need} أسئلة MCQ جديدة صح` : t.what === 'tf' ? `حل ${t.need} أسئلة صح وغلط جديدة صح` : t.what === 'cards' ? `قلّب وقيّم ${t.need} كارت`
  : t.what === 'solve' ? `حل ${t.need} سؤال جديد صح` : `ذاكر ${t.need / 60} دقيقة كمان`;
const least = s => s === 60 ? 'دقيقة واحدة' : s === 120 ? 'دقيقتين' : '3 دقايق';
const at = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`; };

// compact: on a subject page the box shows only when there is a spin or a challenge
export function WheelCard({ app, compact }) {
  const [v, setV] = useState(null), [turn, setTurn] = useState(null), [busy, setBusy] = useState(false), [rolling, setRolling] = useState(false), [bad, setBad] = useState(''), done = useRef(null);
  const take = x => { setV(x); if (x.got) app.refresh(); };
  useEffect(() => {
    let on = true;
    // the seconds not sent yet go first, so the count is up to date
    const load = () => app.flush().then(() => rpc('wheel_state')).then(x => on && take(x)).catch(() => { /* no line, or a database without it yet: no box */ });
    load(); const i = setInterval(() => !document.hidden && load(), 30000);
    return () => { on = false; clearInterval(i); clearTimeout(done.current); };
  }, []);
  if (!v || compact && !v.left && !v.open && !rolling) return null;

  const n = v.tasks.length, step = 360 / n, open = rolling ? null : v.open;
  const resting = v.open ? v.open.task : v.last, deg = turn ?? (resting == null ? 0 : 360 - (resting + .5) * step);
  const spin = async () => {
    setBusy(true); setBad('');
    try {
      await app.flush(); const x = await rpc('wheel_spin');
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      setRolling(!still); setTurn(Math.ceil(deg / 360) * 360 + 1800 - (x.open.task + .5) * step); take(x);
      if (!still) done.current = setTimeout(() => setRolling(false), 4200);
    } catch (e) { setBad(FAIL[e?.message] || FAIL.net); rpc('wheel_state').then(take).catch(() => {}); }
    setBusy(false);
  };
  const toNext = v.hour - v.secs % v.hour, full = v.used + v.left >= v.max;
  return <section className="card col" aria-label="عجلة الحظ" style={{ gap: 14 }}>
    <div className="row sp wrap"><h2>عجلة الحظ</h2>{v.won > 0 && <span className="chip" style={{ fontSize: 14 }}>كسبت منها النهارده {pts(v.won)}</span>}</div>
    <div className="row wrap" style={{ gap: 20, justifyContent: 'center' }}>
      <div style={{ position: 'relative', width: 200, height: 200, flex: 'none' }} dir="ltr">
        <svg viewBox="0 0 200 200" width="200" height="200" aria-hidden="true" style={{ transform: `rotate(${deg}deg)`, transition: rolling ? 'transform 4s cubic-bezier(.15,.8,.2,1)' : 'none' }}>
          {v.tasks.map((t, i) => <g key={i}>
            <path d={`M100 100L${at(96, i * step)}A96 96 0 0 1 ${at(96, (i + 1) * step)}Z`} fill={COLORS[i]} stroke="#17302b" strokeWidth="1.5" />
            <g transform={`rotate(${(i + .5) * step} 100 100)`} fill="#17302b" textAnchor="middle" fontWeight="700"><text x="100" y="34" fontSize="20">{t.what === 'time' ? t.need / 60 : t.need}</text><text x="100" y="50" fontSize="11">{SHORT[t.what]}</text></g>
          </g>)}
          <circle cx="100" cy="100" r="14" fill="#17302b" />
        </svg>
        <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" style={{ position: 'absolute', top: -10, left: 85 }}><path d="M12 22L4 4h16z" fill="var(--red)" stroke="var(--card)" strokeWidth="2" strokeLinejoin="round" /></svg>
      </div>
      <div className="col" style={{ gap: 10, flex: '1 1 220px', minWidth: 0 }} aria-live="polite">
        {rolling ? <p>العجلة بتلف...</p>
          : open ? <>
            <strong style={{ fontSize: 19 }}>تحديك: {say(open)}</strong>
            <p>مكافأته <strong>{pts(open.pts)}</strong>، وبيخلص الساعة 12 بالليل.</p>
            {open.what === 'time' ? <><Meter p={Math.floor(100 * open.have / open.need)} /><span className="mut">ذاكرت {dur(open.have)} من {open.need / 60} دقيقة</span></>
              : <><Meter p={Math.floor(100 * open.have / open.need)} /><span className="mut">عملت {num(open.have)} من {num(open.need)}</span>
                {open.secs < open.min && <span className="mut">ولازم تكون ذاكرت {least(open.min)} على الأقل من ساعة ما لفّيت.</span>}</>}
          </> : v.left > 0 ? <>
            <strong style={{ fontSize: 19 }}>{v.left === 1 ? 'ليك لفة واحدة' : v.left === 2 ? 'ليك لفتين' : `ليك ${v.left} لفات`}</strong>
            <button className="btn" disabled={busy} onClick={spin}>لف العجلة</button>
          </> : full ? <p>خلصت لفات النهارده. تعالى بكرة.</p>
            : <><strong style={{ fontSize: 19 }}>فاضل {dur(Math.ceil(toNext / 60) * 60)} مذاكرة على اللفة الجاية</strong><Meter p={Math.floor(100 * (v.secs % v.hour) / v.hour)} /></>}
        {bad && <p role="alert" style={{ color: 'var(--red)' }}>{bad}</p>}
      </div>
    </div>
    <p className="mut" style={{ fontSize: 14 }}>كل ساعة مذاكرة فعلية في اليوم بلفة، لحد {v.max} لفات. النقط على إنك تخلص التحدي، مش على اللفة.</p>
  </section>;
}
