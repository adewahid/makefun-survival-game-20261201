// Frostpine — tuning constants. One place for every number the game balances on,
// so a play-test can retune the whole survival curve without touching logic.
export const CONFIG = {
  worldW: 2600,
  worldH: 1800,
  viewW: 1280,
  viewH: 800,
  dayLength: 100,          // seconds per full day/night cycle
  dawnHour: 6,             // day starts at 06:00
  nightStartHour: 20,      // wolves come out after 20:00
  winDay: 6,               // reach dawn of day 6 to win (survive 5 nights)
  playerSpeed: 230,
  playerRadius: 18,
  gatherRange: 90,
  chopHitsTree: 3,
  chopHitsRock: 3,
  woodPerTree: 3,
  stonePerRock: 3,
  berriesPerBush: 3,
  bushRegrow: 45,          // seconds before a picked bush fruits again
  campfireCost: { wood: 5, stone: 2 },
  shelterCost: { wood: 8 },
  campfireLight: 260,
  shelterHeal: 1.6,        // hp per second resting near shelter at night
  fireHeal: 0.8,
  hungerDrain: 100 / 260,  // hunger points per second (empty in ~4m20s)
  hungerNightMult: 1.5,
  starveDrain: 2.2,        // hp per second while hunger is 0
  berryFood: 22,
  meatFood: 30,
  wolfSpeed: 165,
  wolfBite: 12,
  wolfBiteCooldown: 1.1,
  wolfHp: 3,               // axe swings to kill a wolf
  axeDamage: 1,
  axeRange: 78,
  axeArc: 1.1,
  playerAttackCooldown: 0.38,
  wolfFearRadius: 170,     // wolves keep this far from a lit campfire
  meatDrop: 2,
};
