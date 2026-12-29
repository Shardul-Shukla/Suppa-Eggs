/* The game lives at suppaeggs.vercel.app now. A browser keeps a game together with the address it was played at, so it cannot come along.
   Whoever has a game on this phone at the old address plays on right there, and everybody else is sent to the new one. */
if (location.hostname === 'supeggs.vercel.app') {
  let stay = false; try { stay = !!localStorage.getItem('supeggs.id') || Object.keys(JSON.parse(localStorage.getItem('supeggs.save.v1')).found).length > 0; } catch (_) {}          // an ID, or at least one character. An error: there is no game here
  if (!stay) location.replace('https://suppaeggs.vercel.app/');
}
