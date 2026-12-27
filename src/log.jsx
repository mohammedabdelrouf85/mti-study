import UPDATES from 'virtual:updates';
import { Boxes } from './stats.jsx';
import { num } from './ui.jsx';
import { EN } from './lang.js';

// The site's updates, a tab of the admin page. The list and its times come from updates/ (scripts/updates.js). Times are Cairo's.
const KIND = { n: 'جديد', i: 'تحسين', f: 'إصلاح', c: 'محتوى' };
const say = (at, o) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { ...o, timeZone: 'Africa/Cairo' }).format(new Date(at));
const day = at => say(at, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const time = at => say(at, { hour: 'numeric', minute: '2-digit', second: '2-digit' });

export function UpdatesLog() {
  const days = [];
  for (const x of UPDATES) { const d = x.at ? day(x.at) : ''; if (days.at(-1)?.d !== d) days.push({ d, list: [] }); days.at(-1).list.push(x); }
  const timed = UPDATES.filter(x => x.at), first = timed.at(-1), last = timed[0];
  return <>
    <Boxes list={[['كل التحديثات', num(UPDATES.length)], ['أول نزول للموقع', say(first.at, { day: 'numeric', month: 'long' }), time(first.at)], ['آخر تحديث', say(last.at, { day: 'numeric', month: 'long' }), time(last.at)]]} />
    <p className="mut">الأحدث فوق. المواعيد بتوقيت القاهرة.</p>
    {days.map(({ d, list }) => <section key={d} className="card"><div className="row sp wrap" style={{ gap: '2px 12px' }}><h2>{d || 'لسه مانزلش'}</h2><span className="mut">{num(list.length)} تحديث</span></div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{list.map(x => <li key={x.en} className="line col" style={{ gap: 6 }}>
        <div className="row wrap" style={{ gap: 8 }}><span className="chip">{KIND[x.kind]}</span><span className="mut">{x.at ? `${d}، ${time(x.at)}` : ''}</span></div>
        <strong style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{EN ? x.en || x.ar : x.ar}</strong></li>)}</ul></section>)}
  </>;
}
