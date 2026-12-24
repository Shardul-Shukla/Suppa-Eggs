/* Clothes: what the shop sells and how each piece is drawn. Looks only, they never change a number in the game.
   To change a name or price, edit the list. tag: what weekly guests may be looking for. */
SUP.slots = [{ id: 'hat', name: 'Hat' }, { id: 'face', name: 'Glasses' }, { id: 'back', name: 'Back' }, { id: 'suit', name: 'Egg suit' }];
SUP.outfits = [
  { id: 'shellcap', slot: 'hat', name: 'Cracked Shell Cap', kaudi: 300, tag: 'head', free: true },      // free: a present for everyone who has met three characters
  { id: 'friedegg', slot: 'hat', name: 'Fried Egg Beret', kaudi: 600, tag: 'head' },
  { id: 'chick', slot: 'hat', name: 'Baby Chick Beanie', kaudi: 1500, tag: 'head' },
  { id: 'yolk', slot: 'face', name: 'Yolk Glasses', kaudi: 300 },
  { id: 'heart', slot: 'face', name: 'Heart Glasses', kaudi: 600 },
  { id: 'star', slot: 'face', name: 'Star Shades', kaudi: 1500 },
  { id: 'cape', slot: 'back', name: 'Foil Cape', kaudi: 1000, tag: 'green' },
  { id: 'pack', slot: 'back', name: 'Eggshell Backpack', kaudi: 2500 },
  { id: 'wings', slot: 'back', name: 'Foil Wings', kaudi: 6000, tag: 'wings' },
  { id: 'shellsuit', slot: 'suit', name: 'Cracked Shell Suit', kaudi: 1200 },
  { id: 'foilsuit', slot: 'suit', name: 'Shiny Foil Suit', kaudi: 4000 },
  { id: 'goldsuit', slot: 'suit', name: 'Golden Egg Suit', kaudi: 12000 }
];

SUP.makeOutfits = ({ T, part, G, fan }) => {
  const PI = Math.PI, both = fn => { fn(-1); fn(1); }, SHELL = '#FFF6E6', INK = '#3A1C12', GOLD = '#FFC93C';

  /* where things sit, before the character is scaled.
     hat: [height of the rim, forward, radius, how far the head rises above the rim in radii], eye: [height, forward, half the distance, lens radius],
     back: [shoulder height, forward, half the width], suit: [height of the rim, height of the floor, radius sideways, radius forward] */
  const HUMAN = { hat: [0.99, -0.07, 0.75, 0.52], eye: [0.66, 0.68, 0.23, 0.17], back: [0, -0.5, 0.42], suit: [-0.55, -1.42, 0.86, 0.76] };
  const BEAST = { hat: [1.0, -0.04, 0.5, 0.3], eye: [0.64, 0.77, 0.34, 0.2], back: [0, -0.55, 0.5], suit: [-0.62, -1.42, 0.93, 0.82] };
  const FIT = {
    mossle: { hat: [0.72, 0, 0.55, 0.35], eye: [0.62, 0.9, 0.42, 0.33], back: [0, -0.8, 0.75], suit: [-0.35, -1.07, 1.05, 1.0] },
    pebblo: { back: [0, -1.0, 0.7], suit: [-0.62, -1.42, 1.08, 1.08], eye: [0.64, 0.79, 0.34, 0.22] },
    bramblo: { back: [0, -0.85, 0.7] },
    glimmoth: { eye: [0.64, 0.82, 0.34, 0.24] },
    fennix: { eye: [0.62, 0.74, 0.3, 0.19] },
    unara: { hat: [1.0, -0.2, 0.5, 0.3] },
    leovar: { hat: [1.05, 0, 0.6, 0.35] }, thundrik: { hat: [1.05, 0, 0.6, 0.35] },
    orla: { hat: [0.96, -0.07, 0.64, 0.5], eye: [0.64, 0.6, 0.21, 0.16] },
    draqo: { hat: [1.16, 0, 0.46, 0.35], eye: [0.84, 0.74, 0.3, 0.2], back: [0.1, -0.7, 0.65], suit: [-0.55, -1.46, 1.02, 0.94] },
    aurelia: { hat: [1.06, 0.03, 0.42, 0.48], eye: [0.9, 0.58, 0.2, 0.15], back: [0.1, -0.45, 0.4], suit: [-0.4, -1.4, 0.82, 0.76] },
    takku: { hat: [0.74, 0, 0.6, 0.28], eye: [0.25, 1.1, 0.38, 0.28], back: [0, -0.95, 0.85], suit: [-0.45, -1.27, 1.17, 1.13] },
    ary: { hat: [0.94, 0, 0.42, 0.38], eye: [0.5, 0.81, 0.3, 0.23], back: [0.1, -0.68, 0.6], suit: [-0.5, -1.44, 0.92, 0.88] },
    tidarion: { hat: [1.42, 0.05, 0.5, 0.35], eye: [1.2, 0.73, 0.3, 0.19], back: [0.3, -0.5, 0.4], suit: [-0.75, -1.45, 1.42, 1.22] }
  };
  const fitOf = c => Object.assign({}, c.kind === 'Human' ? HUMAN : BEAST, FIT[c.id]);

  /* ---- shapes that three.js does not have. They live in G, so they are shared and never thrown away ---- */
  function ring(prof, dy) {                            // spins a profile around, dy lifts points up or down for a cracked edge
    const N = 72, P = [], I = [], M = prof.length;
    for (let i = 0; i < N; i++) { const a = i / N * PI * 2; prof.forEach(([r, y]) => P.push(r * Math.sin(a), y + dy(i, y), r * Math.cos(a))); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = (i + 1) % N * M + j; I.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  const zig = i => Math.abs(i % 8 - 4) / 2 - 1;        // -1 to 1 and back, nine teeth around
  const wall = y => Math.pow(Math.max(0, 1 - Math.pow(-y, 2.6)), 1 / 2.2);      // how wide the shell is at a height from 0 (rim) to -1 (floor)
  const YS = [-1, -0.97, -0.9, -0.78, -0.62, -0.45, -0.28, -0.12, 0];
  G.bowl = ring(YS.map(y => [Math.max(0.001, wall(y)), y]).concat(YS.slice(3).reverse().map(y => [wall(y) * 0.92, y])), (i, y) => zig(i) * 0.11 * Math.max(0, 1 + y / 0.28));
  G.band = ring([[wall(-0.62) + 0.012, -0.62], [wall(-0.5) + 0.016, -0.5], [wall(-0.38) + 0.012, -0.38]], i => zig(i) * 0.08);
  function cloth(t0, t1, out) {                        // a piece of cape between two heights: narrow at the neck, wide and wavy at the hem
    const N = 40, M = 8, P = [], I = [], at = (a, t, k) => { const q = (0.5 + 0.5 * Math.pow(t, 0.75)) * (1 + Math.cos(a * 7) * 0.05 * t) * k; return [Math.sin(a) * q, -t - (t === 1 ? Math.abs((Math.round((a + 1.35) / 2.7 * N) % 8) - 4) / 4 * 0.09 : 0), -Math.cos(a) * q]; };
    [out, out - 0.05].forEach(k => { for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) P.push(...at(-1.35 + 2.7 * i / N, t0 + (t1 - t0) * j / M, k)); });
    const W = (N + 1) * (M + 1); for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; I.push(a, a + 1, b, b, a + 1, b + 1, W + a, W + b, W + a + 1, W + b, W + b + 1, W + a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  G.cape = cloth(0, 1, 1); G.hem = cloth(0.86, 1, 1.025);
  const heart = k => { const s = new T.Shape(); s.moveTo(0, -1.05 * k); s.bezierCurveTo(-1.7 * k, 0, -1.05 * k, 1.35 * k, 0, 0.55 * k); s.bezierCurveTo(1.05 * k, 1.35 * k, 1.7 * k, 0, 0, -1.05 * k); return s; };
  const star = k => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * PI / 5, r = (i % 2 ? 0.52 : 1) * k; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } s.closePath(); return s; };
  const solid = (s, d) => new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 });
  const rim = heart(1.18); rim.holes.push(heart(0.86)); G.heartRim = solid(rim, 0.25); G.heart = solid(heart(0.9), 0.06); G.star = solid(star(1), 0.3);
  const glass = {}; const lens = (g, geo, col, o) => { const m = new T.Mesh(geo, glass[col] || (glass[col] = new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.42, depthWrite: false }))); m.position.set(...o.p); m.scale.set(...o.s); if (o.r) m.rotation.set(...o.r); g.add(m); };

  const onShell = (g, col, sz, L) => L.forEach(([a, y]) => part(g, G.s, col, { p: [Math.sin(a) * wall(y), y, Math.cos(a) * wall(y)], s: sz, ol: 0 }));
  const SPECKS = [[0.5, -0.45], [-0.35, -0.6], [-0.9, -0.35], [1.2, -0.6], [2.2, -0.4], [-2, -0.55], [3, -0.6]];
  const chickFace = (g, z, k) => { both(s => { part(g, G.s, INK, { p: [s * 0.32 * k, 0, z], s: 0.09 * k, ol: 0 }); part(g, G.s, '#FFB07A', { p: [s * 0.52 * k, -0.14 * k, z - 0.08 * k], s: [0.1 * k, 0.06 * k, 0.05 * k], ol: 0 }); }); part(g, G.c, '#FF8A3D', { p: [0, -0.1 * k, z + 0.1 * k], s: [0.13 * k, 0.26 * k, 0.13 * k], r: [PI / 2, 0, 0], ol: 0.018 }); };

  const DRAW = {
    /* hats: 1 is the radius of the rim, h is where the top of the head is */
    shellcap(g, h) { const q = new T.Group(); q.rotation.x = PI; q.scale.set(1.08, Math.max(0.82, h + 0.32), 1.08); g.add(q); part(q, G.bowl, SHELL, { ol: 0.03 }); onShell(q, '#E2BE93', [0.07, 0.07, 0.07], SPECKS); },
    friedegg(g, h) { const y = h + 0.02; part(g, G.s, '#fff', { p: [0, y, 0], s: [1.12, 0.2, 1.08] }); [[0.75, 0.55, 0.5], [-0.85, 0.35, 0.46], [0.3, -0.85, 0.5], [-0.5, -0.7, 0.42], [-0.25, 0.9, 0.44], [1.0, -0.2, 0.4]].forEach(([x, z, r]) => part(g, G.s, '#fff', { p: [x, y - 0.07, z], s: [r, 0.17, r] }));
      part(g, G.s, '#fff', { p: [0, y + 0.02, 0], s: [1.1, 0.2, 1.06], ol: 0 }); part(g, G.s, '#FFB020', { p: [0.05, y + 0.2, 0.1], s: [0.52, 0.34, 0.5] }); part(g, G.s, '#fff', { p: [-0.12, y + 0.44, 0.34], s: [0.12, 0.07, 0.09], ol: 0 }); },
    chick(g, h) { const t = Math.max(0.75, h + 0.3); part(g, G.s, '#FFD84D', { p: [0, 0.02, 0], s: [1.05, t, 1.05] }); part(g, G.y, '#FFF1B8', { p: [0, -0.02, 0], s: [1.09, 0.2, 1.09] }); const f = new T.Group(); f.position.y = t * 0.48; g.add(f); chickFace(f, 0.93, 1);
      [-0.16, 0, 0.16].forEach((x, i) => part(g, G.s, '#FFD84D', { p: [x, t + 0.1 + (i === 1 ? 0.07 : 0), 0], s: [0.08, 0.2, 0.08], r: [0, 0, -x * 3] })); both(s => part(g, G.s, '#FFC02E', { p: [s * 1.03, t * 0.42, 0], s: [0.13, 0.27, 0.32], r: [0, 0, s * 0.5] })); },
    /* glasses: d is half the distance between the eyes, r the size of a lens */
    yolk(g, d, r) { both(s => { part(g, G.tf, '#fff', { p: [s * d, 0, 0], s: [r, r, r * 0.8], ol: 0.018 }); lens(g, G.s, '#FFB020', { p: [s * d, 0, 0], s: [r, r, r * 0.12] }); }); },
    heart(g, d, r) { both(s => { part(g, G.heartRim, '#FF4F86', { p: [s * d * 1.06, 0, -r * 0.1], s: [r * 0.92, r * 0.98, r], ol: 0.014 }); lens(g, G.heart, '#FF86A8', { p: [s * d * 1.06, 0, 0], s: [r * 0.92, r * 0.98, r] }); }); },
    star(g, d, r) { both(s => { part(g, G.star, GOLD, { p: [s * d * 1.12, 0, -r * 0.1], s: [r * 1.5, r * 1.5, r], ol: 0.018 }); part(g, G.star, '#3A2A6B', { p: [s * d * 1.12, 0, r * 0.08], s: [r * 1.12, r * 1.12, r * 0.7], ol: 0 }); part(g, G.s, '#fff', { p: [s * d * 1.12 - r * 0.25, r * 0.28, r * 0.32], s: [r * 0.13, r * 0.2, r * 0.05], r: [0, 0, -0.6], ol: 0 }); }); },
    /* back: w is half the width of the shoulders */
    cape(g, w) { const o = { p: [0, 0.12, 0.22], s: [w + 0.5, 1.34, 0.62] }; part(g, G.cape, '#4FAE5A', o); part(g, G.hem, GOLD, Object.assign({ ol: 0 }, o)); both(s => part(g, G.s, GOLD, { p: [s * (w * 0.5 + 0.24), 0.12, 0.12], s: 0.1, ol: 0.025 })); },
    pack(g, w) { const e = new T.Group(); e.position.set(0, -0.35, -0.3); g.add(e); const b = new T.Group(); b.position.y = 0.32; b.scale.set(w + 0.22, 0.9, 0.5); e.add(b); part(b, G.bowl, SHELL); onShell(b, '#E2BE93', [0.06, 0.05, 0.08], SPECKS);
      const c = new T.Group(); c.position.set(w + 0.36, 0.68, 0.08); e.add(c); part(c, G.s, '#FFD84D', { s: [0.32, 0.32, 0.3] }); chickFace(c, 0.28, 0.5); part(c, G.s, '#FFD84D', { p: [0, 0.35, 0], s: [0.05, 0.11, 0.05], ol: 0.02 }); const h = new T.Group(); h.position.set(-w * 0.4, 0.5, -0.05); e.add(h); part(h, G.s, '#FFF1D6', { s: [0.24, 0.3, 0.24] }); both(s => part(e, G.y, '#FF5A4E', { p: [s * w * 0.75, 0.4, 0.3], s: [0.055, 0.5, 0.055], r: [1.1, 0, 0], ol: 0.02 })); },
    wings(g, w) { both(s => { fan(g, s * w * 0.7, -0.05, -0.08, s, 6, 1.75, 0.15, 0.4, 0.27, 0.18, ['#FFC93C', '#FF86A8', '#8EE3F5']); fan(g, s * w * 0.7, -0.05, 0.02, s, 4, 0.95, 0.08, 0.55, 0.34, 0.14, ['#fff', '#FFF1B8']); part(g, G.o, GOLD, { p: [s * w * 0.75, 0, 0.1], s: 0.13 }); }); },
    /* egg suits: 1 is the radius, the rim is at 0 and the floor at -1 */
    shellsuit(g) { part(g, G.bowl, SHELL); onShell(g, '#E2BE93', [0.05, 0.06, 0.05], SPECKS); [[-0.1, -0.2], [0.02, -0.32], [-0.06, -0.45], [0.08, -0.56]].forEach(([a, y], i, L) => { if (!i) return; const [b, z] = L[i - 1], p = (q, u) => new T.Vector3(Math.sin(q) * wall(u) * 1.005, u, Math.cos(q) * wall(u) * 1.005), A = p(b, z), Z = p(a, y), m = part(g, G.y, INK, { p: A.clone().add(Z).multiplyScalar(0.5).toArray(), s: [0.014, A.distanceTo(Z), 0.014], ol: 0 }); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), Z.sub(A).normalize()); }); },
    foilsuit(g) { part(g, G.bowl, '#FF5A4E'); part(g, G.band, GOLD, { ol: 0 }); onShell(g, '#fff', [0.05, 0.05, 0.03], [[0.55, -0.24], [-0.55, -0.24], [1.6, -0.24], [-1.6, -0.24], [2.6, -0.24], [-2.6, -0.24], [0.3, -0.78], [-0.3, -0.78]]); part(g, G.s, '#FFD0C8', { p: [-0.72, -0.2, 0.68], s: [0.05, 0.13, 0.04], r: [0, 0, -0.2], ol: 0 }); },
    goldsuit(g) { part(g, G.bowl, GOLD); part(g, G.band, '#FFF6E6', { ol: 0 }); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, r = wall(-0.5) + 0.03; part(g, G.o, ['#FF4F86', '#5EB4F5', '#B58CFF'][i % 3], { p: [Math.sin(a) * r, -0.5, Math.cos(a) * r], s: [0.075, 0.1, 0.075], ol: 0.02 }); }
      for (let i = 0; i < 18; i++) { const a = (i + 0.5) / 18 * PI * 2; part(g, G.s, '#FFF1B8', { p: [Math.sin(a) * wall(-0.22) * 1.01, -0.24, Math.cos(a) * wall(-0.22) * 1.01], s: 0.034, ol: 0 }); } part(g, G.tf, '#E89A12', { p: [0, -0.9, 0], s: [0.66, 0.66, 0.5], r: [PI / 2, 0, 0] }); part(g, G.s, '#fff', { p: [-0.7, -0.14, 0.7], s: [0.05, 0.1, 0.04], ol: 0 }); }
  };

  /* a piece is made of many small parts. Drawing them one by one is slow on a phone, so parts of one colour are glued into one shape, once for each way a piece is worn */
  const glued = {};
  function glue(q, key) {
    if (!glued[key]) {
      const by = new Map(); q.updateMatrixWorld(true); q.traverse(m => { if (m.isMesh) { if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(m); } });
      glued[key] = [...by].map(([mat, L], n) => {
        const P = [], N = [], I = [], v = new T.Vector3(), nm = new T.Matrix3();
        L.forEach(m => { const g = m.geometry, p = g.attributes.position, k = g.attributes.normal, at = P.length / 3; nm.getNormalMatrix(m.matrixWorld); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); P.push(v.x, v.y, v.z); v.fromBufferAttribute(k, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); } if (g.index) for (let i = 0; i < g.index.count; i++) I.push(at + g.index.getX(i)); else for (let i = 0; i < p.count; i++) I.push(at + i); });
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); G['glued ' + key + n] = g; return [g, mat];
      });
    }
    const o = new T.Group(); glued[key].forEach(([g, mat]) => o.add(new T.Mesh(g, mat))); return o;
  }
  function put(g, c, slot, id, suited) {               // draws one piece on a character. suited: they sit in an egg suit, so leave room for it
    const f = fitOf(c), q = new T.Group(), key = [c.id, id, suited ? 1 : 0].join(); if (glued[key]) { g.add(glue(null, key)); return; }
    if (slot === 'hat') { q.position.set(0, f.hat[0], f.hat[1]); q.scale.setScalar(f.hat[2]); DRAW[id](q, f.hat[3]); }
    else if (slot === 'face') {
      const [y, z, d, r] = f.eye; q.position.set(0, y, z); DRAW[id](q, d, r); const col = { yolk: '#fff', heart: '#FF4F86', star: GOLD }[id];
      part(q, G.y, col, { p: [0, r * 0.15, 0], s: [r * 0.13, Math.max(0.05, (d - r) * 2.1), r * 0.13], r: [0, 0, PI / 2], ol: 0.014 }); both(s => part(q, G.y, col, { p: [s * (d + r * 1.12), r * 0.15, -0.2], s: [r * 0.12, 0.42, r * 0.12], r: [PI / 2, 0, s * -0.12], ol: 0.014 }));
    } else if (slot === 'back') { q.position.set(0, f.back[0], suited ? Math.min(f.back[1], (id === 'cape' ? 0.12 : -0.05) - f.suit[3]) : f.back[1]); DRAW[id](q, f.back[2]); }
    else { const [top, low, rx, rz] = f.suit; q.position.set(0, top, 0); q.scale.set(rx, top - low, rz); DRAW[id](q); }
    g.add(glue(q, key));
  }
  return { put };
};
