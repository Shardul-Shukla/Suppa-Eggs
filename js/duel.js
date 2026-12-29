/* Card duels. The first half is the rules, with nothing drawn, so they can be tested alone. The second half is the screen.
   Both teams lie open. Three rounds, each about one number, in an order everyone can see. Both sides choose in secret.
   Each side has one Cheer for the whole duel: it adds a tenth of the card's HP to its number in that round. */
(() => { 'use strict';
const STATS = { atk: 'Attack', def: 'Defense', spd: 'Speed' }, KEYS = Object.keys(STATS);

/* ---------- rules ---------- */
function makeRules(CHARS, starsOf, cap, rand) {                          // starsOf(card): 1 to 6, rand(n): whole number from 0 to n - 1
  const sum = team => team.reduce((a, c) => a + starsOf(c), 0), legal = team => team.length === 3 && sum(team) <= cap;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function triples(L, fn) { for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) for (let k = j + 1; k < L.length; k++) fn([L[i], L[j], L[k]]); }
  const cheer = c => Math.max(1, Math.round(c.hp / 10)), power = (c, stat, on) => c[stat] + (on ? cheer(c) : 0);
  const beats = (a, b, stat, ca, cb) => { const x = power(a, stat, ca), y = power(b, stat, cb); return x !== y ? x > y : a.hp >= b.hp; };      // a is always the player: the higher number, then HP, and a perfect tie goes to the player
  function best(L, bond) {                                               // a good legal team, or null when there is none. The logarithm likes three useful cards more than one giant. bond(team): the team with its friendship bonus
    let top = null, score = -1; triples(L, t => { if (!legal(t)) return; const s = (bond ? bond(t) : t).reduce((a, c) => a + Math.log(c.atk) + Math.log(c.def) + Math.log(c.spd), 0); if (s > score) { score = s; top = t; } }); return top;
  }
  function visitor(team) {                                               // a team within one star of the player's. Takku and Ary are never in it
    const want = Math.max(3, Math.min(cap, sum(team) + rand(3) - 1)), fit = []; triples(CHARS.filter(c => c.r !== 'special'), t => { if (sum(t) === want) fit.push(t); });
    return shuffle(fit[rand(fit.length)]);
  }
  /* chance that the visitor wins from here when the player plays at random. need: rounds each side still has to win, hc and mc: whose cheer is left */
  const opts = (L, ch) => L.flatMap(c => (ch ? [{ c, cheer: false }, { c, cheer: true }] : [{ c, cheer: false }]));
  function chance(his, mine, order, needH, needM, hc, mc) {
    if (!needH) return 1; if (!needM) return 0; return Math.max(...opts(his, hc).map(h => after(h, his, mine, order, needH, needM, hc, mc)));
  }
  const after = (h, his, mine, order, needH, needM, hc, mc) => { const O = opts(mine, mc); return O.reduce((a, m) => { const lost = beats(m.c, h.c, order[0], m.cheer, h.cheer) ? 0 : 1; return a + chance(his.filter(c => c !== h.c), mine.filter(c => c !== m.c), order.slice(1), needH - lost, needM - (1 - lost), hc && !h.cheer, mc && !m.cheer); }, 0) / O.length; };
  function choose(his, mine, order, needH, needM, smart, hc, mc) {       // what the visitor plays: { c, cheer }. It only looks at the open cards, never at what the player is about to choose
    if (rand(1000) >= smart * 1000) return { c: his[rand(his.length)], cheer: !!hc && (his.length === 1 || rand(3) === 0) };
    const O = opts(his, hc), v = O.map(h => after(h, his, mine, order, needH, needM, hc, mc)), top = Math.max(...v), L = O.filter((_, i) => v[i] > top - 1e-9), save = L.filter(h => !h.cheer), P = save.length ? save : L; return P[rand(P.length)];      // a cheer that changes nothing is kept
  }
  return { sum, legal, best, visitor, beats, choose, cheer, power, order: () => shuffle(KEYS) };
}

/* ---------- visitors ---------- */
const VISITORS = [['Mr. Toffee', 'I only came in for a biscuit.', '#C9CED6', '#7FB4E8'], ['Nina', 'My cards smell of cinnamon.', '#5A2E1A', '#F48FA0'], ['Captain Bun', 'Prepare to be buttered!', '#D98A45', '#5C8F4A'], ['Auntie Plum', 'I will go easy on you, dear.', '#8A5FC4', '#FFC93C'], ['Pip', 'I practised on my cat.', '#FFC93C', '#FF5A4E'], ['Professor Crumb', 'I have a theory about this.', '#3A1C12', '#9EEBD9'], ['Lulu', 'Winner gets the last donut?', '#FF5A4E', '#CDB2FF'], ['Old Barley', 'Back in my day, cards were bread.', '#EDE6DA', '#D39767']];
const face = v => '<svg viewBox="0 0 48 48" aria-hidden="true" stroke="#3A1C12" stroke-width="2.500" stroke-linejoin="round"><path d="M7 47c0-10 7-14 17-14s17 4 17 14Z" fill="' + v[3] + '"/><circle cx="24" cy="21" r="14" fill="#FFD9B8"/><path d="M9 21C8 8 16 4 24 4s16 4 15 17c-5-1-8-4-10-8-4 5-12 8-20 8Z" fill="' + v[2] + '"/><circle cx="19" cy="24" r="1.600" fill="#3A1C12" stroke="none"/><circle cx="29" cy="24" r="1.600" fill="#3A1C12" stroke="none"/><path d="M20 29c2 2 6 2 8 0" fill="none" stroke-linecap="round"/></svg>';
let lastV = -1;

/* ---------- screen ---------- */
/* o: rules, team, foe, smart, level (what kind of visitor), calm (less movement), rand, AU, buzz, look(card, is it the visitor's) -> { name, pic, bg, stars, dark, tag }, net: a duel against a real player, see online.js, same: the visitor from before once more. end(won) is called once, the moment the last card is tapped, so leaving during the fight loses nothing. It returns what the last button does */
function run(host, o) {
  const R = o.rules, ids = new Set(), after = (ms, fn) => { const id = setTimeout(() => { ids.delete(id); fn(); }, ms); ids.add(id); };
  const N = o.net; let v = lastV; if (!o.same || v < 0) { v = o.rand(VISITORS.length); if (v === lastV) v = (v + 1) % VISITORS.length; } lastV = v; const V = N ? [N.name, 'Real player'].concat(VISITORS[[...N.pid].reduce((a, c) => a + c.charCodeAt(0), 0) % VISITORS.length].slice(2)) : VISITORS[v];      // a real player always gets the same face
  const order = N ? N.view.order : R.order(), res = []; let his = o.foe.slice(), mine = o.team.slice(), his1 = null, busy = false;
  const won = () => res.filter(x => x).length, lost = () => res.length - won(); let myCheer = true, hisCheer = true, cheerOn = false;
  host.innerHTML = '<div class="du-who">' + face(V) + '<p><b>' + SUP.esc(V[0]) + ' <i class="du-lv">' + o.level + '</i></b><span>' + V[1] + '</span></p><em class="du-has"></em></div><div class="du-row" id="duHis"></div><div class="du-mid"><ol class="du-rounds"></ol><p class="du-say" role="status" aria-live="polite"></p><button class="du-cheer" type="button" id="duCheer" aria-pressed="false"></button></div><div class="du-row" id="duMine" role="group" aria-label="Your cards"></div><div class="du-fight" hidden></div>';
  const $ = s => host.querySelector(s), say = $('.du-say'), ch = $('#duCheer'), F = $('.du-fight');
  const inner = (c, foe) => { const l = o.look(c, foe); return '<i class="du-star">' + l.stars + '★</i>' + l.tag + '<img alt="" class="' + (l.dark ? 'dark' : '') + '" src="' + l.pic + '"><b>' + l.name + '</b><dl>' + [['hp', 'HP']].concat(Object.entries(STATS)).map(([k, n]) => '<div data-s="' + k + '"><dt>' + n + '</dt><dd>' + c[k] + '</dd></div>').join('') + '</dl>'; };
  const label = c => { const l = o.look(c); return l.name + ', ' + l.stars + ' stars, HP ' + c.hp + ', ' + KEYS.map(k => STATS[k] + ' ' + c[k]).join(', '); };
  const build = (row, team, tag) => { const m = new Map(); team.forEach((c, i) => { const e = document.createElement(tag); e.className = 'du-card deal'; e.style.setProperty('--i', i + (tag === 'div' ? 0 : 3)); e.style.background = o.look(c).bg; e.innerHTML = inner(c, tag === 'div'); if (tag === 'button') { e.type = 'button'; e.setAttribute('aria-label', label(c)); e.addEventListener('click', () => play(c)); } row.appendChild(e); m.set(c, e); }); return m; };
  const H = build($('#duHis'), o.foe, 'div'), M = build($('#duMine'), o.team, 'button');
  function rounds(live) { $('.du-rounds').innerHTML = order.map((k, i) => '<li class="' + (i < res.length ? (res[i] ? 'won' : 'lost') : live && i === res.length ? 'now' : '') + '"><b>' + STATS[k] + '</b><span>' + (i < res.length ? (res[i] ? 'You' : N ? 'Them' : 'Visitor') : 'Round ' + (i + 1)) + '</span></li>').join(''); }
  const has = () => { $('.du-has').textContent = N && !N.view.chosen && N.view.ready ? 'Ready!' : hisCheer ? 'Has a cheer' : 'Cheer used'; };
  function drawCheer() {
    const k = order[res.length]; ch.disabled = !myCheer; ch.setAttribute('aria-pressed', cheerOn); ch.innerHTML = !myCheer ? 'Cheer used' : cheerOn ? '<b>Cheering!</b> Now tap a card' : '<b>Cheer</b> + a tenth of HP, once'; has();
    M.forEach((e, c) => { KEYS.forEach(s => { e.querySelector('[data-s="' + s + '"] dd').innerHTML = cheerOn && s === k && mine.includes(c) ? '<u>' + R.power(c, s, true) + '</u>' : c[s]; }); });
  }
  ch.addEventListener('click', () => { if (busy || !myCheer) return; cheerOn = !cheerOn; o.AU.tick(); drawCheer(); });
  /* against a real player: the server says when both have chosen */
  let ended = false, clock = 0, dueAt = 0; const due = () => { dueAt = performance.now() + (N.view.secs || 0) * 1000; };
  function follow() {                                                    // true when there is something to show instead of the next choice
    const V2 = N.view, r = V2.rounds[res.length]; if (ended) return true; if (r) { busy = true; fight(o.team[r.mine], o.foe[r.foe], r.myCheer, r.foeCheer, r.win, r.coin); return true; }
    if (V2.over) { ended = true; o.end(V2.won, V2.left)(); return true; } return false;
  }
  if (N) {
    clock = setInterval(() => { const e = $('.du-rounds .now span'); if (e && F.hidden) e.textContent = N.view.chosen || busy ? 'Chosen' : Math.max(0, Math.ceil((dueAt - performance.now()) / 1000)) + ' s'; }, 250); due();
    N.onView = () => { if (F.hidden && !follow()) { due(); has(); } }; N.onLost = () => { if (!ended) { ended = true; o.lost(); } };
    N.onBack = () => { if (ended || !F.hidden) return; const was = dueAt; M.forEach(e => e.classList.remove('up')); start(); if (!busy) { dueAt = was; say.lastChild.textContent = 'That card did not count. Please tap a card again.'; } };
  }
  function start() {                                                     // the visitor has made up their mind before the player can choose
    if (N) { F.hidden = true; F.innerHTML = ''; if (follow()) return; due(); }
    const n = res.length, k = order[n]; his1 = N ? null : R.choose(his, mine, order.slice(n), 2 - lost(), 2 - won(), o.smart, hisCheer, myCheer); busy = false; cheerOn = false; F.hidden = true; F.innerHTML = ''; rounds(true);
    H.forEach((e, c) => e.classList.toggle('used', !his.includes(c))); M.forEach((e, c) => { e.classList.toggle('used', !mine.includes(c)); e.disabled = !mine.includes(c); });
    [H, M].forEach(m => m.forEach(e => e.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x.dataset.s === k)))); drawCheer();
    say.innerHTML = '<b>' + STATS[k] + ' round</b>' + (n === 2 ? 'Your last card. ' + (myCheer ? 'Give it your cheer!' : 'Tap it!') : 'Tap a card. The higher ' + STATS[k] + ' wins.'); if (n) M.get(mine[0]).focus({ preventScroll: true });
  }
  /* the fight: both cards fly in, the visitor's one turns over, the numbers count up, then they crash into each other */
  function play(c) {
    if (busy || !mine.includes(c)) return; busy = true; if (!N) { fight(c, his1.c, cheerOn, his1.cheer, R.beats(c, his1.c, order[res.length], cheerOn, his1.cheer)); return; }
    N.play(o.team.indexOf(c), cheerOn); o.AU.tick(); o.buzz(10); M.forEach((e, x) => { e.disabled = true; e.classList.toggle('up', x === c); }); ch.disabled = true; say.innerHTML = '<b>' + o.look(c).name + (cheerOn ? ' with a cheer' : '') + '</b>Waiting for ' + SUP.esc(N.name) + '.';
  }
  function fight(c, h, cc, hh, w, coin) {
    M.forEach(e => e.classList.remove('up')); const k = order[res.length], a = R.power(c, k, cc), b = R.power(h, k, hh), top = w ? c : h, an = o.look(top).name, lc = o.look(c), lh = o.look(h, true), calm = o.calm;
    if (cc) myCheer = false; if (hh) hisCheer = false; mine = mine.filter(x => x !== c); his = his.filter(x => x !== h); res.push(w); M.forEach(e => { e.disabled = true; }); ch.disabled = true;
    const over = won() === 2 || lost() === 2, fin = over ? (ended = true, o.end(won() === 2, '')) : start, why = a === b ? (coin ? 'A perfect tie! The coin landed on ' + an + '.' : c.hp === h.hp ? 'A perfect tie goes to you.' : 'A tie! ' + an + ' has more HP.') : an + ' wins' + (o.look(top).dark ? '!' : ' with ' + top.move + '!');
    const f = (l, cls) => '<div class="du-f ' + cls + '"><div class="du-fc" style="background:' + l.bg + '"><img alt="" class="' + (l.dark ? 'dark' : '') + '" src="' + l.pic + '"><b>' + l.name + '</b></div><span class="du-n">0</span><em class="du-plus" hidden></em></div>';
    F.className = 'du-fight k-' + k; F.innerHTML = '<p class="du-ft">' + STATS[k] + '!</p><div class="du-ring">' + f(lc, 'mine') + f(lh, 'his down') + '<i class="du-boom"></i></div><p class="du-out" role="status" aria-live="polite"></p><button class="btn primary" type="button" id="duNext" hidden></button>'; F.hidden = false;
    const ring = F.querySelector('.du-ring'), fm = F.querySelector('.mine'), fh = F.querySelector('.his'), nm = fm.querySelector('.du-n'), nh = fh.querySelector('.du-n'), boom = F.querySelector('.du-boom'), an8 = (e, kf, ms, more) => { if (!calm && e.animate) e.animate(kf, Object.assign({ duration: ms, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' }, more)); };
    let done = false; const timers = [], at = (ms, fn) => { const id = setTimeout(() => { ids.delete(id); if (!done) fn(); }, calm ? ms * 0.55 : ms); ids.add(id); timers.push(id); };
    const plus = (el, card) => { const p = el.querySelector('.du-plus'); p.textContent = 'Cheer +' + R.cheer(card); p.hidden = false; };
    function finish() {                                                  // also when the player taps to skip
      if (done) return; done = true; timers.forEach(i => { clearTimeout(i); ids.delete(i); }); ring.getAnimations && ring.getAnimations({ subtree: true }).forEach(x => x.cancel());
      fh.classList.remove('down'); nm.textContent = a; nh.textContent = b; if (cc) plus(fm, c); if (hh) plus(fh, h); (w ? fm : fh).classList.add('win1'); (w ? fh : fm).classList.add('low'); rounds();
      if (w && !calm) for (let i = 0; i < 16; i++) { const s = document.createElement('i'); s.className = 'du-bit'; s.style.cssText = '--x:' + (o.rand(260) - 130) + 'px;--y:' + (-40 - o.rand(130)) + 'px;--d:' + o.rand(120) + 'ms;background:' + ['#FFC93C', '#FF86A8', '#8EE3F5', '#86CF6E'][i % 4]; fm.append(s); }
      o.AU[w ? 'good' : 'bad'](); o.buzz(w ? [15, 25, 15] : 20); F.querySelector('.du-out').innerHTML = '<b>' + a + ' against ' + b + '</b>' + why; const next = F.querySelector('#duNext'); next.textContent = over ? 'See the result' : 'Next round'; next.onclick = e => { e.stopPropagation(); fin(); }; next.hidden = false; next.focus({ preventScroll: true });
    }
    F.onclick = () => { if (!done && performance.now() - t0 > 350) { o.AU.hit(k); finish(); } }; const t0 = performance.now();
    o.AU.whoosh(true); an8(fm, [{ transform: 'translateY(260px) rotate(-14deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 380); an8(fh, [{ transform: 'translateY(-260px) rotate(14deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 380, { delay: 200 });
    at(200, () => o.AU.whoosh()); [0, 1, 2, 3].forEach(i => at(560 + i * 95, () => { o.AU.drum(i); an8(fh, [{ transform: 'rotate(' + (i % 2 ? 4 : -4) + 'deg) scale(1.03)' }, { transform: 'none' }], 90); }));
    at(960, () => { o.AU.flip(); o.buzz(8); an8(fh.firstChild, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], 110, { easing: 'ease-in', fill: 'forwards' }); });
    at(1070, () => { fh.classList.remove('down'); fh.firstChild.getAnimations && fh.firstChild.getAnimations().forEach(x => x.cancel()); an8(fh.firstChild, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1.1)' }, { transform: 'scaleX(1)' }], 200); });
    for (let i = 1; i <= 8; i++) at(1280 + i * 50, () => { nm.textContent = Math.round(c[k] * i / 8); nh.textContent = Math.round(h[k] * i / 8); o.AU.count(i); });
    let t = 1800; if (cc || hh) { at(t, () => { o.AU.cheer(); o.buzz([10, 20, 10]); [[cc, fm, c, nm, a], [hh, fh, h, nh, b]].forEach(([on, el, card, n, v]) => { if (!on) return; plus(el, card); n.textContent = v; an8(el.querySelector('.du-plus'), [{ transform: 'translateX(-50%) scale(.2) rotate(-20deg)' }, { transform: 'translateX(-50%) scale(1.25) rotate(4deg)' }, { transform: 'translateX(-50%)' }], 380); an8(n, [{ transform: 'scale(1)' }, { transform: 'scale(1.6)' }, { transform: 'scale(1)' }], 380); }); }); t += 620; }
    const run = (el, s) => an8(el, k === 'spd' ? [{ transform: 'none' }, { transform: 'translateX(' + -30 * s + 'px) skewX(' + 10 * s + 'deg)', offset: 0.45 }, { transform: 'translateX(' + 46 * s + 'px) skewX(' + -14 * s + 'deg)', offset: 0.62 }, { transform: 'translateX(' + -8 * s + 'px)', offset: 0.8 }, { transform: 'none' }] : k === 'def' ? [{ transform: 'none' }, { transform: 'translateX(' + -12 * s + 'px) scale(1.08)', offset: 0.45 }, { transform: 'translateX(' + 34 * s + 'px) scale(1.12)', offset: 0.62 }, { transform: 'translateX(' + 26 * s + 'px) scale(1.08)', offset: 0.78 }, { transform: 'none' }] : [{ transform: 'none' }, { transform: 'translateX(' + -24 * s + 'px) rotate(' + -16 * s + 'deg)', offset: 0.45 }, { transform: 'translateX(' + 42 * s + 'px) rotate(' + 14 * s + 'deg)', offset: 0.62 }, { transform: 'translateX(' + -10 * s + 'px) rotate(' + -4 * s + 'deg)', offset: 0.8 }, { transform: 'none' }], 640, { easing: 'ease-in-out' });
    at(t, () => { o.AU.whoosh(true); run(fm, 1); run(fh, -1); });
    at(t + 390, () => { o.AU.hit(k); o.buzz([45, 20, 20]); boom.className = 'du-boom go'; an8(ring, [0, -9, 8, -6, 4, -2, 0].map((x, i) => ({ transform: 'translate(' + x + 'px,' + (i % 2 ? 4 : -3) + 'px)' })), 300, { easing: 'linear' }); });
    at(t + 660, finish);
  }
  start(); return () => { clearInterval(clock); ids.forEach(clearTimeout); ids.clear(); };
}
SUP.esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
SUP.duel = { makeRules, run };
})();
