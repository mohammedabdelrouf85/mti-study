import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { Wait, num, dur, failText } from './ui.jsx';
import { restore } from './spot.js';
import { pct } from './stats.jsx';
import { Notes } from './notes.jsx';

// The first tab of the analysis page: the numbers that used to open the admin page. The server refuses them to anyone else.
// A box with a list behind it opens that list on the admin page, where the accounts are managed
const OPENS = { 0: ['users', 'all'], 1: ['online'], 3: ['users', 'today'], 7: ['users', 'gone'] };
export function Overview({ app }) {
  const [v, setV] = useState(null), [bad, setBad] = useState('');
  const load = () => rpc('admin_view').then(x => { setV(x); setBad(''); }).catch(e => setBad(failText(e)));
  useEffect(() => { load(); const i = setInterval(() => !document.hidden && load(), 30000); return () => clearInterval(i); }, []);
  if (!v) return <Wait bad={bad} again={load} />;
  const big = [['كل اليوزرز', v.users, `${v.new_today} جديد النهارده`], ['أونلاين دلوقتي', v.online, `${pct(v.online, v.users)}% من اليوزرز`], ['أوفلاين', v.users - v.online, ''], ['دخلوا النهارده', v.active_today, ''], ['مذاكرة النهارده', dur(v.secs_today), 'مجموع كل الطلاب'], ['موبايل / لابتوب', `${v.phones} / ${v.laptops}`, 'آخر جهاز استخدموه'], ['الأدمنز', v.admins, ''], ['حسابات اتمسحت', v.deleted, '']];
  const open = ([tab, view]) => { app.go('admin'); restore({ 'admin.tab': tab, ...(view && { 'admin.view': view }) }, 0); };
  return <><div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(150px,45%),1fr))', gap: 20 }}>{big.map(([a, b, c], i) => { const to = OPENS[i], Box = to ? 'button' : 'div'; return <Box key={a} {...(to && { onClick: () => open(to), style: { textAlign: 'start', display: 'flex', flexDirection: 'column' } })}><div className="mut" style={to && { textDecoration: 'underline', textUnderlineOffset: 5 }}>{a}</div><strong style={{ display: 'block', fontSize: i < 3 ? 40 : 28, lineHeight: 1.3, color: i === 1 ? 'var(--ok)' : 'inherit' }}>{b}</strong><div className="mut">{c}</div></Box>; })}</div>
    <Notes /></>;
}
