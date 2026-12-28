/* The café room in 3D: five work stations, the characters working at them, and a few guests walking around.
   Only looks and movement live here. Jobs, wages and the till are in game.js. */
SUP.makeCafe = ({ T, part, G, buildChar, INKC, RM, font, look }) => {                  // look(c): a number that changes when the outfit does, 2 or more means they can do a backflip
  const scene = new T.Scene(); scene.background = new T.Color('#F3CFA4');
  const cam = new T.PerspectiveCamera(32, 1, 0.1, 80), LOOK = new T.Vector3(0, 0.95, -0.2), ELEV = 25 * Math.PI / 180;
  scene.add(new T.AmbientLight(0xffe6cc, 0.62)); const sun = new T.DirectionalLight(0xfff2dd, 0.6); sun.position.set(3, 7, 6); scene.add(sun);
  const BOX = new T.BoxGeometry(1, 1, 1), TAU = Math.PI * 2, room = new T.Group(); scene.add(room);
  const S = 0.62, BACK = -2.8;                       // character size, where the back wall stands

  /* ---------- walls and floor, wider than the picture so no edge ever shows ---------- */
  const canvasTex = (w, h, draw, rx, ry) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (rx) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); } return t; };
  const flat = (w, h, map) => new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }));
  const wall = flat(24, 12, canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#FBDDBE'; x.fillRect(0, 0, w, h); x.fillStyle = '#F8CDB8'; x.fillRect(0, 0, w / 2, h); x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(w / 2 - 3, 0, 6, h); x.fillRect(0, 0, 3, h); x.fillRect(w - 3, 0, 3, h); }, 20, 10));
  wall.position.set(0, 6, BACK); room.add(wall);
  const floor = flat(24, 14, canvasTex(256, 256, (x, w, h) => { const c = ['#C98A5B', '#D39767', '#BF7F50', '#CC9061']; for (let i = 0; i < 4; i++) { x.fillStyle = c[i]; x.fillRect(0, i * 64, w, 64); x.fillStyle = '#9A5E36'; x.fillRect(0, i * 64, w, 3); x.fillRect((i * 97 + 30) % w, i * 64, 3, 64); } }, 6, 5));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, BACK + 7); room.add(floor);
  const box = (par, col, p, s, ol) => part(par, BOX, col, { p, s, ol: ol === undefined ? 0.03 : ol });
  box(room, '#8A4B2C', [0, 0.45, BACK + 0.06], [24, 0.9, 0.1]); box(room, '#6E3820', [0, 0.92, BACK + 0.1], [24, 0.1, 0.16]);
  part(room, G.y, '#F7A8A0', { p: [0, 0.012, 1.75], s: [2.1, 0.02, 1.15], ol: 0.03 }); part(room, G.y, '#FFE9C9', { p: [0, 0.026, 1.75], s: [1.7, 0.02, 0.85], ol: 0 });

  // window with an evening sky
  const win = new T.Group(); win.position.set(-1.95, 2.15, BACK + 0.08); room.add(win);
  box(win, '#8A4B2C', [0, 0, 0], [1.3, 1.2, 0.1]); const sky = flat(1.1, 1, canvasTex(128, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5B4FA0'); g.addColorStop(0.6, '#F48FA6'); g.addColorStop(1, '#FFC978'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#FFF3B0'; x.beginPath(); x.arc(92, 34, 13, 0, 7); x.fill(); for (const p of [[20, 20], [45, 38], [64, 15], [30, 58]]) x.fillRect(p[0], p[1], 3, 3); }));
  sky.position.z = 0.06; win.add(sky); box(win, '#8A4B2C', [0, 0, 0.08], [0.07, 1.05, 0.03], 0); box(win, '#8A4B2C', [0, 0, 0.08], [1.15, 0.07, 0.03], 0);
  // shelf of chocolate eggs
  box(room, '#8A4B2C', [2.0, 1.78, BACK + 0.25], [1.5, 0.1, 0.4]); ['#FF86A8', '#FFC93C', '#5EB4F5', '#86CF6E'].forEach((c, i) => part(room, G.s, c, { p: [1.5 + i * 0.33, 2.03, BACK + 0.28], s: [0.13, 0.19, 0.13], ol: 0.025 }));
  // sign and bunting
  const signTex = canvasTex(512, 192, () => {}), sign = flat(1.9, 0.71, signTex); sign.material.transparent = true; sign.position.set(0.05, 2.5, BACK + 0.14); room.add(sign);
  function drawSign() { const x = signTex.image.getContext('2d'); x.clearRect(0, 0, 512, 192); x.fillStyle = '#6E3820'; x.strokeStyle = INKC; x.lineWidth = 10; x.beginPath(); x.moveTo(46, 12); x.arcTo(500, 12, 500, 180, 40); x.arcTo(500, 180, 12, 180, 40); x.arcTo(12, 180, 12, 12, 40); x.arcTo(12, 12, 500, 12, 40); x.closePath(); x.fill(); x.stroke();
    x.textAlign = 'center'; x.fillStyle = '#FFE9C9'; x.font = '66px ' + font; x.fillText('Takku & Ary', 256, 92, 440); x.fillStyle = '#FFC93C'; x.font = '42px ' + font; x.fillText('chocolate café', 256, 146, 440); signTex.needsUpdate = true; }
  drawSign(); if (document.fonts) document.fonts.load('40px "Lilita One"').then(drawSign).catch(() => {});
  ['#FF5A4E', '#FFC93C', '#16A394', '#5EB4F5', '#FF86A8'].forEach((c, k, a) => { for (let i = k; i < 25; i += a.length) { const u = i / 24 * 2 - 1; part(room, G.c, c, { p: [u * 5.4, 3.12 + Math.pow(((u * 5.4 + 9) % 1.8) / 0.9 - 1, 2) * 0.22, BACK + 0.12], s: [0.13, 0.24, 0.03], r: [Math.PI, 0, 0], ol: 0.02 }); } });

  /* ---------- the five stations. x, z: where the worker stands ---------- */
  const AT = [[-1.45, -1.5], [1.5, -1.5], [-1.35, 0.35], [1.65, 0.45], [0.05, -2.0]], st = AT.map((a, i) => { const g = new T.Group(); g.userData.job = i; scene.add(g); return g; });
  // 0 stir
  box(st[0], '#D9793A', [-2.4, 0.2, -1.25], [1.05, 0.4, 0.7]); part(st[0], G.y, '#5A6B78', { p: [-2.4, 0.6, -1.25], s: [0.4, 0.42, 0.34], ol: 0.03 }); part(st[0], G.y, '#5A2E1A', { p: [-2.4, 0.815, -1.25], s: [0.35, 0.02, 0.29], ol: 0 });
  const spoon = new T.Group(); spoon.position.set(-2.4, 0.82, -1.25); st[0].add(spoon); part(spoon, G.y, '#E8C48A', { p: [0.12, 0.25, 0], s: [0.035, 0.7, 0.035], r: [0, 0, -0.3], ol: 0.018 });
  const steam = [0, 1, 2].map(i => part(st[0], G.s, '#fff', { p: [-2.4, 1, -1.25], s: 0.08, ol: 0 }));
  // 1 bake
  box(st[1], '#E9EEF0', [2.4, 0.42, -1.25], [1.0, 0.84, 0.65]); const glow = box(st[1], '#FFB020', [2.4, 0.38, -0.915], [0.62, 0.36, 0.03], 0.025); box(st[1], '#5A6B78', [2.4, 0.7, -0.905], [0.7, 0.06, 0.05], 0.015);
  const buns = [-0.28, 0, 0.28].map(d => part(st[1], G.s, '#7B4528', { p: [2.4 + d, 0.92, -1.22], s: [0.11, 0.14, 0.11], ol: 0.02 }));
  // 2 serve
  const table = (g, x, z) => { part(g, G.y, '#FFF1D6', { p: [x, 0.5, z], s: [0.42, 0.06, 0.42], ol: 0.03 }); part(g, G.y, '#8A4B2C', { p: [x, 0.25, z], s: [0.06, 0.5, 0.06], ol: 0.02 }); part(g, G.y, '#fff', { p: [x, 0.6, z], s: [0.09, 0.14, 0.09], ol: 0.02 }); part(g, G.y, '#5A2E1A', { p: [x, 0.672, z], s: [0.075, 0.01, 0.075], ol: 0 }); };
  table(st[2], -2.35, 0.75);
  const tray = new T.Group(); st[2].add(tray); part(tray, G.y, '#C9D6E0', { s: [0.24, 0.025, 0.24], ol: 0.02 }); part(tray, G.y, '#FF86A8', { p: [0, 0.09, 0], s: [0.07, 0.13, 0.07], ol: 0.018 });
  // 3 sweep
  const broom = new T.Group(); st[3].add(broom); part(broom, G.y, '#9A6A3A', { p: [0, 0.55, 0], s: [0.03, 0.9, 0.03], ol: 0.018 }); part(broom, G.c, '#FFC93C', { p: [0, 0.14, 0], s: [0.17, 0.3, 0.12], ol: 0.02 });
  const dust = [0, 1, 2].map(i => part(st[3], G.s, '#F3DCC0', { p: [0, 0.05, 0], s: 0.05, ol: 0 }));
  // 4 sing
  part(st[4], G.y, '#FF86A8', { p: [0.05, 0.1, -1.95], s: [0.72, 0.2, 0.55], ol: 0.03 }); part(st[4], G.y, '#5A6B78', { p: [0.05, 0.6, -1.36], s: [0.025, 0.85, 0.025], ol: 0.015 }); part(st[4], G.s, INKC, { p: [0.05, 1.03, -1.36], s: 0.075, ol: 0.015 });
  const notes = [0, 1, 2].map(i => part(st[4], G.o, ['#FFC93C', '#16A394', '#B58CFF'][i], { p: [0, 1, -1.8], s: 0.07, ol: 0.018 }));
  // a floating plus over every empty station
  const plus = AT.map(([x, z], i) => { const g = new T.Group(); g.position.set(x, i === 4 ? 1.1 : 0.95, z); part(g, G.s, '#FFC93C', { s: [0.24, 0.24, 0.08], ol: 0.03 }); box(g, INKC, [0, 0, 0.09], [0.24, 0.07, 0.03], 0); box(g, INKC, [0, 0, 0.09], [0.07, 0.24, 0.03], 0); st[i].add(g); return g; });

  /* ---------- decorations from the weekly guests, hidden until the player has them ---------- */
  const deco = {}, add = id => { const q = new T.Group(); q.visible = false; scene.add(q); return deco[id] = q; };
  { const q = add('hats'); part(q, G.y, '#8A4B2C', { p: [1.0, 0.85, -2.5], s: [0.035, 1.7, 0.035], ol: 0.02 }); part(q, G.y, '#8A4B2C', { p: [1.0, 0.03, -2.5], s: [0.22, 0.06, 0.22], ol: 0.02 });
    part(q, G.y, '#5B3FB5', { p: [1.0, 1.7, -2.5], s: [0.2, 0.02, 0.2], ol: 0.02 }); part(q, G.y, '#5B3FB5', { p: [1.0, 1.83, -2.5], s: [0.12, 0.24, 0.12], ol: 0.02 }); part(q, G.y, '#FFC93C', { p: [1.0, 1.75, -2.5], s: [0.125, 0.05, 0.125], ol: 0 });
    for (const [s, c] of [[-1, '#FF5A4E'], [1, '#16A394']]) { part(q, G.y, '#8A4B2C', { p: [1.0 + s * 0.09, 1.38, -2.46], s: [0.022, 0.24, 0.022], r: [0, 0, -s * 1.0], ol: 0.015 }); part(q, G.s, c, { p: [1.0 + s * 0.22, 1.42, -2.42], s: [0.15, 0.12, 0.13], ol: 0.02 }); part(q, G.s, '#fff', { p: [1.0 + s * 0.22, 1.55, -2.42], s: 0.045, ol: 0.015 }); } }
  const fish = (() => { const q = add('fish'); box(q, '#8A4B2C', [-0.95, 1.32, BACK + 0.25], [0.62, 0.07, 0.4]); part(q, G.s, '#BFE6FA', { p: [-0.95, 1.55, BACK + 0.27], s: [0.22, 0.2, 0.18], ol: 0.025 }); part(q, G.y, '#fff', { p: [-0.95, 1.73, BACK + 0.27], s: [0.13, 0.03, 0.11], ol: 0.02 });
    const f = new T.Group(); f.position.set(-0.95, 1.55, BACK + 0.46); q.add(f); part(f, G.s, '#FF8A3D', { s: [0.075, 0.05, 0.03], ol: 0.015 }); part(f, G.c, '#FF5A4E', { p: [-0.09, 0, 0], s: [0.045, 0.07, 0.02], r: [0, 0, -Math.PI / 2], ol: 0.012 }); part(f, G.s, INKC, { p: [0.035, 0.012, 0.03], s: 0.011, ol: 0 }); return f; })();
  { const q = add('rug'); [['#8EE3F5', 1.72, 0.87], ['#FFF6E6', 1.4, 0.69], ['#F48FA0', 1.08, 0.51], ['#FFC93C', 0.76, 0.34], ['#FFF6E6', 0.44, 0.18]].forEach(([c, a, b], i) => part(q, G.y, c, { p: [0, 0.034 + i * 0.008, 1.75], s: [a, 0.02, b], ol: 0 })); for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; part(q, G.s, '#FFF6E6', { p: [Math.sin(a) * 2.13, 0.03, 1.75 + Math.cos(a) * 1.18], s: [0.085, 0.045, 0.085], ol: 0.015 }); } }
  { const q = add('plant'); part(q, G.y, '#D9622B', { p: [-1.05, 0.2, -2.42], s: [0.21, 0.4, 0.21], ol: 0.025 }); part(q, G.y, '#FF8A3D', { p: [-1.05, 0.4, -2.42], s: [0.25, 0.09, 0.25], ol: 0.025 });
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.27, L = 0.95 - Math.abs(i - 4) * 0.07; part(q, G.s, i % 2 ? '#4E9A46' : '#7BCB6B', { p: [-1.05 + Math.sin(a) * L * 0.55, 0.45 + Math.cos(a) * L * 0.55, -2.42 + (i % 3) * 0.05], s: [0.1, L * 0.5, 0.05], r: [0, 0, -a], ol: 0.022 }); } }
  { const q = add('photo'); q.position.set(1.72, 2.62, BACK + 0.12); q.rotation.z = -0.06; box(q, '#F48FA0', [0, 0, 0], [0.74, 0.54, 0.05]); box(q, '#FFF6E6', [0, 0, 0.03], [0.6, 0.41, 0.02], 0);
    for (const [s, c] of [[-1, '#FFAA5C'], [1, '#8CCBFF']]) { part(q, G.s, c, { p: [s * 0.15, -0.05, 0.06], s: [0.13, 0.13, 0.03], ol: 0.015 }); for (const e of [-1, 1]) part(q, G.s, INKC, { p: [s * 0.15 + e * 0.045, -0.02, 0.095], s: 0.016, ol: 0 }); } for (let i = 0; i < 5; i++) part(q, G.s, '#F48FA0', { p: [Math.sin(i * TAU / 5) * 0.036, 0.135 + Math.cos(i * TAU / 5) * 0.036, 0.06], s: [0.027, 0.027, 0.015], ol: 0 }); part(q, G.s, '#FFC93C', { p: [0, 0.135, 0.07], s: [0.022, 0.022, 0.015], ol: 0 }); }          // a flower between two friends, in the colours of their sign in game.js. The heart belongs to Takku and Ary
  const hands = (() => { const q = add('clock'); q.position.set(-3.2, 1.95, BACK + 0.12); part(q, G.y, '#16A394', { s: [0.29, 0.07, 0.29], r: [Math.PI / 2, 0, 0], ol: 0.03 }); part(q, G.y, '#FFF6E6', { p: [0, 0, 0.03], s: [0.225, 0.04, 0.225], r: [Math.PI / 2, 0, 0], ol: 0 });
    for (let i = 0; i < 4; i++) part(q, G.s, INKC, { p: [Math.sin(i * TAU / 4) * 0.18, Math.cos(i * TAU / 4) * 0.18, 0.055], s: 0.018, ol: 0 }); return [[0.1, 0.032], [0.16, 0.022]].map(([L, w]) => { const p = new T.Group(); p.position.z = 0.065; q.add(p); box(p, INKC, [0, L / 2, 0], [w, L, 0.012], 0); return p; }); })();
  const bulbs = (() => { const q = add('lights'), L = []; for (let i = 0; i < 19; i++) { const x = (i / 18 * 2 - 1) * 3.6, y = 2.98 - Math.abs(Math.sin(i * Math.PI / 3)) * 0.1; box(q, '#46646C', [x, y + 0.06, BACK + 0.2], [0.045, 0.06, 0.045], 0); const m = new T.Mesh(G.s, new T.MeshBasicMaterial({ color: ['#FFE27A', '#FFB3C7', '#A9EEF7'][i % 3] })); m.position.set(x, y, BACK + 0.2); q.add(m); L.push(m); } return L; })();
  const flap = (() => { const q = add('butterflies'), L = []; [[-2.75, 2.7, '#FF86A8'], [-1.12, 1.98, '#5EB4F5'], [-0.35, 1.8, '#FFC93C'], [1.22, 2.2, '#B58CFF'], [2.55, 2.5, '#FF8A3D'], [2.85, 1.4, '#86CF6E']].forEach(([x, y, c], i) => { const b = new T.Group(); b.position.set(x, y, BACK + 0.2); b.rotation.z = (i % 2 ? 1 : -1) * 0.35; q.add(b); part(b, G.s, INKC, { s: [0.018, 0.08, 0.018], ol: 0 });
    const w = [-1, 1].map(s => { const p = new T.Group(); b.add(p); part(p, G.s, c, { p: [s * 0.085, 0.045, 0], s: [0.085, 0.07, 0.012], ol: 0.015 }); part(p, G.s, '#FFF6E6', { p: [s * 0.065, -0.05, 0], s: [0.055, 0.045, 0.012], ol: 0.015 }); return p; }); L.push(w); }); return L; })();
  function stepDeco(t, mv) {
    if (deco.fish.visible) { const a = t * 0.8 * mv; fish.position.x = -0.95 + Math.sin(a) * 0.09; fish.position.y = 1.55 + Math.sin(a * 2.3) * 0.02; fish.rotation.y = Math.cos(a) >= 0 ? 0 : Math.PI; }
    if (deco.clock.visible) { const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60; hands[0].rotation.z = -(d.getHours() % 12 + m / 60) / 12 * TAU; hands[1].rotation.z = -m / 60 * TAU; }
    if (deco.lights.visible) bulbs.forEach((m, i) => m.scale.setScalar(0.055 + 0.016 * Math.sin(t * 2.2 + i * 1.7) * mv));
    if (deco.butterflies.visible) flap.forEach((w, i) => w.forEach((p, s) => { p.rotation.y = (s ? -1 : 1) * (0.35 + 0.35 * Math.sin(t * 3 + i * 2) * mv); }));
  }

  /* ---------- people ---------- */
  const people = {}; let workers = [null, null, null, null, null], guests = [];
  const SPOTS = [[-1.9, 2.3], [-0.9, 1.6], [0.2, 2.5], [1.1, 1.75], [2.0, 2.3], [0.1, 0.9]];
  function person(c) {
    const old = people[c.id], k = look(c); if (old && old.k === k) return old; if (old) scene.remove(old.g);
    const g = buildChar(c); g.scale.setScalar(S); g.rotation.order = 'YXZ'; g.userData.char = c.id; if (c.mark) { part(g, G.c, '#FF5A4E', { p: [0, 2.42, 0], s: [0.1, 0.34, 0.1], r: [Math.PI, 0, 0], ol: 0.03 }); part(g, G.s, '#FF5A4E', { p: [0, 2.13, 0], s: 0.085, ol: 0.03 }); } return people[c.id] = { c, g, k, hop: 0, x: 0, z: 0, to: null, wait: 0, face: 0 };
  }
  function set(jobs, idle, quiet) {                   // jobs: five characters or null, idle: up to three guests (one with mark carries an exclamation mark), quiet: no plus signs
    const now = new Set(jobs.concat(idle).filter(Boolean).map(c => c.id));
    Object.keys(people).forEach(id => { if (!now.has(id)) { scene.remove(people[id].g); delete people[id]; } });
    workers = jobs.map((c, i) => { if (!c) return null; const p = person(c); p.x = AT[i][0]; p.z = AT[i][1]; scene.add(p.g); return p; });
    guests = idle.map((c, i) => { const p = person(c); if (!guests.includes(p)) { [p.x, p.z] = SPOTS[i * 2]; p.to = null; p.wait = 1 + i; } scene.add(p.g); return p; });
    plus.forEach((g, i) => { g.visible = !jobs[i] && !quiet; });
  }
  const put = (p, x, y, z, ry) => {
    if (p.k >= 2 && p.hop > 0 && p.hop < 1) {         // a backflip around the middle of the body
      const a = -p.hop * TAU, h = 0.9 * S; p.g.position.set(x - h * Math.sin(a) * Math.sin(ry), y + Math.sin(p.hop * Math.PI) * 0.75 + h * (1 - Math.cos(a)), z - h * Math.sin(a) * Math.cos(ry)); p.g.rotation.set(a, ry, 0); return;
    }
    p.g.rotation.x = 0; p.g.position.set(x, y + Math.sin(Math.min(1, p.hop) * Math.PI) * 0.45, z); p.g.rotation.y = ry + (p.hop < 1 ? p.hop * TAU : 0); };
  const coins = [];
  function coin(p) { const m = part(scene, G.s, '#FFC93C', { p: [p.g.position.x, p.g.position.y + 1.2, p.g.position.z], s: [0.1, 0.12, 0.05], ol: 0.025 }); coins.push({ m, t: 0 }); }
  let nextCoin = 2;
  function step(dt, t) {
    const mv = RM ? 0 : 1; stepDeco(t, mv); Object.values(people).forEach(p => { p.hop = p.hop > 0 ? p.hop + dt * (p.k >= 2 ? 1.4 : 1.8) : 0; if (p.hop >= 1) p.hop = 0; if (p.g.userData.orbit) p.g.userData.orbit.rotation.y = t * 0.9 * mv; });
    const [a, b, c, d, e] = workers, bob = (k, s) => Math.abs(Math.sin(t * k)) * s * mv;
    if (a) put(a, AT[0][0], bob(3, 0.03), AT[0][1], -0.4 + Math.sin(t * 3) * 0.18 * mv); spoon.rotation.y = a ? t * 3 * mv : 0; steam.forEach((m, i) => { const k = (t * 0.45 + i / 3) % 1; m.visible = !!a && !RM; m.position.set(-2.4 + Math.sin(k * 5 + i * 2) * 0.1, 0.9 + k * 0.8, -1.25); m.scale.setScalar(0.09 * Math.sin(k * Math.PI)); });
    if (b) put(b, AT[1][0], bob(2.4, 0.05), AT[1][1], 0.3 + Math.sin(t * 1.2) * 0.3 * mv); glow.scale.y = 0.36 * (b ? 1 + Math.sin(t * 7) * 0.05 * mv : 0.9); buns.forEach((m, i) => { m.visible = !!b; m.scale.y = 0.14 * (1 + Math.sin(t * 3 + i * 1.5) * 0.12 * mv); });
    tray.visible = !!c; if (c) { const k = Math.sin(t * 0.7) * mv, dir = Math.cos(t * 0.7) >= 0 ? 1 : -1, turn = dir * 1.1 * Math.min(1, Math.abs(Math.cos(t * 0.7)) * 3) * mv, x = AT[2][0] + k * 0.5; put(c, x, bob(6, 0.05), AT[2][1], turn); tray.position.set(x + Math.sin(turn) * 0.5, 0.62 + bob(6, 0.05), AT[2][1] + Math.cos(turn) * 0.5); }
    broom.visible = !!d; dust.forEach(m => { m.visible = !!d && !RM; }); if (d) { const k = Math.sin(t * 2.6) * mv, x = AT[3][0] + Math.sin(t * 0.4) * 0.3 * mv; put(d, x, bob(2.6, 0.03), AT[3][1], -0.25 + k * 0.25); broom.position.set(x - 0.42 + k * 0.16, 0, AT[3][1] + 0.38); broom.rotation.z = -k * 0.35; dust.forEach((m, i) => { const q = (t * 0.8 + i / 3) % 1; m.position.set(x - 0.6 - q * 0.35, 0.06 + q * 0.18, AT[3][1] + 0.45 + i * 0.07); m.scale.setScalar(0.06 * (1 - q)); }); }
    if (e) put(e, AT[4][0], 0.2 + bob(4, 0.07), AT[4][1], Math.sin(t * 2) * 0.35 * mv); notes.forEach((m, i) => { const q = (t * 0.35 + i / 3) % 1; m.visible = !!e && !RM; m.position.set(0.05 + (i - 1) * 0.45 + Math.sin(q * 6 + i) * 0.12, 1.1 + q * 0.9, -1.6); m.scale.setScalar(0.085 * Math.sin(q * Math.PI)); });
    guests.forEach((p, i) => {
      if (!p.to) { p.wait -= dt; if (p.wait <= 0 && mv) { const free = SPOTS.filter(s => !guests.some(o => o !== p && Math.hypot((o.to || [o.x, o.z])[0] - s[0], (o.to || [o.x, o.z])[1] - s[1]) < 0.9)); p.to = free[Math.floor(Math.random() * free.length)] || null; if (!p.to) p.wait = 1; } }
      let want = Math.sin(t * 0.5 + i * 2) * 0.35, y = 0;
      if (p.to) { const dx = p.to[0] - p.x, dz = p.to[1] - p.z, L = Math.hypot(dx, dz), v = Math.min(L, dt * 0.55); if (L < 0.03) { p.to = null; p.wait = 2 + Math.random() * 4; } else { p.x += dx / L * v; p.z += dz / L * v; want = Math.atan2(dx, dz); y = bob(7, 0.07); } }
      let df = (want - p.face) % TAU; if (df > Math.PI) df -= TAU; if (df < -Math.PI) df += TAU; p.face += df * Math.min(1, dt * 6); put(p, p.x, y, p.z, p.face);
    });
    plus.forEach((g, i) => { g.position.y = (i === 4 ? 1.1 : 0.95) + Math.sin(t * 2.5 + i) * 0.05 * mv; });
    nextCoin -= dt; if (nextCoin <= 0) { nextCoin = 2.5 + Math.random() * 2; const on = workers.filter(Boolean); if (on.length && !RM) coin(on[Math.floor(Math.random() * on.length)]); }
    for (let i = coins.length - 1; i >= 0; i--) { const q = coins[i]; q.t += dt; q.m.position.y += dt * 0.6; q.m.rotation.y += dt * 6; if (q.t > 0.9) { scene.remove(q.m); coins.splice(i, 1); } }
  }
  function fit(a) { const half = Math.tan(16 * Math.PI / 180), D = Math.max(3.05 / (half * a), 3.15 / half); cam.aspect = a; cam.position.set(0, LOOK.y + Math.sin(ELEV) * D, LOOK.z + Math.cos(ELEV) * D); cam.lookAt(LOOK); cam.updateProjectionMatrix(); }
  const rc = new T.Raycaster(), v = new T.Vector3();
  function pick(ndc) {                                // what was tapped: { char } or { job }
    rc.setFromCamera(ndc, cam); const hit = rc.intersectObjects(Object.values(people).map(p => p.g).concat(st), true)[0];
    for (let o = hit && hit.object; o; o = o.parent) { if (o.userData.char) return { char: o.userData.char }; if (o.userData.job !== undefined) return { job: o.userData.job }; } return null;
  }
  const hop = id => { if (people[id] && !people[id].hop) people[id].hop = 0.001; };
  const head = id => { const p = people[id]; if (!p) return null; v.copy(p.g.position); v.y += 1.8 * S + 0.1; v.project(cam); return { x: v.x * 0.5 + 0.5, y: -v.y * 0.5 + 0.5 }; };
  return { scene, cam, set, decor(ids) { Object.keys(deco).forEach(id => { deco[id].visible = ids.includes(id); }); }, step, fit, pick, hop, head, cheer() { workers.filter(Boolean).forEach(p => { hop(p.c.id); if (!RM) coin(p); }); }, ids: () => Object.keys(people) };
};
