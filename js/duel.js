/* Card duels. The first half is the rules, with nothing drawn, so they can be tested alone. The second half is the screen.
   Both teams lie open. Three rounds, each about one number, in an order everyone can see. Both sides choose in secret. */
(() => { 'use strict';
const STATS = { atk: 'Attack', def: 'Defense', spd: 'Speed' }, KEYS = Object.keys(STATS);

/* ---------- rules ---------- */
function makeRules(CHARS, starsOf, cap, rand) {                          // starsOf(card): 1 to 6, rand(n): whole number from 0 to n - 1
  const sum = team => team.reduce((a, c) => a + starsOf(c), 0), legal = team => team.length === 3 && sum(team) <= cap;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function triples(L, fn) { for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) for (let k = j + 1; k < L.length; k++) fn([L[i], L[j], L[k]]); }
  const beats = (a, b, stat) => a[stat] !== b[stat] ? a[stat] > b[stat] : a.hp >= b.hp;      // a is always the player: the higher number, then HP, and a perfect tie goes to the player
  function best(L) {                                                     // a good legal team, or null when there is none. The logarithm likes three useful cards more than one giant
    let top = null, score = -1; triples(L, t => { if (!legal(t)) return; const s = t.reduce((a, c) => a + Math.log(c.atk) + Math.log(c.def) + Math.log(c.spd), 0); if (s > score) { score = s; top = t; } }); return top;
  }
  function visitor(team) {                                               // a team within one star of the player's. Takku and Ary are never in it
    const want = Math.max(3, Math.min(cap, sum(team) + rand(3) - 1)), fit = []; triples(CHARS.filter(c => c.r !== 'special'), t => { if (sum(t) === want) fit.push(t); });
    return shuffle(fit[rand(fit.length)]);
  }
  /* chance that the visitor wins from here when the player plays any card at random. need: rounds each side still has to win */
  function chance(his, mine, order, needH, needM) {
    if (!needH) return 1; if (!needM) return 0; return Math.max(...his.map(h => after(h, his, mine, order, needH, needM)));
  }
  const after = (h, his, mine, order, needH, needM) => mine.reduce((a, m) => { const lost = beats(m, h, order[0]) ? 0 : 1; return a + chance(his.filter(c => c !== h), mine.filter(c => c !== m), order.slice(1), needH - lost, needM - (1 - lost)); }, 0) / mine.length;
  function choose(his, mine, order, needH, needM, smart) {               // what the visitor plays. It only looks at the open cards, never at what the player is about to choose
    if (rand(1000) >= smart * 1000) return his[rand(his.length)];
    const v = his.map(h => after(h, his, mine, order, needH, needM)), top = Math.max(...v), L = his.filter((_, i) => v[i] > top - 1e-9); return L[rand(L.length)];
  }
  return { sum, legal, best, visitor, beats, choose, order: () => shuffle(KEYS) };
}

/* ---------- visitors ---------- */
const VISITORS = [['Mr. Toffee', 'I only came in for a biscuit.', '#C9CED6', '#7FB4E8'], ['Nina', 'My cards smell of cinnamon.', '#5A2E1A', '#F48FA0'], ['Captain Bun', 'Prepare to be buttered!', '#D98A45', '#5C8F4A'], ['Auntie Plum', 'I will go easy on you, dear.', '#8A5FC4', '#FFC93C'], ['Pip', 'I practised on my cat.', '#FFC93C', '#FF5A4E'], ['Professor Crumb', 'I have a theory about this.', '#3A1C12', '#9EEBD9'], ['Lulu', 'Winner gets the last donut?', '#FF5A4E', '#CDB2FF'], ['Old Barley', 'Back in my day, cards were bread.', '#EDE6DA', '#D39767']];
const face = v => '<svg viewBox="0 0 48 48" aria-hidden="true" stroke="#3A1C12" stroke-width="2.500" stroke-linejoin="round"><path d="M7 47c0-10 7-14 17-14s17 4 17 14Z" fill="' + v[3] + '"/><circle cx="24" cy="21" r="14" fill="#FFD9B8"/><path d="M9 21C8 8 16 4 24 4s16 4 15 17c-5-1-8-4-10-8-4 5-12 8-20 8Z" fill="' + v[2] + '"/><circle cx="19" cy="24" r="1.600" fill="#3A1C12" stroke="none"/><circle cx="29" cy="24" r="1.600" fill="#3A1C12" stroke="none"/><path d="M20 29c2 2 6 2 8 0" fill="none" stroke-linecap="round"/></svg>';
let lastV = -1;

/* ---------- screen ---------- */
/* o: rules, team, foe, smart, rand, AU, buzz, look(card, is it the visitor's) -> { name, pic, bg, stars, dark, tag }, end(won) is called once, the moment it is decided, and returns what the last button does */
function run(host, o) {
  const R = o.rules, ids = new Set(), after = (ms, fn) => { const id = setTimeout(() => { ids.delete(id); fn(); }, ms); ids.add(id); };
  let v = o.rand(VISITORS.length); if (v === lastV) v = (v + 1) % VISITORS.length; lastV = v; const V = VISITORS[v];
  const order = R.order(), res = []; let his = o.foe.slice(), mine = o.team.slice(), his1 = null, busy = false;
  const won = () => res.filter(x => x).length, lost = () => res.length - won();
  host.innerHTML = '<div class="du-who">' + face(V) + '<p><b>' + V[0] + '</b><span>' + V[1] + '</span></p></div><div class="du-row" id="duHis"></div><div class="du-mid"><ol class="du-rounds"></ol><p class="du-say" role="status" aria-live="polite"></p><button class="btn primary" type="button" id="duNext"></button></div><div class="du-row" id="duMine" role="group" aria-label="Your cards"></div>';
  const $ = s => host.querySelector(s), say = $('.du-say'), next = $('#duNext');
  const inner = (c, foe) => { const l = o.look(c, foe); return '<i class="du-star">' + l.stars + '★</i>' + l.tag + '<img alt="" class="' + (l.dark ? 'dark' : '') + '" src="' + l.pic + '"><b>' + l.name + '</b><dl>' + [['hp', 'HP']].concat(Object.entries(STATS)).map(([k, n]) => '<div data-s="' + k + '"><dt>' + n + '</dt><dd>' + c[k] + '</dd></div>').join('') + '</dl>'; };
  const label = c => { const l = o.look(c); return l.name + ', ' + l.stars + ' stars, HP ' + c.hp + ', ' + KEYS.map(k => STATS[k] + ' ' + c[k]).join(', '); };
  const build = (row, team, tag) => { const m = new Map(); team.forEach(c => { const e = document.createElement(tag); e.className = 'du-card'; e.style.background = o.look(c).bg; e.innerHTML = inner(c, tag === 'div'); if (tag === 'button') { e.type = 'button'; e.setAttribute('aria-label', label(c)); e.addEventListener('click', () => play(c)); } row.appendChild(e); m.set(c, e); }); return m; };
  const H = build($('#duHis'), o.foe, 'div'), M = build($('#duMine'), o.team, 'button');
  function rounds(live) { $('.du-rounds').innerHTML = order.map((k, i) => '<li class="' + (i < res.length ? (res[i] ? 'won' : 'lost') : live && i === res.length ? 'now' : '') + '"><b>' + STATS[k] + '</b><span>' + (i < res.length ? (res[i] ? 'You' : 'Visitor') : 'Round ' + (i + 1)) + '</span></li>').join(''); }
  function start() {                                                     // the visitor has made up their mind before the player can choose
    const n = res.length, k = order[n]; his1 = R.choose(his, mine, order.slice(n), 2 - lost(), 2 - won(), o.smart); busy = false; next.hidden = true; rounds(true);
    [H, M].forEach(m => m.forEach(e => { if (e.classList.contains('up')) e.classList.add('used'); e.classList.remove('up', 'win1', 'low'); e.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x.dataset.s === k)); }));
    M.forEach((e, c) => { e.disabled = !mine.includes(c); }); say.innerHTML = '<b>' + STATS[k] + ' round</b>' + (n === 2 ? 'Your last card. Tap it!' : 'Tap a card. The higher ' + STATS[k] + ' wins.');
  }
  function play(c) {
    if (busy || !mine.includes(c)) return; busy = true; const k = order[res.length], h = his1; M.forEach(e => { e.disabled = true; }); M.get(c).classList.add('up'); o.AU.tick(); say.innerHTML = '<b>' + STATS[k] + ' ' + c[k] + '</b>' + V[0] + ' plays...';
    after(750, () => {
      const w = R.beats(c, h, k), tie = c[k] === h[k], a = w ? c : h, an = o.look(a).name; H.get(h).classList.add('up', w ? 'low' : 'win1'); M.get(c).classList.add(w ? 'win1' : 'low');
      mine = mine.filter(x => x !== c); his = his.filter(x => x !== h); res.push(w); rounds(); o.AU.pop(); after(160, () => o.AU[w ? 'good' : 'bad']()); o.buzz(w ? [15, 25, 15] : 20);
      say.innerHTML = '<b>' + c[k] + ' against ' + h[k] + '</b>' + (tie ? (c.hp === h.hp ? 'A perfect tie goes to you.' : 'A tie! ' + an + ' has more HP.') : an + ' wins' + (o.look(a).dark ? '!' : ' with ' + a.move + '!'));
      const over = won() === 2 || lost() === 2, fin = over ? o.end(won() === 2) : start; next.textContent = over ? 'See the result' : 'Next round'; next.onclick = fin; next.hidden = false; next.focus({ preventScroll: true });
    });
  }
  start(); return () => { ids.forEach(clearTimeout); ids.clear(); };
}
SUP.duel = { makeRules, run };
})();
