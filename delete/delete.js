/* The page for deleting an ID, for everybody who does not have the game any more. It asks the server for the same as the game does: log in, then delete. */
(() => { 'use strict';
if (window.top !== window.self) { document.body.textContent = ''; return; }          // never inside another website
const $ = id => document.getElementById(id), form = $('form'), name = $('name'), pass = $('pass'), go = $('go'), say = $('say'), see = $('see');
const tell = (text, calm) => { say.textContent = text; say.className = calm ? 'say calm' : 'say'; };
async function ask(op, data) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000); let b;
  try { b = await (await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ op }, data)), signal: stop.signal })).json(); } catch (_) { throw { code: 'net', text: 'No connection right now. Please try again.' }; } finally { clearTimeout(t); }
  if (!b.ok) throw b; return b;
}
see.addEventListener('click', () => { const on = pass.type === 'password'; pass.type = on ? 'text' : 'password'; see.textContent = on ? 'Hide' : 'Show'; see.setAttribute('aria-pressed', String(on)); });
form.addEventListener('submit', async e => {
  e.preventDefault(); if (go.disabled) return; const n = name.value.trim(), password = pass.value;
  if (!n || !password) { tell('Type your ID name and your password first.'); (n ? pass : name).focus(); return; }
  if (!$('yes').checked) { tell('Please tick the box first, so nothing is deleted by mistake.'); $('yes').focus(); return; }
  go.disabled = true; tell('One moment…', true); let me = null;
  try {
    const r = await ask('enter', { name: n, password, kit: 3 }); me = { id: r.id, secret: r.secret };
    try { await ask('delete', Object.assign({ password }, me)); } catch (x) {
      if (!['net', 'broken', 'auth'].includes(x.code)) throw x; let free = false; try { await ask('name', { name: r.name }); free = true; } catch (_) {}          // no answer, or the browser asked twice by itself and this login was over by then: it may have worked all the same, so look. The name is free only when the ID is gone. A login that ended proves nothing, because a new password ends it too
      if (!free) throw x.code === 'auth' ? {} : { text: 'No answer came, so we do not know if it worked. Please try again in a minute. If this page then says that name and password do not belong together, your ID is deleted.' };
    }
    $('gone').textContent = r.name + ' is deleted'; form.hidden = true; $('done').hidden = false; pass.value = ''; $('gone').focus();
  } catch (x) {
    if (me) ask('out', me).catch(() => {});          // nobody stays logged in here
    go.disabled = false; tell((x.text || 'Something went wrong. Please try again.') + (x.code === 'ban' ? ' You can delete it after that.' : ''));
  }
});
})();
