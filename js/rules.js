/* The rules: everything a player can do, and what comes of it. Nothing is drawn here.
   With an ID the phone does it here at once, tells the server, and the server does it again by the same rules with its own clock (api/index.py, "the rules of the game"). What the server says counts.
   So whoever changes something here changes it there too. tools/check_rules.py lets both sides play the same games and compares them.
   d: the game of one player. q in it is luck that is already decided: the next nest eggs, who is in the next eggs of each rarity, the next chests, and the next tickets for the daily wheel. For a player with an ID only the server adds to it. */
(() => { 'use strict';
const CFG = SUP.config, CHARS = SUP.chars, IDS = CHARS.map(c => c.id), CH = Object.fromEntries(CHARS.map(c => [c.id, c])), PALS = SUP.friends, PIECE = Object.fromEntries(SUP.outfits.map(p => [p.id, p])), GUESTS = SUP.guests, RAR = Object.keys(CFG.nestOdds), PL = CFG.player, XPS = PL.xp;
const HOUR = 3600e3, DAY = 864e5, WARM = CFG.nestHours * HOUR, TILL = CFG.tillHours * HOUR, PLACES = 5, QUICK = 4000, QUICK_DUEL = 1500, NETS = 20, GAMES = ['beat', 'order', 'quiz', 'pairs', 'pattern'], ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const AHEAD = { common: 12, uncommon: 8, rare: 8, epic: 4, legendary: 3, mythic: 3, special: 2 }, NESTS = 9, CHESTS = 12, SPINS = 3, TICKETS = 100000;

/* ---------- days: they change at midnight where the player lives. A day that was used once never comes back, so turning the clock gives nothing ---------- */
const dayNo = (d, t) => Math.floor((t + d.p.z * 60000) / DAY), dayText = n => new Date(n * DAY).toISOString().slice(0, 10), dayKey = (d, t) => dayText(dayNo(d, t)), weekKey = (d, t) => { const n = dayNo(d, t); return dayText(n - (n + 3) % 7); };          // weekKey: the Monday of that week
const nextDay = (d, t) => (dayNo(d, t) + 1) * DAY - d.p.z * 60000, weekLeft = (d, t) => 7 - (dayNo(d, t) + 3) % 7, opened = (d, t) => (d.p.day >= dayKey(d, t) ? d.p.opened : 0), soFar = (d, t, what) => (d.x.mDay >= dayKey(d, t) ? d.x[what] : 0);

const xpFor = n => (n - 1) * PL.base + PL.step * n * (n - 1) / 2, levelAt = xp => { let n = 1; while (n < PL.max && xp >= xpFor(n + 1)) n++; return n; }, isOpen = (d, part) => d.x.open.includes(part) || levelAt(d.x.xp) >= PL.unlock[part];
const palOf = id => { const p = PALS.find(q => q.ids.includes(id)); return p ? p.ids[p.ids[0] === id ? 1 : 0] : null; }, count = o => Object.keys(o).length, sum = o => Object.values(o).reduce((a, b) => a + b, 0);
function addXp(d, n) { const was = levelAt(d.x.xp); d.x.xp += n; d.w.kaudi += (levelAt(d.x.xp) - was) * PL.kaudi; }

/* ---------- luck. Only used for a game without an ID ---------- */
function randInt(n) {                                 // fair whole number from 0 to n - 1
  const lim = Math.floor(4294967296 / n) * n, a = new Uint32Array(1); do { crypto.getRandomValues(a); } while (a[0] >= lim); return a[0] % n;
}
const code = n => Array.from({ length: n }, () => ABC[randInt(32)]).join('');
function weighted(w) { let n = randInt(Object.values(w).reduce((a, b) => a + b)); for (const k in w) { if (n < w[k]) return k; n -= w[k]; } }
function nestEgg(p) {                                 // p.pity: how many in a row were below Epic
  let r = weighted(CFG.nestOdds), good = RAR.indexOf(r) >= 3; if (++p.pity >= CFG.nestGuarantee && !good) { r = 'epic'; good = true; } if (good) p.pity = 0; return r;
}
function chest() {                                    // 0 for no chest, 100 and more for so much Kaudi, 1 to 3 for an egg
  const c = CFG.chest; if (randInt(10000) >= CFG.play.chest * 10000) return 0; if (weighted(c.kind) === 'kaudi') return c.kaudi[0] + randInt(c.kaudi[1] - c.kaudi[0] + 1); return 1 + Object.keys(c.egg).indexOf(weighted(c.egg));
}
const hearts = d => { if (!Number.isInteger(d.w.hearts)) d.w.hearts = d.w.gems; };          // games from before version 39 have no Hearts yet. Once they get as many as they have Gems, and the Gems stay
function fill(d) {
  hearts(d); const q = d.q; while (q.n.length < NESTS) q.n.push(nestEgg(d.p)); for (const r in AHEAD) { const L = q.in[r] || (q.in[r] = []); while (L.length < AHEAD[r]) L.push(randInt(60)); } while (q.h.length < CHESTS) q.h.push(chest());
  const W = q.w || (q.w = []); while (W.length < SPINS) W.push(randInt(TICKETS));          // games from before version 39 have none yet
}
const prizeOf = n => { for (const g of CFG.wheel.prizes) { if (n < g.w) return g; n -= g.w; } };          // what a ticket for the daily wheel wins. The number, from 0 to 99999, is also the place where the wheel stops
const nextSpin = d => (d.x.spin ? d.x.spin + CFG.wheel.hours * HOUR : 0);

/* ---------- things that happen by themselves ---------- */
function arrive(d, t) {                               // lets every nest egg arrive that is due by now, and says how many did
  const p = d.p, q = d.q.n, size = CFG.nestSize; let n = 0; if (p.nest.length < size) { if (!p.nextAt || p.nextAt > t + WARM) p.nextAt = t + WARM; while (p.nest.length < size && t >= p.nextAt && q.length) { p.nest.push(q.shift()); p.nextAt += WARM; n++; } } if (p.nest.length >= size) p.nextAt = 0; return n;
}
const pay = jobs => jobs.reduce((a, id) => a + (id ? CFG.wage[CH[id].r] * (100 + (jobs.includes(palOf(id)) ? Math.round(CFG.friendBonus * 100) : 0)) : 0), 0);          // what the team earns in an hour, in hundredths of a Kaudi
function settle(d, t) {                               // counts what the café earned since last time, so call it before anyone changes jobs
  const c = d.c, w = pay(c.jobs), dt = Math.max(0, Math.min(t - c.at, TILL - c.ms)); c.at = t; if (w) { c.sum += Math.floor(w * dt / 100); c.ms += dt; }
}
let out = null;                                       // what to tell the player about the thing that is being done
function hire(d, id, t) { const J = d.c.jobs; if (J.includes(null) && !J.includes(id)) { settle(d, t); J[J.indexOf(null)] = id; out.job = id; } }
function pages(d) { RAR.forEach(r => { if (r !== 'special' && !d.x.pages.includes(r) && CHARS.every(c => c.r !== r || d.found[c.id])) { d.x.pages.push(r); d.w.gems += CFG.pageGems; out.news.push({ page: r }); } }); }
function tally(d, what, t, game) {                    // counts an opened egg or a won game, with everything that hangs on it: XP, the days of the week and the missions
  const x = d.x, w = d.w, day = dayKey(d, t), wk = weekKey(d, t);
  if (day > x.mDay) Object.assign(x, { mDay: day, opens: 0, wins: 0, duels: 0, kinds: [], done: [] });
  if (day > x.wLast) { if (x.week !== wk) { x.week = wk; x.wDays = 0; } x.wLast = day; if (++x.wDays === CFG.weekDays) { w.gems += CFG.weekGems; w.hearts += CFG.weekHearts; out.news.push({ week: true }); } }
  x[what]++; if (what !== 'opens') { const c = what === 'wins' ? CFG.play : CFG.duel; addXp(d, x[what] > c.most ? 0 : x[what] > c.winsPerDay ? XPS.fun : what === 'wins' ? XPS.game : XPS.duel); }
  if (game && !x.kinds.includes(game)) x.kinds.push(game);
  CFG.missions.forEach(m => { if (!x.done.includes(m.id) && (m.what === 'kinds' ? x.kinds.length : x[m.what]) >= m.goal) { x.done.push(m.id); w.kaudi += m.kaudi; addXp(d, XPS.mission); out.news.push({ mission: m }); } });
  if (!x.done.includes('all') && CFG.missions.every(m => x.done.includes(m.id))) { x.done.push('all'); x.crumbs += CFG.missionBonusCrumbs; out.news.push({ all: true }); }
}
function inside(d, r, luck, nest, tour) {             // who is in this egg. The story of the first three eggs chooses the first and the third, and nobody comes twice in it
  const all = IDS.filter(i => CH[i].r === r), miss = all.filter(i => !d.found[i]), g = d.x.g; let L = [];
  if (tour && nest && g === 0) L = miss.filter(i => PALS[0].ids.includes(i)); else if (tour && nest && g === 4) L = miss.filter(i => d.found[palOf(i)]);
  if (!L.length) L = (r === 'special' || tour) && miss.length ? miss : all; return L[luck % L.length];
}
function duelWon(d, t) { out.paid = soFar(d, t, 'duels') < CFG.duel.winsPerDay; if (out.paid) d.w.kaudi += CFG.duel.kaudi; tally(d, 'duels', t); }

/* ---------- everything a player can do. Each one gives true, or false when it is not allowed, and then nothing has changed. a: what it is about, t: when ---------- */
const DO = {
  open(d, a, t) {                                     // n: from the nest, otherwise r from the bag
    const p = d.p, x = d.x, nest = !!a.n, r = nest ? p.nest[0] : a.r; if (!RAR.includes(r) || !nest && !(d.inv[r] >= 1) || opened(d, t) >= CFG.eggsPerDay || !canOpen(d, r)) return false;
    const tour = x.g < 9 && x.g % 2 === 0, id = inside(d, r, d.q.in[r].shift(), nest, tour), had = d.found[id] || 0; out.id = id; out.fresh = !had; out.crumbs = had ? CFG.crumbs[r] : 0; x.crumbs += out.crumbs;
    addXp(d, XPS.egg[r] + (had ? 0 : XPS.fresh)); p.opened = opened(d, t) + 1; const day = dayKey(d, t); if (day > p.day) p.day = day; if (nest) { p.nest.shift(); arrive(d, t); } else d.inv[r]--;
    d.found[id] = had + 1; if (!had) hire(d, id, t); tally(d, 'opens', t); pages(d); if (tour) x.g++; return true;
  },
  win(d, a, t) {                                      // g: which mini game
    const x = d.x, p = d.p; if (!GAMES.includes(a.g) || t < x.wAt + QUICK) return false; x.wAt = t; out.paid = soFar(d, t, 'wins') < CFG.play.winsPerDay;
    if (out.paid) {
      d.w.kaudi += CFG.play.kaudi; if (p.nextAt) { p.nextAt -= CFG.play.warmMinutes * 60000; out.warm = true; out.born = arrive(d, t); }
      const h = d.q.h.length ? d.q.h.shift() : 0; if (h >= 100) { d.w.kaudi += h; out.chest = { kaudi: h }; } else if (h) { const r = Object.keys(CFG.chest.egg)[h - 1]; d.inv[r] = (d.inv[r] || 0) + 1; out.chest = { egg: r }; }
    }
    tally(d, 'wins', t, a.g); return true;
  },
  vis(d, a, t) { if (!isOpen(d, 'duels') || count(d.found) < 3 || t < d.x.dAt + QUICK_DUEL) return false; d.x.dAt = t; duelWon(d, t); return true; },          // a duel won against a café visitor
  net(d, a, t) {                                      // a duel against a real player. d: which one, end: how it ended. The server asks its referee instead
    const x = d.x; if (!a.d || x.nets.includes(a.d) || !['won', 'lost', 'left'].includes(a.end)) return false; x.nets = x.nets.concat(a.d).slice(-NETS);
    if (a.end === 'won') { if (soFar(d, t, 'duels') < CFG.duel.most) addXp(d, XPS.online); duelWon(d, t); } else if (a.end === 'lost') addXp(d, XPS.tried); return true;
  },
  coll(d, a, t) { const c = d.c; settle(d, t); const n = Math.floor(c.sum / HOUR); if (n < 1) return false; d.w.kaudi += n; c.sum -= n * HOUR; c.ms = 0; out.n = n; return true; },          // empties the till
  jobs(d, a, t) { const L = a.l, who = Array.isArray(L) ? L.filter(Boolean) : []; if (!Array.isArray(L) || L.length !== PLACES || who.some(i => !d.found[i]) || new Set(who).size !== who.length) return false; settle(d, t); d.c.jobs = L.map(i => i || null); return true; },
  pals(d, a) { const p = PALS.find(q => q.id === a.id); if (!p || d.x.friends.includes(p.id) || !p.ids.every(i => d.c.jobs.includes(i))) return false; d.x.friends.push(p.id); return true; },          // two best friends were found
  gift(d, a, t) {
    const x = d.x, day = dayKey(d, t); if (day <= x.giftDay) return false; const g = CFG.gifts[x.gift % CFG.gifts.length]; x.gift++; x.giftDay = day; addXp(d, XPS.gift); out.gift = g;
    if (g.egg) d.inv[g.egg] = (d.inv[g.egg] || 0) + 1; else for (const k in g) d.w[k] += g[k]; return true;
  },
  spin(d, a, t) {                                     // the daily wheel. The ticket was drawn before, so nobody can choose
    const L = d.q.w || []; if (!isOpen(d, 'wheel') || !L.length || t < nextSpin(d)) return false; const n = L.shift(), g = prizeOf(n); d.x.spin = t; out.at = n; out.prize = g;
    if (g.egg) d.inv[g.egg] = (d.inv[g.egg] || 0) + 1; else if (g.crumbs) d.x.crumbs += g.crumbs; else ['kaudi', 'gems', 'hearts'].forEach(k => { d.w[k] += g[k] || 0; }); return true;
  },
  buy(d, a) { const r = a.r, k = r === 'special' ? 'hearts' : 'kaudi', n = r === 'special' ? CFG.specialHearts : CFG.eggPrice[r]; if (!n || d.w[k] < n || !isOpen(d, 'shop')) return false; d.w[k] -= n; d.inv[r] = (d.inv[r] || 0) + 1; return true; },
  piece(d, a) { const p = PIECE[a.id]; if (!p || d.x.own.includes(p.id) || !isOpen(d, 'clothes')) return false; const n = priceOf(d, p); if (d.w.kaudi < n) return false; d.w.kaudi -= n; d.x.own.push(p.id); return true; },
  wear(d, a) {                                        // id: who, s: where, p: what, '' takes it off
    const x = d.x, s = a.s, k = a.p || ''; if (!d.found[a.id] || !['hat', 'face', 'back', 'suit'].includes(s) || k && (!x.own.includes(k) || PIECE[k].slot !== s)) return false;
    const w = Object.assign({}, x.wear[a.id]); delete w[s]; if (k) w[s] = k; delete x.wear[a.id]; if (count(w)) x.wear[a.id] = w; return true;
  },
  up(d, a) { const x = d.x, n = x.lv[a.id] || 1; if (!d.found[a.id] || n >= CFG.level.max) return false; const cost = n * CFG.level.step[CH[a.id].r]; if (x.crumbs < cost) return false; x.crumbs -= cost; x.lv[a.id] = n + 1; return true; },
  make(d, a, t) { const c = CH[a.id], cost = c && CFG.makeCost[c.r]; if (!cost || d.found[a.id] || d.x.crumbs < cost) return false; d.x.crumbs -= cost; d.found[a.id] = 1; hire(d, a.id, t); pages(d); return true; },
  host(d, a, t) {                                     // this week's guest is at the door. Never one who already left something, unless all have
    const x = d.x, v = GUESTS.find(g => g.id === a.v), wk = weekKey(d, t); if (!v || x.g < 9 || !isOpen(d, 'guest') || count(d.found) < 3 || x.vId && wk <= x.vSeen || x.deco.includes(v.deco) && GUESTS.some(g => !x.deco.includes(g.deco))) return false; x.vId = v.id; x.vSeen = wk; return true;
  },
  guest(d, a, t) {
    const x = d.x, L = a.l, wk = weekKey(d, t), v = GUESTS.find(g => g.id === x.vId); if (!Array.isArray(L) || L.some(i => !d.found[i]) || !v || x.vSeen < wk || x.vDone >= wk || L.length !== v.need || new Set(L).size !== v.need || !fits(d, v, L)) return false;
    x.vDone = wk; addXp(d, XPS.guest); out.fresh = !x.deco.includes(v.deco); if (out.fresh) x.deco.push(v.deco); else x.crumbs += CFG.guestCrumbs; return true;
  },
  step(d, a) { if (!Number.isInteger(a.g) || a.g <= d.x.g || a.g > 9) return false; d.x.g = a.g; return true; },          // the tutorial only ever goes forward
  back(d, a) { if (!canBack(d)) return false; const n = 2 * sum(d.found); d.x.g = a.g === n ? n : Math.max(0, n - 1); return true; },          // unless somebody left it too early: then it goes on where it stopped. g: the step, if the phone still knows it. Otherwise it starts with the scene before the next egg
  team(d, a) { const L = a.l; if (!Array.isArray(L) || L.length !== 3 || L.some(i => !d.found[i]) || new Set(L).size !== 3) return false; d.x.team = L.slice(); return true; },
  seen(d, a) { if (!Number.isInteger(a.n) || a.n <= d.x.seen || a.n > levelAt(d.x.xp)) return false; d.x.seen = a.n; return true; },          // this level was celebrated
  tz(d, a) { const z = a.z; if (!Number.isInteger(z) || z < -720 || z > 840 || z === d.p.z) return false; d.p.z = z; return true; }          // where the player lives, in minutes ahead of London
};
const canOpen = (d, r) => !!(d.q.in[r] && d.q.in[r].length), priceOf = (d, p) => (p.free && count(d.found) >= 3 ? 0 : p.kaudi);          // canOpen: false when a phone was without internet for so long that it does not know who is in the next egg
const canBack = d => { const n = sum(d.found); return d.x.g === 9 && n < 3 && d.p.nest.length + sum(d.inv) >= 3 - n && (!n || d.c.jobs.some(Boolean)); };          // only while the three eggs of the tutorial are still there, so nobody gets more out of it than the others
const okFor = (d, v, id) => v.ok.includes(id) || !!v.wear && Object.values(d.x.wear[id] || {}).some(k => PIECE[k].tag === v.wear), fits = (d, v, L) => (v.pals ? PALS.some(p => p.ids.every(i => L.includes(i))) : L.every(i => okFor(d, v, i)));

function run(d, a, t) {                               // { ok, xp, news and more, see DO }
  const x0 = d.x.xp; out = { ok: false, news: [], xp: 0 }; t = Math.max(t, d.p.t); arrive(d, t); out.ok = !!DO[a.a] && DO[a.a](d, a, t); if (out.ok) d.p.t = t; out.xp = d.x.xp - x0; return out;
}

/* ---------- new games, and games from before version 37 ---------- */
const zone = () => -new Date().getTimezoneOffset();
const blank = t => ({ v: 1, rev: 1, uid: null, inv: { common: 0, uncommon: 0, rare: 0 }, w: { kaudi: 0, gems: 0, hearts: 0 },
  // xp: the player's own level is worked out from it, seen: the last level that was celebrated, open: parts that stay open whatever the level, for players from before levels. got: presents that are already in this save. g: how far the guided start is, 9 when it is over.
  // gift: how many daily gifts were taken, mDay: the day that opens, wins, duels, kinds and done count for, wDays: days played in the week that began on week. vId, vSeen, vDone: the weekly guest, and the weeks they came and were happy. wAt, dAt: the last win and duel, nets: online duels that have counted. spin: when the daily wheel was last turned
  x: { crumbs: 0, gift: 0, giftDay: '', mDay: '', opens: 0, wins: 0, kinds: [], done: [], week: '', wLast: '', wDays: 0, pages: [], duels: 0, team: [], friends: [], lv: {}, own: [], wear: {}, deco: [], vId: '', vSeen: '', vDone: '', xp: 0, seen: 1, open: [], got: [], g: 0, wAt: 0, dAt: 0, nets: [], spin: 0 },
  c: { jobs: Array(PLACES).fill(null), at: t, ms: 0, sum: 0 },          // the café. at: last time it was counted, ms: how much of the till time is used, sum: Kaudi earned times milliseconds
  found: {}, p: { day: '', opened: 0, nest: [], nextAt: 0, pity: 0, z: zone(), t }, q: { n: [], in: {}, h: [], w: [] }, logs: {} });          // nest: the waiting eggs, nextAt: when the next one arrives, 0 when full. t: when something last happened. logs: how much of each phone's list the server has done
function newGame(t) {                                 // the first egg is a friendly Common, the second is never Common so its foil changes colour, and the third holds the best friend of the first
  const d = blank(t); nestEgg(d.p); const b = nestEgg(d.p); nestEgg(d.p); d.p.nest = ['common', b === 'common' ? 'uncommon' : b, 'common']; fill(d); return d;
}
const num = (v, lo = 0, hi = 1e9) => (typeof v === 'number' && Math.abs(v) < 1e15 ? Math.max(lo, Math.min(hi, Math.trunc(v))) : lo), obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), pick = (v, ok) => (Array.isArray(v) ? [...new Set(v)].filter(i => typeof i === 'string' && ok.includes(i)) : []);
function takeOver(s, t) {                             // a game from before version 37 goes on as it was, only nonsense is left out
  const d = blank(t), [inv, w, x, c, q, f] = ['inv', 'w', 'x', 'c', 'p', 'found'].map(k => obj(s[k])), X = d.x, C = d.c, last = dayKey(d, t), day = v => (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? (v < last ? v : last) : '');
  d.rev = s.rev; const gems = num(w.gems, 0, 1e6); d.w = { kaudi: num(w.kaudi), gems, hearts: gems }; RAR.forEach(r => { if (r in inv) d.inv[r] = num(inv[r], 0, 999); }); const F = d.found; IDS.forEach(i => { const n = num(f[i], 0, 9999); if (n) F[i] = n; });
  ['crumbs', 'gift', 'opens', 'wins', 'duels'].forEach(k => { X[k] = num(x[k], 0, 1e7); }); ['giftDay', 'mDay', 'week', 'wLast', 'vSeen', 'vDone'].forEach(k => { X[k] = day(x[k]); }); X.wDays = num(x.wDays, 0, 7);
  X.kinds = pick(x.kinds, GAMES); X.done = pick(x.done, CFG.missions.map(m => m.id).concat('all')); X.pages = pick(x.pages, RAR); X.friends = pick(x.friends, PALS.map(p => p.id)); X.own = pick(x.own, Object.keys(PIECE)); X.deco = pick(x.deco, GUESTS.map(g => g.deco));
  X.team = pick(x.team, Object.keys(F)).slice(0, 3); X.open = pick(x.open, Object.keys(PL.unlock)); X.vId = GUESTS.some(g => g.id === x.vId) ? x.vId : ''; X.got = Array.isArray(x.got) ? x.got.filter(i => typeof i === 'string' && /^[2-9A-HJ-NP-Z]{8}$/.test(i)).slice(-60) : [];
  const lv = obj(x.lv), wear = obj(x.wear); Object.keys(F).forEach(i => { const n = num(lv[i], 1, CFG.level.max), k = {}; if (n > 1) X.lv[i] = n; Object.entries(obj(wear[i])).forEach(([s0, v]) => { if (typeof v === 'string' && X.own.includes(v) && PIECE[v].slot === s0) k[s0] = v; }); if (count(k)) X.wear[i] = k; });
  if (typeof x.xp === 'number') X.xp = num(x.xp, 0, 1e7); else { X.xp = Object.keys(F).reduce((a, i) => a + F[i] * XPS.egg[CH[i].r] + XPS.fresh, 0); X.open = count(F) ? ['duels', 'guest', 'shop'].concat(X.own.length ? 'clothes' : []) : []; }
  if (!count(x)) X.crumbs = Object.keys(F).reduce((a, i) => a + (F[i] - 1) * CFG.crumbs[CH[i].r], 0);
  X.seen = Math.max(1, Math.min('seen' in x ? num(x.seen, 1, PL.max) : PL.max, levelAt(X.xp))); X.g = typeof x.g === 'number' ? num(x.g, 0, 9) : count(F) ? 9 : 0;
  const J = Array.isArray(c.jobs) ? c.jobs : Object.keys(F).reverse(), used = new Set(); C.jobs = Array.from({ length: PLACES }, (_, n) => { const i = J[n]; if (typeof i !== 'string' || !F[i] || used.has(i)) return null; used.add(i); return i; });
  if (count(c)) { C.at = num(c.at, 0, t); C.ms = num(c.ms, 0, TILL); C.sum = Math.min(num(c.sum, 0, 1e13), C.ms * 144); }
  Object.assign(d.p, { day: day(q.day), opened: num(q.opened, 0, 99), nest: Array.isArray(q.nest) ? q.nest.filter(r => RAR.includes(r)).slice(0, CFG.nestSize) : ['common', 'uncommon', 'common'], nextAt: num(q.nextAt, 0, 4e12), pity: num(q.pity, 0, CFG.nestGuarantee), t: C.at }); return d;
}
const PARTS = ['inv', 'w', 'x', 'c', 'found', 'p', 'q', 'logs'], whole = d => !!d && d.v === 1 && Number.isInteger(d.rev) && PARTS.every(k => d[k] && typeof d[k] === 'object') && [d.p.nest, d.c.jobs, d.q.n, d.q.h, d.q.w || [], ...['kinds', 'done', 'pages', 'team', 'friends', 'own', 'deco', 'open', 'got', 'nets'].map(k => d.x[k])].every(Array.isArray) && [d.q.in, d.x.lv, d.x.wear].every(o => o && typeof o === 'object');          // whole: can this save be played? It has q, and nothing is missing. Only tickets for the wheel and Hearts may be, before version 39 there were none

SUP.rules = { HOUR, WARM, TILL, PARTS, run, arrive, fill, hearts, canBack, blank, newGame, takeOver, whole, zone, randInt, code, weighted, dayKey, weekKey, nextDay, weekLeft, opened, soFar, xpFor, levelAt, isOpen, palOf, canOpen, priceOf, okFor, fits, prizeOf, nextSpin };
})();
