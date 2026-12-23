/* Three mini games. Each one is run(host, ctx, done): draw into host, call done(true or false) once, return a stop function. */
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

SUP.games = {
  quiz:    { name: 'Quick quiz',    what: 'Five questions. Answer before the bar runs out.', run: quiz },
  pairs:   { name: 'Egg pairs',     what: 'Flip the cards and match every pair in time.', run: pairs },
  pattern: { name: 'Copy the eggs', what: 'Watch the eggs light up, then tap the same order.', run: pattern }
};
})();
