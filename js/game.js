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
        ctx = new C(); master = ctx.createGain(); master.gain.value = on ? 0.85 : 0; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.12; const out = ctx.createGain(); out.gain.value = 0.8; master.connect(lim); lim.connect(out); out.connect(ctx.destination);      // the limiter keeps loud moments from crackling
        noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});      // an iPhone also says 'interrupted', after a call for example
  }
  const rest = () => { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); };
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
    unlock, rest, ok, get on() { return on; },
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
    crunch() {                   // chocolate snaps, a little different every time
      if (!ok()) return; const t = ctx.currentTime, r = 0.85 + Math.random() * 0.35;
      burst(t, 900 * r, 9000, 1, 0.12); burst(t + 0.03, 2400 * r, 13000, 0.6, 0.05); tone(170 * r, 48, t, 0.17, 'sine', 0.75);
      for (let i = 0; i < 4; i++) burst(t + 0.05 + Math.random() * 0.13, 1500 + Math.random() * 2500, 11000, 0.25 + Math.random() * 0.25, 0.035);
    },
    swing(big) {                 // the hammer comes down
      if (!ok()) return; const t = ctx.currentTime, s = src(noise), bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = 'bandpass'; bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(420, t); bp.frequency.exponentialRampToValueAtTime(big ? 2600 : 1900, t + 0.1); s.connect(bp); bp.connect(g); g.connect(master); env(g, t, 0.06, big ? 0.7 : 0.45, 0.07); s.start(t, Math.random(), 0.2);
    },
    bonk(k) {                    // wood on chocolate: a knock, the shell cracks, crumbs fall. k: how far the egg is, 0 to 1, it sounds higher each time
      if (!ok()) return; const t = ctx.currentTime, r = (0.94 + Math.random() * 0.1) * (1 + k * 0.22);
      tone(400 * r, 255 * r, t, 0.08, 'triangle', 0.8); tone(850 * r, 690 * r, t, 0.035, 'sine', 0.35); tone(160 * r, 50, t, 0.17, 'sine', 0.85);
      burst(t, 1100, 10000, 0.85, 0.06); burst(t + 0.035, 2600, 13000, 0.55, 0.05); for (let i = 0; i < 5; i++) burst(t + 0.07 + Math.random() * 0.2, 1800 + Math.random() * 2600, 11000, 0.1 + Math.random() * 0.2, 0.03);
    },
    smash() {                    // the whole shell falls apart, pieces rain down
      if (!ok()) return; const t = ctx.currentTime; tone(112, 32, t, 0.5, 'sine', 0.95); burst(t, 260, 6000, 0.9, 0.28); burst(t + 0.02, 2500, 14000, 0.65, 0.16);
      for (let i = 0; i < 12; i++) burst(t + 0.1 + Math.random() * 0.6, 1400 + Math.random() * 3200, 12000, 0.1 + Math.random() * 0.22, 0.04); [1568, 2093, 2637].forEach((f, i) => tone(f, f, t + 0.1 + i * 0.06, 0.4, 'triangle', 0.16));
    },
    whoosh(up) {                 // something flies past
      if (!ok()) return; const t = ctx.currentTime, s = src(noise), bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = 'bandpass'; bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(up ? 500 : 3200, t); bp.frequency.exponentialRampToValueAtTime(up ? 3200 : 500, t + 0.24); s.connect(bp); bp.connect(g); g.connect(master); env(g, t, 0.07, 0.6, 0.2); s.start(t, Math.random(), 0.35);
    },
    flip() { if (ok()) { const t = ctx.currentTime; burst(t, 1800, 9000, 0.4, 0.05); burst(t + 0.09, 700, 5000, 0.45, 0.06); tone(300, 620, t, 0.12, 'sine', 0.25); } },
    drum(i) { if (ok()) { const t = ctx.currentTime; tone(130 + i * 14, 70, t, 0.13, 'sine', 0.55); burst(t, 200, 1800, 0.18, 0.05); } },
    count(i) { if (ok()) { const f = 440 * Math.pow(2, i / 9); tone(f, f, ctx.currentTime, 0.06, 'triangle', 0.22); } },
    cheer() { if (ok()) { const t = ctx.currentTime; burst(t, 700, 3200, 0.3, 0.5); [523, 659, 784, 1047].forEach((f, i) => tone(f, f * 1.01, t + i * 0.055, 0.22, 'triangle', 0.3)); } },
    hit(k) {                     // cards collide: a punch for Attack, a shield for Defense, a zip for Speed
      if (!ok()) return; const t = ctx.currentTime; tone(150, 38, t, 0.3, 'sine', 0.9); burst(t, 250, 4500, 0.8, 0.13);
      if (k === 'def') [1240, 1870, 2790, 3950].forEach((f, i) => tone(f, f * 0.995, t, 0.6 - i * 0.1, 'triangle', 0.2 - i * 0.03)); else if (k === 'spd') { tone(260, 1900, t, 0.16, 'sawtooth', 0.12); burst(t + 0.03, 3500, 14000, 0.55, 0.16); } else { burst(t + 0.02, 1200, 11000, 0.7, 0.09); tone(90, 30, t + 0.03, 0.35, 'square', 0.14); }
    },
    win() { if (ok()) { const t = ctx.currentTime; [523, 523, 523, 698, 880, 1047].forEach((f, i) => tone(f, f, t + [0, 0.1, 0.2, 0.32, 0.46, 0.6][i], i === 5 ? 0.6 : 0.14, 'triangle', 0.36)); tone(175, 175, t + 0.32, 0.8, 'sine', 0.3); for (let i = 0; i < 5; i++) burst(t + 0.6 + i * 0.08, 6000, 15000, 0.14, 0.1); } },
    lose() { if (ok()) { const t = ctx.currentTime; [392, 349, 294].forEach((f, i) => tone(f, i === 2 ? f * 0.94 : f, t + i * 0.17, i === 2 ? 0.5 : 0.18, 'triangle', 0.32)); } },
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
    play(wait, what, f) {        // music for Bite the Beat, a little ahead of time so it stays steady
      if (!ok()) return; const t = ctx.currentTime + Math.max(0, wait);
      if (what === 'hat') burst(t, 6500, 14000, 0.14, 0.04); else if (what === 'bass') tone(f, f, t, 0.34, 'sine', 0.4); else tone(f, f, t, 0.26, 'triangle', 0.24);
    },
    tick() { if (ok()) burst(ctx.currentTime, 3500, 12000, 0.3, 0.04); },
    clack(k) { if (ok()) { const t = ctx.currentTime, f = 880 + Math.random() * 140; tone(f, f * 0.55, t, 0.035, 'triangle', 0.34 * k); burst(t, 2000, 9000, 0.34 * k, 0.025); } }          // a peg of the daily wheel flicks past the pointer. k: how loud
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
  if (typeof ped !== 'undefined') ped.scale.setScalar(Math.min(1, a / 0.85)); cam.aspect = a; cam.position.set(0, camD * 0.17, camD); cam.lookAt(0, -0.15, 0); cam.updateProjectionMatrix(); if (typeof ROOM !== 'undefined' && ROOM) ROOM.fit(a);
}
scene.add(new T.AmbientLight(0xffffff, 0.5));
const key = new T.DirectionalLight(0xffffff, 0.62); key.position.set(3, 6, 5); scene.add(key);
const rim = new T.DirectionalLight(0xffdcb8, 0.25); rim.position.set(-5, 2, -4); scene.add(rim);

// studio panels reflected by the foil and the chocolate
const ENV = (() => {
  const pm = new T.PMREMGenerator(renderer), es = new T.Scene(); es.background = new T.Color(0x968e8b);
  const panel = (w, h, x, y, z, c) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); };
  panel(10, 3, 0, 7, 0, 0xffffff); panel(3, 9, -7, 1, 3, 0xfff1c9); panel(3, 9, 7, 1, -2, 0xe9eef2); panel(12, 3, 0, -7, 2, 0xffd9b0); panel(6, 6, 0, 1, 8, 0xffffff);
  return pm.fromScene(es, 0.03).texture;
})();

/* ---------- toon look: ink outline + 3-step shading ---------- */
const hulls = {};
const hull = th => hulls[th] || (hulls[th] = new T.ShaderMaterial({
  uniforms: { t: { value: th } }, side: T.BackSide,
  vertexShader: 'uniform float t; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); mv.xyz += normalize(normalMatrix*normal)*t; gl_Position = projectionMatrix*mv; }',
  fragmentShader: 'void main(){ gl_FragColor = vec4(0.2275,0.1098,0.0706,1.0); }'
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
const INKC = '#3A1C12';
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
const own = (g, slot) => { const q = new T.Group(); q.userData.own = slot; g.add(q); return q; };      // parts that make room for clothes
const B = {
  mossle(g) { const gr = '#7BCB6B', dk = '#5BAE52', lg = own(g, 'suit'), ht = own(g, 'hat');
    part(g, G.s, gr, { p: [0, -0.15, 0], s: [0.95, 0.8, 0.85] }); part(g, G.s, '#E8F7C8', { p: [0, -0.28, 0.5], s: [0.62, 0.5, 0.45], ol: 0 });
    eyes(g, 0.62, 0.5, 0.42, 0.3); smile(g, 0.04, 0.93, 0.3);
    for (const s of [-1, 1]) { part(lg, G.s, dk, { p: [s * 0.55, -0.88, 0.35], s: [0.34, 0.17, 0.42] }); part(g, G.s, '#F7A8A0', { p: [s * 0.62, 0.12, 0.78], s: [0.14, 0.1, 0.05], ol: 0 }); }
    for (let i = -1; i <= 1; i++) part(ht, G.c, dk, { p: [i * 0.2, 0.86 + (i ? 0 : 0.1), -0.1], s: [0.1, 0.3, 0.1], r: [0, 0, -i * 0.35] }); },
  kiri(g) { const sk = '#FFD3B0', lg = own(g, 'suit'), ht = own(g, 'hat'); part(own(g, '+hat'), G.s, '#5A2E1A', { p: [0, 0.76, -0.12], s: [0.71, 0.6, 0.6] });
    part(g, G.s, '#16A394', { p: [0, -0.35, 0], s: [0.55, 0.7, 0.45] }); part(g, G.s, sk, { p: [0, 0.62, 0], s: [0.66, 0.62, 0.6] });
    part(ht, G.y, '#FF5A4E', { p: [0, 1.0, 0], s: [0.82, 0.06, 0.82] }); part(ht, G.y, '#FF5A4E', { p: [0, 1.22, 0], s: [0.5, 0.3, 0.5] }); part(ht, G.y, '#FFC93C', { p: [0, 1.08, 0], s: [0.515, 0.07, 0.515], ol: 0 });
    for (const s of [-1, 1]) {
      part(g, G.s, INKC, { p: [s * 0.22, 0.66, 0.56], s: [0.07, 0.1, 0.05], ol: 0 }); part(g, G.s, '#FF9AA2', { p: [s * 0.38, 0.5, 0.5], s: [0.11, 0.07, 0.04], ol: 0 });
      part(g, G.s, sk, { p: [s * 0.66, -0.3, 0], s: [0.17, 0.42, 0.17], r: [0, 0, s * 0.3] }); part(lg, G.y, '#3B5C9E', { p: [s * 0.2, -1.0, 0], s: [0.15, 0.5, 0.15] });
      part(lg, G.s, '#FF5A4E', { p: [s * 0.2, -1.28, 0.08], s: [0.22, 0.12, 0.32] }); }
    smile(g, 0.5, 0.58, 0.16); },
  fennix(g) { const or = '#FF8A3D', cr = '#FFF1D6', lg = own(g, 'suit');
    part(g, G.s, or, { p: [0, -0.55, 0], s: [0.72, 0.78, 0.62] }); part(g, G.s, cr, { p: [0, -0.55, 0.4], s: [0.46, 0.55, 0.3], ol: 0 });
    part(g, G.s, or, { p: [0, 0.5, 0], s: [0.8, 0.66, 0.68] }); part(g, G.s, cr, { p: [0, 0.3, 0.55], s: [0.42, 0.3, 0.3] }); part(g, G.s, INKC, { p: [0, 0.4, 0.84], s: [0.1, 0.07, 0.07], ol: 0 });
    for (const s of [-1, 1]) {
      part(g, G.c, or, { p: [s * 0.5, 1.2, 0], s: [0.3, 0.7, 0.22], r: [0, 0, -s * 0.25] }); part(g, G.c, '#FFB0A0', { p: [s * 0.5, 1.12, 0.1], s: [0.16, 0.45, 0.1], r: [0, 0, -s * 0.25], ol: 0 });
      part(g, G.c, cr, { p: [s * 0.7, 0.35, 0.2], s: [0.2, 0.35, 0.2], r: [0, 0, s * 1.2] }); part(lg, G.s, '#7A3B16', { p: [s * 0.32, -1.25, 0.25], s: [0.24, 0.14, 0.34] });
      part(g, G.s, INKC, { p: [s * 0.3, 0.62, 0.62], s: [0.08, 0.12, 0.06], ol: 0 }); part(g, G.s, '#fff', { p: [s * 0.3 - 0.02, 0.67, 0.67], s: 0.025, ol: 0 }); }
    [[0.8, -0.6, -0.3, 0.34, or], [1.05, -0.2, -0.4, 0.3, '#FFA53D'], [1.1, 0.25, -0.4, 0.26, '#FFC93C']].forEach(t => part(g, G.s, t[4], { p: [t[0], t[1], t[2]], s: t[3] }));
    part(g, G.c, '#FF5A4E', { p: [1.08, 0.75, -0.4], s: [0.24, 0.6, 0.24] }); part(g, G.c, '#FFE066', { p: [1.08, 0.7, -0.4], s: [0.14, 0.4, 0.14], ol: 0 }); },
  orla(g) { const sk = '#FFD3B0', ht = own(g, 'hat');
    part(own(g, 'suit'), G.c, '#8E5BD6', { p: [0, -0.55, 0], s: [0.9, 1.7, 0.8] }); part(own(g, '+suit'), G.s, '#8E5BD6', { p: [0, -0.35, 0], s: [0.5, 0.7, 0.45] }); part(g, G.y, '#FFC93C', { p: [0, -0.3, 0], s: [0.36, 0.09, 0.32], ol: 0 });
    part(g, G.s, '#3A2A6B', { p: [0, 0.72, -0.12], s: [0.6, 0.55, 0.5] }); part(g, G.s, sk, { p: [0, 0.62, 0.04], s: [0.55, 0.52, 0.5] });
    part(ht, G.y, '#5B3FB5', { p: [0, 1.0, 0], s: [0.85, 0.05, 0.85] }); part(ht, G.c, '#5B3FB5', { p: [0.04, 1.5, 0], s: [0.6, 1.0, 0.6], r: [0, 0, -0.12] }); part(ht, G.o, '#FFC93C', { p: [0.14, 2.03, 0], s: 0.15 });
    for (const s of [-1, 1]) { part(g, G.s, INKC, { p: [s * 0.2, 0.64, 0.5], s: [0.06, 0.09, 0.05], ol: 0 }); part(g, G.s, '#FF9AA2', { p: [s * 0.33, 0.52, 0.45], s: [0.09, 0.06, 0.04], ol: 0 }); part(g, G.s, '#7A47C2', { p: [s * 0.6, -0.1, 0.1], s: [0.17, 0.4, 0.17], r: [0, 0, s * 0.4] }); }
    smile(g, 0.5, 0.52, 0.13); part(g, G.y, '#9A6A3A', { p: [0.95, -0.25, 0.25], s: [0.05, 2.0, 0.05] }); part(g, G.s, '#FFE066', { p: [0.95, 0.9, 0.25], s: 0.2 }); part(g, G.s, sk, { p: [0.84, -0.1, 0.25], s: 0.12 }); },
  draqo(g) { const gd = '#FFB020', rd = '#FF5A4E', lg = own(g, 'suit'), bk = own(g, 'back');
    part(g, G.s, gd, { p: [0, -0.4, 0], s: [0.85, 0.95, 0.75] }); part(g, G.s, '#FFF0B8', { p: [0, -0.45, 0.42], s: [0.55, 0.7, 0.3], ol: 0 });
    part(g, G.s, gd, { p: [0, 0.7, 0.05], s: [0.72, 0.62, 0.66] }); part(g, G.s, gd, { p: [0, 0.55, 0.6], s: [0.4, 0.28, 0.35] }); eyes(g, 0.84, 0.5, 0.3, 0.17);
    for (const s of [-1, 1]) { dots(g, [[s * 0.14, 0.62, 0.93]], INKC, 0.05); part(g, G.c, '#FFF7E0', { p: [s * 0.3, 1.3, -0.05], s: [0.12, 0.45, 0.12], r: [0, 0, -s * 0.3] }); part(lg, G.s, gd, { p: [s * 0.4, -1.3, 0.3], s: [0.3, 0.16, 0.38] }); }
    for (let i = 0; i < 3; i++) part(g, G.c, rd, { p: [0, 1.12 - i * 0.05, -0.3 - i * 0.28], s: [0.1, 0.3, 0.1], r: [-0.5 - i * 0.2, 0, 0] });
    for (const s of [-1, 1]) fan(bk, s * 0.65, 0.2, -0.5, s, 3, 0.9, 0.12, 0.5, 0.4, 0.16, [rd, '#FF8A80', rd]);
    [[0.5, -1.0, -0.5, 0.3], [0.85, -0.95, -0.7, 0.24], [1.12, -0.75, -0.8, 0.18]].forEach(t => part(g, G.s, gd, { p: [t[0], t[1], t[2]], s: t[3] })); part(g, G.c, rd, { p: [1.2, -0.55, -0.85], s: [0.14, 0.34, 0.14], r: [0, 0, -0.5] }); },
  aurelia(g) { const rd = '#FF5A4E', og = '#FF8A3D', gd = '#FFC93C', lg = own(g, 'suit'), bk = own(g, 'back'), ht = own(g, 'hat');
    part(g, G.s, rd, { p: [0, -0.25, 0], s: [0.62, 0.85, 0.55] }); part(g, G.s, gd, { p: [0, -0.3, 0.3], s: [0.4, 0.6, 0.28], ol: 0 });
    part(g, G.s, og, { p: [0, 0.8, 0.05], s: [0.48, 0.46, 0.45] }); part(g, G.c, gd, { p: [0, 0.72, 0.55], s: [0.14, 0.3, 0.14], r: [Math.PI / 2, 0, 0] }); eyes(g, 0.9, 0.4, 0.2, 0.12);
    [-1, 0, 1].forEach(i => part(ht, G.c, i ? og : rd, { p: [i * 0.15, 1.35 - Math.abs(i) * 0.08, -0.05], s: [0.1, 0.5, 0.1], r: [0, 0, -i * 0.35] }));
    for (const s of [-1, 1]) { fan(bk, s * 0.45, 0.2, -0.15, s, 6, 1.2, 0.08, 0.35, 0.22, 0.14, [rd, og, gd]); part(lg, G.y, gd, { p: [s * 0.18, -1.2, 0.05], s: [0.06, 0.4, 0.06], ol: 0.02 }); }
    fan(g, 0, -0.7, -0.4, 1, 5, 1.4, 0.1, Math.PI - 0.55, 0.275, 0.16, [gd, og, rd]);
    part(ht, G.tf, gd, { p: [0, 1.6, 0], s: 0.5, r: [1.25, 0, 0], ol: 0.025 }); },
  takku(g) { const y = '#FFC93C', lg = own(g, 'suit');
    part(g, G.s, y, { p: [0, -0.1, 0], s: [1.05, 1.0, 0.95] }); part(g, G.s, '#FFF3B0', { p: [0, -0.35, 0.62], s: [0.7, 0.5, 0.35], ol: 0 });
    eyes(g, 0.25, 0.78, 0.38, 0.24); smile(g, -0.15, 0.92, 0.34); part(g, G.tf, '#16A394', { p: [0, -0.55, 0], s: 0.95, r: [Math.PI / 2, 0, 0], ol: 0.025 });
    for (const s of [-1, 1]) { part(g, G.s, '#FF9AA2', { p: [s * 0.62, -0.05, 0.7], s: [0.16, 0.1, 0.06], ol: 0 }); part(g, G.s, y, { p: [s * 1.05, -0.15, 0.2], s: 0.22 });
      part(lg, G.s, '#FF5A4E', { p: [s * 0.45, -1.1, 0.35], s: [0.34, 0.16, 0.42] }); part(g, G.c, '#FF5A4E', { p: [s * 0.38, 0.95, 0], s: [0.14, 0.4, 0.14], r: [0, 0, -s * 0.4] }); }
    part(own(g, 'hat'), G.c, '#FF5A4E', { p: [0, 1.05, 0], s: [0.14, 0.45, 0.14] }); },
  ary(g) { const t = '#16A394', lg = own(g, 'suit');
    part(g, G.s, t, { p: [0, -0.1, 0], s: [0.75, 1.2, 0.7] }); part(g, G.s, '#9CE8DC', { p: [0, -0.35, 0.42], s: [0.5, 0.75, 0.3], ol: 0 });
    eyes(g, 0.5, 0.55, 0.3, 0.2); smile(g, 0.2, 0.66, 0.2); part(g, G.o, '#FFC93C', { p: [0, 0.98, 0.6], s: [0.16, 0.16, 0.08] });
    for (const s of [-1, 1]) { part(g, G.c, t, { p: [s * 0.42, 1.55, 0], s: [0.22, 0.9, 0.18], r: [0, 0, -s * 0.2] }); part(g, G.c, '#FF9AA2', { p: [s * 0.42, 1.5, 0.08], s: [0.11, 0.62, 0.08], r: [0, 0, -s * 0.2], ol: 0 });
      part(g, G.s, t, { p: [s * 0.78, -0.3, 0.15], s: [0.16, 0.36, 0.16], r: [0, 0, s * 0.3] }); part(lg, G.s, '#FFC93C', { p: [s * 0.3, -1.3, 0.2], s: [0.28, 0.14, 0.38] }); } }
};
Object.assign(B, SUP.makeBuilders({ part, G, eyes, smile, fan, dots, INKC, own }));
/* ---------- levels: 1 to 10, paid with crumbs. Some levels bring something to see ---------- */
const LV = CFG.level, LV_NEW = { 3: 'Bow tie', 5: 'Backflip', 7: 'Floating stars', 10: 'Golden crown' };
const lvOf = id => X.lv[id] || 1, lvCost = c => lvOf(c.id) * LV.step[c.r], tier = id => Object.keys(LV_NEW).filter(n => lvOf(id) >= n).length;
const boost = c => { const f = 1 + (lvOf(c.id) - 1) * LV.bonus; return Object.assign({}, c, { hp: Math.round(c.hp * f), atk: Math.round(c.atk * f), def: Math.round(c.def * f), spd: Math.round(c.spd * f) }); };      // the card as it counts in duels
const BOW_Y = { mossle: -0.5, takku: -0.62, ary: -0.12, aurelia: 0.24, draqo: 0.06, tidarion: 0.42 };      // where the neck is, for everyone who is not built like the others
/* ---------- clothes: bought once, worn by anyone. The pieces are in outfits.js ---------- */
const SLOTS = SUP.slots, PIECES = SUP.outfits, PIECE = Object.fromEntries(PIECES.map(p => [p.id, p])), WEAR = SUP.makeOutfits({ T, part, G, fan });
const wornBy = id => X.wear[id] || {}, wearCode = w => SLOTS.reduce((a, s) => a * 4 + (w[s.id] ? 1 + PIECES.filter(p => p.slot === s.id).findIndex(p => p.id === w[s.id]) : 0), 0);      // 0 to 255, one number for every way to dress
const lookOf = id => tier(id) + wearCode(wornBy(id)) / 1000, hasTag = (id, tag) => !!tag && Object.values(wornBy(id)).some(p => PIECE[p].tag === tag);
function strip(g, w) { g.children.filter(q => { const o = q.userData.own; return o && (o[0] === '+' ? !w[o.slice(1)] : w[o]); }).forEach(q => g.remove(q)); }      // takes off what the clothes replace
function dress(g, id, top, w) {                       // puts the outfit on, returns the stars so they can turn. w: the clothes
  const lv = lvOf(id); let orbit = null;
  if (lv >= 3) { const y = id in BOW_Y ? BOW_Y[id] : -0.06; g.updateMatrixWorld(true); const hit = new T.Raycaster(new T.Vector3(0, y, 6), new T.Vector3(0, 0, -1)).intersectObject(g, true).find(h => h.object.material.side !== T.BackSide), b = new T.Group(); b.position.set(0, y, (hit ? hit.point.z : 0.5) + 0.05); g.add(b);
    for (const s of [-1, 1]) part(b, G.c, '#FF4FA0', { p: [s * 0.17, 0, 0], s: [0.15, 0.3, 0.09], r: [0, 0, s * Math.PI / 2], ol: 0.03 }); part(b, G.s, '#FFC93C', { p: [0, 0, 0.04], s: [0.09, 0.1, 0.09], ol: 0.025 }); }
  if (lv >= 7) { orbit = new T.Group(); orbit.rotation.y = 0.63; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; part(orbit, G.o, ['#FFC93C', '#FF86A8', '#8EE3F5'][i % 3], { p: [Math.sin(a) * 1.3, Math.sin(i * 2.4) * 0.55, Math.cos(a) * 1.3], s: [0.1, 0.15, 0.1], ol: 0.025 }); } g.add(orbit); }
  if (lv >= 10 && !w.hat) { const c = new T.Group(); c.position.set(0, top + 0.16, 0); g.add(c); part(c, G.y, '#FFC93C', { s: [0.36, 0.16, 0.36], ol: 0.03 }); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, x = Math.sin(a) * 0.31, z = Math.cos(a) * 0.31; part(c, G.c, '#FFC93C', { p: [x, 0.2, z], s: [0.1, 0.28, 0.1], ol: 0.025 }); part(c, G.s, i % 2 ? '#8EE3F5' : '#FF5A4E', { p: [x * 1.16, 0, z * 1.16], s: 0.05, ol: 0 }); } }
  SLOTS.forEach(s => { if (w[s.id]) WEAR.put(g, CH[id], s.id, w[s.id], !!w.suit); });
  return orbit;
}
function buildChar(c, plain, trial) {                  // plain: as they came out of the egg, trial: clothes to try on instead of their own
  const inner = new T.Group(), w = plain ? {} : trial || wornBy(c.id); B[c.id](inner); strip(inner, {}); inner.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(inner), size = box.getSize(new T.Vector3()), ctr = box.getCenter(new T.Vector3());
  if (Object.keys(w).length) { inner.clear(); B[c.id](inner); strip(inner, w); }      // the size comes from the plain character, so nobody shrinks under a tall hat
  const k = Math.min(1.8 / size.y, 2.4 / size.x), orbit = plain ? null : dress(inner, c.id, box.max.y, w);
  inner.scale.setScalar(k); inner.position.set(-ctr.x * k, -box.min.y * k, -ctr.z * k);
  const root = new T.Group(); root.add(inner); root.userData.orbit = orbit; return root;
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
function calcN(pos, nor, from, to) {      // normals from the grid, of all rows or only some, wrapping across the seam so there is no visible line
  const W = SU + 1;
  for (let j = from || 0, e = to === undefined ? SV : to; j <= e; j++) for (let i = 0; i <= SU; i++) {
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
  plain: { a: '#F4F1EA', b: '#C9C2B4' },          // a nest egg before anyone knows what it is
  common: { a: '#E4F7F2', b: '#9FDCCF' }, uncommon: { a: '#D3F0C2', b: '#86CF6E' }, rare: { a: '#BFE3FF', b: '#5EB4F5' }, epic: { a: '#FFD0DE', b: '#FF86A8' },
  legendary: { a: '#FFE48A', b: '#F2A81C' }, mythic: { a: '#E6D4FF', b: '#8EE3F5' }, special: { a: '#2A2E78', b: '#12154A', t: '#FFC93C' }
};
function star(x, cx, cy, R, fill, n) { n = n || 5; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? R * 0.45 : R; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); x.fillStyle = fill; x.fill(); x.stroke(); }
function circ(x, cx, cy, r, fill) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = fill; x.fill(); x.stroke(); }
const MOTIF = {
  plain(x, W, H, rep) { x.lineWidth = 5; rep(() => { for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) circ(x, i * 128 + (r % 2 ? 64 : 0), r * 128 + 64, 15, '#fff'); }); },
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
function wrapFoil(g, r) {        // same foil, new design
  const m = foilMat(r); g.userData.mat.map = m.map; m.dispose(); g.userData.twist.material.color.set(FOILS[r].t || FOILS[r].b);
}
const qa = new T.Quaternion(), qb = new T.Quaternion();
function poseFoil(g, p) {       // p: 0 = wrapped, 1 = fully peeled open
  const d = g.userData;
  d.petals.forEach(piv => { const e = easeIO(clamp01(p * 1.25 - piv.userData.lag)); qa.setFromAxisAngle(piv.userData.ax, -e * 1.35); qb.setFromAxisAngle(Yax, piv.userData.tw * e); piv.quaternion.copy(qa).multiply(qb); piv.scale.setScalar(1 - 0.4 * e); });
  d.twist.visible = p < 0.06;
}

/* ---------- chocolate: a grid the hammer can dent ---------- */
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
function carve(mesh, c, n, R, D, seed) {           // a dent. c: its middle on the surface, n: outward normal, R: radius, D: depth
  const geo = mesh.geometry, pos = geo.attributes.position.array, col = geo.attributes.color.array, nor = geo.attributes.normal.array;
  const t = new T.Vector3(0, 1, 0).cross(n); if (t.lengthSq() < 1e-3) t.set(1, 0, 0); t.normalize(); const b = new T.Vector3().crossVectors(n, t), w = new T.Vector3(); let k0 = pos.length, k1 = 0;
  for (let k = 0, m = pos.length / 3; k < m; k++) {
    w.set(pos[k * 3] - c.x, pos[k * 3 + 1] - c.y, pos[k * 3 + 2] - c.z); const d = w.length(); if (d > R * 1.2) continue;
    const th = Math.atan2(w.dot(b), w.dot(t)), Rt = R * (1 + 0.13 * Math.cos(5 * th + seed) + 0.08 * Math.cos(11 * th + 2 * seed)); if (d >= Rt) continue;
    const s = d / Rt, dep = D * Math.sqrt(1 - s * s), wg = 1 - sm(0.7, 0.96, s); k0 = Math.min(k0, k); k1 = Math.max(k1, k);
    pos[k * 3] -= n.x * dep; pos[k * 3 + 1] -= n.y * dep; pos[k * 3 + 2] -= n.z * dep;
    col[k * 3] += (CH_IN.r - col[k * 3]) * wg; col[k * 3 + 1] += (CH_IN.g - col[k * 3 + 1]) * wg; col[k * 3 + 2] += (CH_IN.b - col[k * 3 + 2]) * wg;
  }
  if (k1 >= k0) calcN(pos, nor, Math.max(0, Math.floor(k0 / (SU + 1)) - 1), Math.min(SV, Math.floor(k1 / (SU + 1)) + 1)); geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = geo.attributes.color.needsUpdate = true;
}

/* ---------- cracks: thin strips that lie on the shell and follow its dents, the light inside shines through them ---------- */
const uvOf = p => [(Math.atan2(p.z, p.x) / TAU + 1) % 1, Math.acos(Math.max(-1, Math.min(1, p.y / EGG_TOP))) / Math.PI];      // the place on the egg that lies in this direction, the other way round than eggP
const CRK = { list: [], shine: [], ink: new T.MeshBasicMaterial({ color: '#2A110A', side: T.DoubleSide }), rim: new T.MeshBasicMaterial({ color: '#C98A5B', side: T.DoubleSide }), light: new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }) }, cv1 = new T.Vector3(), cGlow = new T.Color(), cWhite = new T.Color('#fff');
let shineT = null;
function shine(col, size, add) {                     // a soft ball of light
  if (!shineT) { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 128; const r = x.createRadialGradient(64, 64, 0, 64, 64, 64); [[0, 1], [0.22, 0.95], [0.5, 0.42], [0.78, 0.1], [1, 0]].forEach(([a, o]) => r.addColorStop(a, 'rgba(255,255,255,' + o + ')')); x.fillStyle = r; x.fillRect(0, 0, 128, 128); shineT = new T.CanvasTexture(c); }
  const s = new T.Sprite(new T.SpriteMaterial({ map: shineT, color: col, transparent: true, depthWrite: false, depthTest: !add, blending: add ? T.AdditiveBlending : T.NormalBlending })); s.scale.setScalar(size); return s;
}
function onShell(u, v, lift, out, o) {              // where a place on the egg is now, with all its dents. lift: a hair above it
  const A = choc.geometry.attributes, P = A.position.array, N = A.normal.array, W = (SU + 1) * 3, x = u * SU, y = clamp01(v) * SV, i = Math.min(SU - 1, x | 0), j = Math.min(SV - 1, y | 0), a = x - i, b = y - j;
  for (let c = 0, k = j * W + i * 3; c < 3; c++, k++) out[o + c] = ((P[k] + N[k] * lift) * (1 - a) + (P[k + 3] + N[k + 3] * lift) * a) * (1 - b) + ((P[k + W] + N[k + W] * lift) * (1 - a) + (P[k + W + 3] + N[k + W + 3] * lift) * a) * b;
}
function crackLine(from, dir, len, w) {             // one crack: runs over the shell in a zigzag and gets thinner
  const P = from.clone(), N = new T.Vector3(), D = dir.clone(), A = new T.Vector3(), out = []; let left = 0, zig = Math.random() < 0.5 ? 1 : -1;
  for (let s = 0; ; s = Math.min(len, s + 0.05)) {
    const [u, v] = uvOf(P); P.fromArray(eggP(u, v)); N.fromArray(eggN(u, v)); D.addScaledVector(N, -D.dot(N)).normalize();
    const old = A.clone(); if (left-- <= 0) { left = 1 + randInt(3); zig = -zig; A.copy(D).applyAxisAngle(N, zig * (0.2 + Math.random() * 0.5)); } else A.addScaledVector(N, -A.dot(N)).normalize();
    out.push({ p: P.clone(), a: A.clone(), s: old.add(A).cross(N).normalize(), w: w * Math.pow(1 - s / len, 0.75), f: 0.7 * (1 - s / len) }); if (s >= len) return out; P.addScaledVector(A, 0.05);
  }
}
function crackMesh(lines, hole, wide, lift, mat, glow) {      // wide: how much wider than the crack itself, glow: its colour if it shines, white in the middle. All cracks of a blow are one shape, sorted so that they can grow outwards
  const uv = [], idx = [], col = [], add = (p, f) => { uv.push(...uvOf(p)); if (glow) { cGlow.set(glow).lerp(cWhite, f); col.push(cGlow.r, cGlow.g, cGlow.b); } return uv.length / 2 - 1; };
  const mid = add(hole.p, 1), rings = [0.5, 1].map(f => hole.ring.map(r => add(cv1.copy(hole.p).addScaledVector(r.d, r.r * f + wide / 2), 1.1 - 0.75 * f))), n = hole.ring.length;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, [a, b] = rings; idx.push(mid, a[i], a[j], a[i], b[i], b[j], a[i], b[j], a[j]); }
  const first = lines.map(l => { const f = uv.length / 2; l.forEach(q => { for (const s of [-1, 1]) add(cv1.copy(q.p).addScaledVector(q.s, s * (q.w + wide) / 2), q.f); }); return f; }), at = [idx.length];
  for (let k = 0, most = Math.max(1, ...lines.map(l => l.length)) - 1; k < most; k++) { lines.forEach((l, i) => { if (k < l.length - 1) { const a = first[i] + k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }); at.push(idx.length); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(uv.length / 2 * 3), 3)); if (glow) g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.setDrawRange(0, at[0]);
  const m = new T.Mesh(g, mat); m.frustumCulled = false; choc.add(m); CRK.list.push({ g, uv, lift, at, k: 0 });
}
function crackAt(spot, k) {                          // a blow leaves a jagged hole and cracks that run away from it. k: how far the egg is, 0 to 1
  const t = new T.Vector3(0, 1, 0).cross(spot.n); if (t.lengthSq() < 1e-3) t.set(1, 0, 0); t.normalize(); const turn = a => t.clone().applyAxisAngle(spot.n, a), lines = [], n = 5 + randInt(2), a0 = Math.random() * TAU, glow = RAR[RI[S.rar]].glow;
  for (let i = 0; i < n; i++) {
    const l = crackLine(spot.p, turn(a0 + (i + (Math.random() - 0.5) * 0.4) / n * TAU), (0.7 + 0.35 * k) * (i % 2 ? 0.75 : 1.1) * (0.85 + Math.random() * 0.3), 0.055), q = l[Math.floor(l.length * (0.45 + Math.random() * 0.15))]; lines.push(l);
    if (i % 2 === 0) lines.push(crackLine(q.p, q.a.clone().applyAxisAngle(q.p.clone().normalize(), (randInt(2) ? 1 : -1) * (0.6 + Math.random() * 0.3)), 0.25 + Math.random() * 0.2, 0.034));      // a side crack
  }
  const ring = Array.from({ length: 10 }, (_, i) => ({ d: turn(a0 + (i + (Math.random() - 0.5) * 0.4) / 10 * TAU), r: (i % 2 ? 0.1 : 0.17) + Math.random() * 0.035 })), hole = { p: spot.p, ring }, low = { p: spot.p.clone().addScaledVector(cv1.set(0, -1, 0).addScaledVector(spot.n, spot.n.y).normalize(), 0.022), ring };
  crackMesh(lines, hole, 0.05, 0.008, CRK.ink); crackMesh([], hole, 0.006, 0.013, CRK.rim); crackMesh(lines, low, -0.012, 0.018, CRK.light, glow); const s = shine(glow, 1.05, true); s.position.copy(spot.p); s.material.opacity = 0; s.userData.n = spot.n; choc.add(s); CRK.shine.push(s);
}
function layCracks() { CRK.list.forEach(c => { const p = c.g.attributes.position; for (let i = 0; i < c.uv.length / 2; i++) onShell(c.uv[i * 2], c.uv[i * 2 + 1], c.lift, p.array, i * 3); p.needsUpdate = true; }); }      // puts all cracks back on the shell after a new dent
function stepCracks(dt) {                            // they race off within a tenth of a second, and the light behind them breathes
  CRK.list.forEach(c => { const n = c.at.length - 1; if (c.k < n) { c.k = Math.min(n, c.k + dt / 0.1 * n); c.g.setDrawRange(0, c.at[Math.floor(c.k)]); } });
  if (!CRK.list.length) return; const w = RM ? 0.5 : 0.5 + 0.5 * Math.sin(S.t * 6); CRK.light.color.setScalar(0.92 + 0.08 * w);
  CRK.shine.forEach(s => { s.material.opacity = clamp01(cv1.copy(s.userData.n).transformDirection(choc.matrixWorld).z * 1.6 - 0.5) * (0.22 + 0.2 * S.hits / S.nb + 0.12 * w); });      // a hole on the far side does not shine through
}

/* ---------- the shell breaks into real pieces ---------- */
const SHELL = 0.1, SHARD = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05, envMap: ENV });
function shatter(hit) {                              // cuts the shell up: every bit of it belongs to the nearest of a few points, more of them where the hammer landed. Gives the pieces, each around its own middle
  const A = choc.geometry.attributes, P = A.position.array, N = A.normal.array, K = A.color.array, ST = 3, cu = SU / ST, cv = SV / ST, gw = cu + 1, ng = gw * (cv + 1), rnd = m => (Math.random() - 0.5) * m, seeds = [];
  for (let i = 0; i < 13; i++) seeds.push(eggP((i * 0.618 + rnd(0.14) + 1) % 1, clamp01(Math.acos(1 - (2 * i + 1) / 13) / Math.PI + rnd(0.07)))); for (let i = 0; i < 5; i++) seeds.push([hit.x + rnd(0.9), hit.y + rnd(0.9), hit.z + rnd(0.9)]);
  const ns = seeds.length, MAX = ng + 3000, X = new Float32Array(MAX * 9), far = new Float32Array(MAX * ns), who = new Uint8Array(ng), rough = Float32Array.from({ length: cu * (cv + 1) * ns }, () => rnd(0.12)); let nv = ng;          // X: place, direction and colour of every point, far: how far it is from each seed. rough: so the edges are not straight
  for (let j = 0, g = 0; j <= cv; j++) for (let i = 0; i <= cu; i++, g++) {
    const k = (j * ST * (SU + 1) + i * ST) * 3, r = (j * cu + (j && j < cv ? i % cu : 0)) * ns; let best = 1e9;          // the seam and the two tips have to agree with themselves
    for (let c = 0; c < 3; c++) { X[g * 9 + c] = P[k + c]; X[g * 9 + 3 + c] = N[k + c]; X[g * 9 + 6 + c] = K[k + c]; }
    for (let q = 0; q < ns; q++) { const s = seeds[q], x = P[k] - s[0], y = P[k + 1] - s[1], z = P[k + 2] - s[2], d = x * x + y * y + z * z + rough[r + q]; far[g * ns + q] = d; if (d < best) { best = d; who[g] = q; } }
  }
  const tris = seeds.map(() => []), rims = seeds.map(() => []);
  const between = (a, b, k) => { if (nv === MAX) return a; for (let i = 0; i < 9; i++) X[nv * 9 + i] = X[a * 9 + i] + (X[b * 9 + i] - X[a * 9 + i]) * k; for (let i = 0; i < ns; i++) far[nv * ns + i] = far[a * ns + i] + (far[b * ns + i] - far[a * ns + i]) * k; return nv++; };
  const cut = (poly, me, you) => {                   // keeps the part that is nearer to me than to you. poly: a point, whether the edge after it is broken, the next point, ...
    const out = []; for (let i = 0; i < poly.length; i += 2) { const a = poly[i], b = poly[(i + 2) % poly.length], x = far[a * ns + you] - far[a * ns + me], y = far[b * ns + you] - far[b * ns + me]; if (x >= 0) out.push(a, poly[i + 1]); if (x >= 0 !== y >= 0) out.push(between(a, b, x / (x - y)), x >= 0 ? 1 : poly[i + 1]); } return out;
  };
  const face = (a, b, c) => {
    if (who[a] === who[b] && who[b] === who[c]) { tris[who[a]].push(a, b, c); return; } const ids = [...new Set([who[a], who[b], who[c]])];
    for (const me of ids) { let poly = [a, 0, b, 0, c, 0]; for (const you of ids) if (you !== me) poly = cut(poly, me, you); for (let t = 2; t < poly.length - 2; t += 2) tris[me].push(poly[0], poly[t], poly[t + 2]); if (poly.length > 4) for (let t = 0; t < poly.length; t += 2) if (poly[t + 1]) rims[me].push(poly[t], poly[(t + 2) % poly.length]); }
  };
  for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) { const a = j * gw + i, c = a + gw; face(a, a + 1, c); face(a + 1, c + 1, c); }
  const all = nv * 2 + rims.reduce((s, r) => s + r.length * 2, 0), pos = new Float32Array(all * 3), nor = new Float32Array(all * 3), col = new Float32Array(all * 3), IN = [0.62, 0.38, 0.22], RIM = [CH_IN.r, CH_IN.g, CH_IN.b]; let w = nv * 2;          // one set of points for all pieces: outside, inside, then the broken edges
  for (let i = 0; i < nv; i++) for (let c = 0; c < 3; c++) { const o = i * 3 + c, q = o + nv * 3, n = X[i * 9 + 3 + c]; pos[o] = X[i * 9 + c]; nor[o] = n; col[o] = X[i * 9 + 6 + c]; pos[q] = pos[o] - n * SHELL; nor[q] = -n; col[q] = IN[c]; }
  const at = new T.BufferAttribute(pos, 3), an = new T.BufferAttribute(nor, 3), ac = new T.BufferAttribute(col, 3), ball = new T.Sphere(new T.Vector3(), 2), key = i => Math.round(pos[i * 3] * 2e3) + ',' + Math.round(pos[i * 3 + 1] * 2e3) + ',' + Math.round(pos[i * 3 + 2] * 2e3), out = [];
  tris.forEach((t, id) => {
    if (!t.length) return; const r = rims[id], idx = t.slice(), dir = new Map(), mid = new T.Vector3(), ways = []; for (let i = 0; i < t.length; i += 3) idx.push(t[i] + nv, t[i + 2] + nv, t[i + 1] + nv); t.forEach(i => { mid.x += pos[i * 3]; mid.y += pos[i * 3 + 1]; mid.z += pos[i * 3 + 2]; }); mid.divideScalar(t.length);
    for (let i = 0; i < r.length; i += 2) { const a = r[i] * 3, c = r[i + 1] * 3, x = pos[c] - pos[a], y = pos[c + 1] - pos[a + 1], z = pos[c + 2] - pos[a + 2], p = y * nor[a + 2] - z * nor[a + 1], q = z * nor[a] - x * nor[a + 2], s = x * nor[a + 1] - y * nor[a], l = Math.hypot(p, q, s) || 1;
      for (const v of [r[i], r[i + 1]]) { const k = key(v); let d = dir.get(k); if (!d) dir.set(k, d = [0, 0, 0]); d[0] += p / l; d[1] += q / l; d[2] += s / l; ways.push(d); } }          // neighbours share the direction of their edge, so the outline has no gaps
    r.forEach((v, i) => { const d = ways[i], l = Math.hypot(d[0], d[1], d[2]) || 1; for (const up of [1, -1]) { for (let c = 0; c < 3; c++) { const o = w * 3 + c; pos[o] = pos[(up > 0 ? v : v + nv) * 3 + c]; nor[o] = d[c] / l + nor[v * 3 + c] * up * 0.45; col[o] = RIM[c]; } w++; } if (i % 2) idx.push(w - 4, w - 3, w - 1, w - 4, w - 1, w - 2); });
    const g = new T.BufferGeometry(); g.setAttribute('position', at); g.setAttribute('normal', an); g.setAttribute('color', ac); g.setIndex(idx); g.boundingSphere = ball; const m = new T.Mesh(g, SHARD), p = new T.Group(); m.add(new T.Mesh(g, hull(0.03))); m.position.copy(mid).negate(); p.add(m); p.position.copy(mid); out.push({ m: p, c: mid, g });
  });
  return out;
}

/* ---------- the hammer: a wooden mallet, its bands have the colour of the egg ---------- */
const ARM = 1.12, HEAD = 0.84;                       // from the hand to the middle of the head, and how long the head is
const starGeo = (n, R, r) => { const s = new T.Shape(); for (let i = 0; i < n * 2; i++) { const a = Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return new T.ShapeGeometry(s); };
function buildHammer() {                             // the hand is at 0,0,0. The head is to its left and lands with the lower end
  const g = new T.Group(), arm = new T.Group(), head = new T.Group(), stick = new T.Group(), bands = [], lathe = pts => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), 32), gold = '#FFC93C';
  const cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = 256; cv.height = 64; x.fillStyle = '#E3AA6B'; x.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 13; i++) { x.strokeStyle = i % 3 ? '#C98A4E' : '#F2C891'; x.lineWidth = 2 + i % 3; x.beginPath(); for (let y = 0; y <= 64; y += 4) x.lineTo(i * 19.7 + 9 + Math.sin(y / 13 + i * 2) * 3, y); x.stroke(); }
  const map = new T.CanvasTexture(cv), wood = (par, pts, tint) => { part(par, lathe(pts), '#fff').material = new T.MeshToonMaterial({ map, color: tint, gradientMap: GM }); };
  head.position.x = stick.position.x = -ARM; stick.rotation.z = -Math.PI / 2; arm.add(head, stick); g.add(arm);
  wood(head, [[0.25, -0.27], [0.287, -0.13], [0.295, 0], [0.287, 0.13], [0.25, 0.27]], '#fff');
  const cap = [[0, 0.21], [0.22, 0.21], [0.31, 0.225], [0.338, 0.265], [0.338, 0.35], [0.315, 0.4], [0.255, HEAD / 2], [0, HEAD / 2]], ring = [[0.24, 0.13], [0.312, 0.14], [0.322, 0.17], [0.312, 0.2], [0.24, 0.21]];
  for (const s of [1, -1]) {
    const side = pts => lathe(s > 0 ? pts : pts.map(p => [p[0], -p[1]]).reverse()); bands.push(part(head, side(cap), '#FF5A4E')); part(head, side(ring), gold, { ol: 0.022 });
    [[INKC, 0.225, 0.006], ['#FFF6E6', 0.165, 0.012]].forEach(([c, r, y]) => part(head, starGeo(5, r, r * 0.5), c, { p: [0, s * (HEAD / 2 + y), 0], r: [-s * Math.PI / 2, 0, 0], ol: 0 }));
  }
  wood(stick, [[0, -0.42], [0.058, -0.415], [0.078, -0.39], [0.078, 0.3], [0.088, ARM], [0.088, ARM + 0.3]], '#D79A6A');
  for (let i = 0; i < 4; i++) part(stick, lathe([[0.07, -0.05], [0.115, -0.042], [0.126, 0], [0.115, 0.042], [0.07, 0.05]]), i % 2 ? '#FFF1D6' : '#FF5A4E', { p: [0, ARM - 0.1 + i * 0.1, 0], ol: 0.02 });
  part(stick, G.s, gold, { p: [0, ARM + 0.36, 0], s: 0.135, ol: 0.03 }); return { g, arm, bands };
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
    const p = parts[i], w = p.spin || [6, 4, 0]; p.t += dt; p.v.y -= p.g * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += w[0] * dt; p.m.rotation.y += w[1] * dt; p.m.rotation.z += w[2] * dt;
    if (p.spin && p.v.y < 0 && p.m.position.y < PED_TOP + 0.1 && p.m.position.z < 0 && Math.hypot(p.m.position.x, p.m.position.z) < 1.8) { p.v.y *= -0.35; p.v.x *= 0.6; p.v.z *= 0.6; p.spin = w.map(v => v * 0.4); }      // a piece of the shell lands on the plate, behind whoever comes out
    const k = p.t / p.ttl; p.m.scale.setScalar(p.size * (k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.4) : 1)); if (k >= 1) { scene.remove(p.m); if (p.end) p.end(); parts.splice(i, 1); }
  }
}
function burstAt(pos, n, kind, cols, speed, size, ttl, grav, up) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, e = Math.random() * Math.PI - Math.PI / 2, v = new T.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e) + (up || 0), Math.sin(a) * Math.cos(e)).multiplyScalar(speed * (0.4 + Math.random() * 0.8));
    spawn(kind, cols[i % cols.length], pos, v, size * (0.6 + Math.random() * 0.8), ttl * (0.7 + Math.random() * 0.6), grav);
  }
}
const PED_TOP = -1.36, ped = new T.Group(); ped.position.y = PED_TOP; scene.add(ped);
part(ped, G.y, '#F48FA0', { p: [0, -0.07, 0], s: [1.75, 0.14, 1.75], ol: 0.04 }); part(ped, G.y, '#FFC9CF', { p: [0, 0.004, 0], s: [1.05, 0.012, 1.05], ol: 0 });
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
  const txt = sp ? '#FFF3B0' : INKC, mut = sp ? '#B9BDF0' : '#7A4E3A', trk = sp ? '#2E3478' : '#EAD6BE';
  rr(x, 8, 8, 624, 880, 50); x.fillStyle = R.hex; x.fill(); x.lineWidth = 14; x.strokeStyle = INKC; x.stroke();
  rr(x, 34, 34, 572, 828, 34); x.fillStyle = PAPER[c.r]; x.fill(); x.lineWidth = 6; x.stroke();
  x.textBaseline = 'alphabetic'; x.fillStyle = txt; fitText(x, c.name, 360, 70, 36, p => p + 'px ' + FD); x.textAlign = 'left'; x.fillText(c.name, 60, 106);
  x.textAlign = 'right'; x.font = '64px ' + FD; const hw = x.measureText(String(c.hp)).width; x.fillStyle = txt; x.fillText(String(c.hp), 580, 106); x.fillStyle = '#FF5A4E'; x.font = '800 28px ' + FB; x.fillText('HP', 580 - hw - 10, 104);
  x.font = '800 24px ' + FB; const pw = x.measureText(R.name).width + 36; rr(x, 60, 128, pw, 38, 19); x.fillStyle = sp ? '#3A1C12' : R.hex; x.fill(); x.lineWidth = 5; x.strokeStyle = sp ? '#FFC93C' : INKC; x.stroke();
  x.textAlign = 'center'; x.fillStyle = sp ? '#FFC93C' : INKC; x.fillText(R.name, 60 + pw / 2, 155); x.textAlign = 'left'; x.fillStyle = mut; x.fillText(c.kind, 60 + pw + 16, 155);
  x.save(); rr(x, 60, 496, 520, 296, 28); x.clip(); x.drawImage(foilCanvas(c.r), 60, 0, 900, 512, 60, 496, 520, 296);
  eggEmblem(x, 320, 644, 3.2, FOILS[c.r].b, sp ? '#FFC93C' : '#fff'); x.restore(); rr(x, 60, 496, 520, 296, 28); x.lineWidth = 6; x.strokeStyle = INKC; x.stroke();
  const bar = (lab, val, max, x0, w, y, big, col) => { x.textAlign = 'left'; x.fillStyle = txt; x.font = '800 ' + (big ? 30 : 24) + 'px ' + FB; x.fillText(lab, x0, y); x.textAlign = 'right'; x.font = (big ? 54 : 36) + 'px ' + FD; x.fillText(String(val), x0 + w, y + (big ? 6 : 2));
    const by = y + (big ? 16 : 10), bh = big ? 22 : 16; rr(x, x0, by, w, bh, bh / 2); x.fillStyle = trk; x.fill(); rr(x, x0, by, Math.max(bh, w * Math.min(1, val / max)), bh, bh / 2); x.fillStyle = col; x.fill(); x.lineWidth = 3; x.strokeStyle = INKC; rr(x, x0, by, w, bh, bh / 2); x.stroke(); };
  bar('Attack Power', c.atk, 220, 60, 520, 240, true, '#FF5A4E'); bar('Defense', c.def, 160, 60, 244, 326, false, '#16A394'); bar('Speed', c.spd, 140, 336, 244, 326, false, '#FFC93C');
  rr(x, 60, 372, 520, 100, 22); x.fillStyle = sp ? '#2E3478' : R.hex + '66'; x.fill(); x.lineWidth = 4; x.strokeStyle = INKC; x.stroke();
  x.textAlign = 'left'; x.fillStyle = txt; x.font = '34px ' + FD; x.fillText(c.move, 82, 415); fitText(x, c.mt, 480, 22, 14, p => '600 ' + p + 'px ' + FB); x.fillStyle = mut; x.fillText(c.mt, 82, 452);
  x.fillStyle = mut; x.font = '800 22px ' + FB; x.fillText('SupEggs   No. ' + String(c.no).padStart(3, '0') + (lvOf(c.id) > 1 ? '   Level ' + lvOf(c.id) : ''), 60, 836);
  x.lineWidth = 3; x.strokeStyle = INKC; for (let i = 0; i < CFG.duel.cost[c.r]; i++) star(x, 578 - i * 30, 826, 13, '#FFC93C');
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
  g.add(front, back); g.userData = { fm, pics: [ft, bt] }; return g;
}

/* ---------- inventory, tray, album ---------- */
const RU = SUP.rules, D = RU.blank(Date.now()), { inv: INV, w: W, x: X, c: C, found: FOUND, p: P } = D;          // the game of this player, see rules.js. Everything here only reads it, act() is the one way to change something
const JOBS = ['Stir the chocolate', 'Bake the buns', 'Serve the tables', 'Sweep the floor', 'Sing for guests'];
let TEST = false;                                  // owner-only switch: lets the look-only eggs be opened, and nothing from them is saved
const idleNow = () => S.st === 'look' || S.st === 'empty' || S.st === 'wait' || (S.st === 'foil' && S.peelT === 0);
const eggSvg = r => '<svg viewBox="0 0 40 50" aria-hidden="true" focusable="false"><path d="' + EGG_PATH + '" fill="' + FOILS[r].b + '" stroke="#3A1C12" stroke-width="3"/><path d="M5 30l7-5 7 5 7-5 7 5" fill="none" stroke="' + (r === 'special' ? '#FFC93C' : '#fff') + '" stroke-width="4" stroke-linejoin="round"/></svg>';
const owned = r => (INV[r] || 0) > 0;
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
    b.setAttribute('aria-pressed', String(b.dataset.r === S.rar && !!b.dataset.pv === S.preview && !S.nest)); b.disabled = busy || (own && n < 1);
    b.querySelector('small').textContent = own ? '×' + n : TEST ? 'Test' : 'Look only'; });
  const sw = $('#testSwitch'); sw.checked = TEST; sw.disabled = busy; document.querySelectorAll('.tools .btn').forEach(b => { b.disabled = busy || !TEST; });
  $('#prevSub').textContent = TEST ? 'Test mode is on. You can open these, and nothing is saved.' : 'Tap one to look at its foil. Any of these can turn up in your nest.';
  $('#prevSub').hidden = !$('#trayPrev').children.length;
  $('#bagSub').hidden = $('#tray').children.length > 0; $('#tutPanel').hidden = !RU.canBack(D); renderNest();
}
/* ---------- the nest: a free egg every two hours, three at most, and at most 15 eggs opened a day ---------- */
const HOUR = RU.HOUR, NEST = CFG.nestSize, WARM_MS = RU.WARM, DAY_CAP = CFG.eggsPerDay;
let clockOffset = 0;                                  // how far this device is behind the clock of the server, so a wrong clock changes nothing
const nowMs = () => Date.now() + clockOffset;
const pad2 = n => String(n).padStart(2, '0');
const dayKey = t => RU.dayKey(D, t), openedToday = t => RU.opened(D, t);
function lockInfo(t = nowMs(), r) { return openedToday(t) >= DAY_CAP ? { kind: 'day', until: RU.nextDay(D, t) } : r && !RU.canOpen(D, r) ? { kind: 'net' } : null; }     // the daily limit is the only lock. With r also: has this phone been offline for so long that it does not know who is in this egg?
function fmt(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return (h ? h + ':' + pad2(m) : pad2(m)) + ':' + pad2(s % 60);
}
const dayHint = 'You opened ' + DAY_CAP + ' eggs today. This egg waits for you until midnight.';
const netHint = 'This egg needs the internet for a moment. It waits for you.';
const waitLabel = () => { const li = lockInfo(nowMs(), S.rar); return !li ? 'Ready' : li.kind === 'net' ? 'Waiting for internet' : 'New day in ' + fmt(li.until - nowMs()); };

/* ---------- the player's own level: eggs, wins and tasks give XP, and levels open new parts of the game ---------- */
const PL = CFG.player, xpFor = RU.xpFor, myLevel = () => RU.levelAt(X.xp);
const PARTS = [['duels', 'Card duels', 'Duel the café visitors under Play.'], ['wheel', 'Daily wheel', 'One free spin every ' + CFG.wheel.hours + ' hours, and every spin wins.'], ['online', 'Duels with real players', 'Duel your friends and other players under Play.'], ['guest', 'Weekly guest', 'Somebody with a riddle visits your café every week.'], ['shop', 'Shop', 'Buy eggs with Kaudi and Hearts.'], ['clothes', 'Clothes', 'Hats, glasses, wings and egg suits in the shop.']];
const isOpen = id => RU.isOpen(D, id);
const LOCK = '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.500 11V8a4.500 4.500 0 0 1 9 0v3" fill="none" stroke="currentColor" stroke-width="2.600"/><rect x="4.500" y="10.500" width="15" height="10.500" rx="3" fill="currentColor"/></svg>';
const xpBar = () => { const n = myLevel(), a = xpFor(n), b = xpFor(n + 1); return '<div class="bar" aria-hidden="true"><i style="width:' + (n >= PL.max ? 100 : Math.round((X.xp - a) / (b - a) * 100)) + '%"></i></div>'; };
const lockCard = id => { const p = PARTS.find(q => q[0] === id), n = PL.unlock[id]; return '<div class="lockcard">' + LOCK + '<h4>' + p[1] + (p[1].endsWith('s') ? ' open' : ' opens') + ' at level ' + n + '</h4><p class="sub">' + p[2] + ' You are level ' + myLevel() + ', ' + num(xpFor(n) - X.xp) + ' XP to go. Open eggs, win games and finish tasks to get there.</p>' + xpBar() + '</div>'; };
let meSig = '';
function renderMe() {
  const n = myLevel(), a = xpFor(n), pct = n >= PL.max ? 100 : Math.round((X.xp - a) / (xpFor(n + 1) - a) * 100), sig = [n, pct, X.open.length].join(); if (sig === meSig) return; const other = meSig.split(',')[0] !== String(n); meSig = sig;
  const b = $('#meBtn'); b.style.setProperty('--p', pct + '%'); b.innerHTML = '<span>' + n + '</span>'; b.setAttribute('aria-label', 'You are level ' + n + '. Open your player page'); $('[data-tab="shop"]').classList.toggle('locked', !isOpen('shop'));
  if (other) { renderShop(); renderPlay(true); renderGuest(true); syncLv(); }
}
function levelUpShow() {                              // once the player is back at rest, never in the middle of an egg
  const from = X.seen, n = myLevel(); if (!act({ a: 'seen', n }).ok) return; const news = PARTS.filter(p => PL.unlock[p[0]] > from && PL.unlock[p[0]] <= n && !X.open.includes(p[0])), next = PARTS.find(p => PL.unlock[p[0]] > n && !X.open.includes(p[0]));
  AU.reveal(news.length ? 3 : 2); buzz([20, 30, 40]); if (!news.length) { toast('Level ' + n + '! +' + (n - from) * PL.kaudi + ' Kaudi'); renderPurse(); return; }
  openDlg('Level ' + n, '<div class="win"><div class="lvl-big pop"><span>' + n + '</span></div><h3>You are level ' + n + '!</h3>' + news.map(p => '<p class="lv-new"><b>New: ' + p[1] + '</b><br>' + p[2] + '</p>').join('') + '<ul><li>' + COIN + (n - from) * PL.kaudi + ' Kaudi</li></ul>' + (next ? '<p>Next at level ' + PL.unlock[next[0]] + ': ' + next[1] + '.</p>' : '') + '<div class="dlg-foot"><button class="btn primary" type="button" id="dGo">Show me</button><button class="btn" type="button" id="dClose">Later</button></div></div>');
  renderPurse(); onDlg('#dClose', () => dlg.close()); onDlg('#dGo', () => { const id = news[news.length - 1][0]; dlg.close(); if (id === 'wheel') { WHEEL.open(); return; } if (id === 'clothes') shopSeg = 'clothes'; setTab(id === 'guest' ? 'cafe' : id === 'shop' || id === 'clothes' ? 'shop' : 'play'); }).focus();
}
function openMe() {                                   // the player's own page
  const n = myLevel(), m = NET.me(), max = n >= PL.max;
  openDlg('Your player page', '<div class="panel-head"><h3>' + (m ? NET.esc(m.name) : 'You') + '</h3><button class="btn quiet" type="button" id="dClose">Close</button></div>' + (m && m.free ? '<p class="sub me-free">' + (m.lost ? 'Your ID name broke our rules, so Ary and Takku took it away.' : 'Another player already had your name.') + ' You can pick a new one for free.</p>' : '')
    + '<div class="me-lvl"><div class="lvl-big"><span>' + n + '</span></div><div><b>Level ' + n + '</b><small>' + (max ? 'The highest level' : num(X.xp - xpFor(n)) + ' of ' + num(xpFor(n + 1) - xpFor(n)) + ' XP') + '</small>' + xpBar() + (m ? '<small>Wins against players: ' + num(m.wins) + '</small>' : '') + '</div></div>' + heartBox('Save ' + CFG.specialHearts + ' for a Special egg, with Takku or Ary inside. Hearts come from daily rewards, the daily wheel and playing ' + CFG.weekDays + ' days a week.')
    + '<div class="dlg-foot me-main">' + (m ? '<button class="btn" type="button" id="meName">Change name ' + (m.free ? '' : gems(CFG.nameGems)) + '</button>' : '') + '<button class="btn" type="button" id="meTut">' + (RU.canBack(D) ? 'Go on with the tutorial' : 'Watch the tutorial again') + '</button></div>'
    + '<ul class="road">' + PARTS.map(p => { const on = isOpen(p[0]); return '<li class="' + (on ? 'on' : '') + '"><i>' + (on ? '✓' : LOCK) + '</i><span><b>' + p[1] + '</b><small>' + p[2] + '</small></span><em>' + (on ? 'Open' : 'Level ' + PL.unlock[p[0]]) + '</em></li>'; }).join('') + '</ul>'
    + (m ? '<div class="dlg-foot me-foot"><button class="btn' + (m.pass === false ? ' primary' : '') + '" type="button" id="mePass">' + (m.pass === false ? 'Choose a password' : 'Change password') + '</button><button class="btn quiet" type="button" id="meOld">Use another ID</button><button class="btn quiet" type="button" id="meOut">Log out</button>' + (m.boss ? '' : '<button class="btn quiet" type="button" id="meDel">Delete my ID</button>') + '</div>'
      : '<p class="sub" id="meWhy">' + (NET.young() ? 'Your game is saved on this phone.' : 'With an ID our server keeps your game safe, and you can add friends and duel them.' + (Object.keys(FOUND).length ? ' A new ID starts a new game.' : '')) + '</p><div class="dlg-foot">' + (NET.young() ? '' : '<button class="btn primary" type="button" id="meNew">Create my ID</button>') + '<button class="btn quiet" type="button" id="meOld">I already have an ID</button></div>') + (m && m.boss ? '<div class="me-adm"><span>For Ary and Takku</span><a class="btn quiet" href="/admin/">Admin panel' + (m.reports ? ' <em class="badge">' + m.reports + '<span class="sr"> ' + (m.reports === 1 ? 'report' : 'reports') + '</span></em>' : '') + '</a></div>' : '') + '<p class="sub me-priv"><button class="lnk" type="button" id="meRules">Our rules</button><a href="privacy.html" target="_blank" rel="noopener">Privacy</a></p>');
  onDlg('#dClose', () => dlg.close()).focus(); onDlg('#mePass', () => NET.askPass()); onDlg('#meName', NET.askRename); onDlg('#meDel', NET.askDelete); onDlg('#meOut', NET.askOut); onDlg('#meTut', tutorial); onDlg('#meRules', NET.askRules);
  const sure = fn => async () => { if (await NET.ready()) fn(); else if (dlgB.querySelector('#meWhy')) $('#meWhy').textContent = 'Online play cannot be reached right now. Please try again later. Your game is safe on this device.'; else toast('No connection right now'); }; onDlg('#meNew', sure(() => NET.askNew(false))); onDlg('#meOld', sure(() => NET.askOld())); dlg.scrollTop = 0;
}

/* ---------- the café: up to five characters earn Kaudi by the hour, also while the game is closed, until the till is full ---------- */
const TILL_MS = RU.TILL, CH = Object.fromEntries(CHARS.map(c => [c.id, c])), wageOf = id => (id ? CFG.wage[CH[id].r] : 0);
const PALS = SUP.friends, palOf = id => PALS.find(p => p.ids.includes(id)), signOf = p => (p.love ? LOVE_SIGN : PAL_SIGN), pairName = p => (p.love ? 'In love' : 'Best friends'), friendOf = RU.palOf, cents = n => Math.round(n * 100) / 100;
const payOf = (id, jobs) => cents(wageOf(id) * (id && jobs.includes(friendOf(id)) ? 1 + CFG.friendBonus : 1)), payTeam = jobs => cents(jobs.reduce((a, id) => a + payOf(id, jobs), 0));
const teamWage = () => payTeam(C.jobs);
function bestTeam(found, known) {                      // the five who earn most together. known: pairs the player has found, the others stay a secret
  const L = CHARS.filter(c => found[c.id]).sort((a, b) => RI[b.r] - RI[a.r]).map(c => c.id), P2 = PALS.filter(p => known.includes(p.id) && p.ids.every(id => found[id])); let top = null, pay = -1;
  for (let m = 0; m < 1 << P2.length; m++) {          // try every mix of pairs, and fill the other places with the best earners
    const must = P2.filter((_, i) => m >> i & 1).flatMap(p => p.ids); if (must.length > JOBS.length) continue;
    const t = must.concat(L.filter(id => !must.includes(id)).slice(0, JOBS.length - must.length)), jobs = JOBS.map((_, i) => t[i] || null), w = payTeam(jobs); if (w > pay) { pay = w; top = jobs; }
  }
  return top;
}
function metFriends() {                               // a pair that works together for the first time, or nothing
  return PALS.find(q => !X.friends.includes(q.id) && q.ids.every(id => C.jobs.includes(id))) || null;
}
function setJob(i, id) {                              // someone already working swaps places
  adoptPending(false); const l = C.jobs.slice(), j = id ? l.indexOf(id) : -1; if (j >= 0) l[j] = l[i]; l[i] = id; act({ a: 'jobs', l }); renderCafe(true);
}
function collect() {
  const r = act({ a: 'coll' }); if (!r.ok) return; afterChange(); AU.unlock(); AU.ding(); AU.good(); buzz([15, 25, 15]); if (ROOM) ROOM.cheer(); toast('+' + num(r.n) + ' Kaudi from the café');
}
const newsTxt = r => (r.job ? [CH[r.job].name + ' got a job in your café'] : []).concat(r.news.map(n => (n.week ? 'Played ' + CFG.weekDays + ' days this week: +' + gemTxt(CFG.weekGems, CFG.weekHearts) : n.mission ? 'Daily task done: +' + n.mission.kaudi + ' Kaudi' : n.all ? 'All daily tasks done: +' + crumbTxt(CFG.missionBonusCrumbs) : 'All ' + RAR[RI[n.page]].name + ' characters found: +' + CFG.pageGems + ' Gems')));          // what else happened, in words

let clkSig = '', clkLast = 0;
function renderNest() {
  const busy = !idleNow(), on = S.nest && S.st !== 'empty', sig = P.nest.length + '|' + busy + '|' + on, el = $('#nest'); if (el.dataset.sig === sig) return; el.dataset.sig = sig;
  el.innerHTML = Array.from({ length: NEST }, (_, i) => i < P.nest.length ? '<button type="button" class="nest-egg" aria-label="Nest egg ' + (i + 1) + '" aria-pressed="' + (on && i === 0) + '"' + (busy ? ' disabled' : '') + '>' + eggSvg('plain') + '</button>' : '<span class="nest-egg none" aria-label="Empty place">' + eggSvg('plain') + '</span>').join('');
}
function renderClock(force) {
  const t = nowMs(), li = lockInfo(t), opened = openedToday(t), full = !P.nextAt, left = full ? 0 : P.nextAt - t;
  const txt = full ? 'Nest is full' : fmt(left), pct = full ? 100 : Math.round(clamp01(1 - left / WARM_MS) * 100);
  if (S.st === 'wait' && li) { const lbl = waitLabel(); if (actBtn.textContent !== lbl) actBtn.textContent = lbl; }
  if (S.st === 'empty') $('#emptySub').textContent = 'Next egg in ' + txt + '. Win a game to warm it faster.';
  const sig = [txt, pct, opened, P.nest.length].join('|'); if (!force && sig === clkSig) return; clkSig = sig;
  const pill = $('#clkPill'); pill.textContent = P.nest.length + ' of ' + NEST; pill.className = 'pill ' + (P.nest.length ? 'ready' : 'none');
  $('#clkTime').textContent = txt; $('#clkWhy').textContent = full ? 'Open an egg to make room for the next one.' : 'until the next egg. A new one arrives every ' + CFG.nestHours + ' hours, even while you are away.';
  const bar = $('#clkBar'); bar.hidden = full; bar.style.setProperty('--w', pct + '%');
  const days = $('#clkDays'); if (!days.children.length) for (let i = 0; i < DAY_CAP; i++) days.appendChild(document.createElement('i'));
  [...days.children].forEach((el, i) => el.classList.toggle('on', i < opened)); $('#clkDaysTxt').textContent = opened + ' of ' + DAY_CAP; renderNest();
}
function clockTick(ms) {                              // four times a second: let eggs arrive and keep the numbers fresh
  if (!STORE.booted || ms - clkLast < 250) return; clkLast = ms;
  if (STORE.pending && idleNow()) adoptPending(true);
  if (RU.arrive(D, nowMs()) && S.st === 'empty') { AU.ding(); startNext(); }
  if (P.z !== RU.zone() && !STORE.pending) act({ a: 'tz', z: RU.zone() });          // the player lives somewhere else now, days change at midnight there
  const li = S.preview ? null : lockInfo(nowMs(), S.rar);
  if (S.st === 'wait') { if (!li) unlockEgg(); }
  else if (S.st === 'foil' && S.peelT === 0 && li) loadEgg(S.rar, false, S.nest);      // an untouched egg waits once the daily limit is reached
  renderClock(false); renderPlay(false); renderToday(false); renderCafe(false); WHEEL.paint(false); if (document.body.dataset.tab === 'cafe') renderGuest(false);
  if (cafeOn() && !guideOn() && !dlg.open && !asking) { const f = metFriends(); if (f) showFriends(f); }
  renderMe(); if (X.seen < myLevel() && idleNow() && !guideOn() && !dlg.open && !stopGame && !asking) levelUpShow();
}
function commitEgg() {                                // the egg is used up the moment the character appears. Gives who it is and what came of it, or nothing when it cannot be opened now
  adoptPending(false); const tour = guideOn(), r = S.nest && P.nest[0] !== S.rar ? null : act(S.nest ? { a: 'open', n: 1 } : { a: 'open', r: S.rar });
  if (!r || !r.ok) { startNext(); toast(r && lockInfo(nowMs(), S.rar) ? 'This egg cannot be opened right now. It waits for you.' : 'This egg was opened on another device'); return null; }
  if (tour) r.job = null; S.news = SHOW ? [] : newsTxt(r); renderPurse(); renderToday(true); renderFound(); updateTray(); renderClock(true); renderPlay(true); renderShop(); return r;
}

/* ---------- saved progress: always on this device, at once. With an ID the server keeps the real game: it hears what was done and does it again by the same rules. Its answer is the game from then on.
   Every window of this page writes down what was done in it, in a list of its own (STORE.todo), so two windows never get in each other's way. What is on the screen is always the last save of the server, and on top of it everything it has not heard of, from all windows, in the order it was done. So every window shows the same ---------- */
const SAVE_KEY = 'supeggs.save.v1', SOUND_KEY = 'supeggs.sound';
const lsGet = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } };
const newLog = (phone = RU.code(3), used = {}) => { let log; do log = phone.slice(0, 3) + RU.code(3); while (log in used); return { log, at: 0, acts: [] }; };          // the first three letters of its name stay the same on this phone, see LOGS in api/index.py
const noLists = () => ({ todo: newLog(), more: [], done: {} }), DONE = 300;
const STORE = Object.assign({ uid: null, rev: 0, booted: false, lsOk: true, failed: false, pending: null, old: null, base: null, raw: '', less: false }, noLists());      // base: the server's save this game is built on, rev: its number. pending: a newer one that waits for a quiet moment. old: the last save from before version 37. todo: at things were heard by the server, acts it has not. more: the same from other windows and from the last visit, until the server has heard everything. done: how much of each list of this phone it has heard, for the last DONE lists. The server itself forgets them much sooner, and a window that slept for long may still have something of an old one. raw: the save on this phone as this window wrote or read it last, less: something is missing in it
const lists = () => [STORE.todo, ...STORE.more], endOf = T => T.at + T.acts.length, newest = () => STORE.pending || STORE.base, asText = JSON.stringify, heardOf = (s, log) => Math.max(s.logs[log] || 0, STORE.done[log] || 0);
const listsOf = d => [d.todo].concat(d.more).filter(T => T && typeof T.log === 'string' && Number.isInteger(T.at) && Array.isArray(T.acts));          // the lists in a save on this phone
const baseOf = d => (RU.whole(d.base) ? d.base : Object.assign(Object.fromEntries(['v', 'rev', ...RU.PARTS].map(k => [k, d[k]])), { has: Object.fromEntries(listsOf(d).map(T => [T.log, endOf(T)])) }));          // the server's save in it. Before version 41 there was only the game as it stood. Then this goes on from there, and has says how much of which list is in it already
let SHOW = null;                                      // the real game of this player, while a pretend one takes its place for the tutorial (startShow). As long as it rests here nothing is saved, told to the server or taken from it
const NOT = { ok: false, news: [], xp: 0 }, BIG = ['open', 'gift', 'spin', 'buy', 'piece', 'make', 'up', 'net', 'guest'];          // BIG: the server hears of these within two minutes, of the rest a little later
const low = () => { const q = D.q; return q.n.length < 3 || q.h.length < 4 || (q.w || []).length < 2 || Object.values(q.in).some(L => L.length < 2); };          // little luck is left that was decided ahead, and only the server has more
function act(a) {                                     // the only way to change the game. a: see DO in rules.js. Gives { ok, ... }, and when it is not ok nothing has changed
  if (!STORE.booted) return NOT; adoptPending(false); const t = nowMs(), r = RU.run(D, a, t); if (!r.ok) return r; if (SHOW) { RU.fill(D); return r; }
  if (STORE.uid) { STORE.todo.acts.push(Object.assign({}, a, { t })); NET.soon(BIG.includes(a.a), low()); } else { STORE.rev++; RU.fill(D); }
  saveProgress(); return r;
}
const docNow = () => Object.assign({}, D, { rev: STORE.rev, uid: STORE.uid, off: clockOffset, savedAt: Date.now() }, STORE.uid ? { todo: STORE.todo, more: STORE.more, done: STORE.done, base: newest() } : {});
function saveProgress() { if (SHOW || NET.moved()) return; const raw = JSON.stringify(docNow()); STORE.lsOk = lsSet(SAVE_KEY, raw); if (STORE.lsOk) STORE.raw = raw; STORE.less = false; renderSaveNote(); }          // moved: another window has logged in or out, so the game on this phone is not the one of this window any more. It starts again in a moment
function put(s) { const n = JSON.parse(JSON.stringify(s)); RU.hearts(n); RU.PARTS.forEach(k => { const o = D[k]; Object.keys(o).forEach(i => delete o[i]); Object.assign(o, n[k]); }); }
const same = (a, b) => a === b || !!a && !!b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => same(a[k], b[k]));
const shown = d => [d.inv, d.w, Object.assign({}, d.x, { wAt: 0, dAt: 0, nets: 0, got: 0 }), d.c.jobs, d.c.sum, d.found, d.p.nest, d.p.nextAt, d.p.day, d.p.opened];          // the parts a player can see
function heard(s) {                                   // what is in this save of the server does not have to be told again, and what the server had heard before that
  lists().forEach(T => { const n = heardOf(s, T.log) - T.at; if (n > 0) { T.acts.splice(0, n); T.at += n; } if (T.at) { delete STORE.done[T.log]; STORE.done[T.log] = T.at; } }); Object.keys(STORE.done).slice(0, -DONE).forEach(k => delete STORE.done[k]);
  for (let i = STORE.more.length; i--;) if (!STORE.more[i].acts.length) STORE.more.splice(i, 1);
}
function inOrder(has = {}) {                          // everything the server has not heard of, from all windows, in the order it was done: [its list, the thing]. has: how much of which list to leave out
  const L = lists().map(T => ({ T, i: Math.max(0, (has[T.log] || 0) - T.at) })), out = [];
  for (;;) { let x = null; L.forEach(y => { const a = y.T.acts[y.i], b = x && x.T.acts[x.i]; if (a && (!b || a.t < b.t || a.t === b.t && y.T.log < x.T.log)) x = y; }); if (!x) return out; out.push([x.T, x.T.acts[x.i++]]); }
}
function nextUp(most) {                               // what the server has to hear next, or null: the oldest thing, and what comes right after it in the same list
  elsewhere(); const W = inOrder(), T = W.length ? W[0][0] : null; let n = 0; while (n < most && n < W.length && W[n][0] === T) n++; return T && { T, log: T.log, at: T.at, acts: T.acts.slice(0, n) };
}
function remote(s, sure) {                            // a save from the server. sure: nothing newer can be on its way, so it counts even if this device claims to be further
  if (!RU.whole(s)) return; elsewhere(); if (s.rev < STORE.rev) { if (!sure) return; STORE.rev = s.rev; } heard(s); if (STORE.pending && STORE.pending.rev > s.rev) return; STORE.pending = s; if (STORE.booted && idleNow()) adoptPending(true);
}
function adoptPending(refresh) {                      // takes the save that is waiting, and does on top of it what the server has not heard of yet. When both agree nobody notices
  if (SHOW) return false; elsewhere(); const s = STORE.pending; STORE.pending = null; if (!s || s.rev < STORE.rev) return false; const was = JSON.parse(JSON.stringify(D)); put(s); STORE.rev = s.rev;
  if (STORE.uid) { STORE.base = s; heard(s); inOrder(s.has).forEach(([, a]) => RU.run(D, a, a.t)); } RU.arrive(D, nowMs()); saveProgress(); if (same(shown(was), shown(D))) return false; if (refresh) { refreshAll(); renderMe(); } return true;
}
function takeSave(s) { SHOW = null; Object.assign(STORE, { pending: null, old: null, base: s, rev: s.rev }, noLists()); put(s); RU.arrive(D, nowMs()); saveProgress(); refreshAll(); renderMe(); if (!guideOn()) setTab('cafe'); }      // the game of an ID that was just made, or came to this device
function alone() { Object.assign(STORE, { uid: null, pending: null, failed: false, base: null }, noLists()); RU.fill(D); if (STORE.booted) saveProgress(); }      // no ID any more: this device goes on by itself
function setClock(server) { const n = server - Date.now(); if (Math.abs(n - clockOffset) > 1500) clockOffset = Math.abs(n) > 1500 ? n : 0; }
function renderSaveNote() {
  const el = $('#saveNote'); if (!el) return;
  el.textContent = !STORE.lsOk ? 'This browser is blocking saving, so what you do without internet is lost when you close the page.' : !STORE.uid ? 'Your game is saved on this device only. With an ID you can play it on any phone and with friends.'
    : STORE.failed ? 'No connection to our server right now. Play on, everything is kept on this device and counted when the connection is back.' : 'Your game is saved with your ID. Your ID name and password bring it back on any phone.';
}
async function bootProgress() {                       // ready once a game is in place: from this device at once, from the server, or a new one
  try { localStorage.setItem('supeggs.probe', '1'); localStorage.removeItem('supeggs.probe'); } catch (_) { STORE.lsOk = false; }
  let d = null; try { d = JSON.parse(lsGet(SAVE_KEY)); } catch (_) {} if (d && !NET.me() && NET.left(d.uid)) d = null;          // left: another window saved the game once more after this ID had logged out here
  const good = RU.whole(d), old = !good && d && d.v === 1 && Number.isInteger(d.rev) && d.inv && typeof d.inv === 'object' ? d : null, m = NET.me();
  if (good && Number.isFinite(d.off)) clockOffset = d.off;
  if (m) {
    STORE.uid = m.id;
    if (good && d.uid === m.id) {                      // what the last visit left behind goes to the lists of other windows, because one of them may still be open
      const s = baseOf(d), L = listsOf(d); Object.assign(STORE, { base: s, pending: s, rev: s.rev, todo: newLog(L.length ? L[0].log : undefined, Object.assign({}, s.logs, d.done, ...L.map(T => ({ [T.log]: 1 })))), booted: true }); adoptPending(false); NET.look(true).catch(() => {}); return;
    }
    if (old && (!old.uid || old.uid === m.id)) STORE.old = old;
    const note = setTimeout(() => { $('#loading').textContent = 'Waiting for the internet. Your game is safe.'; }, 5000);
    while (STORE.uid && !STORE.pending) { await NET.look(true).catch(() => {}); if (STORE.uid && !STORE.pending) await wait(4000); }          // the first time with this version, or an empty phone: only the server has the game
    clearTimeout(note); if (STORE.uid) { STORE.old = null; STORE.booted = true; adoptPending(false); return; }
  }
  if (good) { put(d); STORE.rev = d.rev; } else if (old) { put(RU.takeOver(old, nowMs())); STORE.rev = old.rev; } else put(RU.newGame(nowMs()));
  RU.fill(D); STORE.booted = true; saveProgress();
}
function elsewhere(raw = lsGet(SAVE_KEY)) {           // has another window of this page gone on with the game? This one looks before it saves anything, so nothing gets lost that only one of them knows of. raw: a save of any window
  if (SHOW || !STORE.booted || !raw || raw === STORE.raw) return; STORE.raw = raw; let d = null; try { d = JSON.parse(raw); } catch (_) {} if (!RU.whole(d) || (d.uid || null) !== STORE.uid) return;
  if (!STORE.uid) { if (d.rev > STORE.rev && !(STORE.pending && STORE.pending.rev > d.rev)) STORE.pending = d; return; }
  if (Number.isFinite(d.off)) clockOffset = d.off; const s = baseOf(d), L = listsOf(d), ends = {}; L.forEach(O => { ends[O.log] = endOf(O); }); Object.entries(d.done || {}).concat(L.map(O => [O.log, O.at])).forEach(([k, n]) => { if (Number.isInteger(n) && n > (STORE.done[k] || 0)) STORE.done[k] = n; }); if (!newest() || s.rev > newest().rev) STORE.pending = s;          // off: one clock for all windows, or their things would not be in the right order
  const news = L.filter(takeIn).length > 0; heard(newest()); if (news && !STORE.pending) STORE.pending = STORE.base; STORE.less = lists().some(T => T.acts.length && !(ends[T.log] >= endOf(T)));
}
function takeIn(O) {                                  // O: a list as another window knows it. This one takes over what it did not know of, and says if there was anything. A list only grows at its end, and at its front only goes away what the server has heard, so the two always fit together
  if (!O.acts.length || endOf(O) <= heardOf(newest(), O.log)) return false; const T = lists().find(T => T.log === O.log); if (!T) { STORE.more.push({ log: O.log, at: O.at, acts: O.acts }); return true; }
  const at = Math.max(T.at, O.at), a = T.acts.slice(at - T.at), b = O.acts.slice(at - O.at); let k = 0; while (k < a.length && k < b.length && asText(a[k]) === asText(b[k])) k++; Object.assign(T, { at, acts: a }); if (k === b.length) return false;
  if (T === STORE.todo) { STORE.todo = Object.assign(newLog(T.log, Object.assign({ [T.log]: 1 }, STORE.done, newest().logs)), { acts: a.slice(k) }); STORE.more.push(T); } T.acts = b; return true;          // a window with version 40 went on with my list. Then it is theirs from now on, and I begin a new one
}
const others = raw => { elsewhere(raw); elsewhere(); if (STORE.pending && idleNow()) adoptPending(true); if (STORE.less) saveProgress(); };          // less: two windows saved in the same moment, and the other one did not know yet what was done here
window.addEventListener('storage', e => { if (e.key === SAVE_KEY) others(e.newValue); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) others(); });          // whoever comes back looks too, because a window that slept may never hear of it
/* ---------- ceremony state ---------- */
const RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const S = { st: 'foil', nest: false, step: 0, rar: 'common', preview: false, peel: 0, peelT: 0, hits: 0, nb: 1, spots: [], lock: false, next: null, calm: 0, knocks: 0, t: 0, shake: 0, sq: 0, sqv: 0, kick: 0, crk: 0, yaw: 0, yawV: 0, cyaw: 0, cyawV: 0, drag: null, anim: null, ch: null, isNew: false,
  cardRot: 0, cardPitch: 0, cardV: 0, cardHeld: false, cardIdle: 9, cardK: 1, cardSw: 1, target: null, lastMove: 0, lockKind: null };
const eggRoot = new T.Group(); scene.add(eggRoot);
let foilG = null, choc = null, charRoot = null, cardG = null;
const hintEl = $('#hint'), actBtn = $('#actBtn'), np = $('#namepop');
const rc = new T.Raycaster(), ndc = new T.Vector2();
const HITS = { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, mythic: 6, special: 7 };      // blows with the hammer until each rarity breaks

function setHint(s) { hintEl.textContent = s || ''; }
function setGlow(v) { $('#glow').style.setProperty('--g', v); }
function setSteps() {
  const idle = S.st === 'look' || S.st === 'empty' || S.st === 'wait';
  const cur = idle ? -1 : ['foil', 'unwrap'].includes(S.st) ? 0 : ['choc', 'burst'].includes(S.st) ? 1 : 2;
  [0, 1, 2].forEach(i => { const li = $('#st' + i); li.className = i < cur ? 'done' : ''; if (i === cur) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    li.style.setProperty('--p', (i === 0 && cur === 0 ? S.peel * 100 : i === 1 && cur === 1 ? S.hits / S.nb * 100 : 0) + '%'); });
}
function syncAct() {
  const f = S.st === 'foil', w = S.st === 'wait', c = S.st === 'choc'; actBtn.hidden = !(f || w || c); actBtn.disabled = w;
  actBtn.classList.toggle('timer', w); actBtn.textContent = w ? waitLabel() : f ? 'Peel the foil' : 'Swing the hammer';
}
function clearEgg() {
  eggRoot.children.slice().forEach(ch => { eggRoot.remove(ch); ch.traverse(o => { if (o.isMesh && o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); }); });
  foilG = choc = null; CRK.list.length = CRK.shine.length = 0; noHammer();
}
function loadEgg(r, preview, nest) {               // nest: the rarity stays hidden until the foil is peeled
  nest = !!nest && !preview; stageEl.classList.toggle('night', r === 'special' && !nest); clearEgg(); const look = !!preview && !TEST, li = preview ? null : lockInfo(nowMs(), r);          // preview eggs can only be looked at unless test mode is on
  Object.assign(S, { st: look ? 'look' : li ? 'wait' : 'foil', nest, step: 0, rar: r, preview: !!preview, peel: 0, peelT: 0, hits: 0, nb: HITS[r], spots: [], lock: false, next: null, calm: 0, knocks: 0, anim: null, shake: 0, crk: 0, yaw: 0, yawV: 0 });
  $('#empty').hidden = true; if (!look) { choc = buildChoc(); eggRoot.add(choc); }
  foilG = buildFoil(nest ? 'plain' : r); eggRoot.add(foilG); poseFoil(foilG, 0);
  eggRoot.visible = true; eggRoot.scale.setScalar(1); eggRoot.position.set(0, 0, 0);
  stageEl.style.setProperty('--glow', nest ? '#FFFFFF' : RAR[RI[r]].glow); setGlow(0);
  setHint(look ? 'Just a look. Win or buy this egg to open it.' : li ? (li.kind === 'net' ? netHint : dayHint) : nest ? guideHint() || 'Drag down to peel me!' : 'Drag down to peel the foil'); setSteps(); syncAct(); updateTray();
}
function showEmpty() {
  clearEgg(); Object.assign(S, { st: 'empty', nest: false, step: 0, rar: null, preview: false, peel: 0, peelT: 0, hits: 0, nb: 1, spots: [], lock: false, next: null, anim: null });
  stageEl.classList.remove('night'); eggRoot.visible = false; $('#empty').hidden = false; setGlow(0); setHint(''); setSteps(); syncAct(); updateTray();
}

function startNext(pref) {                    // the same kind from the bag if you were opening those, then the nest, then the bag, or the empty stage
  const bag = RAR.map(k => k.id).find(k => INV[k] > 0);
  if (pref && !S.nest && INV[pref] > 0) loadEgg(pref, false); else if (P.nest.length) loadEgg(P.nest[0], false, true); else if (bag) loadEgg(bag, false); else showEmpty();
}
function refreshAll() {                       // the saved progress changed under us (another device, a reset): redraw everything from it
  renderTray(); renderFound(); renderPurse(); renderShop(); renderPlay(true); renderClock(true); renderToday(true); renderCafe(true); WHEEL.paint(true);
  if (S.preview) updateTray(); else startNext(S.rar);
  guideShow();
}
function unlockEgg() {                        // a new day started while you were looking at the egg, or the internet is back
  if (S.st !== 'wait') return; S.st = 'foil'; S.shake = 1;
  burstAt(new T.Vector3(0, 0.2, 0.6), RM ? 6 : 18, 'oct', ['#FFC93C', '#fff'], 3, 0.07, 0.9, 2, 1);
  AU.ding(); buzz([20, 30, 20]); setHint('Ready! Drag down to peel the foil'); setSteps(); syncAct(); updateTray();
}
function pokeLocked() { S.shake = Math.min(1, S.shake + 0.55); AU.tick(); buzz(8); }      // a tap on a locked egg: it wiggles and stays shut

/* ---------- foil: drag to peel, then the petals fly off ---------- */
function onDrag(dx, dy) {
  if (S.st === 'foil') {
    const spd = Math.abs(dx) + Math.abs(dy); S.peelT = Math.min(1, S.peelT + (Math.max(0, dy) + 0.4 * Math.abs(dx)) / (VH * 0.6));
    S.crk = Math.max(S.crk, Math.min(1, spd / 22)); S.shake = Math.min(1, S.shake + spd * 0.01); if (Math.abs(dx) > Math.abs(dy)) S.yawV += dx * 0.02;
    if (S.peelT > 0.45 && !S.nest) setHint('Keep going'); updateTray();
  } else if (S.st === 'choc' || S.st === 'look' || S.st === 'wait') S.yawV += dx * 0.02;
  else if (S.st === 'reveal') dragReveal(dx, dy);
}
function pushPeel(a) { S.peelT = Math.min(1, S.peelT + a); S.crk = 1; S.shake = Math.min(1, S.shake + 0.4); AU.tick(); buzz(8); updateTray(); }
const shiftAt = i => 0.07 + 0.06 * i;      // how far the foil is peeled when it turns into rarity i
function stepFoil() {                         // climbs one rarity at a time and stops at the real one, so every change is good news
  while (S.nest && S.step <= RI[S.rar] && S.peel >= shiftAt(S.step)) {
    const i = S.step++, R = RAR[i]; wrapFoil(foilG, R.id); stageEl.style.setProperty('--glow', R.glow); setGlow(0.25 + i * 0.1); setHint(R.name + (i ? '!' : ''));
    AU.note(392 * Math.pow(2, i / 6)); buzz(10 + i * 6); S.shake = Math.min(1, 0.3 + i * 0.12); if (R.id === 'special') stageEl.classList.add('night');
    if (i) burstAt(new T.Vector3(0, 0.3, 0.7), Math.round((RM ? 3 : 7) + i * (RM ? 1 : 5)), 'oct', [R.glow, '#fff', R.hex], 2.6 + i * 0.35, 0.07, 0.8, 3, 1);
  }
}
function finishPeel() {
  S.st = 'unwrap'; S.anim = { k: 'fly', t: 0 }; AU.crinkle(0); AU.rip(); buzz(30); foilG.userData.mat.transparent = true;
  const p = new T.Vector3(); burstAt(p.set(0, 0.2, 0.6), RM ? 8 : 26, 'tet', [FOILS[S.rar].a, FOILS[S.rar].b, '#fff', '#FFC93C'], 3.2, 0.08, 1.1, 5, 1.2);
  setHint(S.nest ? RAR[RI[S.rar]].name + ' egg' : ''); setSteps(); syncAct();
}
function stepFly(dt) {
  const a = S.anim; a.t += dt; const k = clamp01(a.t / 0.75), d = foilG.userData;
  d.petals.forEach(p => { p.position.x += p.userData.vx * 2.2 * dt; p.position.z += p.userData.vz * 2.2 * dt; p.position.y -= 2.4 * dt * (0.4 + k); });
  d.mat.opacity = 1 - k; foilG.visible = k < 1;
  if (k >= 1) { eggRoot.remove(foilG); foilG.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); foilG = null; S.anim = null; S.st = 'choc'; S.lock = false; setHint('Tap the egg to hit it' + (S.nb > 1 ? ' (1 of ' + S.nb + ')' : '')); setSteps(); syncAct(); updateTray(); }
}

/* ---------- chocolate: each tap is one blow with the hammer ---------- */
const HM = { ham: null, star: null, on: 0, side: 1, p: new T.Vector3(), q: new T.Quaternion(), a: 1.35, v: 0, bang: 0, nod: 0 };      // on: 0 away, 1 here. p: where the hand is, q: how the swing lies, a: how far it is raised, v: how fast that changes. bang: how long the star where it lands still shines
function noHammer() { HM.on = HM.bang = 0; if (HM.ham) HM.ham.g.visible = HM.star.visible = false; }
function readyHammer() {           // built and compiled in a quiet moment after the start, so neither the start nor the first blow has to wait for it
  if (HM.ham) return; HM.ham = buildHammer(); HM.star = new T.Group(); [[INKC, 0.8], ['#FFC93C', 0.68], ['#FFFFFF', 0.4]].forEach(([c, r], i) => { const m = new T.Mesh(starGeo(9, r, r * 0.55), pmat(c)); m.position.z = i * 0.012; HM.star.add(m); });
  const tri = new T.BufferGeometry(), a = new T.Float32BufferAttribute(new Array(9).fill(0), 3); ['position', 'normal', 'color'].forEach(k => tri.setAttribute(k, a)); const warm = [CRK.ink, CRK.rim, CRK.light, SHARD].map(m => new T.Mesh(tri, m)).concat(shine('#fff', 1), shine('#fff', 1, true));
  scene.add(HM.ham.g, HM.star, ...warm); renderer.compile(scene, cam); scene.remove(...warm); tri.dispose(); HM.ham.g.visible = HM.star.visible = false;
}
const spotAt = p => { const [u, v] = uvOf(p); return { p, n: new T.Vector3().fromArray(eggN(u, v)) }; };
function frontSpot() {             // a spot facing the camera, as far as possible from the earlier blows
  eggRoot.updateMatrixWorld(true); let best = null, bd = -1, found = 0;
  for (let i = 0; i < 160 && found < 16; i++) {
    const s = spotAt(new T.Vector3().fromArray(eggP(Math.random(), 0.22 + Math.random() * 0.4))); if (cv1.copy(s.n).transformDirection(choc.matrixWorld).z < 0.72) continue; found++;
    const md = S.spots.reduce((m, q) => Math.min(m, q.distanceTo(s.p)), 9); if (md > bd) { bd = md; best = s; }
  }
  return best || spotAt(new T.Vector3().fromArray(eggP(0.25, 0.4)));
}
const rest = { p: new T.Vector3(), q: new T.Quaternion(), a: 1.35 }, aim = { p: new T.Vector3(), q: new T.Quaternion(), up: new T.Vector3(), uq: new T.Quaternion() }, aimV = [0, 1, 2, 3, 4].map(() => new T.Vector3()), aimM = new T.Matrix4();
function restPose() {              // beside the egg, raised and ready
  rest.p.set(HM.side * Math.min(camD * TAN * cam.aspect - 0.42, 1.55), 0.02 + Math.sin(S.t * 2.1 + 1) * 0.035, 0.3); rest.q.setFromAxisAngle(Yax, HM.side > 0 ? 0 : Math.PI);
}
function aimAt(spot, side, top) {  // where the hand has to be so that the head lands flat on this spot: from above and a little from the front, so you can see it
  const [c, n, x, y, z] = aimV; eggRoot.updateMatrixWorld(true); choc.localToWorld(c.copy(spot.p)); n.copy(spot.n).transformDirection(choc.matrixWorld);
  y.set(n.x * 0.3 + side * 0.1, n.y * 0.6 + 0.62 + Math.min(0, n.y) * 0.3, n.z * 0.6 + 0.25).normalize(); x.set(side, -0.1, 0.25); x.addScaledVector(y, -x.dot(y)).normalize(); z.crossVectors(x, y);
  aim.q.setFromRotationMatrix(aimM.makeBasis(x, y, z)); aim.p.copy(c).addScaledVector(y, HEAD / 2).addScaledVector(x, ARM);
  aim.uq.copy(aim.q).slerp(rest.q, 0.6); aim.up.set(aim.p.x - side * 0.42, Math.max(0.3, Math.min(aim.p.y + 0.3, 0.72)), aim.p.z);          // before the blow it stands almost upright, higher and closer to the egg
  x.set(-Math.cos(top), Math.sin(top), 0).multiplyScalar(ARM).applyQuaternion(aim.uq).add(aim.up); aim.up.x -= side * Math.max(0, side * x.x - ((camD - x.z) * TAN * cam.aspect - 0.55));          // x: where the raised head is. It has to stay in the picture
}
const aimUp = u => cv1.copy(aim.p).lerp(aim.up, u);      // u: 1 raised, 0 on the egg
function startHit(cx, cy) {
  if (S.st !== 'choc') return; AU.unlock(); if (S.lock) { if (!S.anim.last) S.next = [cx, cy]; return; }          // a quick second tap waits for its turn
  let spot = null;
  if (cx != null) { const r = canvas.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); rc.setFromCamera(ndc, cam); eggRoot.updateMatrixWorld(true); const h = rc.intersectObject(choc, false)[0]; if (h) spot = spotAt(choc.worldToLocal(h.point.clone())); }
  if (!spot) spot = frontSpot();                             // the button, or a tap beside the egg
  const nx = cv1.copy(spot.n).transformDirection(choc.matrixWorld).x, was = HM.side, last = S.hits + 1 >= S.nb; HM.side = nx > 0.3 ? 1 : nx < -0.3 ? -1 : was; restPose();
  S.lock = true; S.next = null; S.spots.push(spot.p.clone()); S.sqv -= last ? 1.5 : 0.8;          // the egg stretches up, it knows what is coming
  S.anim = { k: 'hit', t: 0, did: 0, hold: 0, last, spot, up: last ? 0.3 : HM.side === was ? 0.13 : 0.2, top: last ? 1.7 : 1.35, swap: HM.side !== was, seed: Math.random() * 6, p: HM.p.clone(), q: HM.q.clone(), a: HM.a };
}
const CHOC = ['#5A2E1A', '#7B4528', '#9A5E36', '#3E1F10'], HIT_WORDS = ['Bonk!', 'Crack!', 'Bam!', 'Whack!', 'Krrk!'], DOWN = 0.085;      // DOWN: seconds from the top of the swing to the egg
function hitWord(s, big, wp) {     // a comic word next to the hammer, one at a time
  stageEl.querySelectorAll('.hit-word').forEach(e => e.remove()); const e = document.createElement('b'), p = wp.clone().project(cam); e.className = 'hit-word' + (big ? ' big' : ''); e.textContent = s; e.setAttribute('aria-hidden', 'true'); e.style.left = Math.max(22, Math.min(78, 50 + p.x * 50 - HM.side * 14)) + '%'; e.style.top = Math.max(24, 50 - p.y * 50) + '%'; e.style.setProperty('--r', (Math.random() * 16 - 8).toFixed(1) + 'deg'); stageEl.append(e); setTimeout(() => e.remove(), 800);
}
function stepHit(dt) {
  const a = S.anim; if (a.did < 2 || a.hold > 0) aimAt(a.spot, HM.side, a.top); if (a.hold > 0) { a.hold -= dt; HM.p.copy(aim.p); HM.q.copy(aim.q); return; } a.t += dt; const t = a.t;      // hold: everything stops for a blink when the hammer lands
  if (t < a.up) { const k = easeIO(t / a.up); HM.p.lerpVectors(a.p, aimUp(1), k); if (a.swap) HM.p.z += Math.sin(k * Math.PI) * 0.9; HM.q.copy(a.q).slerp(aim.uq, k); HM.a = a.a + (a.top - a.a) * k; HM.v = 0; return; }      // up it goes, and round to the other side if it has to
  if (a.did === 0) { a.did = 1; AU.swing(a.last); }
  if (t < a.up + DOWN) { const k = (t - a.up) / DOWN, u = 1 - k * k * k; HM.p.copy(aimUp(u)); HM.q.copy(aim.q).slerp(aim.uq, u); HM.a = a.top * u; return; }
  if (a.did === 1) { a.did = 2; blow(a); return; }
  if (a.last) { S.st = 'burst'; S.anim = { k: 'burst', t: 0, spot: a.spot, bits: null }; S.lock = false; setHint(''); setSteps(); syncAct(); return; }
  if (t > a.up + DOWN + 0.12) { const n = S.next; S.anim = null; S.lock = false; S.calm = 0; setHint(S.hits === S.nb - 1 ? 'Something moved! One more!' : 'Again! (' + (S.hits + 1) + ' of ' + S.nb + ')'); if (n) startHit(n[0], n[1]); }
}
function blow(a) {                 // the hammer lands: a dent, cracks that run off, chips, and the egg ducks
  const k = (S.hits + 1) / S.nb, R = RAR[RI[S.rar]]; HM.a = 0; HM.v = a.last ? 17 : 12; HM.bang = 0.13; a.hold = RM ? 0 : a.last ? 0.1 : 0.05;
  AU.bonk(k); buzz(a.last ? [45, 25, 70] : 26); S.shake = 1; S.sqv += a.last ? 7.5 : 5.4; S.kick = HM.side * (a.last ? 0.2 : 0.12);
  carve(choc, a.spot.p, a.spot.n, 0.38 + Math.random() * 0.06, 0.13, a.seed); crackAt(a.spot, k); layCracks();
  const wp = choc.localToWorld(a.spot.p.clone()); HM.spot = a.spot; wp.z += 0.1; burstAt(wp, RM ? 6 : a.last ? 30 : 18, 'box', CHOC, 2.7, 0.08, 1.0, 7, 1.0); if (!RM) burstAt(wp, 6, 'tet', CHOC, 1.8, 0.16, 0.6, 5, 0.8);
  burstAt(wp, RM ? 3 : 6 + Math.round(k * 12), 'oct', [R.glow, '#fff', '#FFC93C'], 2.6, 0.06, 0.8, 3, 0.8); hitWord(a.last ? 'SMASH!' : HIT_WORDS[S.hits % HIT_WORDS.length], a.last, wp); S.hits++; setGlow(Math.min(0.9, k * 0.9)); setSteps();
}
function stepHammer(dt) {          // between two blows it swings back to its place and waits there
  const here = S.st === 'choc', a = S.anim, busy = a && a.k === 'hit' && (a.did < 2 || a.hold > 0); if (!here && HM.on <= 0) return;
  restPose(); if (HM.on <= 0) { readyHammer(); HM.p.copy(rest.p); HM.q.copy(rest.q); HM.a = rest.a - 0.9; HM.v = 0; HM.nod = 0; HM.ham.bands.forEach(b => { b.material = toon(FOILS[S.rar].t || FOILS[S.rar].b); }); }
  HM.on = here ? Math.min(1, HM.on + dt / 0.3) : HM.on - dt / 0.22;
  if (busy) HM.nod = 0; else {
    HM.nod += dt; const n = HM.nod % 2.6, inv = here && !RM && HM.nod > 1.6 && n < 0.5 ? Math.sin(n / 0.5 * Math.PI * 2) * 0.16 : 0, to = here ? rest.a + inv : 2.2, e = 1 - Math.exp(-dt * 11);          // now and then it waves at the egg: tap me
    HM.p.lerp(rest.p, e); HM.q.slerp(rest.q, e); const h = dt / 2; for (let i = 0; i < 2; i++) { HM.v += (-150 * (HM.a - to) - 15 * HM.v) * h; HM.a += HM.v * h; }
  }
  const g = HM.ham.g; g.visible = HM.on > 0; g.position.copy(HM.p); g.quaternion.copy(HM.q); HM.ham.arm.rotation.z = -HM.a; g.scale.setScalar(Math.max(0.01, here ? backOut(HM.on) : HM.on));
}
function stepBang(dt) {            // the star where the hammer lands, there for a blink
  if (HM.bang <= 0) return;
  HM.bang -= dt; const g = HM.star, k = 1 - clamp01(HM.bang / 0.13); g.visible = HM.bang > 0; if (choc) choc.localToWorld(g.position.copy(HM.spot.p)); g.position.addScaledVector(cv1.copy(cam.position).sub(g.position).normalize(), 0.3); g.quaternion.copy(cam.quaternion); g.rotateZ(S.hits * 1.3); g.scale.setScalar(0.65 + 0.5 * Math.sqrt(k));
}
function stepBurst(dt) {           // light breaks out of every crack, then the shell flies apart and somebody is there
  const a = S.anim; a.t += dt; const k = clamp01(a.t / 0.16);
  if (!a.bits) {
    const col = cGlow.set(RAR[RI[S.rar]].glow).lerp(cWhite, 0.6).getHex(); a.bits = shatter(a.spot.p); a.bits.forEach(b => eggRoot.add(b.m)); a.marks = new T.Group(); choc.children.slice(1).forEach(m => a.marks.add(m)); choc.visible = false;          // the cracks stay on the pieces until they fly
    a.core = new T.Mesh(G.s, new T.MeshBasicMaterial({ color: col })); a.core.scale.set(0.66, 0.98, 0.66); a.light = shine(col, 2.4); a.light.add(shine('#fff', 0.6)); a.light.visible = false; eggRoot.add(a.marks, a.core, a.light);
  }
  if (!a.gone) { const f = 1.01 + 0.06 * k; a.bits.forEach(b => b.m.position.copy(b.c).multiplyScalar(f)); a.marks.scale.setScalar(f + 0.004); S.shake = 1; setGlow(0.9 + k * 0.1); }
  if (!a.gone && k >= 1) {
    a.gone = true; a.marks.visible = a.core.visible = false; a.light.visible = true; AU.smash(); buzz([20, 20, 40]); const at = new T.Vector3(); let left = a.bits.length; const end = () => { if (!--left) a.bits.forEach(b => b.g.dispose()); };          // they share their points, so they are thrown away together
    a.bits.forEach(b => { scene.attach(b.m); const v = b.m.getWorldPosition(at).clone().normalize().multiplyScalar(RM ? 1.2 : 3.4 + Math.random() * 2.2); if (v.z > 0) { v.x += (v.x < 0 ? -1 : 1) * (RM ? 0.8 : 1.9); v.z *= 0.6; } v.y += RM ? 0.4 : 1.8; const r = () => (Math.random() - 0.5) * (RM ? 2 : 9); parts.push({ m: b.m, v, size: 1, ttl: 1.2 + Math.random() * 0.5, t: 0, g: 9, spin: [r(), r(), r()], end }); });
  }
  if (a.gone) { const f = clamp01((a.t - 0.16) / 0.2); a.light.scale.setScalar(2.6 + 3.4 * Math.sqrt(f)); if (f >= 1) { S.anim = null; reveal(); } }
}

/* ---------- the reveal pops up full screen: character, name for 2s, then the spinning card ---------- */
function reveal(view) {                         // view: a character from the album, nothing is opened or saved
  const got = view || S.preview ? null : commitEgg(); if (!view && !S.preview && !got) return;          // the egg is used up now, so reloading cannot roll it again
  const all = CHARS.filter(c => c.r === S.rar), c = view || (got ? CH[got.id] : all[randInt(all.length)]), ri = RI[c.r];
  S.ch = c; S.isNew = got ? got.fresh : !FOUND[c.id]; S.gotCrumbs = got ? got.crumbs : 0; S.st = 'reveal'; S.rt = 0; S.cardOn = false; S.nameOut = false;
  S.view = !!view; stageEl.classList.toggle('night', c.r === 'special'); stageEl.style.setProperty('--glow', RAR[ri].glow);
  Object.assign(S, { cardRot: 0, cardPitch: 0, cardV: RM ? 0 : 0.9, cardHeld: false, cardIdle: 9, cardK: 1, cardSw: RM ? 0 : 1, target: null });
  eggRoot.visible = false; noHammer(); $('#flash').classList.remove('on'); void $('#flash').offsetWidth; $('#flash').classList.add('on');
  const base = new T.Vector3(0, 0.3, 0); burstAt(base, RM ? 10 : 26, 'box', ['#5A2E1A', '#7B4528', '#9A5E36'], 4.2, 0.13, 1.3, 8, 1.6);
  burstAt(base, Math.round(RAR[ri].sparks * (RM ? 0.4 : 1)), 'oct', [RAR[ri].glow, '#fff', '#FFC93C', RAR[ri].hex], 5.5, 0.1, 1.5, 3, 1.2);
  charRoot = buildChar(c); charRoot.position.y = PED_TOP + 0.02; charRoot.scale.setScalar(0.01); scene.add(charRoot); S.cyaw = 0; S.cyawV = 0;
  cardG = buildCard(boost(c)); cardG.position.set(0, 0.55, -1.5); cardG.scale.setScalar(0.001); scene.add(cardG);
  stageEl.classList.add('popup'); document.body.classList.add('lock'); stageEl.setAttribute('role', 'dialog'); stageEl.setAttribute('aria-modal', 'true'); cover(true); requestAnimationFrame(fit);
  $('#npName').textContent = c.name; const p = $('#npPill'); p.textContent = RAR[ri].name; p.className = 'pill ' + c.r; np.hidden = true; np.classList.remove('out'); void np.offsetWidth; np.hidden = false;
  $('#rvName').textContent = c.name; $('#rvPill').textContent = RAR[ri].name; $('#rvPill').className = 'pill ' + c.r; $('#rvLore').textContent = c.kind + '. ' + c.lore;
  const rn = $('#rvNew'); rn.innerHTML = S.preview ? 'Test egg' : SHOW ? 'Just a show' : S.isNew ? 'New' : CRUMB + '+' + crumbTxt(S.gotCrumbs || 0); rn.classList.toggle('new', S.preview || S.isNew); rn.hidden = S.view; $('#shareBtn').hidden = !!SHOW; syncLv();
  if (window.CloseWatcher && !S.watch) try { S.watch = new CloseWatcher(); S.watch.onclose = () => { S.watch = null; closeReveal(); }; } catch (_) {}
  $('#closeBtn').hidden = false; $('#revealBar').hidden = true; setHint(''); setGlow(1); setSteps(); syncAct(); AU.pop(); AU.reveal(ri); setTimeout(() => AU.ding(), 140); buzz([30, 40, 60]); setTimeout(() => $('#closeBtn').focus({ preventScroll: true }), 60);
}
function syncLv() { const b = $('#lvBtn'), c = S.ch; b.hidden = !(S.view && c && FOUND[c.id]); $('#dressBtn').hidden = b.hidden || !isOpen('clothes'); if (!c) return; if (!b.hidden) b.innerHTML = lvOf(c.id) < LV.max ? 'Level up<span class="cost">' + CRUMB + lvCost(c) + '<span class="sr"> in crumbs</span></span>' : 'Top level'; $('#rvPill').textContent = RAR[RI[c.r]].name + (lvOf(c.id) > 1 ? ', level ' + lvOf(c.id) : ''); }
function dropModels() { if (cardG) cardG.userData.pics.forEach(t => t.dispose()); [charRoot, cardG].forEach(o => { if (o) { scene.remove(o); o.traverse(m => { if (m.isMesh && m.geometry && !Object.values(G).includes(m.geometry)) m.geometry.dispose(); }); } }); charRoot = cardG = null; }
function redress() {                                  // the character on show got a new level: same place, new outfit and card
  if (S.st !== 'reveal') return; dropModels(); charRoot = buildChar(S.ch); charRoot.position.y = PED_TOP + 0.02; scene.add(charRoot); cardG = buildCard(boost(S.ch)); cardG.position.set(0, 0.55, -1.5); cardG.scale.setScalar(0.001); scene.add(cardG); syncLv();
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
  if (charRoot.userData.orbit) charRoot.userData.orbit.rotation.y = S.t * 0.9 * mv;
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
let covered = [];                                     // what lies behind the reveal. The keyboard and screen readers cannot get there until it closes
function cover(on) {
  covered.forEach(e => { e.inert = false; }); covered = []; if (!on) return;
  for (let e = stageEl; e !== document.body; e = e.parentElement) for (const s of e.parentElement.children) if (s !== e && !s.inert && !s.matches('dialog, script, style, audio, .toast, .vc')) { s.inert = true; covered.push(s); }
}
function closeReveal() {
  if (S.st !== 'reveal') return; if (S.watch) { const w = S.watch; S.watch = null; w.onclose = null; w.destroy(); }          // watch: the back button of the phone, see reveal()
  S.cardHeld = false; S.target = null;
  dropModels();
  stageEl.classList.remove('popup'); document.body.classList.remove('lock'); stageEl.removeAttribute('role'); stageEl.removeAttribute('aria-modal'); cover(false);
  np.hidden = true; $('#revealBar').hidden = true; $('#closeBtn').hidden = true; requestAnimationFrame(fit);
  if (S.news && S.news.length) toast(S.news.join('. ')); S.news = null;
  if (S.view) { S.view = false; const k = S.back, b = $('#album [data-c="' + S.ch.id + '"]'); if (k.preview) loadEgg(k.rar, true); else startNext(k.rar); if (b) b.focus({ preventScroll: true }); return; }
  if (S.preview) loadEgg(S.rar, true); else startNext(S.rar);
  canvas.focus({ preventScroll: true }); if (guideOn()) guideShow();
}
/* ---------- the café on screen ---------- */
let ROOM = null, bubT = 0, bubId = null, guestIds = [];
const cafeOn = () => document.body.dataset.tab === 'cafe' && S.st !== 'reveal';
function roomSync() {                                 // who works, and up to three others who drop by
  if (!ROOM) { ROOM = SUP.makeCafe({ T, part, G, buildChar, INKC, RM, font: FD, look: c => lookOf(c.id) }); ROOM.fit(cam.aspect); }
  const free = CHARS.filter(c => FOUND[c.id] && !C.jobs.includes(c.id)).map(c => c.id); guestIds = guestIds.filter(id => free.includes(id));
  const v = guestHere(), room = v ? 2 : 3; guestIds.length = Math.min(guestIds.length, room);
  while (guestIds.length < Math.min(room, free.length)) { const id = free[randInt(free.length)]; if (!guestIds.includes(id)) guestIds.push(id); }
  ROOM.set(C.jobs.map(id => (id ? CH[id] : null)), guestIds.map(id => CH[id]).concat(v ? [{ id: v.id, name: v.name, mark: true }] : []), guideOn()); ROOM.decor(X.deco);
}
function stageMode() {
  const on = cafeOn(); if (stageEl.classList.contains('cafe') === on) return; stageEl.classList.toggle('cafe', on); $('#cafeHud').hidden = !on; $('#bubble').hidden = true; bubId = null;
  canvas.setAttribute('aria-label', on ? 'Your café. Tap a character to say hello.' : 'Egg. Drag down to peel the foil, tap to hit it with the hammer.'); if (on) roomSync();
}
function say3d(id, line, secs) { ROOM.hop(id); bubId = id; bubT = secs || 3.2; const b = $('#bubble'); b.innerHTML = '<b></b><span></span>'; b.firstChild.textContent = CH[id].name; b.lastChild.textContent = line || CH[id].lore; b.hidden = false; AU.pop(); buzz(12); }
function chat(id) {                                   // the usual line, a hint about a best friend, or a word to the friend who is here
  const p = palOf(id), known = p && X.friends.includes(p.id); if (p && !guideOn() && randInt(2)) say3d(id, !known ? p.hint[id] : C.jobs.includes(id) && C.jobs.includes(friendOf(id)) ? p.line[id] : ''); else say3d(id);
}
function showFriends(p, then) {                       // only now the pair counts as found
  act({ a: 'pals', id: p.id }); renderCafe(true);
  const pay = p.ids.reduce((a, id) => a + payOf(id, C.jobs), 0), was = p.ids.reduce((a, id) => a + wageOf(id), 0); dlgDone = then || null; AU.reveal(3); buzz([20, 30, 40]); if (ROOM) ROOM.cheer();
  openDlg(pairName(p), '<div class="win"><div class="du-team duo">' + p.ids.map(id => '<img alt="" src="' + shot(CH[id]) + '">').join('<b aria-hidden="true">' + signOf(p) + '</b>') + '</div><h3>' + pairName(p) + '!</h3><p><b>' + CH[p.ids[0]].name + ' and ' + CH[p.ids[1]].name + '</b><br>' + p.title + '</p><p>Together they earn ' + cents(pay) + ' Kaudi an hour instead of ' + was + '.</p><button class="btn primary" type="button" id="dClose">' + (p.love ? 'Lovely' : 'Nice') + '</button></div>');
  onDlg('#dClose', () => dlg.close()).focus();
}
function cafeTap(x, y) {
  const r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1); const h = ROOM.pick(ndc); if (!h) return;
  if (h.char && h.char.startsWith('g_')) { AU.unlock(); ROOM.hop(h.char); askGuest(); } else if (h.char) chat(h.char); else if (C.jobs[h.job]) chat(C.jobs[h.job]); else if (!guideOn()) pickWorker(h.job);
}
function stepCafe(dt) {
  ROOM.step(dt, S.t); if (!bubId) return; bubT -= dt; const p = ROOM.head(bubId), b = $('#bubble'); if (bubT <= 0 || !p) { bubId = null; b.hidden = true; return; }
  const w = stageEl.clientWidth, half = b.offsetWidth / 2 + 8; b.style.left = Math.max(half, Math.min(w - half, p.x * w)) + 'px'; b.style.top = Math.max(b.offsetHeight + 8, p.y * stageEl.clientHeight) + 'px';
}
let cafeSig = '';
function renderCafe(force) {
  const t = nowMs(), extra = Math.max(0, Math.min(t - C.at, TILL_MS - C.ms)), w = teamWage(), used = C.ms + (w ? extra : 0), n = Math.floor((C.sum + w * extra) / HOUR), full = used >= TILL_MS;
  const dot = $('#cafeDot'); dot.hidden = !(full && n > 0); if (document.body.dataset.tab !== 'cafe') return;
  const left = fmt(Math.ceil((TILL_MS - used) / 60e3) * 60e3).replace(/:00$/, ''), sig = [n, w, full, left, C.jobs.join()].join('|'); if (!force && sig === cafeSig) return;
  const jobsChanged = force || sig.split('|')[4] !== cafeSig.split('|')[4]; cafeSig = sig;
  $('#tillN').innerHTML = COIN + num(n); const pill = $('#tillPill'); pill.textContent = full ? 'Full' : num(w) + ' an hour'; pill.className = 'pill ' + (full ? 'break' : 'ready');
  $('#tillWhy').textContent = !w ? 'Open an egg, and whoever is inside starts working here.' : full ? 'The till is full. Collect it so your team can keep earning.' : 'Full in ' + left + ' (hours:minutes). Your team keeps earning while you are away.';
  $('#tillBar').style.setProperty('--w', Math.round(used / TILL_MS * 100) + '%'); const b = $('#tillBtn'); b.disabled = n < 1; b.innerHTML = n < 1 ? 'Earning Kaudi' : 'Collect&nbsp;' + money(n);
  if (!jobsChanged) return;
  $('#jobs').innerHTML = JOBS.map((j, i) => { const c = C.jobs[i] && CH[C.jobs[i]]; return '<li><button type="button" data-job="' + i + '"><span class="face"' + (c ? ' style="background:' + RAR[RI[c.r]].hex + '"><img alt="" src="' + shot(c) + '">' : '>+') + '</span><span><b>' + j + '</b><small>' + (c ? c.name + (X.friends.includes((palOf(c.id) || {}).id) && C.jobs.includes(friendOf(c.id)) ? ' <em class="pal">' + signOf(palOf(c.id)) + ' with ' + CH[friendOf(c.id)].name + '</em>' : '') : 'Nobody yet') + '</small></span>' + (c ? '<span class="cost">' + COIN + payOf(c.id, C.jobs) + '<small>/h</small></span>' : '<span></span>') + '</button></li>'; }).join('');
  const best = payTeam(bestTeam(FOUND, X.friends)); const met = love => PALS.filter(p => !p.love === !love && X.friends.includes(p.id)).length; $('#friendSub').textContent = 'Best friends found: ' + met(false) + ' of ' + PALS.filter(p => !p.love).length + (met(true) ? ', and one pair in love' : '') + '. They earn ' + Math.round(CFG.friendBonus * 100) + '% more while both are working. Tap someone in the café, they may drop a hint.'; $('#bestBtn').disabled = best <= w; $('#bestBtn').textContent = best <= w ? 'Your best team is working' : 'Send in the best team';
  if (ROOM) roomSync();
}
function pickWorker(i) {
  const L = CHARS.filter(c => FOUND[c.id]).sort((a, b) => RI[b.r] - RI[a.r]), now = C.jobs[i];
  if (!L.length) { toast('Open an egg first to meet someone'); return; }
  openDlg(JOBS[i], '<div class="panel-head"><h3>' + JOBS[i] + '</h3><button class="btn quiet" type="button" id="dClose">Close</button></div><div class="alb-grid pickers">' + L.map(c => { const j = C.jobs.indexOf(c.id); return '<button class="alb" type="button" data-w="' + c.id + '" aria-pressed="' + (j === i) + '" style="background:' + RAR[RI[c.r]].hex + ';color:#3A1C12"><img alt="" src="' + shot(c) + '"><span>' + c.name + '</span><small>' + (j === i ? 'Works here' : j >= 0 ? 'Swap' : (X.friends.includes((palOf(c.id) || {}).id) && C.jobs.some((id, k) => k !== i && id === friendOf(c.id)) ? signOf(palOf(c.id)) + ' ' : '') + CFG.wage[c.r] + ' an hour') + '</small></button>'; }).join('') + '</div>' + (now ? '<button class="btn" type="button" id="dRest">Give ' + CH[now].name + ' a rest</button>' : ''));
  onDlg('#dClose', () => dlg.close()); onDlg('#dRest', () => { setJob(i, null); dlg.close(); });
  dlgB.querySelector('.pickers').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (!b) return; if (b.dataset.w !== now) setJob(i, b.dataset.w); dlg.close(); if (cafeOn() && ROOM) say3d(b.dataset.w); });
}

/* ---------- the weekly guest: one riddle a week, and a decoration for the right answer. A guest who was missed comes back another week ---------- */
const GUESTS = SUP.guests, okFor = (v, id) => RU.okFor(D, v, id), fits = (v, ids) => RU.fits(D, v, ids), weekKey = () => RU.weekKey(D, nowMs()), weekLeft = () => RU.weekLeft(D, nowMs());
function guestNow() {                                 // this week's guest, chosen once a week: one the player can already answer, or nearly
  if (!X.vId || weekKey() > X.vSeen) {
    const have = v => (v.pals ? Math.max(...PALS.map(p => p.ids.filter(id => FOUND[id]).length)) : CHARS.filter(c => FOUND[c.id] && okFor(v, c.id)).length), left = GUESTS.filter(v => !X.deco.includes(v.deco)); let L = left.length ? left : GUESTS; if (L.length > 1) L = L.filter(v => v.id !== X.vId);
    if (!act({ a: 'host', v: (L.find(q => have(q) >= q.need - 1) || L.slice().sort((a, b) => have(b) - have(a))[0]).id }).ok) return null;
  }
  return GUESTS.find(v => v.id === X.vId);
}
const guestDone = () => X.vDone >= weekKey(), guestHere = () => (guideOn() || !isOpen('guest') || Object.keys(FOUND).length < 3 || guestDone() ? null : guestNow());
let guestSig = '';
function renderGuest(force) {
  const v = !guideOn() && isOpen('guest') && Object.keys(FOUND).length >= 3 ? guestNow() : null, on = !!v, done = guestDone(), days = weekLeft(), sig = [on, v && v.id, done, days, X.deco.length].join('|'); if (!force && sig === guestSig) return; const same = sig === guestSig; guestSig = sig;
  $('#guestPanel').hidden = !on; if (!on) return; const when = days === 1 ? 'tomorrow' : 'in ' + days + ' days';
  $('#guestPill').textContent = done ? 'Next ' + when : days === 1 ? 'Last day' : days + ' days left'; $('#guestPic').src = shot(v); $('#guestName').textContent = v.name;
  $('#guestText').textContent = done ? 'Went home happy. Somebody new comes by ' + when + '.' : v.story; $('#guestBtn').hidden = done; $('#guestBtn').textContent = 'Hear the riddle';
  $('#decoSub').textContent = 'Decorations: ' + X.deco.length + ' of ' + GUESTS.length + (X.deco.length ? '. ' + GUESTS.filter(q => X.deco.includes(q.deco)).map(q => q.gives).join(', ') + '.' : '. Each guest leaves one in your café.'); if (!same && ROOM && cafeOn()) roomSync();
}
function askGuest() {
  const v = guestHere(); if (!v || stopGame) return; let pick = []; const L = CHARS.filter(c => FOUND[c.id]).sort((a, b) => RI[a.r] - RI[b.r]);
  openDlg(v.name, '<div class="panel-head"><h3>' + v.name + '</h3><button class="btn quiet" type="button" id="dClose">Close</button></div><div class="ou-desk vd"><div class="ou-face"><img alt="" src="' + shot(v) + '"></div><div class="ou-bub vg" id="vSay" role="status"><span>' + v.story + '</span><b>' + v.ask + '</b></div></div><div class="alb-grid pickers" id="vPick">'
    + L.map(c => '<button class="alb" type="button" data-v="' + c.id + '" aria-pressed="false" style="background:' + RAR[RI[c.r]].hex + ';color:#3A1C12"><img alt="" src="' + shot(c) + '"><span>' + c.name + '</span></button>').join('') + '</div><div class="dlg-foot"><button class="btn primary" type="button" id="vGo"></button></div>');
  const say = (s, b, cls) => { const e = $('#vSay'); e.className = 'ou-bub vg ' + (cls || ''); e.innerHTML = '<span></span><b></b>'; e.firstChild.textContent = s; e.lastChild.textContent = b; };
  const draw = () => { dlgB.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', pick.includes(b.dataset.v))); const go = $('#vGo'); go.disabled = pick.length < v.need; go.textContent = pick.length < v.need ? 'Pick ' + (v.need - pick.length) + (pick.length ? ' more' : ' characters') : 'Here they are!'; };
  $('#vPick').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; const id = b.dataset.v; pick = pick.includes(id) ? pick.filter(x => x !== id) : pick.concat(id).slice(-v.need); AU.tick(); draw(); });      // one too many pushes the oldest out
  onDlg('#dClose', () => dlg.close()); draw(); dlg.scrollTop = 0;
  onDlg('#vGo', () => {
    if (pick.length < v.need) return; if (fits(v, pick)) { guestHappy(v, pick); return; }
    AU.bad(); buzz(20); const good = v.pals ? [] : pick.filter(id => okFor(v, id)), names = pick.map(id => CH[id].name);
    say(v.pals ? names.join(' and ') + ' are both nice, but not best friends.' : good.length ? CH[good[0]].name + ' is just right! But ' + CH[pick.find(id => !good.includes(id))].name + ' is not what I am looking for.' : 'Hmm, neither ' + names.join(' nor ') + '.', v.ask + ' I am here ' + (weekLeft() === 1 ? 'until tonight.' : 'for ' + weekLeft() + ' more days.'), 'no'); pick = good; draw(); dlg.scrollTop = 0;
  });
}
function guestHappy(v, pick) {
  const r = act({ a: 'guest', l: pick }), fresh = r.fresh; if (!r.ok) { dlg.close(); return; } renderPurse(); renderFound(); renderGuest(true); AU.reveal(3); buzz([20, 30, 40]);
  dlgDone = () => { if (fresh) { setTab('cafe'); if (ROOM) ROOM.cheer(); AU.ding(); } };
  openDlg('Thank you', '<div class="win"><div class="du-team duo three">' + '<img alt="" src="' + shot(CH[pick[0]]) + '"><img alt="" src="' + shot(v) + '"><img alt="" src="' + shot(CH[pick[1]]) + '"></div><h3>' + v.name + ' is happy!</h3><p>' + (fresh ? v.thanks : 'You did it again! Your café already has everything I own, so take these.') + '</p>' + (fresh ? '<p class="lv-new"><b>New: ' + v.gives + '</b></p>' : '<ul><li>' + CRUMB + crumbTxt(CFG.guestCrumbs) + '</li></ul>') + '<button class="btn primary" type="button" id="dClose">' + (fresh ? 'See it in the café' : 'Thank you') + '</button></div>');
  onDlg('#dClose', () => dlg.close()).focus();
}

/* ---------- the tutorial: a new game starts with it. Even steps open an egg, odd steps happen in the café.
   0 first egg in the dark, 1 the lights go on, 2 an egg that changes colour, 3 a first game, 4 third egg, 5 the torn photo, 9 over.
   Whoever leaves too early can go back to where it stopped, with the same eggs (canBack in rules.js). Everybody else can watch it again as a show, in a pretend game ---------- */
const guideOn = () => X.g < 9, wait = ms => new Promise(r => setTimeout(r, ms));
const guideHint = () => ({ 0: 'Peel me', 2: 'Peel slowly. My foil can change colour!', 4: 'One more. Who is it this time?' })[X.g] || '';
let guideRun = 0, leftAt = 0;                         // guideRun goes up whenever the step changes, so an old scene stops by itself. leftAt: the step somebody left the tutorial at
function guideTo(n) { act({ a: 'step', g: n }); guideShow(); }
function guideCard(title, text, label, fn) {
  $('#guideT').textContent = title; $('#guideP').textContent = text; const b = $('#guideBtn'); b.textContent = label; b.onclick = () => { AU.unlock(); fn(); }; $('#guide').hidden = false; b.focus({ preventScroll: true });
}
function guideShow() {                                // puts the screen in the state of the saved step, also after a reload
  const run = ++guideRun, on = guideOn(), b = document.body, leave = $('#skipBtn2'); $('#guide').hidden = true; $('#tutPanel').hidden = !RU.canBack(D); leave.hidden = !on; leave.textContent = SHOW ? 'Back to my café' : 'Skip tutorial'; stageEl.classList.remove('lit');
  b.classList.toggle('dim', X.g < 2); if (on) b.dataset.guide = X.g; else delete b.dataset.guide; fitBar();
  if (!on || S.st === 'reveal') return;
  if (X.g % 2 === 0) { if (!totalEggs() || lockInfo()) { guideEnd(); return; } setTab('eggs'); if (idleNow()) startNext(); return; }
  const team = C.jobs.filter(Boolean); if (!team.length) { guideEnd(); return; } setTab('cafe'); guideScene(X.g, team, () => run === guideRun);
}
async function guideScene(step, team, still) {
  const who = team[Math.min(step === 1 ? 0 : step === 3 ? 1 : 2, team.length - 1)], name = CH[who].name; await wait(700); if (!still()) return;
  if (step === 1) {
    say3d(who, 'Hello? Why is it so dark in here?', 2.4); await wait(2500); if (!still()) return;
    document.body.classList.remove('dim'); stageEl.classList.add('lit'); AU.ding(); AU.reveal(2); buzz([20, 30, 20]); say3d(who, 'Found the switch! I will start on the chocolate.', 4.5); await wait(1500); if (!still()) return;
    guideCard('Your café is open', 'Everyone who belongs here is wrapped inside a chocolate egg. Bring them home!', 'Open the next egg', () => guideTo(2));
  } else if (step === 3) {
    say3d(who, 'Smells good in here. I am staying!', 3.5); await wait(1300); if (!still()) return;
    guideCard('Your team earns Kaudi', 'They keep working while you are away. A new egg arrives every ' + CFG.nestHours + ' hours, and winning a game brings it ' + mins(CFG.play.warmMinutes) + ' closer.', 'Play a quick game', () => { dlgDone = () => { if (X.g === 3) guideTo(4); }; startGame('beat'); });
  } else {
    const f = metFriends(); if (f) { say3d(who, f.line[who], 3); await wait(2300); if (!still()) return; await new Promise(r => showFriends(f, r)); await wait(500); if (!still()) return; }
    say3d(who, 'Look what I found behind the oven!', 2.6); await wait(2600); if (!still()) return; guidePhoto();
  }
}
function guidePhoto() {                               // the reason to keep opening eggs
  const met = SHOW ? SHOW.found : FOUND, lost = ['takku', 'ary'].filter(id => !met[id]), half = (id, side) => '<i class="' + side + (met[id] ? '' : ' lost') + '"><img alt="" src="' + shot(CH[id]) + '"></i>';
  if (dlg.open) return; dlgDone = guideEnd;
  openDlg('A torn photo', '<div class="win"><div class="photo" role="img" aria-label="A torn photo of Takku and Ary">' + half('takku', 'l') + half('ary', 'r') + '</div><h3>' + (lost.length === 2 ? 'They are still out there' : lost.length ? CH[lost[0]].name + ' is still out there' : 'Together again') + '</h3><p>Takku and Ary ran this café, until their chocolate machine went pop and wrapped everyone in an egg. ' + (lost.length ? 'Any egg in your nest could be the one.' : 'You found them both!') + '</p><button class="btn primary" type="button" id="dClose">' + (lost.length ? 'I will find them' : 'Lovely') + '</button></div>');
  onDlg('#dClose', () => dlg.close()).focus();
}
function guideEnd() {
  if (!guideOn()) return; if (SHOW) { endShow(); return; } const all = X.g === 5; leftAt = X.g; guideTo(9); setTab(document.body.dataset.tab);
  if (RU.canBack(D)) toast('You left the tutorial', 'Go back', tutorial); else toast(all && giftReady() ? 'Your first daily reward is waiting on the clipboard' : 'Your café is yours now');
}
function tutorial() {                                 // back to where it stopped, even into a half open egg, or once more as a show
  if (guideOn()) return; dlg.close(); if (act({ a: 'back', g: leftAt }).ok) { guideShow(); return; }
  openDlg('The tutorial', '<div class="win"><div class="on-egg">' + eggSvg('plain') + '</div><h3>Watch the tutorial again</h3><p>You get a pretend café and three pretend eggs, like on the first day. Your own game waits for you and does not change. You can stop at any time.</p><div class="dlg-foot"><button class="btn primary" type="button" id="dGo">Start</button><button class="btn" type="button" id="dClose">Not now</button></div></div>');
  onDlg('#dClose', () => dlg.close()); onDlg('#dGo', () => { dlg.close(); startShow(); }).focus();
}
function startShow() {
  if (SHOW || guideOn() || S.st === 'reveal') return; adoptPending(false); SHOW = JSON.parse(JSON.stringify(D)); put(RU.newGame(nowMs())); P.nest[1] = 'rare'; D.q.h.fill(0); S.preview = false; refreshAll(); renderMe();          // a second egg that changes its colour twice, and no chest that would only be pretend
}
function endShow() {                                  // at the end or in the middle: the real game comes back as it was, with what the server said meanwhile
  put(SHOW); SHOW = null; S.news = null; bubT = 0; if (!STORE.uid) RU.fill(D); RU.arrive(D, nowMs()); adoptPending(false); saveProgress(); if (S.st === 'reveal') closeReveal();
  refreshAll(); renderMe(); setTab(Object.keys(FOUND).length ? 'cafe' : 'eggs'); toast('Back in your café. Everything is as you left it');
}

/* ---------- purse, mini games, shop, chests, album ---------- */
const COIN = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><ellipse cx="12" cy="12" rx="8" ry="10" fill="#FFF1D6" stroke="#3A1C12" stroke-width="2.4"/><path d="M12 4.500c-2 3-2 12 0 15" fill="none" stroke="#3A1C12" stroke-width="2.200" stroke-linecap="round"/><path d="M8 8h2.600M7.300 12h3M8 16h2.600M13.500 8H16M13.500 12h3.200M13.500 16H16" stroke="#C98A3A" stroke-width="1.800" stroke-linecap="round"/></svg>';
const GEM = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 3.500h10l5 6L12 21 2 9.500Z" fill="#B58CFF" stroke="#3A1C12" stroke-width="2.400" stroke-linejoin="round"/><path d="M2.500 9.500h19M7.500 9.500 12 20l4.500-10.500L12 4Z" fill="#E6D4FF" stroke="#3A1C12" stroke-width="1.600" stroke-linejoin="round"/></svg>';
const CHEST = '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M5 22c0-9 5-14 12-14h14c7 0 12 5 12 14Z" fill="#D9793A" stroke="#3A1C12" stroke-width="3" stroke-linejoin="round"/><rect x="5" y="22" width="38" height="19" rx="3" fill="#B45F28" stroke="#3A1C12" stroke-width="3"/><path d="M14 9v32M34 9v32" stroke="#FFC93C" stroke-width="4"/><rect x="19" y="18" width="10" height="11" rx="2.500" fill="#FFC93C" stroke="#3A1C12" stroke-width="3"/></svg>';
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21C5 16.500 2 12.500 2 8.500a5.300 5.300 0 0 1 10-2.300A5.300 5.300 0 0 1 22 8.500c0 4-3 8-10 12.500Z" fill="#FF5A4E" stroke="#3A1C12" stroke-width="2.400" stroke-linejoin="round"/></svg>';
const inSvg = s => s.slice(s.indexOf('>') + 1, -6), GEM_HEART = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g transform="translate(-1 -1.500) scale(.78)">' + inSvg(GEM) + '</g><g transform="translate(9 9.300) scale(.64)">' + inSvg(HEART) + '</g></svg>';          // where a Gem and a Heart come together
/* the sign of a pair, see SUP.friends in characters.js: the heart is for Takku and Ary only, everybody else is friends. Hearts to collect are for the two of them as well: they buy the egg they are in */
const LOVE_SIGN = HEART.replace('<svg ', '<svg class="sign love" ');
const PAL_SIGN = '<svg class="sign" viewBox="0 0 42 24" aria-hidden="true" focusable="false"><g stroke="#3A1C12" stroke-width="2.400" stroke-linecap="round"><circle cx="29.500" cy="12" r="10" fill="#8CCBFF"/><circle cx="12.500" cy="12" r="10" fill="#FFAA5C"/><path d="M8.500 13.800q4 5 8 0M26 13.800q4 5 8 0" fill="none"/></g><g fill="#3A1C12"><circle cx="9.200" cy="9.500" r="1.500"/><circle cx="15.800" cy="9.500" r="1.500"/><circle cx="26.700" cy="9.500" r="1.500"/><circle cx="33.300" cy="9.500" r="1.500"/></g></svg>';
const CRUMB = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12.200 4.500a8.700 8.700 0 1 0 8 8 3.300 3.300 0 0 1-4-3.100 3.500 3.500 0 0 1-4-4.900Z" fill="#D9934E" stroke="#3A1C12" stroke-width="2.300" stroke-linejoin="round"/><path d="M16.300 2.800l3-.800 1.600 2.300-1.800 2.200-2.800-.900Z" fill="#D9934E" stroke="#3A1C12" stroke-width="1.900" stroke-linejoin="round"/><g fill="#5E2F17"><circle cx="8.200" cy="9.600" r="1.500"/><circle cx="8.400" cy="15.400" r="1.500"/><circle cx="14" cy="15.600" r="1.500"/></g><circle cx="22" cy="8.300" r="1.100" fill="#3A1C12"/></svg>';      // a bitten cookie and what fell off
const num = n => n.toLocaleString('en-US');
const money = n => '<span class="cost">' + COIN + num(n) + '<span class="sr"> Kaudi</span></span>', gems = n => '<span class="cost">' + GEM + num(n) + '<span class="sr"> Gems</span></span>', hearts = n => '<span class="cost">' + HEART + num(n) + '<span class="sr"> Hearts</span></span>';
const gemTxt = (n, h) => n + (n === 1 ? ' Gem' : ' Gems') + (h ? ' and ' + h + (h === 1 ? ' Heart' : ' Hearts') : '');
/* how far the player is on the way to Takku or Ary, with a line below that says how to get there */
const HEART_WHY = 'You only get Hearts by playing: from daily rewards, the daily wheel and playing ' + CFG.weekDays + ' days a week. Nobody can buy them or give them away.';
const heartBox = why => { const n = CFG.specialHearts, h = W.hearts; return '<div class="hearts">' + HEART + '<div><b>' + num(h) + (h < n ? ' of ' + n : '') + ' Hearts</b><div class="bar" aria-hidden="true"><i style="width:' + Math.min(100, Math.floor(h / n * 100)) + '%"></i></div></div><small>' + why + '</small></div>'; };
const FACES = RAR.map(r => ({ name: r.name + ' egg', svg: eggSvg(r.id) })).concat([{ name: 'Kaudi', svg: COIN }, { name: 'Gem', svg: GEM }, { name: 'Chest', svg: CHEST }]);
const randInt = RU.randInt;
const totalEggs = () => P.nest.length + RAR.reduce((a, r) => a + (INV[r.id] || 0), 0);

let toastT = 0, asking = false;                       // asking: a message with a button is on, so nothing that comes by itself may take its place
function toast(s, label, fn) {                        // label and fn: with a button, time enough to press it, and at the top of the picture, close to where the finger just was
  const t = $('#toast'), off = () => { asking = false; t.classList.remove('on'); }; asking = !!label; t.textContent = s; if (label) { const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.textContent = label; b.onclick = () => { off(); AU.unlock(); fn(); }; t.append(b); }
  const r = stageEl.getBoundingClientRect(); Object.assign(t.style, label ? { left: (r.left + r.width / 2) / innerWidth * 100 + '%', top: Math.max(8, r.top + 12) + 'px', bottom: 'auto' } : { left: '', top: '', bottom: '' }); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(off, label ? 8000 : 2600);
}
function setTab(name) {
  document.body.dataset.tab = name; document.querySelectorAll('.view').forEach(v => { v.hidden = v.dataset.view !== name; });
  document.querySelectorAll('#tabs button').forEach(b => { if (b.dataset.tab === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (name === 'album') renderFound(); if (name === 'shop') renderShop(); window.scrollTo(0, 0); stageMode(); fit(); NET.pals.place(); if (name === 'cafe') { renderCafe(true); renderGuest(false); }
}
function renderPurse() {
  $('#purseK').innerHTML = COIN + num(W.kaudi) + '<span class="sr"> Kaudi</span>'; $('#purseG').innerHTML = GEM + num(W.gems) + '<span class="sr"> Gems</span>'; $('#purseC').innerHTML = CRUMB + num(X.crumbs) + '<span class="sr"> crumbs</span>'; fitBar();
}
/* the bar at the top stays on one line. When it gets too long for the screen it takes the first of these steps that is enough, see the end of "installing" in style.css. The last one gives the purse a line of its own */
const barEl = $('.top'), BAR_FIT = ['', 't-word', 't-word t-snug', 't-word t-snug t-logo', 't-word t-snug t-logo t-btn', 't-word t-snug t-logo t-btn t-small', 't-word t-two']; let barSig = '';
function fitBar() {
  const sig = [document.documentElement.clientWidth, document.body.dataset.guide, !!SHOW, $('#installBtn').hidden, num(W.kaudi).length, num(W.gems).length, num(X.crumbs).length].join('|'); if (sig === barSig) return; barSig = sig;
  for (const k of BAR_FIT) { barEl.className = 'top ' + k; if (barEl.scrollWidth <= barEl.clientWidth) break; }
}
function afterChange() {                              // eggs or money changed: redraw everything that shows them
  renderPurse(); renderShop(); updateTray(); renderClock(true); renderPlay(true); renderToday(true); renderCafe(true); if (S.st === 'empty' && totalEggs() > 0) startNext();
}

/* ---------- today: one reward a day, three tasks and the daily wheel, together on a clipboard. In the code the reward is called gift and a task mission ---------- */
const crumbTxt = n => num(n) + (n === 1 ? ' crumb' : ' crumbs'), crumbTag = n => '<span class="crumbs"><b>' + CRUMB + crumbTxt(n) + '</b></span>';
const today = () => dayKey(nowMs()), giftReady = () => today() > X.giftDay;
const mCount = m => { const v = RU.soFar(D, nowMs(), m.what); return m.what === 'kinds' && v ? v.length : v; }, mDone = id => X.mDay >= today() && X.done.includes(id);
const giftPic = g => (g.egg ? eggSvg(g.egg) : g.hearts ? GEM_HEART : g.gems ? GEM : COIN), giftTxt = g => (g.egg ? RAR[RI[g.egg]].name + ' egg' : g.gems ? gemTxt(g.gems, g.hearts) : g.kaudi + ' Kaudi');
function takeGift() {
  const r = act({ a: 'gift' }), g = r.gift; if (!r.ok) { renderToday(true); return; } afterChange(); AU.unlock(); AU.pop(); AU.reveal(2); buzz([20, 30, 40]);
  openDlg('Daily reward', '<div class="win"><div class="giftpic">' + giftPic(g) + '</div><h3>' + giftTxt(g) + '</h3><p>' + (g.egg ? 'It waits in your bag under Nest. ' : '') + 'Come back tomorrow for the next one. Missing a day never resets your rewards.</p><button class="btn primary" type="button" id="dClose">Nice</button></div>'); onDlg('#dClose', () => { dlg.close(); openDaily(); }).focus();
}
function openDaily() {
  AU.unlock(); if (dlg.open) return;
  openDlg('Today', '<div class="cb"><svg class="cb-clip" viewBox="0 0 132 44" aria-hidden="true" focusable="false"><path d="M44 18V13C44 6 54 3 66 3s22 3 22 10v5" fill="#FFDB74" stroke="#3A1C12" stroke-width="4"/><circle cx="66" cy="13" r="4.500" fill="#7B4528" stroke="#3A1C12" stroke-width="3"/><rect x="3" y="18" width="126" height="22" rx="8" fill="#FFC93C" stroke="#3A1C12" stroke-width="4"/><path d="M12 25h108" stroke="#FFF3B0" stroke-width="4" stroke-linecap="round"/></svg>'
    + '<div class="panel-head"><h3>Today</h3><button class="btn quiet" type="button" id="dClose">Close</button></div>'
    + '<section aria-labelledby="giftH"><div class="panel-head"><h4 id="giftH">Daily reward</h4><span class="pill" id="giftPill"></span></div><ol class="gifts" id="gifts" aria-label="Daily rewards"></ol><button class="btn primary" id="giftBtn" type="button"></button></section>'
    + '<section aria-labelledby="missionH"><div class="panel-head"><h4 id="missionH">Daily tasks</h4><span class="pill" id="missionPill"></span></div><ul class="missions" id="missions" aria-label="Daily tasks"></ul><p class="sub week" id="missionSub"></p><p class="sub week" id="weekSub"></p></section>'
    + '<section aria-labelledby="wheelH"><div class="panel-head"><h4 id="wheelH">Daily wheel</h4><span class="pill" id="wheelPill" hidden></span></div>' + WHEEL.part() + '</section></div>');
  onDlg('#dClose', () => dlg.close()); onDlg('#giftBtn', takeGift); ['#wheelPic', '#wheelBtn'].forEach(s => onDlg(s, () => WHEEL.open(openDaily)));
  renderToday(true); WHEEL.paint(true); (giftReady() ? $('#giftBtn') : $('#dClose')).focus({ preventScroll: true }); dlg.scrollTop = 0;
}
let todaySig = '';
function renderToday(force) {                         // the number on the clipboard's button, and what stands on the clipboard while it is open
  const rdy = giftReady(), spin = WHEEL.ready(), sig = [today(), rdy, spin, X.gift, X.opens, X.wins, X.kinds.length, X.done.length, X.wDays, X.week].join('|'); if (!force && sig === todaySig) return; todaySig = sig;
  const c = rdy + spin, fab = $('#dayFab'), em = fab.lastElementChild; fab.hidden = false; em.hidden = !c; em.textContent = c; fab.setAttribute('aria-label', 'Today: daily reward, daily tasks and daily wheel' + (c ? ', ' + c + ' waiting for you' : '')); if (!$('#gifts')) return;
  const n = CFG.gifts.length, at = rdy ? X.gift % n : (X.gift - 1) % n;           // the row stays on today's reward until tomorrow
  $('#gifts').innerHTML = CFG.gifts.map((g, i) => '<li class="' + (i < at || (i === at && !rdy) ? 'got' : i === at ? 'now' : '') + '">' + giftPic(g) + '<span>' + giftTxt(g) + '</span></li>').join('');
  const b = $('#giftBtn'), gp = $('#giftPill'), mp = $('#missionPill'), done = CFG.missions.filter(m => mDone(m.id)).length; b.disabled = !rdy; b.textContent = rdy ? "Take today's reward" : 'Next reward tomorrow'; gp.textContent = rdy ? 'Ready' : 'Taken'; gp.className = 'pill ' + (rdy ? 'ready' : 'none');
  mp.textContent = done + ' of ' + CFG.missions.length; mp.className = 'pill ' + (done === CFG.missions.length ? 'ready' : 'none');
  $('#missions').innerHTML = CFG.missions.map(m => { const d = mDone(m.id); return '<li class="' + (d ? 'got' : '') + '"><i aria-hidden="true">' + (d ? '✓' : '') + '</i><b>' + m.text + '</b><span>' + (d ? 'Done' : Math.min(m.goal, mCount(m)) + ' of ' + m.goal) + '</span>' + money(m.kaudi) + '</li>'; }).join('');
  $('#missionSub').innerHTML = CRUMB + (mDone('all') ? 'All done, you got ' + crumbTxt(CFG.missionBonusCrumbs) + ' extra. New tasks at midnight.' : 'Finish all three for ' + crumbTxt(CFG.missionBonusCrumbs) + ' extra.');
  const wd = X.week === weekKey() ? X.wDays : 0; $('#weekSub').innerHTML = GEM_HEART + (wd >= CFG.weekDays ? 'You played ' + CFG.weekDays + ' days this week and got ' + gemTxt(CFG.weekGems, CFG.weekHearts) + '.' : 'Play on ' + CFG.weekDays + ' days this week for ' + gemTxt(CFG.weekGems, CFG.weekHearts) + '. ' + wd + ' of ' + CFG.weekDays + ' so far.');
}

/* games are always open. The first wins of the day pay and warm the next egg, after that they are just for fun */
const winsToday = () => RU.soFar(D, nowMs(), 'wins');
function playCtx() { const w = winsToday(), c = CFG.play; return { cfg: c, left: Math.max(0, c.winsPerDay - w), hard: w >= c.hardAfter }; }
const mins = m => m + (m === 1 ? ' minute' : ' minutes');
let playSig = '';
function renderPlay(force) {
  renderDuel(force);
  const x = playCtx(), full = !P.nextAt, sig = [x.left, x.hard, full].join('|'); if (!force && sig === playSig) return; playSig = sig;
  const pill = $('#playPill'), cp = $('#clkPlay'); pill.hidden = !x.left; pill.textContent = x.left + (x.left === 1 ? ' paid win left' : ' paid wins left'); cp.hidden = full || !x.left; cp.textContent = 'Play to warm it by ' + mins(x.cfg.warmMinutes);
  $('#playH').textContent = !x.left ? 'Just for fun' : full ? 'Quick games' : 'Warm the next egg';
  $('#playWhy').textContent = !x.left ? 'You won all ' + x.cfg.winsPerDay + ' paid games today. Keep playing if you like, and they pay again after midnight.'
    : 'A win pays ' + x.cfg.kaudi + ' Kaudi' + (full ? '. Your nest is full, so open an egg first if you want wins to warm the next one.' : ' and brings the next egg ' + mins(x.cfg.warmMinutes) + ' closer.') + ' Losing costs nothing.' + (x.hard ? ' You are on a roll, so these are a bit harder.' : '');
  const go = $('#playGo'); go.hidden = !(totalEggs() > 0 && !lockInfo()); go.textContent = 'Open an egg'; go.dataset.to = 'eggs';
}
function buildGames() {
  const pics = { beat: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="17" cy="35" r="7.500" fill="#7B4528" stroke="#3A1C12" stroke-width="3"/><circle cx="37" cy="30" r="6.500" fill="#F48FA0" stroke="#3A1C12" stroke-width="3"/><path d="M24 34V11l19-5v23M24 18l19-5" fill="none" stroke="#3A1C12" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    order: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 34a16 16 0 0 1 32 0Z" fill="#FFC93C" stroke="#3A1C12" stroke-width="3" stroke-linejoin="round"/><circle cx="24" cy="14" r="3.500" fill="#FF5A4E" stroke="#3A1C12" stroke-width="3"/><rect x="4" y="34" width="40" height="7" rx="3.500" fill="#F48FA0" stroke="#3A1C12" stroke-width="3"/><path d="M15 29a10 10 0 0 1 6-6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>',
    quiz: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 8h36v26H24l-9 8v-8H6Z" fill="#9CD3FF" stroke="#3A1C12" stroke-width="3" stroke-linejoin="round"/><path d="M19 17a5 5 0 1 1 6.500 5c-1 .400-1.500 1-1.500 2.500" fill="none" stroke="#3A1C12" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="29.500" r="1.900" fill="#3A1C12"/></svg>',
    pairs: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="9" width="21" height="29" rx="4" fill="#FFC93C" stroke="#3A1C12" stroke-width="3" transform="rotate(-8 15 24)"/><rect x="22" y="9" width="21" height="29" rx="4" fill="#FFB3C7" stroke="#3A1C12" stroke-width="3" transform="rotate(8 33 24)"/></svg>',
    pattern: '<svg viewBox="0 0 48 48" aria-hidden="true" stroke="#3A1C12" stroke-width="3"><circle cx="14" cy="14" r="8.500" fill="#86CF6E"/><circle cx="34" cy="14" r="8.500" fill="#FF5A4E"/><circle cx="14" cy="34" r="8.500" fill="#FFC93C"/><circle cx="34" cy="34" r="8.500" fill="#B58CFF"/></svg>' };
  $('#games').innerHTML = Object.keys(SUP.games).map(id => '<button type="button" class="game" data-g="' + id + '">' + pics[id] + '<b>' + SUP.games[id].name + '</b><span>' + SUP.games[id].what + '</span></button>').join('');
}

const dlg = $('#dlg'), dlgB = $('#dlgBody'); let stopGame = null, dlgDone = null, dlgLive = false, dlgHold = false;      // dlgDone: called once when the dialog closes
function openDlg(label, html) { dlg.setAttribute('aria-label', label); dlgB.innerHTML = html; if (!dlg.open) dlg.showModal(); dlgLive = true; }
function onDlg(sel, fn) { const b = dlgB.querySelector(sel); if (b) b.addEventListener('click', fn); return b; }
function gameGuests() {                               // up to five characters the player has met, as customers
  const L = CHARS.filter(c => FOUND[c.id]), out = []; while (L.length && out.length < 5) { const c = L.splice(randInt(L.length), 1)[0]; out.push({ name: c.name, pic: '<img alt="" src="' + shot(c) + '">' }); } return out;
}
function startGame(id) {
  const x = playCtx(), g = SUP.games[id]; if (!g || stopGame) return; AU.unlock();
  openDlg(g.name, '<div class="panel-head"><h3>' + g.name + '</h3><button class="btn quiet" type="button" id="dQuit">Leave</button></div><div class="g-host" id="gHost"></div>');
  onDlg('#dQuit', () => dlg.close()); let over = false;
  stopGame = g.run($('#gHost'), { hard: x.hard, AU, buzz, faces: FACES, guests: id === 'order' ? gameGuests() : [] }, win => { if (over) return; over = true; finishGame(x, id, win); });
}
function endGame() { if (stopGame) { const f = stopGame; stopGame = null; f(); } }
// Tidy up at once when a dialog closes. The browser's own 'close' event comes a moment later and could wipe a dialog opened in between.
function dlgShut() { if (!dlgLive) return; dlgLive = dlgHold = false; endGame(); dlgB.textContent = ''; const f = dlgDone; dlgDone = null; if (f) f(); }
const dlgClose = dlg.close.bind(dlg); dlg.close = () => { if (dlg.open) { dlgClose(); dlgShut(); } };
dlg.addEventListener('cancel', e => { e.preventDefault(); if (!dlgHold) dlg.close(); }); dlg.addEventListener('close', () => { if (!dlg.open) dlgShut(); });

function finishGame(x, id, win) {
  endGame();
  if (!win) {
    AU.bad();
    openDlg('Game over', '<div class="win">' + eggSvg('common') + '<h3>Not this time</h3><p>Have another go, or try a different game.</p><div class="dlg-foot"><button class="btn primary" type="button" id="dAgain">Try again</button><button class="btn" type="button" id="dClose">' + (guideOn() ? 'Go on' : 'Close') + '</button></div></div>');
    onDlg('#dAgain', () => startGame(id)); onDlg('#dClose', () => dlg.close()); (dlgB.querySelector('#dAgain') || dlgB.querySelector('#dClose')).focus(); return;
  }
  const r = act({ a: 'win', g: id }), paid = r.paid, cut = r.warm, born = r.born > 0, h = r.chest, chest = h && (h.egg ? { svg: eggSvg(h.egg), txt: RAR[RI[h.egg]].name + ' egg' } : { svg: COIN, txt: num(h.kaudi) + ' Kaudi' }), news = newsTxt(r);
  afterChange(); AU.reveal(2); buzz([20, 30, 40]);
  const tour = guideOn(), ready = born && !lockInfo() && !tour, again = !ready && !tour;
  openDlg('You won', '<div class="win"><h3>You won</h3><ul>' + (paid ? '<li>' + COIN + x.cfg.kaudi + ' Kaudi</li>' : '<li>Just for fun, well played</li>') + (born ? '<li>' + eggSvg('plain') + 'A new egg is in your nest</li>' : cut ? '<li>Next egg ' + mins(x.cfg.warmMinutes) + ' closer</li>' : '') + (r.xp ? '<li>+' + r.xp + ' XP</li>' : '') + news.map(s => '<li>' + s + '</li>').join('') + '</ul>' + (SHOW ? '<p>This was only the tutorial. In your own café a win pays for real.</p>' : '')
    + (chest ? '<div class="win" id="dChest"><div class="wobble" style="width:96px">' + CHEST + '</div><button class="btn primary" type="button" id="dOpen">Open the chest you found</button></div>' : '')
    + '<div class="dlg-foot">' + (ready ? '<button class="btn primary" type="button" id="dEgg">Open your egg</button>' : again ? '<button class="btn primary" type="button" id="dAgain">Play again</button>' : '') + '<button class="btn' + (tour ? ' primary' : '') + '" type="button" id="dClose">' + (tour ? 'Go on' : 'Close') + '</button></div></div>');
  onDlg('#dOpen', () => { $('#dChest').innerHTML = '<div style="width:72px">' + chest.svg + '</div><b>' + chest.txt + '</b>'; AU.pop(); AU.reveal(3); buzz(40); });
  onDlg('#dEgg', () => { setTab('eggs'); dlg.close(); }); onDlg('#dAgain', () => startGame(id)); onDlg('#dClose', () => dlg.close());
  (dlgB.querySelector('#dOpen') || dlgB.querySelector('.dlg-foot button')).focus();
}

/* ---------- card duels: the rules and the fight are in duel.js. Nothing is ever bet or lost ---------- */
const DU = SUP.duel.makeRules(CHARS, c => CFG.duel.cost[c.r], CFG.duel.stars, n => randInt(n)), duelsLeft = () => Math.max(0, CFG.duel.winsPerDay - RU.soFar(D, nowMs(), 'duels'));
const myCards = () => CHARS.filter(c => FOUND[c.id]).sort((a, b) => RI[b.r] - RI[a.r]).map(boost), lvTag = id => (lvOf(id) > 1 ? '<i class="du-star lv">Lv ' + lvOf(id) + '</i>' : '');
/* two best friends in one team make each other stronger. Only pairs the player has already found, the others stay a secret */
const duelPal = team => PALS.find(p => X.friends.includes(p.id) && p.ids.every(id => team.some(c => c.id === id))), bond = team => { const p = duelPal(team), f = 1 + CFG.duel.friends; return p ? team.map(c => (p.ids.includes(c.id) ? Object.assign({}, c, { hp: Math.round(c.hp * f), atk: Math.round(c.atk * f), def: Math.round(c.def * f), spd: Math.round(c.spd * f), pal: true }) : c)) : team; };
const duelLevel = () => Math.min(CFG.duel.smart.length - 1, CFG.duel.winsPerDay - duelsLeft()), LEVELS = ['Beginner', 'Regular', 'Champion'];
let duelSig = '', duelRedraw = false;
function renderDuel(force) {
  const left = duelsLeft(), n = Object.keys(FOUND).length, open = isOpen('duels'), sig = left + '|' + n; if (!force && sig === duelSig) return; duelSig = sig;
  const nb = $('#netBtn'), on = isOpen('online'); nb.hidden = !open; nb.disabled = !on || n < 3; nb.innerHTML = on ? 'Duel a real player' : LOCK + 'Real players at level ' + PL.unlock.online; $('#duelBody').hidden = !open; $('#duelLock').hidden = open; $('#duelLock').innerHTML = open ? '' : lockCard('duels'); if (!open) { $('#duelPill').hidden = true; return; }
  const p = $('#duelPill'), b = $('#duelBtn'); p.hidden = !left; p.textContent = left + (left === 1 ? ' paid win left' : ' paid wins left'); b.disabled = n < 3; b.textContent = n < 3 ? 'Meet 3 characters first' : 'Pick your team';
  $('#duelWhy').textContent = (left ? 'A win pays ' + CFG.duel.kaudi + ' Kaudi. ' : 'You won all ' + CFG.duel.winsPerDay + ' paid duels today. Duel on for fun, they pay again after midnight. ') + 'Win 2 of 3 rounds against a café visitor. Each win brings a cleverer one: next is a ' + LEVELS[duelLevel()].toLowerCase() + '. You never lose anything.';
}
function pickTeam(net, go, label) {                   // net: for a duel against a real player, go: what happens with the team, for a friend who is already there, label: what the button for that says
  if (stopGame) return; const L = myCards(), cap = CFG.duel.stars, sug = DU.best(L, bond); if (L.length < 3) return; AU.unlock();
  let T3 = X.team.map(id => L.find(c => c.id === id)).filter(Boolean); if (!DU.legal(T3)) T3 = sug || [];
  openDlg('Pick your team', '<div class="panel-head"><h3>Pick your team</h3><button class="btn quiet" type="button" id="dClose">Close</button></div><p class="sub">Choose 3 cards with at most ' + cap + ' stars together. Each round compares Attack, Defense or Speed. Once per duel you can cheer: it adds a tenth of the card\'s HP. Best friends in one team get ' + Math.round(CFG.duel.friends * 100) + '% stronger.</p><p class="du-count" id="duCount" role="status"></p><div class="du-pick" id="duPick">'
    + L.map(c => '<button class="du-card" type="button" data-t="' + c.id + '" style="background:' + RAR[RI[c.r]].hex + '"><i class="du-star">' + CFG.duel.cost[c.r] + '★</i>' + lvTag(c.id) + '<img alt="" src="' + shot(c) + '"><b>' + c.name + '</b><dl>' + [['HP', c.hp], ['Attack', c.atk], ['Defense', c.def], ['Speed', c.spd]].map(([a, v]) => '<div><dt>' + a + '</dt><dd>' + v + '</dd></div>').join('') + '</dl></button>').join('')
    + '</div><div class="dlg-foot"><button class="btn primary" type="button" id="duGo">' + (label || (net ? 'Next' : 'Find a visitor')) + '</button><button class="btn" type="button" id="duAuto">Pick for me</button></div>');
  const draw = () => { const s = DU.sum(T3); $('#duCount').innerHTML = '<b>' + T3.length + ' of 3 cards</b><b class="' + (s > cap ? 'over' : '') + '">' + s + ' of ' + cap + ' stars' + (s > cap ? ', too many' : '') + '</b>' + (duelPal(T3) ? '<b class="pal">' + signOf(duelPal(T3)) + ' ' + duelPal(T3).ids.map(id => CH[id].name).join(' and ') + ' +' + Math.round(CFG.duel.friends * 100) + '%</b>' : '');
    dlgB.querySelectorAll('[data-t]').forEach(b => { const on = T3.some(c => c.id === b.dataset.t); b.setAttribute('aria-pressed', on); }); $('#duGo').disabled = !DU.legal(T3); };
  $('#duPick').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; const c = L.find(x => x.id === b.dataset.t), at = T3.indexOf(c); if (at >= 0) T3 = T3.filter(x => x !== c); else if (T3.length < 3) T3 = T3.concat(c); else { $('#duCount').innerHTML = '<b class="over">You have 3 cards. Tap one of them to take it out first.</b>'; AU.bad(); return; } AU.tick(); draw(); });
  onDlg('#dClose', () => dlg.close()); const au = onDlg('#duAuto', () => { T3 = sug; draw(); }); au.disabled = !sug; onDlg('#duGo', () => { if (!DU.legal(T3)) return; act({ a: 'team', l: T3.map(c => c.id) }); if (go) go(T3); else if (net) NET.lobby(T3); else startDuel(T3); }); draw(); dlg.scrollTop = 0;
}
async function duelOnline() {                         // needs an ID and a connection first
  AU.unlock(); const b = $('#netBtn'); b.disabled = true; const ok = await NET.ready(); renderDuel(true); if (dlg.open) return; if (!ok) { toast('Online duels cannot be reached right now'); return; } if (!NET.me()) { NET.askNew(false, () => { if (NET.me()) pickTeam(true); }); return; } pickTeam(true);
}
function startDuel(raw, net, left, again) {           // net: the real player from online.js, left: tells the server when this player goes away, again: the cards of the visitor from before, for a rematch
  const full = c => Object.assign({}, CH[c.id], c), team = net ? net.view.me.map(full) : bond(raw);
  if (stopGame) return; AU.unlock(); openDlg('Card duel', '<div class="panel-head"><h3>Card duel</h3><button class="btn quiet" type="button" id="dQuit">Leave</button></div><div class="du" id="duHost"></div>'); onDlg('#dQuit', () => dlg.close()); dlg.scrollTop = 0;
  const look = (c, foe) => { const dark = !FOUND[c.id]; return { name: dark ? 'Mystery' : c.name, dark, tag: foe ? (net && c.lv > 1 ? '<i class="du-star lv">Lv ' + c.lv + '</i>' : '') : lvTag(c.id) + (c.pal ? '<i class="du-pal" title="' + pairName(palOf(c.id)) + '">' + signOf(palOf(c.id)) + '</i>' : ''), pic: shot(c, foe), bg: RAR[RI[c.r]].hex, stars: CFG.duel.cost[c.r] }; };       // someone the player has not met yet stays a dark shape
  duelRedraw = false; let stop = null; const mine = stopGame = () => { if (stop) stop(); if (left) left(); if (duelRedraw) { duelRedraw = false; afterChange(); } };          // it is there before the duel starts, because the other player may have gone already. Then the duel is over at once, and the window with the result has its own
  const foe = net ? net.view.foe.map(full) : again || DU.visitor(team); stop = SUP.duel.run($('#duHost'), { rules: DU, team, net, foe, same: !!again, smart: CFG.duel.smart[duelLevel()], level: net ? 'Level ' + net.lv : LEVELS[duelLevel()], calm: RM, rand: randInt, AU, buzz, look, lost: () => { endGame(); openDlg('Duel over', '<div class="win"><h3>The connection broke</h3><p>This duel could not go on. You lost nothing.</p><button class="btn primary" type="button" id="dClose">Close</button></div>'); onDlg('#dClose', () => dlg.close()).focus(); }, end: (win, gone) => endDuel(win, raw, net, gone, foe) });
  if (stopGame !== mine) stop();
}
function endDuel(win, team, net, gone, foe) {                    // pays at once, then hands back what the last button opens
  const r = net ? act({ a: 'net', d: net.duel, end: win ? 'won' : gone === 'me' ? 'left' : 'lost' }) : win ? act({ a: 'vis' }) : NOT, paid = r.paid, news = newsTxt(r), got = r.xp; if (net && win && NET.me()) NET.me().wins++; duelRedraw = r.ok;      // the server asks its referee how a duel against a real player ended. The coins on screen wait for the end of the fight, or they would give the winner away
  const btn = (id, text, cls) => '<button class="btn ' + (cls || '') + '" type="button" id="' + id + '">' + text + '</button>', next = btn('dAgain', net ? 'Next player' : 'Next visitor', gone ? 'primary' : net ? 'quiet' : ''), pal = net && net.view.rel !== 'friend' ? btn('dPal', 'Add friend') : '';
  const show = (T, now) => {                             // T: the team for the rematch. now: back from picking another one, so the other player is asked at once
    openDlg(win ? 'You won' : 'Duel over', '<div class="win"><div class="du-team' + (win && !now ? ' hop' : '') + '">' + T.map(c => '<img alt="" src="' + shot(c) + '">').join('') + '</div><h3>' + (win ? 'You won the duel' : 'So close') + '</h3>' + (win ? '<ul>' + (paid ? '<li>' + COIN + CFG.duel.kaudi + ' Kaudi</li>' : '<li>Just for fun, well played</li>') + (got ? '<li>+' + got + ' XP</li>' : '') + news.map(s => '<li>' + s + '</li>').join('') + '</ul>' + (net ? '<p>' + (gone === 'foe' ? NET.esc(net.name) + ' left the duel.' : 'You beat ' + NET.esc(net.name) + '!') + '</p>' : '') : net ? '<p>' + (gone === 'me' ? 'You left the duel.' : NET.esc(net.name) + ' won this time. You lost nothing' + (got ? ' and got ' + got + ' XP' : '') + '.') + '</p>' : '<p>The visitor won this time. You lost nothing. Try again, or play the next one.</p>')
      + '<div class="dlg-foot">' + (gone ? next : btn('dRe', 'Rematch', 'primary')) + (net ? pal : next) + '</div>' + (net ? '<p class="id-say" id="idSay" role="status"></p>' : '') + '<div class="dlg-foot">' + (net && !gone ? next : '') + btn('dTeam', 'Change team', 'quiet') + btn('dClose', 'Close', 'quiet') + '</div>' + (net ? '<button class="lnk" type="button" id="dRep">Report ' + NET.esc(net.name) + '</button>' : '') + '</div>');
    onDlg('#dClose', () => dlg.close()); const go = onDlg('#dAgain', () => (net ? NET.lobby(T) : startDuel(T))); (dlgB.querySelector('#dRe') || go).focus();
    if (net) NET.after(net, T, show, now); else { onDlg('#dRe', () => startDuel(T, null, null, foe)); onDlg('#dTeam', () => pickTeam()); }
  };
  return () => { endGame(); if (win) { AU.win(); buzz([20, 30, 40, 30, 60]); } else AU.lose(); show(team); };
}

/* ---------- shop ---------- */
const priceOf = r => (r === 'special' ? { hearts: CFG.specialHearts } : { kaudi: CFG.eggPrice[r] });          // Takku and Ary only ever cost Hearts
const canPay = p => (p.hearts ? W.hearts >= p.hearts : W.kaudi >= p.kaudi);
const priceTag = p => (p.hearts ? hearts(p.hearts) : money(p.kaudi));
let armed = null;                                     // expensive things ask for a second tap
function arm(b, p) {
  if (armed && armed.b === b) { clearTimeout(armed.t); armed = null; return true; }
  if (!p.hearts && p.kaudi <= CFG.eggPrice.rare) return true;
  if (armed) { clearTimeout(armed.t); armed.off(); }
  b.textContent = 'Tap again'; const off = () => { armed = null; renderShop(); }; armed = { b, off, t: setTimeout(off, 3500) }; return false;
}
function buildShop() {
  $('#goods').innerHTML = RAR.map(r => '<div class="good">' + eggSvg(r.id) + '<div><b>' + r.name + ' egg</b><small data-own="' + r.id + '"></small></div><button class="btn" type="button" data-buy="' + r.id + '"></button>' + (r.id === 'special' ? '<div id="shopHearts"></div>' : '') + '</div>').join('');
}
function showOdds() {                                 // every random thing in the game, worked out from the same numbers the game uses
  const pct = n => +n.toFixed(2) + '%', row = (a, b) => '<div><dt>' + a + '</dt><dd>' + b + '</dd></div>', nice = { kaudi: 'Kaudi', egg: 'An egg', gems: 'Gems' };
  const nestRows = Object.keys(CFG.nestOdds).map(r => row(RAR[RI[r]].name + (r === 'special' ? ' (Takku or Ary)' : ''), +(CFG.nestOdds[r] / 1000).toFixed(3) + '%')).join('');
  const chest = (t, h) => { const s = Object.values(t.kind).reduce((a, b) => a + b), e = Object.values(t.egg).reduce((a, b) => a + b);
    return '<h4>' + h + '</h4><dl class="odds">' + row(nice.kaudi + ' (' + t.kaudi.join(' to ') + ')', pct(t.kind.kaudi / s * 100)) + Object.keys(t.egg).map(r => row(RAR[RI[r]].name + ' egg', pct(t.kind.egg / s * t.egg[r] / e * 100))).join('') + '</dl>'; };
  openDlg('All chances', '<div class="panel-head"><h3>All chances</h3><button class="btn quiet" type="button" id="dClose">Close</button></div><h4>A nest egg</h4><dl class="odds">' + nestRows + '</dl><p class="sub">After ' + (CFG.nestGuarantee - 1) + ' nest eggs in a row below Epic, the next one is at least Epic. In a new game the first and third eggs are always Common and the second is at least Uncommon. While the tutorial runs, the story chooses who is in the first and third, and nobody comes twice.</p><h4>Who is inside</h4><dl class="odds">' + RAR.filter(r => r.id !== 'special').map(r => { const n = CHARS.filter(c => c.r === r.id).length; return row(r.name + ': each of ' + n + ' characters', pct(100 / n)); }).join('') + row('Special: Takku or Ary', '50% each') + '</dl><p class="sub">If you already have one of Takku and Ary, your next Special egg is always the other.</p>'
    + '<h4>Finding a chest after a win</h4><dl class="odds">' + row('Each paid win', pct(CFG.play.chest * 100)) + '</dl>' + chest(CFG.chest, 'Inside a chest') + '<h4>The daily wheel</h4><dl class="odds">' + WHEEL.odds(row) + '</dl>');
  onDlg('#dClose', () => dlg.close()).focus(); dlg.scrollTop = 0;
}
let shopSeg = 'eggs';
const costOf = p => RU.priceOf(D, p), freeNow = p => !costOf(p);
function renderShop() {
  const gift = PIECES.some(p => freeNow(p) && !X.own.includes(p.id)); const shopOn = isOpen('shop'), dressOn = isOpen('clothes'); $('#shopDot').hidden = !gift || !dressOn || !shopOn || guideOn(); $('#segDot').hidden = !gift || !dressOn; $('#shopLock').hidden = shopOn; $('#shopLock').innerHTML = shopOn ? '' : lockCard('shop'); $('#shopSeg').hidden = !shopOn;
  document.querySelectorAll('#shopSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.seg === shopSeg)); $('#eggShop').hidden = !shopOn || shopSeg !== 'eggs'; $('#rackShop').hidden = !shopOn || shopSeg !== 'clothes'; $('#rackSub').hidden = !dressOn;
  if (shopSeg === 'clothes' && document.body.dataset.tab === 'shop') $('#rack').innerHTML = !dressOn ? lockCard('clothes') : SLOTS.map(s => '<h4>' + s.name + '</h4><div class="rack">' + PIECES.filter(p => p.slot === s.id).map(p => pieceTile(p, X.own.includes(p.id) ? 'Yours' : '')).join('') + '</div>').join('');
  RAR.forEach(r => { const b = $('[data-buy="' + r.id + '"]'), p = priceOf(r.id); $('[data-own="' + r.id + '"]').textContent = (r.id === 'special' ? 'Takku or Ary inside. ' : '') + (INV[r.id] ? 'You have ' + INV[r.id] : 'You have none'); if (armed && armed.b === b) return; b.innerHTML = priceTag(p); b.disabled = !canPay(p); }); $('#shopHearts').innerHTML = heartBox(HEART_WHY);
}
function buyEgg(r, b) {
  adoptPending(false); const p = priceOf(r); if (!isOpen('shop') || !canPay(p)) { renderShop(); return; } if (!arm(b, p)) return;
  if (!act({ a: 'buy', r }).ok) { renderShop(); return; } afterChange(); AU.unlock(); AU.ding(); buzz(20); toast(RAR[RI[r]].name + ' egg added to your eggs');
}

/* ---------- the dressing room: try anything on, wear what you own, buy the rest ---------- */
const pieceTile = (p, mark, on) => '<button class="alb piece" type="button" data-p="' + p.id + '"' + (on === undefined ? '' : ' aria-pressed="' + on + '"') + '><img alt="" src="' + pieceShot(p) + '"><span>' + p.name + '</span><small>' + (mark || (costOf(p) ? money(costOf(p)) : 'Free')) + '</small></button>';
let FITTING = null, lastDressed = '';                 // FITTING: the turning model in the open dressing room
const wearNow = (id, slot, piece) => act({ a: 'wear', id, s: slot, p: piece });          // piece: '' takes it off
const buyPiece = p => X.own.includes(p.id) || act({ a: 'piece', id: p.id }).ok;          // true when it is theirs now
function openRoom(id, piece) {
  const L = CHARS.filter(c => FOUND[c.id]); if (!L.length || stopGame) return; let at = Math.max(0, L.findIndex(c => c.id === (id || lastDressed))), trial = piece && !X.own.includes(piece) ? PIECE[piece] : null, slot = piece ? PIECE[piece].slot : 'hat', sure = 0, sureT = 0, held = null;
  openDlg('Dressing room', '<div class="panel-head"><h3>Dressing room</h3><button class="btn quiet" type="button" id="dClose">Close</button></div><div class="dr-stage"><canvas id="drPic" width="480" height="480" role="img"></canvas><button class="btn dr-nav" type="button" id="drPrev" aria-label="Previous character">‹</button><b id="drName" role="status"></b><button class="btn dr-nav" type="button" id="drNext" aria-label="Next character">›</button></div><div class="seg" id="drSlots" role="group" aria-label="Places to wear something">'
    + SLOTS.map(s => '<button type="button" data-s="' + s.id + '">' + s.name + '</button>').join('') + '</div><div class="rack" id="drRack"></div><div class="dr-foot"><p class="sub" id="drSay" role="status"></p><button class="btn primary" type="button" id="drBuy"></button></div>');
  const cv = $('#drPic'), scn = new T.Scene(), cm = new T.PerspectiveCamera(26, 1, 0.1, 20), sun = new T.DirectionalLight(0xffffff, 0.62); sun.position.set(3, 6, 5); scn.add(new T.AmbientLight(0xffffff, 0.5), sun); cm.position.set(0, 1.35, 6.3); cm.lookAt(0, 1.02, 0);
  FITTING = { cv, x: cv.getContext('2d'), scn, cm, m: null, yaw: 0.3, spin: RM ? 0 : 0.7, pop: 1 };
  const model = pop => { const F = FITTING, c = L[at], w = Object.assign({}, wornBy(c.id)); if (trial) w[trial.slot] = trial.id; if (F.m) scn.remove(F.m); F.m = buildChar(c, false, w); scn.add(F.m); F.pop = pop && !RM ? 0 : 1; F.shown = null; };
  const calm = () => { sure = 0; clearTimeout(sureT); };
  const draw = () => {
    const c = L[at], w = wornBy(c.id), mine = p => X.own.includes(p.id); lastDressed = c.id; $('#drName').textContent = c.name; cv.setAttribute('aria-label', c.name + ' trying on clothes'); $('#drPrev').hidden = $('#drNext').hidden = L.length < 2;
    dlgB.querySelectorAll('[data-s]').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === slot)); const now = trial && trial.slot === slot ? trial.id : w[slot] || '';
    $('#drRack').innerHTML = '<button class="alb piece" type="button" data-p="" aria-pressed="' + !now + '"><span class="q" aria-hidden="true">' + (slot === 'hat' && lvOf(c.id) >= 10 ? '♛' : '✕') + '</span><span>Own look</span><small>' + (w[slot] ? 'Take off' : 'Now') + '</small></button>' + PIECES.filter(p => p.slot === slot).map(p => pieceTile(p, w[slot] === p.id ? 'Wearing' : mine(p) ? 'Yours' : '', now === p.id)).join('');
    const b = $('#drBuy'), n = trial ? costOf(trial) : 0, short = n - W.kaudi; b.hidden = !trial; $('#drSay').textContent = !trial ? 'Tap a piece to try it on. Everything you buy fits everyone, even at the same time.' : short > 0 ? 'You need ' + num(short) + ' more Kaudi for the ' + trial.name + '.' : 'Only trying on. ' + trial.name + ' is not yours yet.';
    if (trial) { b.disabled = short > 0; b.innerHTML = sure ? 'Tap again to buy' : n ? 'Buy&nbsp;' + money(n) : 'Take it, it is free'; }
  };
  const go = d => { at = (at + d + L.length) % L.length; calm(); AU.tick(); model(true); draw(); };
  onDlg('#dClose', () => dlg.close()); onDlg('#drPrev', () => go(-1)); onDlg('#drNext', () => go(1));
  onDlg('#drSlots', e => { const b = e.target.closest('[data-s]'); if (!b) return; slot = b.dataset.s; calm(); if (trial) { trial = null; model(); } AU.tick(); draw(); });
  onDlg('#drRack', e => { const b = e.target.closest('[data-p]'); if (!b) return; const p = PIECE[b.dataset.p]; calm(); if (p && !X.own.includes(p.id)) { trial = p; AU.flip(); } else { trial = null; wearNow(L[at].id, slot, p ? p.id : ''); AU.pop(); buzz(12); } model(true); draw(); const f = dlgB.querySelector('#drRack [data-p="' + (p ? p.id : '') + '"]'); if (f) f.focus({ preventScroll: true }); });
  onDlg('#drBuy', () => {
    if (!trial) return; if (costOf(trial) > CFG.eggPrice.rare && !sure) { sure = 1; sureT = setTimeout(() => { sure = 0; if (FITTING && FITTING.cv === cv) draw(); }, 3500); draw(); return; }
    const p = trial; calm(); if (!buyPiece(p)) { draw(); return; } trial = null; wearNow(L[at].id, p.slot, p.id); renderPurse(); AU.reveal(3); buzz([20, 30, 40]); model(true); FITTING.whirl = RM ? 0 : 1; draw(); $('#drSay').textContent = 'New: ' + p.name + '! ' + L[at].name + ' loves it.'; $('#dClose').focus({ preventScroll: true });
  });
  cv.addEventListener('pointerdown', e => { held = e.clientX; FITTING.held = true; try { cv.setPointerCapture(e.pointerId); } catch (_) {} }); cv.addEventListener('pointermove', e => { if (held === null || !FITTING) return; FITTING.yaw += (e.clientX - held) * 0.012; held = e.clientX; }); ['pointerup', 'pointercancel'].forEach(k => cv.addEventListener(k, () => { held = null; if (FITTING) FITTING.held = false; }));
  dlgDone = () => { calm(); FITTING = null; redress(); renderFound(); renderCafe(true); renderShop(); }; model(); draw(); dlg.scrollTop = 0;
}
function stepRoom(dt) {                               // the café or egg behind the dialog rests meanwhile, so phones only draw one scene
  const F = FITTING; if (!F.held) F.yaw += dt * F.spin * (1 + (F.whirl || 0) * 9); F.whirl = Math.max(0, (F.whirl || 0) - dt * 1.4); F.pop = Math.min(1, F.pop + dt * 3.2);
  const k = F.pop < 1 ? 0.86 + 0.14 * backOut(F.pop) : 1, sig = F.yaw + '|' + k; if (sig === F.shown) return; F.shown = sig; F.m.rotation.y = F.yaw; F.m.scale.setScalar(k); if (F.m.userData.orbit) F.m.userData.orbit.rotation.y = S.t * 0.9 * (RM ? 0 : 1);
  if (!shotR) snap(CHARS[0], 192, true); if (shotR.domElement.width !== 480) shotR.setSize(480, 480, false); shotR.render(F.scn, F.cm); F.x.clearRect(0, 0, 480, 480); F.x.drawImage(shotR.domElement, 0, 0);
}

/* ---------- album: small pictures are taken from the 3D models the first time they are needed ---------- */
const SHOTS = {}; let shotR = null;
function shot(c, plain) { const k = c.id + (plain ? 0 : lookOf(c.id)); return SHOTS[k] || (SHOTS[k] = snap(c, 192, plain).toDataURL('image/png')); }      // plain: without the outfit, for a visitor's card
function snap(c, px, plain) {
  if (!shotR) shotR = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  shotR.setSize(px, px, false);
  return snapIt(buildChar(c, plain), px, 0.25);
}
function pieceShot(p) {                               // one piece of clothing by itself
  if (SHOTS[p.id]) return SHOTS[p.id]; const g = new T.Group(); WEAR.put(g, { kind: 'Human' }, p.slot, p.id); if (!shotR) snap(CHARS[0], 192, true); shotR.setSize(192, 192, false); return SHOTS[p.id] = snapIt(g, 192, p.slot === 'back' ? (p.id === 'pack' ? 0.5 : Math.PI + 0.4) : 0.3, true).toDataURL('image/png');
}
function snapIt(m, px, yaw, mid) {                    // mid: put it in the middle, a character stands on its own spot
  const s = new T.Scene(), cm = new T.PerspectiveCamera(26, 1, 0.1, 20), orb = m.userData.orbit, hold = orb && orb.parent; s.add(new T.AmbientLight(0xffffff, 0.5)); const l = new T.DirectionalLight(0xffffff, 0.62); l.position.set(3, 6, 5); s.add(l);
  m.rotation.y = yaw; s.add(m); if (orb) hold.remove(orb); const bx = new T.Box3().setFromObject(m); if (orb) hold.add(orb); const sz = bx.getSize(new T.Vector3()), ct = bx.getCenter(new T.Vector3()); const cx = mid ? ct.x : 0, cz = mid ? ct.z : 0; cm.position.set(cx, ct.y + 0.25, cz + Math.max(sz.x, sz.y) * 2.5 + 0.4); cm.lookAt(cx, ct.y, cz); shotR.render(s, cm);
  return shotR.domElement;
}
/* a picture of the character to send to friends */
function sharePic(c) {
  const R = RAR[RI[c.r]], sp = c.r === 'special', cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350; const x = cv.getContext('2d');
  x.fillStyle = FOILS[c.r].a; x.fillRect(0, 0, 1080, 1350); x.save(); x.translate(540, 640); x.fillStyle = FOILS[c.r].b; x.globalAlpha = 0.55; for (let i = 0; i < 12; i++) { x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 1100, i * TAU / 12, (i + 0.5) * TAU / 12); x.closePath(); x.fill(); } x.restore();
  x.drawImage(snap(c, 820), 130, 250, 820, 820); x.textAlign = 'center'; x.lineJoin = 'round'; x.strokeStyle = INKC;
  fitText(x, c.name, 900, 170, 60, p => p + 'px ' + FD); x.lineWidth = 26; x.strokeText(c.name, 540, 210); x.fillStyle = '#fff'; x.fillText(c.name, 540, 210);
  rr(x, 110, 1070, 860, 200, 44); x.fillStyle = sp ? INKC : '#fff'; x.fill(); x.lineWidth = 10; x.strokeStyle = sp ? '#FFC93C' : INKC; x.stroke();
  x.fillStyle = sp ? '#FFC93C' : INKC; x.font = '58px ' + FD; x.fillText(R.name + ' find in SupEggs', 540, 1158); x.font = '800 36px ' + FB; x.fillText(CFG.siteUrl.replace('https://', ''), 540, 1222); return cv;
}
async function shareChar() {
  const c = S.ch; if (S.st !== 'reveal' || !c) return; const b = $('#shareBtn'); b.disabled = true;
  try {
    const blob = await new Promise(r => sharePic(c).toBlob(r, 'image/png')), file = new File([blob], 'supeggs-' + c.id + '.png', { type: 'image/png' });
    const data = { files: [file], text: 'I found ' + c.name + ' in SupEggs! ' + CFG.siteUrl };
    if (navigator.canShare && navigator.canShare(data)) await navigator.share(data);
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Picture saved. Send it to a friend'); }
  } catch (e) { if (!e || e.name !== 'AbortError') toast('Sharing did not work on this device'); } finally { b.disabled = false; }
}
function renderFound() {
  $('#foundN').textContent = Object.keys(FOUND).length + ' of ' + CHARS.length; $('#crumbN').innerHTML = CRUMB + crumbTxt(X.crumbs); if (document.body.dataset.tab !== 'album') return;
  $('#album').innerHTML = RAR.map(r => { const L = CHARS.filter(c => c.r === r.id);
    return '<div class="alb-row"><div class="alb-head"><span class="pill ' + r.id + '">' + r.name + '</span><span>' + L.filter(c => FOUND[c.id]).length + ' of ' + L.length + (r.id === 'special' || X.pages.includes(r.id) ? '' : ' for ' + CFG.pageGems + ' Gems') + '</span></div><div class="alb-grid">'
      + L.map(c => (FOUND[c.id] ? '<button class="alb" type="button" data-c="' + c.id + '" aria-label="' + c.name + ', found ' + FOUND[c.id] + ' times, level ' + lvOf(c.id) + '. Show card" style="background:' + r.hex + ';color:#3A1C12"><img alt="" src="' + shot(c) + '"><span>' + c.name + '</span>' + (FOUND[c.id] > 1 ? '<i>×' + FOUND[c.id] + '</i>' : '') + (lvOf(c.id) > 1 ? '<em>Lv ' + lvOf(c.id) + '</em>' : '') + '</button>'
        : '<button class="alb miss' + (X.crumbs >= CFG.makeCost[r.id] ? ' can' : '') + '" type="button" data-m="' + c.id + '" aria-label="' + (r.id === 'special' ? c.name + ', not found yet' : 'Not found yet. Make for ' + crumbTxt(CFG.makeCost[r.id])) + '"><span class="q">' + eggSvg(r.id) + '</span><span class="mk">' + (r.id === 'special' ? c.name : CRUMB + CFG.makeCost[r.id]) + '</span></button>')).join('') + '</div></div>'; }).join('');
}
function viewChar(id) {
  const c = CHARS.find(k => k.id === id); if (!c || !FOUND[id]) return; if (!idleNow()) { toast('Finish the egg you are opening first'); return; }
  AU.unlock(); S.back = { rar: S.rar, preview: S.preview, empty: S.st === 'empty' }; reveal(c);
}

function levelUp(id) {                                 // spends the crumbs, returns what is new, or null when it did not happen
  if (!act({ a: 'up', id }).ok) return null; renderPurse(); return LV_NEW[lvOf(id)] || '';
}
function askLevel(id, news) {
  const c = CH[id], lv = lvOf(id), max = lv >= LV.max, cost = lvCost(c), can = X.crumbs >= cost, next = Object.keys(LV_NEW).find(n => n > lv); if (!dlg.open) dlgDone = () => { redress(); renderFound(); };
  openDlg('Level up', '<div class="win"><img class="lv-pic' + (news === undefined ? '' : ' pop') + '" alt="" src="' + shot(c) + '"><h3>' + c.name + ', level ' + lv + '</h3><span class="lv-bar" aria-hidden="true">' + Array.from({ length: LV.max }, (_, i) => '<i class="' + (i < lv ? 'on' : '') + (LV_NEW[i + 1] ? ' gift' : '') + '"></i>').join('') + '</span>'
    + (news ? '<p class="lv-new"><b>New: ' + news + '!</b>' + (lv === 5 ? '<br>Tap ' + c.name + ' in the café to see it.' : '') + '</p>' : '') + '<p>' + (lv > 1 ? 'Duel numbers +' + Math.round((lv - 1) * LV.bonus * 100) + '%. ' : 'Each level adds ' + Math.round(LV.bonus * 100) + '% to the duel numbers. ') + (max ? 'This is the highest level!' : 'Next surprise at level ' + next + ': ' + LV_NEW[next] + '.') + '</p>' + (max ? '' : '<p>' + (can ? 'You have ' + crumbTag(X.crumbs) + '.' : 'You need ' + crumbTag(cost) + ' and have ' + num(X.crumbs) + '. Duplicates and daily tasks give more.') + '</p>')
    + '<div class="dlg-foot">' + (max ? '' : '<button class="btn primary" type="button" id="dUp"' + (can ? '' : ' disabled') + '>Level up<span class="cost">' + CRUMB + num(cost) + '</span></button>') + '<button class="btn" type="button" id="dClose">Close</button></div></div>');
  onDlg('#dClose', () => dlg.close()); const up = onDlg('#dUp', () => { const n = levelUp(id); if (n === null) { askLevel(id); return; } if (n) { AU.reveal(3); buzz([20, 30, 40]); } else { AU.pop(); AU.good(); buzz(15); } askLevel(id, n); }); (up && can ? up : dlgB.querySelector('#dClose')).focus();
}

function askMake(id) {                                // spend crumbs on a character you are missing
  const c = CHARS.find(k => k.id === id); if (!c || FOUND[id]) return; const cost = CFG.makeCost[c.r], R = RAR[RI[c.r]], can = cost && X.crumbs >= cost;
  openDlg('Make a character', '<div class="win">' + eggSvg(c.r) + '<h3>' + (cost ? 'Mystery ' + R.name : c.name) + '</h3><p>' + (!cost ? 'Takku and Ary only come out of Special eggs. Any egg in your nest could be one, and the shop has one for ' + hearts(CFG.specialHearts) + '.' : can ? 'Make this character? You have ' + crumbTag(X.crumbs) + '.' : 'You need ' + crumbTag(cost) + ' and have ' + num(X.crumbs) + '. Duplicates turn into crumbs, and rarer ones give more.') + '</p>' + (cost ? '' : heartBox(HEART_WHY)) + '<div class="dlg-foot">' + (can ? '<button class="btn primary" type="button" id="dMake">Make it<span class="cost">' + CRUMB + num(cost) + '</span></button>' : '') + '<button class="btn" type="button" id="dClose">Close</button></div></div>');
  onDlg('#dClose', () => dlg.close());
  onDlg('#dMake', () => {
    if (!idleNow()) { dlg.close(); toast('Finish the egg you are opening first'); return; }
    const r = act({ a: 'make', id }), news = newsTxt(r); if (!r.ok) { dlg.close(); renderFound(); return; } renderPurse(); renderShop(); dlg.close(); renderFound(); viewChar(id); const rn = $('#rvNew'); rn.textContent = 'New'; rn.classList.add('new'); rn.hidden = false; S.news = news;
  });
}

$('#tillBtn').addEventListener('click', collect);
$('#guestBtn').addEventListener('click', () => { AU.unlock(); askGuest(); });
$('#skipBtn2').addEventListener('click', guideEnd); $('#tutBtn').addEventListener('click', () => { AU.unlock(); tutorial(); });
$('#bestBtn').addEventListener('click', () => { adoptPending(false); act({ a: 'jobs', l: bestTeam(FOUND, X.friends) }); renderCafe(true); if (ROOM) ROOM.cheer(); toast('Your best team is on the job'); });
$('#jobs').addEventListener('click', e => { const b = e.target.closest('[data-job]'); if (b) pickWorker(+b.dataset.job); });
$('#dayFab').addEventListener('click', openDaily);
['scroll', 'pageshow'].forEach(n => window.addEventListener(n, () => { const s = window.scrollY > 24, L = document.body.classList; if (s === L.contains('scrolled')) return; L.toggle('scrolled', s); NET.pals.place(); }, { passive: true }));      // the picture went up and there is text behind the two buttons now, see .fabs in style.css
$('#oddsBtn').addEventListener('click', showOdds);
$('#lvBtn').addEventListener('click', () => { if (S.st === 'reveal' && S.view) { AU.unlock(); askLevel(S.ch.id); } });
$('#dressBtn').addEventListener('click', () => { if (S.st === 'reveal' && S.view) { AU.unlock(); openRoom(S.ch.id); } });
$('#shareBtn').addEventListener('click', shareChar);
$('#shopSeg').addEventListener('click', e => { const b = e.target.closest('[data-seg]'); if (!b) return; shopSeg = b.dataset.seg; AU.tick(); renderShop(); });
$('#rack').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; AU.unlock(); if (!Object.keys(FOUND).length) { toast('Open an egg first, then you have someone to dress'); return; } openRoom(null, b.dataset.p); });
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.tab); });
$('#games').addEventListener('click', e => { const b = e.target.closest('.game'); if (b && !b.disabled) startGame(b.dataset.g); });
$('#duelBtn').addEventListener('click', () => pickTeam()); $('#netBtn').addEventListener('click', duelOnline); $('#meBtn').addEventListener('click', () => { AU.unlock(); openMe(); });
$('#clkPlay').addEventListener('click', () => setTab('play'));
$('#playGo').addEventListener('click', e => setTab(e.currentTarget.dataset.to));
$('#goods').addEventListener('click', e => { const b = e.target.closest('[data-buy]'); if (b && !b.disabled) buyEgg(b.dataset.buy, b); });
$('#album').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) viewChar(b.dataset.c); const m = e.target.closest('[data-m]'); if (m) askMake(m.dataset.m); });
/* installing: Android asks by itself, an iPhone has to be told where the button is */
let installEvt = null; const UA = navigator.userAgent, IOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), INSTALLED = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches || document.referrer.startsWith('android-app://');          // the last one: opened by the app from the store
if (!INSTALLED && (IOS || /Android/.test(UA))) $('#installBtn').hidden = false;
function installHelp() {
  const m = NET.me(), had = Object.keys(FOUND).length > 0;
  // on an iPhone the game on the home screen keeps its own save, apart from the one in the browser. The ID carries it over
  const move = !IOS ? '' : m ? '<p>The new icon starts empty. Open it, choose <b>I already have an ID</b> and log in as <b>' + NET.esc(m.name) + '</b> with your password. Then your game is back.</p>' + (m.pass === true ? '' : '<button class="btn" type="button" id="inPass">First choose a password</button>')
    : had ? '<p>The new icon starts with a new game. Create your ID there, then you can play it on any phone.</p>' : '';
  openDlg('Install SupEggs', '<div class="win"><div class="on-egg">' + eggSvg('plain') + '</div><h3>Put SupEggs on your phone</h3>' + move + '<ol class="in-steps">' + (IOS
    ? '<li>Tap the <b>Share</b> button of your browser, the square with an arrow. If you cannot see it, tap the three dots first.</li><li>Choose <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>.</li>'
    : '<li>Open the menu of your browser, often three dots.</li><li>Choose <b>Install app</b> or <b>Add to Home screen</b>.</li>') + '</ol><p>Opened from another app and cannot find it? Open ' + CFG.siteUrl.replace('https://', '') + ' in ' + (IOS ? 'Safari' : 'Chrome') + ' first.</p><button class="btn primary" type="button" id="dClose">Close</button></div>');
  onDlg('#dClose', () => dlg.close()); onDlg('#inPass', () => NET.askPass(installHelp));
}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#installBtn').hidden = false; fitBar(); });
window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; fitBar(); });
$('#installBtn').addEventListener('click', async () => { AU.unlock(); if (!installEvt) { if (!stopGame) installHelp(); return; } installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#installBtn').hidden = true; fitBar(); });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});

/* ---------- input ---------- */
['pointerup', 'touchend', 'click', 'keydown'].forEach(k => document.addEventListener(k, () => AU.unlock(), { capture: true, passive: true }));      // phones only allow sound once a finger is lifted
document.addEventListener('visibilitychange', () => { if (document.hidden) AU.rest(); else if (AU.ok()) AU.unlock(); });      // silent in the background
function onTap(x, y) { if (cafeOn()) cafeTap(x, y); else if (S.st === 'foil') pushPeel(0.1); else if (S.st === 'choc') startHit(x, y); else if (S.st === 'wait') pokeLocked(); }
canvas.addEventListener('pointerdown', e => { AU.unlock(); S.drag = { x: e.clientX, y: e.clientY, moved: 0, t: performance.now() }; if (S.st === 'reveal') holdStart(e.clientX, e.clientY); try { canvas.setPointerCapture(e.pointerId); } catch (_) {} });
canvas.addEventListener('pointermove', e => { const d = S.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy); if (!cafeOn()) onDrag(dx, dy); });
const endDrag = (e, tap) => { holdEnd(); const d = S.drag; S.drag = null; if (d && tap && d.moved < 10 && performance.now() - d.t < 450) onTap(e.clientX, e.clientY); };
canvas.addEventListener('pointerup', e => endDrag(e, true)); canvas.addEventListener('pointercancel', e => endDrag(e, false));
canvas.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (cafeOn()) $(guideOn() ? '#guideBtn' : '#tillBtn').click(); else if (S.st === 'wait') pokeLocked(); else actBtn.click(); } });
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
document.addEventListener('keydown', e => {
  if (S.st !== 'reveal' || dlg.open) return;
  if (e.key === 'Escape') { closeReveal(); return; }
  const a = ARROWS[e.key]; if (a && S.cardOn) { e.preventDefault(); nudgeCard(a[0], a[1]); }
});
actBtn.addEventListener('click', () => { AU.unlock(); if (S.st === 'foil') pushPeel(0.14); else if (S.st === 'choc') startHit(null); });
$('#closeBtn').addEventListener('click', closeReveal);
function showSound() { const b = $('#soundBtn'); b.setAttribute('aria-pressed', String(AU.on)); b.title = AU.on ? 'Sound on' : 'Sound off'; $('#sndOn').toggleAttribute('hidden', !AU.on); $('#sndOff').toggleAttribute('hidden', AU.on); }
$('#soundBtn').addEventListener('click', e => { AU.unlock(); AU.setOn(!AU.on); showSound(); lsSet(SOUND_KEY, AU.on ? '1' : '0'); });
$('#nest').addEventListener('click', e => { if (!e.target.closest('button') || !idleNow() || !P.nest.length) return; AU.unlock(); loadEgg(P.nest[0], false, true); stageEl.scrollIntoView({ block: 'nearest', behavior: RM ? 'auto' : 'smooth' }); });
['#tray', '#trayPrev'].forEach(sel => $(sel).addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b || b.disabled) return; AU.unlock(); loadEgg(b.dataset.r, !!b.dataset.pv); }));
$('#testSwitch').addEventListener('change', e => {       // owner-only: lets the look-only eggs be opened; nothing from them is saved
  if (!idleNow()) { e.currentTarget.checked = TEST; return; }
  TEST = e.currentTarget.checked; if (S.preview) loadEgg(S.rar, true); else updateTray();
});
async function cheat(fn, said) {                      // changes the game from outside the rules. With an ID only the test server on this PC goes along with it (tools/dev_server.py), the real one never does
  if (!DEV || !TEST || SHOW || !idleNow()) return; adoptPending(false); fn();
  if (STORE.uid) try { const s = JSON.parse(JSON.stringify(D)); await NET.push(); remote((await NET.call('test', { save: s })).save); } catch (e) { say('That did not work: ' + e.text); return; } else { STORE.rev++; saveProgress(); }
  refreshAll(); renderMe(); say(said);
}
$('#refillBtn').addEventListener('click', () => cheat(() => { Object.assign(P, { nest: RU.newGame(nowMs()).p.nest, nextAt: 0 }); }, 'The nest is full again.'));
const say = s => { $('#toolMsg').textContent = s; };       // owner tools answer next to their buttons, the stage may be off screen
$('#moneyBtn').addEventListener('click', () => cheat(() => { W.kaudi += 10000; W.gems += 100; W.hearts += CFG.specialHearts; X.crumbs += 100; }, 'Added to your purse.'));
$('#skipBtn').addEventListener('click', () => {
  if (!TEST || !idleNow()) return; if (!P.nextAt) { say('The nest is full, so no egg is on its way.'); return; }
  cheat(() => { P.nextAt = nowMs() + 10e3; }, 'The next egg arrives in 10 seconds.');
});
const setOpenedToday = n => { P.day = dayKey(nowMs()); P.opened = n; };
$('#day14Btn').addEventListener('click', () => cheat(() => setOpenedToday(14), 'Today is at 14 of 15. One more egg and the daily limit starts.'));
$('#newDayBtn').addEventListener('click', () => cheat(() => setOpenedToday(0), 'Today is back to 0 of 15.'));
const spinAgain = () => { X.spin = 0; if (!isOpen('wheel')) X.open.push('wheel'); };
$('#spinBtn').addEventListener('click', () => cheat(spinAgain, 'The daily wheel is ready.'));
$('#goldBtn').addEventListener('click', () => cheat(() => { spinAgain(); const n = randInt(3000); let at = 0; for (const p of CFG.wheel.prizes) { if (p.gold) break; at += p.w; } D.q.w[0] = at + n; }, 'The daily wheel is ready, and the next spin finds the golden chest.'));
let armT = 0;
$('#resetBtn').addEventListener('click', e => {           // two taps, because the viewer cannot show a confirm dialog
  if (!TEST || !idleNow()) return; const b = e.currentTarget;
  if (!armT) { b.textContent = 'Tap again to reset everything'; armT = setTimeout(() => { armT = 0; b.textContent = 'Reset everything'; }, 4000); return; }
  clearTimeout(armT); armT = 0; b.textContent = 'Reset everything'; cheat(() => put(RU.newGame(nowMs())), 'Everything was reset to a new game.');
});

/* ---------- online: see online.js ---------- */
const NET = SUP.makeOnline({ STORE, lsGet, lsSet, AU, buzz, toast, dlg, openDlg, onDlg, endGame, remote, nextUp, untold: () => lists().some(T => T.acts.length), catchUp: () => { if (SHOW) { endShow(); dlg.close(); } else adoptPending(idleNow()); }, setClock, takeSave, alone, renderSaveNote, afterChange, whole: RU.whole, openMe, today, siteUrl: CFG.siteUrl, egg: eggSvg('plain'), ids: t => t.map(c => c.id), level: myLevel, progress: () => Object.keys(FOUND).length > 0,
  onClose: f => { dlgDone = f || null; }, setStop: f => { stopGame = f; }, visitor: t => startDuel(t), netDuel: (net, team, left) => startDuel(team, net, left), changed: () => { renderSaveNote(); const m = NET.me(), b = $('#meBtn'), on = !!m && (m.free || m.pass === false || m.reports > 0); NET.pals.paint(); b.classList.toggle('news', on); b.title = !on ? '' : m.free ? 'You can pick a new name' : m.pass === false ? 'Choose a password' : 'There are new reports'; },
  startOver: () => { SHOW = null; Object.assign(STORE, { rev: 0, uid: null, pending: null, base: null }, noLists()); put(RU.newGame(nowMs())); saveProgress(); },          // after logging out: an empty game
  pickFor: (go, label) => pickTeam(true, go, label), mayDuel: () => (!isOpen('online') ? 'Duels with friends open at level ' + PL.unlock.online + '.' : Object.keys(FOUND).length < 3 ? 'Meet 3 characters first, then you can duel.' : ''), cards: () => Object.keys(FOUND).length, free: () => !dlg.open && !asking && !guideOn() && !stageEl.classList.contains('popup'),          // free: nothing is going on that an invitation would interrupt
  eggSvg, rars: RAR, has: id => X.got.includes(id), mayGive: () => STORE.booted && !STORE.pending && !dlg.open && !asking && !guideOn() && idleNow(),
  pic: id => (CH[id] ? { name: CH[id].name, pic: shot(CH[id], true) } : null),
  giftGems: CFG.giftGems, things: k => (k === 'egg' ? RAR.filter(r => r.id !== 'special' && INV[r.id] > 0).map(r => ({ id: r.id, name: r.name, n: INV[r.id], pic: '<span class="q">' + eggSvg(r.id) + '</span>' }))          // what can be given to a friend
    : k === 'char' ? (Object.keys(FOUND).length > 3 ? CHARS.filter(c => FOUND[c.id] && c.r !== 'special').map(c => ({ id: c.id, name: c.name, pic: '<img alt="" src="' + shot(c) + '">', warn: c.name + ' moves out completely' + ((X.lv[c.id] || 1) > 1 ? ', and its upgrades are lost' : '') + (C.jobs.includes(c.id) ? ', and leaves its job in your café' : '') + '.' })) : [])
    : k === 'piece' ? PIECES.filter(p => X.own.includes(p.id) && !p.free).map(p => ({ id: p.id, name: p.name, pic: '<img alt="" src="' + pieceShot(p) + '">' })) : [100, 500, 1000, 2500, 5000, 10000].filter(n => n <= W.kaudi).map(n => ({ id: 'k' + n, n0: n, name: num(n), pic: '<span class="q">' + COIN + '</span>' }))),
  moved: p => { const c = CH[p.char], w = PIECE[p.piece]; return c ? '<figure class="gf-big"><img alt="" src="' + shot(c, true) + '"><figcaption>' + c.name + ' moves in with you!</figcaption></figure>' : w ? '<figure class="gf-big"><img alt="" src="' + pieceShot(w) + '"><figcaption>' + w.name + '</figcaption></figure>' + (isOpen('clothes') ? '' : '<p>You can wear it from level ' + PL.unlock.clothes + '.</p>') : ''; },
  hold: v => { dlgHold = v; }, nameGems: CFG.nameGems, gems: () => W.gems, gemTag: gems });

/* ---------- the daily wheel: see wheel.js ---------- */
const WHEEL = SUP.makeWheel({ $, AU, buzz, RM, RU, D, rars: RAR, dlg, dlgB, openDlg, onDlg, onClose: f => { dlgDone = f; }, act, toast, num, fmt, crumbTxt, gemTxt, eggSvg, COIN, GEM, GEM_HEART, CRUMB, lockCard, now: nowMs, after: () => { afterChange(); renderFound(); },
  news: () => (NET.me() ? NET.look().then(() => true, () => false) : null),          // news: asks the server how things stand, for a player with an ID, and says if it answered
  canOpen: r => idleNow() && INV[r] > 0 && !lockInfo(nowMs(), r), openEgg: r => { setTab('eggs'); loadEgg(r, false); } });

/* ---------- frame loop ---------- */
let last = performance.now(), first = true, lastPP = -1;
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; S.t += dt; clockTick(now);
  if (eggRoot.visible) {
    S.peel += (S.peelT - S.peel) * Math.min(1, dt * 10);
    if (S.st === 'foil' && foilG) {
      poseFoil(foilG, S.peel); const pp = Math.round(S.peel * 100); if (pp !== lastPP) { lastPP = pp; setSteps(); }
      stepFoil(); if (S.peelT >= 1 && S.peel > 0.985) finishPeel();
    }
    S.crk *= Math.pow(0.02, dt); if (S.st === 'foil') AU.crinkle(S.crk > 0.03 ? S.crk : 0);
    if (S.st === 'choc' && !S.anim && S.hits && S.hits === S.nb - 1 && (S.calm += dt) > 1.15) { S.calm = 0; S.shake = Math.max(S.shake, 0.5); S.sqv += RM ? 0.3 : 1.5; if (S.knocks++ < 5) AU.shake(0.3); }      // somebody inside cannot wait for the last blow
    S.shake *= Math.pow(0.03, dt); S.yaw += S.yawV * dt; S.yawV *= Math.pow(0.05, dt);
    const sk = S.shake * (RM ? 0.3 : 1), h = dt / 2; for (let i = 0; i < 2; i++) { S.sqv += (-260 * S.sq - 13 * S.sqv) * h; S.sq += S.sqv * h; } S.kick *= Math.pow(0.004, dt); const sq = Math.max(-0.16, Math.min(0.24, S.sq)) * (RM ? 0.25 : 1);      // sq: how squashed the egg is, it springs back like jelly
    eggRoot.scale.set(1 + sq * 0.55, 1 - sq, 1 + sq * 0.55);
    eggRoot.rotation.set(Math.sin(S.t * 1.3 + 1) * 0.02, S.yaw + Math.sin(S.t * 0.6) * 0.22, Math.sin(S.t * 1.7) * 0.035 + Math.sin(S.t * 46) * sk * 0.06 + S.kick * (RM ? 0.3 : 1));
    eggRoot.position.y = Math.sin(S.t * 2.1) * 0.03 + Math.sin(S.t * 53) * sk * 0.02 - sq * 0.9; eggRoot.position.z = -Math.max(0, sq) * 0.9;
  }
  if (S.anim) { const k = S.anim.k; if (k === 'fly') stepFly(dt); else if (k === 'hit') stepHit(dt); else if (k === 'burst') stepBurst(dt); }
  stepHammer(dt); stepBang(dt); stepCracks(dt);
  if (S.st === 'reveal') stepReveal(dt);
  stepParts(dt); stageMode(); if (FITTING) stepRoom(dt); else if (stageEl.clientWidth && !WHEEL.turning()) { if (cafeOn() && ROOM) { stepCafe(dt); renderer.render(ROOM.scene, ROOM.cam); } else renderer.render(scene, cam); }          // while the daily wheel turns, everything a weak phone has goes to it
  if (first && STORE.booted) { first = false; $('#loading').hidden = true; (window.requestIdleCallback || (f => setTimeout(f, 900)))(readyHammer); }
  requestAnimationFrame(tick);
}
if (window.ResizeObserver) new ResizeObserver(() => { fit(); fitBar(); }).observe(stageEl);          // also when a scroll bar takes some of the width
window.addEventListener('resize', () => { fit(); fitBar(); });
if (DEV) $('#devPanel').hidden = false;
if (document.fonts) { document.fonts.load('40px "Lilita One"'); document.fonts.load('800 24px Nunito').then(() => { barSig = ''; fitBar(); }).catch(() => {}); }      // the cards are drawn on a canvas, so the fonts must be ready first
buildGames(); buildShop(); setTab('eggs'); renderTray(); renderPurse(); renderShop(); renderClock(true); fit(); requestAnimationFrame(tick);
if (lsGet(SOUND_KEY) === '0') { AU.setOn(false); showSound(); }
bootProgress().catch(() => { put(RU.newGame(nowMs())); if (STORE.uid) STORE.rev = 0; STORE.booted = true; }).then(() => { RU.arrive(D, nowMs()); startNext(); refreshAll(); renderMe(); if (!guideOn() && Object.keys(FOUND).length) setTab('cafe'); NET.pals.start(); NET.welcome(guideOn() && !Object.keys(FOUND).length).then(() => { setTimeout(NET.askKeep, 1500); }); });      // one question at a time: first the ID, then the storage
/* test hook, only with ?dev */
if (DEV) window.__sup = { NET, WHEEL, RU, D, act, cheat, remote, adoptPending, myLevel, xpFor, isOpen, levelUpShow, openMe, openDaily, pickTeam, saveProgress, docNow, buildChar, snapIt, snap, openRoom, wearNow, buyPiece, hasTag, fits, GUESTS, PIECES, refreshAll, guideTo, guideEnd, tutorial, startShow, endShow, show: () => SHOW, S, P, W, X, C, INV, FOUND, sharePic, collect, setJob, bestTeam, weekKey, room: () => ROOM, cafeTap, takeGift, CHARS, STORE, CFG, playCtx, startNext, loadEgg, finishGame, afterChange, setTab, shot, lockInfo, now: nowMs, peel: p => { S.peelT = p; }, hit: () => startHit(null), devReveal: r => { loadEgg(r, true); eggRoot.visible = false; reveal(); }, closeReveal, test: () => TEST, pick: (x, y) => pickTarget(x, y) };
})();
