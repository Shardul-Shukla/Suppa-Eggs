/* Friends: the floating bubble, who is online, finding players, player pages, reports, nicknames, gifts, chat, and invitations to duel. Voice calls are in voice.js.
   A game that is open and in use tells the server so now and then (the "beat"), and hears what is new in the same answer.
   g: everything this needs from game.js. n: the same from online.js, which makes this. */
(() => { 'use strict';
const SPOT = 'supeggs.pals', KNOWN = 'supeggs.known', IDLE = 240000, HERE = 120000, FULL = 600000;          // IDLE: after four minutes without a touch the player counts as away. HERE: how often an open game says that it still is, see ONLINE in api/index.py. FULL: how often everything is asked for when nothing seems new
const QUICK = ['Hi!', 'Want to duel?', 'Good game!', 'One more?', 'Not now, sorry', 'Look at my new egg!', 'Bye!'];

SUP.makeFriends = (g, n) => {
  const { openDlg, onDlg, dlg, AU, toast } = g, { call, esc, busy, fail, bell } = n, q = s => dlg.querySelector(s), $ = s => document.querySelector(s), el = $('#pals');
  let news = { on: [], asks: 0, new: [], duels: [] }, whose = '', timer = 0, asking = false, again = false, touched = Date.now(), talked = 0, started = false, shown = '', no = new Set(), crowd = 1, waits = 0, ear = '', pass = '', seen, full = 0, hot = 0, sign = 0, rest = 0, left = 0, want = false;          // shown: the invitation that already had its pop-up, no: rooms this player said no to, crowd: friends and requests sent, ear and seen: the pass for the tiny check and the last mark it gave, pass: the one that names my friends, full: when everything was asked for, hot: just logged in, listen closely until then, sign: when friends last heard that I am here, rest: the server asked for a break this long, left: when the game went out of sight
  let known = { id: '', nicks: {}, seen: [] };              // my names for friends, and the last players I looked up. Kept on the phone so they are there at once
  const remember = () => { known.id = whose; g.lsSet(KNOWN, JSON.stringify(known)); }, named = p => known.nicks[p.id] || p.name;
  const count = () => news.asks + news.new.reduce((a, x) => a + x.n, 0) + news.duels.length, open = () => { const l = q('#chLog'); return l && dlg.open ? l.dataset.id : ''; };          // open: the friend whose chat is on the screen

  /* ---------- the bubble ---------- */
  function paint() {
    const m = n.me(); if (whose !== (m ? m.id : '')) { whose = m ? m.id : ''; typed = ''; hits.clear(); all.clear(); try { known = JSON.parse(g.lsGet(KNOWN)); } catch (_) { known = null; } if (!known || known.id !== whose || !known.nicks || !Array.isArray(known.seen)) known = { id: whose, nicks: {}, seen: [] }; crowd = 1; waits = 0; ear = pass = ''; seen = undefined; full = sign = rest = 0; if (started && m) hot = Date.now() + 90000; news = { on: [], asks: m ? m.asks : 0, new: [], duels: [] }; if (started && m) beat(); }
    const c = count(), on = news.on.length, a = $('#palsNew'), b = $('#palsOn'); a.hidden = !c; a.textContent = c > 99 ? '99+' : c; b.hidden = !on; b.textContent = on;
    el.setAttribute('aria-label', 'Friends' + (on ? ', ' + on + ' online' : '') + (c ? ', ' + c + ' new' : '')); place();
  }
  let spot = null; const place = () => { if (spot && !hold) put(spot); }; function put(p) {                     // spot: where the player dropped it. It never lies on the wheel and the clipboard, it goes above or below them
    spot = p; el.classList.toggle('left', !!p.left); el.style.top = 'clamp(84px, ' + (p.y * 100).toFixed(1) + 'dvh, calc(100dvh - 158px - env(safe-area-inset-bottom, 0px)))'; el.style.bottom = 'auto';
    const a = el.getBoundingClientRect(), b = $('.fabs').getBoundingClientRect(), up = b.top - a.height - 20, down = b.bottom + 10; if (!a.width || !b.width || a.left >= b.right || a.right <= b.left || a.top >= down || a.top <= up) return;          // 20: the wheel hops, and its red number stands out at the top
    el.style.top = (up >= 84 && (a.top + a.bottom < b.top + b.bottom || down + a.height > innerHeight - 80) ? up : down) + 'px';
  }
  try { const p = JSON.parse(g.lsGet(SPOT)); if (p && p.y >= 0 && p.y <= 1) put(p); } catch (_) {} window.addEventListener('resize', place);
  let hold = null, dragged = false;
  el.addEventListener('pointerdown', e => { if (e.button) return; const r = el.getBoundingClientRect(); hold = { x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top }; dragged = false; });
  window.addEventListener('pointermove', e => { if (!hold) return; if (!dragged && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) < 8) return; if (!dragged) { dragged = true; try { el.setPointerCapture(e.pointerId); } catch (_) {} el.classList.add('drag'); } Object.assign(el.style, { left: e.clientX - hold.dx + 'px', top: e.clientY - hold.dy + 'px', right: 'auto', bottom: 'auto' }); });
  const drop = () => { if (!hold) return; hold = null; if (!dragged) return; const r = el.getBoundingClientRect(), p = { left: r.left + r.width / 2 < innerWidth / 2, y: Math.min(1, Math.max(0, r.top / innerHeight)) }; el.classList.remove('drag'); el.style.left = el.style.right = ''; put(p); g.lsSet(SPOT, JSON.stringify(p)); };
  window.addEventListener('pointerup', drop); window.addEventListener('pointercancel', drop);
  el.addEventListener('click', async () => {
    if (dragged) { dragged = false; return; } AU.unlock(); if (dlg.open) return; if (n.me()) { list(); return; }
    el.disabled = true; const ok = await n.ready(); el.disabled = false; if (dlg.open) return; if (!ok) { toast('Friends cannot be reached right now'); return; } n.askNew(false, () => { if (n.me()) list(); });
  });

  /* ---------- the beat ---------- */
  const plan = ms => { clearTimeout(timer); timer = setTimeout(tick, ms); };
  function pace() {                                      // how long until the next look: quick while chatting, slower when nobody is there. Under 45 seconds with friends, for that long a call rings
    const still = Date.now() - talked; if (rest) return rest; if (open() && on1) return still < 25000 ? 3000 : still < 90000 ? 5000 : 10000;
    return Date.now() < hot ? 8000 : open() ? 15000 : news.on.length ? (bell.quick() ? 30000 : 15000) : crowd ? 40000 : 60000;
  }
  const trouble = e => { rest = { slow: 60000, busy: 5000, broken: 30000, full: 600000 }[e.code] || 0; if (!rest && e.code !== 'net') ear = ''; };          // too many questions or no room: later. Any other answer to the tiny check: its pass is too old
  const deaf = () => !started || !n.me() || document.hidden || Date.now() - touched > IDLE && !voice.busy();
  async function tick() {                                // the tiny check: one database command, two when it also says that I am still here. Only when something is new, or now and then, the beat asks for everything
    clearTimeout(timer); if (deaf()) return; if (asking) { again = true; return; } if (!ear || Date.now() - full > FULL) { beat(); return; }
    asking = true; const m = n.me(), chat = open(), here = !!sign && Date.now() - sign >= HERE; let v = seen;
    try {
      const r = await call('peek', Object.assign({ ear }, pass ? { pals: pass } : {}, chat ? { chat } : {}, here ? { here } : {})); rest = 0;
      if (n.me() && n.me().id === m.id) {
        v = r.n; if (v && v !== seen && v[0] === 'F') pass = ''; if (here) { if (r.here) sign = Date.now(); else { sign = 0; ear = ''; } } if (r.on) came(r.on);
        if (chat && chat === open()) { const w = writes; writes = r.ty && r.ty !== theirs ? Date.now() + 5000 : 0; if (writes) talked = Date.now(); if (!!w !== !!writes) stat(on1); if (mine.indexOf(r.read) > mine.indexOf(read)) { read = r.read; ticks(); } }          // the sign for typing says for which message, so it is over once that one is here
      }
    } catch (e) { trouble(e); }
    asking = false; if (again || !ear || v !== seen) { again = false; beat(); } else plan(pace());
  }
  function came(on) {                                    // who of my friends plays right now. Somebody came or went
    if (on.length === news.on.length && on.every(i => news.on.includes(i))) return; news = Object.assign({}, news, { on }); paint(); const c = open(); if (c) stat(on.includes(c)); if (q('#frList')) reload();
  }
  async function beat() {
    clearTimeout(timer); const m = n.me(); if (deaf()) return; if (asking) { again = true; return; } asking = true; const chat = open(), t = Date.now(), fresh = !!sign && t - sign < HERE / 2, old = t - full > FULL ? '' : pass;          // fresh: friends just heard that I am here. old: with the pass the server need not look up my friends again
    try { const r = await call('beat', Object.assign(chat ? { chat } : {}, chat && sig && old ? { ticks: false } : {}, fresh ? { here: false } : {}, old ? { pals: old } : {})); if (n.me() && n.me().id === m.id) learn(r, fresh ? sign : t, chat, 'ST', old); } catch (e) { if (e.code === 'auth') n.gone(m.id); else trouble(e); }
    asking = false; if (again) { again = false; beat(); } else plan(pace());
  }
  function learn(r, t, chat, marks, old) {               // the answer to a beat. t: when friends heard that I am here, old: the pass it was asked with
    const was = seen; if (r.pals !== old) full = Date.now(); sign = r.friends ? t : 0; ear = r.ear || ''; pass = r.pals || ''; seen = r.n; take(r, chat); if (was !== undefined && r.n && r.n !== was && marks.includes(r.n[0])) n.told(r.n[0]);
  }
  let early = null; const had = r => { early = { r, t: Date.now(), id: n.me().id }; if (started) { first(); if (!asking) plan(pace()); } }, first = () => { const e = early; early = null; if (e && n.me() && n.me().id === e.id) learn(e.r, e.t, '', 'S'); };          // a beat that came together with the game itself. The game is new then, so only S has to be told
  function take(r, chat) {
    const was = news, m = n.me(); rest = 0; if (r.friends) crowd = r.friends; else if (!waits) crowd = 0; news = { on: r.on, asks: r.asks, new: r.new, duels: r.duels.filter(d => !no.has(d.room)) }; if (m.asks !== r.asks) { m.asks = r.asks; n.keep(); }
    paint(); const fresh = r.new.find(x => x.n > ((was.new.find(y => y.id === x.id) || {}).n || 0)); if (fresh && g.free()) { toast(named(fresh) + ' sent you a message'); AU.tick(); }
    if (chat && open() === chat) drawChat(r.chat); calls(); voice.rings(r.rings || []);
    const sig = v => JSON.stringify([[...v.on].sort(), v.asks, v.new]); if (q('#frList') && (stale || sig(was) !== sig(news))) reload();
  }
  function start() {
    paint(); started = true; first(); plan(full ? pace() : n.looks() ? 10000 : 0);          // the game has just been asked for, and news come with it
    const wakeUp = () => { const slept = Date.now() - touched > IDLE; touched = Date.now(); if (slept) back(); }, back = () => { pass = sig = ''; beat(); }; ['pointerdown', 'keydown'].forEach(k => window.addEventListener(k, wakeUp, { passive: true, capture: true }));          // back: did not listen for a while, so everything is asked for
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { touched = Date.now(); rest = 0; if (n.looks() && !open()) plan(10000); else if (Date.now() - left > 60000) back(); else beat(); } else if (n.me()) { left = Date.now(); clearTimeout(timer); if (sign && ear) call('peek', { ear, off: true }).catch(() => {}); sign = 0; } });
    if (location.hash === '#friends') { want = true; history.replaceState(null, '', location.pathname + location.search); }          // opened by a tap on a notification
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data !== 'news' && e.data !== 'open') return; touched = Date.now(); if (e.data === 'open') want = true; beat(); }); bell.start();
    window.addEventListener('online', beat); setInterval(() => { if (want && n.me() && g.free() && full) { want = false; if (!news.duels.length) list(); } if (news.duels.length && g.free()) calls(); }, 1500);          // an invitation waits until the game on the screen is over
  }

  /* ---------- invitations: a bar in the friends and chat screens, a pop-up everywhere else ---------- */
  function calls() {
    const bar = q('#frCalls'); if (bar && dlg.open) {
      const sig = news.duels.map(d => d.room).join(); if (bar.dataset.sig === sig) return; if (sig && sig !== bar.dataset.sig) AU.good(); bar.dataset.sig = sig; bar.innerHTML = news.duels.map(d => '<div class="fr-call"><span>' + esc(named(d)) + ' wants to duel!</span><button class="btn primary" type="button" data-yes="' + d.room + '">Play</button><button class="btn quiet" type="button" data-no="' + d.room + '">Not now</button></div>').join('');
      if (sig) shown = news.duels[0].room; return;
    }
    const d = news.duels.find(x => x.room !== shown); if (!d || !g.free()) return; shown = d.room;
    openDlg('Invitation', '<div class="win"><div class="wobble on-egg">' + g.egg + '</div><h3>' + esc(named(d)) + ' wants to duel!</h3><div class="dlg-foot"><button class="btn primary" type="button" id="inYes">Play</button><button class="btn" type="button" id="dClose">Not now</button></div></div>'); AU.reveal(2);
    onDlg('#inYes', () => yes(d)).focus(); onDlg('#dClose', () => { nope(d); dlg.close(); });
  }
  function nope(d) { no.add(d.room); news.duels = news.duels.filter(x => x.room !== d.room); paint(); call('decline', { friend: d.id }).catch(() => {}); }
  function yes(d) { if (g.cards() < 3) { nope(d); dlg.close(); toast('Meet 3 characters first, then you can duel'); return; } no.add(d.room); news.duels = news.duels.filter(x => x.room !== d.room); paint(); n.accept(Object.assign({}, d, { name: named(d) })); }
  const onCalls = () => q('#frCalls').addEventListener('click', e => { const b = e.target.closest('button'), d = b && news.duels.find(x => x.room === (b.dataset.yes || b.dataset.no)); if (!d) return; if (b.dataset.yes) yes(d); else { nope(d); calls(); } });

  /* ---------- the list, and finding players ---------- */
  const ago = s => (s < 5400 ? 'Played ' + Math.max(1, Math.round(s / 60)) + ' min ago' : s < 129600 ? 'Played ' + Math.round(s / 3600) + ' h ago' : 'Played ' + Math.round(s / 86400) + ' days ago');
  const count1 = (k, one, many) => k + ' ' + (k === 1 ? one : many), here = p => (p.on ? 'Online now' : p.ago === null || p.ago === undefined ? 'Not online' : ago(p.ago));
  const btn = (op, p, text, cls) => '<button class="btn ' + (cls || 'quiet') + '" type="button" data-op="' + op + '" data-id="' + p.id + '" aria-label="' + text + ': ' + esc(named(p)) + (op === 'chat' && p.new ? ', ' + p.new + ' new' : '') + '">' + text + (op === 'chat' && p.new ? '<em class="badge">' + p.new + '</em>' : '') + '</button>';
  const row = (p, small, btns) => '<li><button class="fr-who" type="button" data-op="page" data-id="' + p.id + '"><i class="' + (p.on ? 'on' : '') + '">' + p.lv + '</i><span><b>' + esc(named(p)) + (named(p) === p.name ? '' : ' <em>(' + esc(p.name) + ')</em>') + (p.maker ? ' <em class="mk-er">Maker</em>' : '') + '</b><small class="' + (p.on ? 'on' : '') + '">' + small + '</small></span></button>' + btns + '</li>', part = (t, X) => (X.length ? '<h4>' + t + '</h4><ul class="fr">' + X.join('') + '</ul>' : '');
  const out = x => { if (x.code !== 'auth') return false; dlg.close(); n.gone(n.me() && n.me().id); return true; };          // this device is not logged in any more
  let L = [], reload = () => {}, stale = false, typed = '', hits = new Map();         // stale: the list could not be loaded, the next beat tries again. typed: what stands in the search, hits: answers of the search
  const all = new Map(), knows = X => X.forEach(p => all.set(p.id, Object.assign({}, all.get(p.id), p)));          // everybody seen on these screens
  function heard(r) {                                    // the friends and requests as the server just told them, from whatever was asked
    const m = n.me(); if (!m) return false; m.asks = news.asks = r.asks.length; n.keep(); L = r.friends; known.nicks = Object.fromEntries(L.filter(p => p.nick).map(p => [p.id, p.nick])); remember(); knows(r.friends.map(p => Object.assign(p, { rel: 'friend' }))); knows(r.asks.map(p => Object.assign(p, { rel: 'asked' }))); knows(r.sent.map(p => Object.assign(p, { rel: 'sent' })));
    waits = r.sent.length; crowd = L.length + waits; news.on = L.filter(p => p.on).map(p => p.id); news.new = L.filter(p => p.new).map(p => ({ id: p.id, name: p.name, n: p.new })); paint(); if (pass && pass.slice(0, -24) !== L.map(p => p.id).sort().join('')) { pass = ''; beat(); } return true;          // the beat: my friends are not the same any more, so the pass is too old
  }
  function list(said) {
    const me = n.me(); if (!me.rules) { n.agree(() => list(said)); return; } openDlg('Friends', '<div class="panel-head"><h3>Friends</h3><button class="btn quiet" type="button" id="dClose">Close</button></div><div id="frCalls"></div><form class="fr-find" id="frForm" role="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500 21 21"/></svg><input id="frId" type="search" maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search" placeholder="Find players by name" aria-label="Find players by ID name"><button class="btn quiet" type="button" id="frX" hidden>Clear</button></form><p class="id-say" id="idSay" role="status"></p><div id="frFound" hidden></div><div id="frList"><p class="sub">Loading…</p></div><p class="sub fr-me">Your own ID name is <button class="lnk" type="button" id="frMe">' + esc(me.name) + '</button>.</p><div id="frBell"></div>');
    onDlg('#dClose', () => dlg.close()); onDlg('#frMe', () => page({ id: me.id, name: me.name })); dlg.scrollTop = 0; onCalls(); calls(); const box = q('#frList'), found = q('#frFound'), inp = q('#frId'), say = (t, good) => { const s = q('#idSay'); s.textContent = t; s.className = 'id-say' + (good ? ' fine' : ''); }; if (said) say(said, true);
    const draw = r => {
      if (!heard(r) || !box.isConnected) return; const on = news.on.length;
      box.innerHTML = part('Friend requests', r.asks.map(p => row(p, 'Wants to be your friend', btn('accept', p, 'Accept', 'primary') + btn('unfriend', p, 'No'))))
        + (L.length ? part('Your friends' + (on ? ', ' + on + ' online' : ''), L.map(p => row(p, here(p), btn('chat', p, 'Chat', p.on ? 'primary' : '') + (p.on || p.bell ? btn('duel', p, 'Duel', 'plain') : '')))) : '<p class="sub">No friends yet. Type an ID name above to find players.</p>') + part('Waiting for an answer', r.sent.map(p => row(p, 'Has not answered yet', btn('unfriend', p, 'Take back'))));
      if (L.length || r.sent.length) bell.look().then(ringer);
    };
    function ringer(oops) {                              // the question about notifications comes with the first friend. Later it is a switch at the bottom
      const b = q('#frBell'), s = bell.state(); if (!b) return; if (s === 'none' || s === 'install' && !L.length) { b.innerHTML = ''; return; }
      const ask = bell.ask(), text = s === 'on' ? 'Notifications are on.' : s === 'blocked' ? 'Notifications are blocked. You can allow them for SupEggs in the settings of your phone or browser.' : s === 'install' ? 'For notifications on iPhone, add SupEggs to your home screen and open it from there.' : ask ? 'Shall your phone tell you when a friend writes, calls, sends a gift or wants to duel? Also when the game is closed.' : 'Notifications are off.';
      b.className = ask ? 'fr-bell ask' : 'fr-bell'; b.innerHTML = '<span>' + text + '</span>' + (s === 'on' ? '<button class="btn quiet" type="button" id="blOff">Turn off</button>' : s === 'off' ? '<button class="btn ' + (ask ? 'primary' : 'quiet') + '" type="button" id="blOn">Turn on</button>' + (ask ? '<button class="btn quiet" type="button" id="blNo">Not now</button>' : '') : ''); if (typeof oops === 'object' && oops) fail(oops);
      const go = what => async e => { busy(e.currentTarget, true); e.currentTarget.textContent = 'One moment…'; let x = null; try { if (await what() === 'on') AU.good(); } catch (y) { x = y; AU.bad(); } ringer(x); };
      if (s === 'on') onDlg('#blOff', go(bell.off)); if (s === 'off') onDlg('#blOn', go(bell.on)); if (ask) onDlg('#blNo', () => { bell.later(); ringer(); });
    }

    /* the search: answers come while typing, like in the big apps */
    let t = 0; const REL = p => (p.rel === 'friend' ? btn('chat', p, 'Chat') : p.rel === 'asked' ? btn('accept', p, 'Accept', 'primary') : p.rel === 'sent' ? btn('page', p, 'Requested') : btn('befriend', p, 'Add', 'primary'));
    const under = p => (p.rel === 'friend' ? 'Your friend' : p.rel === 'asked' ? 'Wants to be your friend' : 'Level ' + p.lv + (p.wins ? ', ' + count1(p.wins, 'duel win', 'duel wins') : ''));
    function show(X, none) { if (!X.length && n.me() && inp.value.trim().toLowerCase() === n.me().name.toLowerCase()) none = 'This is your own name.'; if (!found.isConnected) return; found.hidden = false; box.hidden = true; found.innerHTML = X.length ? part('Players', X.map(p => row(p, under(p), REL(p)))) : '<p class="sub">' + none + '</p>'; }
    function look(now) {
      clearTimeout(t); typed = inp.value; const v = typed.trim(), key = v.toLowerCase(); q('#frX').hidden = !typed; say('');
      if (!v) { const R = known.seen; found.hidden = !(document.activeElement === inp && R.length); box.hidden = false; found.innerHTML = R.length ? '<div class="panel-head"><h4>Looked at before</h4><button class="btn quiet" type="button" data-op="forget">Clear</button></div><div class="fr-seen">' + R.map(p => btn('page', p, esc(named(p)))).join('') + '</div>' : ''; return; }
      if (hits.has(key)) { show(hits.get(key), 'Nobody found with this name.'); return; } if (found.hidden || !box.hidden) show([], 'Searching…');
      t = setTimeout(async () => { let r; try { r = (await call('search', { q: v })).list; } catch (x) { if (out(x)) return; if (inp.isConnected && inp.value.trim() === v) { show([], ''); fail(x); } return; } if (hits.size > 40) hits.clear(); hits.set(key, r); knows(r); if (inp.isConnected && inp.value.trim() === v) show(r, 'Nobody found with this name.'); }, now === true ? 0 : 280);
    }
    inp.value = typed; inp.addEventListener('input', look); inp.addEventListener('focus', () => { if (!inp.value.trim()) look(); }); q('#frForm').addEventListener('submit', e => { e.preventDefault(); look(true); inp.blur(); }); onDlg('#frX', () => { inp.value = ''; look(); inp.focus(); }); if (typed.trim()) look(true);

    const go = async (b, op, data, done) => { busy(b, true); hits.clear(); try { const r = await call(op, data); draw(r); if (box.isConnected) done(r); } catch (x) { if (out(x)) return; if (box.isConnected) { busy(b, false); fail(x); AU.bad(); } } };
    const tap = e => {
      const b = e.target.closest('button[data-op]'); if (!b || b.disabled) return; const op = b.dataset.op, p = all.get(b.dataset.id) || known.seen.find(x => x.id === b.dataset.id), again = () => { if (inp.value.trim()) look(true); };
      if (op === 'forget') { known.seen = []; remember(); look(); } else if (op === 'chat') chat(p); else if (op === 'duel') duel(p); else if (op === 'page') page(p, null, found.contains(b)); else if (op === 'befriend') go(b, op, { friend: p.id }, r => { AU.good(); again(); say(r.now ? 'You and ' + r.name + ' are friends now!' : 'Request sent to ' + r.name + '.', true); });
      else go(b, op, { friend: b.dataset.id }, () => { again(); if (op === 'accept') { AU.reveal(2); say('You are friends now!', true); } else say(''); });
    }; box.addEventListener('click', tap); found.addEventListener('click', tap); found.addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); });          // keeps the keyboard and the list still until the tap is over
    reload = async () => { if (!box.isConnected) return; try { draw(await call('friends')); if (stale) say(''); stale = false; } catch (x) { stale = true; if (out(x)) return; if (box.isConnected && !L.length) { box.textContent = ''; fail(x); } } }; L = []; stale = false; reload();
  }
  function duel(p) { const why = g.mayDuel(); if (why) { if (q('#idSay')) fail({ text: why }); else toast(why); AU.bad(); return; } n.invite(Object.assign({}, p, { name: named(p) })); }

  /* ---------- the page of a player ---------- */
  const IC = { chat: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>', call: '<path d="M6 3.500h3.500l1.500 4.500-2.200 1.600a12 12 0 0 0 5.600 5.600L16 13l4.500 1.500V18a2.500 2.500 0 0 1-2.700 2.500C10.500 20 4 13.500 3.500 6.200A2.500 2.500 0 0 1 6 3.500z"/>', gift: '<path d="M4 11h16v9H4zM3 7.500h18V11H3zM12 7.500V20M12 7.500C9 7.500 7 6.500 7 5s3-2.500 5 2.500c2-5 5-4 5-2.500s-2 2.500-5 2.500z"/>', duel: '<path d="M4 4l11 11M20 4 9 15M5 14l5 5M19 14l-5 5M6.500 17.500 4 20M17.500 17.500 20 20"/>' };
  const act = (id, icon, text, cls) => '<button class="btn act ' + (cls || '') + '" type="button" id="' + id + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + IC[icon] + '</svg>' + text + '</button>', twice = (id, fn) => onDlg(id, async e => { const b = e.currentTarget; if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Sure?'; return; } busy(b, true); try { await fn(b); } catch (x) { if (!out(x) && b.isConnected) { busy(b, false); fail(x); AU.bad(); } } });          // twice: asks before it does something
  async function page(p, back, search) {                 // back: where the button leads, normally the list. search: found by looking for it, so it is remembered
    const home = back || (() => list()), again = () => page(p, back), head = t => '<div class="panel-head"><h3 class="pg-name">' + esc(t) + '</h3><button class="btn quiet" type="button" id="dClose">Back</button></div>'; openDlg('Player page', head(named(p)) + '<div id="frCalls"></div><div id="pgBox"><p class="sub">Loading…</p></div><p class="id-say" id="idSay" role="status"></p>'); onDlg('#dClose', home).focus(); onCalls(); calls(); dlg.scrollTop = 0; const box = q('#pgBox'); let r;
    try { r = await call('profile', { pid: p.id }); } catch (x) { if (out(x) || !box.isConnected) return; box.textContent = ''; if (x.code === 'nobody') { known.seen = known.seen.filter(y => y.id !== p.id); remember(); hits.clear(); } fail(x); return; }
    if (!box.isConnected) return; const pal = r.rel === 'friend', full = Object.assign({}, p, r); knows([full]); if (r.nick && known.nicks[r.id] !== r.nick) { known.nicks[r.id] = r.nick; remember(); } if (search && r.rel !== 'me') { known.seen = [{ id: r.id, name: r.name }].concat(known.seen.filter(y => y.id !== r.id)).slice(0, 6); remember(); } const name = named(full); q('.pg-name').textContent = name; dlg.setAttribute('aria-label', 'Player page of ' + name);
    const tile = (v, t) => '<li><b>' + v + '</b><small>' + t + '</small></li>', since = r.at ? 'Plays since ' + new Date(r.at * 1000).toLocaleDateString('en', { month: 'long', year: 'numeric' }) + '.' : '', top = r.top.map(i => g.pic(i)).filter(Boolean);
    box.innerHTML = '<div class="me-lvl"><div class="lvl-big"><span>' + r.lv + '</span></div><div><b>Level ' + r.lv + '</b>' + (name === r.name ? '' : '<small>ID name: ' + esc(r.name) + '</small>') + (r.maker ? '<small><em class="mk-er">Maker of SupEggs</em></small>' : '') + (pal ? '<small class="ch-st' + (r.on ? ' on' : '') + '">' + here(r) + '</small>' : '') + '</div></div>'
      + '<ul class="pg-st">' + tile(r.friends, r.friends === 1 ? 'Friend' : 'Friends') + tile(r.found + '<i>/' + r.of + '</i>', 'Characters') + tile(r.wins, r.wins === 1 ? 'Duel win' : 'Duel wins') + tile(r.opened, r.opened === 1 ? 'Egg opened' : 'Eggs opened') + '</ul>'
      + (top.length ? '<div class="pg-top">' + top.map(c => '<figure><img alt="" src="' + c.pic + '"><figcaption>' + c.name + '</figcaption></figure>').join('') + '</div>' : '') + '<p class="sub pg-more">' + (r.both ? count1(r.both, 'friend', 'friends') + ' in common. ' : '') + since + '</p>'
      + (pal ? '<div class="acts">' + act('pgChat', 'chat', 'Chat', 'primary') + act('pgCall', 'call', 'Call') + act('pgGift', 'gift', 'Gift') + (r.on || r.bell ? act('pgDuel', 'duel', 'Duel') : '') + '</div>' : r.rel === '' ? '<button class="btn primary wide" type="button" id="pgAdd">Add friend</button>' : r.rel === 'asked' ? '<div class="dlg-foot pg-yn"><button class="btn primary" type="button" id="pgYes">Accept friend request</button><button class="btn" type="button" id="pgNo">No</button></div>' : r.rel === 'sent' ? '<button class="btn wide" type="button" id="pgBack">Take back my friend request</button>' : '<p class="sub">This is how other players see you.</p>')
      + (r.rel === 'me' ? '' : '<div class="dlg-foot ch-more">' + (pal ? '<button class="btn quiet" type="button" id="pgNick">' + (r.nick ? 'Change nickname' : 'Give a nickname') + '</button><button class="btn quiet" type="button" id="pgOut">Remove friend</button>' : '') + '<button class="btn quiet" type="button" id="pgBlock">Block</button><button class="btn quiet" type="button" id="pgRep">Report</button></div>');
    const once = (id, op, data, said) => onDlg(id, async e => { const b = e.currentTarget; busy(b, true); hits.clear(); try { const x = await call(op, Object.assign({ friend: r.id }, data)); heard(x); if (!b.isConnected) return; if (op === 'accept' || x.now) AU.reveal(2); else AU.good(); if (said) toast(said(x)); again(); } catch (x) { if (!out(x) && b.isConnected) { busy(b, false); fail(x); AU.bad(); } } });
    onDlg('#pgChat', () => chat(full)); onDlg('#pgCall', () => voice.start(full)); onDlg('#pgGift', () => gift(full, again)); onDlg('#pgDuel', () => duel(full)); onDlg('#pgNick', () => nick(full, again)); onDlg('#pgRep', () => report(full, again, () => list()));
    once('#pgAdd', 'befriend', {}, x => (x.now ? 'You are friends now!' : 'Request sent')); once('#pgYes', 'accept', {}, () => 'You are friends now!'); once('#pgNo', 'unfriend'); once('#pgBack', 'unfriend', {}, () => 'Request taken back');
    const bye = (data, text) => async b => { await call('unfriend', Object.assign({ friend: r.id }, data)); lose(r.id, data.block); if (b.isConnected) list(text); }; twice('#pgOut', bye({}, name + ' is no longer your friend.')); twice('#pgBlock', bye({ block: true }, name + ' is blocked and cannot write to you.'));
  }
  function lose(id, block) { hits.clear(); typed = ''; voice.drop(id); delete known.nicks[id]; if (block) known.seen = known.seen.filter(y => y.id !== id); remember(); }          // somebody is no friend any more

  /* ---------- telling Ary and Takku about a player, who never hears of it ---------- */
  const WHY = { rude: 'Mean or rude', private: 'Asks for private things', adult: 'Sexual or scary', name: 'Bad name', cheat: 'Cheating or spam', other: 'Something else' };          // the same as WHYS in api/index.py and admin/admin.js
  function report(p, back, done) {                       // back: where the button leads, done: where it goes on afterwards
    const name = esc(named(p)), tick = (id, text) => '<label class="rp-tick"><input type="checkbox" id="' + id + '" checked><span>' + text + '</span></label>';
    openDlg('Report ' + named(p), '<form class="win id-form" id="idForm"><h3>Report ' + name + '</h3><p>Ary and Takku look at every report. ' + name + ' does not hear who told us.</p><div class="rp-why" role="radiogroup" aria-label="What is wrong?">' + Object.keys(WHY).map(k => '<label><input type="radio" name="rpWhy" value="' + k + '"><span>' + WHY[k] + '</span></label>').join('') + '</div><label class="id-name" for="rpText">Do you want to say more?<textarea id="rpText" maxlength="200" rows="2"></textarea></label>'
      + (p.rel === 'friend' ? tick('rpChat', 'Send the last messages of our chat too') : '') + tick('rpBlock', 'Block ' + name + ' too') + '<p class="id-say" id="idSay" role="status"></p><div class="dlg-foot"><button class="btn primary" type="submit" id="idGo">Send report</button><button class="btn" type="button" id="dClose">Back</button></div></form>');
    onDlg('#dClose', back); q('[name="rpWhy"]').focus(); dlg.scrollTop = 0; q('.rp-why').addEventListener('change', () => { const s = q('#idSay'); s.textContent = ''; s.className = 'id-say'; });
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'), w = q('[name="rpWhy"]:checked'), block = q('#rpBlock').checked, chat = !!q('#rpChat') && q('#rpChat').checked; if (b.disabled) return; if (!w) { fail({ text: 'Choose what is wrong first.' }); AU.bad(); return; } busy(b, true);
      try { await call('report', { friend: p.id, why: w.value, text: q('#rpText').value, chat, block }); } catch (x) { if (out(x) || !b.isConnected) return; busy(b, false); fail(x.code === 'slow' ? { text: 'You have sent many reports today. Please try again later.' } : x); AU.bad(); return; }
      if (block) lose(p.id, true); AU.good(); if (!b.isConnected) return;
      openDlg('Thank you', '<div class="win"><h3>Thank you!</h3><p>Ary and Takku look at it.' + (block ? ' ' + name + ' is blocked and cannot write to you.' : '') + '</p><p class="sub">Does something scare you? Please tell an adult you trust too.</p><button class="btn primary" type="button" id="dClose">Done</button></div>'); onDlg('#dClose', block ? done : back).focus();
    });
  }

  function nick(p, back) {
    openDlg('Nickname', '<form class="win id-form" id="idForm"><h3>Nickname for ' + esc(p.name) + '</h3><p>Only you see it. Leave it empty to use the ID name again.</p><label class="id-name" for="nkName">Nickname<input id="nkName" maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" value="' + esc(known.nicks[p.id] || '') + '"></label><p class="id-say" id="idSay" role="status"></p><div class="dlg-foot"><button class="btn primary" type="submit" id="nkGo">Save</button><button class="btn" type="button" id="dClose">Back</button></div></form>'); onDlg('#dClose', back); q('#nkName').select();
    q('#idForm').addEventListener('submit', async e => { e.preventDefault(); const b = q('#nkGo'); if (b.disabled) return; busy(b, true); try { const r = await call('nick', { friend: p.id, nick: q('#nkName').value }); if (r.nick) known.nicks[p.id] = r.nick; else delete known.nicks[p.id]; p.nick = r.nick; remember(); hits.clear(); AU.good(); if (b.isConnected) back(); } catch (x) { if (!out(x) && b.isConnected) { busy(b, false); fail(x); AU.bad(); } } });
  }

  /* ---------- a gift: something of mine moves to a friend ---------- */
  function gift(p, back) {
    const name = esc(named(p)), KINDS = [['egg', 'Eggs'], ['char', 'Characters'], ['piece', 'Clothes'], ['kaudi', 'Kaudi']], cost = g.giftGems; let kind = 'egg', it = null, many = 1, gid = '', was = '', sent = false;
    openDlg('A gift for ' + named(p), '<div class="panel-head"><h3>Gift for ' + name + '</h3><button class="btn quiet" type="button" id="dClose">Back</button></div><p class="sub">Give something of yours. It leaves you and moves to ' + name + '. Sending costs ' + cost + ' Gems, you have ' + g.gems() + '.</p><div class="seg" id="gvKind" role="group" aria-label="What to give">' + KINDS.map(k => '<button type="button" data-k="' + k[0] + '">' + k[1] + '</button>').join('') + '</div><div class="alb-grid pickers" id="gvGrid"></div><div class="gv-n" id="gvN" hidden><button class="btn quiet" type="button" data-d="-1" aria-label="One less">−</button><b id="gvM" role="status"></b><button class="btn quiet" type="button" data-d="1" aria-label="One more">+</button></div><form class="fr-add id-name" id="gvForm"><div><input id="gvNote" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="Add a nice note" aria-label="A note with the gift"></div><p class="id-say" id="idSay" role="status"></p><button class="btn primary wide" type="submit" id="gvGo"></button></form>');
    onDlg('#dClose', back).focus(); dlg.scrollTop = 0; const grid = q('#gvGrid'), go = q('#gvGo');
    const all = k => g.things(k), one = () => all(kind).find(x => x.id === it), most = () => (kind === 'egg' && one() ? Math.min(10, one().n) : 1);
    function draw() {
      q('#gvKind').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === kind))); const X = all(kind); if (!X.some(x => x.id === it)) it = null; many = Math.min(many, most());
      grid.innerHTML = X.length ? X.map(x => '<button class="alb" type="button" data-it="' + x.id + '" aria-pressed="' + (x.id === it) + '">' + x.pic + '<span>' + x.name + '</span>' + (x.n > 1 ? '<i>' + x.n + '</i>' : '') + '</button>').join('') : '<p class="sub gv-none">' + { egg: 'You have no eggs in your bag. Eggs from the nest cannot be given away, but eggs you buy or win can.', char: 'You need more than 3 characters to give one away. Takku and Ary always stay with you.', piece: 'You have no clothes to give away.', kaudi: 'You need at least 100 Kaudi for a gift.' }[kind] + '</p>'; foot();
    }
    function foot() {
      const x = one(), short = g.gems() < cost; grid.querySelectorAll('[data-it]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.it === it))); q('#gvN').hidden = most() < 2; q('#gvM').textContent = many; go.classList.remove('sure'); go.disabled = !x || short || sent;
      go.innerHTML = short ? 'You need ' + cost + ' Gems' : x ? 'Send ' + (kind === 'egg' ? many + ' ' + x.name + (many > 1 ? ' eggs' : ' egg') : kind === 'kaudi' ? x.name + ' Kaudi' : x.name) + ' ' + g.gemTag(cost) : 'Choose something'; if (x && x.warn) { q('#idSay').textContent = x.warn; q('#idSay').className = 'id-say'; } else q('#idSay').textContent = '';
    }
    q('#gvKind').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b || sent) return; kind = b.dataset.k; it = null; many = 1; draw(); });
    grid.addEventListener('click', e => { const b = e.target.closest('[data-it]'); if (!b || sent) return; it = b.dataset.it; many = 1; AU.tick(); foot(); }); q('#gvN').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b || sent) return; many = Math.max(1, Math.min(most(), many + +b.dataset.d)); AU.tick(); foot(); });
    q('#gvForm').addEventListener('submit', async e => {
      e.preventDefault(); const x = one(); if (!x || go.disabled) return; if ((kind === 'char' || kind === 'piece') && !go.classList.contains('sure')) { go.classList.add('sure'); go.textContent = 'Sure? ' + x.name + ' leaves you'; return; }
      const t = { what: kind, it: kind === 'kaudi' ? null : it, n: kind === 'kaudi' ? x.n0 : many, note: q('#gvNote').value }, sig = JSON.stringify(t); if (sig !== was || !gid) { was = sig; gid = [...crypto.getRandomValues(new Uint8Array(8))].map(v => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[v & 31]).join(''); }          // the same try keeps its mark, so a lost answer never sends it twice
      sent = true; go.disabled = true; go.textContent = 'Sending…'; try { await n.sendGift(p, Object.assign({ gid }, t)); AU.reveal(2); if (go.isConnected) back(); toast('Your gift is on its way to ' + named(p)); } catch (y) { sent = false; if (out(y) || !go.isConnected) return; if (y.code !== 'net' && y.code !== 'broken') gid = ''; draw(); fail(y); AU.bad(); }
    });
    if (!all('egg').length) kind = ['char', 'piece', 'kaudi'].find(k => all(k).length) || 'egg'; draw();
  }

  /* ---------- the chat ---------- */
  let sig = '', bells = false, on1 = false, writes = 0, mine = [], read = '', theirs = '';          // sig: what is on the screen. bells: a notification can reach the friend in this chat. on1: they are online, writes: until when they count as typing. mine: the marks of my messages, read: the newest of them the friend has seen, theirs: the mark of the friend's newest message
  function chat(p) {
    p = Object.assign({}, all.get(p.id), p); sig = read = theirs = ''; mine = []; writes = 0; talked = Date.now(); const name = named(p); openDlg('Chat with ' + name, '<div class="panel-head"><button class="ch-head" type="button" id="chWho" aria-label="Open the page of ' + esc(name) + '"><h3>' + esc(name) + '</h3><span class="ch-st" id="chOn" role="status"></span></button><button class="btn quiet" type="button" id="dClose">Back</button></div><div id="frCalls"></div><div class="acts">' + act('chDuel', 'duel', 'Duel', 'primary') + act('chCall', 'call', 'Call') + act('chGift', 'gift', 'Gift') + '</div><div class="ch-log" id="chLog" data-id="' + p.id + '" role="log" aria-label="Messages" tabindex="0"><p class="ch-none">Loading…</p></div><div class="ch-quick" id="chQuick">' + QUICK.map(t => '<button class="btn quiet" type="button">' + t + '</button>').join('') + '</div><form class="fr-add id-name" id="chForm"><div><input id="chText" maxlength="140" autocomplete="off" enterkeyhint="send" placeholder="Write a message" aria-label="Message"><button class="btn primary" type="submit" id="chGo">Send</button></div></form><div class="ch-end"><p class="id-say" id="idSay" role="status"></p><button class="lnk" type="button" id="chRep" aria-label="Report ' + esc(name) + '">Report</button></div>');
    const again = () => chat(p); onDlg('#dClose', () => list()); onDlg('#chWho', () => page(p, again)); onCalls(); calls(); bells = !!p.bell; stat(p.on); dlg.scrollTop = 0; onDlg('#chDuel', () => duel(p)); onDlg('#chCall', () => voice.start(p)); onDlg('#chGift', () => gift(p, again)); onDlg('#chRep', () => report(Object.assign({}, p, { rel: 'friend' }), again, () => list())); let key = '', tried = '', told = 0; const log = q('#chLog'), mark = () => Math.random().toString(36).slice(2, 12).padEnd(6, '0');
    const typing = off => { if (!ear || !on1 || (off ? !told : Date.now() - told < 4000)) return; told = off ? 0 : Date.now(); key = key || mark(); call('typing', Object.assign({ ear, friend: p.id }, off ? { off: true } : { key })).catch(() => {}); };          // at most every 4 seconds, and only when they are there to see it
    async function send(text) {
      const b = q('#chGo'), i = q('#chText'); text = text.trim(); if (!text || b.disabled) return; busy(b, true); talked = Date.now(); if (!key || tried && tried !== text) key = mark(); tried = text;          // the same try keeps its mark, so a lost answer never sends it twice
      try { const r = await call('say', { friend: p.id, text, key, lite: true, ty: false }); key = tried = ''; told = 0; if (n.me() && open() === p.id) drawChat(r.chat); AU.tick(); if (!log.isConnected) return; if (i.value.trim() === text) i.value = ''; q('#idSay').textContent = ''; log.scrollTop = log.scrollHeight; plan(pace()); }
      catch (x) { if (out(x)) return; if (log.isConnected) { fail(x); AU.bad(); } } finally { busy(b, false); }
    }
    q('#chForm').addEventListener('submit', e => { e.preventDefault(); send(q('#chText').value); }); q('#chText').addEventListener('input', e => { talked = Date.now(); typing(!e.target.value.trim()); }); q('#chQuick').addEventListener('click', e => { const b = e.target.closest('button'); if (b) send(b.textContent); }); beat();
  }
  function stat(on) { const s = q('#chOn'); if (!s) return; on1 = !!on; s.classList.toggle('typing', !!writes); s.textContent = writes ? 'typing…' : on ? 'Online now' : bells ? 'Not online. They get a notification.' : 'Not online. Your message waits here for them.'; s.classList.toggle('on', on); q('#chDuel').hidden = !on && !bells; }
  function drawChat(c) {
    const log = q('#chLog'); if (!c) { list(); return; } stat(c.on); const s = c.list.map(m => m.key).join(), last = c.list[c.list.length - 1], M = c.list.filter(m => m.me), k = M.map(m => !!m.seen).lastIndexOf(true), F = c.list.filter(m => !m.me); mine = M.map(m => m.key); theirs = F.length ? F[F.length - 1].key : ''; if (k > mine.indexOf(read)) read = mine[k];
    if (s === sig && !log.querySelector('.ch-none')) { ticks(); return; } if (sig && s !== sig && last && !last.me) { AU.tick(); talked = Date.now(); if (writes) { writes = 0; stat(c.on); } } sig = s;
    const low = log.scrollHeight - log.scrollTop - log.clientHeight < 60 || !log.querySelector('.ch-m'), day = t => new Date(t * 1000).toDateString(), time = t => (day(t) === new Date().toDateString() ? '' : new Date(t * 1000).toLocaleDateString([], { day: 'numeric', month: 'short' }) + ', ') + new Date(t * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    log.innerHTML = c.list.length ? c.list.map(m => '<div class="ch-m' + (m.me ? ' me' : '') + '">' + esc(m.text) + '<small>' + time(m.t) + (m.me ? '<span class="ch-tk"></span>' : '') + '</small></div>').join('') : '<p class="ch-none">Say hi! Only the two of you see this chat, unless one of you reports it. Be kind, and never tell where you live.</p>'; ticks(); if (low) log.scrollTop = log.scrollHeight;
  }
  function ticks() {                                     // one tick: sent. Two blue ones: the friend had it on the screen. The newest also says it in words
    const upTo = mine.indexOf(read), log = q('#chLog'); if (log) log.querySelectorAll('.ch-tk').forEach((x, i, all) => {
      const s = i <= upTo ? 'Seen' : 'Sent'; if (x.dataset.s === s) return; x.dataset.s = s; x.classList.toggle('seen', s === 'Seen');
      x.innerHTML = '<svg viewBox="0 0 20 12" aria-hidden="true"><path d="M2 6.5 5.5 10 13 2"/>' + (s === 'Seen' ? '<path d="M9.5 9 10.5 10 18 2"/>' : '') + '</svg><span' + (i === all.length - 1 ? '' : ' class="sr"') + '>' + s + '</span>';
    });
  }

  const voice = SUP.makeVoice(g, { me: n.me, call, esc, named, alive: () => { touched = Date.now(); }, beat: () => beat() });
  return { paint, start, list, report, heard, had, place, forget: () => g.lsSet(KNOWN, '') };
};
})();
