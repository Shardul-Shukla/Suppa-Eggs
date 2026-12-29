/* Every number you may want to tune lives here. The server uses most of them too: change those in GAME in api/index.py as well, tools/check_server.py finds what was forgotten. */
window.SUP = {
  config: {
    // the nest: free eggs arrive by themselves
    nestSize: 3,
    nestHours: 2,              // one new egg every this many hours, until the nest is full
    eggsPerDay: 15,            // most eggs opened in a day, from the nest and the bag together
    // chances out of 100,000 for a nest egg, must add up to 100,000. special: 1 = 0.001%
    nestOdds: { common: 50000, uncommon: 28000, rare: 15000, epic: 5500, legendary: 1400, mythic: 99, special: 1 },
    nestGuarantee: 25,         // this many nest eggs without an Epic or better, and the last one is at least Epic

    // mini games. Only the first winsPerDay wins each day pay and warm an egg; from hardAfter wins on they are a bit harder, and after most wins they give no XP either
    play: { kaudi: 50, chest: 0.15, winsPerDay: 9, warmMinutes: 20, hardAfter: 5, most: 60 },

    // card duels. stars: the most a team may have, smart: how often a visitor thinks before choosing (0 never, 1 always), for the first, second and third win of the day. friends: bonus for best friends in one team
    // cost: how many of those stars each rarity uses
    duel: { cost: { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, mythic: 6, special: 6 }, stars: 10, winsPerDay: 3, kaudi: 100, smart: [0.3, 0.6, 0.85], friends: 0.1, most: 30 },

    // shop
    eggPrice: { common: 500, uncommon: 1000, rare: 2500, epic: 6000, legendary: 15000, mythic: 40000 },
    specialHearts: 90,         // an egg with Takku or Ary costs Hearts. Those only come from playing, and nobody can buy them or give them away
    nameGems: 5,              // a new player name. The same number is in api/index.py, NAME_GEMS
    giftGems: 2,               // sending a gift to a friend. The same number is in api/index.py, GIFT_GEMS

    // the player's own level. base and step: going from level n to n + 1 costs base + n * step XP. kaudi: paid for every new level. unlock: the level at which each part of the game opens
    player: { max: 100, base: 20, step: 10, kaudi: 50, unlock: { duels: 3, wheel: 4, online: 5, guest: 8, shop: 10, clothes: 25 },
      xp: { egg: { common: 10, uncommon: 15, rare: 20, epic: 30, legendary: 50, mythic: 100, special: 200 }, fresh: 10, game: 10, duel: 20, online: 10, tried: 5, fun: 2, mission: 15, gift: 10, guest: 40 } },      // fresh: somebody new, online: on top for beating a real player, tried: for losing to one, fun: a win after the paid ones

    // the café. wage = Kaudi an hour for each worker
    wage: { common: 2, uncommon: 3, rare: 5, epic: 8, legendary: 12, mythic: 20, special: 30 },
    friendBonus: 0.2,          // best friends earn this much more while both are working (0.2 = 20%). The pairs are in characters.js
    tillHours: 8,              // the till stops filling after this many hours

    // Hearts come from the gift row, the daily wheel and playing on enough days of a week, always together with Gems. From nothing else
    weekDays: 5, weekGems: 2, weekHearts: 2,  // for playing on this many days of one week
    pageGems: 5,               // for finding every character of one rarity (not Special). Never Hearts: Kaudi helps to finish a rarity

    // duplicates turn into crumbs, and crumbs make a character you are missing
    crumbs:   { common: 1, uncommon: 2,  rare: 5,  epic: 15, legendary: 40,  mythic: 100, special: 500 },
    makeCost: { common: 5, uncommon: 10, rare: 25, epic: 75, legendary: 200, mythic: 500 },     // no special: Takku and Ary only come from Special eggs

    // levels. Going from level 3 to 4 costs 3 times the step. bonus: how much each level adds to the duel numbers (0.01 = 1%)
    level: { max: 10, bonus: 0.01, step: { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 6, mythic: 9, special: 10 } },

    guestCrumbs: 15,           // what the weekly guest gives once the café has every decoration

    // one gift a day. Missing a day never resets the row
    gifts: [{ kaudi: 150 }, { egg: 'common' }, { kaudi: 250 }, { egg: 'uncommon' }, { gems: 1, hearts: 1 }, { egg: 'rare' }, { egg: 'epic' }],

    // the daily wheel: one free spin every so many hours. The prizes go around the wheel in this order. w: the chance out of 100,000, must add up to 100,000, so 1 = 0.001%. A slice is exactly as big as its chance.
    // gold: these stand next to each other and share the golden slice, whose chest always holds one of these eggs
    wheel: { hours: 24, prizes: [
      { w: 25000, kaudi: 100 }, { w: 8000, egg: 'rare' }, { w: 17000, crumbs: 5 }, { w: 8000, kaudi: 500 }, { w: 20000, kaudi: 200 }, { w: 5000, gems: 1, hearts: 1 }, { w: 14000, egg: 'uncommon' },
      { w: 1900, egg: 'epic', gold: true }, { w: 1000, egg: 'legendary', gold: true }, { w: 99, egg: 'mythic', gold: true }, { w: 1, egg: 'special', gold: true }
    ] },

    // daily missions, paid the moment they are done. what: opens, wins or kinds (different games won)
    missions: [
      { id: 'open3', text: 'Open 3 eggs', what: 'opens', goal: 3, kaudi: 150 },
      { id: 'win5', text: 'Win 5 games', what: 'wins', goal: 5, kaudi: 200 },
      { id: 'kinds2', text: 'Win 2 different games', what: 'kinds', goal: 2, kaudi: 250 }
    ],
    missionBonusCrumbs: 5,     // for finishing all of them on one day

    siteUrl: 'https://suppaeggs.vercel.app',     // the address everybody gets, on shared pictures and in invitations. It is also in index.html, js/home.js and api/index.py (SITE), tools/check_server.py finds what was forgotten

    // chests won from games. kind and egg are weights
    chest: { kind: { kaudi: 70, egg: 30 }, kaudi: [100, 300], egg: { common: 55, uncommon: 30, rare: 15 } }
  }
};
