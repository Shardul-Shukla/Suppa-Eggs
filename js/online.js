/* Online: the player's ID, friends, the copy of the save on the server, and duels against real players.
   The server is api/index.py. Without it, or without internet, the game plays on alone and nothing here gets in the way.
   g: everything this needs from game.js, see the call of SUP.makeOnline there. */
(() => { 'use strict';
const KEY = 'supeggs.id', ASKED = 'supeggs.idAsked', NEWKEY = 'supeggs.idKey', ABC = /[^23456789ABCDEFGHJKLMNPQRSTUVWXYZ]/g, GAP = 4000;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), wait = ms => new Promise(r => setTimeout(r, ms));

SUP.makeOnline = g => {
  const { STORE, openDlg, onDlg, dlg, AU, toast } = g, q = s => dlg.querySelector(s);
  let me = null, up = null, lastPush = 0, wake = null, lastLook = 0, paying = false;            // me: { id, secret, name, wins, asks: friend requests waiting, free: the name was taken, a new one costs nothing }, up: does the server answer
  try { const v = JSON.parse(g.lsGet(KEY)); if (v && typeof v.id === 'string' && typeof v.secret === 'string') me = { id: v.id, secret: v.secret, name: String(v.name || 'Player'), wins: v.wins | 0, asks: v.asks | 0, free: !!v.free, pass: v.pass }; } catch (_) {}
  const keep = () => g.lsSet(KEY, JSON.stringify(me));
  async function call(op, data, ms) {                    // gives the answer, or throws { code, text }. code 'net' means no connection
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms || 9000); let r, b = null;
    try { r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ op }, me ? { id: me.id, secret: me.secret } : {}, data)), signal: stop.signal, keepalive: op === 'save' || op === 'duel' }); b = await r.json(); }
    catch (_) { throw { code: 'net', text: 'No connection right now. Please try again.' }; } finally { clearTimeout(t); }
    if (!b || !b.ok) throw { code: (b && b.code) || 'net', text: (b && b.text) || 'No connection right now. Please try again.', ideas: (b && b.ideas) || [] }; return b;
  }
  const ready = async ms => { if (up === null) { try { await call('ping', {}, ms || 5000); up = true; } catch (e) { up = e.code === 'net' ? null : false; } } return !!up; };

  /* ---------- the save on the server. game.js writes through ref as if it were any other store ---------- */
  async function push() {
    lastPush = Date.now(); STORE.dirty = false; const id = me && me.id; if (!id) return;
    try { const r = await call('save', { save: g.docNow() }); STORE.failed = false; if (!r.kept && me && me.id === id && !paying) g.handleRemote(snapOf(r.save)); }
    catch (e) { if (e.code === 'auth') { gone(id); return; } STORE.dirty = true; throw e; }
  }
  const snapOf = save => ({ exists: !!save, data: () => save });
  const ref = {
    async set() { const left = lastPush + GAP - Date.now(); if (left > 0 && !document.hidden) await Promise.race([wait(left), new Promise(r => { wake = r; })]); wake = null; await push(); },
    async look(fn) { lastLook = Date.now(); const r = await call('login'); up = true; Object.assign(me, { name: r.name, wins: r.wins, asks: r.asks | 0, free: !!r.free, pass: !!r.pass }); keep(); g.changed(); if (!paying) fn(snapOf(r.save)); }
  };
  function gone(id) { if (!me || me.id !== id) return; me = null; g.lsSet(KEY, ''); STORE.cloud = false; STORE.ref = null; STORE.uid = null; g.changed(); toast('This device is no longer logged in to your ID. Your game stays here.'); }      // the ID was deleted, or got a new password on another device
  function connect() { STORE.uid = me.id; STORE.ref = ref; STORE.cloud = true; STORE.canWrite = true; STORE.synced = true; STORE.failed = false; keep(); g.changed(); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (wake) wake(); return; }
    if (me && STORE.booted && Date.now() - lastLook > 30000) ref.look(g.handleRemote).catch(e => { if (e.code === 'auth') gone(me && me.id); });
  });

  /* ---------- making an ID, and bringing one back ---------- */
  function fail(e) {
    const s = e.code === 'pass' && q('#passSay') || q('#idSay') || q('#passSay'); if (s) { s.textContent = e.text || 'Something went wrong. Please try again.'; s.className = 'id-say bad'; }
    const n = q('#idIdeas'); if (n) { n.textContent = ''; (e.ideas || []).forEach(v => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn quiet'; b.textContent = v; b.onclick = () => { q('#idName').value = v; q('#idName').dispatchEvent(new Event('input')); }; n.append(b); }); }
    const l = q('#idLater'); if (l && (e.code === 'net' || e.code === 'off' || e.code === 'broken' || e.code === 'slow')) l.hidden = false;
  }
  const busy = (b, on) => { if (b) b.disabled = on; };
  const nameBox = v => '<label class="id-name" for="idName">Your ID name<input id="idName" maxlength="14" autocomplete="username" autocapitalize="words" spellcheck="false" value="' + esc(v || '') + '"></label><p class="id-say" id="idSay" role="status">' + HINT + '</p><div class="id-ideas" id="idIdeas"></div>', HINT = '2 to 14 letters. Please do not use your full real name.';
  function watchName() {                                 // says while typing if the name is still free
    const i = q('#idName'), s = q('#idSay'); let t = 0; i.addEventListener('input', () => {
      clearTimeout(t); q('#idIdeas').textContent = ''; s.className = 'id-say'; const v = i.value.trim(); if (v.length < 2 || me && v === me.name) { s.textContent = HINT; return; } s.textContent = 'Checking…';
      t = setTimeout(async () => { let e = null; try { await call('name', { name: v }); } catch (x) { e = x; } if (!i.isConnected || i.value.trim() !== v || q('#idGo').disabled) return; if (!e) { s.textContent = v + ' is free'; s.className = 'id-say fine'; } else if (e.code === 'taken' || e.code === 'name') fail(e); else s.textContent = HINT; }, 450);
    });
  }
  const passBox = (label, kind, hint) => '<label class="id-name" for="idPass">' + label + '<span class="pw"><input id="idPass" type="password" maxlength="64" autocomplete="' + kind + '" autocapitalize="off" spellcheck="false"><button class="btn quiet" type="button" id="idSee" aria-pressed="false">Show</button></span></label>' + (hint ? '<p class="id-say" id="passSay" role="status">' + hint + '</p>' : ''), PASS = 'At least 8 characters. Remember it well, we cannot send it to you.';
  const seePass = () => onDlg('#idSee', e => { const i = q('#idPass'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; e.currentTarget.textContent = on ? 'Hide' : 'Show'; e.currentTarget.setAttribute('aria-pressed', String(on)); i.focus(); });
  const calm = () => { const s = q('#passSay'); if (s) { s.textContent = PASS; s.className = 'id-say'; } };
  function newKey() {                                    // what a game that is being made will stay logged in with. It is kept until the server has answered, so asking twice never makes two
    let k = g.lsGet(NEWKEY); if (!/^[2-9A-HJ-NP-Z]{16}$/.test(k || '')) { k = [...crypto.getRandomValues(new Uint8Array(16))].map(n => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[n & 31]).join(''); g.lsSet(NEWKEY, k); } return k;
  }
  function askNew(first, then, must) {                   // must: the very first visit. It only closes with an ID, or when the server cannot be reached
    openDlg('Create your ID', '<form class="win id-form" id="idForm"><h3>' + (first ? 'Welcome to SupEggs!' : 'Create your ID') + '</h3><p>' + (first ? 'Create your ID to start. Nobody else can have the same name.' : 'Your game is then saved online, and you can add friends and duel them.') + '</p>' + nameBox('') + passBox('Password', 'new-password', PASS) + '<button class="btn primary" type="submit" id="idGo">Create my ID</button><div class="dlg-foot"><button class="btn quiet" type="button" id="idOld">I already have an ID</button>' + (must ? '<button class="btn quiet" type="button" id="idLater" hidden>Play without ID for now</button>' : '<button class="btn quiet" type="button" id="dClose">Later</button>') + '</div></form>');
    g.hold(!!must); g.onClose(then); onDlg('#dClose', () => dlg.close()); onDlg('#idLater', () => dlg.close()); onDlg('#idOld', () => askOld(then, must ? () => askNew(first, then, must) : null)); watchName(); seePass(); q('#idName').focus();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'); if (b.disabled) return; busy(b, true); calm(); AU.unlock();
      try { const r = await call('create', { name: q('#idName').value, password: q('#idPass').value, key: newKey(), save: g.docNow() }); g.lsSet(NEWKEY, ''); me = { id: r.id, secret: r.secret, name: r.name, wins: 0, asks: 0, free: false, pass: !!r.pass }; up = true; g.hold(false); connect(); g.saveProgress(); AU.reveal(3); if (b.isConnected) dlg.close(); toast('Hello, ' + me.name + '!'); } catch (x) { busy(b, false); fail(x); AU.bad(); }
    });
  }
  async function copy(text, b) {
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch (_) { const s = getSelection(), r = document.createRange(), el = q('#idCode'); if (el) { r.selectNodeContents(el); s.removeAllRanges(); s.addRange(r); } b.textContent = 'Now copy the marked text'; }
  }
  function askOld(then, back) {
    const has = g.progress(); openDlg('Log in', '<form class="win id-form" id="idForm"><h3>Log in</h3><p>Your game comes back with your ID name and password.</p><label class="id-name" for="idName">Your ID name<input id="idName" maxlength="14" autocomplete="username" autocapitalize="words" spellcheck="false"></label>' + passBox('Password', 'current-password') + '<p class="id-say" id="idSay" role="status">' + (has && !me ? 'Careful: it replaces the game on this device, which has no ID yet.' : '') + '</p><button class="btn primary" type="submit" id="idGo">Log in</button><button class="btn quiet" type="button" id="dClose">' + (back ? 'Back' : 'Close') + '</button></form>');
    if (then) g.onClose(then); onDlg('#dClose', () => (back ? back() : dlg.close())); seePass(); q('#idName').focus();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'), name = q('#idName').value.trim(), password = q('#idPass').value, was = me; if (b.disabled) return; if (!name || !password) { fail({ text: 'Type your ID name and your password.' }); return; } busy(b, true);
      const v = password.toUpperCase().replace(ABC, ''), old = /^[2-9A-Z]{6}(-[2-9A-Z]{4}){4}$/i.test(password.trim()) && v.length === 22 && { id: v.slice(0, 6), secret: v.slice(6) };          // the secret code from before there were passwords still opens the game
      try {
        if (me && STORE.dirty) await push();
        const r = old ? Object.assign(await call('login', old), old) : await call('enter', { name, password }, 15000), save = r.save && g.clean(r.save); if (r.save && !save) throw { text: 'This save could not be read.' };
        me = { id: r.id, secret: r.secret, name: r.name, wins: r.wins, asks: r.asks | 0, free: !!r.free, pass: !!r.pass }; up = true; g.hold(false); connect(); if (save) g.takeSave(save); else g.saveProgress(); AU.reveal(3); dlg.close(); toast('Welcome back, ' + me.name + '!'); if (!me.pass) askPass(() => dlg.close());
      } catch (x) { me = was; busy(b, false); fail(x); AU.bad(); }
    });
  }
  function askPass(back) {                               // a new password, or the first one for an ID from before there were passwords
    const had = me.pass === true; openDlg('Password', '<form class="win id-form" id="idForm"><h3>' + (had ? 'Change password' : 'Choose a password') + '</h3><p>' + (had ? 'Your other devices are then logged out.' : 'From now on you log in with your ID name <b>' + esc(me.name) + '</b> and a password. You do not need the secret code any more. Your other devices have to log in again.') + '</p><input class="sr" type="text" autocomplete="username" value="' + esc(me.name) + '" readonly tabindex="-1" aria-hidden="true">' + passBox('New password', 'new-password', PASS) + '<div class="dlg-foot"><button class="btn primary" type="submit" id="idGo">Save password</button><button class="btn" type="button" id="dClose">' + (back ? 'Later' : 'Back') + '</button></div></form>');
    onDlg('#dClose', () => (back ? back() : g.openMe())); seePass(); q('#idPass').focus();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'), id = me && me.id; if (b.disabled || !id) return; busy(b, true); calm();
      try { await call('password', { password: q('#idPass').value }, 15000); if (!me || me.id !== id) return; me.pass = true; keep(); g.changed(); AU.reveal(2); toast('Your password is saved'); if (b.isConnected) { if (back) back(); else g.openMe(); } }
      catch (x) { if (x.code === 'auth') { dlg.close(); gone(id); return; } if (b.isConnected) { busy(b, false); fail(x.code === 'pass' ? x : Object.assign({}, x, { code: 'pass' })); AU.bad(); } }
    });
  }
  function askRename() {
    const cost = me.free ? 0 : g.nameGems, short = g.gems() < cost;
    openDlg('Change name', '<form class="win id-form" id="idForm"><h3>Change name</h3><p>' + (me.free ? 'Another player already had the name ' + esc(me.name) + '. Pick a new one, this time it is free.' : 'A new name costs ' + cost + ' Gems. You have ' + g.gems() + '. You then log in with the new name.') + '</p>' + nameBox(me.name) + '<div class="dlg-foot"><button class="btn primary" type="submit" id="idGo"' + (short ? ' disabled' : '') + '>' + (cost ? g.gemTag(cost) + ' Change name' : 'Change name') + '</button><button class="btn" type="button" id="dClose">Back</button></div></form>');
    onDlg('#dClose', () => g.openMe()); if (short) { q('#idName').disabled = true; q('#idSay').textContent = 'You need ' + (cost - g.gems()) + ' more. Gems come from daily gifts, playing 5 days a week and full collections.'; return; } watchName(); q('#idName').select();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'); if (b.disabled) return; busy(b, true); const id = me.id, was = me.name; let r = null, bad = null;
      try { await push(); paying = true; r = await call('rename', { name: q('#idName').value }); } catch (x) { bad = x; if (paying && (x.code === 'net' || x.code === 'broken')) try { const l = await call('login'); if (l.name !== was) r = { name: l.name, price: cost, rev: l.save ? l.save.rev : 0 }; } catch (_) {} }          // no answer: it may have worked all the same, so look
      paying = false; if (!me || me.id !== id) return; if (r) { me.name = r.name; me.free = false; keep(); g.paid(r.price, r.rev); g.changed(); AU.reveal(2); toast('Hello, ' + me.name + '!'); if (b.isConnected) g.openMe(); } else if (b.isConnected) { busy(b, false); fail(bad); AU.bad(); }
    });
  }
  function askOut() {                                    // the game stays online with the ID, this device starts again empty
    if (me.pass !== true) { askPass(() => (me && me.pass ? askOut() : g.openMe())); const p = q('#idForm p'); if (p) p.innerHTML = 'Before you log out, choose a password. You come back with your ID name <b>' + esc(me.name) + '</b> and this password.'; return; }
    openDlg('Log out', '<div class="win"><h3>Log out?</h3><p>Your game stays saved online. You come back with your ID name <b>' + esc(me.name) + '</b> and your password.</p><p class="id-say" id="idSay" role="status">Not sure about your password? Change it before you log out.</p><div class="dlg-foot"><button class="btn" type="button" id="idOut">Log out</button><button class="btn" type="button" id="idNewPass">Change password</button><button class="btn primary" type="button" id="dClose">Stay</button></div></div>');
    onDlg('#dClose', () => g.openMe()).focus(); onDlg('#idNewPass', () => askPass(askOut));
    onDlg('#idOut', async e => { const b = e.currentTarget; busy(b, true); try { await push(); } catch (x) { if (b.isConnected) { busy(b, false); fail({ text: 'Your game could not be saved online just now, so you are still logged in. Please try again.' }); AU.bad(); } return; }
      if (!me || !b.isConnected) return; me = null; g.lsSet(KEY, ''); g.lsSet(ASKED, ''); g.startOver(); });
  }
  function askDelete() {
    openDlg('Delete my ID', '<div class="win"><h3>Delete your ID?</h3><p>Your ID, password, friends and online save are deleted for good. Your name is free again, so another player can take it. The game on this device stays.</p><p class="id-say" id="idSay" role="status"></p><div class="dlg-foot"><button class="btn" type="button" id="idDel">Delete for good</button><button class="btn primary" type="button" id="dClose">Keep it</button></div></div>'); onDlg('#dClose', () => g.openMe()).focus();
    onDlg('#idDel', async e => { const b = e.currentTarget; busy(b, true); try { await call('delete'); me = null; g.lsSet(KEY, ''); STORE.cloud = false; STORE.ref = null; STORE.uid = null; g.lsSet(ASKED, g.today()); g.saveProgress(); g.changed(); dlg.close(); toast('Your ID was deleted'); } catch (x) { busy(b, false); fail(x); AU.bad(); } });
  }
  async function welcome(isNew) {                         // a new player makes an ID before the first egg. Everybody else without one is asked at the start, when the server answers
    if (me) { if (me.pass === false && !dlg.open && navigator.onLine !== false && g.lsGet(ASKED) !== g.today()) { g.lsSet(ASKED, g.today()); askPass(() => dlg.close()); } return; }          // an ID from before there were passwords
    if (me || dlg.open || navigator.onLine === false || !isNew && g.lsGet(ASKED) === g.today()) return; if (!isNew && !(await ready(4000)) || dlg.open || me) return; askNew(isNew, null, true);
  }

  /* ---------- friends: add somebody by name, and they say yes ---------- */
  const ago = s => (s < 600 ? 'Playing now' : s < 5400 ? 'Played ' + Math.round(s / 60) + ' minutes ago' : s < 129600 ? 'Played ' + Math.round(s / 3600) + ' hours ago' : 'Played ' + Math.round(s / 86400) + ' days ago');
  async function friends() {
    openDlg('Friends', '<div class="panel-head"><h3>Friends</h3><button class="btn quiet" type="button" id="dClose">Back</button></div><p class="sub">Friends can add you with your ID name, <b>' + esc(me.name) + '</b>.</p><form class="fr-add id-name" id="frForm"><label for="frId">Add a friend</label><div><input id="frId" maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Their ID name"><button class="btn primary" type="submit" id="frGo">Add</button></div></form><p class="id-say" id="idSay" role="status"></p><div id="frList"><p class="sub">Loading…</p></div>');
    onDlg('#dClose', () => g.openMe()); dlg.scrollTop = 0; const box = q('#frList'), say = (t, good) => { const s = q('#idSay'); s.textContent = t; s.className = 'id-say' + (good ? ' fine' : ''); };
    const row = (p, small, btns) => '<li><i>' + p.lv + '</i><span><b>' + esc(p.name) + '</b><small>' + small + '</small></span>' + btns.map(b => '<button class="btn ' + (b[2] || 'quiet') + '" type="button" data-op="' + b[0] + '" data-id="' + p.id + '" aria-label="' + b[1] + ': ' + esc(p.name) + '">' + b[1] + '</button>').join('') + '</li>', part = (t, L) => (L.length ? '<h4>' + t + '</h4><ul class="fr">' + L.join('') + '</ul>' : '');
    const draw = r => { me.asks = r.asks.length; keep(); g.changed(); if (!box.isConnected) return; box.innerHTML = part('Friend requests', r.asks.map(p => row(p, 'Wants to be your friend', [['accept', 'Accept', 'primary'], ['unfriend', 'No']])))
      + (r.friends.length ? part('Your friends, ' + r.friends.length + ' of ' + r.most, r.friends.map(p => row(p, (p.ago === null ? '' : ago(p.ago) + '. ') + p.wins + (p.wins === 1 ? ' duel win' : ' duel wins'), [['ask', 'Remove']]))) : '<p class="sub">No friends yet. Ask a friend for their ID name, or tell them yours.</p>') + part('Waiting for an answer', r.sent.map(p => row(p, 'Has not answered yet', [['unfriend', 'Take back']]))); };
    const go = async (b, op, data, done) => { busy(b, true); try { const r = await call(op, data); draw(r); if (box.isConnected) done(r); } catch (x) { if (x.code === 'auth') { dlg.close(); gone(me && me.id); return; } if (box.isConnected) { busy(b, false); fail(x); AU.bad(); } } };
    q('#frForm').addEventListener('submit', e => { e.preventDefault(); const b = q('#frGo'), i = q('#frId'), v = i.value.trim(); if (b.disabled) return; if (v.length < 2) { fail({ text: 'Type the ID name of your friend.' }); return; } go(b, 'befriend', { name: v }, r => { busy(b, false); i.value = ''; AU.good(); say(r.now ? 'You and ' + r.name + ' are friends now!' : 'Request sent to ' + r.name + '.', true); }); });
    box.addEventListener('click', e => { const b = e.target.closest('button[data-op]'); if (!b || b.disabled) return; if (b.dataset.op === 'ask') { b.dataset.op = 'unfriend'; b.textContent = 'Sure?'; b.classList.add('sure'); return; } go(b, b.dataset.op, { friend: b.dataset.id }, () => { if (b.dataset.op === 'accept') { AU.reveal(2); say('You are friends now!', true); } else say(''); }); });
    try { draw(await call('friends')); } catch (x) { if (x.code === 'auth') { dlg.close(); gone(me && me.id); return; } if (box.isConnected) { box.textContent = ''; fail(x); } }
  }

  /* ---------- finding somebody to duel ---------- */
  let turn = 0;                                          // goes up with every new screen, so an old search stops by itself
  function lobby(team) {
    turn++; g.endGame(); openDlg('Duel a player', '<div class="panel-head"><h3>Duel a player</h3><button class="btn quiet" type="button" id="dClose">Close</button></div><div class="win"><button class="btn primary" type="button" id="onQuick">Find anyone</button><p>Meets the next player who is looking too.</p><hr><h4>Duel a friend</h4><button class="btn" type="button" id="onRoom">Make a code for a friend</button><form class="on-join" id="onJoin"><input id="onCode" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" aria-label="Code from your friend"><button class="btn" type="submit" id="onGo">Join</button></form><p class="id-say" id="idSay" role="status"></p></div>');
    onDlg('#dClose', () => dlg.close()); onDlg('#onQuick', () => search(team)); onDlg('#onRoom', () => host(team));
    q('#onJoin').addEventListener('submit', async e => { e.preventDefault(); const b = q('#onGo'), n = turn; busy(b, true); try { await push(); const r = await call('join', { team: g.ids(team), lv: g.level(), room: q('#onCode').value.toUpperCase().replace(ABC, '') }); if (n === turn && dlg.open) begin(r.duel, team); else call('duel', { duel: r.duel, quit: true }).catch(() => {}); } catch (x) { busy(b, false); if (n === turn) { fail(x); AU.bad(); } } });
  }
  function waiting(title, body, room) {                  // a screen that stops looking when it is closed
    const n = ++turn; g.endGame(); openDlg(title, '<div class="win"><h3>' + title + '</h3>' + body + '<p class="id-say" id="idSay" role="status"></p><div class="dlg-foot" id="onFoot"><button class="btn" type="button" id="dClose">Stop</button></div></div>'); onDlg('#dClose', () => dlg.close()).focus();
    g.setStop(() => { if (turn === n) { turn++; call('leave', { room: room() }).catch(() => {}); } }); return n;
  }
  async function poll(n, every, ask, found) {
    let bad = 0; while (n === turn) {
      try { const r = await ask(); bad = 0; if (r.duel) { if (n === turn) found(r.duel); else call('duel', { duel: r.duel, quit: true }).catch(() => {}); return; } }
      catch (e) { if (n !== turn) return; if (e.code !== 'net' && e.code !== 'broken' || ++bad > 5) { fail(e); g.setStop(null); turn++; return; } }
      await wait(every);
    }
  }
  async function search(team) {
    const n = waiting('Looking for a player', '<div class="wobble on-egg">' + g.egg + '</div><p id="onTxt">Stay here, this can take a moment.</p>', () => ''), t0 = Date.now(); let told = false; try { await push(); } catch (x) { if (n === turn) fail(x); }
    poll(n, 2000, () => { if (!told && Date.now() - t0 > 30000 && q('#onTxt')) { told = true; q('#onTxt').textContent = 'Nobody else is looking right now. Keep waiting, or play a café visitor meanwhile.'; const b = document.createElement('button'); b.className = 'btn primary'; b.type = 'button'; b.textContent = 'Play a visitor'; b.onclick = () => { g.endGame(); g.visitor(team); }; q('#onFoot').prepend(b); } return call('find', { team: g.ids(team), lv: g.level() }); }, d => begin(d, team));
  }
  async function host(team) {
    const b = q('#onRoom'), at = turn; busy(b, true); let room; try { await push(); room = (await call('room', { team: g.ids(team), lv: g.level() })).room; } catch (x) { busy(b, false); if (at === turn) fail(x); return; } if (at !== turn || !dlg.open) return;
    const n = waiting('Your duel code', '<p class="id-code big" id="idCode">' + room + '</p><p>Your friend opens Play, Duel a real player, and types this code. It works for 10 minutes.</p><button class="btn primary" type="button" id="onShare">Send the code</button>', () => room);
    onDlg('#onShare', async e => { const b = e.currentTarget, text = 'Duel me in SupEggs! My code is ' + room + '. ' + g.siteUrl; try { if (navigator.share) await navigator.share({ text }); else await copy(text, b); } catch (_) {} });
    poll(n, 2500, () => call('wait'), d => begin(d, team));
  }

  /* ---------- the duel itself. Both sides ask the server what happened, and the fights are drawn by duel.js ---------- */
  async function begin(duel, team) {
    const n = ++turn; g.setStop(null); let view; for (let i = 0; !view; i++) { try { view = await call('duel', { duel }); } catch (e) { if (n !== turn) return; if (i > 4 || e.code !== 'net') { fail(e); return; } await wait(700); } } if (n !== turn) return;
    if (!dlg.open) { call('duel', { duel, quit: true }).catch(() => {}); return; }
    let over = view.over, kick = null; const net = { view, name: view.name, pid: view.pid, lv: view.lv, onView: null, onLost: null, play: (card, cheer) => { choice = { card, cheer, round: net.view.rounds.length }; if (kick) kick(); } }; let choice = null;
    g.netDuel(net, team, () => { if (turn === n) turn++; if (!over) call('duel', { duel, quit: true }).catch(() => {}); });
    AU.reveal(2); let bad = 0;
    while (n === turn && !over) {
      await Promise.race([wait(net.view.chosen || choice ? 1200 : net.view.ready ? 2500 : 3000), new Promise(r => { kick = r; })]); kick = null; if (n !== turn) return;
      const c = choice; try { const v = await call('duel', c ? Object.assign({ duel }, c) : { duel }, 6000); if (n !== turn) return; if (choice === c) choice = null; bad = 0; net.view = v; over = v.over; if (net.onView) net.onView(v); }
      catch (e) { if (n !== turn) return; if (e.code === 'gone' || e.code === 'auth' || ++bad > 14) { over = true; if (net.onLost) net.onLost(); return; } if (e.code !== 'net' && e.code !== 'broken') choice = null; }
    }
  }

  return { me: () => me, ref, connect, ready, push, welcome, askNew, askOld, askRename, askDelete, askOut, askPass, friends, copy, lobby, esc, call };
};
})();
