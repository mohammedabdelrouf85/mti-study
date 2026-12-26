import { Component, lazy } from 'react';
import { slow } from './net.js';

// runs f when the page has been calm for a moment. Gives back what cancels it
export function idle(f, after = 2500) {
  let r = 0; const t = setTimeout(() => { if (window.requestIdleCallback) r = requestIdleCallback(f, { timeout: 4000 }); else f(); }, after);
  return () => { clearTimeout(t); if (r) cancelIdleCallback(r); };
}

// a page in its own file. A download that fails is tried once more
const files = [];
export function later(get, name, admin = 0) {
  let p = null; const bring = () => p ||= get().catch(() => new Promise(r => setTimeout(r, 900)).then(get)).catch(e => { p = null; throw Object.assign(e, { file: true }); });
  files.push([bring, admin]); return lazy(() => bring().then(m => ({ default: m[name] })));
}
// brings them all, one after the other, so a press opens a page with no wait
later.all = async admin => { if (slow()) return; for (const [bring, a] of files) if (!a || admin) try { await bring(); } catch { return; } };

const again = () => { try { const t = +sessionStorage.getItem('again') || 0; if (Date.now() - t < 60000) return false; sessionStorage.setItem('again', Date.now()); return true; } catch { return false; } };
// something broke in a page: say so with a way out, never a white screen. at: where the student is. Another page starts clean
export class Safe extends Component {
  state = { bad: null, at: this.props.at };
  static getDerivedStateFromError(bad) { return { bad }; }
  static getDerivedStateFromProps(p, s) { return p.at !== s.at ? { bad: null, at: p.at } : null; }
  componentDidCatch(e) { if (e?.file && navigator.onLine && again()) location.reload(); }   // the site was updated while it was open: its old files are gone, and a reload brings the new ones
  render() {
    if (!this.state.bad) return this.props.children;
    const box = <section className="card col" role="alert" style={{ alignItems: 'center', textAlign: 'center', padding: '36px 20px' }}><h2>{this.state.bad.file ? 'الصفحة مانزلتش' : 'حصلت مشكلة في الصفحة دي'}</h2><p>نقطك وإجاباتك محفوظة. حدّث الصفحة وكمّل من مكانك.</p><button className="btn" onClick={() => location.reload()}>حدّث الصفحة</button></section>;
    return this.props.whole ? <div className={`app look moon ${document.documentElement.classList.contains("light") ? "light" : ""}`} style={{ display: 'grid', placeItems: 'center', padding: 16 }}>{box}</div> : box;
  }
}

export const Lost = ({ again }) => <div className="card row sp wrap" role="status" style={{ padding: '10px 18px' }}><span className="row" style={{ gap: 10, flex: '1 1 240px' }}><span className="trying" aria-hidden="true"><i /><i /><i /></span>النت ضعيف أو فاصل. بنحاول نوصل لوحدنا.</span><button className="btn gh" onClick={again}>جرّب تاني</button></div>;
