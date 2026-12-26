// Small live 3D scenes with a soft shadow underneath. window.MTI3D(canvas, 'books'|'coffee') returns a stop function.
import * as T from 'three';
const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .55, metalness: .05, ...o });
const add = (g, geo, m, x = 0, y = 0, z = 0) => { const e = new T.Mesh(geo, m); e.position.set(x, y, z); e.castShadow = e.receiveShadow = true; g.add(e); return e; };
function rbox(w, h, d, r) {   // a box with rounded edges
  const s = new T.Shape(), x = -w / 2 + r, y = -h / 2 + r, W = w - 2 * r, H = h - 2 * r;
  s.absarc(x, y, r, Math.PI, 1.5 * Math.PI); s.absarc(x + W, y, r, 1.5 * Math.PI, 0); s.absarc(x + W, y + H, r, 0, .5 * Math.PI); s.absarc(x, y + H, r, .5 * Math.PI, Math.PI);
  const g = new T.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelSize: r * .6, bevelThickness: r, bevelSegments: 4, curveSegments: 10 });
  g.center(); return g;
}
function books(g) {
  [['#d9533f', -.95, .06], ['#2f9e7e', -.42, -.14], ['#3d62c4', .11, .1]].forEach(([c, y, turn]) => {
    const b = new T.Group(); b.position.y = y; b.rotation.y = turn; g.add(b);
    add(b, rbox(3, .1, 2.1, .04), mat(c), 0, .21); add(b, rbox(3, .1, 2.1, .04), mat(c), 0, -.21);
    add(b, new T.BoxGeometry(2.84, .32, 1.96), mat('#fdf6e3', { roughness: .9 }), .05);
    add(b, rbox(.14, .52, 2.1, .06), mat(c), -1.45);
    add(b, new T.BoxGeometry(.02, .2, 1.2), mat('#f6d860', { metalness: .4, roughness: .3 }), -1.53);
  });
  const cap = new T.Group(); cap.position.set(.05, .62, 0); g.add(cap);
  const black = mat('#1c2233', { roughness: .4 }), gold = mat('#f6c945', { metalness: .45, roughness: .3 });
  add(cap, new T.CylinderGeometry(.6, .66, .42, 48), black, 0, 0); const top = add(cap, rbox(1.95, .1, 1.95, .03), black, 0, .27); top.rotation.y = .62;
  add(cap, new T.SphereGeometry(.11, 24, 16), gold, 0, .37);
  const curve = new T.CatmullRomCurve3([[0, .37, 0], [.6, .37, .25], [1.12, .3, .5], [1.2, -.15, .55], [1.22, -.5, .56]].map(v => new T.Vector3(...v)));
  add(cap, new T.TubeGeometry(curve, 40, .032, 10), gold); add(cap, new T.CylinderGeometry(.07, .15, .42, 20), gold, 1.22, -.7, .56);
}
function coffee(g) {
  const lathe = pts => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 72);
  const white = mat('#f7f4ea', { roughness: .25, side: T.DoubleSide }), yellow = mat('#f6d860', { roughness: .35 });
  add(g, lathe([[0, -1.18], [1.35, -1.18], [1.9, -1.0], [1.96, -.93], [1.85, -.9], [1.3, -1.06], [0, -1.06]]), white);   // saucer
  add(g, lathe([[0, -1.04], [.78, -1.04], [1.02, -.8], [1.12, .1], [1.16, .72], [1.1, .75], [1.04, .7], [.98, -.7], [0, -.86]]), white);   // cup
  add(g, lathe([[1.075, -.42], [1.145, .12]]), yellow);
  const h = add(g, new T.TorusGeometry(.48, .12, 20, 48, Math.PI * 1.2), white, 1.1, -.05, 0); h.rotation.z = -Math.PI * .6;
  add(g, new T.CircleGeometry(1.03, 64), mat('#5b3217', { roughness: .15 }), 0, .56).rotation.x = -Math.PI / 2;
  const foam = mat('#e8c99a', { roughness: .8 }); add(g, new T.TorusGeometry(.42, .07, 12, 48), foam, 0, .565).rotation.x = -Math.PI / 2; add(g, new T.CircleGeometry(.2, 32), foam, 0, .57).rotation.x = -Math.PI / 2;
  for (const [x, z, a] of [[1.55, .75, .5], [1.2, 1.3, -.8], [-1.45, 1.05, 1.9]]) { const bean = add(g, new T.SphereGeometry(.19, 24, 16), mat('#6a3a1c', { roughness: .35 }), x, -.92, z); bean.scale.set(1, .62, .7); bean.rotation.y = a; }
}
const basic = (g, geo, color, x, y, z, o) => add(g, geo, mat(color, o), x, y, z);
function pitch(g) {
  const r = 1.05, ball = new T.Group(); ball.position.set(-.55, -.35, .3); g.add(ball); add(ball, new T.SphereGeometry(r, 48, 32), mat('#f5f5f0', { roughness: .4 }));
  const ico = new T.IcosahedronGeometry(1, 0).attributes.position, done = [];
  for (let i = 0; i < ico.count; i++) { const v = new T.Vector3().fromBufferAttribute(ico, i).normalize(); if (done.some(d => d.distanceTo(v) < .1)) continue; done.push(v);
    add(ball, new T.SphereGeometry(r * 1.006, 5, 4, 0, Math.PI * 2, 0, .3), mat('#141a22')).quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v); }
  const gold = mat('#f6c945', { metalness: .35, roughness: .25, emissive: '#3d2c00', side: T.DoubleSide }), cup = new T.Group(); cup.position.set(1.15, -.1, -.3); g.add(cup);
  add(cup, new T.LatheGeometry([[0, -1.3], [.6, -1.3], [.6, -1.1], [.16, -.95], [.12, -.35], [.3, -.15], [.68, .25], [.8, 1.05], [.72, 1.05], [.6, .3], [0, 0]].map(p => new T.Vector2(...p)), 48), gold);
  for (const s of [-1, 1]) { const h = add(cup, new T.TorusGeometry(.34, .07, 12, 32, Math.PI), gold, s * .75, .62, 0); h.rotation.z = -s * Math.PI / 2; }
  return t => { ball.position.y = -.35 + Math.abs(Math.sin(t * 2.4)) * .8; ball.rotation.x = t * 1.6; };
}
function arcade(g) {
  basic(g, rbox(2.8, .6, 1.9, .14), '#ff4f9a', 0, -.95, 0); basic(g, rbox(2.5, .1, 1.6, .04), '#171040', 0, -.62, 0);
  const stick = new T.Group(); stick.position.set(-.65, -.6, 0); g.add(stick); basic(stick, new T.CylinderGeometry(.09, .09, .9, 20), '#cfd3e6', 0, .45, 0, { metalness: .7, roughness: .25 }); basic(stick, new T.SphereGeometry(.34, 32, 20), '#ffe14d', 0, 1.0, 0, { roughness: .2 });
  [['#3fe5d0', .25, -.2], ['#ffe14d', .75, .15], ['#8df08a', .8, -.45]].forEach(([c, x, z]) => basic(g, new T.CylinderGeometry(.22, .24, .2, 32), c, x, -.5, z));
  const coins = [[-1.3, .6, .2], [1.3, 1.0, -.2], [.3, 1.4, -.6]].map(([x, y, z]) => { const c = basic(g, new T.CylinderGeometry(.3, .3, .08, 36), '#f6c945', x, y, z, { metalness: .2, roughness: .3, emissive: '#5a4100' }); c.rotation.x = Math.PI / 2; return c; });
  return t => { stick.rotation.z = Math.sin(t * 2) * .35; stick.rotation.x = Math.cos(t * 1.3) * .2; coins.forEach((c, i) => { c.rotation.z = t * 3 + i; c.position.y = [.6, 1.0, 1.4][i] + Math.sin(t * 2 + i) * .15; }); };
}
function race(g) {
  const car = new T.Group(); car.position.y = -.65; g.add(car);
  basic(car, rbox(2.9, .5, 1.25, .2), '#ff8a35', 0, 0, 0, { roughness: .25, metalness: .2 }); basic(car, rbox(1.35, .5, 1.05, .22), '#ff8a35', -.25, .42, 0, { roughness: .25, metalness: .2 }); basic(car, rbox(1.1, .3, 1.1, .1), '#1b2b38', -.2, .48, 0, { roughness: .1, metalness: .5 });
  basic(car, rbox(.55, .08, 1.4, .03), '#1b2b38', -1.35, .55, 0); [-.45, .45].forEach(z => basic(car, new T.BoxGeometry(.08, .35, .08), '#1b2b38', -1.35, .35, z));
  [-.5, .5].forEach(z => basic(car, new T.SphereGeometry(.12, 20, 14), '#fff4c4', 1.45, .02, z * .8, { emissive: '#ffdc7a', emissiveIntensity: .7 }));
  const wheels = []; [-.95, .95].forEach(x => [-.68, .68].forEach(z => { const w = new T.Group(); w.position.set(x, -.25, z); car.add(w); wheels.push(w); const tyre = basic(w, new T.TorusGeometry(.3, .15, 16, 36), '#14161a', 0, 0, 0, { roughness: .8 }); basic(w, new T.BoxGeometry(.5, .09, .1), '#d9dde4', 0, 0, z > 0 ? .08 : -.08, { metalness: .7 }); basic(w, new T.BoxGeometry(.09, .5, .1), '#d9dde4', 0, 0, z > 0 ? .08 : -.08, { metalness: .7 }); }));
  const pole = basic(g, new T.CylinderGeometry(.05, .05, 2.6, 12), '#d9dde4', -1.6, -.2, -1.1), squares = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) squares.push({ m: basic(g, new T.BoxGeometry(.24, .24, .04), (i + j) % 2 ? '#111111' : '#ffffff', -1.45 + i * .24, 1.0 - j * .24, -1.1), i });
  return t => { wheels.forEach(w => w.rotation.z = -t * 7); car.position.y = -.65 + Math.sin(t * 14) * .015; squares.forEach(q => q.m.position.z = -1.1 + Math.sin(t * 5 - q.i * .8) * .05 * q.i); };
}
function ward(g) {
  add(g, new T.LatheGeometry([[0, -1.45], [.6, -1.45], [.82, -.6], [.92, -.55], [.92, -.4], [.7, -.4], [0, -.5]].map(p => new T.Vector2(...p)), 48), mat('#d9785c', { roughness: .7 }));
  const heads = [[-.75, .7, .1, '#ff8fab'], [0, 1.25, -.15, '#ffd3e0'], [.8, .55, .2, '#ff6f91'], [.1, .35, .55, '#ffb3c6']].map(([x, y, z, c]) => {
    const curve = new T.QuadraticBezierCurve3(new T.Vector3(0, -.55, 0), new T.Vector3(x * .2, y * .6, z * .3), new T.Vector3(x, y, z)); add(g, new T.TubeGeometry(curve, 24, .045, 8), mat('#3f9e6a'));
    const f = new T.Group(); f.position.set(x, y, z); f.rotation.x = .55; g.add(f);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, p = basic(f, new T.SphereGeometry(.22, 24, 16), c, Math.cos(a) * .27, 0, Math.sin(a) * .27, { roughness: .4 }); p.scale.set(1.15, .4, 1); p.rotation.y = -a; }
    basic(f, new T.SphereGeometry(.15, 24, 16), '#ffd166', 0, .08, 0); return f; });
  const petals = Array.from({ length: 9 }, (_, i) => { const p = basic(g, new T.SphereGeometry(.11, 14, 10), '#ffc2d1', 0, 0, 0); p.scale.set(1, .25, .7); return p; });
  return t => { heads.forEach((f, i) => { f.rotation.z = Math.sin(t * 1.3 + i) * .12; f.rotation.y = t * .3 + i; }); petals.forEach((p, i) => { const k = (t * .12 + i / 9) % 1; p.position.set(Math.sin(i * 2.4) * 1.7 + Math.sin(t + i) * .2, 2 - k * 3.4, Math.cos(i * 1.7) * .8); p.rotation.set(t + i, t * .7, i); }); };
}
function bow(g) {
  const fur = '#f4efff', cat = new T.Group(); cat.position.y = -.2; g.add(cat);
  basic(cat, new T.SphereGeometry(.9, 48, 32), fur, 0, -.55, -.15, { roughness: .8 }).scale.set(1, .9, .85);
  const head = new T.Group(); head.position.set(0, .55, .1); cat.add(head); basic(head, new T.SphereGeometry(.85, 48, 32), fur, 0, 0, 0, { roughness: .8 }).scale.set(1.12, .95, .95);
  [-1, 1].forEach(s => { const e = basic(head, new T.ConeGeometry(.33, .6, 32), fur, s * .6, .72, 0); e.rotation.z = -s * .45; const inner = basic(head, new T.ConeGeometry(.18, .36, 32), '#ffb6cf', s * .58, .7, .17); inner.rotation.z = -s * .45; });
  const eyes = [-1, 1].map(s => basic(head, new T.SphereGeometry(.11, 24, 16), '#2a1b4a', s * .34, .05, .8, { roughness: .1 })); basic(head, new T.SphereGeometry(.07, 16, 12), '#ff7aa8', 0, -.17, .84);
  const pink = '#ff7aa8'; [-1, 1].forEach(s => { const l = basic(head, new T.ConeGeometry(.26, .5, 32), pink, .55 + s * .27, .75, .45); l.rotation.z = s * Math.PI / 2; }); basic(head, new T.SphereGeometry(.14, 24, 16), '#ff5c93', .55, .75, .45);
  const tail = basic(cat, new T.TubeGeometry(new T.CatmullRomCurve3([[0, 0, 0], [.6, -.1, 0], [.95, .35, 0], [.8, .85, 0]].map(v => new T.Vector3(...v))), 32, .14, 12), fur, .65, -1.05, -.3);
  const yarn = new T.Group(); yarn.position.set(-1.25, -1.0, .5); g.add(yarn); basic(yarn, new T.SphereGeometry(.36, 32, 24), '#b79cff', 0, 0, 0); for (let i = 0; i < 5; i++) { const ring = basic(yarn, new T.TorusGeometry(.365, .025, 8, 48), '#d9c8ff', 0, 0, 0); ring.rotation.set(i * .7, i * 1.3, 0); }
  return t => { head.rotation.z = Math.sin(t * 1.2) * .09; tail.rotation.z = Math.sin(t * 2.2) * .2; yarn.rotation.z = Math.sin(t) * 1.2; yarn.position.x = -1.25 + Math.sin(t) * .18; const blink = ((t + 1) % 3.4) < .15 ? .12 : 1; eyes.forEach(e => e.scale.y = blink); };
}
function moon(g) {
  const s = new T.Shape(); s.absarc(0, 0, 1.35, Math.PI * .5, Math.PI * 1.5, false); s.quadraticCurveTo(1.35, -1.15, 1.25, -.55); s.quadraticCurveTo(.15, -.9, -.15, 0); s.quadraticCurveTo(-.1, .95, 0, 1.35);
  const geo = new T.ExtrudeGeometry(s, { depth: .35, bevelEnabled: true, bevelSize: .16, bevelThickness: .16, bevelSegments: 6, curveSegments: 32 }); geo.center();
  const m = basic(g, geo, '#ffe291', -.2, .1, 0, { roughness: .35, emissive: '#6b5200', emissiveIntensity: .35 });
  const star = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? .13 : .3; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const sg = new T.ExtrudeGeometry(star, { depth: .08, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 3 }); sg.center();
  const stars = [[1.1, 1.1, .2], [1.5, -.1, -.4], [-1.55, 1.25, -.2], [.75, .25, .7]].map(([x, y, z]) => basic(g, sg, '#fff3c9', x, y, z, { emissive: '#8a7420', emissiveIntensity: .5 }));
  [[-.9, -1.05], [-.3, -.95], [.3, -1.08], [.85, -1.12]].forEach(([x, y], i) => basic(g, new T.SphereGeometry([.38, .52, .45, .3][i], 32, 24), '#dfe0ff', x, y, .35, { roughness: .9 }));
  return t => { m.rotation.z = Math.sin(t * .9) * .12; stars.forEach((s, i) => { s.rotation.y = t * 1.5 + i; s.scale.setScalar(.85 + Math.sin(t * 3 + i * 2) * .18); }); };
}
function steam() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
  const map = new T.CanvasTexture(c);
  return Array.from({ length: 36 }, (_, i) => new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false })));
}
window.MTI3D = (canvas, kind) => {
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 60), g = new T.Group(); scene.add(g);
  scene.add(new T.HemisphereLight('#ffffff', '#2a4a40', 1.5));
  const sun = new T.DirectionalLight('#fff4dc', 2.4); sun.position.set(3, 7, 4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 9; Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); scene.add(sun);
  const back = new T.DirectionalLight('#8fe8c8', 1.1); back.position.set(-5, 2, -4); scene.add(back);
  const SCENES = { coffee, def: books, books, pitch, arcade, race, ward, bow, moon };
  let move = SCENES[kind](g);
  // the shadow on the ground: a soft blob that always shows, and the true cast shadow over it
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(.6, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  const floorY = kind === 'coffee' ? -1.42 : -1.75;
  const blob = new T.Mesh(new T.PlaneGeometry(5, 5), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = floorY; scene.add(blob);
  const floor = new T.Mesh(new T.PlaneGeometry(14, 14), new T.ShadowMaterial({ opacity: .22 })); floor.rotation.x = -Math.PI / 2; floor.position.y = floorY + .01; floor.receiveShadow = true; scene.add(floor);
  const puffs = kind === 'coffee' ? steam() : []; puffs.forEach(p => scene.add(p));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const START = { coffee: -.35, books: .55, def: .55, race: -.5 };
  let turn = START[kind] ?? 0, vel = 0, drag = null, raf = 0, seen = true;
  canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab';
  canvas.onpointerdown = e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); }; canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  canvas.onpointermove = e => { if (drag === null) return; vel = (e.clientX - drag) * .01; turn += vel; drag = e.clientX; if (still) frame(0); };
  function frame(ms) {
    const t = still ? 0 : ms / 1000, w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * r.getPixelRatio()) || canvas.height !== Math.round(h * r.getPixelRatio())) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    const far = Math.max(1, 1.15 / cam.aspect); cam.position.set(0, 3.4 * far, 9.6 * far); cam.lookAt(0, -.3, 0);
    if (drag === null) { vel *= .93; turn += vel; }
    const lift = Math.sin(t * 1.4) * .09;
    g.rotation.y = turn + Math.sin(t * .5) * (kind === 'arcade' || kind === 'race' ? .6 : .3); if (move) move(t); g.position.y = lift;
    blob.scale.setScalar(1 - lift * .9);
    puffs.forEach((p, i) => { const k = (t * .22 + i / puffs.length) % 1; p.position.set(Math.sin(k * 7 + i % 3 * 2.1) * .2 * (1 + k) + (i % 3 - 1) * .28, .65 + lift + k * 1.7, 0); p.scale.setScalar(.25 + k * .55); p.material.opacity = Math.sin(k * Math.PI) * .5; });
    r.render(scene, cam);
  }
  const loop = ms => { if (seen) frame(ms); raf = requestAnimationFrame(loop); };
  const io = new IntersectionObserver(a => { seen = a[0].isIntersecting; }); io.observe(canvas);
  frame(0); if (!still) raf = requestAnimationFrame(loop);
  return { set(k) { g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); g.clear(); kind = k; turn = START[k] ?? 0; vel = 0; move = SCENES[k](g); frame(performance.now()); }, stop() { cancelAnimationFrame(raf); io.disconnect(); r.dispose(); r.forceContextLoss(); } };
};
