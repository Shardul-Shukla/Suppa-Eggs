/* Friends: the floating bubble, who is online, chat, and invitations to duel.
   A game that is open and in use tells the server so now and then (the "beat"), and hears what is new in the same answer.
   g: everything this needs from game.js. n: the same from online.js, which makes this. */
(() => { 'use strict';
const SPOT = 'supeggs.pals', IDLE = 240000;              // IDLE: after four minutes without a touch the player counts as away
const QUICK = ['Hi!', 'Want to duel?', 'Good game!', 'One more?', 'Not now, sorry', 'Look at my new egg!', 'Bye!'];

SUP.makeFriends = (g, n) => {
  const { openDlg, onDlg, dlg, AU, toast } = g, { call, esc, busy, fail, bell } = n, q = s => dlg.querySelector(s), $ = s => document.querySelector(s), el = $('#pals');
  let news = { on: [], asks: 0, new: [], duels: [] }, whose = '', timer = 0, asking = false, again = false, touched = Date.now(), talked = 0, started = false, shown = '', no = new Set(), crowd = 1, waits = 0, ear = '', seen, full = 0, hot = 0, want = false;          // shown: the invitation that already had its pop-up, no: rooms this player said no to, crowd: friends and requests sent, ear and seen: the pass for the tiny check and the last mark it gave, full: when everything was asked for, hot: just logged in, listen closely until then
  const count = () => news.asks + news.new.reduce((a, x) => a + x.n, 0) + news.duels.length, open = () => { const l = q('#chLog'); return l && dlg.open ? l.dataset.id : ''; };          // open: the friend whose chat is on the screen

  /* ---------- the bubble ---------- */
  function paint() {
    const m = n.me(); if (whose !== (m ? m.id : '')) { whose = m ? m.id : ''; crowd = 1; waits = 0; ear = ''; seen = undefined; full = 0; if (started && m) hot = Date.now() + 90000; news = { on: [], asks: m ? m.asks : 0, new: [], duels: [] }; if (started && m) beat(); }
    const c = count(), on = news.on.length, a = $('#palsNew'), b = $('#palsOn'); a.hidden = !c; a.textContent = c > 99 ? '99+' : c; b.hidden = !on; b.textContent = on;
    el.setAttribute('aria-label', 'Friends' + (on ? ', ' + on + ' online' : '') + (c ? ', ' + c + ' new' : ''));
  }
  function put(p) { el.classList.toggle('left', !!p.left); el.style.top = 'clamp(84px, ' + (p.y * 100).toFixed(1) + 'dvh, calc(100dvh - 158px - env(safe-area-inset-bottom, 0px)))'; el.style.bottom = 'auto'; }
  try { const p = JSON.parse(g.lsGet(SPOT)); if (p && p.y >= 0 && p.y <= 1) put(p); } catch (_) {}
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
  const pace = () => (open() ? (Date.now() - talked < 60000 ? 3000 : 8000) : Date.now() < hot ? 8000 : news.on.length ? 10000 : crowd ? 30000 : 60000);          // quick while chatting, slower when nobody is there
  const deaf = () => !started || !n.me() || document.hidden || Date.now() - touched > IDLE;
  async function tick() {                                // the tiny check: one database command. Only when something is new, or now and then to stay online, the beat asks for everything
    clearTimeout(timer); if (deaf()) return; if (asking) { again = true; return; } if (!ear || Date.now() - full > (crowd ? 85000 : 600000)) { beat(); return; }
    asking = true; let v = seen; try { v = (await call('peek', { ear })).n; } catch (e) { if (e.code !== 'net') ear = ''; } asking = false; if (again || !ear || v !== seen) { again = false; beat(); } else plan(pace());
  }
  async function beat() {
    clearTimeout(timer); const m = n.me(); if (deaf()) return; if (asking) { again = true; return; } asking = true; const chat = open();
    try { const r = await call('beat', chat ? { chat } : {}); if (n.me() && n.me().id === m.id) { const was = seen; full = Date.now(); ear = r.ear || ''; seen = r.n; take(r, chat); if (was !== undefined && r.n && r.n !== was && 'ST'.includes(r.n[0])) n.told(r.n[0]); } } catch (e) { if (e.code === 'auth') n.gone(m.id); }
    asking = false; if (again) { again = false; beat(); } else plan(pace());
  }
  function take(r, chat) {
    const was = news, m = n.me(); if (r.friends) crowd = r.friends; else if (!waits) crowd = 0; news = { on: r.on, asks: r.asks, new: r.new, duels: r.duels.filter(d => !no.has(d.room)) }; if (m.asks !== r.asks) { m.asks = r.asks; n.keep(); }
    paint(); const fresh = r.new.find(x => x.n > ((was.new.find(y => y.id === x.id) || {}).n || 0)); if (fresh && g.free()) { toast(fresh.name + ' sent you a message'); AU.tick(); }
    if (chat && open() === chat) drawChat(r.chat); calls();
    const sig = v => JSON.stringify([[...v.on].sort(), v.asks, v.new]); if (q('#frList') && (stale || sig(was) !== sig(news))) reload();
  }
  function start() {
    started = true; paint(); beat();
    const wakeUp = () => { const slept = Date.now() - touched > IDLE; touched = Date.now(); if (slept) beat(); }; ['pointerdown', 'keydown'].forEach(k => window.addEventListener(k, wakeUp, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { touched = Date.now(); beat(); } else if (n.me()) { clearTimeout(timer); if (crowd) call('beat', { off: true }).catch(() => {}); } });
    if (location.hash === '#friends') { want = true; history.replaceState(null, '', location.pathname + location.search); }          // opened by a tap on a notification
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data !== 'news' && e.data !== 'open') return; touched = Date.now(); if (e.data === 'open') want = true; beat(); }); bell.start();
    window.addEventListener('online', beat); setInterval(() => { if (want && n.me() && g.free() && full) { want = false; if (!news.duels.length) list(); } if (news.duels.length && g.free()) calls(); }, 1500);          // an invitation waits until the game on the screen is over
  }

  /* ---------- invitations: a bar in the friends and chat screens, a pop-up everywhere else ---------- */
  function calls() {
    const bar = q('#frCalls'); if (bar && dlg.open) {
      const sig = news.duels.map(d => d.room).join(); if (bar.dataset.sig === sig) return; if (sig && sig !== bar.dataset.sig) AU.good(); bar.dataset.sig = sig; bar.innerHTML = news.duels.map(d => '<div class="fr-call"><span>' + esc(d.name) + ' wants to duel!</span><button class="btn primary" type="button" data-yes="' + d.room + '">Play</button><button class="btn quiet" type="button" data-no="' + d.room + '">Not now</button></div>').join('');
      if (sig) shown = news.duels[0].room; return;
    }
    const d = news.duels.find(x => x.room !== shown); if (!d || !g.free()) return; shown = d.room;
    openDlg('Invitation', '<div class="win"><div class="wobble on-egg">' + g.egg + '</div><h3>' + esc(d.name) + ' wants to duel!</h3><div class="dlg-foot"><button class="btn primary" type="button" id="inYes">Play</button><button class="btn" type="button" id="dClose">Not now</button></div></div>'); AU.reveal(2);
    onDlg('#inYes', () => yes(d)).focus(); onDlg('#dClose', () => { nope(d); dlg.close(); });
  }
  function nope(d) { no.add(d.room); news.duels = news.duels.filter(x => x.room !== d.room); paint(); call('decline', { friend: d.id }).catch(() => {}); }
  function yes(d) { if (g.cards() < 3) { nope(d); dlg.close(); toast('Meet 3 characters first, then you can duel'); return; } no.add(d.room); news.duels = news.duels.filter(x => x.room !== d.room); paint(); n.accept(d); }
  const onCalls = () => q('#frCalls').addEventListener('click', e => { const b = e.target.closest('button'), d = b && news.duels.find(x => x.room === (b.dataset.yes || b.dataset.no)); if (!d) return; if (b.dataset.yes) yes(d); else { nope(d); calls(); } });

  /* ---------- the list ---------- */
  const ago = s => (s < 5400 ? 'Played ' + Math.max(1, Math.round(s / 60)) + ' min ago' : s < 129600 ? 'Played ' + Math.round(s / 3600) + ' h ago' : 'Played ' + Math.round(s / 86400) + ' days ago');
  let L = [], reload = () => {}, stale = false;         // stale: the list could not be loaded, the next beat tries again
  function list(said) {
    const me = n.me(); openDlg('Friends', '<div class="panel-head"><h3>Friends</h3><button class="btn quiet" type="button" id="dClose">Close</button></div><div id="frCalls"></div><div id="frList"><p class="sub">Loading…</p></div><form class="fr-add id-name" id="frForm"><label for="frId">Add a friend</label><div><input id="frId" maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Their ID name"><button class="btn primary" type="submit" id="frGo">Add</button></div></form><p class="id-say" id="idSay" role="status"></p><p class="sub">Your own ID name is <b>' + esc(me.name) + '</b>.</p><div id="frBell"></div>');
    onDlg('#dClose', () => dlg.close()); dlg.scrollTop = 0; onCalls(); calls(); const box = q('#frList'), say = (t, good) => { const s = q('#idSay'); s.textContent = t; s.className = 'id-say' + (good ? ' fine' : ''); }; if (said) say(said, true);
    const btn = (op, p, text, cls) => '<button class="btn ' + (cls || 'quiet') + '" type="button" data-op="' + op + '" data-id="' + p.id + '" aria-label="' + text + ': ' + esc(p.name) + (op === 'chat' && p.new ? ', ' + p.new + ' new' : '') + '">' + text + (op === 'chat' && p.new ? '<em class="badge">' + p.new + '</em>' : '') + '</button>';
    const row = (p, small, btns) => '<li><i class="' + (p.on ? 'on' : '') + '">' + p.lv + '</i><span><b>' + esc(p.name) + '</b><small class="' + (p.on ? 'on' : '') + '">' + small + '</small></span>' + btns + '</li>', part = (t, X) => (X.length ? '<h4>' + t + '</h4><ul class="fr">' + X.join('') + '</ul>' : '');
    const draw = r => {
      const m = n.me(); if (!m) return; m.asks = news.asks = r.asks.length; n.keep(); L = r.friends; waits = r.sent.length; crowd = L.length + waits; news.on = L.filter(p => p.on).map(p => p.id); news.new = L.filter(p => p.new).map(p => ({ id: p.id, name: p.name, n: p.new })); paint(); if (!box.isConnected) return; const on = news.on.length;
      box.innerHTML = part('Friend requests', r.asks.map(p => row(p, 'Wants to be your friend', btn('accept', p, 'Accept', 'primary') + btn('unfriend', p, 'No'))))
        + (L.length ? part('Your friends' + (on ? ', ' + on + ' online' : ''), L.map(p => row(p, p.on ? 'Online now' : p.ago === null ? 'Not online' : ago(p.ago), btn('chat', p, 'Chat', p.on ? 'primary' : '') + (p.on || p.bell ? btn('duel', p, 'Duel', 'plain') : '')))) : '<p class="sub">No friends yet. Ask a friend for their ID name and type it below.</p>') + part('Waiting for an answer', r.sent.map(p => row(p, 'Has not answered yet', btn('unfriend', p, 'Take back'))));
      if (L.length || r.sent.length) bell.look().then(ringer);
    };
    function ringer(oops) {                              // the question about notifications comes with the first friend. Later it is a switch at the bottom
      const b = q('#frBell'), s = bell.state(); if (!b) return; if (s === 'none' || s === 'install' && !L.length) { b.innerHTML = ''; return; }
      const ask = bell.ask(), text = s === 'on' ? 'Notifications are on.' : s === 'blocked' ? 'Notifications are blocked. You can allow them for SupEggs in the settings of your phone or browser.' : s === 'install' ? 'For notifications on iPhone, add SupEggs to your home screen and open it from there.' : ask ? 'Shall your phone tell you when a friend writes, wants to duel or asks to be friends? Also when the game is closed.' : 'Notifications are off.';
      b.className = ask ? 'fr-bell ask' : 'fr-bell'; b.innerHTML = '<span>' + text + '</span>' + (s === 'on' ? '<button class="btn quiet" type="button" id="blOff">Turn off</button>' : s === 'off' ? '<button class="btn ' + (ask ? 'primary' : 'quiet') + '" type="button" id="blOn">Turn on</button>' + (ask ? '<button class="btn quiet" type="button" id="blNo">Not now</button>' : '') : ''); if (typeof oops === 'object' && oops) fail(oops);
      const go = what => async e => { busy(e.currentTarget, true); e.currentTarget.textContent = 'One moment…'; let x = null; try { if (await what() === 'on') AU.good(); } catch (y) { x = y; AU.bad(); } ringer(x); };
      if (s === 'on') onDlg('#blOff', go(bell.off)); if (s === 'off') onDlg('#blOn', go(bell.on)); if (ask) onDlg('#blNo', () => { bell.later(); ringer(); });
    }
    const go = async (b, op, data, done) => { busy(b, true); try { const r = await call(op, data); draw(r); if (box.isConnected) done(r); } catch (x) { if (x.code === 'auth') { dlg.close(); n.gone(n.me() && n.me().id); return; } if (box.isConnected) { busy(b, false); fail(x); AU.bad(); } } };
    q('#frForm').addEventListener('submit', e => { e.preventDefault(); const b = q('#frGo'), i = q('#frId'), v = i.value.trim(); if (b.disabled) return; if (v.length < 2) { fail({ text: 'Type the ID name of your friend.' }); return; } go(b, 'befriend', { name: v }, r => { busy(b, false); i.value = ''; AU.good(); say(r.now ? 'You and ' + r.name + ' are friends now!' : 'Request sent to ' + r.name + '.', true); }); });
    box.addEventListener('click', e => { const b = e.target.closest('button[data-op]'); if (!b || b.disabled) return; const p = L.find(x => x.id === b.dataset.id), op = b.dataset.op; if (op === 'chat') chat(p); else if (op === 'duel') duel(p); else go(b, op, { friend: b.dataset.id }, () => { if (op === 'accept') { AU.reveal(2); say('You are friends now!', true); } else say(''); }); });
    reload = async () => { if (!box.isConnected) return; try { draw(await call('friends')); if (stale) say(''); stale = false; } catch (x) { stale = true; if (x.code === 'auth') { dlg.close(); n.gone(n.me() && n.me().id); return; } if (box.isConnected && !L.length) { box.textContent = ''; fail(x); } } }; L = []; stale = false; reload();
  }
  function duel(p) { const why = g.mayDuel(); if (why) { fail({ text: why }); AU.bad(); return; } n.invite(p); }

  /* ---------- the chat ---------- */
  let sig = '', bells = false;                           // bells: a notification can reach the friend in this chat
  function chat(p) {
    sig = ''; talked = Date.now(); openDlg('Chat with ' + p.name, '<div class="panel-head"><div class="ch-head"><h3>' + esc(p.name) + '</h3><p class="ch-st" id="chOn" role="status"></p></div><button class="btn quiet" type="button" id="dClose">Back</button></div><div id="frCalls"></div><button class="btn primary" type="button" id="chDuel">Invite to a duel</button><div class="ch-log" id="chLog" data-id="' + p.id + '" role="log" aria-label="Messages" tabindex="0"><p class="ch-none">Loading…</p></div><div class="ch-quick" id="chQuick">' + QUICK.map(t => '<button class="btn quiet" type="button">' + t + '</button>').join('') + '</div><form class="fr-add id-name" id="chForm"><div><input id="chText" maxlength="140" autocomplete="off" enterkeyhint="send" placeholder="Write a message" aria-label="Message"><button class="btn primary" type="submit" id="chGo">Send</button></div></form><p class="id-say" id="idSay" role="status"></p><div class="dlg-foot ch-more"><button class="btn quiet" type="button" id="chOut">Remove friend</button><button class="btn quiet" type="button" id="chBlock">Block</button></div>');
    onDlg('#dClose', () => list()); onCalls(); calls(); bells = !!p.bell; stat(p.on); dlg.scrollTop = 0; onDlg('#chDuel', () => duel(p)); let key = '', last = ''; const log = q('#chLog');
    async function send(text) {
      const b = q('#chGo'), i = q('#chText'); text = text.trim(); if (!text || b.disabled) return; busy(b, true); talked = Date.now(); if (text !== last || !key) { last = text; key = Math.random().toString(36).slice(2, 12).padEnd(6, '0'); }          // the same try keeps its mark, so a lost answer never sends it twice
      try { const r = await call('say', { friend: p.id, text, key }); key = ''; if (n.me()) take(r, p.id); AU.tick(); if (!log.isConnected) return; if (i.value.trim() === text) i.value = ''; q('#idSay').textContent = ''; log.scrollTop = log.scrollHeight; plan(pace()); }
      catch (x) { if (x.code === 'auth') { dlg.close(); n.gone(n.me() && n.me().id); return; } if (log.isConnected) { fail(x); AU.bad(); } } finally { busy(b, false); }
    }
    q('#chForm').addEventListener('submit', e => { e.preventDefault(); send(q('#chText').value); }); q('#chText').addEventListener('input', () => { talked = Date.now(); }); q('#chQuick').addEventListener('click', e => { const b = e.target.closest('button'); if (b) send(b.textContent); });
    const part = (id, data, done) => onDlg(id, async e => { const b = e.currentTarget; if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Sure?'; return; } busy(b, true); try { await call('unfriend', Object.assign({ friend: p.id }, data)); if (b.isConnected) list(done); } catch (x) { if (b.isConnected) { busy(b, false); fail(x); } } });
    part('#chOut', {}, p.name + ' is no longer your friend.'); part('#chBlock', { block: true }, p.name + ' is blocked and cannot write to you.'); beat();
  }
  function stat(on) { const s = q('#chOn'); s.textContent = on ? 'Online now' : bells ? 'Not online. They get a notification.' : 'Not online. Your message waits here for them.'; s.classList.toggle('on', on); q('#chDuel').hidden = !on && !bells; }
  function drawChat(c) {
    const log = q('#chLog'); if (!c) { list(); return; } stat(c.on); const s = c.list.map(m => m.key).join(); if (s === sig && !log.querySelector('.ch-none')) { ticks(log, c); return; } if (sig && s !== sig && !c.list[c.list.length - 1].me) { AU.tick(); talked = Date.now(); } sig = s;
    const low = log.scrollHeight - log.scrollTop - log.clientHeight < 60 || !log.querySelector('.ch-m'), day = t => new Date(t * 1000).toDateString(), time = t => (day(t) === new Date().toDateString() ? '' : new Date(t * 1000).toLocaleDateString([], { day: 'numeric', month: 'short' }) + ', ') + new Date(t * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    log.innerHTML = c.list.length ? c.list.map(m => '<div class="ch-m' + (m.me ? ' me' : '') + '">' + esc(m.text) + '<small>' + time(m.t) + (m.me ? '<span class="ch-tk"></span>' : '') + '</small></div>').join('') : '<p class="ch-none">Say hi! Only the two of you see this chat.</p>'; ticks(log, c); if (low) log.scrollTop = log.scrollHeight;
  }
  function ticks(log, c) {                               // one tick: sent. Two blue ones: the friend had it on the screen. The newest also says it in words
    const M = c.list.filter(m => m.me); log.querySelectorAll('.ch-tk').forEach((x, i, all) => {
      const s = M[i].seen ? 'Seen' : 'Sent'; if (x.dataset.s === s) return; x.dataset.s = s; x.classList.toggle('seen', s === 'Seen');
      x.innerHTML = '<svg viewBox="0 0 20 12" aria-hidden="true"><path d="M2 6.5 5.5 10 13 2"/>' + (M[i].seen ? '<path d="M9.5 9 10.5 10 18 2"/>' : '') + '</svg><span' + (i === all.length - 1 ? '' : ' class="sr"') + '>' + s + '</span>';
    });
  }

  return { paint, start, list };
};
})();
