/* The game lives at suppaeggs.vercel.app now. A browser keeps a game together with the address it was played at, so it cannot come along.
   Whoever has a game on this phone at the old address plays on right there, and everybody else is sent to the new one. */
if (location.hostname === 'supeggs.vercel.app') {
  let stay = navigator.onLine === false; const some = o => Object.values(o || {}).some(n => n > 0);          // without internet the new address does not open
  try { stay = stay || !!localStorage.getItem('supeggs.id'); const d = JSON.parse(localStorage.getItem('supeggs.save.v1')); stay = stay || some(d.found) || some(d.w) || (d.x || {}).xp > 0; } catch (_) {}          // an ID, a character, or anything that was earned. Old saves may lack a part. An error: there is no game here
  if (!stay) location.replace('https://suppaeggs.vercel.app/');
}
