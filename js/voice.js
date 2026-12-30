/* Voice calls between two friends. The two phones talk to each other directly (WebRTC), nothing is recorded and no voice passes our server.
   The server only rings the friend and hands over the two notes the phones need to find each other, see op_call in api/index.py.
   The bar with the buttons floats over everything, so both can play while they talk. g: from game.js, n: from friends.js. */
(() => { 'use strict';
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }], RING = 45000, LINK = 25000;          // ICE: helpers that tell a phone its own address on the internet
const wait = ms => new Promise(r => setTimeout(r, ms));
const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/></svg>', OFF = MIC.replace('</svg>', '<path d="M4 4l16 16"/></svg>');

SUP.makeVoice = (g, n) => {
  const { AU, toast, dlg } = g, { me, call, esc, named, alive, beat } = n, gone = new Set();          // gone: calls already answered or refused here
  let c = null, clock = 0, beats = 0;                    // c: the call { p: friend, st: out | in | link | on | end, n: its name on the server, pc, mic, dc, t0, mute, say }
  const bar = document.createElement('div'), out = document.createElement('audio'); bar.className = 'vc'; bar.id = 'vcBar'; bar.hidden = true; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Voice call'); out.autoplay = true; out.setAttribute('playsinline', ''); document.body.append(bar, out);
  const place = () => { const home = dlg.open ? dlg : document.body; if (bar.parentNode !== home) home.prepend(bar); }; new MutationObserver(place).observe(dlg, { attributes: true, attributeFilter: ['open'] });          // an open window covers everything else, so the bar moves into it
  const able = () => !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia), send = (k, more) => call('call', Object.assign({ friend: k.p.id, n: k.n }, more));
  const words = (k, x) => (x && (x.name === 'NotAllowedError' || x.name === 'SecurityError') ? 'The microphone is not allowed. You can allow it for SuppaEggs in the settings of your phone or browser.' : x && (x.name === 'NotFoundError' || x.name === 'NotReadableError') ? 'No microphone was found, or another app is using it.' : x && x.code === 'over' ? named(k.p) + ' is not there any more.' : x && x.code && x.text || 'The call could not be started. Please try again.');

  function draw() {
    if (!c) { bar.hidden = true; bar.textContent = ''; return; }
    const b = (id, cls, text, more) => '<button class="btn ' + cls + '" type="button" data-vc="' + id + '"' + (more || '') + '>' + text + '</button>', st = c.st, off = b('hang', 'vc-off', st === 'out' ? 'Stop' : 'Hang up');
    bar.className = 'vc ' + st; bar.innerHTML = '<span><b>' + esc(named(c.p)) + '</b><small role="status">' + esc(st === 'out' ? 'Calling…' : st === 'in' ? 'is calling you' : st === 'link' ? 'Connecting…' : st === 'on' ? 'Connected' : c.say) + '</small>' + (st === 'on' ? '<small class="vc-t" aria-hidden="true"></small>' : '') + '</span>'
      + (st === 'in' ? b('yes', 'primary', 'Answer') + b('no', '', 'Not now') : st === 'end' ? b('ok', 'quiet', 'OK') : (st === 'on' ? b('mute', c.mute ? 'primary' : '', (c.mute ? OFF : MIC) + '<span class="sr">Mute</span>', ' aria-pressed="' + !!c.mute + '" title="Mute"') : '') + off);
    place(); bar.hidden = false; tell();
  }
  function tell() { const t = bar.querySelector('.vc-t'); if (t && c && c.t0) { const s = Math.floor((Date.now() - c.t0) / 1000); t.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); } }
  function tick() {                                      // once a second while there is a call
    if (!c) { clearInterval(clock); clock = 0; return; } const m = me(); if (c.st !== 'end') alive(); if (!m || m.id !== c.my) { hang(true); return; } tell(); beats++;
    if (c.st === 'in') { if (beats % 2 === 0) { AU.note(784); setTimeout(() => { if (c && c.st === 'in') AU.note(988); }, 180); g.buzz([180, 90, 180]); } if (Date.now() - c.at > RING) end('You missed this call.'); }
    if (c.st === 'out' && c.n && beats % 3 === 0) AU.note(440);
    if (c.st === 'link' && Date.now() - c.at > LINK) end('Could not connect. Some networks block calls, so try another Wi-Fi or mobile data.');
    if (c.st === 'on' && c.lost && Date.now() - c.lost > 12000) end('The connection was lost.');
  }
  function open(p, st, more) { clearTimeout(c && c.t); c = Object.assign({ p, st, my: me().id, at: Date.now() }, more); beats = 1; if (!clock) clock = setInterval(tick, 1000); draw(); return c; }
  function shut(k) {                                     // everything of a call is let go, the microphone too
    if (k.mic) k.mic.getTracks().forEach(t => t.stop()); if (k.wake) k.wake.release().catch(() => {}); try { if (k.dc && k.dc.readyState === 'open') k.dc.send('bye'); } catch (_) {}
    const pc = k.pc; k.pc = k.mic = k.dc = k.wake = null; if (pc) { pc.onconnectionstatechange = pc.ontrack = null; setTimeout(() => pc.close(), 300); } out.srcObject = null;
  }
  function end(say) { const k = c; if (!k || k.st === 'end') return; if (k.st === 'out' && k.n) send(k, { do: 'end' }).catch(() => {}); shut(k); k.st = 'end'; k.say = say; draw(); k.t = setTimeout(() => { if (c === k) { c = null; draw(); } }, 6000); }
  function hang(quiet) { const k = c; if (!k) return; if (k.st === 'out' && k.n) send(k, { do: 'end' }).catch(() => {}); if (k.st === 'in') no(k); shut(k); c = null; draw(); if (!quiet) toast('Call ended'); }
  const no = (k, busy) => { gone.add(k.n); send(k, { do: 'no', busy: !!busy }).catch(() => {}); };

  async function line(k) {                               // the microphone, and one end of the connection
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (c !== k || k.st === 'end') { mic.getTracks().forEach(t => t.stop()); return false; }
    k.mic = mic; const pc = k.pc = new RTCPeerConnection({ iceServers: ICE }); mic.getTracks().forEach(t => pc.addTrack(t, mic));
    pc.ontrack = e => { out.srcObject = e.streams[0] || new MediaStream([e.track]); out.play().catch(() => {}); };
    pc.onconnectionstatechange = () => {
      if (c !== k) return; const s = pc.connectionState; if (s === 'connected') { k.lost = 0; if (k.st === 'link') { k.st = 'on'; k.t0 = Date.now(); AU.good(); draw(); if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { if (c === k && k.st === 'on') k.wake = w; else w.release(); }).catch(() => {}); } }
      else if (s === 'disconnected') k.lost = Date.now(); else if (s === 'failed') end(k.t0 ? 'The connection was lost.' : 'Could not connect. Some networks block calls, so try another Wi-Fi or mobile data.');
    };
    k.dc = pc.createDataChannel('c', { negotiated: true, id: 0 }); k.dc.onmessage = k.dc.onclose = () => { if (c === k && k.pc && k.st !== 'end') end(named(k.p) + ' hung up.'); }; return true;          // only used to say goodbye
  }
  const ways = pc => new Promise(done => {               // waits until the phone knows how it can be reached, but not for long
    let t = setTimeout(done, 3000); if (pc.iceGatheringState === 'complete') done(); pc.onicecandidate = e => { if (!e.candidate) done(); else if (/ typ srflx/.test(e.candidate.candidate)) { clearTimeout(t); t = setTimeout(done, 400); } };
  });
  const mine = async (k, d) => { await k.pc.setLocalDescription(d); await ways(k.pc); return c === k && k.pc ? k.pc.localDescription.sdp : null; };

  async function start(p) {
    if (c && c.st !== 'end') { toast(c.p.id === p.id ? 'You are already in this call' : 'You are in a call. Hang up first'); return; } if (!able()) { toast('This browser cannot make voice calls'); return; }
    AU.unlock(); const k = open(p, 'out');
    try {
      if (!await line(k)) return; const sdp = await mine(k, await k.pc.createOffer()); if (!sdp) return; const name = (await call('call', { friend: p.id, do: 'ring', sdp })).n; k.n = name; if (c !== k || k.st !== 'out') { send(k, { do: 'end' }).catch(() => {}); return; }
      k.at = Date.now(); let bad = 0;
      while (c === k && k.st === 'out') {
        await wait(1800); if (c !== k || k.st !== 'out') return; if (Date.now() - k.at > RING) { end(named(p) + ' did not answer.'); return; }
        let r; try { r = await send(k, { do: 'look' }); bad = 0; } catch (x) { if ((x.code === 'net' || x.code === 'broken') && ++bad < 5) continue; throw x; } if (c !== k || k.st !== 'out') return;
        if (r.no) { k.n = ''; end(named(p) + (r.no === 'busy' ? ' is in another call.' : ' cannot talk right now.')); return; } if (r.sdp) { k.st = 'link'; k.at = Date.now(); draw(); await k.pc.setRemoteDescription({ type: 'answer', sdp: r.sdp }); }
      }
    } catch (x) { if (c !== k) return; if (x && x.code === 'both') { shut(k); c = null; draw(); toast(x.text); beat(); return; } AU.bad(); end(words(k, x)); }
  }
  async function answer() {
    const k = c; if (!k || k.st !== 'in') return; gone.add(k.n); k.st = 'link'; k.at = Date.now(); draw(); AU.unlock(); if (!able()) { no(k); end('This browser cannot make voice calls.'); return; }
    try { if (!await line(k)) return; const r = await send(k, { do: 'offer' }); if (c !== k || !k.pc) return; await k.pc.setRemoteDescription({ type: 'offer', sdp: r.sdp }); const sdp = await mine(k, await k.pc.createAnswer()); if (!sdp) return; k.at = Date.now(); await send(k, { do: 'answer', sdp }); }
    catch (x) { if (c === k) { no(k); AU.bad(); end(words(k, x)); } }
  }
  function rings(L) {                                    // who is calling right now. Comes with every beat
    if (c && c.st === 'in' && !L.some(r => r.n === c.n)) end('You missed this call.');
    L.forEach(r => { if (gone.has(r.n) || c && c.n === r.n) return; const p = { id: r.id, name: r.name }; if (c && c.st !== 'end') { no({ p, n: r.n }, true); toast(named(p) + ' tried to call you'); return; } open(p, 'in', { n: r.n }); AU.note(784); });
  }
  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-vc]'), k = c; if (!b || !k) return; const w = b.dataset.vc;
    if (w === 'yes') answer(); else if (w === 'no') hang(true); else if (w === 'hang') hang(); else if (w === 'ok') { c = null; draw(); } else if (w === 'mute' && k.mic) { k.mute = !k.mute; k.mic.getAudioTracks().forEach(t => { t.enabled = !k.mute; }); draw(); bar.querySelector('[data-vc="mute"]').focus(); }
  });
  window.addEventListener('pagehide', () => { if (c) hang(true); });
  return { start, rings, able, busy: () => !!c && c.st !== 'end', drop: id => { if (c && c.p.id === id) hang(true); } };
};
})();
