"use strict";
// ============ SETTINGS: change these numbers to tweak the game! ============
// What every tank has, unless its own line below says something different.
const TANK = {
  kind: "tank", paint: { body: "#5f7556", second: "#33472f", pattern: "plain" },
  speed: 16, reverse: 6, accel: 6, turn: 0.95, turretTurn: 1.0, crew: 4,
  armor: { front: 80, side: 45, rear: 35, top: 20, turretFront: 90, turretSide: 55, turretRear: 40 },
  gun: { speed: 330, pen: 122, penLoss: 0.04, reload: 4.5, ammo: 40 },
  // Machine gun: great against planes, but it can't get through tank armor. spread: how much the bullets scatter.
  // trackDamage: how much each bullet wears down a tank's tracks when it hits them from the side (they have 100).
  mg: { speed: 430, pen: 15, delay: 0.09, ammo: 1000, damage: 10, spread: 0.004, trackDamage: 2,
    // Bot tanks: how far away they shoot at planes, and how badly they aim (bigger misses more).
    botRange: 300, botMiss: 0.06 },
};
globalThis.CONFIG = {
  battle: { tickets: 400, drain: 0.6, lossCost: 10, respawn: 5, captureTime: 9, maxTime: 900, teamSize: 6, planesPerTeam: 2 },
  gravity: 9.8,
  // A tank at least this many meters from the middle of its base can be abandoned.
  abandonDistance: 100,
  // How many tank cannon shells it takes to knock down each kind of building.
  buildings: { house: 2 },
  vehicles: {
    // Tanks copy everything from TANK above, then change what makes them special.
    medium: { ...TANK, name: "Badger", role: "Medium tank", about: "A solid all-round tank.",
      stats: { Armor: "80 mm front, 45 mm side", Damage: "Normal" } },
    panzer: { ...TANK, name: "Panzer IV", role: "Armored tank", about: "The thickest armor.", paint: { body: "#77766a", second: "#4b4a40", pattern: "plain" },
      stats: { Armor: "100 mm front, 60 mm side", Damage: "Normal" },
      armor: { front: 100, side: 60, rear: 45, top: 20, turretFront: 105, turretSide: 70, turretRear: 50 } },
    // secondWind: the first time it is destroyed it comes straight back on the spot, with its stats this much worse (0.25 is 25%)
    sherman: { ...TANK, name: "Sherman", role: "Mass-produced tank", about: "Destroy it once and it comes right back.", paint: { body: "#6b6b3f", second: "#474a2c", pattern: "plain" }, secondWind: 0.25,
      stats: { Armor: "80 mm front, 45 mm side", Damage: "Normal", "Second wind": "Once, 25% weaker" } },
    // extraHit: chance that a shell which gets through armor breaks one more thing inside (normally it is two)
    t34: { ...TANK, name: "T-34", role: "Hard-hitting tank", about: "Shells do a bit more damage.", paint: { body: "#4a6640", second: "#2f4029", pattern: "plain" },
      stats: { Armor: "80 mm front, 45 mm side", Damage: "A bit more" }, gun: { ...TANK.gun, extraHit: 0.4 } },
    fighter: {
      kind: "plane", name: "Kestrel", role: "Fighter",
      about: "Fast and nimble. Land at your airfield to rearm.",
      stats: { Speed: "290 km/h", Armor: "Very light", Weapon: "Machine guns, 4 missiles" },
      speed: 80, thrust: 16, stall: 28, turn: 0.95, climb: 0.8,
      gun: { speed: 430, pen: 22, delay: 0.07, ammo: 600, damage: 13 },
      // Boost: seconds it lasts, seconds to wait after it ends, extra engine push, and top speed while boosting.
      boost: { time: 5, wait: 7, push: 30, top: 125 },
      // Dodge roll: how long it takes, how long to wait between rolls, how fast it slides sideways,
      // and the distances (nearest, farthest) at which it shakes off a chasing missile.
      dodge: { time: 0.8, wait: 4, slide: 45, shake: [35, 230] },
      // wait: seconds between missiles. cone: how close the cursor must be to the enemy. turn: how sharply the missile can chase.
      missiles: 4, missile: { wait: 2, lockTime: 1, range: 650, cone: 0.06, speed: 210, turn: 0.25, life: 6 },
    },
  },
};
if (typeof module !== "undefined") module.exports = globalThis.CONFIG;
