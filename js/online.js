/* Online: the player's ID, telling the server what was played, and duels against real players. Friends and chat are in friends.js.
   The server is api/index.py. Without it, or without internet, the game plays on alone and nothing here gets in the way.
   g: everything this needs from game.js, see the call of SUP.makeOnline there. */
(() => { 'use strict';
const KEY = 'supeggs.id', ASKED = 'supeggs.idAsked', NEWKEY = 'supeggs.idKey', ABC = /[^23456789ABCDEFGHJKLMNPQRSTUVWXYZ]/g, GAP = 4000, LAZY = 180000, MOST = 200, KEEP = 'supeggs.keep', BAN = 'supeggs.ban';
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), wait = ms => new Promise(r => setTimeout(r, ms));

SUP.makeOnline = g => {
  const { STORE, openDlg, onDlg, dlg, AU, toast } = g, q = s => dlg.querySelector(s);
  let me = null, up = null, lastPush = 0, lastLook = 0, due = 0, dueT = 0, tries = 0, line = Promise.resolve();            // me: { id, secret, name, wins, asks: friend requests waiting, free: the name was taken, a new one costs nothing }, up: does the server answer
  try { const v = JSON.parse(g.lsGet(KEY)); if (v && typeof v.id === 'string' && typeof v.secret === 'string') me = { id: v.id, secret: v.secret, name: String(v.name || 'Player'), wins: v.wins | 0, asks: v.asks | 0, free: !!v.free, pass: v.pass, boss: !!v.boss }; } catch (_) {}
  const keep = () => g.lsSet(KEY, JSON.stringify(me));
  async function call(op, data, ms) {                    // gives the answer, or throws { code, text }. code 'net' means no connection
    const own = me && op !== 'enter' && op !== 'create' && (!data || !data.id || data.id === me.id), was = own && ban(); if (was && op !== 'login') throw { code: 'ban', text: 'This ID is banned right now.' };          // nothing else is asked until it is over
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms || 9000); let r, b = null;
    try { r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ op }, op === 'login' || op === 'enter' || op === 'got' ? { kit: 3 } : {}, op === 'login' && own && STORE.old ? { old: STORE.old } : {}, me ? { id: me.id, secret: me.secret } : {}, data)), signal: stop.signal, keepalive: op === 'play' || op === 'duel' || op === 'call' }); b = await r.json(); }
    catch (_) { throw { code: 'net', text: 'No connection right now. Please try again.' }; } finally { clearTimeout(t); }
    if (b && b.code === 'ban' && own) { g.lsSet(BAN, JSON.stringify({ id: me.id, until: Date.now() + b.secs * 1000, why: String(b.why || '') })); showBan(); } else if (b && b.ok && was) { g.lsSet(BAN, ''); location.reload(); }          // reload: it was ended early, start fresh
    if (!b || !b.ok) throw { code: (b && b.code) || 'net', text: (b && b.text) || 'No connection right now. Please try again.', ideas: (b && b.ideas) || [] }; return b;
  }
  /* ---------- a ban by Ary or Takku. The server refuses everything, and this screen says until when and why. It ends by itself ---------- */
  let banBox = null, banT = 0;
  function ban() { try { const v = JSON.parse(g.lsGet(BAN)); return v && me && v.id === me.id && v.until > Date.now() ? v : null; } catch (_) { return null; } }
  function banOver() { clearTimeout(banT); if (banBox) { const d = banBox; banBox = null; d.remove(); } }
  function showBan() {
    const b = ban(); if (!b) return; if (!banBox) {
      const d = banBox = document.createElement('dialog'); d.className = 'dlg'; d.id = 'banDlg'; d.setAttribute('aria-labelledby', 'banT'); d.addEventListener('cancel', e => e.preventDefault()); document.body.append(d); const stay = () => { if (banBox === d && !d.open) d.showModal(); }; d.addEventListener('close', () => { stay(); setTimeout(stay, 50); }); new MutationObserver(() => setTimeout(stay, 0)).observe(d, { attributes: true, attributeFilter: ['open'] });
      new MutationObserver((_, o) => { if (banBox !== d) o.disconnect(); else if (dlg.open) { d.remove(); document.body.append(d); d.showModal(); } }).observe(dlg, { attributes: true, attributeFilter: ['open'] });          // it stays on top of whatever the game opens
    }
    banBox.innerHTML = '<div class="dlg-in"><div class="win"><h3 id="banT">You are banned</h3><p>You can play again on <b>' + esc(new Date(b.until).toLocaleString([], { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })) + '</b>.</p>' + (b.why ? '<p>Reason: ' + esc(b.why) + '</p>' : '') + '<p class="sub">Your game is not lost. It waits for you.</p><p class="id-say" id="banSay" role="status"></p><button class="btn" type="button" id="banGo">Check again</button></div></div>';
    banBox.querySelector('#banGo').onclick = look; if (!banBox.open) banBox.showModal(); clearTimeout(banT); banT = setTimeout(function end() { if (ban()) banT = setTimeout(end, Math.min(6e4, ban().until - Date.now() + 500)); else location.reload(); }, Math.min(6e4, b.until - Date.now() + 500));
    async function look() { const say = banBox.querySelector('#banSay'), go = banBox.querySelector('#banGo'), id = me && me.id; go.disabled = true; say.textContent = 'Checking…'; try { await call('login'); } catch (e) { if (e.code === 'auth') { gone(id); return; } const s = banBox && banBox.querySelector('#banSay'); if (s) { s.textContent = e.code === 'ban' ? 'Not yet.' : e.text; banBox.querySelector('#banGo').disabled = false; } } }
  }
  const ready = async ms => { if (up === null) { try { await call('ping', {}, ms || 5000); up = true; } catch (e) { up = e.code === 'net' ? null : false; } } return !!up; };

  /* ---------- the game on the server. The phone tells what was done (STORE.todo in game.js), soon after something important and otherwise now and then, because every write costs the database something. The answer is the real game ---------- */
  function soon(big) {                                   // waits a moment for more to tell together, and longer every time it did not work
    if (!me || !STORE.todo.acts.length) return; const at = tries ? lastPush + Math.min(60000, GAP * 2 ** tries) : big || document.hidden ? Math.max(Date.now() + 1200, lastPush + GAP) : Math.max(lastPush, lastLook) + LAZY; if (due && due <= at) return;
    due = at; clearTimeout(dueT); dueT = setTimeout(() => push().catch(() => {}), Math.max(0, at - Date.now()));
  }
  function push(hand) { const p = line.then(() => tell(hand)); line = p.catch(() => {}); return p; }          // one after the other. Fails when the server did not hear everything
  async function tell(hand) {
    const id = me && me.id, T = STORE.todo; clearTimeout(dueT); due = 0; let busy = 0;
    while (me && me.id === id && STORE.booted && STORE.todo === T && T.acts.length) {
      lastPush = Date.now(); const at = T.at, rev = STORE.rev; try { const r = await call('play', Object.assign({ log: T.log, at, acts: T.acts.slice(0, MOST) }, hand ? { hand } : {})); if (!me || me.id !== id || STORE.todo !== T) return; tries = 0; STORE.failed = false; g.setClock(r.now); g.remote(r.save, STORE.rev === rev); if (T.at === at) throw { code: 'broken', text: 'Something went wrong. Please try again.' }; }
      catch (e) { if (!me || me.id !== id) return; if (e.code === 'auth') { gone(id); return; } if (e.code === 'busy' && busy++ < 4) { await wait(500); continue; } tries = Math.min(tries + 1, 6); STORE.failed = e.code !== 'busy'; g.renderSaveNote(); soon(); throw e; }
    }
  }
  async function look() {                                // how does the game stand on the server, and is there a present?
    lastLook = Date.now(); const id = me.id, rev = STORE.rev; let r; try { r = await call('login'); } catch (e) { if (e.code === 'auth') gone(id); throw e; } if (!me || me.id !== id) return;
    up = true; STORE.failed = false; Object.assign(me, { name: r.name, wins: r.wins, asks: r.asks | 0, free: !!r.free, pass: !!r.pass, boss: !!r.boss }); keep(); g.changed(); g.setClock(r.now); g.remote(r.save, STORE.rev === rev); gotBox(r.gifts); soon(true);
  }
  function told(mark) { if (!me || !STORE.booted) return; if (mark === 'S') push(true).catch(() => {}); else look().catch(() => {}); }          // another phone with this ID: S, it just logged in and wants to know everything. T, something is new
  function gone(id) { if (!me || me.id !== id) return; me = null; banOver(); g.lsSet(BAN, ''); bell.drop(); g.lsSet(KEY, ''); g.alone(); g.changed(); toast('This device is no longer logged in to your ID'); }      // the ID was deleted, or got a new password on another device
  function connect() { STORE.uid = me.id; tries = 0; keep(); g.changed(); }          // the game of this ID comes right after it, see takeSave
  document.addEventListener('visibilitychange', () => {
    if (!me || !STORE.booted) return; if (document.hidden) push().catch(() => {}); else if (Date.now() - lastLook > 120000) look().catch(() => {}); else soon(true);
  });
  window.addEventListener('online', () => { tries = 0; due = 0; soon(true); });

  /* ---------- presents: from Ary and Takku through the admin panel, and gifts from friends ---------- */
  let box = null, boxT = 0;
  function gotBox(list) { if (Array.isArray(list) && list.length && me && !(box && box.id === me.id)) { box = { id: me.id, list: list.filter(p => p && typeof p.id === 'string') }; openBox(); } }
  async function openBox() {                             // waits for a quiet moment: no egg half open, no window in the way
    clearTimeout(boxT); const b = box; if (!b) return; if (!me || me.id !== b.id) { box = null; return; } if (b.asked || !g.mayGive()) { boxT = setTimeout(openBox, 2500); return; }
    let list = b.list.filter(p => !g.has(p.id)); if (!b.here) { b.asked = true; try { if (list.length) { await push(); const r = await call('got', { ids: list.map(p => p.id).slice(0, 60) }); g.remote(r.save); list = list.filter(p => (r.got || []).includes(p.id)); } b.here = list; } catch (_) { if (box === b) box = null; return; } b.asked = false; }          // the server puts them into the game. When that fails they come again
    if (box !== b) return; list = b.here; if (list.length && !g.mayGive()) { boxT = setTimeout(openBox, 1000); return; } box = null; if (!list.length) return; g.afterChange(); AU.reveal(3);
    openDlg('A present for you', '<div class="win"><div class="wobble on-egg">' + g.egg + '</div><h3>' + (list.length > 1 ? list.length + ' presents' : 'A present') + ' for you!</h3>' + list.map(p => {
      const eggs = g.rars.filter(r => p.eggs && p.eggs[r.id] > 0).map(r => '<span class="gf-it"><i>' + g.eggSvg(r.id) + '</i>' + (p.eggs[r.id] | 0) + ' ' + r.name + (p.eggs[r.id] > 1 ? ' eggs' : ' egg') + '</span>');
      return '<div class="gf">' + (p.kaudi > 0 ? ['<span class="gf-it">' + (p.kaudi | 0).toLocaleString('en') + ' Kaudi</span>'] : []).concat(p.gems > 0 ? '<span class="gf-it">' + (p.gems | 0) + (p.gems > 1 ? ' Gems' : ' Gem') + '</span>' : [], eggs).join('') + '' + g.moved(p) + '<p>' + (p.note ? esc(p.note) + '<br>' : '') + '<small>From ' + esc(p.by || 'Takku & Ary') + '</small></p></div>'; }).join('')
      + (list.some(p => p.eggs && Object.keys(p.eggs).length) ? '<p>Your eggs are waiting in your bag.</p>' : '') + '<button class="btn primary" type="button" id="dClose">Thank you!</button></div>'); onDlg('#dClose', () => dlg.close()).focus();
  }
  async function sendGift(p, t) {                        // t: { gid, what, it, n, note }. The server takes it out of the game and says how it stands then
    const id = me.id; let r = null, bad = null; await push();
    for (let i = 0; i < 3 && !r; i++) { try { r = await call('gift', Object.assign({ friend: p.id }, t)); } catch (x) { bad = x; if (!['net', 'broken', 'busy'].includes(x.code)) break; await wait(900); } }          // no answer: asking again with the same gid sends nothing twice
    if (!r) throw bad; if (me && me.id === id) { g.remote(r.save); g.afterChange(); }
  }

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
    openDlg('Create your ID', '<form class="win id-form" id="idForm"><h3>' + (first ? 'Welcome to SupEggs!' : 'Create your ID') + '</h3><p>' + (first ? 'Create your ID to start. Nobody else can have the same name.' : (g.progress() ? 'Your ID starts a new game, kept safe by our server. The game on this device ends.' : 'Your game is then kept safe by our server, and you can add friends and duel them.')) + '</p>' + nameBox('') + passBox('Password', 'new-password', PASS) + '<button class="btn primary" type="submit" id="idGo">Create my ID</button><div class="dlg-foot"><button class="btn quiet" type="button" id="idOld">I already have an ID</button>' + (must ? '<button class="btn quiet" type="button" id="idLater" hidden>Play without ID for now</button>' : '<button class="btn quiet" type="button" id="dClose">Later</button>') + '</div></form>');
    g.hold(!!must); g.onClose(then); onDlg('#dClose', () => dlg.close()); onDlg('#idLater', () => dlg.close()); onDlg('#idOld', () => askOld(then, must ? () => askNew(first, then, must) : null)); watchName(); seePass(); q('#idName').focus();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'); if (b.disabled) return; busy(b, true); calm(); AU.unlock();
      try { const r = await call('create', { name: q('#idName').value, password: q('#idPass').value, key: newKey() }); if (!g.whole(r.save)) throw { text: 'Something went wrong. Please try again.' }; g.lsSet(NEWKEY, ''); me = { id: r.id, secret: r.secret, name: r.name, wins: 0, asks: 0, free: false, pass: !!r.pass }; up = true; g.hold(false); connect(); g.setClock(r.now); g.takeSave(r.save); AU.reveal(3); if (b.isConnected) dlg.close(); toast('Hello, ' + me.name + '!'); } catch (x) { busy(b, false); fail(x); AU.bad(); }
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
        if (me) await push();
        const r = old ? Object.assign(await call('login', old), old) : await call('enter', { name, password }, 15000), save = r.save; if (!g.whole(save)) throw { text: 'This game could not be read. Please try again.' };
        me = { id: r.id, secret: r.secret, name: r.name, wins: r.wins, asks: r.asks | 0, free: !!r.free, pass: !!r.pass, boss: !!r.boss }; up = true; g.hold(false); connect(); g.setClock(r.now); g.takeSave(save); gotBox(r.gifts); AU.reveal(3); dlg.close(); toast('Welcome back, ' + me.name + '!'); if (!me.pass) askPass(() => dlg.close());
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
      e.preventDefault(); const b = q('#idGo'); if (b.disabled) return; busy(b, true); const id = me.id, was = me.name; let r = null, bad = null, asked = false;
      try { await push(); asked = true; r = await call('rename', { name: q('#idName').value }); } catch (x) { bad = x; if (asked && (x.code === 'net' || x.code === 'broken')) try { const l = await call('login'); if (l.name !== was) r = l; } catch (_) {} }          // no answer: it may have worked all the same, so look
      if (!me || me.id !== id) return; if (r) { me.name = r.name; me.free = false; keep(); if (r.save) g.remote(r.save); g.afterChange(); g.changed(); AU.reveal(2); toast('Hello, ' + me.name + '!'); if (b.isConnected) g.openMe(); } else if (b.isConnected) { busy(b, false); fail(bad); AU.bad(); }
    });
  }
  function askOut() {                                    // the game stays online with the ID, this device starts again empty
    if (me.pass !== true) { askPass(() => (me && me.pass ? askOut() : g.openMe())); const p = q('#idForm p'); if (p) p.innerHTML = 'Before you log out, choose a password. You come back with your ID name <b>' + esc(me.name) + '</b> and this password.'; return; }
    openDlg('Log out', '<div class="win"><h3>Log out?</h3><p>Your game stays saved online. You come back with your ID name <b>' + esc(me.name) + '</b> and your password.</p><p class="id-say" id="idSay" role="status">Not sure about your password? Change it before you log out.</p><div class="dlg-foot"><button class="btn" type="button" id="idOut">Log out</button><button class="btn" type="button" id="idNewPass">Change password</button><button class="btn primary" type="button" id="dClose">Stay</button></div></div>');
    onDlg('#dClose', () => g.openMe()).focus(); onDlg('#idNewPass', () => askPass(askOut));
    onDlg('#idOut', async e => { const b = e.currentTarget; busy(b, true); try { await push(); } catch (x) { if (b.isConnected) { busy(b, false); fail({ text: 'Your game could not be saved online just now, so you are still logged in. Please try again.' }); AU.bad(); } return; }
      if (!me || !b.isConnected) return; if (bell.state() === 'on') await call('tune', { off: true }, 4000).catch(() => {}); await bell.drop(); if (!me) return; me = null; g.lsSet(KEY, ''); g.lsSet(ASKED, ''); g.startOver(); });
  }
  function askDelete() {
    openDlg('Delete my ID', '<div class="win"><h3>Delete your ID?</h3><p>Your ID, password, friends and game are deleted for good. Your name is free again, so another player can take it. You can play on here without an ID, but a new ID starts a new game.</p><p class="id-say" id="idSay" role="status"></p><div class="dlg-foot"><button class="btn" type="button" id="idDel">Delete for good</button><button class="btn primary" type="button" id="dClose">Keep it</button></div></div>'); onDlg('#dClose', () => g.openMe()).focus();
    onDlg('#idDel', async e => { const b = e.currentTarget; busy(b, true); try { await call('delete'); me = null; bell.drop(); g.lsSet(KEY, ''); g.alone(); g.lsSet(ASKED, g.today()); g.changed(); dlg.close(); toast('Your ID was deleted'); } catch (x) { busy(b, false); fail(x); AU.bad(); } });
  }
  async function welcome(isNew) {                         // a new player makes an ID before the first egg. Everybody else without one is asked at the start, when the server answers
    if (me) { if (me.pass === false && !dlg.open && navigator.onLine !== false && g.lsGet(ASKED) !== g.today()) { g.lsSet(ASKED, g.today()); askPass(() => dlg.close()); } return; }          // an ID from before there were passwords
    if (me || dlg.open || navigator.onLine === false || !isNew && g.lsGet(ASKED) === g.today()) return; if (!isNew && !(await ready(4000)) || dlg.open || me) return; const must = isNew || !g.progress(); if (!must) g.lsSet(ASKED, g.today()); askNew(isNew, null, must);          // a game without an ID ends with a new ID, so nobody is made to give it up
  }

  /* ---------- may the game stay on this phone? ---------- */
  async function askKeep() {                             // the browser may clear a save when space is low, unless the player asks it not to. "Not now" is respected for a week
    const s = navigator.storage, said = g.lsGet(KEEP); if (!s || !s.persist || said === 'yes' || said && Date.now() - said < 7 * 864e5) return; if (!g.free() || !g.progress()) { setTimeout(askKeep, 4000); return; }          // waits for its turn
    try { if (await s.persisted()) return; } catch (_) { return; } if (!g.free()) { setTimeout(askKeep, 4000); return; }
    openDlg('Keep your game on this phone', '<div class="win"><div class="wobble on-egg">' + g.egg + '</div><h3>Keep your game on this phone?</h3><p>SupEggs saves your eggs, characters and coins in this phone\'s storage. Allow it to stay there, so the phone does not clear it when space is low.</p><p class="sub">It uses very little space. The game cannot see your photos or files.' + (me ? ' With your ID your game is also kept safe by our server.' : '') + '</p><button class="btn primary" type="button" id="kpYes">Allow</button><button class="btn quiet" type="button" id="dClose">Not now</button></div>');
    g.lsSet(KEEP, String(Date.now())); onDlg('#dClose', () => dlg.close());
    onDlg('#kpYes', async e => { busy(e.currentTarget, true); let ok = false; try { ok = await s.persist(); } catch (_) {} if (ok) g.lsSet(KEEP, 'yes'); dlg.close(); toast(ok ? 'Your game stays on this phone' : 'Saved. This browser decides by itself how long. Adding SupEggs to your home screen helps.'); });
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

  /* ---------- a duel with a friend, without typing a code ---------- */
  function invite(p) {
    g.pickFor(async team => {
      let room = ''; const n = waiting('Waiting for ' + esc(p.name), '<div class="wobble on-egg">' + g.egg + '</div><p id="onTxt">' + (p.on ? 'Your friend gets the invitation in a few seconds.' : 'Your friend gets a notification. The invitation stands for 5 minutes.') + '</p>', () => room), t0 = Date.now();
      try { await push(); const r = await call('invite', { friend: p.id, team: g.ids(team), lv: g.level() }); if (r.duel) { if (n === turn) begin(r.duel, team); else call('duel', { duel: r.duel, quit: true }).catch(() => {}); return; } room = r.room; } catch (x) { if (n === turn) { turn++; g.setStop(null); fail(x); AU.bad(); } return; }
      if (n !== turn) { call('leave', { room }).catch(() => {}); return; }
      poll(n, 2500, async () => { const r = await call('wait', { room }); if (r.no) throw { code: 'no', text: p.name + ' cannot play right now.' }; if (r.duel) return r; if (Date.now() - t0 > 300000) throw { code: 'no', text: p.name + ' did not answer. Try again later.' }; if (p.on && Date.now() - t0 > 45000 && q('#onTxt')) q('#onTxt').textContent = p.name + ' has not answered yet and may be in the middle of a game.'; return r; }, d => begin(d, team));
    });
  }
  function accept(d) {                                   // d: the invitation { id, name, room }
    g.pickFor(async team => {
      const n = waiting('Starting the duel', '<div class="wobble on-egg">' + g.egg + '</div><p>Against ' + esc(d.name) + '</p>', () => '');
      try { await push(); const r = await call('join', { team: g.ids(team), lv: g.level(), room: d.room }); if (n === turn && dlg.open) begin(r.duel, team); else call('duel', { duel: r.duel, quit: true }).catch(() => {}); } catch (x) { if (n === turn) { turn++; g.setStop(null); fail(x.code === 'room' ? { text: d.name + ' is not waiting any more.' } : x); AU.bad(); } }
    });
  }

  /* ---------- the duel itself. Both sides ask the server what happened, and the fights are drawn by duel.js ---------- */
  async function begin(duel, team) {
    const n = ++turn; g.setStop(null); let view; for (let i = 0; !view; i++) { try { view = await call('duel', { duel }); } catch (e) { if (n !== turn) return; if (i > 4 || e.code !== 'net') { fail(e); return; } await wait(700); } } if (n !== turn) return;
    if (!dlg.open) { call('duel', { duel, quit: true }).catch(() => {}); return; }
    let over = view.over, kick = null; const net = { duel, view, name: view.name, pid: view.pid, lv: view.lv, onView: null, onLost: null, play: (card, cheer) => { choice = { card, cheer, round: net.view.rounds.length }; if (kick) kick(); } }; let choice = null;
    g.netDuel(net, team, () => { if (turn === n) turn++; if (!over) call('duel', { duel, quit: true }).catch(() => {}); });
    AU.reveal(2); let bad = 0;
    while (n === turn && !over) {
      await Promise.race([wait(net.view.chosen || choice ? 1200 : net.view.ready ? 2500 : 3000), new Promise(r => { kick = r; })]); kick = null; if (n !== turn) return;
      const c = choice; try { const v = await call('duel', c ? Object.assign({ duel }, c) : { duel }, 6000); if (n !== turn) return; if (choice === c) choice = null; bad = 0; net.view = v; over = v.over; if (net.onView) net.onView(v); }
      catch (e) { if (n !== turn) return; if (e.code === 'gone' || e.code === 'auth' || ++bad > 14) { over = true; if (net.onLost) net.onLost(); return; } if (e.code !== 'net' && e.code !== 'broken') choice = null; }
    }
  }

  const bell = SUP.makeBell(g, { me: () => me, call }), pals = SUP.makeFriends(g, { bell, me: () => me, call, gone, fail, busy, keep, esc, invite, accept, askNew, ready, told, sendGift });
  showBan();
  return { me: () => me, pals, ready, push, soon, look, told, welcome, askKeep, askNew, askOld, askRename, askDelete, askOut, askPass, copy, lobby, esc, call };
};
})();
