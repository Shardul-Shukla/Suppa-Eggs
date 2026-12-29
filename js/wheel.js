/* The daily wheel: how it looks, how it turns, and what it says. Who may turn it and what comes out is decided in rules.js, the prizes stand in config.js.
   A ticket from 0 to 99999 is also a place on the wheel, going around clockwise from the top. So every slice is exactly as big as its chance, and the wheel stops where the ticket says.
   g: everything this needs from game.js, see the call of SUP.makeWheel there. */
(() => { 'use strict';
const INK = '#3A1C12', ALL = 100000, PEG = 15, START = 38, LEAN = 320, SPEED = 1.25, SLOW = 3.1, TURNS = 5;          // PEG: degrees from one peg to the next. START: how it stands when it is opened, with the golden slice in sight. LEAN: it leans back so long before it goes, SPEED: degrees in a thousandth of a second, SLOW: how gently it stops, TURNS: how often it goes around at least while it slows down
const TINT = { k100: '#FFF1D6', k500: '#FF9C7E', k200: '#FFC9D8', crumbs: '#D9A877', gems: '#CDB2FF', gold: '#FFC93C' };

SUP.makeWheel = g => {
  const { $, AU, buzz, RM, RU, D, rars, openDlg, onDlg, dlg, dlgB, num } = g, X = D.x, W = SUP.config.wheel, name = r => rars.find(q => q.id === r).name, pct = n => +(n / ALL * 100).toFixed(3) + '%';
  const S = []; let sum = 0; W.prizes.forEach(p => { const last = S[S.length - 1]; if (p.gold && last && last.gold) { last.w += p.w; last.gold.push(p); } else S.push({ from: sum, w: p.w, p, gold: p.gold ? [p] : null }); sum += p.w; });          // the slices. The golden eggs share one
  const GS = S.find(s => s.gold), byChance = S.slice().sort((a, b) => b.w - a.w), fab = $('#wheelFab'), tint = p => TINT[p.gold ? 'gold' : p.kaudi ? 'k' + p.kaudi : p.crumbs ? 'crumbs' : p.gems ? 'gems' : ''] || (p.egg ? rars.find(r => r.id === p.egg).hex : '#FFE8CB');
  const GOLD = '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M5 22c0-9 5-14 12-14h14c7 0 12 5 12 14Z" fill="#FFDB74" stroke="#3A1C12" stroke-width="3" stroke-linejoin="round"/><rect x="5" y="22" width="38" height="19" rx="3" fill="#FFB020" stroke="#3A1C12" stroke-width="3"/><path d="M14 9v32M34 9v32" stroke="#FFF6D8" stroke-width="4"/><rect x="19" y="18" width="10" height="11" rx="2.500" fill="#FF5A4E" stroke="#3A1C12" stroke-width="3"/></svg>';
  const pic = p => (p.gold ? GOLD : p.egg ? g.eggSvg(p.egg) : p.crumbs ? g.CRUMB : p.hearts ? g.GEM_HEART : p.gems ? g.GEM : g.COIN), what = p => (p.egg ? name(p.egg) + ' egg' : p.crumbs ? g.crumbTxt(p.crumbs) : p.gems ? g.gemTxt(p.gems, p.hearts) : num(p.kaudi) + ' Kaudi'), title = s => (s.gold ? 'Golden chest' : what(s.p));

  /* ---------- drawing. The middle is 0 0, and the slices reach out to 88 ---------- */
  const at = (deg, r) => [Math.sin(deg * Math.PI / 180) * r, -Math.cos(deg * Math.PI / 180) * r].map(v => v.toFixed(2)), deg = n => n / ALL * 360, dot = (a, r, size, more) => { const [x, y] = at(a, r); return '<circle cx="' + x + '" cy="' + y + '" r="' + size + '"' + (more || '') + '/>'; };
  const wedge = (a, b, r) => 'M0 0L' + at(a, r).join(' ') + 'A' + r + ' ' + r + ' 0 ' + (b - a > 180 ? 1 : 0) + ' 1 ' + at(b, r).join(' ') + 'Z', put = (svg, y, w, h) => svg.replace('<svg ', '<svg x="' + -w / 2 + '" y="' + (y - h / 2) + '" width="' + w + '" height="' + h + '" ');
  function slice(s, small) {                             // everything on it stands upright when it is at the top
    const p = s.p, a = deg(s.from), b = deg(s.from + s.w), wide = b - a, k = Math.min(1, wide / 42), egg = p.egg && !p.gold, w = (p.gold ? 14 : egg ? 15 + 12 * k : 13 + 15 * k) * (small ? 1.25 : 1), label = small ? '' : p.kaudi ? num(p.kaudi) : p.crumbs || '';
    return '<path d="' + wedge(a, b, 88) + '" fill="' + tint(p) + '" stroke="' + INK + '" stroke-width="' + (small ? 4 : 2.2) + '" stroke-linejoin="round"/>' + (p.gold ? '<path d="' + wedge(a + wide * 0.34, b - wide * 0.34, 86) + '" fill="#FFF3B0"/>' : '')
      + (small && wide < 25 && !p.gold ? '' : '<g transform="rotate(' + ((a + b) / 2).toFixed(2) + ')">' + put(pic(p), p.gold ? -75 : label ? -67 : -62, w, egg ? w * 1.25 : w) + (label ? '<text y="' + (wide < 42 ? -45 : -39) + '" font-size="' + (wide < 42 ? 11.5 : 17) + '">' + label + '</text>' : '') + '</g>');
  }
  const ring = (n, a0, r, size, more) => Array.from({ length: n }, (_, i) => dot(a0 + i * 360 / n, r, size, more)).join(''), draw = (cls, inner) => '<svg class="' + cls + '" viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">' + inner + '</svg>';
  const disc = () => draw('', S.map(s => slice(s)).join('') + ring(360 / PEG, 0, 83.5, 1.7, ' fill="' + INK + '"')), mini = () => draw('', '<circle r="96" fill="#7B4528" stroke="' + INK + '" stroke-width="5"/>' + S.map(s => slice(s, true)).join('') + '<circle r="15" fill="#FFF6E6" stroke="' + INK + '" stroke-width="5"/>');
  const RIM = draw('wh-rim', '<circle r="92.500" fill="none" stroke="' + INK + '" stroke-width="14"/><circle r="92.500" fill="none" stroke="#7B4528" stroke-width="9.500"/><g class="wh-lamps">' + ring(12, 7.5, 92.5, 2.9) + '</g><g class="wh-lamps b">' + ring(12, 22.5, 92.5, 2.9) + '</g>');
  const HUB = '<svg class="wh-hub" viewBox="-30 -30 60 60" aria-hidden="true" focusable="false"><circle r="27" fill="#FFF6E6" stroke="' + INK + '" stroke-width="4"/><g transform="translate(-14.400 -18.500) scale(.72)"><path d="M20 3C31 3 38 19 38 31c0 11-8 16-18 16S2 42 2 31C2 19 9 3 20 3Z" fill="#FF5A4E" stroke="' + INK + '" stroke-width="4"/><path d="M5 30l7-5 7 5 7-5 7 5" fill="none" stroke="#FFC93C" stroke-width="4" stroke-linejoin="round"/></g></svg>';
  const PIN = '<svg class="wh-pin" viewBox="0 0 30 40" aria-hidden="true" focusable="false"><path d="M4 5.500C4 3 5.500 2 8 2h14c2.500 0 4 1 4 3.500 0 9-5.500 21-9 29.500-.900 2-3.100 2-4 0C9.500 26.500 4 14.500 4 5.500Z" fill="#FF5A4E" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/><circle cx="15" cy="11" r="3.500" fill="#FFF3DF" stroke="' + INK + '" stroke-width="2.200"/></svg>';
  const stars = () => (GS ? [79, 52].map((r, i) => { const [x, y] = at(deg(GS.from + GS.w / 2), r); return '<i class="wh-star" style="left:' + (50 + x / 2) + '%;top:' + (50 + y / 2) + '%;animation-delay:' + -i * 0.8 + 's"></i>'; }).join('') : '');

  /* ---------- how things stand ---------- */
  const open = () => RU.isOpen(D, 'wheel'), left = () => Math.max(0, RU.nextSpin(D) - g.now()), has = () => (D.q.w || []).length > 0, ready = () => open() && !left() && has(), mood = () => (ready() ? 'ready' : left() ? 'wait' : 'net');
  let view = null, sig = ''; const here = v => !!v && view === v && v.el.isConnected, wait = () => (view && view.late ? 'You already had this spin on another device. ' : '') + 'Next free spin in <b>' + g.fmt(left()) + '</b>', NETTXT = 'The wheel needs the internet for a moment. Your spin waits for you.';          // view: the open window. mode: ready, wait, net, turn, chest or won. rot: how far the wheel is turned, in degrees. here: is it still there? A duel with a friend can take its place at any time
  function paint(force) {                                // the button in the corner, the part on the clipboard while that is open, and the clock in the open window
    const on = open(), m = mood(), rdy = m === 'ready', s = [on ? '' : X.xp, m, m === 'wait' ? g.fmt(left()) : ''].join('|'); if (!force && s === sig) return; sig = s;
    fab.hidden = !on; fab.classList.toggle('ready', rdy); fab.lastElementChild.hidden = !rdy; fab.setAttribute('aria-label', 'Daily wheel' + (rdy ? ', 1 free spin is ready' : ''));
    if ($('#wheelBody')) {
      $('#wheelLock').hidden = on; $('#wheelLock').innerHTML = on ? '' : g.lockCard('wheel'); $('#wheelBody').hidden = !on; const pill = $('#wheelPill'), b = $('#wheelBtn'); pill.hidden = !on; pill.textContent = rdy ? 'Ready' : 'Once a day'; pill.className = 'pill ' + (rdy ? 'ready' : 'none');
      $('#wheelBody').classList.toggle('rest', !rdy); $('#wheelWhy').innerHTML = rdy ? 'Your free spin is ready, and every spin wins.' : m === 'wait' ? wait() : NETTXT; b.textContent = rdy ? 'Spin the wheel' : 'See the prizes'; b.classList.toggle('primary', rdy);
    }
    if (here(view) && ['ready', 'wait', 'net'].includes(view.mode)) { if (m !== view.mode) show(m); else if (m === 'wait') dlgB.querySelector('#whSay').firstElementChild.innerHTML = wait(); }
  }
  const part = () => '<div id="wheelLock" hidden></div><div id="wheelBody" hidden><button id="wheelPic" type="button" tabindex="-1" aria-hidden="true">' + mini() + '</button><p class="sub" id="wheelWhy"></p><button class="btn" id="wheelBtn" type="button"></button></div>';          // what the clipboard shows of it, filled by paint

  /* ---------- the window ---------- */
  function openWheel(back) {                             // back: opens the window it was opened from again, and that one is still there now
    AU.unlock(); if (!open()) return; if (back) dlg.close(); if (dlg.open) return;
    openDlg('Daily wheel', '<div class="panel-head"><h3>Daily wheel</h3><button class="btn quiet" type="button" id="dClose">' + (back ? 'Back' : 'Close') + '</button></div><div class="wh-top"><div class="wh" id="wh" role="img" aria-label="A wheel with ' + S.length + ' prizes"><div class="wh-clip"><div class="wh-disc">' + disc() + stars() + '</div></div>' + RIM + HUB + PIN + '<div class="wh-win" id="whWin" hidden></div></div><div class="wh-side"><p class="wh-say" id="whSay" role="status"></p><div class="dlg-foot wh-foot" id="whFoot"></div></div></div>'
      + '<ul class="wh-odds" aria-label="What you can win">' + byChance.map(s => '<li><i style="background:' + tint(s.p) + '">' + pic(s.p) + '</i><span>' + title(s) + '</span><b>' + pct(s.w) + '</b></li>').join('') + '</ul><p class="sub">Each slice is exactly as big as its chance.' + (GS ? ' The golden chest always holds an egg above Rare: ' + GS.gold.map(p => name(p.egg) + ' ' + pct(p.w)).join(', ') + '.' : '') + '</p>');
    const v = view = { mode: '', rot: START, raf: 0, el: dlgB.querySelector('#wh'), disc: dlgB.querySelector('.wh-disc'), pin: dlgB.querySelector('.wh-pin'), prize: null, told: false, late: false, deaf: false, news: null, known: 0, leave: () => { dlg.close(); if (back) back(); } }; pose(v); show(mood()); dlg.scrollTop = 0;
    onDlg('#dClose', v.leave); v.el.addEventListener('click', () => { if (v.mode === 'ready') spin(); else if (v.mode === 'chest') unlock(); });
    g.onClose(() => { if (view === v) view = null; cancelAnimationFrame(v.raf); if (v.prize && !v.told) { g.after(); g.toast((v.prize.gold ? 'Golden chest: ' : 'You won ') + what(v.prize) + '!'); } paint(true); });          // closed while it was still turning: the prize was saved before it slowed down
    if (v.mode !== 'wait') listen(v);
  }
  function listen(v) {                                   // did another device of this player turn it already? Then the prize would not be the one the server gives. news: the question that is on its way, known: when the last one was answered. Without an ID there is nobody to ask
    const p = v.news = g.news(); v.known = p ? 0 : Infinity; if (p) p.then(ok => { if (v.news === p) { v.news = null; v.known = ok ? Date.now() : 0; } });
  }
  const pose = v => { v.disc.style.transform = 'rotate(' + v.rot.toFixed(3) + 'deg)'; };
  function show(m) {                                     // what stands under the wheel
    const v = view, say = dlgB.querySelector('#whSay'), foot = dlgB.querySelector('#whFoot'), p = v.prize, btn = (id, t, main) => '<button class="btn' + (main ? ' primary' : '') + '" type="button" id="' + id + '">' + t + '</button>'; v.mode = v.el.dataset.mode = m;
    say.setAttribute('aria-live', m === 'wait' ? 'off' : 'polite');          // or a screen reader would read out every second
    say.innerHTML = '<span>' + (m === 'ready' ? (v.deaf ? NETTXT : 'One free spin every ' + W.hours + ' hours.<br>Every spin wins!') : m === 'wait' ? wait() : m === 'net' ? NETTXT : m === 'turn' ? 'Round and round it goes…' : m === 'chest' ? '<b>The golden chest!</b><br>There is an egg above Rare inside.'
      : (p.egg ? '<b>' + what(p) + '!</b> ' + (p.egg === 'special' ? 'Takku or Ary is inside. It' : 'It') + ' waits in your bag.' : '<b>' + what(p) + '</b> for ' + (p.crumbs ? 'your album.' : 'you!')) + '<br>Your next free spin comes in ' + W.hours + ' hours.') + '</span>';
    foot.innerHTML = m === 'ready' ? btn('whGo', v.deaf ? 'Try again' : 'Spin the wheel', 1) : m === 'turn' ? '<button class="btn" type="button" disabled>Good luck!</button>' : m === 'chest' ? btn('whOpen', 'Open the golden chest', 1) : m === 'won' && p.egg && g.canOpen(p.egg) ? btn('whEgg', 'Open the egg now', 1) + btn('whBye', 'Later') : m === 'won' ? btn('whBye', 'Nice', 1) : btn('whBye', 'See you then');
    onDlg('#whGo', spin); onDlg('#whOpen', unlock); onDlg('#whBye', v.leave); onDlg('#whEgg', () => { dlg.close(); g.openEgg(p.egg); }); const f = foot.querySelector('.primary') || foot.querySelector('button:not([disabled])'); if (f) f.focus({ preventScroll: true });
  }

  /* ---------- turning ---------- */
  function spin() {                                      // it starts at once and keeps going until it is known what the ticket says, then it slows down and stops there
    const v = view; if (!v || v.mode !== 'ready') return; if (!v.news && Date.now() - v.known > 60000) listen(v); v.deaf = false; AU.unlock(); AU.whoosh(true); show('turn'); let r = null, end = null, t0 = 0, was = 0, speed = 0, peg = Math.floor(v.rot / PEG), heard = 0, kick = 0; const from = v.rot, done = ms => setTimeout(() => { if (here(v)) stopped(v); }, ms);
    const goal = () => {                                 // how far it turns from here. Without a prize it goes back to how it stood, so it never points at something nobody gets
      let to = START; if (r.ok) { const s = S.find(q => r.at < q.from + q.w), a = deg(s.from), b = deg(s.from + s.w), edge = Math.min(2, (b - a) * 0.16); to = -Math.max(a + edge, Math.min(b - edge, deg(r.at))); }          // edge: a hair away from the line, so everybody sees which slice it is
      const least = v.rot + 360 * (r.ok ? TURNS : 1); return least + ((to - least) % 360 + 360) % 360;
    };
    (v.news || Promise.resolve(true)).then(ok => { if (!here(v)) return; v.deaf = !ok; r = ok ? g.act({ a: 'spin' }) : { ok: false }; if (r.ok) v.prize = r.prize; paint(true); if (RM) { v.rot = goal(); pose(v); done(700); } }); if (RM) return;
    const step = now => {
      if (!here(v)) return; if (!t0) t0 = was = now; const t = now - t0, dt = Math.min(50, now - was);
      if (t < LEAN) v.rot = from - 9 * (1 - Math.pow(1 - t / LEAN, 2));
      else if (!end) { speed = Math.min(SPEED, speed + dt * SPEED / 240); v.rot += speed * dt; if (r && speed === SPEED) { const d = goal() - v.rot; end = { a: v.rot, d, t: now, T: d * SLOW / SPEED }; } }          // so it slows down from just the speed it has
      else v.rot = end.a + end.d * (1 - Math.pow(1 - Math.min(1, (now - end.t) / end.T), SLOW));
      const n = Math.floor(v.rot / PEG), gap = now - heard; if (n > peg && gap > 45) { heard = now; kick = 1; AU.clack(gap > 130 ? 1 : 0.55); if (gap > 110) buzz(6); } peg = Math.max(peg, n);
      pose(v); kick *= Math.exp((was - now) / 70); was = now; v.pin.style.transform = 'rotate(' + (-20 * kick).toFixed(1) + 'deg)';
      if (end && now - end.t >= end.T) { v.pin.style.transform = ''; done(420); } else v.raf = requestAnimationFrame(step);
    };
    v.raf = requestAnimationFrame(step);
  }
  function card(p, txt, cls) { const e = dlgB.querySelector('#whWin'); e.className = 'wh-win'; e.style.setProperty('--tint', tint(p)); e.innerHTML = '<div><span class="wh-pic">' + pic(p) + '</span><b>' + txt + '</b></div>'; e.hidden = false; void e.offsetWidth; e.classList.add('in', cls); }          // offsetWidth: so the second card pops up like the first
  function stopped(v) {
    const p = v.prize; if (!p) { v.late = left() > 0; show(mood()); return; }
    if (p.gold) { AU.win(); buzz([30, 40, 30, 40, 80]); card(p, 'Golden chest', 'chest'); confetti(26, ['#FFC93C', '#FF9C1A', '#FF5A4E']); show('chest'); return; }
    const big = p.egg === 'rare' || p.gems || p.kaudi >= 500; v.told = true; AU.pop(); AU.reveal(big ? 4 : 2); buzz([20, 30, 40]); card(p, what(p), 'plain'); confetti(big ? 26 : 14, [tint(p), '#FFC93C', '#FF5A4E']); g.after(); show('won');
  }
  function unlock() {                                    // opens the golden chest
    const v = view; if (!v || v.mode !== 'chest') return; const p = v.prize, i = rars.findIndex(r => r.id === p.egg); v.told = true; AU.unlock(); AU.smash(); AU.reveal(i); buzz([20, 30, 40, 30, 80]);
    card({ egg: p.egg }, what(p), 'egg'); confetti(20 + i * 6, [rars[i].glow, rars[i].hex, '#FFC93C', '#FF5A4E']); g.after(); show('won');
  }
  function confetti(n, cols) {
    if (RM) return; const box = document.createElement('div'), wide = view.el.clientWidth; box.className = 'wh-conf';
    box.innerHTML = Array.from({ length: n }, (_, i) => { const a = Math.random() * 6.283, r = wide * (0.2 + Math.random() * 0.3); return '<i style="background:' + cols[i % cols.length] + ';--x:' + Math.round(Math.cos(a) * r) + 'px;--y:' + Math.round(Math.sin(a) * r - 30) + 'px;--r:' + Math.round(Math.random() * 720 - 360) + 'deg;animation-delay:' + Math.round(Math.random() * 90) + 'ms"></i>'; }).join(''); view.el.append(box); setTimeout(() => box.remove(), 1700);
  }

  fab.firstElementChild.innerHTML = mini(); fab.addEventListener('click', () => openWheel());
  return { paint, part, ready, open: openWheel, turning: () => here(view) && view.mode === 'turn', odds: row => byChance.filter(s => !s.gold).map(s => row(title(s), pct(s.w))).concat(GS ? GS.gold.map(p => row('Golden chest: ' + what(p) + (p.egg === 'special' ? ' (Takku or Ary)' : ''), pct(p.w))) : []).join('') };
};
})();
