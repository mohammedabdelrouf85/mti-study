import { useEffect, useState } from 'react';
import { rpc } from './api.js';
import { SUBJECTS, at } from './pages.jsx';
import { Icon } from './ui.jsx';

// What leads to the closing page (closing-page.jsx) after the last final: the popup, the card on the home page, and the admin's way in.
// Both majors finish at the end of the last final of the list. Before it nobody is asked; after it the server decides (0064_closing.sql).
export const allOver = () => Date.now() >= Math.max(...SUBJECTS.map(s => +at(s[1]))) + 2 * 36e5;

export function ClosingPopup({ app, close }) {
  useEffect(() => { rpc('closing_seen').catch(() => { /* it opens once more next time */ }); }, []);
  useEffect(() => { const k = e => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  return <div className="veil pop" onClick={e => e.target === e.currentTarget && close()}><div role="dialog" aria-modal="true" aria-labelledby="closing-title" className="card col" style={{ margin: 'auto', maxWidth: 440, width: '100%', gap: 16, textAlign: 'center', padding: '26px 22px' }}>
    <span aria-hidden="true" style={{ fontSize: 44, lineHeight: 1.2 }}>🎉</span>
    <div className="col" style={{ gap: 6 }}><h2 id="closing-title" className="ruq" style={{ fontSize: 34 }}>خلّصت امتحاناتك!</h2><p>جمعنالك مذاكرتك كلها على الموقع في صفحة واحدة، ومعاها كارت تشاركه مع صحابك.</p></div>
    <button className="btn" autoFocus onClick={() => { close(); app.go('closing'); }}>شوف ملخص الترم</button>
    <button onClick={close} style={{ alignSelf: 'center', minHeight: 44, textDecoration: 'underline', textUnderlineOffset: 5 }}>بعدين</button></div></div>;
}

export function ClosingCard({ app }) {
  const [on, setOn] = useState(false);
  useEffect(() => { if (allOver()) rpc('closing_ask').then(v => setOn(!!v)).catch(() => { /* not on this visit */ }); }, []);
  return on && <section className="card row sp wrap" style={{ borderColor: 'var(--pri)' }}><div style={{ flex: '1 1 240px' }}><h2>خلّصت امتحاناتك</h2><p className="mut">مذاكرتك كلها في أرقام، وكارت تشاركه مع صحابك.</p></div><button className="btn" onClick={() => app.go('closing')}>شوف ملخص الترم</button></section>;
}

export const ClosingPreview = ({ app }) => <section className="card row sp wrap"><div style={{ flex: '1 1 300px' }}><h3>صفحة ختام الامتحانات</h3><p className="mut">بتظهر لكل طالب لوحدها بعد آخر امتحان، يوم 12 يناير الساعة 12 الضهر. شوفها دلوقتي بأرقامك انت.</p></div>
  <div className="row wrap"><button className="btn gh" onClick={() => app.go('closing')}><Icon n="chart" />افتح الصفحة</button><button className="btn gh" onClick={() => app.setModal('closing')}>شوف البوب أب</button></div></section>;
