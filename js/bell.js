/* SuppaEggs: notifications on the phone, also when the game is closed.
   The push itself is empty. It wakes sw.js, and sw.js asks our own server what to show, with a pass that is good for nothing else.
   So the push services of Google, Apple and Mozilla never see a name or a message. */
(() => {
const KEY = 'supeggs.bell', END = 'supeggs.bellEnd', NO = 'supeggs.bellNo', BOX = 'supeggs-bell', AGAIN = 14 * 864e5;
SUP.makeBell = (g, n) => {
  const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && 'caches' in window;
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let pub = null, busy = false, turn = 0, line = Promise.resolve();          // pub: the public key of our server, '' when it cannot send. turn: goes up when this device has nothing to do with the ID any more, so a connect that is on its way stops. line: connecting and cleaning up, one after the other
  const next = fn => { const p = line.then(fn); line = p.catch(() => {}); return p; };
  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no({ text: 'Notifications could not start. Please open the game again.' }), 8000))]);
  async function look() { if (can && pub === null) try { pub = (await n.call('tunekey')).key || ''; } catch (_) {} return state(); }          // is the server able to send?
  function state() {                                     // on, off, blocked: by the player in the settings of the phone, install: an iPhone needs the game on the home screen first, none: not possible here
    if (!can) return apple ? 'install' : 'none'; if (!pub || !n.me()) return 'none'; if (Notification.permission === 'denied') return 'blocked';
    return Notification.permission === 'granted' && g.lsGet(KEY) === n.me().id ? 'on' : 'off';
  }
  function connect(asked) {                              // asked: the player wants it now. Otherwise only when it is still on once it is its turn
    const at = turn, id = n.me() && n.me().id, over = () => turn !== at || !n.me() || n.me().id !== id; return next(async () => {
      if (over() || !asked && state() !== 'on') return;
      try {
        const reg = await ready(), key = bytes(pub); let sub = await reg.pushManager.getSubscription();
        if (sub) { const old = sub.options && sub.options.applicationServerKey; if (old && String(new Uint8Array(old)) !== String(key)) { await sub.unsubscribe(); sub = null; } }          // it belongs to an old key
        if (!sub && !over()) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); if (over()) return;
        const k = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join(''), r = await n.call('tune', { end: sub.endpoint, k }); if (over()) return;
        await (await caches.open(BOX)).put('/bell', new Response(JSON.stringify({ id, f: r.f, k }))); if (!over()) { g.lsSet(KEY, id); g.lsSet(END, sub.endpoint); }
      } finally { if (over()) await clean(); }
    });
  }
  async function on() {                                  // only after a tap, or the browser does not ask
    if (busy) return state(); busy = true;
    try { if (await Notification.requestPermission() === 'granted') await connect(true); } catch (e) { throw { text: e && e.text || 'This browser could not turn on notifications.' }; } finally { busy = false; } return state();
  }
  const off = () => { const id = n.me() && n.me().id; return next(async () => { if (n.me() && n.me().id === id) { await n.call('tune', { off: true }); forget(); await clean(); } return state(); }); };
  const forget = () => { g.lsSet(KEY, ''); g.lsSet(END, ''); }, wipe = () => caches.delete(BOX).catch(() => {});
  async function clean() { await wipe(); try { const reg = await navigator.serviceWorker.getRegistration(), sub = reg && await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (_) {} }
  async function drop() { turn++; forget(); if (can) { wipe(); await Promise.race([next(clean), new Promise(r => setTimeout(r, 3000))]); } }          // this device is not to ring any more, also without a connection. Nobody waits for it longer than three seconds
  async function start() {                               // browsers change the address of a device now and then
    if (!can || !g.lsGet(KEY)) return; if (!n.me() || g.lsGet(KEY) !== n.me().id) { drop(); return; } if (await look() !== 'on') return;
    try { const sub = await (await ready()).pushManager.getSubscription(), old = sub && sub.options && sub.options.applicationServerKey; if (!sub || sub.endpoint !== g.lsGet(END) || old && String(new Uint8Array(old)) !== String(bytes(pub))) await connect(); } catch (_) {}
  }
  const ask = () => state() === 'off' && !(Date.now() - g.lsGet(NO) < AGAIN), later = () => g.lsSet(NO, String(Date.now()));          // "Not now" is respected for two weeks
  const quick = () => !apple && state() === 'on';        // this phone hears at once when a friend wants something, also while the game is open. An iPhone does not
  return { look, state, on, off, drop, start, ask, later, quick };
};
})();
