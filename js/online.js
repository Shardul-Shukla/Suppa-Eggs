/* Online: the player's ID, the copy of the save on the server, and duels against real players.
   The server is api/index.py. Without it, or without internet, the game plays on alone and nothing here gets in the way.
   g: everything this needs from game.js, see the call of SUP.makeOnline there. */
(() => { 'use strict';
const KEY = 'supeggs.id', ASKED = 'supeggs.idAsked', ABC = /[^23456789ABCDEFGHJKLMNPQRSTUVWXYZ]/g, GAP = 4000;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), wait = ms => new Promise(r => setTimeout(r, ms));
const four = s => s.replace(/(.{4})(?=.)/g, '$1-');

SUP.makeOnline = g => {
  const { STORE, openDlg, onDlg, dlg, AU, toast } = g, q = s => dlg.querySelector(s);
  let me = null, up = null, lastPush = 0, wake = null, lastLook = 0;            // me: { id, secret, name, wins }, up: does the server answer
  try { const v = JSON.parse(g.lsGet(KEY)); if (v && typeof v.id === 'string' && typeof v.secret === 'string') me = { id: v.id, secret: v.secret, name: String(v.name || 'Player'), wins: v.wins | 0 }; } catch (_) {}
  const keep = () => g.lsSet(KEY, JSON.stringify(me));
  async function call(op, data, ms) {                    // gives the answer, or throws { code, text }. code 'net' means no connection
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms || 9000); let r, b = null;
    try { r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ op }, me ? { id: me.id, secret: me.secret } : {}, data)), signal: stop.signal, keepalive: op === 'save' || op === 'duel' }); b = await r.json(); }
    catch (_) { throw { code: 'net', text: 'No connection right now. Please try again.' }; } finally { clearTimeout(t); }
    if (!b || !b.ok) throw { code: (b && b.code) || 'net', text: (b && b.text) || 'No connection right now. Please try again.' }; return b;
  }
  const ready = async ms => { if (up === null) { try { showNews((await call('ping', {}, ms || 5000)).news); up = true; } catch (e) { up = e.code === 'net' ? null : false; } } return !!up; };

  /* ---------- the save on the server. game.js writes through ref as if it were any other store ---------- */
  async function push() {
    lastPush = Date.now(); STORE.dirty = false; const id = me && me.id; if (!id) return;
    try { const r = await call('save', { save: g.docNow() }); STORE.failed = false; if (!r.kept && me && me.id === id) g.handleRemote(snapOf(r.save)); }
    catch (e) { if (e.code === 'auth') { gone(id); return; } STORE.dirty = true; throw e; }
  }
  const snapOf = save => ({ exists: !!save, data: () => save });
  const ref = {
    async set() { const left = lastPush + GAP - Date.now(); if (left > 0 && !document.hidden) await Promise.race([wait(left), new Promise(r => { wake = r; })]); wake = null; await push(); },
    async look(fn) { lastLook = Date.now(); const r = await call('login'); up = true; if (r.name !== me.name || r.wins !== me.wins) { me.name = r.name; me.wins = r.wins; keep(); } fn(snapOf(r.save)); showNews(r.news); if (Array.isArray(r.gifts) && r.gifts.length) { box = r.gifts; openBox(); } }
  };
  function gone(id) { if (!me || me.id !== id) return; me = null; g.lsSet(KEY, ''); STORE.cloud = false; STORE.ref = null; STORE.uid = null; g.changed(); toast('This ID no longer exists. Your game stays on this device.'); }      // deleted from another device
  function connect() { STORE.uid = me.id; STORE.ref = ref; STORE.cloud = true; STORE.canWrite = true; STORE.synced = true; STORE.failed = false; keep(); g.changed(); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (wake) wake(); return; }
    if (me && STORE.booted && Date.now() - lastLook > 30000) ref.look(g.handleRemote).catch(e => { if (e.code === 'auth') gone(me && me.id); });
  });

  /* ---------- presents and messages from Takku and Ary, sent from the admin page ---------- */
  let box = null, boxT = 0;
  function openBox() {                                   // waits for a quiet moment: no egg half open, no window in the way
    clearTimeout(boxT); if (!box || !me) return; if (!g.free()) { boxT = setTimeout(openBox, 2500); return; }
    const all = box.filter(p => p && typeof p.id === 'string'), list = all.filter(p => !g.has(p.id)); box = null; if (!list.length) { thanks(all); return; }
    g.give(list); thanks(all); AU.reveal(3);
    openDlg('A present for you', '<div class="win"><div class="wobble on-egg">' + g.egg + '</div><h3>' + (list.length > 1 ? list.length + ' presents' : 'A present') + ' for you!</h3>' + list.map(p => {
      const eggs = g.rars.filter(r => p.eggs && p.eggs[r.id] > 0).map(r => '<span class="gf-it"><i>' + g.eggSvg(r.id) + '</i>' + (p.eggs[r.id] | 0) + ' ' + r.name + (p.eggs[r.id] > 1 ? ' eggs' : ' egg') + '</span>');
      return '<div class="gf">' + (p.kaudi > 0 ? ['<span class="gf-it">' + (p.kaudi | 0).toLocaleString('en') + ' Kaudi</span>'] : []).concat(p.gems > 0 ? '<span class="gf-it">' + (p.gems | 0) + (p.gems > 1 ? ' Gems' : ' Gem') + '</span>' : [], eggs).join('') + '<p>' + (p.note ? esc(p.note) + '<br>' : '') + '<small>From ' + esc(p.by || 'Takku & Ary') + '</small></p></div>'; }).join('') +
      (list.some(p => p.eggs && Object.keys(p.eggs).length) ? '<p>Your eggs are waiting in your bag.</p>' : '') + '<button class="btn primary" type="button" id="dClose">Thank you!</button></div>'); onDlg('#dClose', () => dlg.close()).focus();
  }
  async function thanks(list) {                          // only when the save with the gifts is really on the server may they leave the box. If this fails they come again, and are recognised
    const ids = list.map(p => p.id); try { await push(); if (ids.every(g.has)) await call('got', { ids: ids.slice(0, 60) }); } catch (_) {}
  }
  function showNews(n) {
    const old = document.getElementById('news'); if (old) old.remove(); if (!n || typeof n.text !== 'string' || g.lsGet('supeggs.news') === n.id) return;
    const d = document.createElement('div'), p = document.createElement('p'), b = document.createElement('button'); d.id = 'news'; d.className = 'news'; d.setAttribute('role', 'status'); p.textContent = n.text; b.className = 'btn quiet'; b.type = 'button'; b.textContent = 'Got it'; b.onclick = () => { g.lsSet('supeggs.news', n.id); d.remove(); }; d.append(p, b); document.querySelector('.wrap').prepend(d);
  }

  /* ---------- making an ID, and bringing one back ---------- */
  const secretCode = () => me.id + '-' + four(me.secret);
  function fail(e) { const s = q('#idSay'); if (s) { s.textContent = e.text || 'Something went wrong. Please try again.'; s.className = 'id-say bad'; } AU.bad(); }
  const busy = (b, on) => { if (b) b.disabled = on; };
  const nameBox = v => '<label class="id-name" for="idName">Your player name<input id="idName" maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" value="' + esc(v || '') + '"></label><p class="id-say" id="idSay" role="status">Other players see this name. Please do not use your full real name.</p>';
  function askNew(first, then) {                         // first: the very start, before the first egg
    openDlg('Your player ID', '<form class="win id-form" id="idForm"><h3>' + (first ? 'Welcome to SupEggs!' : 'Make your player ID') + '</h3><p>' + (first ? 'Who is opening the eggs today?' : 'Your game is then also saved online, and you can duel other players.') + '</p>' + nameBox('') + '<button class="btn primary" type="submit" id="idGo">Create my ID</button><div class="dlg-foot"><button class="btn quiet" type="button" id="idOld">I already have an ID</button><button class="btn quiet" type="button" id="dClose">Later</button></div></form>');
    g.onClose(then); onDlg('#dClose', () => dlg.close()); onDlg('#idOld', () => askOld(then)); q('#idName').focus();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'); if (b.disabled) return; busy(b, true); AU.unlock();
      try { const r = await call('create', { name: q('#idName').value, save: g.docNow() }); me = { id: r.id, secret: r.secret, name: r.name, wins: 0 }; connect(); g.saveProgress(); AU.reveal(3); showCode(true, then); } catch (x) { busy(b, false); fail(x); }
    });
  }
  function showCode(fresh, then) {
    openDlg('Your secret code', '<div class="win"><h3>' + (fresh ? 'Hello, ' + esc(me.name) + '!' : 'Your secret code') + '</h3><p>Your ID is <b>#' + me.id + '</b>. Friends may know it.</p><p class="id-code" id="idCode">' + secretCode() + '</p><p>This is your <b>secret code</b>. It brings your game back on a new phone. Save it, and never show it to anyone. We cannot send it to you again.</p><div class="dlg-foot"><button class="btn" type="button" id="idCopy">Copy code</button><button class="btn primary" type="button" id="dClose">' + (fresh && then ? "Let's go" : 'Done') + '</button></div></div>');
    if (then) g.onClose(then); onDlg('#dClose', () => dlg.close()).focus(); onDlg('#idCopy', e => copy(secretCode(), e.currentTarget));
  }
  async function copy(text, b) {
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch (_) { const s = getSelection(), r = document.createRange(), el = q('#idCode'); if (el) { r.selectNodeContents(el); s.removeAllRanges(); s.addRange(r); } b.textContent = 'Now copy the marked text'; }
  }
  function askOld(then) {
    const has = g.progress(); openDlg('Bring back your game', '<form class="win id-form" id="idForm"><h3>Bring back your game</h3><p>Type the secret code you saved when you made your ID.</p><label class="id-name" for="idBack">Secret code<input id="idBack" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXXX-XXXX-XXXX-XXXX-XXXX"></label><p class="id-say" id="idSay" role="status">' + (has && !me ? 'Careful: it replaces the game on this device, which has no ID yet.' : '') + '</p><button class="btn primary" type="submit" id="idGo">Bring it back</button><button class="btn quiet" type="button" id="dClose">Close</button></form>');
    if (then) g.onClose(then); onDlg('#dClose', () => dlg.close()); q('#idBack').focus();
    q('#idForm').addEventListener('submit', async e => {
      e.preventDefault(); const b = q('#idGo'), v = q('#idBack').value.toUpperCase().replace(ABC, ''); if (b.disabled) return; if (v.length !== 22) { fail({ text: 'The code has 22 letters and numbers. This one has ' + v.length + '.' }); return; } busy(b, true);
      const was = me; try {
        if (me && STORE.dirty) await push();
        const id = v.slice(0, 6), secret = v.slice(6), r = await call('login', { id, secret }), save = r.save && g.clean(r.save); if (r.save && !save) throw { text: 'This save could not be read.' };
        me = { id, secret, name: r.name, wins: r.wins }; connect(); if (save) g.takeSave(save); else g.saveProgress(); AU.reveal(3); dlg.close(); toast('Welcome back, ' + me.name + '!');
      } catch (x) { me = was; busy(b, false); fail(x); }
    });
  }
  function askRename() {
    openDlg('Change name', '<form class="win id-form" id="idForm"><h3>Change name</h3>' + nameBox(me.name) + '<div class="dlg-foot"><button class="btn primary" type="submit" id="idGo">Save</button><button class="btn" type="button" id="dClose">Back</button></div></form>'); onDlg('#dClose', () => g.openMe()); q('#idName').select();
    q('#idForm').addEventListener('submit', async e => { e.preventDefault(); const b = q('#idGo'); busy(b, true); try { me.name = (await call('rename', { name: q('#idName').value })).name; keep(); g.changed(); g.openMe(); } catch (x) { busy(b, false); fail(x); } });
  }
  function askDelete() {
    openDlg('Delete my ID', '<div class="win"><h3>Delete your ID?</h3><p>Your name, ID and online save are deleted for good, and the secret code stops working. The game on this device stays.</p><p class="id-say" id="idSay" role="status"></p><div class="dlg-foot"><button class="btn" type="button" id="idDel">Delete for good</button><button class="btn primary" type="button" id="dClose">Keep it</button></div></div>'); onDlg('#dClose', () => g.openMe()).focus();
    onDlg('#idDel', async e => { const b = e.currentTarget; busy(b, true); try { await call('delete'); me = null; g.lsSet(KEY, ''); STORE.cloud = false; STORE.ref = null; STORE.uid = null; g.lsSet(ASKED, g.today()); g.saveProgress(); g.changed(); dlg.close(); toast('Your ID was deleted'); } catch (x) { busy(b, false); fail(x); } });
  }
  async function welcome(isNew, then) {                  // once at the start of a new game. Later at most once a day
    if (me || !(await ready(2500)) || g.lsGet(ASKED) === g.today() || dlg.open) { if (then) then(); return; } g.lsSet(ASKED, g.today()); askNew(isNew, then);
  }

  /* ---------- finding somebody to duel ---------- */
  let turn = 0;                                          // goes up with every new screen, so an old search stops by itself
  function lobby(team) {
    turn++; g.endGame(); openDlg('Duel a player', '<div class="panel-head"><h3>Duel a player</h3><button class="btn quiet" type="button" id="dClose">Close</button></div><div class="win"><button class="btn primary" type="button" id="onQuick">Find anyone</button><p>Meets the next player who is looking too.</p><hr><h4>Duel a friend</h4><button class="btn" type="button" id="onRoom">Make a code for a friend</button><form class="on-join" id="onJoin"><input id="onCode" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CODE" aria-label="Code from your friend"><button class="btn" type="submit" id="onGo">Join</button></form><p class="id-say" id="idSay" role="status"></p></div>');
    onDlg('#dClose', () => dlg.close()); onDlg('#onQuick', () => search(team)); onDlg('#onRoom', () => host(team));
    q('#onJoin').addEventListener('submit', async e => { e.preventDefault(); const b = q('#onGo'), n = turn; busy(b, true); try { await push(); const r = await call('join', { team: g.ids(team), lv: g.level(), room: q('#onCode').value.toUpperCase().replace(ABC, '') }); if (n === turn && dlg.open) begin(r.duel, team); else call('duel', { duel: r.duel, quit: true }).catch(() => {}); } catch (x) { busy(b, false); if (n === turn) fail(x); } });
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

  return { me: () => me, ref, connect, ready, push, welcome, askNew, askOld, askRename, askDelete, showCode, lobby, esc, call };
};
})();
