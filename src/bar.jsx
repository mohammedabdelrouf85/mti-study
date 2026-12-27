import { I3 } from './fx.jsx';
import { useEffect, useRef, useState } from 'react';
import { EN, setLang } from './lang.js';
import { Dot } from './pages.jsx';
import { Icon, Avatar, num, ago } from './ui.jsx';

// something that opens from a button. It closes with Escape, or with a press anywhere else
export function useOpen() {
  const [on, set] = useState(false), box = useRef(null), btn = useRef(null);
  useEffect(() => {
    if (!on) return;
    const key = e => { if (e.key === 'Escape') { set(false); btn.current?.focus(); } }, out = e => !box.current?.contains(e.target) && set(false);
    addEventListener('keydown', key); addEventListener('pointerdown', out); return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', out); };
  }, [on]);
  return { on, set, box, btn };
}

// the menu under the student's own letter, in the bar of a laptop. On a phone the same things are in the account page
export function Me({ app }) {
  const { me, theme, setTheme } = app, { on, set, box, btn } = useOpen(), run = f => () => { set(false); f(); };
  return <div className="mine mebox" ref={box}><button ref={btn} className="mebtn" onClick={() => set(!on)} aria-expanded={on} aria-label="قايمة حسابي"><I3 n="user" /><Icon n="down" s={16} /></button>
    {on && <div className="memenu pop"><div className="mehead"><strong className="en">{me.username}</strong><span className="mut">{num(me.total)} نقطة</span></div>
      <button onClick={run(() => app.go('account'))}><Icon n="user" />حسابي</button>
      <button onClick={run(() => app.see(''))}><Icon n="cup" />بروفايلي</button>
      <button onClick={run(() => app.go('friends'))}><Icon n="duo" />أصحابي{me.friend_asks > 0 && !app.focus && <span className="chip en">{num(me.friend_asks)}</span>}</button>
      {!app.focus && <button onClick={run(() => app.askTo())}><Icon n="help" />اسأل زميلك{me.asks > 0 && <span className="chip en">{num(me.asks)}</span>}</button>}
      {!app.focus && <button onClick={run(() => app.go('posts'))}><Icon n="mail" />البوستات</button>}
      <button onClick={run(() => app.setModal('look'))}><Icon n="brush" />ثيم الموقع</button>
      <button onClick={run(() => setTheme(theme === 'light' ? 'dark' : 'light'))}><Icon n="sun" />{theme === 'light' ? 'الوضع الغامق' : 'الوضع الفاتح'}</button>
      <button onClick={() => setLang(EN ? 'ar' : 'en')} lang={EN ? 'ar' : 'en'}><Icon n="globe" />{EN ? '\u0639\u0631\u0628\u064a' : 'English'}</button>
      <button onClick={run(app.out)} style={{ color: 'var(--red)' }}><Icon n="out" />تسجيل الخروج</button></div>}</div>;
}

const DAY = 86400, SENT = 20;   // someone not seen for a day leaves the list. The server sends the 20 seen last

// who is here: a button in the bottom right corner with the number, and the names in a panel that grows out of it
export function Online({ app }) {
  const { people } = app, { on, set, box, btn } = useOpen(), here = people.list.filter(p => p.ago < 120), gone = people.list.filter(p => p.ago >= 120 && p.ago < DAY), more = people.online - here.length;
  const Person = (p, i) => <button key={p.u} style={{ '--i': i }} onClick={() => { set(false); app.see(p.u); }}><span className={`av ${p.ago < 120 ? '' : 'off'}`}><Avatar u={p.u} s={32} />{p.ago < 120 && <i><Dot on /></i>}</span><span className="nm"><span className="en">{p.u}</span>{p.ago >= 120 && <small>{ago(p.ago)}</small>}</span></button>;
  return <div className={`onbox ${on ? 'open' : ''}`} ref={box}>
    <div className="onpop" id="onpop" role="group" aria-label="مين أونلاين ومين أوفلاين">
      <h2><Dot on />أونلاين <span className="en">{people.online}</span></h2>{here.map(Person)}{more > 0 && <p className="mut">{`و${more} كمان`}</p>}
      {gone.length > 0 && <><h2 className="past"><Dot />أوفلاين {people.list.length < SENT && <span className="en">{gone.length}</span>}</h2>{gone.map((p, i) => Person(p, here.length + i))}</>}
    </div>
    <button ref={btn} className="onfab" onClick={() => set(!on)} aria-expanded={on} aria-controls="onpop" aria-label={`مين أونلاين: ${people.online}`}><span className="ic"><I3 n="people" /><Icon n="x" s={24} /></span><b className="en">{people.online}</b><span className="live" /></button>
  </div>;
}
