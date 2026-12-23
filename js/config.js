/* Every number you may want to tune lives here. Change it, reload, done. */
window.SUP = {
  config: {
    // timers
    breakMinutes: 10,          // wait after each egg
    restHours: 5,              // wait after every third egg
    eggsPerSession: 3,
    eggsPerDay: 15,

    // what a new player starts with
    starterEggs: { common: 2, uncommon: 2, rare: 2 },

    // mini games. plays = how many times per wait, cutMinutes = time removed by a win
    gate:  { kaudi: 60,  chest: 0.15 },                                          // the game before opening an egg
    break: { kaudi: 50,  chest: 0.15, plays: 6, cutMinutes: 1 },
    rest:  { kaudi: 200, chest: 0.40, plays: 3, cutMinutes: 30, hard: true },
    earn:  { kaudi: 60,  chest: 0.15 },                                          // safety net: no eggs and too little Kaudi to buy one

    // shop
    eggPrice: { common: 500, uncommon: 1000, rare: 2500, epic: 6000, legendary: 15000, mythic: 40000 },
    specialGems: 50,
    rollPrice: 8000,
    // chances out of 100,000, must add up to 100,000. special: 1 = 0.001%
    rollOdds: { epic: 80000, legendary: 17000, mythic: 2999, special: 1 },

    // chests won from games. kind and egg are weights
    chestEasy: { kind: { kaudi: 60, egg: 34, gems: 6 },  kaudi: [100, 300], gems: [1, 3], egg: { common: 55, uncommon: 30, rare: 15 } },
    chestHard: { kind: { kaudi: 52, egg: 38, gems: 10 }, kaudi: [300, 800], gems: [1, 3], egg: { common: 20, uncommon: 40, rare: 30, epic: 10 } }
  }
};
