/* The admin panel for Ary and Takku. It only draws: with every single request the server checks the login and the code again.
   Player names, notes and saves come from strangers, so everything goes onto the page as text, never as HTML. */
(() => { 'use strict';
if (window.top !== window.self) { document.body.textContent = ''; return; }          // never inside another website
const KEY = 'supeggs.admin', ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', RAR = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'special'], app = document.getElementById('app'), askBox = document.getElementById('ask'), NAMES = Object.fromEntries(SUP.chars.map(c => [c.id, c.name]));
try { localStorage.removeItem(KEY); } catch (_) {}          // the first panel could keep the code on the phone, this one never does
let who = null; try { const v = JSON.parse(localStorage.getItem('supeggs.id')); if (v && v.id && v.secret) who = { id: v.id, secret: v.secret }; } catch (_) {}
let code = '', me = '', tab = 'home', turn = 0, at = '', to = '', here = null, old = false; try { code = sessionStorage.getItem(KEY) || ''; } catch (_) {}          // the code is forgotten when this tab or the app is closed. at: the page on the screen, to: the one that was asked for last. They differ only until it is there. here: how to load the page on the screen again, old: something in it was changed while another page was on its way
function h(tag, props, ...kids) { const e = document.createElement(tag); Object.entries(props || {}).forEach(([k, v]) => { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); }); kids.flat().forEach(c => { if (c != null && c !== false) e.append(c); }); return e; }
const WHY = { rude: 'Mean or rude', private: 'Asks for private things', adult: 'Sexual or scary', name: 'Bad name', cheat: 'Cheating or spam', other: 'Something else' };          // the same as in js/friends.js, and WHYS in api/index.py
const rand = n => [...crypto.getRandomValues(new Uint8Array(n))].map(v => ABC[v & 31]).join(''), num = v => Number(v || 0).toLocaleString('en-IN');
const when = t => (t ? new Date(t * 1000).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'never'), cap = s => s[0].toUpperCase() + s.slice(1);
let tT = 0; function toast(s) { const t = document.getElementById('toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => t.classList.remove('on'), 3200); }
async function call(what, data) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 15000); let b;
  try { b = await (await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({}, data, who, { op: 'admin', do: what, code })), signal: stop.signal })).json(); } catch (_) { throw { code: 'net', text: 'No connection. If you were sending something, check first if it arrived.' }; } finally { clearTimeout(t); }
  if (!b.ok) throw b; me = b.me; return b;
}
const OUT = ['admin', 'code', 'nocode', 'auth', 'slow'], trouble = x => { if (OUT.includes(x.code)) { forget(); door(x.text); } else toast(x.text || 'Something went wrong.'); };
const run = (b, fn) => async e => { if (e) e.preventDefault(); if (b.disabled) return; b.disabled = true; const p = at; try { await fn(() => { if (p === at && p !== to) old = true; return p === to; }); } catch (x) { trouble(x); } finally { b.disabled = false; } };          // p: the page with this button. fn can ask if it is still open. Whoever tapped on something else in the meantime is not pulled back. This page is old then, for as long as the other one has not come
const btn = (text, fn, cls) => { const b = h('button', { type: 'button', class: 'btn ' + (cls || '') }, text); b.addEventListener('click', run(b, fn)); return b; };
function sure(title, text, yes, danger) {              // big things are asked twice
  return new Promise(ok => { let v = false; const no = h('button', { type: 'button', class: 'btn', onclick: () => askBox.close() }, 'Cancel'); askBox.replaceChildren(h('div', {}, h('h2', { id: 'askT' }, title), h('p', {}, text), h('div', { class: 'row' }, no, h('button', { type: 'button', class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => { v = true; askBox.close(); } }, yes)))); askBox.onclose = () => ok(v); askBox.showModal(); no.focus(); });
}
function typed(title, text, name, yes) {                 // for what cannot be undone: the name has to be typed. Gives back what was typed, or null
  return new Promise(ok => { let v = null; const i = h('input', { maxlength: 40, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' }), go = h('button', { type: 'submit', class: 'btn danger', disabled: true }, yes), same = s => s.trim().normalize('NFKC').toLowerCase(); i.addEventListener('input', () => { go.disabled = same(i.value) !== same(name); });
    const f = h('form', { class: 'stack' }, h('h2', { id: 'askT' }, title), h('p', {}, text), h('label', {}, 'Type ' + name + ' to confirm', i), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: () => askBox.close() }, 'Cancel'), go)); f.addEventListener('submit', e => { e.preventDefault(); if (!go.disabled) { v = i.value; askBox.close(); } }); askBox.replaceChildren(f); askBox.onclose = () => ok(v); askBox.showModal(); i.focus(); });
}
function forget() { code = at = to = ''; here = null; old = false; turn++; if (askBox.open) askBox.close(); try { sessionStorage.removeItem(KEY); } catch (_) {} }
const toGame = () => h('a', { class: 'btn', href: '/' }, 'To the game');

/* ---------- the door ---------- */
function door(msg) {
  if (!who) { app.replaceChildren(h('section', { class: 'card' }, h('h2', {}, 'Log in to the game first'), h('p', {}, 'This page opens only for Ary and Takku. Log in with your ID name in the game, then come back from your player page.'), h('div', { class: 'row' }, toGame()))); return; }
  const i = h('input', { type: 'password', maxlength: 200, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', id: 'code' }), go = h('button', { class: 'btn primary', type: 'submit' }, 'Open'), say = h('p', { class: 'say', role: 'status' }, msg || ''), see = h('button', { class: 'btn quiet', type: 'button', onclick: () => { const on = i.type === 'password'; i.type = on ? 'text' : 'password'; see.textContent = on ? 'Hide' : 'Show'; } }, 'Show');
  const f = h('form', { class: 'card' }, h('h2', {}, 'Admin panel'), h('p', {}, 'Only for Ary and Takku.'), h('label', { for: 'code' }, 'Admin code', h('span', { class: 'pw' }, i, see)), say, h('div', { class: 'row' }, go, toGame()));
  f.addEventListener('submit', async e => {
    e.preventDefault(); if (go.disabled) return; if (!i.value.trim()) { say.textContent = 'Type the admin code first.'; return; } go.disabled = true; say.textContent = ''; code = i.value.trim();
    try { const d = await call('home', { hello: true }); try { sessionStorage.setItem(KEY, code); } catch (_) {} tab = 'home'; at = to = 'home '; here = [tab, TABS.home[1], TABS.home[2]]; home(d); } catch (x) { code = ''; go.disabled = false; say.textContent = x.text || 'Something went wrong.'; i.select(); }
  });
  app.replaceChildren(f); i.focus();
}

/* ---------- the frame ---------- */
const TABS = { home: ['Home', () => call('home'), d => home(d)], players: ['Players', () => call('players', { q: '' }), d => players(d, '')], gifts: ['Gifts', () => call('home'), d => gifts(d)], log: ['History', () => call('log'), d => log(d)] };
async function go(t, get, draw, id = '') {                // id: which player or report. An answer that comes late never pulls back from what was tapped after it
  const n = ++turn, p = t + ' ' + id; let d; to = p; try { d = await get(); } catch (x) { if (n === turn) { to = at; if (old && here && p !== at) go(...here).catch(() => {}); } throw x; } if (n === turn) { tab = t; at = p; here = [t, get, draw, id]; old = false; draw(d); }          // no other page came, so this one stays. When it is old, it is loaded again
}
const show = t => go(t, TABS[t][1], TABS[t][2]);
function frame(...cards) {
  app.replaceChildren(h('header', { class: 'ad-top' }, h('h1', {}, 'Hello, ' + me + '!'), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn quiet', onclick: () => { forget(); location.href = '/'; } }, 'Leave'))),
    h('nav', { class: 'ad-tabs', 'aria-label': 'Admin' }, Object.entries(TABS).map(([k, v]) => { const b = h('button', { type: 'button', 'aria-current': k === tab ? 'page' : null }, v[0]); b.addEventListener('click', run(b, () => show(k))); return b; })), ...cards.filter(Boolean)); scrollTo(0, 0);
}
const box = ns => h('div', { class: 'nums' }, ns.map(([n, s]) => h('div', {}, h('b', {}, String(n)), s)));
const row = p => h('li', {}, h('span', {}, h('b', {}, p.name), ' ', p.boss ? h('span', { class: 'tag' }, 'admin') : null, ' ', p.ban ? h('span', { class: 'tag bad' }, 'banned') : p.on ? h('span', { class: 'tag on' }, 'plays now') : null, h('br'), h('span', { class: 'sm' }, 'Level ' + p.lv + ', ' + (p.on ? 'joined ' + when(p.at) : 'last played ' + when(p.seen)))), btn('Open', () => open(p.id), 'quiet'));

/* ---------- Home ---------- */
function usage(d) {                                     // how much of the database's month is used, and if it will be enough. The days before today show the pace
  const now = new Date(Date.now() + 19800000), left = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate() - now.getUTCDate(), L = d.days.slice(1).map(v => v.used).filter(Boolean), pace = L.reduce((a, b) => a + b, 0) / (L.length || 1), short = d.used + pace * left > d.most, much = d.used >= d.most * .8;
  const last = new Date(Date.now() + Math.max(0, d.most - d.used) / (pace || 1) * 86400000).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
  return [h('li', {}, 'Database, this month', h('span', { class: 'tag ' + (short || much ? 'bad' : 'on') }, much ? 'nearly full' : short ? 'not enough' : 'fine')),
    [h('progress', { max: d.most, value: Math.min(d.used, d.most), 'aria-label': 'Used this month' }), h('p', { class: 'sm' }, 'About ' + num(d.used) + ' of ' + num(d.most) + ' commands are used. ' + (!L.length ? 'Tomorrow this also says if it is enough for the month.' : short ? 'At this pace they are used up around ' + last + '. Then nobody can play online until the next month.' : 'At this pace they last for the whole month.') + ' The exact number is in Upstash.')]];
}
function home(d) {
  const t = d.days[0], [line, more] = usage(d), reports = h('section', { class: 'card' }, h('h2', {}, 'Reports'), d.told.length ? h('ul', { class: 'list' }, d.told.map(told)) : h('p', { class: 'sm' }, 'None right now. When a player reports somebody, you find it here.'), d.reports > d.told.length ? h('p', { class: 'sm' }, 'The newest ' + d.told.length + ' of ' + num(d.reports) + '.') : null);
  frame(d.reports ? reports : null,
    h('section', { class: 'card' }, h('h2', {}, 'Today'), box([[num(d.players), 'players'], [num(d.online), 'playing now'], [num(t.played), 'played today'], [num(t.new), 'new today'], [num(t.duels), 'online duels today']])),
    h('section', { class: 'card' }, h('h2', {}, 'The last 7 days'), h('table', {}, h('thead', {}, h('tr', {}, ['Day', 'New', 'Played', 'Duels', 'Database'].map(s => h('th', { scope: 'col' }, s)))), h('tbody', {}, d.days.map(v => h('tr', {}, h('td', {}, new Date(v.day + 'T12:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })), h('td', {}, num(v.new)), h('td', {}, num(v.played)), h('td', {}, num(v.duels)), h('td', {}, num(v.used)))))), h('p', { class: 'sm' }, 'Only players with an ID count. Played and Duels are counted since the panel went in. Database is about how many commands were used that day. Days change at midnight in India.')),
    d.reports ? null : reports,
    h('section', { class: 'card' }, h('h2', {}, 'Is everything running?'), h('ul', { class: 'list' }, h('li', {}, 'Server and database', h('span', { class: 'tag ' + (d.ms < 1500 ? 'on' : 'bad') }, d.ms < 1500 ? 'fine' : 'slow, ' + num(d.ms) + ' ms')), h('li', {}, 'Phone notifications', h('span', { class: 'tag ' + (d.bell ? 'on' : 'bad') }, d.bell ? 'fine' : 'off')), line), more),
    h('section', { class: 'card' }, h('h2', {}, 'Newest players'), d.newest.length ? h('ul', { class: 'list' }, d.newest.map(row)) : h('p', { class: 'sm' }, 'Nobody has made an ID yet.')));
}

/* ---------- Reports: what players tell us about others ---------- */
const whys = r => r.why.flatMap(w => [h('span', { class: 'tag bad' }, WHY[w] || w), ' ']), look = rid => go('home', () => call('report', { rid }), report, rid);
const told = r => h('li', {}, h('span', {}, h('b', {}, r.name), ' ', whys(r), r.gone ? h('span', { class: 'tag' }, 'deleted') : null, h('br'), h('span', { class: 'sm' }, 'from ' + r.from + ', ' + when(r.t))), btn('Open', async () => { const n = turn + 1; try { await look(r.id); } catch (x) { if (x.code === 'nobody' && turn === n) await show('home'); throw x; } }, 'quiet'));          // nobody: the other one of you has closed it in the meantime
function report(d) {                                     // one report with everything in it, and what can be done about it
  const r = d.report, p = d.player, again = () => look(r.id), name = p ? p.name : r.name;
  frame(h('section', { class: 'card' }, h('h2', {}, name), h('p', {}, whys(r), p ? null : h('span', { class: 'tag' }, 'deleted')), h('p', { class: 'sm' }, 'Reported by ' + r.from + ', ' + when(r.t) + '.' + (name !== r.name ? ' The name was ' + r.name + ' then.' : '') + (p ? '' : ' The ID is deleted, so all you can do is close this.')),
      r.text.length ? r.text.map(t => h('blockquote', {}, t)) : h('p', { class: 'sm' }, r.from + ' wrote nothing about it.'),
      h('div', { class: 'row' }, btn('Close report', async on => {
        if (!(await sure('Close this report?', 'Do this when you are finished with it. The report is deleted, and only a line in the history stays.', 'Close it'))) return; try { await call('done', { rid: r.id }); } catch (x) { if (x.code !== 'nobody') throw x; } if (on()) await show('home'); toast('The report is closed.'); }, 'primary'), p ? btn('Open player', () => open(p.id)) : null)),
    h('section', { class: 'card' }, h('h2', {}, 'Their chat'), r.chat.length ? h('ul', { class: 'list' }, r.chat.map(([theirs, t, s]) => h('li', {}, h('span', {}, h('b', {}, theirs ? name : r.from), ' ', h('span', { class: 'sm' }, when(t)), h('br'), s)))) : h('p', { class: 'sm' }, 'No messages came with this report.')),
    ...(!p ? [] : p.boss ? [h('section', { class: 'card' }, h('p', { class: 'sm' }, 'This is an admin. Admins cannot be banned or removed.'))] : [nameCard(p, again), banCard(p, again)]), h('div', {}, btn('Back to Home', () => show('home'))));
}
function nameCard(p, again) {                            // for an ID name that breaks the rules
  return h('section', { class: 'card' }, h('h2', {}, 'Take the name away'), p.lost ? h('p', { class: 'sm' }, 'This is done. The player can pick a new name for free.') : [h('p', { class: 'sm' }, 'For a bad ID name. The player is called Player and a number at once, and can pick a new name for free. Nobody can have the old name again, and nothing else changes.'), h('div', {}, btn('Take it away', async on => {
    if (!(await sure('Take the name ' + p.name + ' away?', 'The player gets a plain name at once. You cannot give the old one back.', 'Take it away', true))) return; const r = await call('rename', { pid: p.id, sure: true }); if (on()) await again(); toast('The player is called ' + r.name + ' now.'); }, 'danger'))]);
}

/* ---------- Players ---------- */
function players(d, q) {
  const i = h('input', { type: 'search', maxlength: 14, value: q, autocomplete: 'off', spellcheck: 'false', placeholder: 'Part of a name' }), b = h('button', { class: 'btn primary', type: 'submit' }, 'Find'), f = h('form', { class: 'row' }, h('label', {}, 'ID name', i), b); f.addEventListener('submit', run(b, async () => { const v = i.value.trim(); await go('players', () => call('players', { q: v }), d => players(d, v)); }));
  frame(h('section', { class: 'card' }, h('h2', {}, 'Players'), f, h('p', { class: 'sm' }, q ? (d.found === 1 ? '1 player found' : num(d.found) + ' players found') : num(d.found) + ' in all, the last to play first.' + (d.found > d.list.length ? ' Showing ' + d.list.length + '.' : '')), d.list.length ? h('ul', { class: 'list' }, d.list.map(row)) : null));
}
const open = pid => go('players', () => call('player', { pid }), player, pid);
function player(p) {
  const got = Object.entries(p.found), again = () => open(p.id);
  frame(h('section', { class: 'card' }, h('h2', {}, p.name), h('p', {}, p.boss ? h('span', { class: 'tag' }, 'admin') : null, ' ', p.on ? h('span', { class: 'tag on' }, 'plays now') : h('span', { class: 'sm' }, 'Last played ' + when(p.seen))), box([[p.lv, 'level'], [got.length + ' / ' + SUP.chars.length, 'characters'], [num(p.kaudi), 'Kaudi'], [num(p.gems), 'Gems'], [num(p.hearts), 'Hearts'], [num(p.wins), 'online wins'], [num(p.friends), 'friends']]),
      h('p', { class: 'sm' }, 'ID made ' + when(p.at) + '. ' + (p.pass ? 'Has a password.' : 'Has no password yet.') + ' Notifications are ' + (p.bell ? 'on.' : 'off.') + ' The numbers are from the last online save.'), h('p', {}, h('b', {}, 'Eggs in the bag: '), what({ eggs: p.eggs }) || 'none'), h('details', {}, h('summary', {}, 'Characters'), h('p', {}, got.length ? got.map(([i, n]) => (NAMES[i] || i) + (n > 1 ? ' ×' + n : '')).join(', ') : 'None yet.'))),
    h('section', { class: 'card' }, h('h2', {}, 'Send a gift'), giftForm(p.id, p.name, again)), p.gifts.length ? h('section', { class: 'card' }, h('h2', {}, 'Not opened yet'), h('ul', { class: 'list' }, p.gifts.map(g => giftRow(g, p.id, again)))) : null,
    p.boss ? null : nameCard(p, again), p.boss ? null : banCard(p, again),
    p.boss ? h('section', { class: 'card' }, h('p', { class: 'sm' }, 'This is an admin. Admins cannot be banned or removed.')) : h('section', { class: 'card' }, h('h2', {}, 'Remove this player'), h('p', { class: 'sm' }, 'Deletes the ID, the online game, friends and chats for good. The name is free again. The game on their phone stays, and they can make a new ID.'), h('div', {}, btn('Delete player', async on => {
      const name = await typed('Delete ' + p.name + '?', 'This cannot be undone, and we cannot bring the online game back.', p.name, 'Delete'); if (name === null) return; await call('remove', { pid: p.id, name, sure: true }); if (on()) await show('players'); toast(p.name + ' was removed.'); }, 'danger'))),
    h('div', {}, btn('Back to all players', () => show('players'))));
}

function banCard(p, again) {                            // no online play for some time
  if (p.ban) return h('section', { class: 'card' }, h('h2', {}, 'Banned'), h('p', {}, 'Until ', h('b', {}, when(p.ban.until)), ', by ' + p.ban.by + '.' + (p.ban.why ? ' Reason: ' + p.ban.why : '')), h('div', {}, btn('End the ban now', async on => { if (!(await sure('End the ban?', p.name + ' can play again at once.', 'End it'))) return; await call('ban', { pid: p.id, hours: 0, sure: true }); if (on()) await again(); toast('The ban is over.'); }, 'primary')));
  const T = [[1, '1 hour'], [24, '1 day'], [72, '3 days'], [168, '7 days'], [720, '30 days']], time = h('select', {}, T.map(([n, s]) => h('option', { value: n, selected: n === 24 }, s))), why = h('input', { maxlength: 120, placeholder: 'Rude messages' }), go = h('button', { class: 'btn danger', type: 'submit' }, 'Ban player'), f = h('form', { class: 'stack' }, h('label', {}, 'How long', time), h('label', {}, 'Reason, the player can read it', why), h('div', {}, go));
  f.addEventListener('submit', run(go, async on => { const len = T.find(t => t[0] === +time.value)[1]; if (!(await sure('Ban ' + p.name + ' for ' + len + '?', 'They cannot play, chat or duel until it is over. Nothing is deleted, and you can end it early.', 'Ban', true))) return; await call('ban', { pid: p.id, hours: +time.value, why: why.value, sure: true }); if (on()) await again(); toast(p.name + ' is banned for ' + len + '.'); }));
  return h('section', { class: 'card' }, h('h2', {}, 'Ban for a while'), h('p', { class: 'sm' }, 'The game shows a ban screen until the time is over. It ends by itself and nothing is lost.'), f);
}

/* ---------- Gifts ---------- */
const what = g => [g.kaudi > 0 && num(g.kaudi) + ' Kaudi', g.gems > 0 && num(g.gems) + (g.gems > 1 ? ' Gems' : ' Gem'), ...RAR.filter(r => (g.eggs || {})[r] > 0).map(r => g.eggs[r] + ' ' + cap(r) + (g.eggs[r] > 1 ? ' eggs' : ' egg'))].filter(Boolean).join(', ');
function giftForm(pid, name, done) {                   // pid 'all': everybody
  const sent = new Map(), all = pid === 'all', f = (k, label, max) => { const i = h('input', { type: 'number', inputmode: 'numeric', min: 0, max, step: 1, placeholder: '0' }); return [k, i, h('label', {}, label, i)]; }, main = [f('kaudi', 'Kaudi, up to 1,00,000', 100000), f('gems', 'Gems, up to 500', 500)], eggs = RAR.map(r => f(r, cap(r), 10)), note = h('input', { maxlength: 120, placeholder: 'Thank you for playing!' }), go = h('button', { class: 'btn primary', type: 'submit' }, all ? 'Send to everyone' : 'Send gift'), val = a => Object.fromEntries(a.map(([k, i]) => [k, Math.floor(+i.value) || 0]).filter(v => v[1] > 0));
  const form = h('form', { class: 'stack' }, h('div', { class: 'row' }, main.map(m => m[2])), h('details', {}, h('summary', {}, 'Eggs, up to 10 of each'), h('div', { class: 'eggs' }, eggs.map(m => m[2]))), h('label', {}, 'Note, if you like', note), h('div', {}, go));
  form.addEventListener('submit', run(go, async on => {
    const v = val(main), e = val(eggs), w = what(Object.assign({ eggs: e }, v)), now = JSON.stringify([v, e, note.value]), had = sent.has(now), other = sent.size > (had ? 1 : 0); if (!w) { toast('Put something in the gift first.'); return; }
    if (!(await sure(all ? 'Send to everyone?' : 'Send this gift?', w + (all ? ' for every player who has an ID now.' : ' for ' + name + '.') + (other ? ' Careful: the gift before this one may have arrived too, although it did not look like it. Better cancel, open this page again and look at the gifts that are not opened yet.' : '') + ' Once it is opened you cannot take it back.', 'Send'))) return; if (!had) sent.set(now, rand(8));
    try { await call('gift', Object.assign({ pid, gid: sent.get(now), eggs: e, note: note.value, sure: true }, v)); } catch (x) { if (!had && !['net', 'broken', 'full'].includes(x.code)) sent.delete(now); throw x; } if (on()) await done(); toast(all ? 'Sent! Players get it when they next open the game.' : 'Sent!');          // sent: every gift that may be there already, because no answer came, because the database had no room left for the line in the history, or because this page could not be loaded again after it, with its gid. So trying the same again never sends two. Another gift has a gid of its own, or it would only seem to be sent
  })); return form;
}
const giftRow = (g, pid, done) => h('li', {}, h('span', {}, h('b', {}, what(g)), g.note ? ' “' + g.note + '”' : '', h('br'), h('span', { class: 'sm' }, 'from ' + g.by + ', open until ' + when(g.until))), btn('Take back', async on => { if (!(await sure('Take it back?', 'Whoever has opened it already keeps it.', 'Take back', true))) return; const r = await call('takeback', { pid, gid: g.id }); if (on()) await done(); toast(r.gone === false ? 'Too late, it was opened already.' : 'Taken back.'); }, 'quiet'));
function gifts(d) {
  const again = () => show('gifts'); frame(h('section', { class: 'card' }, h('h2', {}, 'Gift to everyone'), h('p', { class: 'sm' }, 'For everybody who has an ID now. They have 14 days to open the game and get it. For one player, open them under Players.'), giftForm('all', '', again)),
    h('section', { class: 'card' }, h('h2', {}, 'Open gifts to everyone'), d.gifts.length ? h('ul', { class: 'list' }, d.gifts.map(g => giftRow(g, 'all', again))) : h('p', { class: 'sm' }, 'None right now.')));
}

/* ---------- History ---------- */
function log(d) { frame(h('section', { class: 'card' }, h('h2', {}, 'History'), h('p', { class: 'sm' }, 'Everything done here, the newest first.'), d.log.length ? h('ul', { class: 'list' }, d.log.map(l => h('li', {}, h('span', {}, h('b', {}, l.who), ' ' + l.what + (l.name ? ' (' + l.name + ')' : ''), h('br'), h('span', { class: 'sm' }, when(l.t)))))) : h('p', { class: 'sm' }, 'Nothing yet.'))); }

if (who && code) { app.replaceChildren(h('p', { style: 'color:#FFF3DF' }, 'Opening…')); show('home').catch(x => { forget(); door(x.text); }); } else door();
})();
