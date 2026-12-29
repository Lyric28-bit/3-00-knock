export const CONFIG = {
  time: { hourSeconds: 120, startHour: 0, endHour: 6, siren: 2.25, knock: 3, knockWait: 40, lastAttack: 5, daySeconds: 180 },

  // visibility in metres by game hour, blended in between
  fog: [[0, 35], [1, 22], [2, 13], [3, 8], [5, 10], [6, 40]],

  player: { walk: 3.2, sprint: 5.5, sprintSeconds: 6, crouch: 1.6, heavy: 2.2, bag: 4, reach: 2.2, torch: 16, flares: 5, hits: 2, hurtSpeed: 0.7 },

  town: {
    radius: 190,
    rings: {
      near: { min: 45,  max: 65,  houses: 4, items: 5, value: [12, 28] },
      mid:  { min: 90,  max: 115, houses: 4, items: 5, value: [25, 45] },
      deep: { min: 145, max: 170, houses: 4, items: 5, value: [50, 90] }
    },
    heavyChance: 0.2, heavyValue: 2.5, pathShiftSeconds: 45, pathSafeDistance: 25
  },

  money: { targetPerSearcher: 2000, reviveHome: 40, reviveTaken: 120, outsideAtDawn: 0.5 },

  prices: { generator: [150, 300], beacon: 120, peephole: 80, steelDoor: 200, dog: 180, panicRoom: 350,
    torch: 90, rope: 60, flareGun: 120, wedge: 50, crowbar: 100, mirror: 160, decoy: 90 },

  keeper: { power: 3, tankSeconds: 180, fuelCans: 5, problemEvery: [40, 25], ignoreLimit: 30 },

  traps: {
    houseChance: n => Math.min(0.25 + 0.1 * n, 0.8), pathTraps: n => 2 + Math.floor(n / 2), playerCooldown: 20,
    shove: 15, kick: 3, snareAlone: 12, snareHelped: 2, bogSpeed: 0.35
  },

  // how far each sound carries, in metres
  noise: { whisper: 4, talk: 14, shout: 32, crouch: 1, walk: 5, sprint: 15, doorSlam: 30, kick: 28, musicBox: 40, flare: 45, radio: 10 },

  monsters: {
    listener:   { speed: 5.0, wander: 1.8, attackRange: 1.2, giveUp: 8 },
    tall:       { speed: 3.0, sees: 55, reach: 12, darkSeconds: 5 },
    undertaker: { speed: 2.0, arrives: [20, 40], stunned: 60 },
    guest:      { voiceRange: [15, 40], aloneSeconds: 20, exposed: 60, indoorSpeed: 3.6 }
  },
  bodyTakenAfter: 120,

  ghost: { perSecond: 0.6, nearFear: 1.4, cooldown: 6, lastAliveCost: 1.5, wearSeconds: 30,
    cost: { knock: 10, flicker: 15, clip: 20, sign: 30, slam: 35, dot: 35, beacon: 60, call: 60, wear: 100 } },

  siege: { attacksAt: [3.4, 3.9, 4.5], holdSeconds: 15, monsterInside: 20 }
};

export function visibility(hour) {
  const f = CONFIG.fog;
  for (let i = 1; i < f.length; i++) {
    if (hour <= f[i][0]) {
      const [h0, v0] = f[i - 1], [h1, v1] = f[i];
      return v0 + (v1 - v0) * (hour - h0) / (h1 - h0);
    }
  }
  return f[f.length - 1][1];
}
