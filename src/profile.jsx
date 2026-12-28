import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { Wait, Icon, Avatar, Meter, num, failText, Owner } from './ui.jsx';
import { AboutChips } from './about.jsx';
import { SUBJECTS } from './pages.jsx';
import { OnProfile } from './challenges.jsx';
import { Badges } from './badges.jsx';
import { FriendButton } from './friends.jsx';
import { StudyStats } from './study-stats.jsx';

const pct = (a, b) => b ? Math.round(100 * a / b) : 0, sum = l => l.reduce((a, b) => a + b, 0), subjects = n => n === 1 ? 'مادة واحدة' : n === 2 ? 'مادتين' : `${n} مواد`;
const Boxes = ({ list }) => <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(140px,45%),1fr))', gap: 20 }}>{list.map(([a, b, c]) => <div key={a}><div className="mut">{a}</div><strong style={{ fontSize: 'clamp(21px,5.6vw,28px)', lineHeight: 1.35, display: 'block' }}>{b}</strong>{c && <div className="mut">{c}</div>}</div>)}</div>;

// What other students see, opened from the rankings. The student's own page is account.jsx.
export function Profile({ app }) {
  const { go, who } = app, own = !who || who === app.me.username, [v, setV] = useState(null), [bad, setBad] = useState(''), [again, setAgain] = useState(0);
  useEffect(() => { if (own) go('account'); }, [own]);
  useEffect(() => { if (own) return; let on = true; setV(null); setBad(''); rpc('profile', { p_name: who }).then(x => on && setV(x)).catch(e => on && setBad(e.message === 'no_student' ? 'البروفايل ده مش موجود. ممكن يكون اسمه اتغير أو مسح حسابه.' : failText(e))); return () => { on = false; }; }, [who, again]);
  const pal = v?.friend === 'yes', admin = app.me.admin && app.from, back = <button onClick={() => admin ? app.backToAdmin() : go(pal ? 'friends' : 'board')} className="row" style={{ gap: 6, minHeight: 44, color: 'var(--mut)', alignSelf: 'flex-start' }}><Icon n="back" s={18} />{admin ? 'الأدمن' : pal ? 'أصحابي' : 'الترتيب'}</button>;
  if (!v || own) return <>{back}<Wait bad={bad} again={() => setAgain(again + 1)} /></>;
  const list = SUBJECTS.filter(s => v.subs[s[4]]).sort((a, b) => v.subs[b[4]] - v.subs[a[4]]), rest = v.total - sum(Object.values(v.subs)), u = v.u, most = Math.max(rest, ...list.map(s => v.subs[s[4]]));
  return <>{back}
    <div className="row" style={{ gap: 16 }}><Avatar u={u} s={72} /><div><h1 className="en" style={{ textAlign: 'right', overflowWrap: 'anywhere' }}>{u}<Owner u={u} /></h1><AboutChips v={v} /></div></div>
    <div className="row wrap" style={{ gap: 14 }}><button className="btn" onClick={() => app.dare(v.u)}><Icon n="duo" />اتحداه</button><FriendButton key={v.u} app={app} u={v.u} s={v.friend} />{!app.focus && <button className="btn gh" onClick={() => app.askTo({ u: v.u })}><Icon n="help" />اسأله في مادة</button>}</div>
    <Badges who={v.u} />
    <Boxes list={[['كل النقط', num(v.total)], ['الترتيب الكلي', v.rank, `من ${num(v.people)}`], ['جمع نقط في', list.length ? subjects(list.length) : 'لسه مفيش', `من ${Object.keys(app.me.subs).length} مواد`]]} />
    <section className="card"><h2>النقط في كل مادة</h2>
      {list.map(([en, , , , k]) => <div key={k} className="line"><div className="row sp" style={{ paddingBottom: 6 }}><strong className="en" style={{ fontWeight: 600 }}>{en}</strong><strong className="en">{num(v.subs[k])}</strong></div><Meter p={pct(v.subs[k], most)} /></div>)}
      {rest > 0 && <div className="line"><div className="row sp" style={{ paddingBottom: 6 }}><span><strong style={{ fontWeight: 600 }}>نقط عامة</strong> <span className="mut">مش تابعة لمادة</span></span><strong className="en">{num(rest)}</strong></div><Meter p={pct(rest, most)} /></div>}
      {!v.total && <p className="mut" style={{ paddingTop: 10 }}>لسه مفيش نقط.</p>}</section>
    {v.stats && <section className="card col" style={{ gap: 16 }}><div className="row sp wrap"><h2>تحليل المذاكرة</h2>{v.stats.private && <span className="chip"><Icon n="lock" s={15} />مخبّي عن الطلاب، وانت شايفه كأدمن</span>}</div>
      {v.stats.hidden ? <p className="mut">التحليل ده مخبّي.</p> : <StudyStats s={v.stats} />}</section>}
    <OnProfile list={v.chals} go={go} /></>;
}
