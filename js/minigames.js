/* Five mini games. Each one is run(host, ctx, done): draw into host, call done(true or false) once, return a stop function. */
(() => { 'use strict';
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

/* a countdown bar plus tracked timeouts, so closing the dialog stops everything */
function kit(host) {
  const ids = new Set(); let iv = 0;
  const bar = el('div', 'bar'), fill = el('i'); bar.setAttribute('aria-hidden', 'true'); bar.appendChild(fill);
  return {
    bar,
    after(ms, fn) { const id = setTimeout(() => { ids.delete(id); fn(); }, ms); ids.add(id); },
    countdown(sec, onEnd) {
      clearInterval(iv); const end = performance.now() + sec * 1000; bar.style.setProperty('--w', '100%');
      iv = setInterval(() => { const left = end - performance.now(); bar.style.setProperty('--w', Math.max(0, left / sec / 10) + '%'); if (left <= 0) { clearInterval(iv); onEnd(); } }, 100);
    },
    halt() { clearInterval(iv); },
    stop() { clearInterval(iv); ids.forEach(clearTimeout); ids.clear(); }
  };
}

/* ---------- Quick quiz. Format: question, right answer, three wrong answers ---------- */
const EASY = [
  ['How many legs does a spider have?', '8', '6', '10', '12'],
  ['Which planet is known as the Red Planet?', 'Mars', 'Venus', 'Jupiter', 'Saturn'],
  ['What do bees make?', 'Honey', 'Silk', 'Milk', 'Wax paper'],
  ['What colour do blue and yellow paint make?', 'Green', 'Purple', 'Orange', 'Brown'],
  ['Which is the largest ocean?', 'Pacific', 'Atlantic', 'Indian', 'Arctic'],
  ['How many days are in a leap year?', '366', '365', '364', '367'],
  ['What is the tallest animal?', 'Giraffe', 'Elephant', 'Camel', 'Horse'],
  ['What is chocolate made from?', 'Cocoa beans', 'Coffee beans', 'Vanilla pods', 'Chestnuts'],
  ['How many sides does a hexagon have?', '6', '5', '7', '8'],
  ['What is frozen water called?', 'Ice', 'Steam', 'Mist', 'Dew'],
  ['Which animal is a baby kitten?', 'Cat', 'Dog', 'Rabbit', 'Fox'],
  ['What is the capital of France?', 'Paris', 'Rome', 'Madrid', 'Berlin'],
  ['What is the capital of India?', 'New Delhi', 'Mumbai', 'Kolkata', 'Chennai'],
  ['What is the capital of Japan?', 'Tokyo', 'Osaka', 'Seoul', 'Beijing'],
  ['How many colours are usually named in a rainbow?', '7', '5', '6', '9'],
  ['Which bird cannot fly?', 'Penguin', 'Eagle', 'Parrot', 'Swallow'],
  ['What do caterpillars turn into?', 'Butterflies or moths', 'Beetles', 'Spiders', 'Worms'],
  ['Which is the largest planet in our solar system?', 'Jupiter', 'Earth', 'Neptune', 'Mars'],
  ['How many minutes are in an hour?', '60', '100', '30', '90'],
  ['Which fruit is dried to make raisins?', 'Grapes', 'Plums', 'Cherries', 'Dates'],
  ['Which animal is called the king of the jungle?', 'Lion', 'Tiger', 'Gorilla', 'Bear'],
  ['How many players from one team are on the field in cricket?', '11', '9', '10', '12'],
  ['What do plants take in from the air to make food?', 'Carbon dioxide', 'Helium', 'Hydrogen', 'Neon'],
  ['Which shape has three sides?', 'Triangle', 'Square', 'Circle', 'Pentagon'],
  ['What is a baby dog called?', 'Puppy', 'Cub', 'Calf', 'Foal'],
  ['Where do polar bears live in the wild?', 'The Arctic', 'Antarctica', 'The Sahara', 'The Amazon'],
  ['What is the opposite of ancient?', 'Modern', 'Old', 'Heavy', 'Distant'],
  ['Which instrument usually has 88 keys?', 'Piano', 'Guitar', 'Violin', 'Flute'],
  ['How many zeros are in one thousand?', '3', '2', '4', '5'],
  ['Which star is closest to Earth?', 'The Sun', 'Sirius', 'Polaris', 'Vega'],
  ['Which animal lays eggs?', 'Duck', 'Cow', 'Goat', 'Horse'],
  ['What is the main ingredient of an omelette?', 'Eggs', 'Flour', 'Rice', 'Potato'],
  ['Which month comes after June?', 'July', 'May', 'August', 'September'],
  ['How many continents are there in the seven-continent model?', '7', '5', '6', '8'],
  ['What do you call a doctor for teeth?', 'Dentist', 'Surgeon', 'Optician', 'Chemist'],
  ['Which sea animal has eight arms?', 'Octopus', 'Crab', 'Dolphin', 'Seahorse']
];
const HARD = [
  ['What is the chemical symbol for gold?', 'Au', 'Ag', 'Go', 'Gd'],
  ['Which planet has the shortest day?', 'Jupiter', 'Mercury', 'Earth', 'Mars'],
  ['What is the capital of Australia?', 'Canberra', 'Sydney', 'Melbourne', 'Perth'],
  ['What is the capital of Canada?', 'Ottawa', 'Toronto', 'Vancouver', 'Montreal'],
  ['How many bones does an adult human usually have?', '206', '196', '216', '186'],
  ['Which is the smallest prime number?', '2', '1', '3', '0'],
  ['Who painted the Mona Lisa?', 'Leonardo da Vinci', 'Michelangelo', 'Raphael', 'Vincent van Gogh'],
  ['How many hearts does an octopus have?', '3', '1', '2', '8'],
  ['Which gas makes up most of the air we breathe?', 'Nitrogen', 'Oxygen', 'Carbon dioxide', 'Argon'],
  ['What is the hardest natural mineral?', 'Diamond', 'Quartz', 'Topaz', 'Granite'],
  ['Which is the smallest country by area?', 'Vatican City', 'Monaco', 'Malta', 'San Marino'],
  ['In which country did the Olympic Games begin?', 'Greece', 'Italy', 'Egypt', 'Turkey'],
  ['What is the square root of 144?', '12', '14', '11', '16'],
  ['Which bird lays the largest egg?', 'Ostrich', 'Emu', 'Albatross', 'Eagle'],
  ['Which mammal lays eggs?', 'Platypus', 'Kangaroo', 'Bat', 'Otter'],
  ['What is a group of lions called?', 'Pride', 'Pack', 'Herd', 'Flock'],
  ['Which country gave the Statue of Liberty to the United States?', 'France', 'Britain', 'Spain', 'Italy'],
  ['Which is the longest bone in the human body?', 'Femur', 'Humerus', 'Tibia', 'Spine'],
  ['How many strings does a standard violin have?', '4', '5', '6', '3'],
  ['Which planet is the hottest?', 'Venus', 'Mercury', 'Mars', 'Jupiter'],
  ['What is the currency of Japan?', 'Yen', 'Won', 'Yuan', 'Ringgit'],
  ['Who wrote Romeo and Juliet?', 'William Shakespeare', 'Charles Dickens', 'Jane Austen', 'Homer'],
  ['What is the largest mammal?', 'Blue whale', 'African elephant', 'Giraffe', 'Hippo'],
  ['Which desert is the largest hot desert?', 'Sahara', 'Gobi', 'Kalahari', 'Thar'],
  ['How many degrees do the angles of a triangle add up to?', '180', '90', '270', '360'],
  ['Which part of the plant makes most of its food?', 'Leaves', 'Roots', 'Flowers', 'Seeds'],
  ['What is the Roman numeral for 50?', 'L', 'C', 'D', 'X'],
  ['Which blood cells fight infection?', 'White blood cells', 'Red blood cells', 'Platelets', 'Plasma cells only'],
  ['Which metal is liquid at room temperature?', 'Mercury', 'Tin', 'Lead', 'Zinc'],
  ['What is the capital of Brazil?', 'Brasilia', 'Rio de Janeiro', 'Sao Paulo', 'Salvador']
];
let seen = [];
function pickQs(hard, n) {
  const bank = hard ? HARD : EASY; let pool = bank.filter(q => !seen.includes(q[0]));
  if (pool.length < n) { seen = []; pool = bank; }
  const out = shuffle(pool).slice(0, n); seen.push(...out.map(q => q[0])); return out;
}
function quiz(host, ctx, done) {
  const k = kit(host), total = 5, need = ctx.hard ? 4 : 3, sec = ctx.hard ? 12 : 20, qs = pickQs(ctx.hard, total); let i = 0, right = 0;
  const top = el('p', 'g-status'), q = el('p', 'g-q'), list = el('div', 'g-answers'); host.append(top, k.bar, q, list);
  function ask() {
    if (right >= need) return done(true);
    if (right + (total - i) < need) return done(false);
    const cur = qs[i]; top.textContent = 'Question ' + (i + 1) + ' of ' + total + '. ' + right + ' right, you need ' + need + '.'; q.textContent = cur[0]; list.textContent = '';
    let open = true;
    const settle = b => {
      if (!open) return; open = false; k.halt(); const good = !!b && b.dataset.ok === '1'; if (good) right++; ctx.AU[good ? 'good' : 'bad']();
      list.querySelectorAll('button').forEach(x => { x.disabled = true; if (x.dataset.ok === '1') x.classList.add('ok'); }); if (b && !good) b.classList.add('no');
      i++; k.after(good ? 650 : 1300, ask);
    };
    shuffle(cur.slice(1).map((t, n) => [t, n === 0])).forEach(([t, ok]) => { const b = el('button', 'btn g-ans', t); b.type = 'button'; b.dataset.ok = ok ? '1' : '0'; b.addEventListener('click', () => settle(b)); list.appendChild(b); });
    list.firstChild.focus({ preventScroll: true }); k.countdown(sec, () => settle(null));
  }
  ask(); return k.stop;
}

/* ---------- Egg pairs ---------- */
function pairs(host, ctx, done) {
  const k = kit(host), n = ctx.hard ? 10 : 6, sec = ctx.hard ? 75 : 60, faces = ctx.faces.slice(0, n); let up = [], got = 0, over = false;
  const top = el('p', 'g-status', 'Find all ' + n + ' pairs before the bar runs out.'), grid = el('div', 'g-grid'); host.append(top, k.bar, grid);
  shuffle(faces.concat(faces)).forEach((f, pos) => {
    const b = el('button', 'g-card'); b.type = 'button'; const hide = () => { b.innerHTML = '<span aria-hidden="true">?</span>'; b.classList.remove('up'); b.setAttribute('aria-label', 'Card ' + (pos + 1) + ', face down'); };
    const show = () => { b.innerHTML = f.svg; b.classList.add('up'); b.setAttribute('aria-label', 'Card ' + (pos + 1) + ', ' + f.name); }; hide(); b._hide = hide; b._name = f.name;
    b.addEventListener('click', () => {
      if (over || up.length === 2 || up.includes(b) || b.classList.contains('got')) return; show(); ctx.AU.tick(); up.push(b); if (up.length < 2) return;
      const [x, y] = up;
      if (x._name === y._name) { up = []; got++; [x, y].forEach(c => c.classList.add('got')); ctx.AU.good(); top.textContent = got + ' of ' + n + ' pairs found.'; if (got === n) { over = true; k.halt(); k.after(500, () => done(true)); } }
      else k.after(750, () => { x._hide(); y._hide(); up = []; });
    });
    grid.appendChild(b);
  });
  k.countdown(sec, () => { over = true; done(false); }); return k.stop;
}

/* ---------- Copy the eggs: watch the order, then repeat it ---------- */
function pattern(host, ctx, done) {
  const k = kit(host), goal = ctx.hard ? 7 : 5, gap = ctx.hard ? 430 : 580, notes = [392, 494, 587, 784], seq = []; let slips = ctx.hard ? 0 : 1, at = 0, live = false;
  const top = el('p', 'g-status'), grid = el('div', 'g-pads'); top.setAttribute('aria-live', 'polite'); host.append(top, grid);
  const pads = ctx.faces.slice(1, 5).map((f, i) => { const b = el('button', 'g-pad'); b.type = 'button'; b.innerHTML = f.svg; b.setAttribute('aria-label', f.name); b.addEventListener('click', () => hit(i)); grid.appendChild(b); return b; });
  const flash = i => { pads[i].classList.add('lit'); ctx.AU.note(notes[i]); k.after(gap * 0.6, () => pads[i].classList.remove('lit')); };
  function play() { live = false; at = 0; grid.classList.remove('live'); top.textContent = 'Watch. Round ' + (seq.length - 1) + ' of ' + (goal - 1) + '.'; seq.forEach((s, n) => k.after(600 + n * gap, () => flash(s))); k.after(600 + seq.length * gap, () => { live = true; grid.classList.add('live'); top.textContent = 'Your turn. Tap ' + seq.length + ' eggs in the same order.'; }); }
  function grow() { seq.push(Math.floor(Math.random() * 4)); if (seq.length < 2) grow(); else play(); }
  function hit(i) {
    if (!live) return;
    if (seq[at] !== i) { live = false; ctx.AU.bad(); pads[seq[at]].classList.add('miss'); k.after(700, () => { pads.forEach(p => p.classList.remove('miss')); if (slips-- > 0) { top.textContent = 'Not quite. One more look.'; k.after(500, play); } else done(false); }); return; }
    flash(i); at++; if (at < seq.length) return; live = false; if (seq.length >= goal) { k.after(600, () => done(true)); return; } top.textContent = 'Nice.'; k.after(600, grow);
  }
  grow(); return k.stop;
}

/* ---------- Bite the Beat: chocolates roll in on the beat, bite each one as it reaches the mouth ---------- */
const INK = '#3A1C12', svg = (box, body) => '<svg viewBox="' + box + '" aria-hidden="true" focusable="false">' + body + '</svg>', S3 = ' stroke="' + INK + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const TRUFFLES = [['#7B4528', '#FFF1D6'], ['#F48FA0', '#FFFFFF'], ['#FFC93C', '#7B4528'], ['#5A2E1A', '#F48FA0']].map(([a, b]) => svg('0 0 48 48', '<circle cx="24" cy="25" r="19" fill="' + a + '"' + S3 + '/><path d="M10 21c5 6 8-3 14 2s9-4 14 1" fill="none" stroke="' + b + '" stroke-width="4" stroke-linecap="round"/><circle cx="17" cy="14" r="3" fill="#fff" opacity=".6"/>'));
const TEETH = L => '<g fill="#fff" stroke="' + INK + '" stroke-width="2">' + L.map(([x, y, w, h]) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="4"/>').join('') + '</g>', JAW = (c, body) => '<div class="bb-jaw ' + c + '">' + svg('0 0 112 72', body) + '</div>';
const JAWS = JAW('b', '<path d="M15 40C24 32 39 29 56 29S88 32 97 40C92 55 77 63 56 63S20 55 15 40Z" fill="#6B1F1F"' + S3 + '/><path d="M30 52C28 41 37 34 46 35 51 35 53 38 56 38S61 35 66 35C75 34 84 41 82 52 76 60 67 63 56 63S36 60 30 52Z" fill="#F48FA0"/><path d="M56 39V52" stroke="#D9667C" stroke-width="3" stroke-linecap="round"/>'
    + TEETH([[26, 42, 10, 15], [36, 42, 10, 17], [46, 42, 10, 19], [56, 42, 10, 19], [66, 42, 10, 17], [76, 42, 10, 15]]) + '<path d="M11 41C14 60 33 70 56 70S98 60 101 41C102 34 94 33 92 40 87 50 74 55 56 55S25 50 20 40C18 33 10 34 11 41Z" fill="#FF5A4E"' + S3 + '/><path d="M30 59C37 63 46 65 56 65" fill="none" stroke="#FF9A8C" stroke-width="3" stroke-linecap="round"/>')
  + JAW('t', TEETH([[22, 27, 10, 16], [32, 23, 11, 19], [43, 19, 13, 25], [56, 19, 13, 25], [69, 23, 11, 19], [80, 27, 10, 16]]) + '<path d="M5 43C9 22 27 5 42 5 49 5 52 10 56 10S63 5 70 5C85 5 103 22 107 43 108 50 100 52 97 46 88 35 73 28 56 28S24 35 15 46C12 52 4 50 5 43Z" fill="#FF5A4E"' + S3 + '/><path d="M19 27C24 20 31 14 38 12" fill="none" stroke="#FF9A8C" stroke-width="4" stroke-linecap="round"/>');          // our own drawing. The lower half comes first, so the upper one lies over it when the mouth is shut
const SCALE = [392, 440, 523.25, 587.33, 659.25, 784, 880], BASS = [130.81, 110, 87.31, 98];
const BARS = { easy: [[0, 1, 2], [0, 2], [0, 1, 2, 3], [0, 2, 3]], hard: [[0, 1, 1.5, 2], [0, 0.5, 1, 2.5], [0, 1, 2, 2.5, 3], [0, 1.5, 2, 3]] };
function beat(host, ctx, done) {
  const hard = ctx.hard, spb = hard ? 0.49 : 0.6, near = hard ? 0.13 : 0.17, bars = hard ? 11 : 8, lead = hard ? 1.6 : 1.9, AU = ctx.AU;      // spb: seconds a beat, near: how far off a bite may be, lead: seconds a chocolate is in sight
  const top = el('p', 'g-status'), lane = el('div', 'bb'), belt = el('div', 'bb-belt'), mouth = el('div', 'bb-mouth'), word = el('div', 'bb-word'), btn = el('button', 'btn primary bb-btn', 'Bite!');
  btn.type = 'button'; mouth.innerHTML = JAWS; word.setAttribute('aria-live', 'off'); lane.append(belt, el('div', 'bb-ring'), mouth, word); host.append(top, lane, btn);
  let notes = [], score = 0, need = 0, t0 = 0, prev = 0, tick = 0, raf = 0, over = false, won = false, W = 0, wt = 0, ct = 0;
  const say = (s, c) => { word.textContent = s; word.className = 'bb-word on ' + (c || ''); clearTimeout(wt); wt = setTimeout(() => { word.className = 'bb-word'; }, 480); };
  const status = () => { top.textContent = won ? 'You did it! Keep biting until the song ends.' : 'Bites: ' + score + '. You need ' + need + '.'; };
  function begin() {                                  // a new tune each time: random bars, and a melody that walks up and down a friendly scale
    notes.forEach(n => n.el && n.el.remove()); notes = []; let at = 2; const kinds = BARS[hard ? 'hard' : 'easy'];
    for (let b = 0; b < bars; b++) for (const x of b === 0 ? kinds[0] : kinds[Math.floor(Math.random() * kinds.length)]) { at = Math.max(0, Math.min(SCALE.length - 1, at + Math.floor(Math.random() * 5) - 2)); notes.push({ t: (4 + b * 4 + x) * spb, f: SCALE[at], look: Math.floor(Math.random() * 4) }); }
    need = Math.ceil(notes.length * (hard ? 0.7 : 0.6)); score = 0; won = false; tick = 0; prev = performance.now(); t0 = prev + 300; W = lane.clientWidth; status();
  }
  function frame() {
    raf = requestAnimationFrame(frame); const now = performance.now(), gap = now - prev; prev = now;
    if (gap > 600) { begin(); say('Again from the start'); return; }                      // the page was hidden or stuck: nobody should lose bites to that
    const t = (now - t0) / 1000, hx = W * 0.24;
    while (tick * spb < t + 0.12 && tick < (bars + 1) * 4 + 1) { const d = tick * spb - t; AU.play(d, 'hat'); if (tick >= 4 && tick % 2 === 0) AU.play(d, 'bass', BASS[Math.floor(tick / 4) % 4]); if (tick < 4) say(String(4 - tick)); tick++; }
    for (const n of notes) {
      const left = n.t - t; if (!n.rung && left < 0.12) { n.rung = true; AU.play(left, 'lead', n.f); }
      if (n.end || left > lead) continue;
      if (!n.el) { n.el = el('div', 'bb-choc'); n.el.innerHTML = TRUFFLES[n.look]; lane.insertBefore(n.el, mouth); }
      n.el.style.transform = 'translateX(' + (hx + left / lead * (W - hx + 40)).toFixed(1) + 'px) rotate(' + (left * 220).toFixed(0) + 'deg)'; n.el.classList.toggle('ripe', !n.miss && Math.abs(left) < 0.07);
      if (!n.miss && left < -near) { n.miss = true; n.el.classList.add('gone'); say('Missed', 'no'); }
      if (left < -0.45) { n.end = true; n.el.remove(); }
    }
    if (t > (bars + 1) * 4 * spb + 0.4) { over = true; cancelAnimationFrame(raf); done(won); }
  }
  function bite() {
    if (over) return; const t = (performance.now() - t0) / 1000; mouth.classList.add('shut'); clearTimeout(ct); ct = setTimeout(() => mouth.classList.remove('shut'), 110);
    let best = null; for (const n of notes) if (!n.end && !n.miss && (!best || Math.abs(n.t - t) < Math.abs(best.t - t))) best = n; const off = best ? Math.abs(best.t - t) : 9;
    if (off <= near) { best.end = true; if (best.el) best.el.remove(); if (++score >= need) won = true; AU.crunch(); ctx.buzz(12); say(off < 0.07 ? 'Crunch!' : 'Nice', off < 0.07 ? 'top' : ''); status(); return; }
    if (t < notes[0].t - near) return;                 // trying the button before the first chocolate is free
    AU.tick(); if (score > 0 && !won) score--; say('Nothing there', 'no'); status();              // biting the air costs one, so hammering the button does not win
  }
  const down = e => { e.preventDefault(); bite(); }, key = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.target.closest('#dQuit')) { e.preventDefault(); if (!e.repeat) bite(); } };
  lane.addEventListener('pointerdown', down); btn.addEventListener('pointerdown', down); btn.addEventListener('click', e => { if (e.detail === 0) bite(); }); document.addEventListener('keydown', key);
  begin(); btn.focus({ preventScroll: true }); raf = requestAnimationFrame(frame);
  return () => { over = true; cancelAnimationFrame(raf); clearTimeout(wt); clearTimeout(ct); document.removeEventListener('keydown', key); };
}

/* ---------- Order Up: remember what the customer wants, then put it on the tray in any order ---------- */
const FOOD = [
  ['Donut', '<circle cx="24" cy="24" r="18" fill="#D9A05A"' + S3 + '/><path d="M24 8a16 16 0 0 1 16 16c0 5-4 3-6 7s-6 1-10 4-7-2-10-3-6-4-6-8A16 16 0 0 1 24 8Z" fill="#F48FA0"/><circle cx="24" cy="24" r="6" fill="#FFF6E6"' + S3 + '/><path d="M15 17l2 2M31 14l-1 3M34 25l-3 1M15 28l3-1" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'],
  ['Hot cocoa', '<path d="M8 17h26v14a9 9 0 0 1-9 9h-8a9 9 0 0 1-9-9Z" fill="#5EB4F5"' + S3 + '/><path d="M34 21h3a5 5 0 0 1 0 11h-3" fill="none"' + S3 + '/><ellipse cx="21" cy="17" rx="13" ry="4.500" fill="#7B4528"' + S3 + '/><path d="M16 10c-2-3 2-4 0-7M26 10c-2-3 2-4 0-7" fill="none"' + S3 + '/>'],
  ['Cupcake', '<path d="M11 26h26l-4 16H15Z" fill="#FFC93C"' + S3 + '/><path d="M20 27l1 14M28 27l-1 14" stroke="#3A1C12" stroke-width="2"/><path d="M9 26c-3-6 3-9 6-9 1-7 17-7 18 0 4 0 9 3 6 9Z" fill="#CDB2FF"' + S3 + '/><circle cx="24" cy="9" r="4" fill="#FF5A4E"' + S3 + '/>'],
  ['Cookie', '<circle cx="24" cy="24" r="18" fill="#E0A861"' + S3 + '/><g fill="#5A2E1A"><circle cx="17" cy="17" r="3.500"/><circle cx="30" cy="16" r="3"/><circle cx="25" cy="26" r="3.500"/><circle cx="15" cy="30" r="3"/><circle cx="33" cy="31" r="3.500"/></g>'],
  ['Strawberry', '<path d="M24 43C12 36 7 26 10 18c3-7 10-6 14-3 4-3 11-4 14 3 3 8-2 18-14 25Z" fill="#FF5A4E"' + S3 + '/><path d="M14 13c4-5 7-1 10-7 3 6 6 2 10 7-4 4-7 2-10 4-3-2-6 0-10-4Z" fill="#86CF6E"' + S3 + '/><path d="M18 24v2M30 24v2M24 29v2M20 34v1M28 34v1" stroke="#FFE9C9" stroke-width="3" stroke-linecap="round"/>'],
  ['Ice cream', '<path d="M15 25h18L24 45Z" fill="#E0A861"' + S3 + '/><path d="M12 25a12 12 0 1 1 24 0c0 4-4 4-6 1-2 4-5 4-6 0-1 4-4 4-6 0-2 3-6 3-6-1Z" fill="#9EEBD9"' + S3 + '/>'],
  ['Chocolate bar', '<rect x="11" y="6" width="26" height="37" rx="4" fill="#7B4528"' + S3 + '/><path d="M24 7v18M12 16h24" stroke="#3A1C12" stroke-width="2.500"/><path d="M11 25h26v14a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4Z" fill="#16A394"' + S3 + '/>'],
  ['Pretzel', '<path d="M24 37C10 37 6 26 9 18s13-7 15 3c2-10 12-11 15-3s-1 19-15 19Zm-9 2 17-17M33 39 16 22" fill="none" stroke="#3A1C12" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 37C10 37 6 26 9 18s13-7 15 3c2-10 12-11 15-3s-1 19-15 19Zm-9 2 17-17M33 39 16 22" fill="none" stroke="#D98A45" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>']
].map(([name, body]) => ({ name, svg: svg('0 0 48 48', body) }));
const listFood = a => [...new Set(a)].map(i => { const n = a.filter(x => x === i).length; return n + ' ' + FOOD[i].name.toLowerCase() + (n > 1 ? ' portions' : ''); }).join(', ');
function order(host, ctx, done) {
  const k = kit(host), hard = ctx.hard, sizes = hard ? [4, 5, 5, 6, 6] : [3, 3, 4, 4], kinds = hard ? 8 : 6, sec = hard ? 15 : 20; let i = 0, slips = 1, want = [], tray = [], live = false;
  const who = shuffle(ctx.guests.length ? ctx.guests : [{ name: 'The customer', pic: ctx.faces[1].svg }]);
  const top = el('p', 'g-status ou-top'), desk = el('div', 'ou-desk'), face = el('div', 'ou-face'), bub = el('div', 'ou-bub'), plate = el('div', 'ou-tray'), menu = el('div', 'ou-menu' + (hard ? ' wide' : '')), go = el('button', 'btn primary', 'Serve it');
  top.setAttribute('aria-live', 'polite'); go.type = 'button'; desk.append(face, bub); plate.setAttribute('role', 'group'); plate.setAttribute('aria-label', 'Your tray'); host.append(top, k.bar, desk, plate, menu, go);
  FOOD.slice(0, kinds).forEach((f, n) => { const b = el('button', 'ou-item'); b.type = 'button'; b.innerHTML = f.svg + '<span>' + f.name + '</span>'; b.addEventListener('click', () => { if (!live || tray.length >= want.length) return; tray.push(n); ctx.AU.pop(); draw(); }); menu.appendChild(b); });
  function draw() {                                   // the tray has one place for each thing in the order, tap one to take it off again
    plate.textContent = ''; for (let n = 0; n < want.length; n++) { const b = el('button', 'ou-slot'); b.type = 'button'; if (n < tray.length) { b.innerHTML = FOOD[tray[n]].svg; b.setAttribute('aria-label', 'Take off ' + FOOD[tray[n]].name); b.addEventListener('click', () => { if (!live) return; tray.splice(n, 1); ctx.AU.tick(); draw(); }); } else { b.disabled = true; b.setAttribute('aria-label', 'Empty place'); } plate.appendChild(b); }
    go.disabled = !live || tray.length < want.length; menu.classList.toggle('live', live); menu.querySelectorAll('button').forEach(b => { b.disabled = !live; });
  }
  const show = cls => { bub.className = 'ou-bub ' + (cls || ''); bub.innerHTML = want.map(n => FOOD[n].svg).join(''); bub.setAttribute('role', 'img'); bub.setAttribute('aria-label', listFood(want)); };
  const talk = (s, cls) => { bub.className = 'ou-bub ' + (cls || ''); bub.textContent = s; bub.removeAttribute('role'); bub.removeAttribute('aria-label'); };
  function next() {
    const c = who[i % who.length]; want = Array.from({ length: sizes[i] }, () => Math.floor(Math.random() * kinds)); if (new Set(want).size === 1) want[0] = (want[0] + 1) % kinds; want.sort((a, b) => a - b); tray = []; live = false;
    face.innerHTML = c.pic; face.classList.remove('in'); void face.offsetWidth; face.classList.add('in'); k.bar.style.setProperty('--w', '100%');
    top.textContent = 'Customer ' + (i + 1) + ' of ' + sizes.length + '. Remember what ' + c.name + ' wants.'; show(); draw(); ctx.AU.ding();
    k.after(1200 + want.length * (hard ? 420 : 650), () => { live = true; talk('Can you remember?'); top.textContent = 'Put it on the tray, in any order.'; draw(); k.countdown(sec, serve); });
  }
  function serve() {
    if (!live) return; live = false; k.halt(); const good = tray.length === want.length && tray.slice().sort((a, b) => a - b).join() === want.join(); draw(); i++;
    if (good) { ctx.AU.good(); ctx.buzz(15); talk('Yum, thank you!', 'ok'); top.textContent = 'Just right.'; face.classList.add('happy'); k.after(1100, () => { face.classList.remove('happy'); if (i >= sizes.length) done(true); else next(); }); return; }
    ctx.AU.bad(); show('no'); const lost = slips-- <= 0; top.textContent = lost ? 'Oh no, that was the second mix-up.' : 'Not quite. This is what they wanted. One mix-up is fine.'; k.after(2300, () => { if (lost) done(false); else if (i >= sizes.length) done(true); else next(); });
  }
  go.addEventListener('click', serve); top.tabIndex = -1; top.focus({ preventScroll: true }); next(); return k.stop;
}

SUP.games = {
  beat:    { name: 'Bite the Beat', what: 'Bite each chocolate on the beat as it rolls into your mouth.', run: beat },
  order:   { name: 'Order Up',      what: 'Remember what the customer wants and fill the tray.', run: order },
  quiz:    { name: 'Quick quiz',    what: 'Five questions. Answer before the bar runs out.', run: quiz },
  pairs:   { name: 'Egg pairs',     what: 'Flip the cards and match every pair in time.', run: pairs },
  pattern: { name: 'Copy the eggs', what: 'Watch the eggs light up, then tap the same order.', run: pattern }
};
})();
