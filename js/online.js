/* Online: the player's ID, friends, the copy of the save on the server, and duels against real players.
   The server is api/index.py. Without it, or without internet, the game plays on alone and nothing here gets in the way.
   g: everything this needs from game.js, see the call of SUP.makeOnline there. */
(() => { 'use strict';
const KEY = 'supeggs.id', ASKED = 'supeggs.idAsked', NEWKEY = 'supeggs.idKey', ABC = /[^23456789ABCDEFGHJKLMNPQRSTUVWXYZ]/g, GAP = 4000;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), wait = ms => new Promise(r => setTimeout(r, ms));
const four = s => s.replace(/(.{4})(?=.)/g, '$1-');

SUP.makeOnline = g => {
  const { STORE, openDlg, onDlg, dlg, AU, toast } = g, q = s => dlg.querySelector(s);
  let me = null, up = null, lastPush = 0, wake = null, lastLook = 0, paying = false;            // me: { id, secret, name, wins, asks: friend requests waiting, free: the name was taken, a new one costs nothing }, up: does the server answer
  try { const v = JSON.parse(g.lsGet(KEY)); if (v && typeof v.id === 'string' && typeof v.secret === 'string') me = { id: v.id, secret: v.secret, name: String(v.name || 'Player'), wins: v.wins | 0, asks: v.asks | 0, free: !!v.free, google: !!v.google }; } catch (_) {}
  const keep = () => g.lsSet(KEY, JSON.stringify(me));
  async function call(op, data, ms) {                    // gives the answer, or throws { code, text }. code 'net' means no connection
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms || 9000); let r, b = null;
    try { r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ op }, me ? { id: me.id, secret: me.secret } : {}, data)), signal: stop.signal, keepalive: op === 'save' || op === 'duel' }); b = await r.json(); }
    catch (_) { throw { code: 'net', text: 'No connection right now. Please try again.' }; } finally { clearTimeout(t); }
    if (!b || !b.ok) throw { code: (b && b.code) || 'net', text: (b && b.text) || 'No connection right now. Please try again.', ideas: (b && b.ideas) || [] }; return b;
  }
  let gid = null, gsi = null;                            // gid: the game's name at Google, from the server. Empty: the Google button is not switched on
  const ready = async ms => { if (up === null) { try { gid = (await call('ping', {}, ms || 5000)).google || ''; up = true; } catch (e) { up = e.code === 'net' ? null : false; } } return !!up; };

  /* ---------- the save on the server. game.js writes through ref as if it were any other store ---------- */
  async function push() {
    lastPush = Date.now(); STORE.dirty = false; const id = me && me.id; if (!id) return;
    try { const r = await call('save', { save: g.docNow() }); STORE.failed = false; if (!r.kept && me && me.id === id && !paying) g.handleRemote(snapOf(r.save)); }
    catch (e) { if (e.code === 'auth') { gone(id); return; } STORE.dirty = true; throw e; }
  }
  const snapOf = save => ({ exists: !!save, data: () => save });
  const ref = {
    async set() { const left = lastPush + GAP - Date.now(); if (left > 0 && !document.hidden) await Promise.race([wait(left), new Promise(r => { wake = r; })]); wake = null; await push(); },
    async look(fn) { lastLook = Date.now(); const r = await call('login'); up = true; Object.assign(me, { name: r.name, wins: r.wins, asks: r.asks | 0, free: !!r.free, google: !!r.google }); keep(); g.changed(); if (!paying) fn(snapOf(r.save)); }
  };
  function gone(id) { if (!me || me.id !== id) return; me = null; g.lsSet(KEY, ''); STORE.cloud = false; STORE.ref = null; STORE.uid = null; g.changed(); toast('This device is no longer logged in to your ID. Your game stays here.'); }      // the ID was deleted, or its secret code stopped working
  function connect() { STORE.uid = me.id; STORE.ref = ref; STORE.cloud = true; STORE.canWrite = true; STORE.synced = true; STORE.failed = false; keep(); g.changed(); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (wake) wake(); return; }
    if (me && STORE.booted && Date.now() - lastLook > 30000) ref.look(g.handleRemote).catch(e => { if (e.code === 'auth') gone(me && me.id); });
  });

  /* ---------- Google: only to come back without the secret code. Nothing of Google is loaded before a player opens one of these screens ---------- */
  async function googleOn() { if (gid === null) { try { gid = (await call('ping')).google || ''; } catch (_) {} } return !!gid; }
  const loadGoogle = () => gsi || (gsi = new Promise((ok, no) => { if (window.google && google.accounts) { ok(); return; } const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = ok; s.onerror = () => { gsi = null; s.remove(); no(); }; document.head.append(s); }));
  async function googleButton(box, done) {               // Google draws the button itself. done gets a note signed by Google, which the server checks
    if (!box || !(await googleOn()) || !box.isConnected) return; box.hidden = false; const b = box.querySelector('.g-btn'); b.textContent = 'Loading Google…';
    try { await loadGoogle(); if (!box.isConnected) return; b.textContent = ''; google.accounts.id.initialize({ client_id: gid, ux_mode: 'popup', auto_select: false, callback: r => { if (box.isConnected && r && r.credential) done(r.credential); } }); google.accounts.id.renderButton(b, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'en', width: 260 }); }
    catch (_) { if (box.isConnected) b.textContent = 'Google cannot be reached right now.'; }
  }
  function askGoogle(back) {                             // connect, or disconnect
    const on = me.google, home = back || (() => g.openMe());
    openDlg('Google', '<div class="win"><h3>' + (on ? 'Google is connected' : 'Connect Google') + '</h3><p>' + (on ? 'Forgot your secret code? Tap <b>I already have an ID</b>, then <b>Continue with Google</b>, and your game comes back.' : 'Then you can bring your game back with your Google account, even when you forget your secret code.') + '</p>' + (on ? '' : '<div class="g-box" id="idGoogle" hidden><div class="g-btn"></div></div>') + '<p class="id-say" id="idSay" role="status"></p><p class="sub">We do not keep your email, name or picture. <a href="privacy.html" target="_blank" rel="noopener">Privacy</a></p><div class="dlg-foot">' + (on ? '<button class="btn quiet" type="button" id="gOff">Disconnect</button>' : '') + '<button class="btn' + (on ? ' primary' : '') + '" type="button" id="dClose">Back</button></div></div>');
    onDlg('#dClose', home).focus(); const box = q('#idGoogle');
    const set = async (op, data, text) => { const id = me.id; try { const r = await call(op, data); if (!me || me.id !== id) return; me.google = r.google; keep(); toast(text); if (r.google) AU.reveal(2); return true; } catch (x) { if (x.code === 'auth') { dlg.close(); gone(id); } else { fail(x); AU.bad(); } return false; } };
    if (box) googleButton(box, async token => { if (box.classList.contains('busy')) return; box.classList.add('busy'); q('#idSay').className = 'id-say'; q('#idSay').textContent = 'Connecting…'; const ok = await set('link', { token }, 'Google is connected'); if (!box.isConnected) return; box.classList.remove('busy'); if (ok) askGoogle(back); });
    onDlg('#gOff', async e => { const b = e.currentTarget; if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Sure?'; return; } busy(b, true); const ok = await set('unlink', {}, 'Google is disconnected'); if (!b.isConnected) return; if (ok) askGoogle(back); else busy(b, false); });
  }

  /* ---------- making an ID, and bringing one back ---------- */
  const secretCode = () => me.id + '-' + four(me.secret);
  // straight into the app, not through a WhatsApp web address, so the code never stands in a link that a server sees
  const waBtn = () => '<a class="btn" id="idWa" href="whatsapp://send?text=' + encodeURIComponent('My SupEggs secret code: ' + secretCode() + '\nOnly for me, never forward it. To bring my game back: open ' + g.siteUrl + ', tap "I already have an ID" and type the code.') + '">Send to my WhatsApp</a>';
  function onWa() {                                      // nobody tells the page when there is no WhatsApp, so look if another app came to the front
    onDlg('#idWa', () => { const s = q('#idSay'); let left = false; const f = () => { left = true; }; addEventListener('blur', f); document.addEventListener('visibilitychange', f); s.className = 'id-say'; s.textContent = 'Send it to your own chat only.';
      setTimeout(() => { removeEventListener('blur', f); document.removeEventListener('visibilitychange', f); if (!left && s.isConnected) s.textContent = 'WhatsApp did not open? Copy the code instead.'; }, 3000); });
  }
  function fail(e) {
    const s = q('#idSay'); if (s) { s.textContent = e.text || 'Something went wrong. Please try again.'; s.className = 'id-say bad'; }
    const n = q('#idIdeas'); if (n) { n.textContent = ''; (e.ideas || []).forEach(v => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn quiet'; b.textContent = v; b.onclick = () => { q('#idName').value = v; q('#idName').dispatchEvent(new Event('input')); }; n.append(b); }); }
    const l = q('#idLater'); if (l && (e.code === 'net' || e.code === 'off' || e.code === 'broken' || e.code === 'slow')) l.hidden = false;
  }
  const busy = (b, on) => { if (b) b.disabled = on; };
  const nameBox = v => '<label class="id-name" for="idName">Your ID name<input id="idName" maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" value="' + esc(v || '') + '"></label><p class="id-say" id="idSay" role="status">' + HINT + '</p><div class="id-ideas" id="idIdeas"></div>', HINT = '2 to 14 letters. Please do not use your full real name.';
  function watchName() {                                 // says while typing if the name is still free
    const i = q('#idName'), s = q('#idSay'); let t = 0; i.addEventListener('input', () => {
      clearTimeout(t); q('#idIdeas').textContent = ''; s.className = 'id-say'; const v = i.value.trim(); if (v.length < 2 || me && v === me.name) { s.textContent = HINT; return; } s.textContent = 'Checking…';
      t = setTimeout(async () => { let e = null; try { await call('name', { name: v }); } catch (x) { e = x; } if (!i.isConnected || i.value.trim() !== v || q('#idGo').disabled) return; if (!e) { s.textContent = v + ' is free'; s.className = 'id-say fine'; } else if (e.code === 'taken' || e.code === 'name') fail(e); else s.textContent = HINT; }, 450);
    });
  }
  function newKey() {                                    // the secret code of an ID that is being made. It is kept until the server has answered, so asking twice never makes two
    let k = g.lsGet(NEWKEY); if (!/^[2-9A-HJ-NP-Z]{16}$/.test(k || '')) { k = [...crypto.getRandomValues(new Uint8Array(16))].map(n => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[n & 31]).join(''); g.lsSet(NEWKEY, k); } return k;
  }
  function askNew(first, then, must) {                   // must: the very first visit. It only closes with an ID, or when the server cannot be reached
    openDlg('Create your ID', '<form class="win id-form" id="idForm"><h3>' + (first ? 'Welcome to SupEggs!' : 'Create your ID') + '</h3><p>' + (first ? 'Create your ID to start. Nobody else can have the same name.' : 'Your game is then saved online, and you can add friends and duel them.') + '</p>' + nameBox('') + '<button class="btn primary" type="submit" id="idGo">Create my ID</button><div class="dlg-foot"><button class="btn quiet" type="button" id="idOld">I already have an ID</button>' + (must ? '<button class="btn quiet" type="button" id="idLater" hidden>Play without ID for now</button>' : '<button class="btn quiet" type="button" id="dClose">Later</button>') + '</div></form>');
    g.hold(!!must); g.onClose(then); onDlg('#dClose', () => dlg.close()); onDlg('#idLater', () => dlg.close()); onDlg('#idOld', () => askOld(then, must ? () => askNew(first, then, must) : null)); watchName(); q('#idName').focus();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'); if (b.disabled) return; busy(b, true); AU.unlock();
      try { const r = await call('create', { name: q('#idName').value, key: newKey(), save: g.docNow() }); g.lsSet(NEWKEY, ''); me = { id: r.id, secret: r.secret, name: r.name, wins: 0, asks: 0, free: false, google: false }; up = true; connect(); g.saveProgress(); AU.reveal(3); showCode(true, then); } catch (x) { busy(b, false); fail(x); AU.bad(); }
    });
  }
  function showCode(fresh, then) {
    g.hold(false); openDlg('Your secret code', '<div class="win"><h3>' + (fresh ? 'Hello, ' + esc(me.name) + '!' : 'Your secret code') + '</h3><p>Your User ID is <b>' + me.id + '</b>. Give it to friends, so they can add you.</p><p class="id-code" id="idCode">' + secretCode() + '</p><p>This is your <b>secret code</b>. It brings your game back on a new phone. Save it, and never show it to anyone.</p><p class="id-say" id="idSay" role="status"></p><div class="dlg-foot"><button class="btn" type="button" id="idCopy">Copy code</button>' + waBtn() + '<button class="btn" type="button" id="idG" hidden>' + (me.google ? 'Google connected' : 'Connect Google') + '</button><button class="btn primary" type="button" id="dClose">' + (fresh && then ? "Let's go" : 'Done') + '</button></div></div>');
    if (then) g.onClose(then); onDlg('#dClose', () => dlg.close()).focus(); onDlg('#idCopy', e => copy(secretCode(), e.currentTarget)); onWa();
    const b = onDlg('#idG', () => askGoogle(() => showCode(fresh, then))); googleOn().then(on => { b.hidden = !on; });
  }
  async function copy(text, b) {
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch (_) { const s = getSelection(), r = document.createRange(), el = q('#idCode'); if (el) { r.selectNodeContents(el); s.removeAllRanges(); s.addRange(r); } b.textContent = 'Now copy the marked text'; }
  }
  function askOld(then, back) {
    const has = g.progress(); openDlg('Bring back your game', '<form class="win id-form" id="idForm"><h3>Bring back your game</h3><p>Type the secret code you saved when you made your ID.</p><label class="id-name" for="idBack">Secret code<input id="idBack" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXXX-XXXX-XXXX-XXXX-XXXX"></label><p class="id-say" id="idSay" role="status">' + (has && !me ? 'Careful: it replaces the game on this device, which has no ID yet.' : '') + '</p><button class="btn primary" type="submit" id="idGo">Bring it back</button><div class="g-box" id="idGoogle" hidden><p><b>Forgot your code?</b> If you connected Google before:</p><div class="g-btn"></div></div><button class="btn quiet" type="button" id="dClose">' + (back ? 'Back' : 'Close') + '</button></form>');
    const box = q('#idGoogle'), go = q('#idGo');
    async function enter(get) {                          // get: asks the server, with the code or with Google
      if (go.disabled) return; busy(go, true); box.classList.add('busy'); const was = me; try {
        if (me && STORE.dirty) await push();
        const r = await get(), save = r.save && g.clean(r.save); if (r.save && !save) throw { text: 'This save could not be read.' };
        me = { id: r.id, secret: r.secret, name: r.name, wins: r.wins, asks: r.asks | 0, free: !!r.free, google: !!r.google }; up = true; g.hold(false); connect(); if (save) g.takeSave(save); else g.saveProgress(); AU.reveal(3); dlg.close(); toast('Welcome back, ' + me.name + '!');
      } catch (x) { me = was; busy(go, false); box.classList.remove('busy'); fail(x); AU.bad(); }
    }
    googleButton(box, token => enter(() => call('google', { token })));
    if (then) g.onClose(then); onDlg('#dClose', () => (back ? back() : dlg.close())); q('#idBack').focus();
    q('#idForm').addEventListener('submit', e => {
      e.preventDefault(); const v = q('#idBack').value.toUpperCase().replace(ABC, ''); if (go.disabled) return; if (v.length !== 22) { fail({ text: 'The code has 22 letters and numbers. This one has ' + v.length + '.' }); AU.bad(); return; }
      const id = v.slice(0, 6), secret = v.slice(6); enter(async () => Object.assign(await call('login', { id, secret }), { id, secret }));
    });
  }
  function askRename() {
    const cost = me.free ? 0 : g.nameGems, short = g.gems() < cost;
    openDlg('Change name', '<form class="win id-form" id="idForm"><h3>Change name</h3><p>' + (me.free ? 'Another player already had the name ' + esc(me.name) + '. Pick a new one, this time it is free.' : 'A new name costs ' + cost + ' Gems. You have ' + g.gems() + '. Your User ID stays the same.') + '</p>' + nameBox(me.name) + '<div class="dlg-foot"><button class="btn primary" type="submit" id="idGo"' + (short ? ' disabled' : '') + '>' + (cost ? g.gemTag(cost) + ' Change name' : 'Change name') + '</button><button class="btn" type="button" id="dClose">Back</button></div></form>');
    onDlg('#dClose', () => g.openMe()); if (short) { q('#idName').disabled = true; q('#idSay').textContent = 'You need ' + (cost - g.gems()) + ' more. Gems come from daily gifts, playing 5 days a week and full collections.'; return; } watchName(); q('#idName').select();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'); if (b.disabled) return; busy(b, true); const id = me.id, was = me.name; let r = null, bad = null;
      try { await push(); paying = true; r = await call('rename', { name: q('#idName').value }); } catch (x) { bad = x; if (paying && (x.code === 'net' || x.code === 'broken')) try { const l = await call('login'); if (l.name !== was) r = { name: l.name, price: cost, rev: l.save ? l.save.rev : 0 }; } catch (_) {} }          // no answer: it may have worked all the same, so look
      paying = false; if (!me || me.id !== id) return; if (r) { me.name = r.name; me.free = false; keep(); g.paid(r.price, r.rev); g.changed(); AU.reveal(2); toast('Hello, ' + me.name + '!'); if (b.isConnected) g.openMe(); } else if (b.isConnected) { busy(b, false); fail(bad); AU.bad(); }
    });
  }
  function askOut() {                                    // the game stays online with the ID, this device starts again empty
    openDlg('Log out', '<div class="win"><h3>Log out?</h3><p>Your game stays saved online. To come back you need your <b>secret code</b>' + (me.google ? ' or your <b>Google account</b>.' : ', so save it first.') + '</p><p class="id-code" id="idCode">' + secretCode() + '</p><p class="id-say" id="idSay" role="status"></p><div class="dlg-foot"><button class="btn" type="button" id="idCopy">Copy code</button>' + waBtn() + '<button class="btn" type="button" id="idOut">Log out</button><button class="btn primary" type="button" id="dClose">Stay</button></div></div>');
    onDlg('#dClose', () => g.openMe()).focus(); onDlg('#idCopy', e => copy(secretCode(), e.currentTarget)); onWa();
    onDlg('#idOut', async e => { const b = e.currentTarget; busy(b, true); try { await push(); } catch (x) { if (b.isConnected) { busy(b, false); fail({ text: 'Your game could not be saved online just now, so you are still logged in. Please try again.' }); AU.bad(); } return; }
      if (!me || !b.isConnected) return; me = null; g.lsSet(KEY, ''); g.lsSet(ASKED, ''); g.startOver(); });
  }
  function askDelete() {
    openDlg('Delete my ID', '<div class="win"><h3>Delete your ID?</h3><p>Your ID, friends, online save and Google connection are deleted for good, and the secret code stops working. Your name is free again, so another player can take it. The game on this device stays.</p><p class="id-say" id="idSay" role="status"></p><div class="dlg-foot"><button class="btn" type="button" id="idDel">Delete for good</button><button class="btn primary" type="button" id="dClose">Keep it</button></div></div>'); onDlg('#dClose', () => g.openMe()).focus();
    onDlg('#idDel', async e => { const b = e.currentTarget; busy(b, true); try { await call('delete'); me = null; g.lsSet(KEY, ''); STORE.cloud = false; STORE.ref = null; STORE.uid = null; g.lsSet(ASKED, g.today()); g.saveProgress(); g.changed(); dlg.close(); toast('Your ID was deleted'); } catch (x) { busy(b, false); fail(x); AU.bad(); } });
  }
  async function welcome(isNew) {                         // a new player makes an ID before the first egg. Everybody else without one is asked at the start, when the server answers
    if (me || dlg.open || navigator.onLine === false || !isNew && g.lsGet(ASKED) === g.today()) return; if (!isNew && !(await ready(4000)) || dlg.open || me) return; askNew(isNew, null, true);
  }

  /* ---------- friends: add somebody by User ID, and they say yes ---------- */
  const ago = s => (s < 600 ? 'Playing now' : s < 5400 ? 'Played ' + Math.round(s / 60) + ' minutes ago' : s < 129600 ? 'Played ' + Math.round(s / 3600) + ' hours ago' : 'Played ' + Math.round(s / 86400) + ' days ago');
  async function friends() {
    openDlg('Friends', '<div class="panel-head"><h3>Friends</h3><button class="btn quiet" type="button" id="dClose">Back</button></div><div class="fr-me"><span>Your User ID <b id="idCode">' + me.id + '</b></span><button class="btn quiet" type="button" id="frCopy">Copy</button></div><form class="fr-add id-name" id="frForm"><label for="frId">Add a friend</label><div><input id="frId" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Their User ID"><button class="btn primary" type="submit" id="frGo">Add</button></div></form><p class="id-say" id="idSay" role="status"></p><div id="frList"><p class="sub">Loading…</p></div>');
    onDlg('#dClose', () => g.openMe()); onDlg('#frCopy', e => copy(me.id, e.currentTarget)); dlg.scrollTop = 0; const box = q('#frList'), say = (t, good) => { const s = q('#idSay'); s.textContent = t; s.className = 'id-say' + (good ? ' fine' : ''); };
    const row = (p, small, btns) => '<li><i>' + p.lv + '</i><span><b>' + esc(p.name) + '</b><small>' + small + '</small></span>' + btns.map(b => '<button class="btn ' + (b[2] || 'quiet') + '" type="button" data-op="' + b[0] + '" data-id="' + p.id + '" aria-label="' + b[1] + ': ' + esc(p.name) + '">' + b[1] + '</button>').join('') + '</li>', part = (t, L) => (L.length ? '<h4>' + t + '</h4><ul class="fr">' + L.join('') + '</ul>' : '');
    const draw = r => { me.asks = r.asks.length; keep(); g.changed(); if (!box.isConnected) return; box.innerHTML = part('Friend requests', r.asks.map(p => row(p, 'User ID ' + p.id, [['accept', 'Accept', 'primary'], ['unfriend', 'No']])))
      + (r.friends.length ? part('Your friends, ' + r.friends.length + ' of ' + r.most, r.friends.map(p => row(p, (p.ago === null ? '' : ago(p.ago) + '. ') + p.wins + (p.wins === 1 ? ' duel win' : ' duel wins'), [['ask', 'Remove']]))) : '<p class="sub">No friends yet. Ask a friend for their User ID, or send them yours.</p>') + part('Waiting for an answer', r.sent.map(p => row(p, 'User ID ' + p.id, [['unfriend', 'Take back']]))); };
    const go = async (b, op, data, done) => { busy(b, true); try { const r = await call(op, data); draw(r); if (box.isConnected) done(r); } catch (x) { if (x.code === 'auth') { dlg.close(); gone(me && me.id); return; } if (box.isConnected) { busy(b, false); fail(x); AU.bad(); } } };
    q('#frForm').addEventListener('submit', e => { e.preventDefault(); const b = q('#frGo'), i = q('#frId'), v = i.value.toUpperCase().replace(ABC, ''); if (b.disabled) return; if (v.length !== 6) { fail({ text: 'A User ID has 6 letters and numbers.' }); return; } go(b, 'befriend', { friend: v }, r => { busy(b, false); i.value = ''; AU.good(); say(r.now ? 'You and ' + r.name + ' are friends now!' : 'Request sent to ' + r.name + '.', true); }); });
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

  return { me: () => me, ref, connect, ready, push, welcome, askNew, askOld, askRename, askDelete, askOut, askGoogle, googleOn, showCode, friends, copy, lobby, esc, call };
};
})();
