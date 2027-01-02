"use strict";
// ============ SETTINGS: change these numbers to tweak the game! ============
// What every plane has, unless its own line below says something different.
const PLANE = {
  kind: "plane", paint: { body: "#748a96", second: "#32363a", pattern: "plain" },
  speed: 80, thrust: 16, stall: 28, turn: 0.95, climb: 0.8,
  gun: { speed: 430, pen: 22, delay: 0.07, ammo: 600, damage: 13, hurt: 35 },
  // Boost: seconds it lasts, seconds to wait if it is fully used up,
  // seconds to refill from empty when released early, extra engine push, and top speed while boosting.
  boost: { time: 5, wait: 7, refill: 7, push: 30, top: 125 },
  // Dodge roll: how long it takes, how long to wait between rolls, how fast it slides sideways,
  // and the distances (nearest, farthest) at which it shakes off a chasing missile.
  dodge: { time: 0.8, wait: 4, slide: 45, shake: [35, 230] },
  // Flares (E): seconds between uses, how many drop, how long they burn, the distances (nearest, farthest) at which a chasing missile
  // goes after them, and for how many seconds after dropping them that works.
  flares: { wait: 15, count: 8, burn: 3, reach: [25, 250], fresh: 1 },
  // wait: seconds between missiles. cone: how close the cursor must be to the enemy. turn: how sharply the missile can chase.
  missiles: 4, missile: { wait: 2, lockTime: 1, range: 650, cone: 0.06, speed: 210, turn: 0.25, life: 6 },
};
// Bombers: big, slow planes that drop bombs and have guns that fire by themselves.
// tough: how much of the usual bullet damage they take. They also survive one missile. scale: how many times bigger than a jet they are.
// bomb: wait is seconds between bombs, kill is how close (meters) it destroys a tank, blast is how far it hurts soldiers, ship is damage to ships.
// guard: the automatic guns. They shoot at the closest enemy plane within range (meters). delay: seconds between bullets. miss: how much they scatter.
// chance: how many of the bullets are aimed at the plane. 0.5 means half of them. The rest fly past it.
// Attack helicopters. They use most of the numbers of the planes above.
const HELI = { ...PLANE, page: "helicopter", speed: 48, turn: 1.7, sturdy: 1.5, missiles: 8, missile: { ...PLANE.missile, wait: 3 }, flares: { ...PLANE.flares, wait: 10 },
  // rise and sink: how fast it goes up and down. lift and push: how quickly it speeds up, up and down and along the ground.
  // side and back: how much of the top speed it reaches sideways and backward. ceiling: the highest it can fly.
  heli: { rise: 13, sink: 14, lift: 26, push: 17, side: 0.7, back: 0.6, ceiling: 260 },
  // The gun under the nose. miss: how much the bullets spread. punch and crew: damage inside a tank, and the chance to knock out a crew member.
  gun: { speed: 420, pen: 42, delay: 0.1, ammo: 700, damage: 13, hurt: 35, miss: 0.006, punch: 9, crew: 0.03, steep: 80 },
};
const BOMBER = {
  ...PLANE, page: "bomber", points: 250, speed: 62, thrust: 13, stall: 26, turn: 0.55, climb: 0.45, tough: 0.4, scale: 1.75, reach: 16,
  boost: { ...PLANE.boost, push: 18, top: 88 }, missiles: 0,
  bombs: 8, bomb: { wait: 0.3, kill: 7, blast: 16, ship: 14, boom: 1.4 },
  guard: { range: 100, delay: 0.11, damage: 17, chance: 0.5, miss: 0.03, speed: 480 },
};
// How good the bots are. aim: how far off their shots are (bigger misses more). react: how long they take to shoot (bigger is slower).
// dodge: how often they use flares and roll away from missiles. Normal is 1 for all three.
const DIFFICULTIES = {
  easy: { name: "Easy", aim: 2.2, react: 1.9, dodge: 0.4 },
  normal: { name: "Normal", aim: 1, react: 1, dodge: 1 },
  hard: { name: "Hard", aim: 0.5, react: 0.55, dodge: 1.7 },
};
// What every tank has, unless its own line below says something different.
const TANK = {
  kind: "tank", paint: { body: "#5f7556", second: "#33472f", pattern: "plain" },
  speed: 16, reverse: 6, accel: 6, turn: 0.95, turretTurn: 1.0, crew: 4,
  armor: { front: 80, side: 45, rear: 35, top: 20, turretFront: 90, turretSide: 55, turretRear: 40 },
  gun: { speed: 330, pen: 122, penLoss: 0.04, reload: 4.5, ammo: 40 },
  // Machine gun: great against planes, but it can't get through tank armor. spread: how much the bullets scatter.
  // trackDamage: how much each bullet wears down a tank's tracks when it hits them from the side (they have 100).
  mg: { speed: 430, pen: 15, delay: 0.09, ammo: 1000, damage: 10, hurt: 30, spread: 0.004, trackDamage: 2,
    // Bot tanks: how far away they shoot at planes, and how badly they aim (bigger misses more).
    botRange: 300, botMiss: 0.06, footRange: 190, footMiss: 0.018 },
};
const SOLDIER = {
  kind: "soldier", paint: { body: "#6b7048", second: "#3f4630", pattern: "plain" },
  walk: 6.5, sprint: 11, jump: 5.5, health: 100,
  healWait: 6, heal: 14, // seconds without being hit before healing starts, and health healed each second
  // damage: against planes. hurt: against soldiers. clip: bullets before reloading.
  // head: damage for a hit to the head, if it is different. single: one shot for each click. moving: how many times worse the aim gets while running.
  // zoom: camera view while aiming (smaller sees farther), and scope: true looks through the scope. kick: how much the view jumps. sight: how far away bots use it.
  gun: { name: "Rifle", speed: 500, pen: 5, delay: 0.11, damage: 2, hurt: 20, spread: 0.004, moving: 2, clip: 30, reload: 2, zoom: 34, sight: 170 },
  // blast: how close it must land to hurt soldiers. refill: seconds to get one back at a camp or a point your team holds.
  rocket: { speed: 140, pen: 85, penLoss: 0, reload: 4, ammo: 3, drop: 0.35, blast: 5, refill: 5 },
  grenades: 3, smokes: 1,
  lossCost: 2, points: 40, // tickets lost when a soldier goes down, and score for the one who did it
};
const SHIP = {
  kind: "ship", paint: { body: "#7d8a94", second: "#55616b", pattern: "plain" },
  speed: 14, reverse: 5, accel: 1.8, turn: 0.2, turretTurn: 0.55,
  // Each turret: how high and how far forward it is. guns: how far each gun is from the middle of its turret.
  turrets: [{ name: "Front", y: 6.6, z: 16 }, { name: "Rear", y: 6.6, z: -17, rear: true }],
  // miss: how far shells scatter, for each meter of distance. blast: how close they must land to hurt. ship: damage to another ship, out of 100.
  // boom: size of the explosion.
  gun: { speed: 150, pen: 150, penLoss: 0.02, reload: 7, miss: 0.01, blast: 9, ship: 7, boom: 1, barrel: 9, guns: [-0.6, 0.6] },
  // armor: takes only this much of the usual damage. wait: seconds until a new one replaces a sunk one.
  armor: 1, wait: 75, lossCost: 20, points: 400,
  // Its size: half its length, half its width, its height, and how much room other ships must leave (keel, wide). reach: the farthest part from its middle.
  long: 30, beam: 4.4, tall: 27, keel: 25, wide: 12, reach: 34,
  view: { high: 30, back: 62, zoom: 17, skip: 98 }, // where the camera is
};
globalThis.CONFIG = {
  battle: { tickets: 1150, drain: 0.6, lossCost: 10, respawn: 5, pointSize: 50, lastGo: 25, assistTime: 60, captureTime: 9, maxTime: 600, // maxTime: seconds on the clock. When it runs out, the team with the most points wins
    // Fighters on each team. You take one of the spots.
    team: { soldier: 10, plane: 5, tank: 5 }, bombers: 1, // bombers: how many of the planes are bombers
    soldiers: { soldier: 0.4, marksman: 0.25, sniper: 0.15, paratrooper: 0.2 }, // how the bot soldiers on each team are split up
    // Extra ships for each team on maps with a sea.
    ships: { destroyer: 2, battleship: 2, submarine: 1 }, subs: 2 }, // subs: on attack and defend maps the defenders have only this many submarines, and the attackers have none
  // Maps marked "assault" below: one team attacks and the other defends. The defenders start with all three points, and the attackers take them one at a time: A, B, then C.
  // tickets: for the attackers only. time: seconds the defenders must hold out, and more: extra seconds for each captured point. captureTime: like above, but slower. defendWait: seconds before a defending bot comes back (you never wait longer).
  assault: { tickets: 1150, time: 420, more: 75, captureTime: 65, defendWait: 8,
    forts: { tickets: 1900, time: 420, more: 75, captureTime: 55, defendWait: 5 } }, // on maps with pillboxes, which are hard to attack
  // Each team has one aircraft carrier on maps with a sea. It sails by itself. armor: takes only this much of the usual damage. wait: seconds until a new one comes.
  // catapult: how hard it launches planes. cable: how hard the cable stops them.
  carrier: { kind: "ship", carrier: true, names: ["Carrier Bluebird", "Carrier Redwing"], armor: 0.35, wait: 120, lossCost: 60, points: 1500, speed: 4, catapult: 34, cable: 45, tall: 40, keel: 65, wide: 31, reach: 85, flak: { x: 17, y: 14, z: 40, range: 330 },
    // Small guns that shoot at enemy ships by themselves. spots: where they are [across, up, forward]. back: how far they can hit back at a ship that just hurt the carrier.
    guns: { spots: [[21, 9, 25], [21, 9, -35], [-21, 9, 25], [-21, 9, -35]], range: 700, back: 1000, reload: 5, turn: 0.8, speed: 150, miss: 0.02, ship: 0.7, pen: 40, penLoss: 0.02 } },
  landing: {
    // The transport plane flies by itself, and every map with land has one for each team. Paratroopers ride in it and jump out. seats: where everyone sits [across, forward].
    // wait: seconds until a new one comes. leave: seconds until it goes after the first one gets in, and hurry: the same once you are in it.
    // It waits in a circle (circle: meters) over its own airfield, then flies over the points. high: meters above the ground.
    c47: { kind: "plane", fly: true, landing: true, carries: "paratrooper", name: "Transport plane", seats: [[0, 2], [0, 1], [0, 0], [0, -1], [0, -2], [0, -3]], floor: 0,
      speed: 50, turn: 0.42, high: 140, circle: 130, wait: 45, leave: 14, hurry: 6, lossCost: 5, points: 300, tough: 0.4, scale: 1.75, reach: 16, missiles: 0 },
  },
  // Grenades. fuse: seconds until they go off. speed: the hardest throw (about 33 m). wait: seconds between throws. blast: how close hurts soldiers.
  // close: this close to a tank does real damage, and near: this close only hurts its tracks. refill: seconds to stand still at a camp or base to get them all back.
  // bots: seconds between smoke grenades from bots, for all of them together. clear: bots never throw one this close to a real player.
  // Smoke grenades: size of the cloud in meters, and time it lasts. Nobody can see through it, not even bots.
  grenade: { fuse: 2.6, speed: 19, wait: 0.9, blast: 8, close: 1.6, near: 4, refill: 2 },
  smoke: { fuse: 1.4, size: 7, time: 12, bots: 45, clear: 40 },
  // Drones that soldiers fly (F). wait: seconds after one is gone until the next is ready. battery: seconds it can fly. range: how far from the soldier it can go.
  // speed and lift: how fast it flies, and goes up and down. blast: how close it must go off to hurt soldiers. near: breaks a tank's tracks this close.
  // engine, tracks, crew: damage to a tank it rams. ship: damage to a ship. bots: seconds between bot drones, for each team. botSpeed: how much slower bots fly.
  drone: { wait: 15, battery: 25, range: 400, speed: 27, lift: 11, push: 45, blast: 9, near: 5, engine: 70, tracks: 70, crew: 2, ship: 10, bots: 25, botSpeed: 0.7 },
  // Jumping out: fall and sink are how fast you drop without and with the parachute, steer and glide how fast you can move sideways, and auto is the height where it opens by itself.
  parachute: { fall: 42, sink: 8, steer: 14, glide: 9, auto: 40 },
  // Where the glass over the pilot is on each plane: [back, front, bottom, top], measured from the middle of the plane. It matches the 3D models. A bullet in there takes the plane down at once.
  // width: from the middle to each side. deep: how many meters of plane a bullet can go through and still reach the pilot.
  cockpit: { apache: [0.6, 3.1, 0.35, 1.35], viper: [0.5, 3, 0.3, 1.2], havoc: [0.7, 3, 0.35, 1.4], alligator: [1, 3, 0.35, 1.3], ectiger: [0.7, 3.1, 0.3, 1.3], z10: [0.6, 3, 0.35, 1.35], z19: [0.6, 2.8, 0.35, 1.3],
    c47: [2.6, 3.9, 0.4, 1.05], width: 0.45, deep: 2.2, jet: [1, 3.4, 0.2, 1.05], bomber: [2.1, 3.7, 0.4, 1.05],
    a10: [2.2, 4.5, 0.4, 1.3], f22: [1.6, 4.4, 0.15, 0.8], f35: [2.2, 4.4, 0.15, 0.8], f15j: [1.4, 3.7, 0.1, 0.65], f2: [0.6, 3.8, 0.1, 0.7], fa50: [0.2, 3.9, 0.15, 0.9],
    mig29: [1.3, 3.5, 0.1, 0.8], rafale: [0.9, 4.2, 0.15, 0.9], su57: [2.1, 4.2, 0.1, 0.8], typhoon: [1, 3.7, 0.15, 1], j20: [2.4, 4.2, 0.2, 0.95], me262: [-0.1, 1.9, 0.2, 1.05], zero: [-0.1, 1.95, 0.5, 1], j35: [2.4, 4.3, 0.15, 0.82], kf16: [1.4, 3.3, 0.2, 0.78], alphajet: [1, 4, 0.25, 1], harrier: [2, 4.7, 0.2, 1.05], mirage2000: [1.5, 3.7, 0.2, 1], g4m: [0.9, 3.8, 0.2, 0.85], lancaster: [2.5, 4, 0.2, 0.85], he111: [2, 4.5, 0.1, 0.8], tu95: [3.5, 4.6, -0.1, 0.45], b17: [2.8, 4.5, -0.3, 0.7], j10: [1.9, 3.5, 0.3, 0.85], leo451: [2.4, 4.1, 0.1, 0.8], h6: [4.2, 6.1, -0.3, 0.35] },
  // An engine under this many percent (below) leaks fuel. slow and fast: percent of the tank lost each second when it just starts and with a wrecked engine.
  // plane and tank: how much engine power is left when the fuel is gone. refill: fuel gained for each percent repaired.
  // Tanks catch fire too: they lose a crew member every (crew) seconds, and repairing for (hold) seconds puts it out.
  // Pillboxes and anti-air guns next to the points. They fight for the team that holds the point.
  // hits: shells or rockets to destroy it. back: seconds until it is rebuilt. turn: how fast it turns. low and high: how far down and up it can aim.
  // belt: bullets before reloading. range: how far the automatic gun (pillbox) or a bot gunner (anti-air) shoots.
  // auto: what is different when a pillbox shoots by itself. miss: how far off its aim is, for each meter of distance.
  difficulties: DIFFICULTIES,
  nests: {
    pillbox: { name: "Pillbox", hits: 4, back: 90, turn: 3, low: -0.5, high: 0.7, speed: 500, pen: 6, delay: 0.09, damage: 4, hurt: 22, spread: 0.006, belt: 100, reload: 4, range: 120, auto: { delay: 0.16, hurt: 12, spread: 0.012, miss: 0.03 } },
    howitzer: { name: "155 mm Howitzer", hits: 3, back: 90, turn: 0.85, low: -0.15, high: 1.1, speed: 82, pen: 145, delay: 5, belt: 1, reload: 5, blast: 14, ship: 65 },
    flak88: { name: "88 mm Flak", hits: 3, back: 90, turn: 1.8, low: 0, high: 1.54, speed: 510, pen: 12, damage: 75, hurt: 35, delay: 1.6, belt: 1, reload: 1.6, range: 700, radius: 18 },
    aagun: { name: "Anti-air gun", hits: 2, back: 90, turn: 2.6, low: -0.12, high: 1.45, speed: 560, pen: 8, delay: 0.1, damage: 14, hurt: 30, spread: 0.005, belt: 80, reload: 3.5, range: 380, miss: 0.055 },
  },
  // Planes catch fire when a hit leaves the engine under this many percent (below). burn: percent of the wings lost each second.
  // Diving at least this steeply (dive, 1 is straight down) for this many seconds (time) puts it out, and so does landing. safe: seconds before it can catch fire again.
  fire: { below: 25, burn: 5, dive: 0.35, time: 1.5, safe: 6, crew: 6, hold: 2 },
  leak: { below: 75, slow: 1.2, fast: 4, plane: 0.4, tank: 0.45, refill: 1.5 },
  // Destroyed tanks sometimes stay as rusty, burning wrecks that block the way and stop shells. chance: how often. time: seconds until they are gone.
  // most: how many at once (the oldest goes first). size: meters from the middle to the edge.
  wreck: { chance: 0.2, time: 45, most: 10, size: 2.2 },
  // Tanks can get stuck in the snow. chance: rolled each time a tank has driven this many meters (every) in snow. time: seconds stuck.
  // maps: which ground counts as snow ("" is open ground). Roads and ice are always safe.
  snow: { chance: 0.1, every: 100, time: 4, maps: { bulge: [""], leningrad: ["", "street"] } },
  gravity: 9.8,
  // A tank at least this many meters from the middle of its base can be abandoned.
  abandonDistance: 100,
  // How many tank cannon shells it takes to knock down each kind of building (block: city block, shell: burnt-out building, ruin: one piece of broken wall).
  buildings: { house: 2, church: 3, block: 3, shell: 3, chimney: 2, ruin: 1, hedge: 1, bunker: 4, pillbox: 4, aagun: 2, flak88: 3, howitzer: 3, castle: 3, hall: 3, bags: 1, crane: 2, warehouse: 3, fort: 3, seawall: 2, crate: 1 },
  // Paint shop choices. Add your own colors here!
  paint: {
    patterns: { plain: "Plain", camo: "Camo", stripes: "Stripes", digital: "Digital" },
    colors: { Olive: "#5f7556", Forest: "#33472f", Sand: "#c2a878", Brown: "#6b4e37", Gray: "#748a96", Charcoal: "#32363a",
      White: "#e9e8e1", Red: "#b5382c", Orange: "#e0782b", Yellow: "#e8c33c", Green: "#4fa04a", Teal: "#2c8f8c", Blue: "#3468b8", Purple: "#7150a8", Pink: "#e286ab" },
  },
  // MP3 filenames in music/, without the extension. A map can also use its own array.
  soundtracks: {
    open: ["Rolling-Thunder-Pulse", "Iron-Horizon"],
    winter: ["Frozen-Front-II", "Whiteout"],
    urban: ["City-of-Ashes", "Broken-Streets"],
    coastal: ["Storm-the-Shores", "Undertow"],
  },
  // The layout of each map is in sim.js, and its colors are in render.js.
  maps: {
    hills: { soundtrack: "open", name: "Green Hills", about: "Rolling hills with a village in the middle. Good for everything." },
    normandy: { soundtrack: "coastal", assault: true, name: "Normandy", about: "Fight from a beach with bunkers to fields split by hedgerows." },
    stalingrad: { soundtrack: "urban", assault: { tickets: 1100, defendWait: 9 }, name: "Stalingrad", about: "A ruined city with two broken factories. Great for infantry." },
    kursk: { soundtrack: "open", name: "Kursk", about: "Huge golden fields with trenches. Great for tanks." },
    leningrad: { soundtrack: "winter", assault: { tickets: 1100, defendWait: 9 }, name: "Leningrad", about: "A snowy city with a frozen river. You can drive on the ice!" },
    iwojima: { soundtrack: "coastal", assault: { captureTime: 45, defendWait: 7 }, name: "Iwo Jima", about: "A volcano island with black sand. Fight your way up Mount Suribachi! Has ships." },
    okinawa: { soundtrack: "coastal", assault: true, name: "Okinawa", about: "Steep green ridges, bunkers, and a castle on a hill in the middle. Has ships." },
    alamein: { soundtrack: "open", name: "El Alamein", about: "A hot desert with sand dunes, rocky ridges, and trenches. Great for long tank shots." },
    // battle: changes to the teams on this map only
    midway: { soundtrack: "coastal", name: "Midway", about: "Two small islands with shallow water between them, and ocean all around. Lots of planes and ships!",
      battle: { tickets: 1700, team: { soldier: 6, plane: 10, tank: 4 }, bombers: 2, ships: { destroyer: 3, battleship: 2, submarine: 1 } } },
    bulge: { soundtrack: "winter", assault: true, name: "The Bulge", about: "A thick snowy forest with roads, foxholes, and a village. Watch out for ambushes!" },
    incheon: { soundtrack: "urban", assault: { tickets: 1600, captureTime: 42, defendWait: 7 }, name: "Incheon", about: "A port city with docks, cranes, and a hill to climb. Has ships." },
    // only: what you can use on this map (everything, if there is no "only"). shipWait: seconds until a sunk ship is replaced on this map.
    kharkiv: { soundtrack: "urban", assault: { tickets: 1100, defendWait: 9 }, name: "Kharkiv", about: "A big city with tall buildings, wide streets, and a giant square in the middle." },
    kabul: { soundtrack: "urban", name: "Kabul", about: "A dusty city between snowy mountains, with steep hills and an old fort in the middle." },
    leyte: { soundtrack: "coastal", only: ["ship", "plane"], name: "Leyte Gulf", about: "A huge sea battle next to a green island. Only ships and carrier planes! Sail into the sea zones to capture them.",
      battle: { tickets: 1900, captureTime: 14, shipWait: 18, team: { soldier: 0, plane: 4, tank: 0 }, bombers: 0, ships: { destroyer: 6, battleship: 4, submarine: 2 } } },
    coral: { soundtrack: "coastal", only: ["ship", "plane"], name: "Coral Sea", about: "Bright blue water with coral reefs. Only ships and carrier planes, with extra submarines! Sail into the sea zones to capture them.",
      battle: { tickets: 1900, captureTime: 14, shipWait: 18, team: { soldier: 0, plane: 5, tank: 0 }, bombers: 0, ships: { destroyer: 6, battleship: 2, submarine: 3 } } },
    marne: { soundtrack: "open", only: ["soldier"], assault: { captureTime: 74, defendWait: 7 }, name: "Marne", about: "Trenches, wheat fields, and a river to cross. Only soldiers and paratroopers!", battle: { team: { soldier: 20, plane: 0, tank: 0 } } },
    chosin: { soundtrack: "winter", only: ["soldier"], assault: { captureTime: 84, defendWait: 7 }, name: "Chosin Reservoir", about: "Snowy mountains around a frozen lake. Only soldiers and paratroopers!", battle: { team: { soldier: 20, plane: 0, tank: 0 } } },
  },
  // Nations, in the order of the buttons in the menu. A vehicle without a nation is made up.
  // Plane radar. range: meters. sweep: seconds for one turn of the line.
  // size: how big each plane looks on radar. Below 1 it is stealthier, and also shows up later: 0.4 means a small dot, from 400 m instead of 1000.
  radar: { range: 1000, sweep: 1.5, size: {
    j20: 0.4, f22: 0.45, f35: 0.5, su57: 0.6, kf21: 0.75, fa50: 0.8, typhoon: 0.85, rafale: 0.85, j10: 0.85, f2: 0.9, mirage2000: 0.9, me262: 0.9, j35: 0.45, zero: 0.8, kf16: 0.9, alphajet: 0.9,
    ectiger: 0.6, z19: 0.7, viper: 0.9, z10: 0.9, alligator: 1, apache: 1, havoc: 1.1,
    c47: 1.6, harrier: 1, mig29: 1, tornado: 1.1, f15j: 1.2, a10: 1.2,
    haneul: 0.7, he111: 1.4, g4m: 1.4, leo451: 1.4, h6: 1.5, b17: 1.6, lancaster: 1.6, tu95: 1.7 } },
  // Coins you earn by playing a battle to the end. kill: coins for each enemy you destroy, up to killMax in one battle.
  coins: { finish: 5, win: 5, kill: 1, killMax: 10, point: 5 },
  // Upgrades you buy for one vehicle at a time. costs: coins for level 1, 2, 3, and so on. step: how much better each level makes that stat (0.05 is 5%).
  upgrades: { costs: [5, 10, 15, 20, 25], step: 0.05 },
  // What each vehicle costs to unlock. 0 means you start with it. Vehicles that are not listed (soldiers and ships) are free.
  // You start with one tank and one plane from each nation.
  prices: {
    sherman: 0, t34: 0, panzer: 0, challenger1: 0, amx30: 0, type90: 0, k1: 0, type96: 0,
    hellcat: 50, jagdpanther: 50, su100: 50, achilles: 50, asu85: 50, m56: 50, amx10: 60, type89: 60, tiger: 60, is2: 60, t90: 100, leclerc: 110, leopard2: 110, challenger2: 110, type99: 110, type10: 120, abrams: 130, k2: 130, challenger3: 130,
    a10: 0, mig29: 0, me262: 0, typhoon: 0, mirage2000: 0, f2: 0, fa50: 0, j10: 0,
    zero: 50, alphajet: 60, tornado: 70, kf16: 80, kf21: 100, rafale: 110, f15j: 110, harrier: 120, f35: 120, su57: 130, j35: 130, j20: 140, f22: 150,
    z19: 50, ectiger: 80, viper: 90, z10: 90, havoc: 110, alligator: 120, apache: 130,
    b17: 0, he111: 0, g4m: 0, leo451: 80, lancaster: 100, haneul: 110, h6: 130, tu95: 150,
  },
  // These used to cost coins. Anyone who bought one gets the coins back.
  // The Badger (medium) and the Kestrel (fighter) were taken out of the game, and coins spent on their upgrades come back too.
  refunds: { medium: 50, fighter: 50, t34: 50, panzer: 50, challenger1: 80, amx30: 70, type90: 90, k1: 80, type96: 80, mig29: 100, me262: 60, typhoon: 90, mirage2000: 80, f2: 80, fa50: 60, j10: 90,
    centurion: 0, leopardc1: 100, p51: 0, cf188: 90 }, // Canada was taken out of the game
  nations: { us: "USA", russia: "Russia", germany: "Germany", uk: "UK", france: "France", japan: "Japan", korea: "South Korea", china: "China" },
  vehicles: {
    // Tanks copy everything from TANK above, then change what makes them special.
    panzer: { ...TANK, nation: "germany", name: "Panzer IV", role: "Armored tank", about: "The thickest armor.", paint: { body: "#77766a", second: "#4b4a40", pattern: "plain" },
      stats: { Armor: "100 mm front, 60 mm side", Damage: "Normal" },
      armor: { front: 100, side: 60, rear: 45, top: 20, turretFront: 105, turretSide: 70, turretRear: 50 } },
    sherman: { ...TANK, nation: "us", name: "Sherman", role: "Mass-produced tank", about: "A dependable all-round tank.", paint: { body: "#6b6b3f", second: "#474a2c", pattern: "plain" },
      stats: { Armor: "80 mm front, 45 mm side", Damage: "Normal" } },
    // extraHit: chance that a shell which gets through armor breaks one more thing inside (normally it is two)
    t34: { ...TANK, nation: "russia", name: "T-34", role: "Hard-hitting tank", about: "Shells do a bit more damage.", paint: { body: "#4a6640", second: "#2f4029", pattern: "plain" },
      stats: { Armor: "80 mm front, 45 mm side", Damage: "A bit more" }, gun: { ...TANK.gun, extraHit: 0.4 } },
    // Modern tanks. They are as strong as the older ones: each is a little better at one thing and a little worse at another.
    abrams: { ...TANK, nation: "us", name: "M1 Abrams", role: "Modern tank", about: "Very tough from the front, with a strong 120 mm cannon.", paint: { body: "#a8946a", second: "#6f5f40", pattern: "plain" },
      stats: { Speed: "65 km/h", Armor: "86 mm front, 45 mm side", Turret: "106 mm front", Cannon: "Gets through 136 mm" },
      speed: 18, accel: 7, armor: { front: 86, side: 45, rear: 35, top: 20, turretFront: 106, turretSide: 62, turretRear: 40 }, gun: { ...TANK.gun, pen: 136 } },
    t90: { ...TANK, nation: "russia", name: "T-90", role: "Modern tank", about: "Shells do more damage, but it loads a little slower.", paint: { body: "#4d5c3c", second: "#a08a5c", pattern: "camo" },
      stats: { Damage: "More", Reload: "4.8 seconds" },
      gun: { ...TANK.gun, extraHit: 0.5, reload: 4.8 } },
    leopard2: { ...TANK, nation: "germany", name: "Leopard 2", role: "Modern tank", about: "Quick on its tracks, with a strong 120 mm cannon.", paint: { body: "#5a6650", second: "#2b3228", pattern: "camo" },
      stats: { Speed: "68 km/h", Armor: "84 mm front, 45 mm side", Cannon: "Gets through 138 mm" },
      speed: 19, accel: 7, armor: { front: 84, side: 45, rear: 35, top: 20, turretFront: 95, turretSide: 55, turretRear: 40 }, gun: { ...TANK.gun, speed: 350, pen: 138 } },
    challenger2: { ...TANK, nation: "uk", name: "Challenger 2", role: "Modern tank", about: "Thicker armor, but a little slower.", paint: { body: "#6a6f4d", second: "#3c4330", pattern: "plain" },
      stats: { Speed: "50 km/h", Armor: "90 mm front, 50 mm side" },
      speed: 14, accel: 5, armor: { front: 90, side: 50, rear: 35, top: 20, turretFront: 98, turretSide: 60, turretRear: 40 } },
    leclerc: { ...TANK, nation: "france", name: "Leclerc", role: "Modern tank", about: "Loads by itself, so it shoots faster. Its armor is a little thinner.", paint: { body: "#66714f", second: "#4a3a2a", pattern: "camo" },
      stats: { Reload: "4 seconds", Armor: "74 mm front, 42 mm side" },
      gun: { ...TANK.gun, reload: 4 }, armor: { front: 74, side: 42, rear: 35, top: 20, turretFront: 84, turretSide: 52, turretRear: 40 } },
    type10: { ...TANK, nation: "japan", name: "Type 10", role: "Modern tank", about: "Small and nimble. It turns and speeds up fast, but its armor is a little thinner.", paint: { body: "#59694a", second: "#7a5f42", pattern: "camo" },
      stats: { Turning: "Very good", Armor: "76 mm front, 42 mm side" },
      turn: 1.25, accel: 9, reverse: 9, armor: { front: 76, side: 42, rear: 35, top: 20, turretFront: 86, turretSide: 52, turretRear: 40 } },
    k2: { ...TANK, nation: "korea", name: "K2 Black Panther", role: "Modern tank", about: "Its turret turns fast and its shells fly fast, but it carries fewer of them.", paint: { body: "#5b6348", second: "#2f2c22", pattern: "camo" },
      stats: { Turret: "Turns 40% faster", Shells: "15% faster, carries 30" },
      turretTurn: 1.4, gun: { ...TANK.gun, speed: 380, ammo: 30 } },
    type99: { ...TANK, nation: "china", name: "Type 99", role: "Modern tank", about: "Its cannon gets through more armor, but it loads a little slower.", paint: { body: "#7d8258", second: "#4b5a38", pattern: "digital" },
      stats: { Cannon: "Gets through 132 mm", Reload: "4.9 seconds" },
      gun: { ...TANK.gun, pen: 132, reload: 4.9 } },
    challenger3: { ...TANK, nation: "uk", name: "Challenger 3", role: "Modern tank", about: "A new cannon that gets through a lot of armor, and a tough turret. It is slower and takes a little longer to load.", paint: { body: "#5b6344", second: "#33382a", pattern: "camo" },
      stats: { Cannon: "Gets through 138 mm", Armor: "88 mm front, 50 mm side", Reload: "4.8 seconds" },
      speed: 14.5, accel: 5, armor: { front: 88, side: 50, rear: 38, top: 20, turretFront: 100, turretSide: 60, turretRear: 42 }, gun: { ...TANK.gun, speed: 370, pen: 138, reload: 4.8 } },
    challenger1: { ...TANK, nation: "uk", name: "Challenger 1", role: "Modern tank", about: "Well armored all around, but a little slower to turn its turret.", paint: { body: "#6a6f4d", second: "#2f3026", pattern: "stripes" },
      stats: { Armor: "84 mm front, 52 mm side", Turret: "Turns 25% slower" },
      turretTurn: 0.75, armor: { front: 84, side: 52, rear: 42, top: 20, turretFront: 94, turretSide: 60, turretRear: 48 } },
    amx30: { ...TANK, nation: "france", name: "AMX-30", role: "Modern tank", about: "Light and quick, but its armor is a little thinner.", paint: { body: "#5d6b4a", second: "#39452f", pattern: "plain" },
      stats: { Speed: "68 km/h", Armor: "74 mm front, 42 mm side" },
      speed: 19, turn: 1.1, accel: 8, armor: { front: 74, side: 42, rear: 35, top: 20, turretFront: 84, turretSide: 52, turretRear: 40 } },
    type90: { ...TANK, nation: "japan", name: "Type 90", role: "Modern tank", about: "Loads by itself, so it shoots faster. It turns a little slower.", paint: { body: "#5d6a48", second: "#6f5638", pattern: "camo" },
      stats: { Reload: "4.1 seconds", Turning: "Slow" },
      turn: 0.75, gun: { ...TANK.gun, reload: 4.1 } },
    k1: { ...TANK, nation: "korea", name: "K1", role: "Modern tank", about: "Its shells fly very fast, so they are easier to land. It loads a little slower.", paint: { body: "#56604a", second: "#7a6a4c", pattern: "digital" },
      stats: { Shells: "30% faster", Reload: "4.7 seconds" },
      gun: { ...TANK.gun, speed: 430, reload: 4.7 } },
    type96: { ...TANK, nation: "china", name: "Type 96", role: "Modern tank", about: "Shells do a bit more damage, but its sides are a little thinner.", paint: { body: "#5f6f45", second: "#8c8455", pattern: "camo" },
      stats: { Damage: "A bit more", Armor: "80 mm front, 40 mm side" },
      gun: { ...TANK.gun, extraHit: 0.25 }, armor: { front: 80, side: 40, rear: 35, top: 20, turretFront: 90, turretSide: 50, turretRear: 40 } },
    tiger: { ...TANK, nation: "germany", name: "Tiger I", role: "Heavy tank", about: "Thick armor and a famous 88 mm cannon, but slow to drive and slow to turn its turret.", paint: { body: "#8f7d55", second: "#5a5a3a", pattern: "camo" },
      stats: { Speed: "43 km/h", Armor: "95 mm front, 75 mm side", Cannon: "Gets through 140 mm" },
      speed: 12, accel: 4.5, turn: 0.8, turretTurn: 0.65, armor: { front: 95, side: 75, rear: 60, top: 20, turretFront: 102, turretSide: 75, turretRear: 60 }, gun: { ...TANK.gun, speed: 380, pen: 140, reload: 4.9 } },
    is2: { ...TANK, nation: "russia", name: "IS-2", role: "Heavy tank", about: "A huge gun that hits hard, but it is slow, loads slowly, and carries few shells.", paint: { body: "#4a5632", second: "#39402a", pattern: "plain" },
      stats: { Speed: "47 km/h", Cannon: "Gets through 145 mm", Reload: "6.5 seconds, carries 28" },
      speed: 13, accel: 5, turn: 0.85, turretTurn: 0.8, armor: { front: 90, side: 55, rear: 45, top: 20, turretFront: 98, turretSide: 60, turretRear: 45 }, gun: { ...TANK.gun, pen: 145, reload: 6.5, ammo: 28, extraHit: 0.5 } },
    // Anti-tank vehicles work like tanks, but are built to destroy other tanks. page: which page of the menu they are on.
    // traverse: these have no turret, so the gun only swings this far to each side (0.2 is about 11 degrees). The whole vehicle turns to aim farther.
    hellcat: { ...TANK, nation: "us", page: "antitank", name: "Hellcat", role: "Fast tank hunter", about: "The fastest thing on tracks, but its armor is paper thin.", paint: { body: "#6d7048", second: "#40452c", pattern: "plain" },
      stats: { Speed: "86 km/h", Armor: "30 mm front, 20 mm side", Cannon: "Strong, quick reload" },
      speed: 24, reverse: 9, accel: 9, turn: 1.1, turretTurn: 1.2,
      armor: { front: 30, side: 20, rear: 20, top: 16, turretFront: 35, turretSide: 20, turretRear: 20 },
      gun: { ...TANK.gun, speed: 380, pen: 165, reload: 3.8 } },
    jagdpanther: { ...TANK, nation: "germany", page: "antitank", name: "Jagdpanther", role: "Armored tank hunter", about: "Its sloped lower front stops normal tank shells, but strong cannons and higher shots get through. No turret, so watch your sides!", paint: { body: "#a08c5c", second: "#5e5a3a", pattern: "plain" },
      stats: { Speed: "50 km/h", Armor: "80 mm front, 50 mm side", Cannon: "Very strong, no turret" },
      speed: 14, turn: 0.8, turretTurn: 0.6, traverse: 0.2,
      armor: { front: 80, side: 50, rear: 40, top: 20, turretFront: 105, turretSide: 50, turretRear: 40 },
      gun: { ...TANK.gun, speed: 400, pen: 185, reload: 5.5, extraHit: 0.4 } },
    su100: { ...TANK, nation: "russia", page: "antitank", name: "SU-100", role: "Heavy tank hunter", about: "The biggest gun, but slow to reload. No turret.", paint: { body: "#4d6142", second: "#31402b", pattern: "plain" },
      stats: { Speed: "54 km/h", Armor: "90 mm front, 45 mm side", Cannon: "Strongest, slow reload, no turret" },
      speed: 15, turn: 0.85, turretTurn: 0.6, traverse: 0.2,
      armor: { front: 90, side: 45, rear: 40, top: 20, turretFront: 90, turretSide: 45, turretRear: 40 },
      gun: { ...TANK.gun, speed: 380, pen: 220, reload: 7, ammo: 30, extraHit: 1 } },
    achilles: { ...TANK, nation: "uk", page: "antitank", name: "Achilles", role: "Tank hunter with a turret", about: "A strong gun on a turret that turns all the way around, but slowly. Its armor is thin.", paint: { body: "#565a38", second: "#2c2e22", pattern: "plain" },
      stats: { Speed: "50 km/h", Armor: "50 mm front, 30 mm side", Cannon: "Very strong, slow turret" },
      speed: 14, turn: 0.9, turretTurn: 0.6,
      armor: { front: 50, side: 30, rear: 25, top: 16, turretFront: 55, turretSide: 30, turretRear: 25 },
      gun: { ...TANK.gun, speed: 390, pen: 175, reload: 4.5 } },
    type89: { ...TANK, nation: "china", page: "antitank", name: "Type 89", role: "Modern tank hunter", about: "Its shells fly very fast and hit hard. Thin armor and few shells, so shoot and move.", paint: { body: "#5a6840", second: "#8a7a4c", pattern: "camo" },
      stats: { Speed: "61 km/h", Armor: "35 mm front, 22 mm side", Cannon: "Very strong, carries 25" },
      speed: 17, accel: 7,
      armor: { front: 35, side: 22, rear: 20, top: 16, turretFront: 40, turretSide: 22, turretRear: 20 },
      gun: { ...TANK.gun, speed: 430, pen: 195, reload: 5.5, ammo: 25 } },
    amx10: { ...TANK, nation: "france", page: "antitank", name: "AMX-10 RC", role: "Tank hunter on wheels", about: "Six big wheels instead of tracks. As fast as a car, and quick in reverse too, but its armor is paper thin.", paint: { body: "#5b6544", second: "#4a3a2a", pattern: "camo" },
      stats: { Speed: "85 km/h", Reverse: "50 km/h", Armor: "30 mm front, 20 mm side", Cannon: "Strong" },
      speed: 23.6, reverse: 14, accel: 8, turn: 0.95, turretTurn: 1.1,
      armor: { front: 30, side: 20, rear: 20, top: 16, turretFront: 35, turretSide: 20, turretRear: 20 },
      gun: { ...TANK.gun, speed: 390, pen: 160, reload: 4.5, ammo: 38 } },
    asu85: { ...TANK, nation: "russia", page: "antitank", name: "ASU-85", role: "Quick-firing tank hunter", about: "Made to be dropped from planes. It loads very fast and has a good sloped front, but the sides are thin. No turret.", paint: { body: "#4c5a38", second: "#5d5538", pattern: "plain" },
      stats: { Speed: "45 km/h", Armor: "75 mm front, 20 mm side", Cannon: "Quick reload, no turret" },
      speed: 12.5, turn: 0.95, turretTurn: 0.7, traverse: 0.2,
      armor: { front: 75, side: 20, rear: 18, top: 16, turretFront: 85, turretSide: 20, turretRear: 18 },
      gun: { ...TANK.gun, speed: 380, pen: 150, reload: 3.3, ammo: 45 } },
    m56: { ...TANK, nation: "us", page: "antitank", name: "M56 Scorpion", role: "Light tank hunter", about: "A very strong gun on a tiny open carrier. The gun swings wide without a turret, but there is almost no armor at all, so shoot first!", paint: { body: "#5a5c38", second: "#3a3c26", pattern: "plain" },
      stats: { Speed: "45 km/h", Armor: "18 mm front, 16 mm side", Cannon: "Very strong, swings 29 degrees" },
      speed: 12.5, accel: 9, turn: 1.25, turretTurn: 0.9, traverse: 0.5,
      armor: { front: 18, side: 16, rear: 16, top: 16, turretFront: 18, turretSide: 16, turretRear: 16 },
      gun: { ...TANK.gun, speed: 400, pen: 190, reload: 4.6, ammo: 29, extraHit: 0.4 } },
    soldier: { ...SOLDIER, name: "Rifleman", role: "Automatic rifle", about: "Good at everything. Best up close.",
      stats: { Speed: "Sprints at 40 km/h", Rifle: "30 bullets, hold to fire", Hits: "5 to stop a soldier", Rockets: "3, for the sides of tanks", Grenades: "3, and 1 smoke" } },
    marksman: { ...SOLDIER, name: "Marksman", role: "Semi-auto rifle", about: "Strong and accurate. Best at medium range.", paint: { body: "#5d6650", second: "#3a4236", pattern: "plain" },
      stats: { Speed: "Sprints at 40 km/h", Rifle: "10 bullets, one per click", Hits: "3, or 2 to the head", Rockets: "2, for the sides of tanks", Grenades: "1, and 3 smokes" }, grenades: 1, smokes: 3,
      gun: { ...SOLDIER.gun, name: "Semi-auto", speed: 650, delay: 0.22, damage: 4, hurt: 40, head: 80, spread: 0.0012, moving: 5, clip: 10, reload: 2.2, zoom: 20, sight: 230, single: true, kick: 0.004 },
      rocket: { ...SOLDIER.rocket, ammo: 2 } },
    sniper: { ...SOLDIER, name: "Sniper", role: "Bolt-action sniper", about: "One shot to the head is enough. Hide from tanks!", paint: { body: "#4f5a3c", second: "#7a7350", pattern: "camo" },
      stats: { Speed: "Sprints at 40 km/h", Rifle: "5 bullets, 1.5 s between shots", Hits: "2, or 1 to the head", Rockets: "None", Grenades: "1, and 3 smokes" }, grenades: 1, smokes: 3,
      gun: { ...SOLDIER.gun, name: "Sniper", speed: 850, delay: 1.5, damage: 8, hurt: 55, head: 150, spread: 0.0003, moving: 40, clip: 5, reload: 3, zoom: 9, scope: true, sight: 330, single: true, kick: 0.012 },
      rocket: { ...SOLDIER.rocket, ammo: 0 } },
    paratrooper: { ...SOLDIER, name: "Paratrooper", role: "Jumps from a plane", about: "Rides the transport plane and jumps out wherever you want. Deadly up close.", paint: { body: "#7b7350", second: "#4a4630", pattern: "camo" },
      stats: { Speed: "Sprints at 43 km/h", Rifle: "Submachine gun, 40 bullets", Hits: "6 to stop a soldier, but very fast", Rockets: "2, for the sides of tanks", Grenades: "3, and 1 smoke" }, sprint: 12,
      gun: { ...SOLDIER.gun, name: "Submachine gun", speed: 420, delay: 0.07, hurt: 17, spread: 0.009, moving: 1.3, clip: 40, reload: 1.7, zoom: 42, sight: 110 },
      rocket: { ...SOLDIER.rocket, ammo: 2 } },
    destroyer: { ...SHIP, name: "Destroyer", role: "Submarine hunter", about: "Big guns that reach far onto the land. Finds submarines with sonar, and drops depth charges on them.", turrets: [{ name: "Front", y: 6.2, z: 15.4 }, { name: "Rear", y: 5, z: -16.3, rear: true }],
      stats: { Speed: "50 km/h", Guns: "2 turrets, 4 big guns", Range: "Over 1 km", Sonar: "Finds submarines within 280 m" },
      // sonar: how far away it finds submarines that are underwater. charges: depth charges. wait: seconds between drops. fuse: seconds until they go off underwater.
      // blast: how close they must be, and ship: damage right next to one (less farther away).
      sonar: 280, charges: { wait: 6, fuse: 1.1, blast: 24, ship: 19 } },
    // Submarines. tubes: torpedoes ready at once, and each one takes gun.reload seconds to load again. arc: how far to the side (0.9 is about 50 degrees) it can fire. range: how far torpedoes go.
    // air: seconds it can stay underwater. refill: seconds on the surface to fill up again. dive: seconds to go down or up. deep: meters below the surface. under: speed underwater.
    submarine: { ...SHIP, name: "Submarine", role: "Hidden ship hunter", about: "Dives so nobody can see it, then sinks ships with torpedoes. Weak if it gets caught!", paint: { ...SHIP.paint, body: "#4a565e", second: "#2f3a42" },
      stats: { Speed: "43 km/h, 25 underwater", Torpedoes: "4, very strong against ships", Air: "50 seconds underwater", Armor: "Weak" },
      sub: true, speed: 12, under: 7, reverse: 4, accel: 2, turn: 0.26, turrets: [], tubes: 4, arc: 0.9, air: 50, refill: 18, dive: 3, deep: 7,
      gun: { speed: 32, reload: 14, delay: 0.9, range: 800, ship: 40, boom: 1.6, pen: 0, penLoss: 0 },
      armor: 1.5, wait: 60, lossCost: 20, points: 500, long: 28, beam: 2.6, tall: 12, keel: 23, wide: 9, reach: 32, view: { high: 21, back: 46, zoom: 2.6, skip: 78 } },
    battleship: { ...SHIP, name: "Battleship", role: "Heavy warship", about: "Slow, but super strong. Its anti-air guns fire by themselves.",
      stats: { Speed: "32 km/h", Guns: "3 turrets, 9 huge guns", Armor: "Very thick" }, paint: { ...SHIP.paint, body: "#6b7780" },
      speed: 9, reverse: 3, accel: 0.8, turn: 0.1, turretTurn: 0.3,
      turrets: [{ name: "Front", y: 7.1, z: 26.2 }, { name: "Second", y: 9.4, z: 11.4 }, { name: "Rear", y: 10, z: -30.5, rear: true }],
      gun: { speed: 165, pen: 300, penLoss: 0.02, reload: 15, miss: 0.012, blast: 14, ship: 10, boom: 1.6, barrel: 14, guns: [-1.4, 0, 1.4] },
      armor: 0.4, wait: 120, lossCost: 30, points: 800, flak: { x: 0, y: 17, z: -10, range: 250, rate: 0.4 },
      long: 54, beam: 8, tall: 38, keel: 47, wide: 15, reach: 60, view: { high: 46, back: 108, zoom: 30, skip: 165 } },
    // Bombers copy everything from BOMBER above.
    b17: { ...BOMBER, nation: "us", name: "B-17", role: "Flying fortress", about: "Covered in guns.", paint: { body: "#6b6f4a", second: "#4a4d35", pattern: "plain" },
      stats: { Speed: "223 km/h", Turning: "Slow", Bombs: "8" }, bombs: 8, speed: 62, guard: { ...BOMBER.guard, delay: 0.085 }, bonus: "Its automatic guns shoot 30% faster" },
    he111: { ...BOMBER, nation: "germany", name: "He 111", role: "Light bomber", about: "Easy to fly, with a big glass nose.", paint: { body: "#5a6650", second: "#39452f", pattern: "camo" },
      stats: { Speed: "216 km/h", Turning: "OK", Bombs: "6" }, bombs: 6, speed: 60, turn: 0.7, bonus: "Turns better than any other bomber" },
    g4m: { ...BOMBER, nation: "japan", name: "G4M", role: "Ship bomber", about: "Made for attacks at sea.", paint: { body: "#4a6145", second: "#8a8f86", pattern: "camo" },
      stats: { Speed: "238 km/h", Turning: "Slow", Bombs: "5" }, bombs: 5, speed: 66, bomb: { ...BOMBER.bomb, ship: 22 }, bonus: "Bombs hurt ships over 50% more" },
    leo451: { ...BOMBER, nation: "france", name: "LeO 451", role: "Quick bomber", about: "Gets in and out fast.", paint: { body: "#6a7a5a", second: "#6e5438", pattern: "camo" },
      stats: { Speed: "245 km/h", Turning: "Slow", Bombs: "7" }, bombs: 7, speed: 68, thrust: 17, bonus: "Speeds up 30% faster than the others" },
    lancaster: { ...BOMBER, nation: "uk", name: "Lancaster", role: "Heavy bomber", about: "Drops extra big bombs.", paint: { body: "#4a4f3a", second: "#2f3026", pattern: "camo" },
      stats: { Speed: "216 km/h", Turning: "Slow", Bombs: "10" }, bombs: 10, speed: 60, bomb: { ...BOMBER.bomb, kill: 9, blast: 20, boom: 1.7 }, bonus: "Bigger explosions" },
    haneul: { ...BOMBER, nation: "korea", name: "Haneul", role: "Made-up stealth bomber", about: "Its name means sky.", paint: { body: "#59646b", second: "#3c454b", pattern: "plain" },
      stats: { Speed: "259 km/h", Turning: "Slow", Bombs: "8" }, bombs: 8, speed: 72, bonus: "Small radar dot, so enemies find it later" },
    h6: { ...BOMBER, nation: "china", name: "H-6", role: "Jet bomber", about: "Two big jet engines.", paint: { body: "#8b959a", second: "#626c72", pattern: "plain" },
      stats: { Speed: "281 km/h", Turning: "Slow", Bombs: "9" }, bombs: 9, speed: 78, bonus: "The fastest bomber" },
    tu95: { ...BOMBER, nation: "russia", name: "Tu-95", role: "Giant bomber", about: "Four engines with huge propellers.", paint: { body: "#9aa3a6", second: "#6d777b", pattern: "plain" },
      stats: { Speed: "252 km/h", Turning: "Slow", Bombs: "12" }, bombs: 12, speed: 70, bonus: "Carries the most bombs" },
    // Planes copy everything from PLANE above, then change what makes them special. bonus: the text on the card for its always-on bonus.
    su57: { ...PLANE, nation: "russia", name: "Su-57", role: "Maneuver fighter", about: "The best at turning.", paint: { body: "#5d7f99", second: "#c9d3d8", pattern: "plain" },
      stats: { Speed: "300 km/h", Turning: "Amazing", Missiles: "4" }, speed: 83, turn: 1.35, climb: 1.05,
      bonus: "Turns even sharper than before" },
    j20: { ...PLANE, nation: "china", name: "J-20", role: "Stealth fighter", about: "Sneaks up on enemies.", paint: { body: "#4a5158", second: "#2b2f33", pattern: "plain" },
      stats: { Speed: "315 km/h", Turning: "OK", Missiles: "4" }, speed: 87, thrust: 17, turn: 0.88, boost: { ...PLANE.boost, top: 130 },
      sneaky: 1.5, bonus: "Enemies need 50% longer to lock on to it" }, // sneaky: how many times longer a lock takes
    f35: { ...PLANE, nation: "us", name: "F-35", role: "Sensor jet", about: "Locks on faster than the rest.", paint: { body: "#838b90", second: "#5c6469", pattern: "plain" },
      stats: { Speed: "285 km/h", Turning: "Good", Missiles: "4, fast lock" }, speed: 79, missile: { ...PLANE.missile, lockTime: 0.6 },
      radar: 1.4, bonus: "Locks on fastest, and spots enemies from 40% farther" }, // radar: how many times farther you see names
    a10: { ...PLANE, nation: "us", name: "A-10", role: "Tank hunter", about: "Slow but very tough.", paint: { body: "#59655a", second: "#39423b", pattern: "plain" },
      stats: { Speed: "215 km/h", Turning: "OK", Missiles: "4" }, speed: 60, thrust: 14, stall: 23, turn: 0.85, boost: { ...PLANE.boost, top: 95 },
      tough: 0.45, // takes only this much of the usual damage, and survives one missile
      gun: { ...PLANE.gun, pen: 150, damage: 17, punch: 35, crew: 0.2, steep: 86 }, // against tanks: damage inside, chance to knock out a crew member, and the steepest angle that doesn't bounce
      bonus: "Its big gun goes through tank armor, and it survives one missile" },
    f22: { ...PLANE, nation: "us", name: "F-22", role: "Dogfighter", about: "Built to beat other planes.", paint: { body: "#6e777d", second: "#4b545a", pattern: "plain" },
      stats: { Speed: "325 km/h", Turning: "Very good", Missiles: "4" }, speed: 90, thrust: 18, turn: 1.12, gun: { ...PLANE.gun, delay: 0.058 }, climb: 0.9, boost: { ...PLANE.boost, top: 135 },
      bonus: "Shoots 20% faster and turns sharper" },
    typhoon: { ...PLANE, nation: "uk", name: "Typhoon", role: "Quick fighter", about: "Leaps into the sky.", paint: { body: "#7f8b93", second: "#59646b", pattern: "plain" },
      stats: { Speed: "305 km/h", Turning: "Good", Missiles: "4" }, speed: 85, thrust: 21, climb: 0.95,
      bonus: "Speeds up 30% faster than the others" },
    rafale: { ...PLANE, nation: "france", name: "Rafale", role: "Missile carrier", about: "Always has another missile ready.", paint: { body: "#5f6a72", second: "#434c53", pattern: "plain" },
      stats: { Speed: "290 km/h", Turning: "Good", Missiles: "6" }, missiles: 6,
      bonus: "Carries 6 missiles instead of 4" },
    f2: { ...PLANE, nation: "japan", name: "F-2", role: "Ship hunter", about: "Made to guard the sea.", paint: { body: "#3f6f9e", second: "#2a4a78", pattern: "plain" },
      stats: { Speed: "295 km/h", Turning: "Good", Missiles: "4, strong against ships" }, speed: 82, missile: { ...PLANE.missile, ship: 24 }, gun: { ...PLANE.gun, ammo: 900 },
      bonus: "Missiles hurt ships 60% more, and it has 900 bullets instead of 600" },
    kf21: { ...PLANE, nation: "korea", name: "KF-21", role: "Boost fighter", about: "Brand new, with a big engine boost.", paint: { body: "#78848b", second: "#515c63", pattern: "plain" },
      stats: { Speed: "300 km/h", Turning: "Good", Missiles: "4" }, speed: 83, boost: { ...PLANE.boost, time: 7, top: 130 },
      bonus: "Boost lasts 7 seconds instead of 5" },
    tornado: { ...PLANE, nation: "germany", name: "Tornado", role: "Strike jet", about: "Hard to hit with missiles.", paint: { body: "#6b7168", second: "#474d45", pattern: "plain" },
      stats: { Speed: "310 km/h", Turning: "OK", Missiles: "4" }, speed: 86, turn: 0.88, flares: { ...PLANE.flares, wait: 9 },
      bonus: "Flares are ready in 9 seconds instead of 15" },
    // Helicopters
    apache: { ...HELI, nation: "us", name: "AH-64 Apache", role: "Tank hunter", about: "The round radar on top of its rotor finds targets fast.", paint: { body: "#4d5140", second: "#33372b", pattern: "plain" },
      stats: { Speed: "173 km/h", Turning: "Good", Missiles: "8" }, missile: { ...PLANE.missile, wait: 3, lockTime: 0.5 },
      bonus: "Missiles lock on twice as fast" },
    viper: { ...HELI, nation: "us", name: "AH-1Z Viper", role: "Air hunter", about: "Very narrow, so it is hard to hit from the front. Lands on skids.", paint: { body: "#76818a", second: "#5b656d", pattern: "camo" },
      stats: { Speed: "187 km/h", Turning: "Very good", Missiles: "8" }, speed: 52, turn: 1.9, missile: { ...PLANE.missile, wait: 3, turn: 0.4 },
      bonus: "Missiles turn 60% sharper, so they are good against planes" },
    havoc: { ...HELI, nation: "russia", name: "Mi-28 Havoc", role: "Flying tank", about: "Big and heavy, with thick armor.", paint: { body: "#586548", second: "#3a4632", pattern: "camo" },
      stats: { Speed: "166 km/h", Turning: "OK", Missiles: "8" }, speed: 46, turn: 1.5, tough: 0.75, // tough: survives one missile
      bonus: "Survives one missile, and bullets do 25% less damage" },
    alligator: { ...HELI, nation: "russia", name: "Ka-52 Alligator", role: "Two big rotors", about: "Its rotors spin in opposite ways, so it needs no tail rotor. The pilots sit side by side.", paint: { body: "#414b48", second: "#2f3836", pattern: "camo" },
      stats: { Speed: "180 km/h", Turning: "Amazing", Missiles: "8" }, speed: 50, turn: 2.3, coaxial: true, heli: { ...HELI.heli, side: 1, back: 0.8 }, // coaxial: a broken tail doesn't make it spin
      bonus: "Flies sideways at full speed, and never spins out of control" },
    ectiger: { ...HELI, nation: "germany", name: "Eurocopter Tiger", role: "Sneaky helicopter", about: "Light and slim. It stays hidden until it is close.", paint: { body: "#55603f", second: "#2c3128", pattern: "camo" },
      stats: { Speed: "184 km/h", Turning: "Very good", Missiles: "8" }, speed: 51, turn: 1.9,
      bonus: "A small radar dot, so enemies find it later" },
    z10: { ...HELI, nation: "china", name: "CAIC Z-10", role: "Missile carrier", about: "Always has another missile ready.", paint: { body: "#4b5546", second: "#363e32", pattern: "plain" },
      stats: { Speed: "176 km/h", Turning: "Good", Missiles: "10" }, speed: 49, missiles: 10, missile: { ...PLANE.missile, wait: 2 },
      bonus: "Carries 10 missiles, and the next one is ready sooner" },
    z19: { ...HELI, nation: "china", name: "Harbin Z-19", role: "Light scout", about: "Small and quick. Its tail rotor spins inside a ring.", paint: { body: "#5a6555", second: "#3e483b", pattern: "camo" },
      stats: { Speed: "202 km/h", Turning: "Very good", Missiles: "6" }, speed: 56, turn: 1.9, sturdy: 1.3, missiles: 6, heli: { ...HELI.heli, push: 22, rise: 15 },
      bonus: "The fastest helicopter, but it carries only 6 missiles" },
    // hover: it can stop in the air, and take off and land straight up and down. rise and sink: how fast it goes up and down while hovering.
    harrier: { ...PLANE, nation: "uk", name: "Harrier", role: "Hover jet", about: "Can stop in mid-air!", paint: { body: "#66736a", second: "#3f4a45", pattern: "plain" },
      stats: { Speed: "280 km/h", Turning: "Good", Missiles: "4" }, speed: 78, hover: { rise: 10, sink: 5, brake: 14 },
      bonus: "Hovers, and takes off and lands almost anywhere flat" },
    mirage2000: { ...PLANE, nation: "france", name: "Mirage 2000", role: "Climber", about: "Shoots up like a rocket.", paint: { body: "#7d93a6", second: "#4d6377", pattern: "plain" },
      stats: { Speed: "300 km/h", Turning: "Good", Missiles: "4" }, speed: 83, climb: 1.15, thrust: 18,
      bonus: "Climbs and dives sharper than any other plane" },
    f15j: { ...PLANE, nation: "japan", name: "F-15J", role: "Long-range fighter", about: "Strikes from far away.", paint: { body: "#8b9499", second: "#626b70", pattern: "plain" },
      stats: { Speed: "310 km/h", Turning: "OK", Missiles: "4, long range" }, speed: 86, turn: 0.9, missile: { ...PLANE.missile, range: 850, life: 7 },
      bonus: "Locks on from 850 m instead of 650" },
    fa50: { ...PLANE, nation: "korea", name: "FA-50", role: "Light fighter", about: "Small and quick to fire.", paint: { body: "#6f7d74", second: "#414b45", pattern: "plain" },
      stats: { Speed: "285 km/h", Turning: "Good", Missiles: "4" }, speed: 79, turn: 1, missile: { ...PLANE.missile, wait: 1 },
      bonus: "Next missile is ready in 1 second instead of 2" },
    j10: { ...PLANE, nation: "china", name: "J-10", role: "Nimble fighter", about: "Rolls out of trouble.", paint: { body: "#6d7d88", second: "#3e4a52", pattern: "plain" },
      stats: { Speed: "295 km/h", Turning: "Good", Missiles: "4" }, speed: 82, dodge: { ...PLANE.dodge, wait: 2.5 },
      bonus: "Dodge roll is ready in 2.5 seconds instead of 4" },
    mig29: { ...PLANE, nation: "russia", name: "MiG-29", role: "Close fighter", about: "Its pilot aims missiles with a special helmet.", paint: { body: "#7c8b8f", second: "#4e6b5d", pattern: "camo" },
      stats: { Speed: "300 km/h", Turning: "Good", Missiles: "4, easy lock" }, speed: 83, missile: { ...PLANE.missile, cone: 0.095 },
      bonus: "Locks on even if your cursor is a bit off target" },
    zero: { ...PLANE, nation: "japan", name: "Zero", role: "Turn fighter", about: "A light propeller plane from World War II.", paint: { body: "#52694c", second: "#33452f", pattern: "plain" },
      stats: { Speed: "245 km/h", Turning: "Amazing", Missiles: "4" }, speed: 68, thrust: 14, stall: 21, turn: 1.3, boost: { ...PLANE.boost, top: 105 },
      bonus: "Flies slowly and turns sharply, so it makes the tightest circles" },
    kf16: { ...PLANE, nation: "korea", name: "KF-16", role: "Missile fighter", about: "Its missiles are very fast.", paint: { body: "#7e8a92", second: "#56626a", pattern: "plain" },
      stats: { Speed: "300 km/h", Turning: "Good", Missiles: "4, extra fast" }, speed: 83, missile: { ...PLANE.missile, speed: 262 },
      bonus: "Missiles fly 25% faster" },
    j35: { ...PLANE, nation: "china", name: "J-35", role: "Stealth fighter", about: "Sneaky, with an engine boost that comes back fast.", paint: { body: "#5d666d", second: "#3d454b", pattern: "plain" },
      stats: { Speed: "305 km/h", Turning: "Good", Missiles: "4" }, speed: 85, boost: { ...PLANE.boost, wait: 3.5, refill: 3.5 },
      bonus: "Boost comes back in 3.5 seconds instead of 7" },
    alphajet: { ...PLANE, nation: "germany", name: "Alpha Jet A", role: "Ground attacker", about: "A small jet that helps soldiers below.", paint: { body: "#66704f", second: "#3f4838", pattern: "camo" },
      stats: { Speed: "270 km/h", Turning: "Good", Missiles: "4" }, speed: 75, turn: 1, gun: { ...PLANE.gun, pen: 28, hurt: 70 },
      bonus: "Its cannon hurts soldiers twice as much, and gets through thicker armor" },
    me262: { ...PLANE, nation: "germany", name: "Me 262", role: "First jet fighter", about: "The first jet ever used in battle.", paint: { body: "#7a8468", second: "#4c5540", pattern: "camo" },
      stats: { Speed: "290 km/h", Turning: "OK", Missiles: "4" }, turn: 0.9, gun: { ...PLANE.gun, damage: 17 },
      bonus: "Four big cannons: bullets hit planes 30% harder" },
  },
};
if (typeof module !== "undefined") module.exports = globalThis.CONFIG;
