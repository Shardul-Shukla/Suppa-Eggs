/* Online: the player's ID, telling the server what was played, and duels against real players. Friends and chat are in friends.js.
   The server is api/index.py. Without it, or without internet, the game plays on alone and nothing here gets in the way.
   g: everything this needs from game.js, see the call of SUP.makeOnline there. */
(() => { 'use strict';
const KEY = 'supeggs.id', ASKED = 'supeggs.idAsked', NEWKEY = 'supeggs.idKey', ABC = /[^23456789ABCDEFGHJKLMNPQRSTUVWXYZ]/g, GAP = 4000, SOON = 20000, REST = 120000, LAZY = 300000, LOOK = 600000, MOST = 200, KEEP = 'supeggs.keep', BAN = 'supeggs.ban', OUT = 'supeggs.out', AGE = 'supeggs.age', GROWN = 13;          // OUT: the ID that logged out on this phone last. A second window may hear of it late and save its game once more, and that is for nobody else. With a time behind it: it tries to. AGE: 'ok', or until when somebody is too young for an ID. The age never leaves this phone
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), wait = ms => new Promise(r => setTimeout(r, ms));
const RULES = '<ol class="rules">' + ['<b>Be kind.</b> No insults, no threats, no bullying.', '<b>Keep private things private.</b> No full name, address, school, phone number or password.', '<b>Nothing sexual, violent or hateful.</b> Also not in names, notes and calls.', '<b>No ads, no selling, no cheating.</b>', '<b>Somebody breaks the rules?</b> Tap Report. Ary and Takku look at it, and may ban or remove the player.'].map(t => '<li>' + t + '</li>').join('') + '</ol>';          // the same five as in privacy.html

SUP.makeOnline = g => {
  const { STORE, openDlg, onDlg, dlg, AU, toast } = g, q = s => dlg.querySelector(s);
  let me = null, up = null, lastPush = 0, lastLook = 0, looking = false, due = 0, dueT = 0, tries = 0, shut = false, line = Promise.resolve();            // me: { id, secret, name, wins, asks: friend requests waiting, free: a new name costs nothing, because another player had this one first or, with lost, because Ary or Takku took it away, rules: said yes to our rules, reports: how many wait in the admin panel }, up: does the server answer, shut: it takes a break, so asking again soon is no use
  const loggedIn = () => { try { const v = JSON.parse(g.lsGet(KEY)); return v && typeof v.id === 'string' && typeof v.secret === 'string' ? v : null; } catch (_) { return null; } };          // who is logged in on this phone
  { const v = loggedIn(); if (v) me = { id: v.id, secret: v.secret, name: String(v.name || 'Player'), wins: v.wins | 0, asks: v.asks | 0, free: !!v.free, lost: !!v.lost, rules: !!v.rules, pass: v.pass, boss: !!v.boss, reports: v.reports | 0 }; }
  const keep = () => { if (!g.lsSet(KEY, JSON.stringify(me))) STORE.lsOk = false; };
  async function call(op, data, ms) {                    // gives the answer, or throws { code, text }. code 'net' means no connection, 'late' that this device has another ID or none by now, so the answer is for nobody
    const who = me, own = who && op !== 'enter' && op !== 'create' && (!data || !data.id || data.id === who.id), was = own && ban(); if (was && op !== 'login') throw { code: 'ban', text: 'This ID is banned right now.' };          // nothing else is asked until it is over
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms || 9000); let r, b = null;
    try { r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ op }, op === 'login' || op === 'enter' || op === 'got' ? { kit: 3 } : {}, op === 'login' && own ? Object.assign({ name: me.name }, STORE.old ? { old: STORE.old } : {}) : {}, me ? { id: me.id, secret: me.secret } : {}, data)), signal: stop.signal, keepalive: ['play', 'duel', 'call', 'again', 'out', 'leave'].includes(op) || !!(data && data.off) }); b = await r.json(); }          // keepalive: arrives even when the game is closed in this moment
    catch (_) { b = null; } finally { clearTimeout(t); }
    if (own && (me !== who || follow())) throw { code: 'late', text: 'Please try again.' };          // also without an answer: then this window has broken it off itself, because it starts again
    if (b && b.code === 'ban' && own) { g.lsSet(BAN, JSON.stringify({ id: me.id, until: Date.now() + b.secs * 1000, why: String(b.why || '') })); showBan(); } else if (b && b.ok && was) { g.lsSet(BAN, ''); location.reload(); }          // reload: it was ended early, start fresh
    if (b && b.code === 'rules' && own) { me.rules = false; keep(); }
    if (!b || !b.ok) throw { code: (b && b.code) || 'net', text: (b && b.text) || 'No connection right now. Please try again.', ideas: (b && b.ideas) || [] }; return b;
  }
  async function patient(op, data) {                      // for everything with a password. The server works on a few of them at once, and when a crowd comes in it says busy. Then this phone asks again by itself, as long as the form it was typed into is still open and the ID is still the same
    const f = q('#idForm'), who = me, left = () => !f.isConnected || me !== who;
    for (let i = 0; ; i++) try { return await call(op, data, 20000); } catch (e) { if (e.code !== 'busy' || i > 2 || left()) throw e; const s = q('#idSay') || q('#passSay'); if (s) { s.textContent = 'Many players are coming in right now. One moment…'; s.className = 'id-say'; } await wait(1000 + Math.random() * 2000); if (left()) throw e; }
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
  const ready = async ms => { if (up === null) { try { await call('ping', {}, ms || 5000); up = true; } catch (e) { if (up === null && e.code !== 'net' && e.code !== 'late') up = false; } } return !!up; };

  /* ---------- the game on the server. The phone tells what was done (the lists in game.js), soon after something important and otherwise now and then, because every write costs the database something. The answer is the real game ---------- */
  function soon(big, now) {                              // waits a moment for more to tell together, and longer every time it did not work. Nothing can get lost meanwhile: it is kept on this phone, and told at once when the game is left, before a duel or a gift, and when another phone asks for it
    if (!me || !g.untold()) return; const at = tries ? lastPush + (shut ? LOOK : Math.min(60000, GAP * 2 ** tries)) : document.hidden || now ? Date.now() + 500 : big ? Math.max(Date.now() + SOON, lastPush + REST) : Math.max(lastPush, lastLook) + LAZY; if (due && due <= at) return;
    due = at; clearTimeout(dueT); dueT = setTimeout(() => push().catch(() => {}), Math.max(0, at - Date.now()));
  }
  function push(hand) { const p = line.then(() => tell(hand)); line = p.catch(() => {}); return p; }          // one after the other. Fails when the server did not hear everything
  async function tell(hand) {
    const id = me && me.id, M = STORE.more, slept = due && Date.now() - due > 5000; clearTimeout(dueT); due = 0; let busy = 0; if (slept) await wait(1000);          // M: as long as this is the same, it is still the same game. slept: this should have been told long ago, so the window was asleep, and first it has to hear what other windows have done and told since
    while (me && me.id === id && STORE.booted && STORE.more === M) {
      const x = g.nextUp(MOST); if (!x) return; lastPush = Date.now(); const rev = STORE.rev; try { const r = await call('play', Object.assign({ log: x.log, at: x.at, acts: x.acts }, hand ? { hand } : {})); if (!me || me.id !== id || STORE.more !== M) return; tries = 0; STORE.failed = false; g.setClock(r.now); g.remote(r.save, STORE.rev === rev); if (x.T.at === x.at) throw { code: 'broken', text: 'Something went wrong. Please try again.' }; }
      catch (e) { if (!me || me.id !== id) return; if (e.code === 'auth') { gone(id); return; } if (e.code === 'busy' && busy++ < 4) { await wait(500); continue; } tries = Math.min(tries + 1, 6); shut = e.code === 'full'; STORE.failed = e.code !== 'busy'; g.renderSaveNote(); soon(); throw e; }
    }
  }
  async function look(all) {                             // how does the game stand on the server, and is there a present? all: also what is new from friends, so the first beat need not ask again
    lastLook = Date.now(); looking = !!all; const id = me.id, rev = STORE.rev; let r; try { r = await call('login', all ? { beat: true } : {}); } catch (e) { if (e.code === 'auth') gone(id); throw e; } finally { looking = false; } if (!me || me.id !== id) return;
    if (mark()[0] === id && !leaving(id)) g.lsSet(OUT, ''); up = true; STORE.failed = false; const took = r.lost && !me.lost; Object.assign(me, about(r)); keep(); g.changed(); if (took) sorry(); g.setClock(r.now); g.remote(r.save, STORE.rev === rev); gotBox(r.gifts); if (r.beat) pals.had(r.beat); soon(true);
  }
  const about = r => ({ name: r.name, wins: r.wins | 0, asks: r.asks | 0, free: !!r.free, lost: !!r.lost, rules: !!r.rules, pass: !!r.pass, boss: !!r.boss, reports: r.reports | 0 });
  const sorry = () => toast('Your ID name broke our rules, so it was taken away.', 'New name', askRename);
  function told(mark) { if (!me || !STORE.booted) return; if (mark === 'S') push(true).catch(() => {}); else look().catch(() => {}); }          // another phone with this ID: S, it just logged in and wants to know everything. T, something is new
  const drop = () => { pals.forget(); return bell.drop(); };          // this device has nothing to do with that ID any more: no notifications, and the names of friends go too
  const otherLogin = () => { const v = loggedIn(); return STORE.lsOk && (!!v || g.lsGet(KEY) === '') && (v ? v.secret : '') !== (me ? me.secret : ''); };          // did another tab of this page log in or out? Then this one saves nothing any more, see saveProgress in game.js. When the storage was cleared, or what is in it cannot be read, nobody did
  const follow = () => { const o = otherLogin(); if (o) location.reload(); return o; };          // it starts again with what is on this phone now
  const left = id => !!id && g.lsGet(OUT) === id, mark = () => (g.lsGet(OUT) || '').split(' '), leaving = id => mark()[0] === id && Math.abs(Date.now() - mark()[1]) < 20000;          // left: has this ID logged out here last? leaving: is another window about to do that in this very moment?
  window.addEventListener('storage', e => { if (e.key === KEY) follow(); });
  function gone(id) {                                    // the ID was deleted, or got a new password on another device, or it has logged out here. Whoever wanted to log out finds the phone empty after it, except when it knows of something the server has not heard
    if (!me || me.id !== id || follow()) return; g.catchUp(); banOver(); g.lsSet(BAN, ''); if (mark()[0] === id && !g.untold()) { empty(id); return; }          // catchUp: the real game, with all that other windows have left on this phone, also in the middle of watching the tutorial again
    me = null; drop(); g.lsSet(KEY, ''); g.alone(); g.changed(); if (dlg.open && q('#meOut, #idOut')) g.openMe(); toast('This device is no longer logged in to your ID');
  }
  async function empty(id) { me = null; g.lsSet(OUT, id); g.lsSet(KEY, ''); g.startOver(); g.lsSet(ASKED, ''); if (old()) g.lsSet(AGE, ''); await drop(); location.reload(); }          // logged out: this device starts again with nothing. Whoever comes next is asked for their own age
  function connect() { STORE.uid = me.id; tries = 0; lastLook = Date.now(); keep(); g.lsSet(OUT, ''); g.changed(); }          // the game of this ID comes right after it, see takeSave
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && follow()) return;          // it slept while another window logged in or out
    if (!me || !STORE.booted) return; if (document.hidden) push().catch(() => {}); else if (Date.now() - lastLook > LOOK) look(true).catch(() => {}); else soon(true);
  });
  window.addEventListener('online', () => { tries = 0; due = 0; soon(true, true); });

  /* ---------- presents: from Ary and Takku through the admin panel, and gifts from friends ---------- */
  let box = null, boxT = 0;
  function gotBox(list) { if (Array.isArray(list) && list.length && me && !(box && box.id === me.id)) { box = { id: me.id, list: list.filter(p => p && typeof p.id === 'string') }; openBox(); } }
  async function openBox() {                             // waits for a quiet moment: no egg half open, no window in the way
    clearTimeout(boxT); const b = box; if (!b) return; if (!me || me.id !== b.id) { box = null; return; } if (b.asked || !g.mayGive()) { boxT = setTimeout(openBox, 2500); return; }
    let list = b.list.filter(p => !g.has(p.id)); if (!b.here) { b.asked = true; try { if (list.length) { await push(); if (!me || me.id !== b.id) throw { code: 'late' }; const r = await call('got', { ids: list.map(p => p.id).slice(0, 60) }); g.remote(r.save); list = list.filter(p => (r.got || []).includes(p.id)); } b.here = list; } catch (_) { if (box === b) box = null; return; } b.asked = false; }          // the server puts them into the game. When that fails they come again
    if (box !== b) return; list = b.here; if (list.length && !g.mayGive()) { boxT = setTimeout(openBox, 1000); return; } box = null; if (!list.length) return; g.afterChange(); AU.reveal(3);
    openDlg('A present for you', '<div class="win"><div class="wobble on-egg">' + g.egg + '</div><h3>' + (list.length > 1 ? list.length + ' presents' : 'A present') + ' for you!</h3>' + list.map(p => {
      const eggs = g.rars.filter(r => p.eggs && p.eggs[r.id] > 0).map(r => '<span class="gf-it"><i>' + g.eggSvg(r.id) + '</i>' + (p.eggs[r.id] | 0) + ' ' + r.name + (p.eggs[r.id] > 1 ? ' eggs' : ' egg') + '</span>');
      return '<div class="gf">' + (p.kaudi > 0 ? ['<span class="gf-it">' + (p.kaudi | 0).toLocaleString('en') + ' Kaudi</span>'] : []).concat(p.gems > 0 ? '<span class="gf-it">' + (p.gems | 0) + (p.gems > 1 ? ' Gems' : ' Gem') + '</span>' : [], eggs).join('') + '' + g.moved(p) + '<p>' + (p.note ? esc(p.note) + '<br>' : '') + '<small>From ' + esc(p.by || 'Takku & Ary') + '</small></p></div>'; }).join('')
      + (list.some(p => p.eggs && Object.keys(p.eggs).length) ? '<p>Your eggs are waiting in your bag.</p>' : '') + '<button class="btn primary" type="button" id="dClose">Thank you!</button></div>'); onDlg('#dClose', () => dlg.close()).focus();
  }
  async function sendGift(p, t) {                        // t: { gid, what, it, n, note }. The server takes it out of the game and says how it stands then
    const { id, secret } = me; let r = null, bad = null; await push();
    for (let i = 0; i < 3 && !r; i++) { try { r = await call('gift', Object.assign({ id, secret, friend: p.id }, t)); } catch (x) { bad = x; if (!['net', 'broken', 'busy'].includes(x.code)) break; await wait(900); } }          // no answer: asking again with the same gid sends nothing twice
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
  const young = () => +g.lsGet(AGE) > Date.now(), old = () => g.lsGet(AGE) === 'ok', ageBox = '<label class="id-name" for="idAge">How old are you?<input id="idAge" type="text" inputmode="numeric" maxlength="3" autocomplete="off"></label><p class="id-say" id="idSay" role="status">Your answer stays on this phone.</p>';
  function readAge() {                                   // true: old enough, false: too young, null: this is no age. Whoever is too young is not asked again before the birthday
    const v = q('#idAge').value.trim(), n = /^\d{1,3}$/.test(v) ? +v : 0; if (n < 4 || n > 120) { fail({ text: 'Please type your age as a number.' }); AU.bad(); q('#idAge').focus(); return null; }
    g.lsSet(AGE, n < GROWN ? String(Date.now() + (GROWN - n) * 366 * 864e5) : 'ok'); return n >= GROWN;
  }
  function tooYoung(first) {                             // the whole game works without an ID, only what goes to other players does not
    g.hold(false); openDlg('Have fun', '<div class="win"><div class="wobble on-egg">' + g.egg + '</div><h3>' + (first ? 'Have fun!' : 'Not yet') + '</h3><p>' + (first ? 'You can start right away. Your game is saved on this phone.' : me ? 'Friends, chat and calls are for older players. Your ID and your game stay as they are.' : 'An ID and friends are for older players. You can play everything else, and your game is saved on this phone.') + '</p><button class="btn primary" type="button" id="dClose">' + (first ? 'Start' : 'Okay') + '</button></div>');
    g.onClose(null); onDlg('#dClose', () => dlg.close()).focus();
  }
  function askAge(first, then, must) {
    openDlg('Your age', '<form class="win id-form" id="idForm">' + (first ? '<div class="on-egg">' + g.egg + '</div><h3>Welcome to SuppaEggs!</h3>' : '<h3>One question first</h3>') + ageBox + '<button class="btn primary" type="submit" id="idGo">Next</button><div class="dlg-foot"><button class="btn quiet" type="button" id="idOld">I already have an ID</button>' + (must ? '' : '<button class="btn quiet" type="button" id="dClose">Later</button>') + '</div></form>');
    g.hold(!!must); g.onClose(then); onDlg('#dClose', () => dlg.close()); onDlg('#idOld', () => askOld(then, must ? () => askAge(first, then, must) : null)); q('#idAge').focus();
    q('#idForm').addEventListener('submit', e => { e.preventDefault(); AU.unlock(); const ok = readAge(); if (ok) askNew(false, then, must); else if (ok === false) tooYoung(first); });
  }
  function agree(next) {                                 // friends, chat and calls have rules. An ID from before there were any says yes to them here, once
    if (young()) { tooYoung(); return; } const ask = !old();
    openDlg('Our rules', '<form class="win id-form" id="idForm"><h3>Our rules</h3><p>Friends, chat and calls have a few rules now.</p>' + RULES + (ask ? ageBox : '<p class="id-say" id="idSay" role="status"></p>') + '<div class="dlg-foot"><button class="btn primary" type="submit" id="idGo">I agree</button><button class="btn" type="button" id="dClose">Not now</button></div></form>'); onDlg('#dClose', () => dlg.close()).focus(); dlg.scrollTop = 0;
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'), id = me && me.id; if (b.disabled || !id) return; if (ask && !old()) { const ok = readAge(); if (ok === false) tooYoung(); if (!ok) return; } busy(b, true);
      try { await call('agree'); if (!me || me.id !== id) return; me.rules = true; keep(); AU.good(); if (b.isConnected) next(); } catch (x) { if (x.code === 'auth') { if (b.isConnected) dlg.close(); gone(id); return; } if (!b.isConnected) return; busy(b, false); fail(x); AU.bad(); }
    });
  }
  function askRules() { openDlg('Our rules', '<div class="panel-head"><h3>Our rules</h3><button class="btn quiet" type="button" id="dClose">Back</button></div>' + RULES); onDlg('#dClose', () => g.openMe()).focus(); }
  function askNew(first, then, must) {                   // must: the very first visit. It only closes with an ID, or when the server cannot be reached
    if (young()) { tooYoung(); return; } if (!old()) { askAge(first, then, must); return; }
    openDlg('Create your ID', '<form class="win id-form" id="idForm"><h3>' + (first ? 'Welcome to SuppaEggs!' : 'Create your ID') + '</h3><p>' + (first ? 'Create your ID to start. Nobody else can have the same name.' : (g.progress() ? 'Your ID starts a new game, kept safe by our server. The game on this device ends.' : 'Your game is then kept safe by our server, and you can add friends and duel them.')) + '</p>' + nameBox('') + passBox('Password', 'new-password', PASS) + '<details class="rules-in"><summary>Our rules</summary>' + RULES + '</details><p class="sub">With <b>Create my ID</b> you say yes to our rules and to the <a href="privacy.html" target="_blank" rel="noopener">privacy page</a>.</p><button class="btn primary" type="submit" id="idGo">Create my ID</button><div class="dlg-foot"><button class="btn quiet" type="button" id="idOld">I already have an ID</button>' + (must ? '<button class="btn quiet" type="button" id="idLater" hidden>Play without ID for now</button>' : '<button class="btn quiet" type="button" id="dClose">Later</button>') + '</div></form>');
    g.hold(!!must); g.onClose(then); onDlg('#dClose', () => dlg.close()); onDlg('#idLater', () => dlg.close()); onDlg('#idOld', () => askOld(then, must ? () => askNew(first, then, must) : null)); watchName(); seePass(); q('#idName').focus();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'); if (b.disabled) return; busy(b, true); calm(); AU.unlock();
      try { const r = await patient('create', { name: q('#idName').value, password: q('#idPass').value, key: newKey(), rules: true }); if (!b.isConnected || follow()) return; if (!g.whole(r.save)) throw { text: 'Something went wrong. Please try again.' }; g.lsSet(NEWKEY, ''); me = Object.assign({ id: r.id, secret: r.secret }, about(r)); up = true; g.hold(false); connect(); g.setClock(r.now); g.takeSave(r.save); AU.reveal(3); dlg.close(); toast('Hello, ' + me.name + '!'); } catch (x) { if (!b.isConnected) return; busy(b, false); fail(x); AU.bad(); }          // left before the answer came, or another window has logged in meanwhile: the game on this phone stays. The key is kept, so the same name gives the same ID later
    });
  }
  async function copy(text, b) {
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch (_) { const s = getSelection(), r = document.createRange(), el = q('#idCode'); if (el) { r.selectNodeContents(el); s.removeAllRanges(); s.addRange(r); } b.textContent = 'Now copy the marked text'; }
  }
  function askOld(then, back) {
    if (me && me.pass !== true) { passFirst('Before you use another ID', askOld); return; }
    const has = g.progress(); openDlg('Log in', '<form class="win id-form" id="idForm"><h3>Log in</h3><p>Your game comes back with your ID name and password.</p><label class="id-name" for="idName">Your ID name<input id="idName" maxlength="14" autocomplete="username" autocapitalize="words" spellcheck="false"></label>' + passBox('Password', 'current-password') + '<p class="id-say" id="idSay" role="status">' + (has && !me ? 'Careful: it replaces the game on this device, which has no ID yet.' : '') + '</p><button class="btn primary" type="submit" id="idGo">Log in</button><button class="btn quiet" type="button" id="dClose">' + (back ? 'Back' : 'Close') + '</button></form>');
    if (then) g.onClose(then); onDlg('#dClose', () => (back ? back() : dlg.close())); seePass(); q('#idName').focus();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'), name = q('#idName').value.trim(), password = q('#idPass').value, was = me; let mine; if (b.disabled) return; if (!name || !password) { fail({ text: 'Type your ID name and your password.' }); return; } busy(b, true);
      const v = password.toUpperCase().replace(ABC, ''), old = /^[2-9A-Z]{6}(-[2-9A-Z]{4}){4}$/i.test(password.trim()) && v.length === 22 && { id: v.slice(0, 6), secret: v.slice(6) };          // the secret code from before there were passwords still opens the game
      try {
        if (me) await push(); if (!b.isConnected) return;
        const r = old ? Object.assign(await call('login', old), old) : await patient('enter', { name, password }), save = r.save; let bad = null; if (me) try { await push(); } catch (x) { bad = x; }          // once more: what another window has done for the old ID in the meantime
        if (bad || !b.isConnected || follow()) { if (!old) call('out', { id: r.id, secret: r.secret }).catch(() => {}); if (bad) throw bad; return; }          // left before the answer came, or another window has logged in meanwhile: this phone stays the way it is, and nobody needs the new code
        if (!g.whole(save)) throw { text: 'This game could not be read. Please try again.' }; const last = me && me.id === r.id && (STORE.pending || STORE.base);          // logged in once more with the same ID: what was just told is in a newer save than the one that came with the login
        mine = me = Object.assign({ id: r.id, secret: r.secret }, about(r)); up = true; g.hold(false); connect(); g.setClock(r.now); g.takeSave(last && last.rev > save.rev ? last : save); gotBox(r.gifts); AU.reveal(3); dlg.close(); toast('Welcome back, ' + me.name + '!'); if (was && was.id !== me.id) { call('out', { id: was.id, secret: was.secret }).catch(() => {}); drop(); } if (!me.pass) askPass(() => dlg.close()); else if (me.lost) setTimeout(() => { if (me && me.lost && g.free()) sorry(); }, 2700);
      } catch (x) { if (me === mine) me = was; if (!b.isConnected) return; busy(b, false); fail(x); AU.bad(); }
    });
  }
  function askPass(back) {                               // a new password, or the first one for an ID from before there were passwords
    const had = me.pass === true, both = had && me.boss; openDlg('Password', '<form class="win id-form" id="idForm"><h3>' + (had ? 'Change password' : 'Choose a password') + '</h3><p>' + (had ? 'Your other devices are then logged out.' : 'From now on you log in with your ID name <b>' + esc(me.name) + '</b> and a password. You do not need the secret code any more. Your other devices have to log in again.') + '</p><input class="sr" type="text" autocomplete="username" value="' + esc(me.name) + '" readonly tabindex="-1" aria-hidden="true">' + (both ? '<label class="id-name" for="idWas">Your password until now<input id="idWas" type="password" maxlength="200" autocomplete="current-password" autocapitalize="off" spellcheck="false"></label><p class="sub">Forgotten? The admin code works here too.</p>' : '') + passBox('New password', 'new-password', PASS) + '<div class="dlg-foot"><button class="btn primary" type="submit" id="idGo">Save password</button><button class="btn" type="button" id="dClose">' + (back ? 'Later' : 'Back') + '</button></div></form>');
    onDlg('#dClose', () => (back ? back() : g.openMe())); seePass(); q(both ? '#idWas' : '#idPass').focus();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'), id = me && me.id; if (b.disabled || !id) return; busy(b, true); calm();
      try { await patient('password', Object.assign({ password: q('#idPass').value }, both ? { old: q('#idWas').value } : {})); if (!me || me.id !== id) return; me.pass = true; keep(); g.changed(); AU.reveal(2); toast('Your password is saved'); if (b.isConnected) { if (back) back(); else g.openMe(); } }
      catch (x) { if (x.code === 'auth') { if (b.isConnected) dlg.close(); gone(id); return; } if (!b.isConnected) return; if (x.code === 'wrong' && !both) { me.pass = me.boss = true; keep(); askPass(back); return; } busy(b, false); fail(Object.assign({}, x, { code: 'pass' }, x.code === 'wrong' ? { text: 'Your password until now is not right.' } : {})); AU.bad(); }
    });
  }
  function askRename() {
    const cost = me.free ? 0 : g.nameGems, short = g.gems() < cost;
    openDlg('Change name', '<form class="win id-form" id="idForm"><h3>Change name</h3><p>' + (me.lost ? 'Your ID name broke our rules, so Ary and Takku took it away. Pick a new one, this time it is free.' : me.free ? 'Another player already had the name ' + esc(me.name) + '. Pick a new one, this time it is free.' : 'A new name costs ' + cost + ' Gems. You have ' + g.gems() + '. You then log in with the new name.') + '</p>' + nameBox(me.lost ? '' : me.name) + '<div class="dlg-foot"><button class="btn primary" type="submit" id="idGo"' + (short ? ' disabled' : '') + '>' + (cost ? g.gemTag(cost) + ' Change name' : 'Change name') + '</button><button class="btn" type="button" id="dClose">Back</button></div></form>');
    onDlg('#dClose', () => g.openMe()); if (short) { q('#idName').disabled = true; q('#idSay').textContent = 'You need ' + (cost - g.gems()) + ' more. Gems come from daily rewards, playing 5 days a week and full collections.'; return; } watchName(); q('#idName').select();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'); if (b.disabled) return; busy(b, true); const id = me.id, was = me.name; let r = null, bad = null, asked = false;
      try { await push(); if (!b.isConnected) return; asked = true; r = await call('rename', { name: q('#idName').value }); } catch (x) { bad = x; if (asked && ['net', 'broken', 'same'].includes(x.code)) try { const l = await call('login'); if (l.name !== was) r = l; } catch (_) {} }          // no answer, or asked twice: it may have worked all the same, so look
      if (!me || me.id !== id) return; if (r) { me.name = r.name; me.free = me.lost = false; keep(); if (r.save) g.remote(r.save); g.afterChange(); g.changed(); AU.reveal(2); toast('Hello, ' + me.name + '!'); if (b.isConnected) g.openMe(); } else if (b.isConnected) { busy(b, false); fail(bad); AU.bad(); }
    });
  }
  function passFirst(why, next) { askPass(() => (me && me.pass ? next() : g.openMe())); const p = q('#idForm p'); if (p) p.innerHTML = why + ', choose a password. You come back with your ID name <b>' + esc(me.name) + '</b> and this password.'; }          // without one there would be no way back
  function askOut() {                                    // the game stays online with the ID. The code of this device ends at the server, and this device starts again empty
    if (me.pass !== true) { passFirst('Before you log out', askOut); return; }
    openDlg('Log out', '<div class="win"><h3>Log out?</h3><p>Nothing is lost. Your game stays saved online, and you come back with your ID name <b>' + esc(me.name) + '</b> and your password.</p><p class="id-say" id="idSay" role="status">Not sure about your password? Change it before you log out.</p><div class="dlg-foot"><button class="btn" type="button" id="idOut">Log out</button><button class="btn" type="button" id="idNewPass">Change password</button><button class="btn primary" type="button" id="dClose">Stay</button></div></div>');
    onDlg('#dClose', () => g.openMe()).focus(); onDlg('#idNewPass', () => askPass(askOut));
    onDlg('#idOut', async e => {
      const b = e.currentTarget, id = me && me.id, stay = (x, how = '') => { g.lsSet(OUT, how); if (b.isConnected) { busy(b, false); fail(x); AU.bad(); } }; if (!id) return; busy(b, true); g.lsSet(OUT, id + ' 0');          // how: what is known about it now, nothing: this ID is still logged in, 0: it wants to log out, or nobody knows if that has worked
      try { await push(); } catch (x) { if (x.code !== 'late') stay({ text: 'Your game could not be saved online just now, so you are still logged in. Please try again.' }); return; }          // late: another window has logged in or out, and this one starts again
      if (!me || me.id !== id) return; if (!b.isConnected) { stay(); return; }          // the login had ended already, see gone(). Or the window was closed meanwhile
      try { g.lsSet(OUT, id + ' ' + Date.now()); await call('out'); } catch (x) {          // late: another window or gone() has seen to it. auth: the login is over already, because this had worked before and only the answer got lost, or because of another phone
        if (x.code === 'nopass') { g.lsSet(OUT, ''); me.pass = false; keep(); askOut(); return; } if (x.code !== 'auth') { if (x.code !== 'late') stay(x, ['net', 'broken', 'full'].includes(x.code) ? id + ' 0' : ''); return; }
      }
      gone(id);
    });
  }
  function askDelete() {
    const had = me.pass === true; openDlg('Delete my ID', '<form class="win id-form" id="idForm"><h3>Delete your ID?</h3><p>Your ID, password, friends and game are deleted for good. Your name is free again, so another player can take it. You can play on here without an ID, but a new ID starts a new game.</p>' + (had ? '<input class="sr" type="text" autocomplete="username" value="' + esc(me.name) + '" readonly tabindex="-1" aria-hidden="true">' + passBox('Your password', 'current-password') : '') + '<p class="id-say" id="idSay" role="status"></p><div class="dlg-foot"><button class="btn" type="submit" id="idGo">Delete for good</button><button class="btn primary" type="button" id="dClose">Keep it</button></div></form>');
    onDlg('#dClose', () => g.openMe()).focus(); if (had) seePass();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'), id = me && me.id, password = had ? q('#idPass').value : ''; if (b.disabled || !id) return; if (had && !password) { fail({ text: 'Type your password first.' }); return; } busy(b, true);
      try { await patient('delete', had ? { password } : {}); } catch (x) {          // asking twice is safe: the server knows for some minutes which login has deleted its ID
        if (x.code === 'auth') { if (b.isConnected) dlg.close(); gone(id); return; } if (!b.isConnected) return; if (x.code === 'needpass') { me.pass = true; keep(); askDelete(); return; } busy(b, false); fail(x); AU.bad(); return;
      }
      if (me && me.id !== id) return; g.catchUp(); me = null; drop(); g.lsSet(KEY, ''); g.alone(); g.lsSet(ASKED, g.today()); g.changed(); if (b.isConnected) dlg.close(); toast('Your ID was deleted');
    });
  }
  async function welcome(isNew) {                         // a new player makes an ID before the first egg. Everybody else without one is asked at the start, when the server answers
    if (me) { if (me.pass === false && !dlg.open && navigator.onLine !== false && g.lsGet(ASKED) !== g.today()) { g.lsSet(ASKED, g.today()); askPass(() => dlg.close()); } return; }          // an ID from before there were passwords
    if (me || young() || dlg.open || navigator.onLine === false || !isNew && g.lsGet(ASKED) === g.today()) return; if (!isNew && !(await ready(4000)) || dlg.open || me) return; const must = isNew || !g.progress(); if (!must) g.lsSet(ASKED, g.today()); askNew(isNew, null, must);          // a game without an ID ends with a new ID, so nobody is made to give it up
  }

  /* ---------- may the game stay on this phone? ---------- */
  async function askKeep() {                             // the browser may clear a save when space is low, unless the player asks it not to. "Not now" is respected for a week
    const s = navigator.storage, said = g.lsGet(KEEP); if (!s || !s.persist || said === 'yes' || said && Date.now() - said < 7 * 864e5) return; if (!g.free() || !g.progress()) { setTimeout(askKeep, 4000); return; }          // waits for its turn
    try { if (await s.persisted()) return; } catch (_) { return; } if (!g.free()) { setTimeout(askKeep, 4000); return; }
    openDlg('Keep your game on this phone', '<div class="win"><div class="wobble on-egg">' + g.egg + '</div><h3>Keep your game on this phone?</h3><p>SuppaEggs saves your eggs, characters and coins in this phone\'s storage. Allow it to stay there, so the phone does not clear it when space is low.</p><p class="sub">It uses very little space. The game cannot see your photos or files.' + (me ? ' With your ID your game is also kept safe by our server.' : '') + '</p><button class="btn primary" type="button" id="kpYes">Allow</button><button class="btn quiet" type="button" id="dClose">Not now</button></div>');
    g.lsSet(KEEP, String(Date.now())); onDlg('#dClose', () => dlg.close());
    onDlg('#kpYes', async e => { busy(e.currentTarget, true); let ok = false; try { ok = await s.persist(); } catch (_) {} if (ok) g.lsSet(KEEP, 'yes'); dlg.close(); toast(ok ? 'Your game stays on this phone' : 'Saved. This browser decides by itself how long. Adding SuppaEggs to your home screen helps.'); });
  }

  /* ---------- finding somebody to duel ---------- */
  let turn = 0, quit = null, pending = Promise.resolve();          // turn: goes up with every new screen, so an old search stops by itself. quit: ends the waiting on the screen, and the server hears it, so nobody is sent to a player who has gone. pending: done once the server has answered everything about duels that was sent so far
  const track = p => { pending = Promise.all([pending, p.catch(() => {})]).then(() => {}); return p; }, giveUp = duel => { track(call('duel', { duel, quit: true })); }, leave = room => { track(call('leave', { room }).then(r => { if (r.duel) giveUp(r.duel); })); };          // leave: a duel that began in this moment is given up
  async function settled(n) { for (let p; p !== pending;) await (p = pending); await push(); return n === turn; }          // before every new search. Otherwise a late answer to the old one could give up the new duel. Says if the screen that asked is still there
  const until = n => g.setStop(() => { if (turn === n) turn++; });          // when this window closes, an answer that is still on its way counts for nothing
  function lobby(team) {
    const at = ++turn; g.endGame(); openDlg('Duel a player', '<div class="panel-head"><h3>Duel a player</h3><button class="btn quiet" type="button" id="dClose">Close</button></div><div class="win"><button class="btn primary" type="button" id="onQuick">Find anyone</button><p>Meets the next player who is looking too.</p><hr><h4>Duel a friend</h4><button class="btn" type="button" id="onRoom">Make a code for a friend</button><form class="on-join" id="onJoin"><input id="onCode" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" aria-label="Code from your friend"><button class="btn" type="submit" id="onGo">Join</button></form><p class="id-say" id="idSay" role="status"></p></div>');
    const all = ['#onQuick', '#onRoom', '#onGo'].map(q), lock = on => all.forEach(b => busy(b, on));          // one thing at a time, from the tap until its answer is dealt with
    until(at); onDlg('#dClose', () => dlg.close()); onDlg('#onQuick', () => search(team)); onDlg('#onRoom', () => host(team, lock));
    q('#onJoin').addEventListener('submit', async e => { e.preventDefault(); if (all[2].disabled) return; const room = q('#onCode').value.toUpperCase().replace(ABC, ''), n = turn; lock(true); try { if (!await settled(n)) return; const r = await track(call('join', { team: g.ids(team), lv: g.level(), room })); if (n === turn && dlg.open) begin(r.duel, team).then(() => lock(false)); else giveUp(r.duel); } catch (x) { lock(false); if (n === turn) { fail(x); AU.bad(); } } });
  }
  function waiting(title, body, room) {                  // a screen that stops looking when it is closed
    const n = ++turn; g.endGame(); openDlg(title, '<div class="win"><h3>' + title + '</h3>' + body + '<p class="id-say" id="idSay" role="status"></p><div class="dlg-foot" id="onFoot"><button class="btn" type="button" id="dClose">Stop</button></div></div>'); onDlg('#dClose', () => dlg.close()).focus();
    g.setStop(quit = () => { if (turn === n) { turn++; leave(room()); } }); return n;
  }
  async function poll(n, every, ask, found, skip) {        // skip: is this no moment to ask?
    let bad = 0; while (n === turn) {
      if (skip && skip()) { await wait(1000); continue; }
      try { const r = await track(ask()); bad = 0; if (r.duel) { if (n === turn) found(r.duel); else giveUp(r.duel); return; } }
      catch (e) { if (n !== turn) return; if (e.code !== 'net' && e.code !== 'broken' || ++bad > 5) { fail(e); g.setStop(null); quit(); return; } }
      await wait(every);
    }
  }
  async function search(team) {
    const n = waiting('Looking for a player', '<div class="wobble on-egg">' + g.egg + '</div><p id="onTxt">Stay here, this can take a moment.</p>', () => ''), t0 = Date.now(); let told = false, asked = 0; try { await settled(n); } catch (x) { if (n === turn) fail(x); }
    poll(n, 3000, () => { if (Date.now() - t0 > 300000) { if (q('#onTxt')) q('#onTxt').textContent = ''; throw { code: 'no', text: 'Nobody else is looking right now. Please try again later.' }; } if (!told && Date.now() - t0 > 30000 && q('#onTxt')) { told = true; q('#onTxt').textContent = 'Nobody else is looking right now. Keep waiting, or play a café visitor meanwhile.'; const b = document.createElement('button'); b.className = 'btn primary'; b.type = 'button'; b.textContent = 'Play a visitor'; b.onclick = () => { g.endGame(); g.visitor(team); }; q('#onFoot').prepend(b); } const small = asked++ % 2; return call('find', Object.assign({ team: g.ids(team), lv: g.level() }, small ? { look: false } : {})).then(r => { if (n !== turn && !small && !r.duel) leave(''); return r; }); }, d => begin(d, team), () => document.hidden);          // small: every second time it is enough to ask if somebody has found me. leave: this question was still on its way when the search was stopped, so the player may sit there again
  }
  async function host(team, lock) {                      // lock: see lobby()
    const at = turn; lock(true); let room; try { if (!await settled(at)) return; room = (await track(call('room', { team: g.ids(team), lv: g.level() }))).room; } catch (x) { lock(false); if (at === turn) fail(x); return; } if (at !== turn || !dlg.open) { leave(room); return; }
    const n = waiting('Your duel code', '<p class="id-code big" id="idCode">' + room + '</p><p>Your friend opens Play, Duel a real player, and types this code. It works for 10 minutes.</p><button class="btn primary" type="button" id="onShare">Send the code</button>', () => room);
    onDlg('#onShare', async e => { const b = e.currentTarget, text = 'Duel me in SuppaEggs! My code is ' + room + '. ' + g.siteUrl; try { if (navigator.share) await navigator.share({ text }); else await copy(text, b); } catch (_) {} });
    const t0 = Date.now(); poll(n, 3000, () => { if (Date.now() - t0 > 610000) throw { code: 'no', text: 'Nobody came within 10 minutes, so this code has ended. You can make a new one.' }; return call('wait'); }, d => begin(d, team));
  }

  /* ---------- a duel with a friend, without typing a code ---------- */
  function invite(p) {
    g.pickFor(async team => {
      let room = ''; const n = waiting('Waiting for ' + esc(p.name), '<div class="wobble on-egg">' + g.egg + '</div><p id="onTxt">' + (p.on ? 'Your friend gets the invitation in a few seconds.' : 'Your friend gets a notification. The invitation stands for 5 minutes.') + '</p>', () => room), t0 = Date.now();
      try { if (!await settled(n)) return; const r = await track(call('invite', { friend: p.id, team: g.ids(team), lv: g.level() })); if (r.duel) { if (n === turn) begin(r.duel, team); else giveUp(r.duel); return; } room = r.room; } catch (x) { if (n === turn) { turn++; g.setStop(null); fail(x); AU.bad(); } return; }
      if (n !== turn) { leave(room); return; }
      poll(n, 3000, async () => { const r = await call('wait', { room }); if (r.no) throw { code: 'no', text: p.name + ' cannot play right now.' }; if (r.duel) return r; if (Date.now() - t0 > 300000) throw { code: 'no', text: p.name + ' did not answer. Try again later.' }; if (p.on && Date.now() - t0 > 45000 && q('#onTxt')) q('#onTxt').textContent = p.name + ' has not answered yet and may be in the middle of a game.'; return r; }, d => begin(d, team));
    });
  }
  function accept(d) {                                   // d: the invitation { id, name, room }
    g.pickFor(async team => {
      const n = waiting('Starting the duel', '<div class="wobble on-egg">' + g.egg + '</div><p>Against ' + esc(d.name) + '</p>', () => d.room);
      try { if (!await settled(n)) return; const r = await track(call('join', { team: g.ids(team), lv: g.level(), room: d.room })); if (n === turn && dlg.open) begin(r.duel, team); else giveUp(r.duel); } catch (x) { if (n === turn) { turn++; g.setStop(null); fail(x.code === 'room' ? { text: d.name + ' is not waiting any more.' } : x); AU.bad(); } }
    });
  }

  /* ---------- the duel itself. Both sides ask the server what happened, and the fights are drawn by duel.js ---------- */
  async function begin(duel, team) {
    const n = ++turn; g.setStop(() => { if (turn === n) turn++; giveUp(duel); }); let view;          // whoever closes the window before the duel is there gives it up at once, so it is over before the next search begins
    for (let i = 0; !view; i++) {
      try { view = await track(call('duel', { duel })); } catch (e) { if (n !== turn) return; if (i > 4 || !['net', 'broken', 'busy', 'slow'].includes(e.code)) { g.setStop(null); fail(e); return; } await wait(700 + 500 * i); }
      if (n !== turn) return;
    }
    if (!dlg.open) { g.endGame(); return; }
    let over = view.over, kick = null; const net = { duel, view, name: view.name, pid: view.pid, lv: view.lv, onView: null, onLost: null, onBack: null, play: (card, cheer) => { choice = { card, cheer, round: net.view.rounds.length }; if (kick) kick(); } }; let choice = null;
    g.setStop(null); g.netDuel(net, team, () => { if (turn === n) turn++; if (!over) giveUp(duel); });
    AU.reveal(2); let bad = 0, still = 0;                  // still: how often in a row the other one was not ready yet. Then the looks get a little slower
    while (n === turn && !over) {
      still = net.view.chosen ? still + 1 : 0; await Promise.race([wait(bad > 2 ? 2500 : choice ? 1200 : still ? Math.min(2500, 1000 + 200 * still) : net.view.ready ? 4000 : 3000), new Promise(r => { kick = r; })]); kick = null; if (n !== turn) return;
      const c = choice; try { const v = await call('duel', Object.assign({ duel, pass: net.view.pass }, c || {}), 6000); if (n !== turn) return; if (choice === c) choice = null; bad = 0; net.view = v; over = v.over; if (net.onView) net.onView(v); }
      catch (e) { if (n !== turn) return; if (e.code === 'gone' || e.code === 'auth' || ++bad > 14) { over = true; if (net.onLost) net.onLost(); return; } if (c && choice === c && (e.code === 'card' || e.code === 'bad')) { choice = null; if (net.onBack) net.onBack(); } }          // onBack: the server did not take this card, so another one can be chosen. After any other trouble the same one is sent again
    }
  }

  /* ---------- the result of a duel is on the screen: once more against the same player, or become friends. The buttons are made in game.js, see endDuel ---------- */
  const REL = { '': 'Add friend', asked: 'Accept friend request', sent: 'Request sent', friend: 'You are friends now!' };
  function after(net, team, show, now) {                 // show(team): this window again, with another team. now: asks for the rematch at once
    const n = ++turn, t0 = Date.now(), { name, duel, view } = net, re = q('#dRe'), pal = q('#dPal'), tm = q('#dTeam'), next = q('#dAgain'); let away = !re, want = false, told = 0, heard = false, mate = false, text = '', kick = null, bad = 0, hold = 0;          // away: nobody is there to ask, told: when my wish was sent, heard: the other one would like to, mate: I asked to be friends, hold: until then an error stays on the screen
    const say = (t, good, soft) => { const s = q('#idSay'); if (!s || t === text || soft && Date.now() < hold) return; text = t; hold = 0; s.textContent = t; s.className = 'id-say' + (good ? ' fine' : ''); };
    const bye = () => { track(call('again', { duel, off: true }).then(r => { if (r.duel) giveUp(r.duel); })); };          // the other one hears that I left. A duel that began in this moment is given up
    const end = t => { away = true; g.setStop(null); re.disabled = true; next.disabled = tm.disabled = false; say(t); };
    const friendly = rel => { view.rel = rel; if (pal && pal.isConnected) { pal.textContent = REL[rel]; pal.disabled = rel === 'sent' || rel === 'friend'; } };
    g.onClose(null); friendly(view.rel || '');
    onDlg('#dPal', async () => {
      busy(pal, true); try { const r = await call('befriend', { friend: net.pid }); pals.heard(r); friendly(r.now ? 'friend' : 'sent'); if (r.now) AU.reveal(2); else AU.good(); mate = true; if (kick) kick(); } catch (x) { if (pal.isConnected) { busy(pal, false); text = null; hold = Date.now() + 5000; fail(x); AU.bad(); } }
    });
    onDlg('#dRep', () => { g.endGame(); const done = () => dlg.close(); pals.report({ id: net.pid, name, rel: view.rel }, done, done); });
    onDlg('#dTeam', () => { if (away) { g.pickFor(lobby); return; } turn++; g.setStop(null); g.onClose(bye); g.pickFor(t => show(t, true), 'Rematch'); });
    if (away) return; g.setStop(() => { if (turn === n) turn++; bye(); });
    const ask = () => { want = true; re.disabled = tm.disabled = true; say('Waiting for ' + name + '…'); q('#dClose').focus(); if (kick) kick(); }; onDlg('#dRe', () => { AU.tick(); ask(); }); if (now) ask();
    (async () => {
      for (let i = 0; turn === n; i++) {
        if (i) { await Promise.race([wait(Date.now() - t0 < 60000 ? 2500 : 5000), new Promise(r => { kick = r; })]); kick = null; if (turn !== n) return; }
        if (Date.now() - t0 > 300000) { bye(); end(want ? name + ' did not answer.' : ''); return; } if (document.hidden) continue;          // nobody is looking at the game, so the wish runs out too
        const at = Date.now(), wish = want && at - told > 20000; let r;
        try { if (wish) { await push(); if (turn !== n) return; } r = await track(call('again', Object.assign({ duel }, wish ? { team: g.ids(team) } : {}, mate ? { pal: true } : {}), 6000)); bad = 0; }
        catch (e) { if (turn !== n) { if (wish) bye(); return; } if (e.code !== 'net' && e.code !== 'broken') { end(''); fail(e); return; } if (++bad > 1) say('No connection right now.', false, true); continue; }
        if (turn !== n) { if (wish) bye(); return; } if (wish) told = at;          // a wish that arrived after leaving is taken back
        if (r.duel) { re.disabled = tm.disabled = next.disabled = true; say('Here we go!', true); begin(r.duel, team).then(() => { if (re.isConnected) { away = true; tm.disabled = next.disabled = false; } }); return; }
        if (r.gone) { end(name + ' has left.'); return; } if (r.pal && !view.rel) { friendly('asked'); AU.tick(); } else if (r.pal && view.rel === 'sent') { friendly('friend'); AU.reveal(2); }
        if (r.want !== heard) { heard = r.want; hold = 0; re.classList.toggle('call', heard && !want); if (heard && !want) { AU.reveal(2); g.buzz([20, 30, 20]); } }
        say(want ? (at - t0 > 45000 ? name + ' has not answered yet.' : 'Waiting for ' + name + '…') : heard ? name + ' wants a rematch!' : view.rel === 'asked' ? name + ' wants to be your friend.' : '', !want, true);
      }
    })();
  }

  const bell = SUP.makeBell(g, { me: () => me, call }), pals = SUP.makeFriends(g, { bell, me: () => me, call, gone, fail, busy, keep, esc, invite, accept, askNew, agree, ready, told, sendGift, looks: () => looking });
  showBan();
  return { me: () => me, left, moved: otherLogin, pals, ready, push, soon, look, told, welcome, askKeep, askNew, askOld, askRename, askRules, askDelete, askOut, askPass, young, copy, lobby, after, esc, call };
};
})();
