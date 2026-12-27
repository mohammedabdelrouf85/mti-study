// The opening screen of every load: a book opens, a pen writes in it, and the book grows until the student is inside it. 2.75 seconds.
// It is a plain file, read before the site itself, so it is on the screen while the site is still being downloaded.
// The site calls window.splashReady() when it has something to show. If that comes late, the pen keeps writing until then.
// It also guards the start. An iPhone opens a closed tab from a kept copy of the page, however old, and the files named in that copy may be gone
// since the last update: nothing would be drawn, on a white screen. This file has no hash in its name, so an old copy gets it too, and it asks for the new page.
(function () {
  if (window.top !== window.self) return;
  var TOTAL = 2750, LEAVE = 850, WAIT = 15000, start = performance.now(), root = document.documentElement;
  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  // the student's look, kept by src/looks.jsx for each account. No choice yet or nobody signed in: the moon, like the site (FIRST in looks.jsx)
  var user = ''; try { user = JSON.parse(get('dof3a')).user.id; } catch (e) { /* signed out */ }
  var light = get('theme') === 'light', rtl = get('lang') !== 'en', look = user && get('look:' + user);

  // background, cover, edge of the cover, sign on the cover, paper, its lines, ink, pen. Dark, then light
  var LOOKS = {
    def: [['#17382f', '#1d4a41', '#8b5e3a', '#f6d860', '#f7f5ea', '#c3d2ea', '#1f3fa8', '#f6d860'], ['#fffef8', '#1f3fa8', '#17224d', '#ffffff', '#fffef8', '#c3d2ea', '#1f3fa8', '#b9271b']],
    pitch: [['#18582e', 'repeating-linear-gradient(90deg,#17562c 0 16px,#1f7039 16px 32px)', '#ffffff', '#ffffff', '#f3f8f1', '#bcd6c2', '#17562c', '#ffe04a'], ['#94d585', 'repeating-linear-gradient(90deg,#1b6434 0 16px,#26824a 16px 32px)', '#14261b', '#ffffff', '#fbfdf9', '#bcd6c2', '#14509e', '#e0a800']],
    arcade: [['#08090d', 'linear-gradient(#ffffff12 50%,transparent 0) 0 0/100% 6px,#2a1d74', '#3fe5d0', '#ffe14d', '#e9ebff', '#b3b9e6', '#5a3fd6', '#ff4f9a'], ['#dedbd0', 'linear-gradient(#0f380f14 50%,transparent 0) 0 0/100% 6px,#a5bd2c', '#4a4860', '#0f380f', '#f3f0e6', '#c3c9a0', '#0f380f', '#a8123c']],
    race: [['#232427', 'linear-gradient(115deg,transparent 0 58%,#ff7a1f 58% 68%,transparent 68% 72%,#8fd0ec 72% 75%,transparent 75%),#123c56', '#f6f4f0', '#ffffff', '#f6f4f0', '#c5d3da', '#123c56', '#ff8a35'], ['#cfd6da', 'linear-gradient(115deg,transparent 0 58%,#ff7a1f 58% 68%,transparent 68% 72%,#12344a 72% 75%,transparent 75%),#a6d8ee', '#10222e', '#10222e', '#fbfdfe', '#c0dbe6', '#10222e', '#b4430a']],
    ward: [['#331a26', 'radial-gradient(circle at 12% 110%,#a34a6c 0,transparent 60%),#6d2d48', '#ffb3c6', '#ffd3a1', '#fff4f3', '#efc9d0', '#8a2c50', '#ffa3ba'], ['#ffeef0', 'radial-gradient(circle at 12% 110%,#ffe9d9 0,transparent 60%),#f5b3c1', '#ab2f5a', '#9b2450', '#ffffff', '#f3cfd6', '#9b2450', '#ab2f5a']],
    bow: [['#251d3c', 'repeating-linear-gradient(90deg,#8d78c840 0 12px,transparent 12px 24px),repeating-linear-gradient(#8d78c840 0 12px,transparent 12px 24px),#4d3c80', '#ffb6cf', '#ffc0d6', '#fbf7ff', '#d8caf3', '#5a3d9c', '#ffb6cf'], ['#faf7ff', 'repeating-linear-gradient(90deg,#b9a3e366 0 12px,transparent 12px 24px),repeating-linear-gradient(#b9a3e366 0 12px,transparent 12px 24px),#e3d7f9', '#6b46b5', '#96285a', '#ffffff', '#dccff5', '#6b46b5', '#d2588c']],
    moon: [['#13163d', 'radial-gradient(circle,#ffe291 1.2px,transparent 1.7px) 0 0/34px 30px,linear-gradient(#1f2360,#3d4597)', '#ffe291', '#ffe291', '#fffaf0', '#cfd3f0', '#333a85', '#ffe291'], ['#fff9f3', 'radial-gradient(circle,#ffffff 1.2px,transparent 1.7px) 0 0/34px 30px,linear-gradient(#b7a6e8,#ffc49e)', '#443d99', '#352e80', '#fffdfa', '#ecd2c0', '#443d99', '#e0795a']]
  };
  var SIGNS = {
    def: '<path d="M14 48V20M50 48V32M14 18l18 20 21-19" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
    pitch: '<circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" stroke-width="4"/><path d="M32 22l10 7-4 12H26l-4-12z" fill="currentColor"/><path d="M32 22V11M42 29l10-4M38 41l6 9M26 41l-6 9M22 29l-10-4" stroke="currentColor" stroke-width="4"/>',
    arcade: '<path d="M14 14h12v6h12v-6h12v6h6v16h-6v6h-6v6h-6v6H26v-6h-6v-6h-6v-6H8V20h6z" fill="currentColor"/>',
    race: '<path d="M14 10v46" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M16 12h36v24H16z" fill="none" stroke="currentColor" stroke-width="3"/><path d="M16 12h9v8h-9zM34 12h9v8h-9zM25 20h9v8h-9zM43 20h9v8h-9zM16 28h9v8h-9zM34 28h9v8h-9z" fill="currentColor"/>',
    ward: '<g fill="currentColor"><circle cx="32" cy="17" r="10"/><circle cx="46.300" cy="27.400" r="10"/><circle cx="40.800" cy="44.100" r="10"/><circle cx="23.200" cy="44.100" r="10"/><circle cx="17.700" cy="27.400" r="10"/></g><circle cx="32" cy="32" r="7" fill="#fff6e0"/>',
    bow: '<path d="M30 32C20 16 8 14 8 20v24c0 6 12 4 22-12zM34 32c10-16 22-18 22-12v24c0 6-12 4-22-12z" fill="currentColor"/><path d="M28 36l-8 18M36 36l8 18" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><circle cx="32" cy="32" r="6.500" fill="currentColor"/>',
    moon: '<path d="M42 50A22 22 0 1 1 36 11a18 18 0 1 0 14 31 22 22 0 0 1-8 8z" fill="currentColor"/><path d="M47 16l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="currentColor"/>'
  };
  if (!Object.prototype.hasOwnProperty.call(LOOKS, look || '')) look = 'moon';
  var c = LOOKS[look][light ? 1 : 0], names = ['bg', 'cover', 'edge', 'sign', 'paper', 'rule', 'ink', 'pen'];

  // four lines of handwriting, and the pen that follows them. The page is 100 wide and 136 high
  var rows = [[42, 86], [64, 82], [86, 86], [108, 58]], LETTER = 2.4, LAP = 1300, WRITE = 250;   // ms for one round of the pen, and for one line
  var lines = '', keys = '', at = function (ms) { return (ms / LAP * 100).toFixed(2) + '%'; };
  rows.forEach(function (r, i) {
    var y = r[0], x = 14, d = 'M14 ' + y, n = Math.round((r[1] - 14) / LETTER), w = (r[1] - 14) / n;
    for (var j = 0; j < n; j++) { var h = [3, 6, 2.5, 4, 7, 3][(j * 5 + i) % 6] * (j % 2 ? .5 : -1); d += 'q' + (w / 2).toFixed(2) + ' ' + h.toFixed(1) + ' ' + w.toFixed(2) + ' 0'; x += w; }
    lines += '<path pathLength="1" class="w' + i + '" d="' + d + '"/>';
    keys += '@keyframes sp-w' + i + '{0%,' + at(i * WRITE + 1) + '{stroke-dashoffset:1}' + at((i + .82) * WRITE) + ',100%{stroke-dashoffset:0}}#splash .ink .t .w' + i + '{animation-name:sp-w' + i + '}';
  });
  keys += '@keyframes sp-pen{' + rows.map(function (r, i) { return at(i * WRITE) + '{transform:translate(14px,' + r[0] + 'px)}' + at((i + .82) * WRITE) + '{transform:translate(' + r[1] + 'px,' + r[0] + 'px)}'; }).join('') + '100%{transform:translate(14px,42px)}}';

  var css = '#splash{position:fixed;inset:0;z-index:2147483000;overflow:hidden;background:var(--bg);display:grid;place-items:center;direction:ltr;--w:min(38vw,34vh,270px);touch-action:none;-webkit-user-select:none;user-select:none}'
    + '#splash *{box-sizing:border-box}'
    + '#splash .flip{perspective:1400px;transform:scaleX(var(--dir))}'
    + '#splash .book{position:relative;width:calc(var(--w)*2);height:calc(var(--w)*1.36);transform-style:preserve-3d;transform:translateX(-25%);animation:sp-in .3s ease-out backwards,sp-mid .65s .3s cubic-bezier(.45,0,.2,1) forwards}'
    + '#splash .back,#splash .page,#splash .cover{position:absolute;top:0;height:100%;width:50%}'
    + '#splash .back{left:50%;inset-block:-3%;height:106%;width:52%;background:var(--edge);border-radius:0 5% 5% 0/0 4% 4% 0;box-shadow:0 14px 34px #0005}'
    + '#splash .page{left:50%;background:var(--paper);border-radius:0 3% 3% 0;overflow:hidden}'
    + '#splash .page::before,#splash .in i::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(transparent 0 calc(16.180% - 1px),var(--rule) calc(16.180% - 1px) 16.180%)}'
    + '#splash .page::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#0003,transparent 16%)}'
    + '#splash .in i::after{content:"";position:absolute;inset:0;background:linear-gradient(270deg,#0003,transparent 16%)}'
    + '#splash .cover{left:50%;transform-origin:0 50%;transform-style:preserve-3d;animation:sp-open .65s .3s cubic-bezier(.45,0,.2,1) forwards}'
    + '#splash .out,#splash .in{position:absolute;inset:0;-webkit-backface-visibility:hidden;backface-visibility:hidden}'
    + '#splash .out{inset:-3% -4% -3% 0;background:var(--cover);border:max(3px,calc(var(--w)*.035)) solid var(--edge);border-inline-start-width:calc(var(--w)*.09);border-radius:0 5% 5% 0/0 4% 4% 0;display:grid;place-items:center;color:var(--sign)}'
    + '#splash .out svg{width:56%;transform:scaleX(var(--dir))}'
    + '#splash .in{inset:-3% -4% -3% 0;transform:rotateY(180deg);background:var(--edge);border-radius:5% 0 0 5%/4% 0 0 4%;box-shadow:0 14px 34px #0005}#splash .in i{position:absolute;inset:2.830% 0 2.830% 3.850%;background:var(--paper);border-radius:3% 0 0 3%;overflow:hidden}'
    + '#splash .ink{position:absolute;left:50%;top:0;width:50%;height:100%;overflow:visible;transform:translateZ(1px)}'
    + '#splash .ink .t{fill:none;stroke:var(--ink);stroke-width:1.900;stroke-linecap:round;stroke-linejoin:round}#splash .ink .t path{stroke-dasharray:1 2;stroke-dashoffset:1;animation:sp-w0 ' + LAP + 'ms .9s linear infinite}'
    + '#splash .pen{animation:sp-show .15s .78s backwards,sp-pen ' + LAP + 'ms .9s linear infinite;transform:translate(14px,42px)}'
    + '#splash .pen>g{animation:sp-wag .13s linear infinite alternate}'
    + '#splash .fill{position:absolute;inset:-3% -4%;background:var(--bg);opacity:0;transform:translateZ(2px)}'
    + '#splash.go{pointer-events:none;animation:sp-out .28s ' + (LEAVE - 280) + 'ms ease-in forwards}'
    + '#splash.go .zoom{animation:sp-zoom .62s cubic-bezier(.6,0,.9,.3) forwards}#splash.go .fill{animation:sp-fill .3s .3s linear forwards}#splash.go .ink .t path,#splash.go .pen,#splash.go .pen>g{animation-play-state:paused}#splash.go .pen{opacity:0;transition:opacity .2s}'
    + '@keyframes sp-in{from{opacity:0;transform:translateX(-25%) scale(.8)}}@keyframes sp-mid{to{transform:none}}@keyframes sp-open{to{transform:rotateY(-180deg)}}@keyframes sp-show{from{opacity:0}}@keyframes sp-wag{from{transform:translateY(-1.500px) rotate(-2deg)}to{transform:translateY(1px) rotate(2deg)}}'
    + '@keyframes sp-zoom{to{transform:scale(16)}}@keyframes sp-fill{to{opacity:1}}@keyframes sp-out{to{opacity:0}}' + keys
    + '#splash .stop{direction:' + (rtl ? 'rtl' : 'ltr') + ';max-width:420px;margin:24px;text-align:center;font:400 17px/1.8 "Alexandria Variable",Tahoma,sans-serif;color:' + (light ? '#17224d' : '#f4f2e8') + '}#splash .stop h1{font-size:26px;margin:0 0 6px}#splash .stop p{margin:0 0 18px}#splash .stop button+p{margin:14px 0 0}#splash .stop button{font:inherit;font-weight:700;min-height:48px;padding:8px 26px;border:0;border-radius:12px;cursor:pointer;touch-action:manipulation;background:' + (light ? '#1f3fa8' : '#ffe291') + ';color:' + (light ? '#fff' : '#1c2420') + '}'
    // a device that asks for less motion: the book is open from the start and does not grow
    + '@media(prefers-reduced-motion:reduce){#splash .book{animation:none;transform:none}#splash .cover{animation:none;transform:rotateY(-180deg)}#splash .pen>g{animation:none}#splash.go .zoom{animation:none}#splash.go .fill{animation:none}}';

  var el = document.createElement('div'); el.id = 'splash'; el.setAttribute('aria-hidden', 'true');
  names.forEach(function (n, i) { el.style.setProperty('--' + n, c[i]); }); el.style.setProperty('--dir', rtl ? -1 : 1);   // an Arabic book opens from the right, and is written from the right
  // the pen: its point is at 0,0. In Arabic it is turned back, so it always leans to the right hand
  var pen = '<g class="pen"><g><g transform="' + (rtl ? 'scale(-1 1) ' : '') + 'rotate(38)"><path d="M0 0l-4.500-11h9z" fill="#f3d9b1"/><path d="M0 0l-1.700-4.200h3.400z" fill="var(--ink)"/><path d="M-4.500-11h9v-42h-9z" fill="var(--pen)"/><path d="M1.500-11h3v-42h-3z" fill="#0003"/><path d="M-4.500-53h9v-4h-9z" fill="#c9ced6"/><path d="M-4.500-57h9v-4a4.500 4.500 0 0 0-9 0z" fill="var(--edge)"/><path d="M0 0l-4.500-11v-50a4.500 4.500 0 0 1 9 0v50z" fill="none" stroke="#0006" stroke-width=".8" stroke-linejoin="round"/></g></g></g>';
  el.innerHTML = '<style>' + css + '</style><div class="zoom"><div class="flip"><div class="book"><div class="back"></div><div class="page"></div><div class="cover"><div class="out"><svg viewBox="0 0 64 64">' + SIGNS[look] + '</svg></div><div class="in"><i></i></div></div><svg class="ink" viewBox="0 0 100 136"><g class="t">' + lines + '</g>' + pen + '</svg><div class="fill"></div></div></div></div>';
  document.body.appendChild(el); root.classList.add('opening'); root.style.background = c[0];

  var ready = false, gone = false, stuck = false, timer;
  var go = function () { if (gone) return; gone = true; clearTimeout(timer); el.classList.add('go'); setTimeout(function () { root.classList.remove('opening'); }, LEAVE - 380); setTimeout(function () { el.remove(); root.style.background = ''; }, LEAVE); };
  // opens the page again under an address that no kept copy has. The number of tries is in the address, because storage can be closed
  var tries = +(/[?&]fresh=(\d)/.exec(location.search) || [])[1] || 0;
  var renew = function (n) { var u = new URL(location.href); u.searchParams.set('fresh', n + '-' + Date.now()); location.replace(u.href); };
  // the site could not start: say so with a way out, never an empty page. If it starts after all, this goes away with the opening screen
  var say = function () {
    if (ready || el.querySelector('.stop')) return; clearTimeout(timer);
    var t = rtl ? ['الموقع مافتحش', 'نقطك وإجاباتك محفوظة. اتأكد من النت، ودوس على الزرار عشان نفتح لك آخر نسخة.', 'افتح آخر نسخة', 'لو فضلت كده، حدّث المتصفح أو نظام الموبايل.'] : ['The site did not open', 'Your points and answers are saved. Check your connection, then press the button to open the newest version.', 'Open the newest version', 'If it stays like this, update your browser or your phone.'];
    var box = document.createElement('div'); box.className = 'stop'; box.setAttribute('role', 'alert');
    box.innerHTML = '<h1>' + t[0] + '</h1><p>' + t[1] + '</p><button type="button">' + t[2] + '</button><p><small>' + t[3] + '</small></p>'; box.querySelector('button').onclick = function () { renew(1); };
    el.querySelector('.zoom').style.display = 'none'; el.removeAttribute('aria-hidden'); el.appendChild(box);
  };
  var lost = function () { if (ready || stuck) return; stuck = true; if (tries < 2 && navigator.onLine !== false) renew(tries + 1); else say(); };
  // only until the site has started: after that src/load.jsx looks after a page that does not arrive, and nothing is opened again under a student who is working
  addEventListener('error', function (e) { var t = e.target, f = t && (t.tagName === 'SCRIPT' ? t.src : t.tagName === 'LINK' ? t.href : ''); if (f && f.indexOf('/assets/') > 0) lost(); else if (!ready && String(e.filename).indexOf('/assets/') > 0 && !(document.getElementById('root') || {}).firstChild) say(); }, true);
  addEventListener('unhandledrejection', function (e) { if (/module|preload/i.test(e.reason && e.reason.message)) lost(); });

  window.splashReady = function () { if (ready) return; ready = true; if (tries) try { var u = new URL(location.href); u.searchParams.delete('fresh'); history.replaceState(history.state, '', u.href); } catch (e) { /* the address stays long */ } setTimeout(go, Math.max(0, TOTAL - LEAVE - (performance.now() - start))); };
  timer = setTimeout(function () { var r = document.getElementById('root'); if (r && r.firstChild) go(); else say(); }, WAIT);   // never keep a student out: without an answer the page behind shows what it has
})();
