/* The roster: 5 characters for each rarity, plus Takku and Ary.
   To change a name, stat or line, edit the list. To change a look, edit the matching entry in makeBuilders. */
(() => { 'use strict';
const F = 'Fantasy animal', H = 'Human';
const c = (id, name, r, kind, hp, atk, def, spd, move, mt, lore) => ({ id, name, r, kind, hp, atk, def, spd, move, mt, lore });
SUP.chars = [
  c('mossle', 'Mossle', 'common', F, 48, 14, 10, 8, 'Mossy Gulp', 'Swallows a puddle, burps a rainbow.', 'Naps on lily pads and burps tiny rainbows.'),
  c('pebblo', 'Pebblo', 'common', F, 58, 10, 18, 4, 'Shell Bump', 'Tucks in and rolls downhill.', 'Has been crossing the same road since spring.'),
  c('dotty', 'Dotty', 'common', H, 46, 15, 9, 14, 'Snowball Toss', 'Throws one. Hides three more.', 'Wears a beanie in every kind of weather.'),
  c('nibbin', 'Nibbin', 'common', F, 40, 16, 7, 20, 'Crumb Dash', 'Grabs a snack and is gone.', 'Knows where every biscuit tin is kept.'),
  c('baku', 'Baku', 'common', H, 54, 13, 13, 7, 'Dough Slap', 'Soft, warm and surprisingly heavy.', 'Bakes bread shaped like people he likes.'),

  c('kiri', 'Kiri', 'uncommon', H, 72, 26, 18, 20, 'Bucket Splash', 'Tips the bucket hat. Everyone gets wet.', 'Collects puddles in a bucket hat.'),
  c('tuffle', 'Tuffle', 'uncommon', F, 66, 24, 15, 34, 'Fluff Hop', 'Bounces off a cloud of its own fluff.', 'Loses one sock a day and never wore socks.'),
  c('zinnia', 'Zinnia', 'uncommon', H, 70, 22, 22, 18, 'Petal Swirl', 'A ring of petals spins outward.', 'Every step she takes leaves a small flower.'),
  c('bramblo', 'Bramblo', 'uncommon', F, 78, 28, 26, 10, 'Prickle Roll', 'Curls up tight and rolls through.', 'Very huggable, if you are very careful.'),
  c('jory', 'Jory', 'uncommon', H, 74, 25, 20, 24, 'Lantern Flash', 'One bright blink in the dark.', 'Has a map of every cave and is lost anyway.'),

  c('fennix', 'Fennix', 'rare', F, 96, 44, 28, 40, 'Ember Tail', 'Swishes a flaming tail in a wide arc.', 'Its tail glows brighter when it is proud.'),
  c('marlo', 'Marlo', 'rare', H, 104, 42, 36, 28, 'Tidal Heave', 'Pulls the anchor, and the sea comes too.', 'Sails a teacup across the northern pond.'),
  c('glimmoth', 'Glimmoth', 'rare', F, 88, 40, 26, 52, 'Dust of Dreams', 'Glowing dust drifts down. Eyes close.', 'Follows porch lights and tells them secrets.'),
  c('sena', 'Sena', 'rare', H, 92, 50, 24, 46, 'Whisper Arrow', 'You only hear it afterwards.', 'Can shoot a leaf before it knows it fell.'),
  c('koralu', 'Koralu', 'rare', F, 110, 38, 34, 32, 'Bubble Bloom', 'A hundred bubbles, one big pop.', 'Smiles at everyone, including the sharks.'),

  c('orla', 'Orla', 'epic', H, 128, 68, 44, 52, 'Star Staff', 'Draws a star in the air and drops it.', 'Maps places that do not exist yet.'),
  c('thundrik', 'Thundrik', 'epic', F, 150, 76, 58, 30, 'Storm Stomp', 'One stomp, then the thunder.', 'Its fur stands up an hour before the rain.'),
  c('vesper', 'Vesper', 'epic', H, 118, 74, 38, 66, 'Dusk Step', 'Walks into one shadow, out of another.', 'Collects the last minute of every sunset.'),
  c('prismew', 'Prismew', 'epic', F, 122, 70, 42, 70, 'Prism Pounce', 'Splits into seven colours in mid jump.', 'Lands on its feet and on your keyboard.'),
  c('bron', 'Bron', 'epic', H, 146, 72, 64, 24, 'Anvil Ring', 'The hammer sings and the ground hums.', 'Once forged a spoon that could cut stone.'),

  c('draqo', 'Draqo', 'legendary', F, 176, 104, 70, 66, 'Gold Gust', 'A gust of glittering gold knocks foes back.', 'Hatched from the first egg ever wrapped.'),
  c('solara', 'Solara', 'legendary', H, 168, 110, 64, 78, 'Noon Flare', 'For one second there are no shadows.', 'The sun asks her what time it should rise.'),
  c('leovar', 'Leovar', 'legendary', F, 188, 112, 76, 60, 'Royal Roar', 'The echo comes back and bows.', 'Rules a kingdom of exactly one sunny rock.'),
  c('kaelen', 'Kaelen', 'legendary', H, 190, 98, 92, 48, 'Oath Blade', 'The sword glows while the promise holds.', 'Has never broken a promise or a teacup.'),
  c('unara', 'Unara', 'legendary', F, 172, 100, 72, 88, 'Skybound Charge', 'Gallops up the wind and dives.', 'Leaves hoofprints on the tops of clouds.'),

  c('aurelia', 'Aurelia', 'mythic', F, 232, 148, 96, 110, 'Dawn Rebirth', 'Falls, then rises with full health.', 'Rises each morning from its own warm ashes.'),
  c('nyxarion', 'Nyxarion', 'mythic', F, 246, 160, 104, 84, 'Eclipse Breath', 'The stars go out, one by one.', 'Sleeps coiled around the far side of the moon.'),
  c('seraphine', 'Seraphine', 'mythic', H, 224, 142, 98, 112, 'Feather Verdict', 'A single feather falls. It is enough.', 'Hums a song that nobody can write down.'),
  c('kitsuro', 'Kitsuro', 'mythic', F, 218, 152, 88, 124, 'Nine Lanterns', 'Each tail lights a different flame.', 'Tells nine stories, and one of them is true.'),
  c('tidarion', 'Tidarion', 'mythic', F, 250, 146, 112, 76, 'Deep Crown', 'The whole ocean stands up.', 'Every river is a road that leads to it.'),

  c('takku', 'Takku', 'special', 'One of a kind', 320, 200, 140, 120, 'Takku Tumble', 'Rolls across the field. Nothing stays standing.', 'One half of the rarest pair in SuppaEggs.'),
  c('ary', 'Ary', 'special', 'One of a kind', 310, 190, 150, 130, 'Ary Aurora', 'Paints the sky and heals the whole team.', 'One half of the rarest pair in SuppaEggs.')
];

/* Best friends: they earn more while both are working in the café. hint: what each one says before the player has found the pair (no names),
   line: what each one says once they are together, love: a couple, not just friends. Only Takku and Ary are, so they alone get the heart, all others get the two smiling faces (signOf in game.js) */
SUP.friends = [
  { id: 'biscuits', ids: ['baku', 'nibbin'], title: 'The baker and the biscuit thief', hint: { baku: 'I bake extra biscuits for a very quick little friend.', nibbin: 'The best biscuit tin belongs to somebody who bakes.' }, line: { baku: 'I left the tin open for you, Nibbin.', nibbin: 'Baku! I can smell the biscuits from here!' } },
  { id: 'puddles', ids: ['mossle', 'kiri'], title: 'The puddle club', hint: { mossle: 'I know somebody who carries puddles in a hat. Yum.', kiri: 'Somebody small and green keeps drinking my puddles.' }, line: { mossle: 'One sip, Kiri. Just one.', kiri: 'Fresh puddle, Mossle! I saved you the big one.' } },
  { id: 'maps', ids: ['jory', 'orla'], title: 'The lost map makers', hint: { jory: 'My maps are perfect. I just need somebody who can draw stars on them.', orla: 'I once drew a cave for a friend with a lantern.' }, line: { jory: 'Orla, are we lost again?', orla: 'We are not lost, Jory. This place is just new.' } },
  { id: 'cafe', ids: ['takku', 'ary'], love: true, title: 'Together again', hint: { takku: 'This café had two of us, you know.', ary: 'It is not the same without my other half.' }, line: { takku: 'There you are, Ary. The café was too quiet.', ary: 'I looked in every single egg for you, Takku.' } }
];

/* The weekly guests, easiest first. ask: the riddle, ok: everyone who fits (pals: two best friends fit instead, wear: so does anyone in clothes with this tag), need: how many to bring,
   deco: what they leave in the café (drawn in cafe.js). Their looks are at the end of makeBuilders. */
SUP.guests = [
  { id: 'g_fedora', name: 'Madame Fedora', story: 'The wind took my hat, right over the river! Cheer me up, dear.', ask: 'Show me two characters who wear something on their head, like a hat or a hood.', need: 2, wear: 'head', ok: ['dotty', 'baku', 'kiri', 'jory', 'marlo', 'orla', 'vesper', 'kaelen'], deco: 'hats', gives: 'Hat stand', thanks: 'What style! Keep my old hat stand, I will buy a new hat.' },
  { id: 'g_salt', name: 'Skipper Salt', story: 'Forty years at sea, and now my boat is in the workshop. I miss the splashing.', ask: 'Bring me two characters who love water.', need: 2, ok: ['mossle', 'kiri', 'marlo', 'koralu', 'tidarion'], deco: 'fish', gives: 'Fish bowl', thanks: 'Ahh, I can smell the waves. Look after my little fish for me.' },
  { id: 'g_fluff', name: 'Granny Fluff', story: 'I knit warmers for tails. Nobody at home has a tail.', ask: 'Bring me two characters with a tail.', need: 2, ok: ['nibbin', 'tuffle', 'fennix', 'koralu', 'prismew', 'leovar', 'draqo', 'unara', 'nyxarion', 'kitsuro', 'aurelia'], deco: 'rug', gives: 'Cosy rug', thanks: 'A perfect fit! I had wool left over, so I knitted you a rug.' },
  { id: 'g_fern', name: 'Mr. Fern', story: 'My garden is under snow, and I am forgetting what green looks like.', ask: 'Show me two characters who are green, or dressed in green.', need: 2, wear: 'green', ok: ['mossle', 'pebblo', 'zinnia', 'sena', 'kiri', 'ary'], deco: 'plant', gives: 'Big plant', thanks: 'Now that is green! This plant will be happy with you.' },
  { id: 'g_postie', name: 'Postie Joy', story: 'I carry letters from friend to friend all day long, but I never see anyone read them.', ask: 'Bring me two characters who are best friends.', need: 2, pals: true, ok: [], deco: 'photo', gives: 'Friendship photo', thanks: 'Look at you two! Quick, stand together, I am taking a picture.' },
  { id: 'g_tinker', name: 'Tinker Bo', story: 'I lost my toolbox, and my hands feel so empty.', ask: 'Show me two characters who always hold something in their hands.', need: 2, ok: ['baku', 'jory', 'marlo', 'sena', 'orla', 'vesper', 'bron', 'solara', 'seraphine', 'kaelen'], deco: 'clock', gives: 'Wall clock', thanks: 'Good tools, those. I fixed this clock for you, it even shows the right time.' },
  { id: 'g_luma', name: 'Little Luma', story: 'I am not scared of the dark. I just do not like it. At all.', ask: 'Bring me two characters who bring light or fire with them.', need: 2, ok: ['jory', 'fennix', 'glimmoth', 'orla', 'solara', 'kitsuro', 'aurelia', 'draqo'], deco: 'lights', gives: 'Fairy lights', thanks: 'So bright! Now I am brave, and you can have my fairy lights.' },
  { id: 'g_breeze', name: 'Professor Breeze', story: 'I have studied flying for thirty years, and I have never left the ground.', ask: 'Bring me two characters with wings.', need: 2, wear: 'wings', ok: ['glimmoth', 'draqo', 'unara', 'aurelia', 'nyxarion', 'seraphine'], deco: 'butterflies', gives: 'Paper butterflies', thanks: 'Marvellous! I folded these while I watched them fly.' }
];

/* own(g, slot): a group for parts that disappear when something is worn in that place. '+suit' is the opposite: only there with an egg suit */
SUP.makeBuilders = ({ part, G, eyes, smile, fan, dots, INKC, own }) => {
  const PI = Math.PI, both = fn => { fn(-1); fn(1); };
  const GOLD = '#FFC93C', CORAL = '#FF5A4E';

  /* ---- people ---- */
  function human(g, o) {
    const sk = o.skin || '#FFD3B0', sl = o.sleeve || o.top;
    if (o.cape) part(own(g, 'back'), G.c, o.cape, { p: [0, -0.4, -0.32], s: [0.95, 1.75, 0.32] });
    const bk = own(g, 'back'), lg = own(g, 'suit'), hr = own(g, 'hat'); if (o.wings) both(s => fan(bk, s * 0.35, 0.05, -0.4, s, 6, 1.7, 0.16, 0.45, 0.27, 0.17, o.wings));
    if (o.robe) { part(lg, G.c, o.top, { p: [0, -0.5, 0], s: [0.85, 1.7, 0.75] }); part(own(g, '+suit'), G.s, o.top, { p: [0, -0.35, 0], s: [0.55, 0.7, 0.45] }); }
    else {
      part(g, G.s, o.top, { p: [0, -0.35, 0], s: [0.55, 0.7, 0.45] });
      both(s => { part(lg, G.y, o.legs || '#3B5C9E', { p: [s * 0.2, -1.0, 0], s: [0.15, 0.5, 0.15] }); part(lg, G.s, o.shoes || INKC, { p: [s * 0.2, -1.28, 0.08], s: [0.22, 0.12, 0.32] }); });
    }
    if (o.belt) part(g, G.y, o.belt, { p: [0, -0.48, 0], s: [0.56, 0.1, 0.47], ol: 0 });
    if (o.apron) part(g, G.s, o.apron, { p: [0, -0.42, 0.2], s: [0.4, 0.55, 0.3], ol: 0 });
    if (o.scarf) part(g, G.y, o.scarf, { p: [0, 0.1, 0], s: [0.4, 0.16, 0.38] });
    if (o.hair) {
      part(g, G.s, o.hair, { p: [0, 0.78, -0.12], s: [0.72, 0.6, 0.62] });
      if (o.style === 'long') part(g, G.s, o.hair, { p: [0, 0.1, -0.34], s: [0.62, 0.95, 0.3] });
      if (o.style === 'bun') part(hr, G.s, o.hair, { p: [0, 1.45, -0.12], s: 0.28 });
      if (o.style === 'twin') both(s => part(g, G.s, o.hair, { p: [s * 0.8, 0.55, -0.1], s: [0.24, 0.42, 0.24], r: [0, 0, s * 0.3] }));
      if (o.style === 'spike') for (let i = -2; i <= 2; i++) part(hr, G.c, o.hair, { p: [i * 0.26, 1.32 - Math.abs(i) * 0.12, -0.05], s: [0.17, 0.5, 0.17], r: [0, 0, -i * 0.35] });
    }
    part(g, G.s, sk, { p: [0, 0.62, 0.04], s: [0.64, 0.6, 0.58] });
    if (o.beard) part(g, G.s, o.beard, { p: [0, 0.28, 0.32], s: [0.46, 0.36, 0.34] });
    both(s => {
      part(g, G.s, INKC, { p: [s * 0.22, 0.66, 0.59], s: [0.07, 0.1, 0.05], ol: 0 }); part(g, G.s, '#fff', { p: [s * 0.22 - 0.02, 0.7, 0.635], s: 0.024, ol: 0 });
      part(g, G.s, '#FF9AA2', { p: [s * 0.38, 0.5, 0.53], s: [0.1, 0.06, 0.04], ol: 0 });
      part(g, G.s, sl, { p: [s * 0.64, -0.26, 0.04], s: [0.17, 0.42, 0.17], r: [0, 0, s * 0.35] }); part(g, G.s, sk, { p: [s * 0.8, -0.6, 0.08], s: 0.14 });
    });
    smile(g, 0.5, 0.62, 0.14);
    (HATS[o.hat] || (() => {}))(o.hat === 'sun' ? g : hr, o.hatCol || CORAL, o.hatBand || GOLD);
    (PROPS[o.prop] || (() => {}))(g, o.propCol || GOLD);
  }
  const HATS = {
    beanie(g, a, b) { part(g, G.s, a, { p: [0, 1.0, -0.02], s: [0.7, 0.44, 0.63] }); part(g, G.y, b, { p: [0, 0.94, 0], s: [0.71, 0.13, 0.65] }); part(g, G.s, b, { p: [0, 1.5, 0], s: 0.19 }); },
    chef(g, a, b) { part(g, G.y, a, { p: [0, 1.2, 0], s: [0.48, 0.32, 0.48] }); [[-0.3, 0], [0.3, 0], [0, 0.25], [0, -0.25]].forEach(q => part(g, G.s, a, { p: [q[0], 1.48, q[1]], s: 0.32 })); part(g, G.y, b, { p: [0, 1.08, 0], s: [0.5, 0.08, 0.5], ol: 0 }); },
    flower(g, a, b) { for (let i = 0; i < 8; i++) { const t = i / 8 * PI * 2; part(g, G.s, i % 2 ? a : '#fff', { p: [Math.cos(t) * 0.58, 1.08, Math.sin(t) * 0.52], s: 0.17 }); part(g, G.s, b, { p: [Math.cos(t) * 0.68, 1.1, Math.sin(t) * 0.62], s: 0.07, ol: 0 }); } },
    safari(g, a, b) { part(g, G.y, a, { p: [0, 1.0, 0], s: [0.92, 0.06, 0.88] }); part(g, G.s, a, { p: [0, 1.06, 0], s: [0.56, 0.42, 0.54] }); part(g, G.y, b, { p: [0, 1.08, 0], s: [0.575, 0.09, 0.555], ol: 0 }); },
    sailor(g, a, b) { part(g, G.y, a, { p: [0, 1.12, 0], s: [0.6, 0.22, 0.58] }); part(g, G.s, a, { p: [0, 1.2, 0], s: [0.5, 0.24, 0.48] }); part(g, G.y, b, { p: [0, 1.05, 0], s: [0.61, 0.07, 0.59], ol: 0 }); },
    hood(g, a) { part(g, G.s, a, { p: [0, 0.74, -0.16], s: [0.84, 0.8, 0.66] }); part(g, G.c, a, { p: [0, 1.52, -0.3], s: [0.4, 0.7, 0.36], r: [-0.4, 0, 0] }); },
    crown(g, a, b) { part(g, G.y, a, { p: [0, 1.16, 0], s: [0.46, 0.2, 0.44] }); for (let i = 0; i < 7; i++) { const t = i / 7 * PI * 2 + PI / 2; part(g, G.c, a, { p: [Math.cos(t) * 0.42, 1.42, Math.sin(t) * 0.4], s: [0.12, 0.4, 0.12] }); } part(g, G.o, b, { p: [0, 1.18, 0.46], s: 0.1 }); },
    sun(g, a, b) { for (let i = 0; i < 12; i++) { const t = i / 12 * PI * 2; part(g, G.c, i % 2 ? a : b, { p: [Math.sin(t) * 1.12, 0.72 + Math.cos(t) * 1.12, -0.42], s: [0.13, 0.5, 0.06], r: [0, 0, -t] }); } part(g, G.tf, a, { p: [0, 0.72, -0.42], s: 0.84 }); },
    helm(g, a, b) { part(g, G.s, a, { p: [0, 0.9, -0.05], s: [0.75, 0.6, 0.68] }); part(g, G.y, a, { p: [0, 0.98, 0.02], s: [0.77, 0.1, 0.72] }); for (let i = 0; i < 4; i++) part(g, G.s, b, { p: [0, 1.6 - i * 0.12, 0.12 - i * 0.24], s: [0.12, 0.22, 0.2] }); },
    halo(g, a) { part(g, G.tf, a, { p: [0, 1.62, 0], s: 0.46, r: [1.3, 0, 0], ol: 0.025 }); },
    band(g, a) { part(g, G.y, a, { p: [0, 0.98, 0], s: [0.66, 0.1, 0.6] }); part(g, G.c, '#86CF6E', { p: [0.56, 1.32, 0], s: [0.09, 0.6, 0.05], r: [0, 0, -0.35] }); }
  };
  const PROPS = {
    lantern(g) { part(g, G.y, '#9A6A3A', { p: [0.92, -0.5, 0.2], s: [0.035, 0.4, 0.035], ol: 0.02 }); part(g, G.s, '#FFE066', { p: [0.92, -0.85, 0.2], s: 0.22 }); part(g, G.y, INKC, { p: [0.92, -0.64, 0.2], s: [0.14, 0.06, 0.14], ol: 0 }); part(g, G.y, INKC, { p: [0.92, -1.06, 0.2], s: [0.14, 0.06, 0.14], ol: 0 }); },
    pin(g) { part(g, G.y, '#D9A066', { p: [0.95, -0.35, 0.25], s: [0.13, 0.8, 0.13] }); part(g, G.y, '#9A6A3A', { p: [0.95, -0.35, 0.25], s: [0.05, 1.15, 0.05] }); },
    anchor(g) { part(g, G.y, '#8FA9B2', { p: [0.98, -0.35, 0.25], s: [0.07, 1.5, 0.07] }); part(g, G.t, '#8FA9B2', { p: [0.98, -0.72, 0.25], s: [0.4, 0.4, 0.7], r: [0, 0, PI] }); part(g, G.y, '#8FA9B2', { p: [0.98, 0.18, 0.25], s: [0.05, 0.5, 0.05], r: [0, 0, PI / 2] }); part(g, G.tf, '#8FA9B2', { p: [0.98, 0.5, 0.25], s: 0.13 }); },
    bow(g) { part(g, G.t, '#9A6A3A', { p: [0.82, -0.3, 0.3], s: [0.85, 0.5, 0.6], r: [0, 0, -PI / 2] }); part(g, G.y, '#fff', { p: [0.82, -0.3, 0.3], s: [0.015, 1.7, 0.015], ol: 0 }); },
    daggers(g, a) { both(s => { part(g, G.c, '#DCE9F2', { p: [s * 0.95, -0.95, 0.25], s: [0.1, 0.6, 0.05], r: [0, 0, PI] }); part(g, G.y, a, { p: [s * 0.95, -0.62, 0.25], s: [0.17, 0.06, 0.08] }); }); },
    hammer(g, a) { part(g, G.y, '#9A6A3A', { p: [0.98, -0.2, 0.25], s: [0.07, 1.7, 0.07] }); part(g, G.y, '#8FA9B2', { p: [0.98, 0.72, 0.25], s: [0.27, 0.8, 0.27], r: [0, 0, PI / 2] }); part(g, G.y, a, { p: [0.98, 0.72, 0.25], s: [0.285, 0.14, 0.285], r: [0, 0, PI / 2], ol: 0 }); },
    sword(g, a) { part(g, G.y, '#DCE9F2', { p: [0.95, 0.25, 0.25], s: [0.12, 1.3, 0.04] }); part(g, G.c, '#DCE9F2', { p: [0.95, 1.02, 0.25], s: [0.12, 0.25, 0.04] }); part(g, G.y, a, { p: [0.95, -0.43, 0.25], s: [0.34, 0.1, 0.09] }); part(g, G.y, '#7A3B16', { p: [0.95, -0.62, 0.25], s: [0.06, 0.32, 0.06] });
      part(g, G.s, a, { p: [-0.82, -0.35, 0.36], s: [0.4, 0.5, 0.1] }); part(g, G.s, '#3B7DD8', { p: [-0.82, -0.35, 0.42], s: [0.29, 0.38, 0.09], ol: 0 }); },
    staff(g, a) { part(g, G.y, '#fff', { p: [0.95, -0.2, 0.25], s: [0.05, 2.1, 0.05] }); part(g, G.o, a, { p: [0.95, 1.05, 0.25], s: [0.2, 0.28, 0.2] }); }
  };

  /* ---- animals that sit up ---- */
  function beast(g, o) {
    const m = o.c, lt = o.belly || '#FFF1D6', ft = o.feet || m, bk = own(g, 'back'), lg = own(g, 'suit');
    if (o.shell) { part(g, G.s, o.shell, { p: [0, -0.4, -0.42], s: [0.98, 0.95, 0.62] }); dots(g, [[-0.55, 0.1, -0.78], [0.55, 0.1, -0.78], [0, -0.5, -1.02]], o.shell2 || lt, 0.17); }
    if (o.wings) both(s => fan(bk, s * 0.45, 0.0, -0.4, s, o.wingN || 5, 1.5, 0.14, 0.4, 0.3, 0.2, o.wings));
    if (o.moth) both(s => { part(bk, G.s, o.moth[0], { p: [s * 1.05, 0.35, -0.35], s: [0.75, 0.62, 0.07], r: [0, 0, s * 0.5] }); part(bk, G.s, o.moth[1], { p: [s * 0.85, -0.6, -0.35], s: [0.5, 0.48, 0.07], r: [0, 0, -s * 0.4] });
      part(bk, G.s, o.moth[2], { p: [s * 1.15, 0.4, -0.29], s: [0.28, 0.28, 0.05], ol: 0 }); part(bk, G.s, INKC, { p: [s * 1.15, 0.4, -0.25], s: [0.12, 0.12, 0.04], ol: 0 }); });
    if (o.spikes) for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const a = -1.75 + i * 0.4375, y = 0.75 - r * 0.42; part(g, G.c, r % 2 ? o.spikes[0] : o.spikes[1], { p: [Math.sin(a) * 0.88, y + Math.cos(a) * 0.35, -0.3 - r * 0.05], s: [0.14, 0.5, 0.14], r: [-0.5, 0, -a] }); }
    if (o.tails) for (let i = 0; i < o.tails; i++) { const a = (i - (o.tails - 1) / 2) * 0.36, L = 2.0; part(g, G.s, m, { p: [Math.sin(a) * L * 0.55, -0.75 + Math.cos(a) * L * 0.55, -0.55 - (i % 2) * 0.12], s: [0.2, 0.85, 0.16], r: [0, 0, -a] }); part(g, G.s, o.tip || lt, { p: [Math.sin(a) * L * 0.92, -0.75 + Math.cos(a) * L * 0.92, -0.5 - (i % 2) * 0.12], s: [0.2, 0.32, 0.17], r: [0, 0, -a] }); }
    part(g, G.s, m, { p: [0, -0.55, 0], s: [0.72, 0.78, 0.62] }); part(g, G.s, lt, { p: [0, -0.55, 0.36], s: [0.46, 0.56, 0.32], ol: 0 });
    if (o.mane) for (let i = 0; i < 14; i++) { const t = i / 14 * PI * 2; part(g, G.s, i % 2 ? o.mane[0] : o.mane[1], { p: [Math.cos(t) * 0.86, 0.5 + Math.sin(t) * 0.8, -0.14], s: 0.31 }); }
    part(g, G.s, m, { p: [0, 0.5, 0], s: [0.8, 0.66, 0.68] });
    if (o.muzzle !== false) { part(g, G.s, lt, { p: [0, 0.3, 0.52], s: [0.4, 0.27, 0.28], ol: 0.02 }); part(g, G.s, o.nose || INKC, { p: [0, 0.42, 0.79], s: [0.1, 0.07, 0.07], ol: 0 }); } else smile(g, 0.34, 0.68, 0.22);
    eyes(g, 0.64, 0.52, 0.34, o.eye || 0.16);
    both(s => {
      part(lg, G.s, ft, { p: [s * 0.34, -1.25, 0.26], s: [0.26, 0.15, 0.36] }); part(g, G.s, m, { p: [s * 0.62, -0.42, 0.26], s: [0.17, 0.32, 0.18], r: [0, 0, s * 0.4] });
      if (o.cheek) part(g, G.s, o.cheek, { p: [s * 0.54, 0.38, 0.5], s: [0.13, 0.08, 0.06], ol: 0 });
      if (EARS[o.ear]) EARS[o.ear](g, s, m, o.earIn || '#FFB0A0');
      if (HORNS[o.horn]) HORNS[o.horn](g, s, o.hornCol || '#FFF7E0');
    });
    if (o.horn === 'uni') { part(g, G.c, o.hornCol || GOLD, { p: [0, 1.42, 0.24], s: [0.13, 0.75, 0.13], r: [0.25, 0, 0] }); }
    if (o.crest) for (let i = 0; i < 5; i++) part(g, G.s, o.crest[i % o.crest.length], { p: [0, 1.16 - i * 0.2, -0.32 - i * 0.12 + (i > 2 ? 0.1 : 0)], s: [0.17, 0.26, 0.26] });
    if (o.tail === 'thin') for (let i = 0; i < 9; i++) part(g, G.s, o.tailCol || m, { p: [0.55 + i * 0.09, -0.95 + i * i * 0.017, -0.45], s: 0.09, ol: 0.025 });
    if (o.tail === 'puff') part(g, G.s, lt, { p: [0.45, -0.9, -0.55], s: 0.3 });
    if (o.tail === 'cat') for (let i = 0; i < 10; i++) part(g, G.s, (o.tailCols || [m])[i % (o.tailCols || [m]).length], { p: [0.6 + Math.sin(i * 0.33) * 0.45, -0.95 + i * 0.17, -0.42], s: 0.15 });
    if (o.tail === 'lion') { for (let i = 0; i < 8; i++) part(g, G.s, m, { p: [0.55 + i * 0.09, -0.95 + i * 0.12, -0.45], s: 0.1 }); part(g, G.s, o.mane[0], { p: [1.28, 0.05, -0.45], s: 0.24 }); }
    if (o.collar) { part(g, G.y, o.collar, { p: [0, -0.02, 0], s: [0.56, 0.12, 0.5] }); part(g, G.o, o.gem || GOLD, { p: [0, -0.08, 0.56], s: 0.12 }); }
    if (o.spots) dots(g, [[-0.42, 0.98, 0.3], [0.1, 1.09, 0.25], [0.5, 0.92, 0.28], [-0.66, 0.6, 0.38]], o.spots, 0.09);
    if (o.halo) part(g, G.tf, o.halo, { p: [0, 1.75, -0.05], s: 0.48, r: [1.3, 0, 0], ol: 0.025 });
  }
  const EARS = {
    round(g, s, m, i) { part(g, G.s, m, { p: [s * 0.66, 1.1, -0.05], s: [0.4, 0.4, 0.14] }); part(g, G.s, i, { p: [s * 0.66, 1.1, 0.06], s: [0.26, 0.26, 0.09], ol: 0 }); },
    small(g, s, m, i) { part(g, G.s, m, { p: [s * 0.55, 1.05, 0], s: [0.22, 0.22, 0.14] }); part(g, G.s, i, { p: [s * 0.55, 1.05, 0.1], s: [0.12, 0.12, 0.07], ol: 0 }); },
    bunny(g, s, m, i) { part(g, G.s, m, { p: [s * 0.34, 1.55, -0.05], s: [0.2, 0.68, 0.14], r: [0, 0, -s * 0.18] }); part(g, G.s, i, { p: [s * 0.34, 1.55, 0.05], s: [0.1, 0.48, 0.09], r: [0, 0, -s * 0.18], ol: 0 }); },
    cat(g, s, m, i) { part(g, G.c, m, { p: [s * 0.48, 1.2, 0], s: [0.3, 0.62, 0.2], r: [0, 0, -s * 0.25] }); part(g, G.c, i, { p: [s * 0.48, 1.13, 0.09], s: [0.17, 0.4, 0.12], r: [0, 0, -s * 0.25], ol: 0 }); },
    gill(g, s, m, i) { fan(g, s * 0.62, 0.55, -0.1, s, 3, 0.85, 0.04, 0.75, 0.5, 0.12, [i, i, i]); },
    feeler(g, s, m, i) { for (let k = 0; k < 6; k++) part(g, G.s, m, { p: [s * (0.24 + k * 0.08), 1.1 + k * 0.13, 0.1], s: 0.055, ol: 0.02 }); part(g, G.s, i, { p: [s * 0.74, 1.92, 0.1], s: 0.14 }); }
  };
  const HORNS = {
    ram(g, s, k) { for (let i = 0; i < 8; i++) { const t = 1.9 - i * 0.62; part(g, G.s, k, { p: [s * (0.88 + Math.cos(t) * 0.33), 0.82 + Math.sin(t) * 0.33, 0.02 + i * 0.03], s: 0.2 - i * 0.014 }); } },
    two(g, s, k) { part(g, G.c, k, { p: [s * 0.36, 1.35, -0.05], s: [0.14, 0.72, 0.14], r: [0, 0, -s * 0.35] }); },
    antler(g, s, k) { part(g, G.c, k, { p: [s * 0.5, 1.5, -0.05], s: [0.09, 1.0, 0.09], r: [0, 0, -s * 0.4] }); part(g, G.c, k, { p: [s * 0.78, 1.5, -0.05], s: [0.07, 0.5, 0.07], r: [0, 0, -s * 1.1] }); part(g, G.c, k, { p: [s * 0.42, 1.72, -0.05], s: [0.06, 0.45, 0.06], r: [0, 0, s * 0.2] }); }
  };

  return {
    g_fedora: g => human(g, { skin: '#F0BE94', top: '#B03A5B', robe: true, belt: '#FFC93C', hair: '#C9CED6', style: 'bun' }),
    g_salt: g => human(g, { skin: '#D79C6E', top: '#244C8F', legs: '#46362B', hair: '#EDE6DA', beard: '#EDE6DA', hat: 'sailor', hatCol: '#244C8F', hatBand: '#FFC93C' }),
    g_fluff: g => human(g, { top: '#CDB2FF', robe: true, scarf: '#FF86A8', hair: '#fff', style: 'bun' }),
    g_fern: g => human(g, { skin: '#B97A50', top: '#F3E3B8', legs: '#7A5A3A', shoes: '#4A2413', scarf: '#D9793A', hair: '#7A3B16', beard: '#7A3B16' }),
    g_postie: g => human(g, { skin: '#8D5A3B', top: '#FF5A4E', legs: '#244C8F', belt: '#FFC93C', hair: '#1F1512', style: 'twin', hat: 'safari', hatCol: '#FF5A4E', hatBand: '#FFC93C' }),
    g_tinker: g => human(g, { top: '#F2A03D', legs: '#46646C', apron: '#46646C', hair: '#FF5A4E', style: 'spike' }),
    g_luma: g => human(g, { skin: '#D79C6E', top: '#5EB4F5', legs: '#3A2A6B', scarf: '#FFC93C', hair: '#3E1F10', style: 'twin' }),
    g_breeze: g => human(g, { top: '#fff', legs: '#5A6B78', cape: '#8EE3F5', scarf: '#5EB4F5', hair: '#B8B8BE', style: 'spike' }),
    pebblo: g => beast(g, { c: '#A9C77A', belly: '#F1EBC8', shell: '#8C8F97', shell2: '#B9BDC6', muzzle: false, cheek: '#F7A8A0', eye: 0.18 }),
    dotty: g => human(g, { top: '#FFC93C', legs: '#46646C', shoes: '#FF5A4E', hair: '#7A3B16', style: 'twin', hat: 'beanie', hatCol: '#5EB4F5', hatBand: '#fff', scarf: '#FF5A4E' }),
    nibbin: g => beast(g, { c: '#C9B8AC', belly: '#FBEFE6', ear: 'round', earIn: '#FFB3C7', nose: '#FF86A8', tail: 'thin', tailCol: '#FFB3C7', cheek: '#FFB3C7' }),
    baku: g => human(g, { skin: '#D79C6E', top: '#fff', legs: '#46646C', apron: '#FF8A80', hair: '#3E1F10', hat: 'chef', hatCol: '#fff', hatBand: '#FF5A4E', prop: 'pin' }),

    tuffle: g => beast(g, { c: '#F7F3EE', belly: '#fff', ear: 'bunny', earIn: '#FFB3C7', tail: 'puff', nose: '#FF86A8', cheek: '#FFB3C7', collar: '#86CF6E', gem: '#FFC93C' }),
    zinnia: g => human(g, { skin: '#B97A50', top: '#86CF6E', robe: true, belt: '#FF86A8', hair: '#4A2413', style: 'long', hat: 'flower', hatCol: '#FF86A8' }),
    bramblo: g => beast(g, { c: '#E5BE92', belly: '#FBEBD3', spikes: ['#7A4B2B', '#9A6A3A'], ear: 'small', cheek: '#FF9AA2' }),
    jory: g => human(g, { skin: '#8D5A3B', top: '#D9A066', legs: '#7A5A3A', shoes: '#4A2413', belt: '#4A2413', hair: '#1F1512', hat: 'safari', hatCol: '#E8D3A2', hatBand: '#5BAE52', prop: 'lantern' }),

    marlo: g => human(g, { top: '#fff', sleeve: '#3B7DD8', legs: '#244C8F', scarf: '#FF5A4E', hair: '#D9793A', beard: '#D9793A', hat: 'sailor', hatCol: '#fff', hatBand: '#3B7DD8', prop: 'anchor' }),
    glimmoth: g => beast(g, { c: '#EDE3FF', belly: '#fff', moth: ['#9CD3FF', '#CDB2FF', '#FFE066'], ear: 'feeler', earIn: '#FFE066', muzzle: false, cheek: '#FFB3C7', eye: 0.2 }),
    sena: g => human(g, { skin: '#F0BE94', top: '#2F8F5B', legs: '#6B4A2B', shoes: '#4A2413', belt: '#4A2413', cape: '#1F6B44', hair: '#2B1A12', style: 'bun', hat: 'band', hatCol: '#FFC93C', prop: 'bow' }),
    koralu: g => beast(g, { c: '#FFB3C7', belly: '#FFE9F0', ear: 'gill', earIn: '#FF5A7E', muzzle: false, cheek: '#FF86A8', tail: 'cat', tailCols: ['#FFB3C7'], spots: '#FF86A8' }),

    thundrik: g => beast(g, { c: '#DCE9F2', belly: '#8FB7D9', horn: 'ram', hornCol: '#5A6B8C', mane: ['#fff', '#BFD6E8'], collar: '#FFC93C', gem: '#5EB4F5', feet: '#8FB7D9' }),
    vesper: g => human(g, { skin: '#E8C4A8', top: '#3A2A6B', legs: '#241A47', cape: '#5B3FB5', belt: '#FF86A8', hair: '#CDB2FF', hat: 'hood', hatCol: '#5B3FB5', prop: 'daggers', propCol: '#FF86A8' }),
    prismew: g => beast(g, { c: '#FFD0DE', belly: '#fff', ear: 'cat', earIn: '#8EE3F5', nose: '#FF5A7E', tail: 'cat', tailCols: ['#FF8A80', '#FFC93C', '#86CF6E', '#5EB4F5', '#B58CFF'], collar: '#5EB4F5', gem: '#fff', spots: '#B58CFF' }),
    bron: g => human(g, { skin: '#C98A5C', top: '#A64B2A', legs: '#46362B', shoes: '#241A14', apron: '#5A3A22', belt: '#FFC93C', hair: '#B8B8BE', beard: '#B8B8BE', style: 'spike', prop: 'hammer', propCol: '#FF8A3D' }),

    solara: g => human(g, { skin: '#A9683F', top: '#FFB020', robe: true, belt: '#FF5A4E', hair: '#5A2A10', style: 'long', hat: 'sun', hatCol: '#FFC93C', hatBand: '#FF8A3D', prop: 'staff', propCol: '#FFE066' }),
    leovar: g => beast(g, { c: '#FFC55C', belly: '#FFF1D6', mane: ['#D9622B', '#FF8A3D'], ear: 'small', tail: 'lion', collar: '#FF5A4E', gem: '#FFE066' }),
    kaelen: g => human(g, { top: '#C9D6E0', sleeve: '#A9BAC7', legs: '#8FA0AE', shoes: '#5A6B78', cape: '#FF5A4E', belt: '#FFC93C', hair: '#E8C35A', hat: 'helm', hatCol: '#DCE9F2', hatBand: '#FF5A4E', prop: 'sword' }),
    unara: g => beast(g, { c: '#fff', belly: '#FDEBF3', horn: 'uni', wings: ['#fff', '#FFE48A', '#fff'], ear: 'cat', earIn: '#FFB3C7', crest: ['#FFC93C', '#FF86A8', '#8EE3F5'], tail: 'cat', tailCols: ['#FFC93C', '#FF86A8', '#8EE3F5'], feet: '#FFC93C' }),

    nyxarion: g => beast(g, { c: '#2A2350', belly: '#6E57C9', horn: 'two', hornCol: '#8EE3F5', wings: ['#4A3A9A', '#8EE3F5', '#4A3A9A'], wingN: 6, crest: ['#8EE3F5', '#B58CFF'], tail: 'cat', tailCols: ['#2A2350', '#4A3A9A'], spots: '#8EE3F5', nose: '#8EE3F5' }),
    seraphine: g => human(g, { skin: '#F6D2B8', top: '#fff', robe: true, belt: '#FFC93C', hair: '#F2D27A', style: 'long', wings: ['#fff', '#E6D4FF', '#fff', '#FFE9F0'], hat: 'halo', hatCol: '#FFC93C', prop: 'staff', propCol: '#B58CFF' }),
    kitsuro: g => beast(g, { c: '#FDF6EE', belly: '#fff', ear: 'cat', earIn: '#FF5A4E', tails: 9, tip: '#FF5A4E', spots: '#FF5A4E', collar: '#FF5A4E', gem: '#FFC93C', cheek: '#FF9AA2' }),
    tidarion(g) {                                                  // a crowned sea serpent rising from its coils
      const a = '#1E8FA8', b = '#8EE3F5', gd = '#FFC93C';
      for (let i = 0; i < 34; i++) { const t = i * 0.42, R = 1.05 - i * 0.016; part(g, G.s, i % 4 ? a : '#16718A', { p: [Math.cos(t) * R, -1.15 + i * 0.026, Math.sin(t) * R * 0.75], s: 0.29, ol: 0.03 }); }
      for (let i = 0; i < 7; i++) { part(g, G.s, a, { p: [0, -0.5 + i * 0.2, -0.12 + Math.sin(i * 0.6) * 0.14], s: [0.42, 0.3, 0.38] }); part(g, G.s, b, { p: [0, -0.5 + i * 0.2, 0.12 + Math.sin(i * 0.6) * 0.14], s: [0.27, 0.13, 0.2], ol: 0 }); }
      part(g, G.s, a, { p: [0, 1.05, 0.08], s: [0.66, 0.54, 0.62] }); part(g, G.s, b, { p: [0, 0.9, 0.56], s: [0.4, 0.26, 0.32] }); eyes(g, 1.2, 0.5, 0.3, 0.15); dots(g, [[-0.12, 1.0, 0.86], [0.12, 1.0, 0.86]], INKC, 0.04);
      both(s => { part(g, G.c, gd, { p: [s * 0.4, 1.85, -0.05], s: [0.09, 0.9, 0.09], r: [0, 0, -s * 0.4] }); part(g, G.c, gd, { p: [s * 0.66, 1.85, -0.05], s: [0.07, 0.45, 0.07], r: [0, 0, -s * 1.1] }); fan(g, s * 0.5, 0.95, -0.15, s, 3, 0.75, 0.06, 0.9, 0.4, 0.13, [b, '#CDB2FF', b]); });
      part(own(g, 'hat'), G.o, '#CDB2FF', { p: [0, 1.62, 0.3], s: [0.14, 0.2, 0.1] });
    }
  };
};
})();
