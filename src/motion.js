// The movement that CSS cannot do alone. Everything here moves only transform, opacity and clip-path, so the graphics card does it at the full rate of the screen.
// Nothing here is needed for a page to work: a device that asks for less motion, or an old browser, simply gets the end state.
const still = matchMedia('(prefers-reduced-motion:reduce)');
export const calm = () => still.matches || !Element.prototype.animate;
const OUT = 'cubic-bezier(.22,1,.36,1)', IN = 'cubic-bezier(.5,0,.75,0)';
const run = (el, frames, o) => { try { return el.animate(frames, o); } catch { return null; } };

// the chosen mark of a row of buttons slides from the old one to the new one. [the row, its mark]
const ROWS = [['.seg', '::before'], ['.top nav', '::after'], ['.tabs', '::before']];
function glide(list) {
  const on = [], off = [];
  for (const m of list) { const now = m.target.getAttribute(m.attributeName), yes = now === 'true' || now === 'page', was = m.oldValue === 'true' || m.oldValue === 'page'; if (yes && !was) on.push(m.target); else if (was && !yes) off.push(m.target); }
  for (const b of on) {
    const row = ROWS.find(r => b.parentElement?.matches(r[0])), a = row && off.find(x => x.parentElement === b.parentElement); if (!a) continue;
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); if (!p.width || !q.width) continue;
    run(b, [{ transform: `translate(${p.left - q.left}px,${p.top - q.top}px) scale(${p.width / q.width},${p.height / q.height})` }, { transform: 'none' }], { duration: 380, easing: OUT, pseudoElement: row[1] });
    if (row[0] === '.seg' && b.parentElement.scrollWidth > b.parentElement.clientWidth) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }
}

// what closes leaves softly. React has already let go of the box, so it comes back for a moment only to be seen
const BOXES = '.veil,.scrim,.modal,.sheetbox,.zoom,.tourveil,.toast,.popup,.panel';
function leave(el) {
  const app = document.querySelector('.app'); if (!app || el.isConnected || el.gone) return;
  el.gone = true; el.inert = true; el.setAttribute('aria-hidden', 'true'); el.classList.add('gone'); app.append(el);
  const veil = el.matches('.veil,.scrim,.modal,.sheetbox,.zoom,.tourveil'), low = el.matches('.toast'), o = { duration: 200, easing: 'ease-out', fill: 'forwards' };
  if (veil && el.firstElementChild && !el.matches('.zoom')) run(el.firstElementChild, [{ transform: 'none' }, { transform: 'translateY(10px) scale(.97)' }], o);
  const a = run(el, veil ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${low ? 14 : -10}px) scale(.97)` }], o), end = () => el.remove(); setTimeout(end, 260); a?.finished.then(end, end);
}

let x = innerWidth / 2, y = 0;   // the last press
export function watch(root) {
  addEventListener('pointerdown', e => { x = e.clientX; y = e.clientY; }, { passive: true, capture: true });
  new MutationObserver(list => {
    if (calm()) return; const marks = [];
    for (const m of list) if (m.type === 'attributes') marks.push(m); else for (const n of m.removedNodes) if (n.nodeType === 1 && n.matches(BOXES)) leave(n);
    if (marks.length) glide(marks);
  }).observe(root, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['aria-pressed', 'aria-current'] });
}

// the new colours open as a circle from where the student pressed
export function reveal(change) {
  if (calm() || !document.startViewTransition || document.hidden) return change();
  const v = document.startViewTransition(change), r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  v.ready.then(() => run(document.documentElement, { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 620, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => { /* skipped: the colours changed anyway */ });
}

// the first half of turning a card, before its other side is shown
export const half = el => calm() || !el ? Promise.resolve() : run(el, [{ transform: 'perspective(1400px) rotateY(0)' }, { transform: 'perspective(1400px) rotateY(88deg)' }], { duration: 130, easing: IN, fill: 'forwards' })?.finished.catch(() => {}) ?? Promise.resolve();
// a card that was judged flies off to its side: a copy of it, so the next one is already there. way: 1 right, -1 left
export function toss(el, way) {
  if (calm() || !el) return; const r = el.getBoundingClientRect(), c = el.cloneNode(true); c.removeAttribute('id'); c.inert = true; c.setAttribute('aria-hidden', 'true'); c.classList.add('gone');
  Object.assign(c.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, minHeight: 0, margin: 0, zIndex: 6, pointerEvents: 'none' }); el.closest('.app').append(c);
  const end = () => c.remove(); setTimeout(end, 520); run(c, [{ transform: 'none', opacity: 1 }, { transform: `translate(${way * Math.min(innerWidth, 620) * .8}px,-24px) rotate(${way * 11}deg)`, opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' })?.finished.then(end, end);
}

// a number runs to its new value. earned: also shows what was added, over it
export function roll(el, from, to, show, earned) {
  if (calm() || document.hidden) return () => {};
  const t0 = performance.now(), T = Math.min(1100, 450 + Math.abs(to - from) * 4); let f = requestAnimationFrame(function go(t) { const p = Math.min(1, Math.max(0, t - t0) / T); el.textContent = show(Math.round(from + (to - from) * (1 - (1 - p) ** 4))); if (p < 1) f = requestAnimationFrame(go); });
  el.textContent = show(from);
  if (earned && to > from) { const b = document.createElement('b'), box = el.parentElement; b.className = 'plus'; b.textContent = `+${show(to - from)}`; box.append(b); const end = () => b.remove(); setTimeout(end, 1500); run(b, [{ transform: 'translate(-50%,6px) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,14px) scale(1.1)', opacity: 1, offset: .2 }, { transform: 'translate(-50%,18px) scale(1)', opacity: 1, offset: .65 }, { transform: 'translate(-50%,34px) scale(.9)', opacity: 0 }], { duration: 1400, easing: 'ease-out', fill: 'both' }); run(box.closest('.chip') || box, [{ transform: 'none' }, { transform: 'scale(1.1)' }, { transform: 'none' }], { duration: 420, easing: OUT }); }
  return () => { cancelAnimationFrame(f); el.textContent = show(to); };
}
