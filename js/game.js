(() => { 'use strict';
/* ---------- data ---------- */
const $ = s => document.querySelector(s);
const RAR = [
  { id: 'common',    name: 'Common',    hex: '#CFEDE7', glow: '#9FDCCF', sparks: 14 },
  { id: 'uncommon',  name: 'Uncommon',  hex: '#B6E3A1', glow: '#86CF6E', sparks: 20 },
  { id: 'rare',      name: 'Rare',      hex: '#9CD3FF', glow: '#5EB4F5', sparks: 28 },
  { id: 'epic',      name: 'Epic',      hex: '#FFB3C7', glow: '#FF86A8', sparks: 38 },
  { id: 'legendary', name: 'Legendary', hex: '#FFC93C', glow: '#FFB020', sparks: 52 },
  { id: 'mythic',    name: 'Mythic',    hex: '#CDB2FF', glow: '#B58CFF', sparks: 68 },
  { id: 'special',   name: 'Special',   hex: '#FFC93C', glow: '#FFF3B0', sparks: 90 }
];
const RI = Object.fromEntries(RAR.map((r, i) => [r.id, i]));
const CHARS = SUP.chars, CFG = SUP.config;
const DEV = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('dev');      // test tools: only on this PC, with ?dev in the address
CHARS.forEach((c, i) => c.no = i + 1);

/* ---------- audio: everything is synthesized, nothing is downloaded ---------- */
const AU = (() => {
  let ctx = null, master = null, noise = null, crk = null, on = true;
  const ok = () => !!ctx;
  function unlock() {
    if (!ctx) {
      try {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
        ctx = new C(); master = ctx.createGain(); master.gain.value = on ? 0.85 : 0; master.connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
  function crackleBuf(sec) {
    const n = (ctx.sampleRate * sec) | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let e = 0;
    for (let i = 0; i < n; i++) { if (Math.random() < 0.0011) e = 0.4 + Math.random() * 0.6; e *= 0.9935; d[i] = (Math.random() * 2 - 1) * e * 1.9; }
    return b;
  }
  function src(buf, loop) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = !!loop; return s; }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function burst(t, hp, lp, peak, dur) {
    const s = src(noise), f = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'highpass'; f.frequency.value = hp; f2.type = 'lowpass'; f2.frequency.value = lp;
    s.connect(f); f.connect(f2); f2.connect(g); g.connect(master); env(g, t, 0.004, peak, dur); s.start(t, Math.random() * 1.5, dur + 0.05);
  }
  function tone(f0, f1, t, dur, type, peak) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(g); g.connect(master); env(g, t, 0.006, peak, dur); o.start(t); o.stop(t + dur + 0.05);
  }
  return {
    unlock, get on() { return on; },
    setOn(v) { on = v; if (ctx) master.gain.setTargetAtTime(v ? 0.85 : 0, ctx.currentTime, 0.02); if (!v) this.crinkle(0); },
    crinkle(level) {            // continuous foil crackle, level follows how fast the player drags
      if (!ok()) return;
      if (!crk) {
        const s = src(crackleBuf(1.6), true), hp = ctx.createBiquadFilter(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
        hp.type = 'highpass'; hp.frequency.value = 1500; bp.type = 'peaking'; bp.frequency.value = 5200; bp.gain.value = 8; g.gain.value = 0;
        s.connect(hp); hp.connect(bp); bp.connect(g); g.connect(master); s.start(); crk = { g };
      }
      crk.g.gain.setTargetAtTime(Math.min(1, level) * 0.9, ctx.currentTime, 0.04);
    },
    rip() {                      // foil tears off
      if (!ok()) return; const t = ctx.currentTime, s = src(crackleBuf(0.6)), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      bp.type = 'bandpass'; bp.Q.value = 0.7; bp.frequency.setValueAtTime(7000, t); bp.frequency.exponentialRampToValueAtTime(1800, t + 0.5);
      s.connect(bp); bp.connect(g); g.connect(master); env(g, t, 0.02, 1.2, 0.5); s.start(t); burst(t, 3000, 12000, 0.35, 0.3);
    },
    crunch() {                   // the chocolate snaps
      if (!ok()) return; const t = ctx.currentTime;
      burst(t, 900, 9000, 0.9, 0.14); burst(t + 0.045, 1800, 12000, 0.55, 0.1); burst(t + 0.09, 600, 6000, 0.35, 0.12); tone(150, 55, t, 0.14, 'sine', 0.6);
    },
    munch(k) {                   // chewing
      if (!ok()) return; const t = ctx.currentTime, f = 210 - (k || 0) * 18;
      tone(f, f * 0.55, t, 0.13, 'sine', 0.5); burst(t, 200, 1400, 0.4, 0.09);
    },
    shake(l) { if (ok()) burst(ctx.currentTime, 400, 3000, 0.12 + 0.2 * l, 0.1); },
    pop() { if (ok()) { const t = ctx.currentTime; tone(220, 880, t, 0.18, 'sine', 0.5); burst(t, 2500, 14000, 0.5, 0.25); } },
    reveal(ri) {                 // arpeggio gets longer with rarity
      if (!ok()) return; const t = ctx.currentTime, m = [1, 1.25, 1.5, 2, 2.5, 3, 4], n = 3 + ri;
      for (let i = 0; i < Math.min(n, m.length); i++) tone(523.25 * m[i], 523.25 * m[i], t + 0.06 + i * 0.075, 0.4, 'triangle', 0.32);
      if (ri >= 4) for (let i = 0; i < 6; i++) burst(t + 0.2 + i * 0.09, 6000, 16000, 0.18, 0.12);
      tone(131, 131, t, 0.6, 'sine', 0.3);
    },
    ding() { if (ok()) { const t = ctx.currentTime; tone(988, 988, t, 0.25, 'triangle', 0.35); tone(1318, 1318, t + 0.08, 0.35, 'triangle', 0.25); } },
    note(f) { if (ok()) tone(f, f, ctx.currentTime, 0.28, 'triangle', 0.4); },
    good() { if (ok()) { const t = ctx.currentTime; tone(659, 659, t, 0.14, 'triangle', 0.35); tone(880, 880, t + 0.09, 0.22, 'triangle', 0.35); } },
    bad() { if (ok()) { const t = ctx.currentTime; tone(247, 196, t, 0.28, 'triangle', 0.4); } },
    tick() { if (ok()) burst(ctx.currentTime, 3500, 12000, 0.3, 0.04); }
  };
})();
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
/* ---------- three.js scene ---------- */
if (typeof THREE === 'undefined') { $('#loading').textContent = 'The 3D library did not load. Check your connection and reload.'; return; }
const T = THREE;
const stageEl = $('#stage'), canvas = $('#gl');
let renderer = null;
try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { renderer = null; }
if (!renderer) { $('#loading').textContent = 'This browser could not start WebGL, which the 3D scene needs.'; return; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new T.Scene();
const cam = new T.PerspectiveCamera(32, 1, 0.1, 80);
const TAN = Math.tan(16 * Math.PI / 180);
let camD = 9.6, VH = 600;
function fit() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight; if (!w || !h) return;
  if (stageEl.scrollLeft || stageEl.scrollTop) { stageEl.scrollLeft = 0; stageEl.scrollTop = 0; }       // older browsers: undo any stray scroll
  renderer.setSize(w, h, false); VH = h;
  const a = w / h; camD = 9.6 * Math.max(1, 0.62 / a);
  if (typeof ped !== 'undefined') ped.scale.setScalar(Math.min(1, a / 0.85)); cam.aspect = a; cam.position.set(0, camD * 0.17, camD); cam.lookAt(0, -0.15, 0); cam.updateProjectionMatrix();
}
scene.add(new T.AmbientLight(0xffffff, 0.5));
const key = new T.DirectionalLight(0xffffff, 0.62); key.position.set(3, 6, 5); scene.add(key);
const rim = new T.DirectionalLight(0xbfe9ff, 0.25); rim.position.set(-5, 2, -4); scene.add(rim);

// studio panels reflected by the foil and the chocolate
const ENV = (() => {
  const pm = new T.PMREMGenerator(renderer), es = new T.Scene(); es.background = new T.Color(0x6a8f98);
  const panel = (w, h, x, y, z, c) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
  panel(10, 3, 0, 7, 0, 0xffffff); panel(3, 9, -7, 1, 3, 0xfff1c9); panel(3, 9, 7, 1, -2, 0xc9ecff); panel(12, 3, 0, -7, 2, 0xffd9b0); panel(6, 6, 0, 1, 8, 0xffffff);
  return pm.fromScene(es, 0.03).texture;
})();

/* ---------- toon look: ink outline + 3-step shading ---------- */
const hulls = {};
const hull = th => hulls[th] || (hulls[th] = new T.ShaderMaterial({
  uniforms: { t: { value: th } }, side: T.BackSide,
  vertexShader: 'uniform float t; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); mv.xyz += normalize(normalMatrix*normal)*t; gl_Position = projectionMatrix*mv; }',
  fragmentShader: 'void main(){ gl_FragColor = vec4(0.0706,0.1922,0.2275,1.0); }'
}));
const GM = (() => { const t = new T.DataTexture(new Uint8Array([105, 105, 105, 255, 185, 185, 185, 255, 255, 255, 255, 255]), 3, 1, T.RGBAFormat); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();
const tc = {}; const toon = c => tc[c] || (tc[c] = new T.MeshToonMaterial({ color: c, gradientMap: GM }));
const G = { s: new T.SphereGeometry(1, 28, 20), c: new T.ConeGeometry(1, 1, 18), y: new T.CylinderGeometry(1, 1, 1, 18), t: new T.TorusGeometry(1, 0.1, 8, 24, Math.PI), tf: new T.TorusGeometry(1, 0.14, 10, 36), o: new T.OctahedronGeometry(1) };
function part(par, geo, col, o) {
  o = o || {}; const m = new T.Mesh(geo, toon(col));
  if (o.p) m.position.set(o.p[0], o.p[1], o.p[2]);
  if (o.s !== undefined) { const s = o.s.length ? o.s : [o.s, o.s, o.s]; m.scale.set(s[0], s[1], s[2]); }
  if (o.r) m.rotation.set(o.r[0], o.r[1], o.r[2]);
  const ol = o.ol === undefined ? 0.035 : o.ol; if (ol) m.add(new T.Mesh(geo, hull(ol)));
  par.add(m); return m;
}
const INKC = '#12313A';
function eyes(g, y, z, sp, r) {
  for (const s of [-1, 1]) {
    part(g, G.s, '#fff', { p: [s * sp, y, z], s: r, ol: 0.02 });
    part(g, G.s, INKC, { p: [s * sp, y - r * 0.05, z + r * 0.6], s: r * 0.62, ol: 0 });
    part(g, G.s, '#fff', { p: [s * sp - r * 0.2, y + r * 0.2, z + r * 0.95], s: r * 0.2, ol: 0 });
  }
}
const smile = (g, y, z, w) => part(g, G.t, INKC, { p: [0, y, z], s: [w, w, w * 0.5], r: [0, 0, Math.PI], ol: 0 });
const dots = (g, pts, col, sz) => pts.forEach(p => part(g, G.s, col, { p, s: sz, ol: 0 }));
function fan(g, cx, cy, cz, s, n, len, dl, a0, da, w, cols) {   // feathers fanning out of one point
  for (let i = 0; i < n; i++) {
    const a = a0 + da * i, L = len - dl * i;
    part(g, G.c, cols[i % cols.length], { p: [cx + s * Math.sin(a) * L / 2, cy + Math.cos(a) * L / 2, cz], s: [w, L, 0.05], r: [0, 0, -s * a], ol: 0.03 });
  }
}

/* ---------- the first characters; the rest of the roster is in characters.js ---------- */
const B = {
  mossle(g) { const gr = '#7BCB6B', dk = '#5BAE52';
    part(g, G.s, gr, { p: [0, -0.15, 0], s: [0.95, 0.8, 0.85] }); part(g, G.s, '#E8F7C8', { p: [0, -0.28, 0.5], s: [0.62, 0.5, 0.45], ol: 0 });
    eyes(g, 0.62, 0.5, 0.42, 0.3); smile(g, 0.04, 0.93, 0.3);
    for (const s of [-1, 1]) { part(g, G.s, dk, { p: [s * 0.55, -0.88, 0.35], s: [0.34, 0.17, 0.42] }); part(g, G.s, '#F7A8A0', { p: [s * 0.62, 0.12, 0.78], s: [0.14, 0.1, 0.05], ol: 0 }); }
    for (let i = -1; i <= 1; i++) part(g, G.c, dk, { p: [i * 0.2, 0.86 + (i ? 0 : 0.1), -0.1], s: [0.1, 0.3, 0.1], r: [0, 0, -i * 0.35] }); },
  kiri(g) { const sk = '#FFD3B0';
    part(g, G.s, '#16A394', { p: [0, -0.35, 0], s: [0.55, 0.7, 0.45] }); part(g, G.s, sk, { p: [0, 0.62, 0], s: [0.66, 0.62, 0.6] });
    part(g, G.y, '#FF5A4E', { p: [0, 1.0, 0], s: [0.82, 0.06, 0.82] }); part(g, G.y, '#FF5A4E', { p: [0, 1.22, 0], s: [0.5, 0.3, 0.5] }); part(g, G.y, '#FFC93C', { p: [0, 1.08, 0], s: [0.515, 0.07, 0.515], ol: 0 });
    for (const s of [-1, 1]) {
      part(g, G.s, INKC, { p: [s * 0.22, 0.66, 0.56], s: [0.07, 0.1, 0.05], ol: 0 }); part(g, G.s, '#FF9AA2', { p: [s * 0.38, 0.5, 0.5], s: [0.11, 0.07, 0.04], ol: 0 });
      part(g, G.s, sk, { p: [s * 0.66, -0.3, 0], s: [0.17, 0.42, 0.17], r: [0, 0, s * 0.3] }); part(g, G.y, '#3B5C9E', { p: [s * 0.2, -1.0, 0], s: [0.15, 0.5, 0.15] });
      part(g, G.s, '#FF5A4E', { p: [s * 0.2, -1.28, 0.08], s: [0.22, 0.12, 0.32] }); }
    smile(g, 0.5, 0.58, 0.16); },
  fennix(g) { const or = '#FF8A3D', cr = '#FFF1D6';
    part(g, G.s, or, { p: [0, -0.55, 0], s: [0.72, 0.78, 0.62] }); part(g, G.s, cr, { p: [0, -0.55, 0.4], s: [0.46, 0.55, 0.3], ol: 0 });
    part(g, G.s, or, { p: [0, 0.5, 0], s: [0.8, 0.66, 0.68] }); part(g, G.s, cr, { p: [0, 0.3, 0.55], s: [0.42, 0.3, 0.3] }); part(g, G.s, INKC, { p: [0, 0.4, 0.84], s: [0.1, 0.07, 0.07], ol: 0 });
    for (const s of [-1, 1]) {
      part(g, G.c, or, { p: [s * 0.5, 1.2, 0], s: [0.3, 0.7, 0.22], r: [0, 0, -s * 0.25] }); part(g, G.c, '#FFB0A0', { p: [s * 0.5, 1.12, 0.1], s: [0.16, 0.45, 0.1], r: [0, 0, -s * 0.25], ol: 0 });
      part(g, G.c, cr, { p: [s * 0.7, 0.35, 0.2], s: [0.2, 0.35, 0.2], r: [0, 0, s * 1.2] }); part(g, G.s, '#7A3B16', { p: [s * 0.32, -1.25, 0.25], s: [0.24, 0.14, 0.34] });
      part(g, G.s, INKC, { p: [s * 0.3, 0.62, 0.62], s: [0.08, 0.12, 0.06], ol: 0 }); part(g, G.s, '#fff', { p: [s * 0.3 - 0.02, 0.67, 0.67], s: 0.025, ol: 0 }); }
    [[0.8, -0.6, -0.3, 0.34, or], [1.05, -0.2, -0.4, 0.3, '#FFA53D'], [1.1, 0.25, -0.4, 0.26, '#FFC93C']].forEach(t => part(g, G.s, t[4], { p: [t[0], t[1], t[2]], s: t[3] }));
    part(g, G.c, '#FF5A4E', { p: [1.08, 0.75, -0.4], s: [0.24, 0.6, 0.24] }); part(g, G.c, '#FFE066', { p: [1.08, 0.7, -0.4], s: [0.14, 0.4, 0.14], ol: 0 }); },
  orla(g) { const sk = '#FFD3B0';
    part(g, G.c, '#8E5BD6', { p: [0, -0.55, 0], s: [0.9, 1.7, 0.8] }); part(g, G.y, '#FFC93C', { p: [0, -0.3, 0], s: [0.36, 0.09, 0.32], ol: 0 });
    part(g, G.s, '#3A2A6B', { p: [0, 0.72, -0.12], s: [0.6, 0.55, 0.5] }); part(g, G.s, sk, { p: [0, 0.62, 0.04], s: [0.55, 0.52, 0.5] });
    part(g, G.y, '#5B3FB5', { p: [0, 1.0, 0], s: [0.85, 0.05, 0.85] }); part(g, G.c, '#5B3FB5', { p: [0.04, 1.5, 0], s: [0.6, 1.0, 0.6], r: [0, 0, -0.12] }); part(g, G.o, '#FFC93C', { p: [0.14, 2.03, 0], s: 0.15 });
    for (const s of [-1, 1]) { part(g, G.s, INKC, { p: [s * 0.2, 0.64, 0.5], s: [0.06, 0.09, 0.05], ol: 0 }); part(g, G.s, '#FF9AA2', { p: [s * 0.33, 0.52, 0.45], s: [0.09, 0.06, 0.04], ol: 0 }); part(g, G.s, '#7A47C2', { p: [s * 0.6, -0.1, 0.1], s: [0.17, 0.4, 0.17], r: [0, 0, s * 0.4] }); }
    smile(g, 0.5, 0.52, 0.13); part(g, G.y, '#9A6A3A', { p: [0.95, -0.25, 0.25], s: [0.05, 2.0, 0.05] }); part(g, G.s, '#FFE066', { p: [0.95, 0.9, 0.25], s: 0.2 }); part(g, G.s, sk, { p: [0.84, -0.1, 0.25], s: 0.12 }); },
  draqo(g) { const gd = '#FFB020', rd = '#FF5A4E';
    part(g, G.s, gd, { p: [0, -0.4, 0], s: [0.85, 0.95, 0.75] }); part(g, G.s, '#FFF0B8', { p: [0, -0.45, 0.42], s: [0.55, 0.7, 0.3], ol: 0 });
    part(g, G.s, gd, { p: [0, 0.7, 0.05], s: [0.72, 0.62, 0.66] }); part(g, G.s, gd, { p: [0, 0.55, 0.6], s: [0.4, 0.28, 0.35] }); eyes(g, 0.84, 0.5, 0.3, 0.17);
    for (const s of [-1, 1]) { dots(g, [[s * 0.14, 0.62, 0.93]], INKC, 0.05); part(g, G.c, '#FFF7E0', { p: [s * 0.3, 1.3, -0.05], s: [0.12, 0.45, 0.12], r: [0, 0, -s * 0.3] }); part(g, G.s, gd, { p: [s * 0.4, -1.3, 0.3], s: [0.3, 0.16, 0.38] }); }
    for (let i = 0; i < 3; i++) part(g, G.c, rd, { p: [0, 1.12 - i * 0.05, -0.3 - i * 0.28], s: [0.1, 0.3, 0.1], r: [-0.5 - i * 0.2, 0, 0] });
    for (const s of [-1, 1]) fan(g, s * 0.65, 0.2, -0.5, s, 3, 0.9, 0.12, 0.5, 0.4, 0.16, [rd, '#FF8A80', rd]);
    [[0.5, -1.0, -0.5, 0.3], [0.85, -0.95, -0.7, 0.24], [1.12, -0.75, -0.8, 0.18]].forEach(t => part(g, G.s, gd, { p: [t[0], t[1], t[2]], s: t[3] })); part(g, G.c, rd, { p: [1.2, -0.55, -0.85], s: [0.14, 0.34, 0.14], r: [0, 0, -0.5] }); },
  aurelia(g) { const rd = '#FF5A4E', og = '#FF8A3D', gd = '#FFC93C';
    part(g, G.s, rd, { p: [0, -0.25, 0], s: [0.62, 0.85, 0.55] }); part(g, G.s, gd, { p: [0, -0.3, 0.3], s: [0.4, 0.6, 0.28], ol: 0 });
    part(g, G.s, og, { p: [0, 0.8, 0.05], s: [0.48, 0.46, 0.45] }); part(g, G.c, gd, { p: [0, 0.72, 0.55], s: [0.14, 0.3, 0.14], r: [Math.PI / 2, 0, 0] }); eyes(g, 0.9, 0.4, 0.2, 0.12);
    [-1, 0, 1].forEach(i => part(g, G.c, i ? og : rd, { p: [i * 0.15, 1.35 - Math.abs(i) * 0.08, -0.05], s: [0.1, 0.5, 0.1], r: [0, 0, -i * 0.35] }));
    for (const s of [-1, 1]) { fan(g, s * 0.45, 0.2, -0.15, s, 6, 1.2, 0.08, 0.35, 0.22, 0.14, [rd, og, gd]); part(g, G.y, gd, { p: [s * 0.18, -1.2, 0.05], s: [0.06, 0.4, 0.06], ol: 0.02 }); }
    fan(g, 0, -0.7, -0.4, 1, 5, 1.4, 0.1, Math.PI - 0.55, 0.275, 0.16, [gd, og, rd]);
    part(g, G.tf, gd, { p: [0, 1.6, 0], s: 0.5, r: [1.25, 0, 0], ol: 0.025 }); },
  takku(g) { const y = '#FFC93C';
    part(g, G.s, y, { p: [0, -0.1, 0], s: [1.05, 1.0, 0.95] }); part(g, G.s, '#FFF3B0', { p: [0, -0.35, 0.62], s: [0.7, 0.5, 0.35], ol: 0 });
    eyes(g, 0.25, 0.78, 0.38, 0.24); smile(g, -0.15, 0.92, 0.34); part(g, G.tf, '#16A394', { p: [0, -0.55, 0], s: 0.95, r: [Math.PI / 2, 0, 0], ol: 0.025 });
    for (const s of [-1, 1]) { part(g, G.s, '#FF9AA2', { p: [s * 0.62, -0.05, 0.7], s: [0.16, 0.1, 0.06], ol: 0 }); part(g, G.s, y, { p: [s * 1.05, -0.15, 0.2], s: 0.22 });
      part(g, G.s, '#FF5A4E', { p: [s * 0.45, -1.1, 0.35], s: [0.34, 0.16, 0.42] }); part(g, G.c, '#FF5A4E', { p: [s * 0.38, 0.95, 0], s: [0.14, 0.4, 0.14], r: [0, 0, -s * 0.4] }); }
    part(g, G.c, '#FF5A4E', { p: [0, 1.05, 0], s: [0.14, 0.45, 0.14] }); },
  ary(g) { const t = '#16A394';
    part(g, G.s, t, { p: [0, -0.1, 0], s: [0.75, 1.2, 0.7] }); part(g, G.s, '#9CE8DC', { p: [0, -0.35, 0.42], s: [0.5, 0.75, 0.3], ol: 0 });
    eyes(g, 0.5, 0.55, 0.3, 0.2); smile(g, 0.2, 0.66, 0.2); part(g, G.o, '#FFC93C', { p: [0, 0.98, 0.6], s: [0.16, 0.16, 0.08] });
    for (const s of [-1, 1]) { part(g, G.c, t, { p: [s * 0.42, 1.55, 0], s: [0.22, 0.9, 0.18], r: [0, 0, -s * 0.2] }); part(g, G.c, '#FF9AA2', { p: [s * 0.42, 1.5, 0.08], s: [0.11, 0.62, 0.08], r: [0, 0, -s * 0.2], ol: 0 });
      part(g, G.s, t, { p: [s * 0.78, -0.3, 0.15], s: [0.16, 0.36, 0.16], r: [0, 0, s * 0.3] }); part(g, G.s, '#FFC93C', { p: [s * 0.3, -1.3, 0.2], s: [0.28, 0.14, 0.38] }); } }
};
Object.assign(B, SUP.makeBuilders({ part, G, eyes, smile, fan, dots, INKC }));
function buildChar(c) {
  const inner = new T.Group(); B[c.id](inner);
  const box = new T.Box3().setFromObject(inner), size = box.getSize(new T.Vector3()), ctr = box.getCenter(new T.Vector3());
  const k = Math.min(1.8 / size.y, 2.4 / size.x);
  inner.scale.setScalar(k); inner.position.set(-ctr.x * k, -box.min.y * k, -ctr.z * k);
  const root = new T.Group(); root.add(inner); return root;
}
/* ---------- helpers ---------- */
const TAU = Math.PI * 2, Yax = new T.Vector3(0, 1, 0);
const clamp01 = v => Math.min(1, Math.max(0, v));
const sm = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeIO = t => t * t * (3 - 2 * t);
const backOut = t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

/* ---------- uneven egg shape: u around, v from tip (0) to base (1) ---------- */
const SU = 120, SV = 90, EGG_TOP = 1.28;
function eggP(u, v) {
  const th = u * TAU, ph = v * Math.PI, y0 = Math.cos(ph), r0 = Math.sin(ph), rs = (1 - 0.15 * y0) * 0.9;
  const bump = 1 + r0 * (0.04 * Math.sin(2 * th + 1.1 + 2 * y0) + 0.028 * Math.sin(3 * th - 0.7 - 3 * y0));
  return [r0 * Math.cos(th) * rs * bump, y0 * EGG_TOP, r0 * Math.sin(th) * rs * bump];
}
function eggN(u, v) {
  const e = 1e-3; v = Math.min(Math.max(v, 0.004), 0.996);
  const a = eggP(u + e, v), b = eggP(u - e, v), c = eggP(u, v + e), d = eggP(u, v - e);
  const du = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
  const n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}
function calcN(pos, nor) {      // normals from the grid, wrapping across the seam so there is no visible line
  const W = SU + 1;
  for (let j = 0; j <= SV; j++) for (let i = 0; i <= SU; i++) {
    const k = j * W + i;
    if (j === 0 || j === SV) { nor[k * 3] = 0; nor[k * 3 + 1] = j ? -1 : 1; nor[k * 3 + 2] = 0; continue; }
    const L = j * W + (i === 0 ? SU - 1 : i - 1), R = j * W + (i === SU ? 1 : i + 1), U = (j - 1) * W + i, D = (j + 1) * W + i;
    const ax = pos[R * 3] - pos[L * 3], ay = pos[R * 3 + 1] - pos[L * 3 + 1], az = pos[R * 3 + 2] - pos[L * 3 + 2];
    const bx = pos[D * 3] - pos[U * 3], by = pos[D * 3 + 1] - pos[U * 3 + 1], bz = pos[D * 3 + 2] - pos[U * 3 + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz) || 1;
    nor[k * 3] = nx / l; nor[k * 3 + 1] = ny / l; nor[k * 3 + 2] = nz / l;
  }
}
function gridIndex(cu, cv) { const idx = [], W = cu + 1; for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); } return idx; }

/* ---------- foil designs (placeholders, drawn by code) ---------- */
const FOILS = {
  common: { a: '#E4F7F2', b: '#9FDCCF' }, uncommon: { a: '#D3F0C2', b: '#86CF6E' }, rare: { a: '#BFE3FF', b: '#5EB4F5' }, epic: { a: '#FFD0DE', b: '#FF86A8' },
  legendary: { a: '#FFE48A', b: '#F2A81C' }, mythic: { a: '#E6D4FF', b: '#8EE3F5' }, special: { a: '#2A2E78', b: '#12154A', t: '#FFC93C' }
};
function star(x, cx, cy, R, fill, n) { n = n || 5; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? R * 0.45 : R; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); x.fillStyle = fill; x.fill(); x.stroke(); }
function circ(x, cx, cy, r, fill) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = fill; x.fill(); x.stroke(); }
const MOTIF = {
  common(x, W, H, rep) { x.fillStyle = '#16A394'; x.fillRect(-10, 300, W + 20, 76); x.beginPath(); x.rect(-10, 300, W + 20, 76); x.stroke();
    rep(() => { for (let i = 0; i < 8; i++) { circ(x, i * 128 + 64, 120, 24, '#fff'); circ(x, i * 128 + 128, 215, 15, '#FFC93C'); circ(x, i * 128 + 64, 440, 20, '#fff'); } }); },
  uncommon(x, W, H, rep) { x.lineWidth = 5; rep(() => { for (let i = 1; i < 16; i += 2) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64 + 130, H); x.lineTo(i * 64 + 160, H); x.lineTo(i * 64 + 30, 0); x.closePath(); x.fillStyle = '#fff'; x.fill(); x.stroke(); } });
    x.lineWidth = 7; rep(() => { for (let i = 0; i < 8; i++) circ(x, i * 128 + 20, 256, 20, '#FF5A4E'); }); },
  rare(x, W, H, rep) { [100, 230, 360, 470].forEach((y, k) => { x.beginPath(); for (let i = 0; i <= W; i += 8) { const yy = y + Math.sin(i / W * TAU * 8 + k) * 22; if (i) x.lineTo(i, yy); else x.moveTo(i, yy); } x.lineWidth = 14; x.strokeStyle = '#fff'; x.stroke(); });
    x.lineWidth = 7; x.strokeStyle = INKC; rep(() => { for (let i = 0; i < 4; i++) { star(x, i * 256 + 128, 170, 36, '#FFC93C'); star(x, i * 256, 300, 28, '#fff'); } }); },
  epic(x, W, H, rep) { const n = 16; [150, 330].forEach((y0, k) => { for (const pass of [0, 1]) { x.beginPath(); for (let i = 0; i <= n; i++) x.lineTo(i * W / n, y0 + (i % 2 ? 40 : -40)); x.lineWidth = pass ? 15 : 27; x.strokeStyle = pass ? (k ? '#fff' : '#FFC93C') : INKC; x.stroke(); } });
    x.lineWidth = 6; x.strokeStyle = INKC; rep(() => { for (let i = 0; i < 8; i++) { circ(x, i * 128 + 64, 250, 18, '#fff'); circ(x, i * 128, 50, 14, '#FFC93C'); circ(x, i * 128 + 64, 465, 16, '#fff'); } }); },
  legendary(x, W, H, rep) { x.lineWidth = 6; rep(() => { for (let r = 0; r < 6; r++) for (let i = 0; i < 8; i++) { const cx = i * 128 + (r % 2 ? 64 : 0), cy = r * 100 + 20;
      x.beginPath(); x.moveTo(cx, cy - 60); x.lineTo(cx + 58, cy); x.lineTo(cx, cy + 60); x.lineTo(cx - 58, cy); x.closePath(); x.fillStyle = (i + r) % 2 ? '#FFF2B0' : '#FFD24D'; x.fill(); x.stroke(); }
    for (let i = 0; i < 4; i++) star(x, i * 256 + 64, 256, 36, '#fff', 6); }); },
  mythic(x, W, H, rep) { rep(() => { for (let i = 0; i < 32; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 32, 0); x.lineTo(i * 32 - 148, H); x.lineTo(i * 32 - 180, H); x.closePath(); x.fillStyle = 'hsl(' + (i * 11.25) + ',85%,78%)'; x.fill(); } });
    x.lineWidth = 9; x.strokeStyle = 'rgba(255,255,255,.92)'; rep(() => { for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(i * 256 + 128, 256, 74, 0.3, 5.2); x.stroke(); x.beginPath(); x.arc(i * 256 + 128, 256, 36, 3.4, 8.2); x.stroke(); } });
    x.lineWidth = 6; x.strokeStyle = INKC; rep(() => { for (let i = 0; i < 8; i++) star(x, i * 128 + 64, i % 2 ? 80 : 440, 24, '#fff', 4); }); },
  special(x, W, H, rep) { let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; x.lineWidth = 4; x.strokeStyle = '#FFF3B0';
    for (let i = 0; i < 90; i++) { const px = rnd() * W, py = rnd() * H, R = 5 + rnd() * 16; rep(() => { if (i % 3) circ(x, px, py, R * 0.35, i % 2 ? '#FFE066' : '#fff'); else star(x, px, py, R * 1.4, '#FFC93C', 4); }); }
    x.lineCap = 'round'; for (let i = 0; i < 3; i++) { const px = i * 340 + 120, py = 110 + i * 100; x.strokeStyle = '#fff'; x.lineWidth = 10; x.beginPath(); x.moveTo(px, py); x.lineTo(px + 150, py + 50); x.stroke(); x.strokeStyle = '#FFC93C'; x.lineWidth = 4; x.beginPath(); x.moveTo(px - 40, py - 14); x.lineTo(px + 150, py + 50); x.stroke(); } }
};
const foilCache = {};
function foilCanvas(r) {
  if (foilCache[r]) return foilCache[r];
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), P = FOILS[r];
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P.a); g.addColorStop(1, P.b); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.lineWidth = 7; x.strokeStyle = INKC; x.lineJoin = 'round'; x.lineCap = 'round';
  MOTIF[r](x, W, H, fn => { for (const o of [-W, 0, W]) { x.save(); x.translate(o, 0); fn(); x.restore(); } });
  return foilCache[r] = c;
}
let crinkleT = null;
function crinkle() {
  if (crinkleT) return crinkleT; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 340; i++) { const px = Math.random() * 256, py = Math.random() * 256; x.fillStyle = 'hsl(0,0%,' + (25 + Math.random() * 55) + '%)'; x.beginPath(); x.moveTo(px, py);
    x.lineTo(px + (Math.random() - 0.5) * 70, py + (Math.random() - 0.5) * 70); x.lineTo(px + (Math.random() - 0.5) * 70, py + (Math.random() - 0.5) * 70); x.closePath(); x.fill(); }
  const c2 = document.createElement('canvas'); c2.width = c2.height = 256; const x2 = c2.getContext('2d'); x2.filter = 'blur(1.8px)'; x2.drawImage(c, 0, 0);
  crinkleT = new T.CanvasTexture(c2); crinkleT.wrapS = crinkleT.wrapT = T.RepeatWrapping; crinkleT.repeat.set(4, 3); return crinkleT;
}
const foilMats = {};
function foilMat(r) {
  if (!foilMats[r]) { const t = new T.CanvasTexture(foilCanvas(r)); t.anisotropy = 4; t.wrapS = T.RepeatWrapping;
    foilMats[r] = new T.MeshStandardMaterial({ map: t, metalness: 0.75, roughness: 0.34, envMap: ENV, envMapIntensity: 1.1, bumpMap: crinkle(), bumpScale: 0.9, side: T.DoubleSide }); }
  return foilMats[r].clone();
}
function petalGeo(k, N, off, pb) {
  const cu = 10, cv = 72, pos = [], uv = [];
  for (let j = 0; j <= cv; j++) for (let i = 0; i <= cu; i++) {
    const u = (k + i / cu) / N, v = j / cv, p = eggP(u, v), n = eggN(u, v), th = u * TAU, ph = v * Math.PI;
    const cr = 0.5 * Math.sin(9 * th + 4 * Math.sin(6 * ph + 1)) + 0.35 * Math.sin(14 * th - 5 * ph + 2 * Math.sin(11 * ph)) + 0.25 * Math.sin(23 * th + 17 * ph), o = off + 0.011 * cr;
    pos.push(p[0] + n[0] * o - pb.x, p[1] + n[1] * o - pb.y, p[2] + n[2] * o - pb.z); uv.push(u, 1 - v);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(gridIndex(cu, cv)); g.computeVertexNormals(); return g;
}
function buildFoil(r) {
  const g = new T.Group(), N = 6, off = 0.045, pb = new T.Vector3(0, -EGG_TOP - off, 0), mat = foilMat(r), petals = [];
  for (let k = 0; k < N; k++) {
    const piv = new T.Group(), phi = (k + 0.5) / N * TAU; piv.position.copy(pb); piv.add(new T.Mesh(petalGeo(k, N, off, pb), mat));
    piv.userData = { ax: new T.Vector3(-Math.sin(phi), 0, Math.cos(phi)), tw: (Math.random() - 0.5) * 0.6, lag: k * 0.03, vx: Math.cos(phi), vz: Math.sin(phi) };
    g.add(piv); petals.push(piv);
  }
  const twist = new T.Mesh(new T.ConeGeometry(0.2, 0.4, 7), new T.MeshStandardMaterial({ color: FOILS[r].t || FOILS[r].b, metalness: 0.8, roughness: 0.3, envMap: ENV, flatShading: true }));
  twist.position.set(0, EGG_TOP + off + 0.2, 0); g.add(twist); g.userData = { petals, mat, twist }; return g;
}
const qa = new T.Quaternion(), qb = new T.Quaternion();
function poseFoil(g, p) {       // p: 0 = wrapped, 1 = fully peeled open
  const d = g.userData;
  d.petals.forEach(piv => { const e = easeIO(clamp01(p * 1.25 - piv.userData.lag)); qa.setFromAxisAngle(piv.userData.ax, -e * 1.35); qb.setFromAxisAngle(Yax, piv.userData.tw * e); piv.quaternion.copy(qa).multiply(qb); piv.scale.setScalar(1 - 0.4 * e); });
  d.twist.visible = p < 0.06;
}

/* ---------- chocolate: a grid we can bite chunks out of ---------- */
const CH_A = new T.Color('#5A2E1A'), CH_B = new T.Color('#7B4528'), CH_IN = new T.Color('#B27648'), CREAM = new T.Color('#F6E3C0');
function buildChoc() {
  const nv = (SU + 1) * (SV + 1), pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), c = new T.Color();
  for (let j = 0, k = 0; j <= SV; j++) for (let i = 0; i <= SU; i++, k++) {
    const u = i / SU, v = j / SV, p = eggP(u, v); pos[k * 3] = p[0]; pos[k * 3 + 1] = p[1]; pos[k * 3 + 2] = p[2]; uv[k * 2] = u; uv[k * 2 + 1] = 1 - v;
    const dd = Math.abs(p[1] - (0.05 + 0.1 * Math.abs(((u * 20) % 1) * 2 - 1))), w = 1 - clamp01((dd - 0.02) / 0.03);
    c.copy(CH_A).lerp(CH_B, (p[1] + 1.3) / 2.6 * 0.6).lerp(CREAM, w * 0.95); col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  const geo = new T.BufferGeometry(); calcN(pos, nor);
  geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setIndex(gridIndex(SU, SV));
  const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.05, envMap: ENV, envMapIntensity: 1.0 }));
  mesh.add(new T.Mesh(geo, hull(0.05))); return mesh;
}
function carve(mesh, c, n, R, D, seed) {           // c: bite centre on the surface, n: outward normal, R: bite radius, D: depth
  const geo = mesh.geometry, pos = geo.attributes.position.array, col = geo.attributes.color.array, nor = geo.attributes.normal.array;
  const t = new T.Vector3(0, 1, 0).cross(n); if (t.lengthSq() < 1e-3) t.set(1, 0, 0); t.normalize(); const b = new T.Vector3().crossVectors(n, t), w = new T.Vector3();
  for (let k = 0, m = pos.length / 3; k < m; k++) {
    w.set(pos[k * 3] - c.x, pos[k * 3 + 1] - c.y, pos[k * 3 + 2] - c.z); const d = w.length(); if (d > R * 1.2) continue;
    const th = Math.atan2(w.dot(b), w.dot(t)), Rt = R * (1 + 0.1 * Math.cos(8 * th + seed) + 0.05 * Math.cos(13 * th + 2 * seed)); if (d >= Rt) continue;
    const s = d / Rt, dep = D * Math.sqrt(1 - s * s), wg = 1 - sm(0.7, 0.96, s);
    pos[k * 3] -= n.x * dep; pos[k * 3 + 1] -= n.y * dep; pos[k * 3 + 2] -= n.z * dep;
    col[k * 3] += (CH_IN.r - col[k * 3]) * wg; col[k * 3 + 1] += (CH_IN.g - col[k * 3 + 1]) * wg; col[k * 3 + 2] += (CH_IN.b - col[k * 3 + 2]) * wg;
  }
  calcN(pos, nor); geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = geo.attributes.color.needsUpdate = true; geo.computeBoundingSphere();
}

/* ---------- particles and pedestal ---------- */
const parts = [], PG = { box: new T.BoxGeometry(1, 1, 1), tet: new T.TetrahedronGeometry(1), oct: G.o }, PM = {};
const pmat = c => PM[c] || (PM[c] = new T.MeshBasicMaterial({ color: c }));
function spawn(kind, col, pos, vel, size, ttl, grav) {
  const m = new T.Mesh(PG[kind], pmat(col)); m.position.copy(pos); m.scale.setScalar(size); m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  scene.add(m); parts.push({ m, v: vel, size, ttl, t: 0, g: grav });
}
function stepParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.t += dt; p.v.y -= p.g * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += 6 * dt; p.m.rotation.y += 4 * dt;
    const k = p.t / p.ttl; p.m.scale.setScalar(p.size * (k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.4) : 1)); if (k >= 1) { scene.remove(p.m); parts.splice(i, 1); }
  }
}
function burstAt(pos, n, kind, cols, speed, size, ttl, grav, up) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, e = Math.random() * Math.PI - Math.PI / 2, v = new T.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e) + (up || 0), Math.sin(a) * Math.cos(e)).multiplyScalar(speed * (0.4 + Math.random() * 0.8));
    spawn(kind, cols[i % cols.length], pos, v, size * (0.6 + Math.random() * 0.8), ttl * (0.7 + Math.random() * 0.6), grav);
  }
}
const PED_TOP = -1.36, ped = new T.Group(); ped.position.y = PED_TOP; scene.add(ped);
part(ped, G.y, '#12998B', { p: [0, -0.07, 0], s: [1.75, 0.14, 1.75], ol: 0.04 }); part(ped, G.y, '#0E7F73', { p: [0, 0.004, 0], s: [1.05, 0.012, 1.05], ol: 0 });
/* ---------- the card: drawn on a canvas, spun in 3D behind the character. No character picture on it. ---------- */
const FD = '"Lilita One","Arial Rounded MT Bold",system-ui,sans-serif', FB = '"Nunito",system-ui,sans-serif';
const PAPER = { common: '#EFFAF7', uncommon: '#EAF7E2', rare: '#E3F2FF', epic: '#FFE9F0', legendary: '#FFF1BE', mythic: '#F1E8FF', special: '#1B1F4B' };
const EGG_PATH = 'M20 3C31 3 38 19 38 31c0 11-8 16-18 16S2 42 2 31C2 19 9 3 20 3Z';
function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function fitText(x, s, maxW, px, min, font) { do { x.font = font(px); px -= 1; } while (x.measureText(s).width > maxW && px > min); }
function eggEmblem(x, cx, cy, k, fill, band) {
  x.save(); x.translate(cx - 20 * k, cy - 25 * k); x.scale(k, k); const p = new Path2D(EGG_PATH);
  x.fillStyle = fill; x.fill(p); x.lineWidth = 3; x.strokeStyle = INKC; x.stroke(p);
  x.beginPath(); x.moveTo(5, 30); x.lineTo(12, 25); x.lineTo(19, 30); x.lineTo(26, 25); x.lineTo(33, 30); x.lineWidth = 4; x.strokeStyle = band; x.lineJoin = 'round'; x.stroke(); x.restore();
}
function cardFront(c) {
  const R = RAR[RI[c.r]], sp = c.r === 'special', cv = document.createElement('canvas'); cv.width = 640; cv.height = 896; const x = cv.getContext('2d');
  const txt = sp ? '#FFF3B0' : INKC, mut = sp ? '#B9BDF0' : '#46646C', trk = sp ? '#2E3478' : '#D5E4E7';
  rr(x, 8, 8, 624, 880, 50); x.fillStyle = R.hex; x.fill(); x.lineWidth = 14; x.strokeStyle = INKC; x.stroke();
  rr(x, 34, 34, 572, 828, 34); x.fillStyle = PAPER[c.r]; x.fill(); x.lineWidth = 6; x.stroke();
  x.textBaseline = 'alphabetic'; x.fillStyle = txt; fitText(x, c.name, 360, 70, 36, p => p + 'px ' + FD); x.textAlign = 'left'; x.fillText(c.name, 60, 106);
  x.textAlign = 'right'; x.font = '64px ' + FD; const hw = x.measureText(String(c.hp)).width; x.fillStyle = txt; x.fillText(String(c.hp), 580, 106); x.fillStyle = '#FF5A4E'; x.font = '800 28px ' + FB; x.fillText('HP', 580 - hw - 10, 104);
  x.font = '800 24px ' + FB; const pw = x.measureText(R.name).width + 36; rr(x, 60, 128, pw, 38, 19); x.fillStyle = sp ? '#12313A' : R.hex; x.fill(); x.lineWidth = 5; x.strokeStyle = sp ? '#FFC93C' : INKC; x.stroke();
  x.textAlign = 'center'; x.fillStyle = sp ? '#FFC93C' : INKC; x.fillText(R.name, 60 + pw / 2, 155); x.textAlign = 'left'; x.fillStyle = mut; x.fillText(c.kind, 60 + pw + 16, 155);
  x.save(); rr(x, 60, 496, 520, 296, 28); x.clip(); x.drawImage(foilCanvas(c.r), 60, 0, 900, 512, 60, 496, 520, 296);
  eggEmblem(x, 320, 644, 3.2, FOILS[c.r].b, sp ? '#FFC93C' : '#fff'); x.restore(); rr(x, 60, 496, 520, 296, 28); x.lineWidth = 6; x.strokeStyle = INKC; x.stroke();
  const bar = (lab, val, max, x0, w, y, big, col) => { x.textAlign = 'left'; x.fillStyle = txt; x.font = '800 ' + (big ? 30 : 24) + 'px ' + FB; x.fillText(lab, x0, y); x.textAlign = 'right'; x.font = (big ? 54 : 36) + 'px ' + FD; x.fillText(String(val), x0 + w, y + (big ? 6 : 2));
    const by = y + (big ? 16 : 10), bh = big ? 22 : 16; rr(x, x0, by, w, bh, bh / 2); x.fillStyle = trk; x.fill(); rr(x, x0, by, Math.max(bh, w * Math.min(1, val / max)), bh, bh / 2); x.fillStyle = col; x.fill(); x.lineWidth = 3; x.strokeStyle = INKC; rr(x, x0, by, w, bh, bh / 2); x.stroke(); };
  bar('Attack Power', c.atk, 220, 60, 520, 240, true, '#FF5A4E'); bar('Defense', c.def, 160, 60, 244, 326, false, '#16A394'); bar('Speed', c.spd, 140, 336, 244, 326, false, '#FFC93C');
  rr(x, 60, 372, 520, 100, 22); x.fillStyle = sp ? '#2E3478' : R.hex + '66'; x.fill(); x.lineWidth = 4; x.strokeStyle = INKC; x.stroke();
  x.textAlign = 'left'; x.fillStyle = txt; x.font = '34px ' + FD; x.fillText(c.move, 82, 415); fitText(x, c.mt, 480, 22, 14, p => '600 ' + p + 'px ' + FB); x.fillStyle = mut; x.fillText(c.mt, 82, 452);
  x.fillStyle = mut; x.font = '800 22px ' + FB; x.fillText('SupEggs   No. ' + String(c.no).padStart(3, '0'), 60, 836);
  x.lineWidth = 3; x.strokeStyle = INKC; for (let i = 0; i <= RI[c.r]; i++) star(x, 578 - i * 30, 826, 13, '#FFC93C');
  return cv;
}
function cardBack(c) {
  const R = RAR[RI[c.r]], cv = document.createElement('canvas'); cv.width = 640; cv.height = 896; const x = cv.getContext('2d');
  rr(x, 8, 8, 624, 880, 50); x.fillStyle = R.hex; x.fill(); x.lineWidth = 14; x.strokeStyle = INKC; x.stroke();
  x.save(); rr(x, 34, 34, 572, 828, 34); x.clip(); x.fillStyle = FOILS[c.r].a; x.fillRect(0, 0, 640, 896); x.fillStyle = FOILS[c.r].b;
  for (let i = -10; i < 30; i += 2) { x.beginPath(); x.moveTo(i * 60, 0); x.lineTo(i * 60 + 60, 0); x.lineTo(i * 60 + 60 - 700, 896); x.lineTo(i * 60 - 700, 896); x.closePath(); x.fill(); } x.restore();
  rr(x, 34, 34, 572, 828, 34); x.lineWidth = 6; x.strokeStyle = INKC; x.stroke(); eggEmblem(x, 320, 330, 6.5, R.hex, '#FFC93C');
  x.textAlign = 'center'; x.font = '88px ' + FD; x.lineWidth = 14; x.strokeStyle = INKC; x.lineJoin = 'round'; x.strokeText('SupEggs', 320, 560); x.fillStyle = '#fff'; x.fillText('SupEggs', 320, 560); return cv;
}
function buildCard(c) {
  const g = new T.Group(), H = 4.0, Wd = H * 640 / 896, ft = new T.CanvasTexture(cardFront(c)), bt = new T.CanvasTexture(cardBack(c)); ft.anisotropy = bt.anisotropy = 4;
  const fm = new T.ShaderMaterial({
    uniforms: { map: { value: ft }, time: { value: 0 }, holo: { value: [0.3, 0.38, 0.5, 0.65, 0.8, 1, 1][RI[c.r]] } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform float time; uniform float holo; varying vec2 vUv; void main(){ vec4 c = texture2D(map, vUv); if(c.a < 0.5) discard;'
      + ' float b = fract(vUv.x*0.9 + vUv.y*0.6 - time*0.3); float band = smoothstep(0.0,0.07,b)*(1.0-smoothstep(0.07,0.2,b));'
      + ' vec3 rb = 0.5 + 0.5*cos(6.2831*(vUv.x*1.4 + vUv.y + time*0.15) + vec3(0.0,2.1,4.2)); c.rgb += band*holo*(vec3(0.5) + 0.5*rb); gl_FragColor = vec4(c.rgb,1.0); }'
  });
  const front = new T.Mesh(new T.PlaneGeometry(Wd, H), fm); front.position.z = 0.006;
  const back = new T.Mesh(new T.PlaneGeometry(Wd, H), new T.MeshBasicMaterial({ map: bt, transparent: true, alphaTest: 0.5 })); back.rotation.y = Math.PI; back.position.z = -0.006;
  g.add(front, back); g.userData.fm = fm; return g;
}

/* ---------- inventory, tray, album ---------- */
const mkInv = () => Object.assign({}, CFG.starterEggs);
const W = { kaudi: 0, gems: 0 };
let INV = mkInv(); const FOUND = {};
let TEST = false;                                  // owner-only switch: lets the look-only eggs be opened, and nothing from them is saved
const idleNow = () => S.st === 'look' || S.st === 'empty' || S.st === 'wait' || S.st === 'gate' || (S.st === 'foil' && S.peelT === 0);
const eggSvg = r => '<svg viewBox="0 0 40 50" aria-hidden="true" focusable="false"><path d="' + EGG_PATH + '" fill="' + FOILS[r].b + '" stroke="#12313A" stroke-width="3"/><path d="M5 30l7-5 7 5 7-5 7 5" fill="none" stroke="' + (r === 'special' ? '#FFC93C' : '#fff') + '" stroke-width="4" stroke-linejoin="round"/></svg>';
const owned = r => RI[r] <= RI.rare || (INV[r] || 0) > 0;
let traySig = '';
function renderTray() {
  traySig = RAR.map(r => owned(r.id)).join();
  const own = $('#tray'), prev = $('#trayPrev'); own.innerHTML = ''; prev.innerHTML = '';
  const chip = (r, preview) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.r = r; b.dataset.pv = preview ? '1' : '';
    b.innerHTML = eggSvg(r) + '<b>' + RAR[RI[r]].name + '</b><small>' + (preview ? 'Look only' : '×' + (INV[r] || 0)) + '</small>'; return b; };
  RAR.forEach(r => (owned(r.id) ? own.appendChild(chip(r.id, false)) : prev.appendChild(chip(r.id, true))));
}
function updateTray() {
  if (traySig !== RAR.map(r => owned(r.id)).join()) renderTray();
  const busy = !idleNow();
  document.querySelectorAll('.chip').forEach(b => { const own = !b.dataset.pv, n = INV[b.dataset.r] || 0;
    b.setAttribute('aria-pressed', String(b.dataset.r === S.rar && !!b.dataset.pv === S.preview)); b.disabled = busy || (own && n < 1);
    b.querySelector('small').textContent = own ? '×' + n : TEST ? 'Test' : 'Look only'; });
  const sw = $('#testSwitch'); sw.checked = TEST; sw.disabled = busy; document.querySelectorAll('.tools .btn').forEach(b => { b.disabled = busy || !TEST; });
  $('#prevSub').textContent = TEST ? 'Test mode is on. You can open these, and nothing is saved.' : 'Take a look at the rarer eggs. Win or buy one to open it.';
  $('#prevSub').hidden = !$('#trayPrev').children.length;
  $('#emptySub').textContent = TEST ? 'Test mode is on. Refill the starter eggs, or open any egg from the tray.' : 'Win games for Kaudi and chests, or buy an egg in the shop.';
}
/* ---------- the egg clock: a break after each egg, a long rest after three, at most 15 a day ---------- */
const MIN = 60e3, HOUR = 3600e3, BREAK_MS = CFG.breakMinutes * MIN, REST_MS = CFG.restHours * HOUR, SESSION_EGGS = CFG.eggsPerSession, DAY_CAP = CFG.eggsPerDay;
let clockOffset = 0;                                  // only the owner test tools move this
const nowMs = () => Date.now() + clockOffset;
const P = { day: '', opened: 0, session: 0, kind: null, startAt: 0, readyAt: 0, ticket: false, q: 0 };     // the saved part of the clock. ticket: a game was won for the next egg, q: games started in this wait
const pad2 = n => String(n).padStart(2, '0');
const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
const nextMidnight = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); };
const openedToday = t => (P.day === dayKey(t) ? P.opened : 0);              // a new date simply reads as zero, nothing is rewritten at midnight
const sessionNow = t => (P.kind === 'rest' && t >= P.readyAt ? 0 : P.session);   // the long rest ends the session
function lockInfo(t = nowMs()) {                      // null when an egg may be opened, otherwise why not and until when
  const capped = openedToday(t) >= DAY_CAP, mid = nextMidnight(t), timer = P.readyAt > t ? P.readyAt : 0, until = Math.max(timer, capped ? mid : 0);
  if (!until) return null;
  const day = capped && mid >= timer;                 // the daily limit only shows when it is the last thing to end
  return { kind: day ? 'day' : (P.kind || 'break'), until, from: P.startAt && P.startAt < until ? P.startAt : until - BREAK_MS };
}
function fmt(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return (h ? h + ':' + pad2(m) : pad2(m)) + ':' + pad2(s % 60);
}
const LOCK = {
  break: { pill: 'Break', btn: 'Next egg in ', why: 'A ' + BREAK_MS / MIN + '-minute break after every egg.', hint: 'Taking a short break. This egg unlocks when the timer ends.' },
  rest: { pill: 'Resting', btn: 'Next egg in ', why: 'A ' + REST_MS / HOUR + '-hour rest after every third egg.', hint: 'Resting after three eggs. This egg unlocks when the timer ends.' },
  day: { pill: 'Daily limit', btn: 'New day in ', why: 'You opened all ' + DAY_CAP + ' eggs for today. More at midnight.', hint: 'You opened ' + DAY_CAP + ' eggs today. This egg unlocks at midnight.' }
};
const waitLabel = () => { const li = lockInfo(); return li ? LOCK[li.kind].btn + fmt(li.until - nowMs()) : 'Ready'; };

let clkSig = '', clkLast = 0;
function renderClock(force) {
  const t = nowMs(), li = lockInfo(t), opened = openedToday(t), sess = Math.min(SESSION_EGGS, sessionNow(t));
  const total = Object.keys(INV).reduce((a, r) => a + (INV[r] || 0), 0), kind = li ? li.kind : total > 0 ? 'ready' : 'none';
  const txt = li ? fmt(li.until - t) : total > 0 ? 'Ready to open' : 'No eggs left';
  const pct = li ? Math.round(Math.min(1, Math.max(0, (t - li.from) / Math.max(1, li.until - li.from))) * 100) : 0;
  if (S.st === 'wait' && li) { const lbl = LOCK[kind].btn + txt; if (actBtn.textContent !== lbl) actBtn.textContent = lbl; }
  const sig = [kind, txt, pct, opened, sess, P.ticket].join('|'); if (!force && sig === clkSig) return; clkSig = sig;
  const pill = $('#clkPill'); pill.textContent = li ? LOCK[kind].pill : kind === 'ready' ? 'Ready' : 'Empty'; pill.className = 'pill ' + kind;
  $('#clkTime').textContent = txt; $('#clkWhy').textContent = li ? LOCK[kind].why : total < 1 ? 'Games and the shop will bring more eggs.' : P.ticket ? 'Open an egg whenever you like.' : 'Win a quick game to unlock your next egg.';
  const bar = $('#clkBar'); bar.hidden = !li; bar.style.setProperty('--w', pct + '%');
  [...$('#clkSession').children].forEach((el, i) => el.classList.toggle('on', i < sess)); $('#clkSessionTxt').textContent = sess + ' of ' + SESSION_EGGS;
  const days = $('#clkDays'); if (!days.children.length) for (let i = 0; i < DAY_CAP; i++) days.appendChild(document.createElement('i'));
  [...days.children].forEach((el, i) => el.classList.toggle('on', i < opened)); $('#clkDaysTxt').textContent = opened + ' of ' + DAY_CAP;
}
function clockTick(ms) {                              // four times a second: unlock the egg when its time is up and keep the numbers fresh
  if (!STORE.booted || ms - clkLast < 250) return; clkLast = ms;
  if (STORE.pending && idleNow()) adoptPending(true);
  const li = lockInfo();
  if (S.st === 'wait') { if (!li) unlockEgg(); else if (li.kind !== S.lockKind) { S.lockKind = li.kind; setHint(LOCK[li.kind].hint); } }
  else if ((S.st === 'gate' || (S.st === 'foil' && S.peelT === 0)) && !S.preview && li) loadEgg(S.rar, false);      // an untouched egg locks if a timer turns up
  renderClock(false); renderPlay(false);
}
function commitEgg(r, c) {                            // the egg is used up the moment the character appears, so reloading cannot roll it again
  adoptPending(false);
  const t = nowMs(), s = sessionNow(t) + 1;
  INV[r] = Math.max(0, (INV[r] || 0) - 1); FOUND[c.id] = (FOUND[c.id] || 0) + 1;
  P.opened = openedToday(t) + 1; P.day = dayKey(t); P.session = s; P.startAt = t; P.ticket = false; P.q = 0;
  if (s >= SESSION_EGGS) { P.kind = 'rest'; P.readyAt = t + REST_MS; } else { P.kind = 'break'; P.readyAt = t + BREAK_MS; }
  saveProgress(); renderFound(); updateTray(); renderClock(true); renderPlay(true); renderShop();
}
function cutTimer(ms) {                               // takes time off a running break or rest (won games use this)
  const t = nowMs(); if (P.readyAt <= t) return false;
  P.readyAt = Math.max(t, P.readyAt - ms); saveProgress(); renderClock(true); return true;
}
function setOpenedToday(n) { P.day = dayKey(nowMs()); P.opened = Math.max(0, Math.min(99, n)); saveProgress(); renderClock(true); }
function advanceClock(ms) { clockOffset += ms; renderClock(true); }                // test hook only
function resetAll() { freshState(); saveProgress(); refreshAll(); }

/* ---------- saved progress: this account's private storage for the page when it can be reached, plus a copy in this browser ---------- */
const SAVE_KEY = 'supeggs.save.v1', SOUND_KEY = 'supeggs.sound';
const lsGet = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } };
const STORE = { uid: null, ref: null, rev: 0, booted: false, cloud: false, synced: false, canWrite: true, lsOk: true, busy: false, dirty: false, failed: false, pending: null };
const toInt = (v, lo, hi) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : null);
function clean(d) {                                   // anything read back is checked, a damaged save is ignored rather than trusted
  if (!d || typeof d !== 'object' || d.v !== 1 || !d.inv || typeof d.inv !== 'object') return null;
  const rev = toInt(d.rev, 0, 1e9); if (rev === null) return null;
  const inv = {}; Object.keys(RI).forEach(r => { const n = toInt(d.inv[r], 0, 999); if (n !== null) inv[r] = n; });
  const found = {}; if (d.found && typeof d.found === 'object') CHARS.forEach(c => { const v = d.found[c.id], n = typeof v === 'number' && v >= 1 ? toInt(v, 1, 9999) : null; if (n !== null) found[c.id] = n; });
  const q = d.p && typeof d.p === 'object' ? d.p : {}, lim = Date.now() + REST_MS + MIN;
  const readyAt = Math.min(lim, toInt(q.readyAt, 0, 4e12) || 0), startAt = Math.min(readyAt, toInt(q.startAt, 0, 4e12) || 0);
  const kind = q.kind === 'rest' ? 'rest' : (q.kind === 'break' || readyAt) ? 'break' : null;
  const w = d.w && typeof d.w === 'object' ? d.w : {};
  return { rev, w: { kaudi: toInt(w.kaudi, 0, 1e9) || 0, gems: toInt(w.gems, 0, 1e6) || 0 }, uid: typeof d.uid === 'string' ? d.uid : null, inv, found,
    p: { day: typeof q.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(q.day) ? q.day : '', opened: toInt(q.opened, 0, 99) || 0, session: toInt(q.session, 0, SESSION_EGGS) || 0, kind, startAt, readyAt, ticket: q.ticket === true, q: toInt(q.q, 0, 99) || 0 } };
}
function applyState(d) { INV = Object.assign({ common: 0, uncommon: 0, rare: 0 }, d.inv); Object.keys(FOUND).forEach(k => delete FOUND[k]); Object.assign(FOUND, d.found); Object.assign(P, d.p); Object.assign(W, d.w); STORE.rev = d.rev; }
function freshState() { INV = mkInv(); Object.keys(FOUND).forEach(k => delete FOUND[k]); Object.assign(P, { day: '', opened: 0, session: 0, kind: null, startAt: 0, readyAt: 0, ticket: false, q: 0 }); Object.assign(W, { kaudi: 0, gems: 0 }); }
const docNow = () => ({ v: 1, rev: STORE.rev, uid: STORE.uid, inv: Object.assign({}, INV), w: Object.assign({}, W), found: Object.assign({}, FOUND), p: Object.assign({}, P), savedAt: Date.now() });
function readMirror() { const raw = lsGet(SAVE_KEY); if (!raw) return null; try { return clean(JSON.parse(raw)); } catch (_) { return null; } }
function renderSaveNote() {
  const el = $('#saveNote'); if (!el) return;
  el.textContent = STORE.cloud && STORE.canWrite
    ? (!STORE.synced ? 'Waiting for your account to answer. Until it does, progress is kept in this browser.'
      : STORE.failed ? "Couldn't reach your saved progress just now. A copy is kept in this browser and will sync when the connection is back." : 'Progress is saved to your account, so it follows you to other devices.')
    : STORE.lsOk ? 'Progress is saved on this device.' : 'This browser is blocking saving, so your progress will be lost when you close the page.';
}
function saveProgress() {                             // called when something really changed, never on load and never from a timer
  STORE.rev++; STORE.lsOk = lsSet(SAVE_KEY, JSON.stringify(docNow()));
  if (STORE.cloud && STORE.ref && STORE.canWrite) { STORE.dirty = true; pump(); }
  renderSaveNote();
}
async function pump() {                               // one write at a time, always the newest state, and never before the account has answered
  if (STORE.busy || !STORE.ref || !STORE.cloud || !STORE.canWrite || !STORE.synced) return; STORE.busy = true;
  try {
    while (STORE.dirty) {
      STORE.dirty = false;
      try { await STORE.ref.set(docNow()); STORE.failed = false; }
      catch (e) {
        if (e && e.code === 'invalid_argument') { STORE.canWrite = false; break; }               // this viewer may not save to the page's store
        await new Promise(r => setTimeout(r, 700 + Math.random() * 700));
        try { await STORE.ref.set(docNow()); STORE.failed = false; } catch (_) { STORE.failed = true; break; }
      }
    }
  } finally { STORE.busy = false; renderSaveNote(); }
}
function adoptPending(refresh) {                      // another device or tab saved a newer copy: take it
  const d = STORE.pending; STORE.pending = null; if (!d || d.rev <= STORE.rev) return false;
  applyState(d); lsSet(SAVE_KEY, JSON.stringify(docNow())); if (refresh) refreshAll(); return true;
}
function handleRemote(snap) {                         // snapshots that arrive after the page has started
  const real = !(snap.metadata && snap.metadata.fromCache); if (real && !STORE.synced) { STORE.synced = true; renderSaveNote(); }
  const d = snap.exists ? clean(snap.data()) : null;
  if (d && d.rev > STORE.rev) { STORE.pending = d; if (idleNow()) adoptPending(true); }
  else if (real && STORE.rev > 0 && !STORE.busy && !STORE.dirty && (!d || d.rev < STORE.rev)) { STORE.dirty = true; pump(); }   // the account is behind this browser
}
function bootProgress(timeoutMs) {                    // resolves once the saved progress is in place: from the account, this browser, or a fresh start
  return new Promise(resolve => {
    const mirror = readMirror(); let done = false, timer = 0;
    try { localStorage.setItem('supeggs.probe', '1'); localStorage.removeItem('supeggs.probe'); STORE.lsOk = true; } catch (_) { STORE.lsOk = false; }
    const finish = (remote, answered) => {
      if (done) return; done = true; clearTimeout(timer);
      const m = mirror && (!STORE.uid || !mirror.uid || mirror.uid === STORE.uid) ? mirror : null;
      const best = remote && (!m || remote.rev >= m.rev) ? remote : m;
      if (best) applyState(best); else freshState();
      STORE.booted = true; STORE.synced = !!answered; renderSaveNote();
      if (answered && m && STORE.cloud && (!remote || m.rev > remote.rev)) { STORE.dirty = true; pump(); }     // this browser is ahead of the account
      resolve(best && best === remote ? 'cloud' : best ? 'local' : 'new');
    };
    timer = setTimeout(() => finish(null, false), timeoutMs || 4000);
    const cl = window.claude; if (!cl || typeof cl.use !== 'function') return finish(null, false);
    (async () => {
      try {
        const [user, db] = await Promise.all([cl.use('user'), cl.use('db')]);
        STORE.uid = user ? await user.id() : null;
        if (!db || !STORE.uid) return finish(null, false);
        STORE.ref = db.doc('data/users/' + STORE.uid + '/save'); STORE.cloud = true;
        STORE.ref.onSnapshot(
          snap => { if (!STORE.booted) { if (!(snap.metadata && snap.metadata.fromCache)) finish(snap.exists ? clean(snap.data()) : null, true); } else handleRemote(snap); },
          () => { STORE.cloud = false; if (!STORE.booted) finish(null, false); renderSaveNote(); });
        renderSaveNote();
      } catch (_) { finish(null, false); }
    })();
  });
}
window.addEventListener('online', () => { if (STORE.failed && STORE.booted) { STORE.dirty = true; pump(); } });
window.addEventListener('storage', e => {             // another tab of this page saved a newer copy: take it when this one is idle
  if (e.key !== SAVE_KEY || !e.newValue || !STORE.booted) return;
  try { const d = clean(JSON.parse(e.newValue)); if (d && d.rev > STORE.rev && (!d.uid || !STORE.uid || d.uid === STORE.uid)) { STORE.pending = d; if (idleNow()) adoptPending(true); } } catch (_) {}
});
/* ---------- ceremony state ---------- */
const RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const S = { st: 'foil', rar: 'common', preview: false, peel: 0, peelT: 0, bites: 0, nb: 1, spots: [], lock: false, t: 0, shake: 0, crk: 0, yaw: 0, yawV: 0, cyaw: 0, cyawV: 0, drag: null, anim: null, ch: null, isNew: false,
  cardRot: 0, cardPitch: 0, cardV: 0, cardHeld: false, cardIdle: 9, cardK: 1, cardSw: 1, target: null, lastMove: 0, lockKind: null };
const eggRoot = new T.Group(); scene.add(eggRoot);
let foilG = null, choc = null, charRoot = null, cardG = null;
const mouth = $('#mouth'), hintEl = $('#hint'), actBtn = $('#actBtn'), np = $('#namepop');
const rc = new T.Raycaster(), ndc = new T.Vector2();
const BITES = { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, mythic: 6, special: 7 };      // bites needed to crack each rarity
const biteR = (i, n) => (0.52 - 0.03 * (n - 1)) * (0.9 + 0.2 * (n > 1 ? i / (n - 1) : 1));              // more bites means smaller bites
const biteHint = () => S.nb > 1 ? ' (' + (S.bites + 1) + ' of ' + S.nb + ')' : '';

function setHint(s) { hintEl.textContent = s || ''; }
function setGlow(v) { $('#glow').style.setProperty('--g', v); }
function setSteps() {
  const idle = S.st === 'look' || S.st === 'empty' || S.st === 'wait' || S.st === 'gate';
  const cur = idle ? -1 : ['foil', 'unwrap'].includes(S.st) ? 0 : ['choc', 'chomp', 'burst'].includes(S.st) ? 1 : 2;
  [0, 1, 2].forEach(i => { const li = $('#st' + i); li.className = i < cur ? 'done' : ''; if (i === cur) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    li.style.setProperty('--p', (i === 0 && cur === 0 ? S.peel * 100 : i === 1 && cur === 1 ? S.bites / S.nb * 100 : 0) + '%'); });
}
function syncAct() {
  const f = S.st === 'foil', w = S.st === 'wait', q = S.st === 'gate', c = S.st === 'choc' && !S.lock; actBtn.hidden = !(f || w || q || S.st === 'choc'); actBtn.disabled = !(f || q || c);
  actBtn.classList.toggle('timer', w); actBtn.textContent = w ? waitLabel() : q ? 'Play to unlock' : f ? 'Peel the foil' : 'Take a bite';
}
function clearEgg() {
  eggRoot.children.slice().forEach(ch => { eggRoot.remove(ch); ch.traverse(o => { if (o.isMesh && o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); }); });
  foilG = choc = null;
}
function loadEgg(r, preview) {
  clearEgg(); const look = !!preview && !TEST, li = preview ? null : lockInfo(), gate = !preview && !li && !P.ticket;      // your own eggs wait for the clock, look-only and test eggs never do          // preview eggs can only be looked at unless test mode is on
  Object.assign(S, { st: look ? 'look' : li ? 'wait' : gate ? 'gate' : 'foil', lockKind: li ? li.kind : null, rar: r, preview: !!preview, peel: 0, peelT: 0, bites: 0, nb: BITES[r], spots: [], lock: false, anim: null, shake: 0, crk: 0, yaw: 0, yawV: 0 });
  $('#empty').hidden = true; if (!look) { choc = buildChoc(); eggRoot.add(choc); }
  foilG = buildFoil(r); eggRoot.add(foilG); poseFoil(foilG, 0);
  eggRoot.visible = true; eggRoot.scale.setScalar(1); eggRoot.position.set(0, 0, 0);
  stageEl.style.setProperty('--glow', RAR[RI[r]].glow); setGlow(0);
  setHint(look ? 'Just a look. Win or buy this egg to open it.' : li ? LOCK[li.kind].hint : gate ? 'Win a quick game to open this egg' : 'Drag down to peel the foil'); setSteps(); syncAct(); updateTray();
}
function showEmpty() {
  clearEgg(); Object.assign(S, { st: 'empty', lockKind: null, rar: null, preview: false, peel: 0, peelT: 0, bites: 0, nb: 1, spots: [], lock: false, anim: null });
  eggRoot.visible = false; $('#empty').hidden = false; setGlow(0); setHint(''); setSteps(); syncAct(); updateTray();
}

function startNext(pref) {                    // the next egg you own (the same kind if you still have it), or the empty stage
  const r = pref && INV[pref] > 0 ? pref : RAR.map(k => k.id).find(k => INV[k] > 0);
  if (r) loadEgg(r, false); else showEmpty();
}
function refreshAll() {                       // the saved progress changed under us (another device, a reset): redraw everything from it
  renderTray(); renderFound(); renderPurse(); renderShop(); renderPlay(true); renderClock(true);
  if (S.preview) updateTray(); else startNext(S.rar);
}
function unlockEgg() {                        // the timer ran out while you were looking at the egg
  if (S.st !== 'wait') return; S.st = P.ticket ? 'foil' : 'gate'; S.lockKind = null; S.shake = 1;
  burstAt(new T.Vector3(0, 0.2, 0.6), RM ? 6 : 18, 'oct', ['#FFC93C', '#fff', FOILS[S.rar].b], 3, 0.07, 0.9, 2, 1);
  AU.ding(); buzz([20, 30, 20]); setHint(P.ticket ? 'Your egg is ready. Drag down to peel the foil' : 'The wait is over. Win a quick game to open this egg'); setSteps(); syncAct(); updateTray();
}
function pokeLocked() { S.shake = Math.min(1, S.shake + 0.55); AU.tick(); buzz(8); }      // a tap on a locked egg: it wiggles and stays shut

/* ---------- foil: drag to peel, then the petals fly off ---------- */
function onDrag(dx, dy) {
  if (S.st === 'foil') {
    const spd = Math.abs(dx) + Math.abs(dy); S.peelT = Math.min(1, S.peelT + (Math.max(0, dy) + 0.4 * Math.abs(dx)) / (VH * 0.6));
    S.crk = Math.max(S.crk, Math.min(1, spd / 22)); S.shake = Math.min(1, S.shake + spd * 0.01); if (Math.abs(dx) > Math.abs(dy)) S.yawV += dx * 0.02;
    if (S.peelT > 0.45) setHint('Keep going'); updateTray();
  } else if (S.st === 'choc' || S.st === 'look' || S.st === 'wait' || S.st === 'gate') S.yawV += dx * 0.02;
  else if (S.st === 'reveal') dragReveal(dx, dy);
}
function pushPeel(a) { S.peelT = Math.min(1, S.peelT + a); S.crk = 1; S.shake = Math.min(1, S.shake + 0.4); AU.tick(); buzz(8); updateTray(); }
function finishPeel() {
  S.st = 'unwrap'; S.anim = { k: 'fly', t: 0 }; AU.crinkle(0); AU.rip(); buzz(30); foilG.userData.mat.transparent = true;
  const p = new T.Vector3(); burstAt(p.set(0, 0.2, 0.6), RM ? 8 : 26, 'tet', [FOILS[S.rar].a, FOILS[S.rar].b, '#fff', '#FFC93C'], 3.2, 0.08, 1.1, 5, 1.2);
  setHint(''); setSteps(); syncAct();
}
function stepFly(dt) {
  const a = S.anim; a.t += dt; const k = clamp01(a.t / 0.75), d = foilG.userData;
  d.petals.forEach(p => { p.position.x += p.userData.vx * 2.2 * dt; p.position.z += p.userData.vz * 2.2 * dt; p.position.y -= 2.4 * dt * (0.4 + k); });
  d.mat.opacity = 1 - k; foilG.visible = k < 1;
  if (k >= 1) { eggRoot.remove(foilG); foilG = null; S.anim = null; S.st = 'choc'; S.lock = false; setHint('Tap the chocolate to take a bite' + biteHint()); setSteps(); syncAct(); updateTray(); }
}

/* ---------- chocolate: each tap is one bite with a chomping mouth ---------- */
function frontSpot() {             // a spot facing the camera, as far as possible from the earlier bites
  eggRoot.updateMatrixWorld(true); let best = null, bd = -1, found = 0;
  for (let i = 0; i < 160 && found < 16; i++) {
    const u = Math.random(), v = 0.22 + Math.random() * 0.56, p = eggP(u, v), n = eggN(u, v), nw = new T.Vector3(n[0], n[1], n[2]).transformDirection(choc.matrixWorld);
    if (nw.z < 0.72) continue; found++;
    const pv = new T.Vector3(p[0], p[1], p[2]); let md = 9; S.spots.forEach(s => { md = Math.min(md, s.distanceTo(pv)); });
    if (md > bd) { bd = md; best = { p: pv, n: new T.Vector3(n[0], n[1], n[2]) }; }
  }
  if (best) return best;
  const p = eggP(0.25, 0.5), n = eggN(0.25, 0.5); return { p: new T.Vector3(p[0], p[1], p[2]), n: new T.Vector3(n[0], n[1], n[2]) };
}
function startBite(cx, cy) {
  if (S.st !== 'choc' || S.lock) return; AU.unlock(); const rect = canvas.getBoundingClientRect(); let spot;
  if (cx == null) spot = frontSpot();
  else {
    ndc.set((cx - rect.left) / rect.width * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1); rc.setFromCamera(ndc, cam); eggRoot.updateMatrixWorld(true);
    const h = rc.intersectObject(choc, false)[0]; if (!h) { setHint('Tap the egg itself to bite it'); return; }
    spot = { p: choc.worldToLocal(h.point.clone()), n: h.face.normal.clone() };
  }
  S.lock = true; S.spots.push(spot.p.clone()); syncAct();
  const R = biteR(S.bites, S.nb), wp = choc.localToWorld(spot.p.clone()).project(cam), pxu = VH / (2 * camD * TAN);
  mouth.style.left = (wp.x * 0.5 + 0.5) * rect.width + 'px'; mouth.style.top = (-wp.y * 0.5 + 0.5) * rect.height + 'px'; mouth.style.width = Math.max(84, R * 2.6 * pxu) + 'px';
  mouth.hidden = false; setHint('Nom nom nom'); S.anim = { k: 'chomp', t: 0, did: 0, spot, R, seed: Math.random() * 6 };
}
function stepChomp(dt) {
  const a = S.anim; a.t += dt; const t = a.t; let j = 1, sc = 1;
  if (t < 0.14) { sc = backOut(t / 0.14); j = 1; } else if (t < 0.3) { j = 1 - easeIO((t - 0.14) / 0.16); } else if (t < 0.95) { j = 0.2 * Math.abs(Math.sin((t - 0.3) / 0.65 * Math.PI * 3)); } else { j = 0; sc = Math.max(0, 1 - (t - 0.95) / 0.2); }
  mouth.style.setProperty('--j', j.toFixed(3)); mouth.style.setProperty('--ms', sc.toFixed(3));
  if (a.did === 0 && t >= 0.3) {            // the jaws meet: chocolate snaps, a chunk is gone
    a.did = 1; AU.crunch(); buzz(25); S.shake = 1; carve(choc, a.spot.p, a.spot.n, a.R, a.R * 0.55, a.seed);
    const wp = choc.localToWorld(a.spot.p.clone()); burstAt(wp, RM ? 6 : 18, 'box', ['#5A2E1A', '#7B4528', '#9A5E36', '#3E1F10'], 2.4, 0.09, 1.0, 7, 1.0);
    S.bites++; setGlow(Math.min(0.9, S.bites / S.nb * 0.9)); setSteps();
  }
  [0.4, 0.6, 0.8].forEach((m, i) => { if (a.did === i + 1 && t >= m) { a.did++; AU.munch(i); } });
  if (t >= 1.15) { mouth.hidden = true; S.anim = null; S.lock = false;
    if (S.bites >= S.nb) { S.st = 'burst'; S.anim = { k: 'burst', t: 0, did: 0 }; setHint('Something is moving inside'); }
    else { S.st = 'choc'; setHint('Tap again for the next bite' + biteHint()); }
    setSteps(); syncAct(); }
}
function stepBurst(dt) {
  const a = S.anim; a.t += dt; const k = clamp01(a.t / 0.95); S.shake = Math.max(S.shake, k * (RM ? 0.3 : 1)); setGlow(0.9 + k * 0.1);
  if (a.t > 0.1 && Math.floor(a.t * 12) !== a.did) { a.did = Math.floor(a.t * 12); AU.shake(k); }
  if (a.t >= 0.95) { S.anim = null; reveal(); }
}

/* ---------- the reveal pops up full screen: character, name for 2s, then the spinning card ---------- */
function reveal(view) {                         // view: a character from the album, nothing is opened or saved
  const L = CHARS.filter(c => c.r === S.rar), c = view || L[randInt(L.length)], ri = RI[c.r];
  S.ch = c; S.isNew = !FOUND[c.id]; S.st = 'reveal'; S.rt = 0; S.cardOn = false; S.nameOut = false;
  S.view = !!view; stageEl.style.setProperty('--glow', RAR[ri].glow);
  if (!S.preview && !view) commitEgg(S.rar, c);          // the egg is used up now, and the break starts now, so reloading cannot roll it again
  Object.assign(S, { cardRot: 0, cardPitch: 0, cardV: RM ? 0 : 0.9, cardHeld: false, cardIdle: 9, cardK: 1, cardSw: RM ? 0 : 1, target: null });
  eggRoot.visible = false; $('#flash').classList.remove('on'); void $('#flash').offsetWidth; $('#flash').classList.add('on');
  const base = new T.Vector3(0, 0.3, 0); burstAt(base, RM ? 10 : 26, 'box', ['#5A2E1A', '#7B4528', '#9A5E36'], 4.2, 0.13, 1.3, 8, 1.6);
  burstAt(base, Math.round(RAR[ri].sparks * (RM ? 0.4 : 1)), 'oct', [RAR[ri].glow, '#fff', '#FFC93C', RAR[ri].hex], 5.5, 0.1, 1.5, 3, 1.2);
  charRoot = buildChar(c); charRoot.position.y = PED_TOP + 0.02; charRoot.scale.setScalar(0.01); scene.add(charRoot); S.cyaw = 0; S.cyawV = 0;
  cardG = buildCard(c); cardG.position.set(0, 0.55, -1.5); cardG.scale.setScalar(0.001); scene.add(cardG);
  stageEl.classList.add('popup'); document.body.classList.add('lock'); stageEl.setAttribute('role', 'dialog'); stageEl.setAttribute('aria-modal', 'true'); requestAnimationFrame(fit);
  $('#npName').textContent = c.name; const p = $('#npPill'); p.textContent = RAR[ri].name; p.className = 'pill ' + c.r; np.hidden = true; np.classList.remove('out'); void np.offsetWidth; np.hidden = false;
  $('#rvName').textContent = c.name; $('#rvPill').textContent = RAR[ri].name; $('#rvPill').className = 'pill ' + c.r; $('#rvLore').textContent = c.kind + '. ' + c.lore;
  const rn = $('#rvNew'); rn.textContent = S.preview ? 'Test egg' : 'New'; rn.hidden = S.view || (!S.preview && !S.isNew);
  $('#closeBtn').hidden = false; $('#revealBar').hidden = true; setHint(''); setGlow(1); setSteps(); syncAct(); AU.pop(); AU.reveal(ri); setTimeout(() => AU.ding(), 140); buzz([30, 40, 60]); setTimeout(() => $('#closeBtn').focus({ preventScroll: true }), 60);
}
function pickTarget(cx, cy) {      // what did the finger land on: the card, the character, or nothing
  const rect = canvas.getBoundingClientRect(); ndc.set((cx - rect.left) / rect.width * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1); rc.setFromCamera(ndc, cam);
  const hit = rc.intersectObjects([charRoot, cardG].filter(Boolean), true)[0]; if (!hit) return null;
  for (let o = hit.object; o; o = o.parent) { if (o === cardG) return 'card'; if (o === charRoot) return 'char'; } return null;
}
function holdStart(cx, cy) {
  S.target = pickTarget(cx, cy);
  if (S.target === 'card' && S.cardOn) { S.cardHeld = true; S.cardIdle = 0; S.cardV = 0; S.lastMove = performance.now(); setHint(RM ? 'Drag to turn the card.' : 'Drag to turn the card. Let go and it spins again.'); }
}
function holdEnd() {
  if (S.cardHeld) { S.cardHeld = false; S.cardIdle = 0; if (performance.now() - S.lastMove > 90) S.cardV = 0; setHint('Drag the card or the character to turn them'); }
  S.target = null;
}
function dragReveal(dx, dy) {
  if (S.target === 'card' && S.cardHeld) {
    const now = performance.now(), dtm = Math.max(0.008, (now - S.lastMove) / 1000); S.lastMove = now;
    S.cardRot += dx * 0.012; S.cardPitch = Math.max(-0.55, Math.min(0.55, S.cardPitch + dy * 0.006)); S.cardV = Math.max(-9, Math.min(9, 0.6 * S.cardV + 0.4 * (dx * 0.012 / dtm)));
  } else S.cyawV += dx * 0.03;
}
function nudgeCard(dx, dy) {       // arrow keys: a small turn or tilt, then the card rests for a moment
  if (S.st !== 'reveal' || !S.cardOn) return;
  S.cardIdle = 0; S.cardV = 0; S.cardRot += dx * 0.3; S.cardPitch = Math.max(-0.55, Math.min(0.55, S.cardPitch + dy * 0.18));
}
function stepReveal(dt) {
  S.rt += dt; const e = clamp01(S.rt / 0.75); charRoot.scale.setScalar(Math.max(0.01, backOut(e)));
  S.cyaw += S.cyawV * dt; S.cyawV *= Math.pow(0.06, dt);
  const mv = RM ? 0 : 1, intro = (1 - easeIO(e)) * TAU * mv; charRoot.rotation.y = S.cyaw + intro + Math.sin(S.t * 0.8) * 0.22 * mv; charRoot.position.y = PED_TOP + 0.02 + Math.abs(Math.sin(S.t * 2.2)) * 0.05 * mv;
  const sq = Math.sin(S.t * 4.4) * 0.012 * mv; charRoot.scale.x *= 1 + sq; charRoot.scale.y *= 1 - sq;
  if (S.rt > 2.0 && !S.nameOut) { S.nameOut = true; np.classList.add('out'); setTimeout(() => { np.hidden = true; np.classList.remove('out'); }, 420); }
  if (S.rt > 2.25 && !S.cardOn) { S.cardOn = true; S.ct = 0; $('#revealBar').hidden = false; setHint('Drag the card or the character to turn them'); AU.ding(); }
  if (S.cardOn) {
    S.ct += dt; const k = clamp01(S.ct / 0.8), spin = RM ? 0 : (1 - easeIO(k)) * TAU * 1.5;
    if (!S.cardHeld) {                                   // spins by itself until you hold it
      S.cardIdle += dt;
      if (S.cardIdle < 2) S.cardV *= Math.pow(0.05, dt);                       // coasts to a stop after you let go
      else { S.cardV += ((RM ? 0 : 0.9) - S.cardV) * Math.min(1, dt * 1.5); if (!RM) S.cardPitch *= Math.pow(0.2, dt); }   // then spins again and levels out
      S.cardRot += S.cardV * dt;
    }
    S.cardK += ((S.cardHeld ? 1.05 : 1) - S.cardK) * Math.min(1, dt * 10); S.cardSw += ((S.cardHeld || RM ? 0 : 1) - S.cardSw) * Math.min(1, dt * 6);
    cardG.scale.setScalar(Math.max(0.001, 0.86 * backOut(k)) * S.cardK);
    cardG.rotation.set(S.cardPitch, S.cardRot + spin, Math.sin(S.t * 0.9) * 0.05 * S.cardSw); cardG.position.y = 0.55 + Math.sin(S.t * 1.4) * 0.05 * S.cardSw;
    if (S.cardOverride !== undefined) cardG.rotation.y = S.cardOverride; cardG.userData.fm.uniforms.time.value = S.t;
  }
}
function closeReveal() {
  if (S.st !== 'reveal') return;
  S.cardHeld = false; S.target = null;
  [charRoot, cardG].forEach(o => { if (o) { scene.remove(o); o.traverse(m => { if (m.isMesh && m.geometry && !Object.values(G).includes(m.geometry)) m.geometry.dispose(); }); } }); charRoot = cardG = null;
  stageEl.classList.remove('popup'); document.body.classList.remove('lock'); stageEl.removeAttribute('role'); stageEl.removeAttribute('aria-modal');
  np.hidden = true; $('#revealBar').hidden = true; $('#closeBtn').hidden = true; requestAnimationFrame(fit);
  if (S.view) { S.view = false; const k = S.back; if (k.preview) loadEgg(k.rar, true); else startNext(k.rar); return; }
  if (S.preview) loadEgg(S.rar, true); else startNext(S.rar);
  canvas.focus({ preventScroll: true });
}
/* ---------- purse, mini games, shop, chests, album ---------- */
const COIN = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><ellipse cx="12" cy="12" rx="8" ry="10" fill="#FFF1D6" stroke="#12313A" stroke-width="2.4"/><path d="M12 4.500c-2 3-2 12 0 15" fill="none" stroke="#12313A" stroke-width="2.200" stroke-linecap="round"/><path d="M8 8h2.600M7.300 12h3M8 16h2.600M13.500 8H16M13.500 12h3.200M13.500 16H16" stroke="#C98A3A" stroke-width="1.800" stroke-linecap="round"/></svg>';
const GEM = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 3.500h10l5 6L12 21 2 9.500Z" fill="#B58CFF" stroke="#12313A" stroke-width="2.400" stroke-linejoin="round"/><path d="M2.500 9.500h19M7.500 9.500 12 20l4.500-10.500L12 4Z" fill="#E6D4FF" stroke="#12313A" stroke-width="1.600" stroke-linejoin="round"/></svg>';
const CHEST = '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M5 22c0-9 5-14 12-14h14c7 0 12 5 12 14Z" fill="#D9793A" stroke="#12313A" stroke-width="3" stroke-linejoin="round"/><rect x="5" y="22" width="38" height="19" rx="3" fill="#B45F28" stroke="#12313A" stroke-width="3"/><path d="M14 9v32M34 9v32" stroke="#FFC93C" stroke-width="4"/><rect x="19" y="18" width="10" height="11" rx="2.500" fill="#FFC93C" stroke="#12313A" stroke-width="3"/></svg>';
const num = n => n.toLocaleString('en-US');
const money = n => '<span class="cost">' + COIN + num(n) + '<span class="sr"> Kaudi</span></span>', gems = n => '<span class="cost">' + GEM + num(n) + '<span class="sr"> Gems</span></span>';
const FACES = RAR.map(r => ({ name: r.name + ' egg', svg: eggSvg(r.id) })).concat([{ name: 'Kaudi', svg: COIN }, { name: 'Gem', svg: GEM }, { name: 'Chest', svg: CHEST }]);
function randInt(n) {                                 // fair whole number from 0 to n - 1
  const lim = Math.floor(4294967296 / n) * n, a = new Uint32Array(1); do { crypto.getRandomValues(a); } while (a[0] >= lim); return a[0] % n;
}
const between = ([a, b]) => a + randInt(b - a + 1);
function pickW(w) { const ks = Object.keys(w); let x = randInt(ks.reduce((s, k) => s + w[k], 0)); for (const k of ks) { if (x < w[k]) return k; x -= w[k]; } return ks[0]; }
const totalEggs = () => RAR.reduce((a, r) => a + (INV[r.id] || 0), 0);

let toastT = 0;
function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
function setTab(name) {
  document.body.dataset.tab = name; document.querySelectorAll('.view').forEach(v => { v.hidden = v.dataset.view !== name; });
  document.querySelectorAll('#tabs button').forEach(b => { if (b.dataset.tab === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (name === 'album') renderFound(); window.scrollTo(0, 0); fit();
}
function renderPurse() { $('#purseK').innerHTML = COIN + num(W.kaudi) + '<span class="sr"> Kaudi</span>'; $('#purseG').innerHTML = GEM + num(W.gems) + '<span class="sr"> Gems</span>'; }
function afterChange() {                              // eggs or money changed: redraw everything that shows them
  renderPurse(); renderShop(); updateTray(); renderClock(true); renderPlay(true); if (S.st === 'empty' && totalEggs() > 0) startNext();
}

/* which game is on offer right now, or why there is none */
function playCtx() {
  const li = lockInfo();
  if (li && li.kind !== 'day') { const c = CFG[li.kind], left = c.plays - P.q; return left > 0 ? { mode: li.kind, hard: !!c.hard, left, cfg: c } : null; }
  if (li) return null;
  if (totalEggs() < 1) return W.kaudi < CFG.eggPrice.common ? { mode: 'earn', hard: false, cfg: CFG.earn } : null;
  return P.ticket ? null : { mode: 'gate', hard: false, cfg: CFG.gate };
}
const mins = m => m + (m === 1 ? ' minute' : ' minutes'), playsTxt = n => n + (n === 1 ? ' play left' : ' plays left');
let playSig = '';
function renderPlay(force) {
  const x = playCtx(), li = lockInfo(), sig = [x && x.mode, x && x.left, li && li.kind, P.ticket, totalEggs() > 0, W.kaudi >= CFG.eggPrice.common].join('|'); if (!force && sig === playSig) return; playSig = sig;
  const H = $('#playH'), Y = $('#playWhy'), pill = $('#playPill'), go = $('#playGo'), cp = $('#clkPlay'); pill.hidden = !(x && x.left); go.hidden = true; cp.hidden = true;
  if (x && x.left) {
    H.textContent = 'Shorten the wait'; pill.textContent = playsTxt(x.left);
    Y.textContent = 'A win takes ' + mins(x.cfg.cutMinutes) + ' off the clock and pays ' + x.cfg.kaudi + ' Kaudi.' + (x.hard ? ' These are a bit harder.' : '') + ' Starting a game uses one play.';
    cp.hidden = false; cp.textContent = 'Play to cut ' + mins(x.cfg.cutMinutes);
  } else if (x && x.mode === 'gate') { H.textContent = 'Unlock your egg'; Y.textContent = 'Win any game to open your next egg. It pays ' + x.cfg.kaudi + ' Kaudi too, and you can try as often as you like.'; }
  else if (x) { H.textContent = 'Earn your next egg'; Y.textContent = 'You are out of eggs and short on Kaudi. Each win pays ' + x.cfg.kaudi + ' Kaudi until you can buy a Common egg.'; }
  else if (li) { H.textContent = li.kind === 'day' ? 'Done for today' : 'No plays left'; Y.textContent = li.kind === 'day' ? 'You opened all ' + DAY_CAP + ' eggs. Games are back at midnight.' : 'You used every play for this wait. More games open when the clock runs out.'; }
  else if (P.ticket && totalEggs() > 0) { H.textContent = 'Your egg is unlocked'; Y.textContent = 'Go and open it. The next games start with the break after it.'; go.hidden = false; go.textContent = 'Open your egg'; go.dataset.to = 'eggs'; }
  else { H.textContent = 'You are out of eggs'; Y.textContent = 'You have enough Kaudi to buy one.'; go.hidden = false; go.textContent = 'Go to the shop'; go.dataset.to = 'shop'; }
  document.querySelectorAll('.game').forEach(b => { b.disabled = !x; });
}
function buildGames() {
  const pics = { quiz: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 8h36v26H24l-9 8v-8H6Z" fill="#9CD3FF" stroke="#12313A" stroke-width="3" stroke-linejoin="round"/><path d="M19 17a5 5 0 1 1 6.500 5c-1 .400-1.500 1-1.500 2.500" fill="none" stroke="#12313A" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="29.500" r="1.900" fill="#12313A"/></svg>',
    pairs: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="9" width="21" height="29" rx="4" fill="#FFC93C" stroke="#12313A" stroke-width="3" transform="rotate(-8 15 24)"/><rect x="22" y="9" width="21" height="29" rx="4" fill="#FFB3C7" stroke="#12313A" stroke-width="3" transform="rotate(8 33 24)"/></svg>',
    pattern: '<svg viewBox="0 0 48 48" aria-hidden="true" stroke="#12313A" stroke-width="3"><circle cx="14" cy="14" r="8.500" fill="#86CF6E"/><circle cx="34" cy="14" r="8.500" fill="#FF5A4E"/><circle cx="14" cy="34" r="8.500" fill="#FFC93C"/><circle cx="34" cy="34" r="8.500" fill="#B58CFF"/></svg>' };
  $('#games').innerHTML = Object.keys(SUP.games).map(id => '<button type="button" class="game" data-g="' + id + '">' + pics[id] + '<b>' + SUP.games[id].name + '</b><span>' + SUP.games[id].what + '</span></button>').join('');
}

const dlg = $('#dlg'), dlgB = $('#dlgBody'); let stopGame = null;
function openDlg(label, html) { dlg.setAttribute('aria-label', label); dlgB.innerHTML = html; if (!dlg.open) dlg.showModal(); }
function onDlg(sel, fn) { const b = dlgB.querySelector(sel); if (b) b.addEventListener('click', fn); return b; }
function startGame(id) {
  const x = playCtx(), g = SUP.games[id]; if (!x || !g || stopGame) return; AU.unlock();
  if (x.left) { P.q++; saveProgress(); renderPlay(true); }       // counted at the start, so leaving a losing game does not give the play back
  openDlg(g.name, '<div class="panel-head"><h3>' + g.name + '</h3><button class="btn quiet" type="button" id="dQuit">Leave</button></div><div class="g-host" id="gHost"></div>');
  onDlg('#dQuit', () => dlg.close()); let over = false;
  stopGame = g.run($('#gHost'), { hard: x.hard, AU, faces: FACES }, win => { if (over) return; over = true; finishGame(x, id, win); });
}
function endGame() { if (stopGame) { const f = stopGame; stopGame = null; f(); } }
dlg.addEventListener('close', () => { endGame(); dlgB.textContent = ''; });

function rollChest(hard) {                            // decided and paid out at once, so closing the page never loses a chest
  const t = hard ? CFG.chestHard : CFG.chestEasy, kind = pickW(t.kind);
  if (kind === 'kaudi') { const n = between(t.kaudi); W.kaudi += n; return { svg: COIN, txt: num(n) + ' Kaudi' }; }
  if (kind === 'gems') { const n = between(t.gems); W.gems += n; return { svg: GEM, txt: n + (n === 1 ? ' Gem' : ' Gems') }; }
  const r = pickW(t.egg); INV[r] = (INV[r] || 0) + 1; return { svg: eggSvg(r), txt: RAR[RI[r]].name + ' egg' };
}
function finishGame(x, id, win) {
  endGame();
  if (!win) {
    AU.bad(); const again = playCtx();
    openDlg('Game over', '<div class="win">' + eggSvg('common') + '<h3>Not this time</h3><p>' + (again ? 'Have another go, or try a different game.' : 'That was your last play for this wait.') + '</p><div class="dlg-foot">' + (again ? '<button class="btn primary" type="button" id="dAgain">Try again</button>' : '') + '<button class="btn" type="button" id="dClose">Close</button></div></div>');
    onDlg('#dAgain', () => startGame(id)); onDlg('#dClose', () => dlg.close()); (dlgB.querySelector('#dAgain') || dlgB.querySelector('#dClose')).focus(); return;
  }
  adoptPending(false); W.kaudi += x.cfg.kaudi; if (x.mode === 'gate') P.ticket = true;
  const cut = x.cfg.cutMinutes && cutTimer(x.cfg.cutMinutes * MIN), chest = randInt(10000) < x.cfg.chest * 10000 ? rollChest(x.hard) : null; saveProgress();
  if (S.st === 'gate' && P.ticket) loadEgg(S.rar, false); afterChange(); AU.reveal(2); buzz([20, 30, 40]);
  const ready = P.ticket && totalEggs() > 0 && !lockInfo(), again = !ready && playCtx();
  openDlg('You won', '<div class="win"><h3>You won</h3><ul><li>' + COIN + x.cfg.kaudi + ' Kaudi</li>' + (cut ? '<li>' + mins(x.cfg.cutMinutes) + ' off the clock</li>' : '') + (x.mode === 'gate' ? '<li>Your egg is unlocked</li>' : '') + '</ul>'
    + (chest ? '<div class="win" id="dChest"><div class="wobble" style="width:96px">' + CHEST + '</div><button class="btn primary" type="button" id="dOpen">Open the chest you found</button></div>' : '')
    + '<div class="dlg-foot">' + (ready ? '<button class="btn primary" type="button" id="dEgg">Open your egg</button>' : again ? '<button class="btn primary" type="button" id="dAgain">Play again</button>' : '') + '<button class="btn" type="button" id="dClose">Close</button></div></div>');
  onDlg('#dOpen', () => { $('#dChest').innerHTML = '<div style="width:72px">' + chest.svg + '</div><b>' + chest.txt + '</b>'; AU.pop(); AU.reveal(3); buzz(40); });
  onDlg('#dEgg', () => { dlg.close(); setTab('eggs'); }); onDlg('#dAgain', () => startGame(id)); onDlg('#dClose', () => dlg.close());
  (dlgB.querySelector('#dOpen') || dlgB.querySelector('.dlg-foot button')).focus();
}

/* ---------- shop ---------- */
const priceOf = r => (r === 'special' ? { gems: CFG.specialGems } : { kaudi: CFG.eggPrice[r] });
const canPay = p => (p.gems ? W.gems >= p.gems : W.kaudi >= p.kaudi), pay = p => { if (p.gems) W.gems -= p.gems; else W.kaudi -= p.kaudi; };
const priceTag = p => (p.gems ? gems(p.gems) : money(p.kaudi));
let armed = null;                                     // expensive things ask for a second tap
function arm(b, p) {
  if (armed && armed.b === b) { clearTimeout(armed.t); armed = null; return true; }
  if (!p.gems && p.kaudi <= CFG.eggPrice.rare) return true;
  if (armed) { clearTimeout(armed.t); armed.off(); }
  b.textContent = 'Tap again to buy'; const off = () => { armed = null; renderShop(); }; armed = { b, off, t: setTimeout(off, 3500) }; return false;
}
function buildShop() {
  $('#goods').innerHTML = RAR.map(r => '<div class="good">' + eggSvg(r.id) + '<div><b>' + r.name + ' egg</b><small data-own="' + r.id + '"></small></div><button class="btn" type="button" data-buy="' + r.id + '"></button></div>').join('');
  $('#odds').innerHTML = Object.keys(CFG.rollOdds).map(r => '<div><dt>' + RAR[RI[r]].name + '</dt><dd>' + +(CFG.rollOdds[r] / 1000).toFixed(3) + '%</dd></div>').join('');
}
function renderShop() {
  RAR.forEach(r => { const b = $('[data-buy="' + r.id + '"]'), p = priceOf(r.id); $('[data-own="' + r.id + '"]').textContent = (r.id === 'special' ? 'Takku or Ary inside. ' : '') + (INV[r.id] ? 'You have ' + INV[r.id] : 'You have none'); if (armed && armed.b === b) return; b.innerHTML = priceTag(p); b.disabled = !canPay(p); });
  const rb = $('#rollBtn'); if (armed && armed.b === rb) return; rb.innerHTML = 'Roll for&nbsp;' + money(CFG.rollPrice); rb.disabled = W.kaudi < CFG.rollPrice;
}
function buyEgg(r, b) {
  adoptPending(false); const p = priceOf(r); if (!canPay(p)) { renderShop(); return; } if (!arm(b, p)) return;
  pay(p); INV[r] = (INV[r] || 0) + 1; saveProgress(); afterChange(); AU.unlock(); AU.ding(); buzz(20); toast(RAR[RI[r]].name + ' egg added to your eggs');
}
function rollShop(b) {
  adoptPending(false); const p = { kaudi: CFG.rollPrice }; if (!canPay(p)) { renderShop(); return; } if (!arm(b, p)) return;
  pay(p); const r = pickW(CFG.rollOdds), ri = RI[r]; INV[r] = (INV[r] || 0) + 1; saveProgress(); afterChange(); AU.unlock();      // paid and saved before the show starts
  openDlg('Chest roll', '<div class="win"><div class="wobble" style="width:120px">' + CHEST + '</div><h3>Rolling</h3></div>'); let n = 0;
  const iv = setInterval(() => { AU.shake(n / 6); if (++n < 6 && dlg.open) return; clearInterval(iv); if (!dlg.open) return;
    openDlg('Chest roll', '<div class="win">' + eggSvg(r) + '<h3>' + RAR[ri].name + ' egg</h3><span class="pill ' + r + '">' + +(CFG.rollOdds[r] / 1000).toFixed(3) + '% chance</span><div class="dlg-foot"><button class="btn primary" type="button" id="dEgg">See your eggs</button><button class="btn" type="button" id="dClose">Close</button></div></div>');
    AU.pop(); AU.reveal(ri); buzz([30, 40, 60]); onDlg('#dEgg', () => { dlg.close(); setTab('eggs'); }).focus(); onDlg('#dClose', () => dlg.close()); }, 230);
}

/* ---------- album: small pictures are taken from the 3D models the first time they are needed ---------- */
const SHOTS = {}; let shotR = null;
function shot(c) {
  if (SHOTS[c.id]) return SHOTS[c.id];
  if (!shotR) { shotR = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); shotR.setSize(192, 192, false); }
  const s = new T.Scene(), cm = new T.PerspectiveCamera(26, 1, 0.1, 20), m = buildChar(c); s.add(new T.AmbientLight(0xffffff, 0.5)); const l = new T.DirectionalLight(0xffffff, 0.62); l.position.set(3, 6, 5); s.add(l);
  m.rotation.y = 0.25; s.add(m); const bx = new T.Box3().setFromObject(m), sz = bx.getSize(new T.Vector3()), ct = bx.getCenter(new T.Vector3()); cm.position.set(0, ct.y + 0.25, Math.max(sz.x, sz.y) * 2.5 + 0.4); cm.lookAt(0, ct.y, 0); shotR.render(s, cm);
  return SHOTS[c.id] = shotR.domElement.toDataURL('image/png');
}
function renderFound() {
  $('#foundN').textContent = Object.keys(FOUND).length + ' of ' + CHARS.length; if (document.body.dataset.tab !== 'album') return;
  $('#album').innerHTML = RAR.map(r => { const L = CHARS.filter(c => c.r === r.id);
    return '<div class="alb-row"><div class="alb-head"><span class="pill ' + r.id + '">' + r.name + '</span><span>' + L.filter(c => FOUND[c.id]).length + ' of ' + L.length + '</span></div><div class="alb-grid">'
      + L.map(c => (FOUND[c.id] ? '<button class="alb" type="button" data-c="' + c.id + '" aria-label="' + c.name + ', found ' + FOUND[c.id] + ' times. Show card" style="background:' + r.hex + ';color:#12313A"><img alt="" src="' + shot(c) + '"><span>' + c.name + '</span>' + (FOUND[c.id] > 1 ? '<i>×' + FOUND[c.id] + '</i>' : '') + '</button>'
        : '<button class="alb" type="button" disabled aria-label="Not found yet"><span class="q">' + eggSvg(r.id) + '</span><span>' + (r.id === 'special' ? c.name : '???') + '</span></button>')).join('') + '</div></div>'; }).join('');
}
function viewChar(id) {
  const c = CHARS.find(k => k.id === id); if (!c || !FOUND[id]) return; if (!idleNow()) { toast('Finish the egg you are opening first'); return; }
  AU.unlock(); S.back = { rar: S.rar, preview: S.preview, empty: S.st === 'empty' }; reveal(c);
}

$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.tab); });
$('#games').addEventListener('click', e => { const b = e.target.closest('.game'); if (b && !b.disabled) startGame(b.dataset.g); });
$('#clkPlay').addEventListener('click', () => setTab('play'));
$('#playGo').addEventListener('click', e => setTab(e.currentTarget.dataset.to));
$('#goods').addEventListener('click', e => { const b = e.target.closest('[data-buy]'); if (b && !b.disabled) buyEgg(b.dataset.buy, b); });
$('#rollBtn').addEventListener('click', e => rollShop(e.currentTarget));
$('#album').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) viewChar(b.dataset.c); });
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#installBtn').hidden = false; });
window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; });
$('#installBtn').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#installBtn').hidden = true; });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});

/* ---------- input ---------- */
function onTap(x, y) { if (S.st === 'foil') pushPeel(0.1); else if (S.st === 'choc') startBite(x, y); else if (S.st === 'wait' || S.st === 'gate') pokeLocked(); }
canvas.addEventListener('pointerdown', e => { AU.unlock(); S.drag = { x: e.clientX, y: e.clientY, moved: 0, t: performance.now() }; if (S.st === 'reveal') holdStart(e.clientX, e.clientY); try { canvas.setPointerCapture(e.pointerId); } catch (_) {} });
canvas.addEventListener('pointermove', e => { const d = S.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy); onDrag(dx, dy); });
const endDrag = (e, tap) => { holdEnd(); const d = S.drag; S.drag = null; if (d && tap && d.moved < 10 && performance.now() - d.t < 450) onTap(e.clientX, e.clientY); };
canvas.addEventListener('pointerup', e => endDrag(e, true)); canvas.addEventListener('pointercancel', e => endDrag(e, false));
canvas.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (S.st === 'wait') pokeLocked(); else actBtn.click(); } });
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
document.addEventListener('keydown', e => {
  if (S.st !== 'reveal') return;
  if (e.key === 'Escape') { closeReveal(); return; }
  const a = ARROWS[e.key]; if (a && S.cardOn) { e.preventDefault(); nudgeCard(a[0], a[1]); }
});
actBtn.addEventListener('click', () => { AU.unlock(); if (S.st === 'gate') setTab('play'); else if (S.st === 'foil') pushPeel(0.14); else if (S.st === 'choc') startBite(null); });
$('#closeBtn').addEventListener('click', closeReveal);
$('#soundBtn').addEventListener('click', e => { AU.unlock(); AU.setOn(!AU.on); e.currentTarget.setAttribute('aria-pressed', String(AU.on)); e.currentTarget.textContent = AU.on ? 'Sound on' : 'Sound off'; lsSet(SOUND_KEY, AU.on ? '1' : '0'); });
['#tray', '#trayPrev'].forEach(sel => $(sel).addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b || b.disabled) return; AU.unlock(); loadEgg(b.dataset.r, !!b.dataset.pv); }));
$('#testSwitch').addEventListener('change', e => {       // owner-only: lets the look-only eggs be opened; nothing from them is saved
  if (!idleNow()) { e.currentTarget.checked = TEST; return; }
  TEST = e.currentTarget.checked; if (S.preview) loadEgg(S.rar, true); else updateTray();
});
$('#refillBtn').addEventListener('click', () => {
  if (!TEST || !idleNow()) return; Object.assign(INV, mkInv()); saveProgress(); afterChange(); say('Starter eggs refilled.');
});
const say = s => { $('#toolMsg').textContent = s; };       // owner tools answer next to their buttons, the stage may be off screen
$('#moneyBtn').addEventListener('click', () => { if (!TEST || !idleNow()) return; W.kaudi += 10000; W.gems += 50; saveProgress(); afterChange(); say('Added to your purse.'); });
$('#skipBtn').addEventListener('click', () => {
  if (!TEST || !idleNow()) return; const li = lockInfo();
  if (!li) say('No timer is running.');
  else if (li.kind === 'day') say('That is the daily limit. Use Start a new day.');
  else { const left = P.readyAt - nowMs(); if (left > 10e3) cutTimer(left - 10e3); say('The timer has 10 seconds left.'); }
});
$('#day14Btn').addEventListener('click', () => { if (!TEST || !idleNow()) return; setOpenedToday(14); say('Today is at 14 of 15. One more egg and the daily limit starts.'); });
$('#newDayBtn').addEventListener('click', () => { if (!TEST || !idleNow()) return; setOpenedToday(0); say('Today is back to 0 of 15.'); });
let armT = 0;
$('#resetBtn').addEventListener('click', e => {           // two taps, because the viewer cannot show a confirm dialog
  if (!TEST || !idleNow()) return; const b = e.currentTarget;
  if (!armT) { b.textContent = 'Tap again to reset everything'; armT = setTimeout(() => { armT = 0; b.textContent = 'Reset everything'; }, 4000); return; }
  clearTimeout(armT); armT = 0; b.textContent = 'Reset everything'; resetAll(); say('Everything was reset to the starter eggs.');
});

/* ---------- frame loop ---------- */
let last = performance.now(), first = true, lastPP = -1;
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; S.t += dt; clockTick(now);
  if (eggRoot.visible) {
    S.peel += (S.peelT - S.peel) * Math.min(1, dt * 10);
    if (S.st === 'foil' && foilG) {
      poseFoil(foilG, S.peel); const pp = Math.round(S.peel * 100); if (pp !== lastPP) { lastPP = pp; setSteps(); }
      if (S.peelT >= 1 && S.peel > 0.985) finishPeel();
    }
    S.crk *= Math.pow(0.02, dt); if (S.st === 'foil') AU.crinkle(S.crk > 0.03 ? S.crk : 0);
    S.shake *= Math.pow(0.03, dt); S.yaw += S.yawV * dt; S.yawV *= Math.pow(0.05, dt);
    const sk = S.shake * (RM ? 0.3 : 1);
    eggRoot.rotation.set(Math.sin(S.t * 1.3 + 1) * 0.02, S.yaw + Math.sin(S.t * 0.6) * 0.22, Math.sin(S.t * 1.7) * 0.035 + Math.sin(S.t * 46) * sk * 0.06);
    eggRoot.position.y = Math.sin(S.t * 2.1) * 0.03 + Math.sin(S.t * 53) * sk * 0.02;
  }
  if (S.anim) { const k = S.anim.k; if (k === 'fly') stepFly(dt); else if (k === 'chomp') stepChomp(dt); else if (k === 'burst') stepBurst(dt); }
  if (S.st === 'reveal') stepReveal(dt);
  stepParts(dt); if (stageEl.clientWidth) renderer.render(scene, cam);
  if (first && STORE.booted) { first = false; $('#loading').hidden = true; }
  requestAnimationFrame(tick);
}
if (window.ResizeObserver) new ResizeObserver(fit).observe(stageEl);
window.addEventListener('resize', fit);
if (DEV) $('#devPanel').hidden = false;
if (document.fonts) { document.fonts.load('40px "Lilita One"'); document.fonts.load('800 24px Nunito'); }      // the cards are drawn on a canvas, so the fonts must be ready first
buildGames(); buildShop(); setTab('eggs'); renderTray(); renderPurse(); renderShop(); renderClock(true); fit(); requestAnimationFrame(tick);
if (lsGet(SOUND_KEY) === '0') { AU.setOn(false); const sb = $('#soundBtn'); sb.setAttribute('aria-pressed', 'false'); sb.textContent = 'Sound off'; }
bootProgress(4000).catch(() => { freshState(); STORE.booted = true; }).then(() => { startNext('common'); refreshAll(); });
/* test hook, only with ?dev */
if (DEV) window.__sup = { S, P, W, STORE, CFG, playCtx, startGame, finishGame, rollChest, pickW, afterChange, setTab, shot, commit: r => commitEgg(r, CHARS.find(k => k.r === r)), clock: { info: () => lockInfo(), now: nowMs, cut: cutTimer, setOpened: setOpenedToday, advance: advanceClock, reset: resetAll, free: () => { P.readyAt = 0; P.opened = 0; saveProgress(); renderClock(true); } }, peel: p => { S.peelT = p; }, bite: () => startBite(null), devReveal: r => { loadEgg(r, true); eggRoot.visible = false; reveal(); }, closeReveal, inv: () => INV, found: () => FOUND, test: () => TEST, pick: (x, y) => pickTarget(x, y) };
})();
