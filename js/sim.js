"use strict";
// All the game rules. No graphics or web page code in here, so a multiplayer server can run it too.
function createSimulation() {
const CFG = globalThis.CONFIG, G = CFG.gravity;
const V = (x, y, z) => ({ x, y, z });
const add = (a, b, s = 1) => V(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s);
const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const len = a => Math.hypot(a.x, a.y, a.z);
const norm = a => { const l = len(a) || 1; return V(a.x / l, a.y / l, a.z / l); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const toward = (v, goal, step) => v + clamp(goal - v, -step, step);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = l => l[Math.floor(Math.random() * l.length)];

// ---------------- Maps (each one is the same every time) ----------------
const HALF = 700;
const TWO_SIDES = [{ x: 0, z: -540, yaw: 0, r: 48 }, { x: 0, z: 540, yaw: Math.PI, r: 48 }];
// Each team's base now, its home base (which never moves), and its airfield. See setBases.
const BASES = TWO_SIDES.map(b => ({ ...b })), HOMES = [...TWO_SIDES];
const RUNWAYS = [{ x: 390, z: -500, yaw: 0, w: 32, l: 170 }, { x: -390, z: 500, yaw: Math.PI, w: 32, l: 170 }], FIELDS = [...RUNWAYS];
const fieldDist = (f, x, z) => Math.hypot(Math.max(0, Math.abs(x - f.x) - f.w), Math.max(0, Math.abs(z - f.z) - f.l));
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
let seed = 7;
const srand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, between = (a, b) => a + srand() * (b - a);

// A plan says where everything goes. Buildings, walls, and hedges are all boxes in "houses", and "k" says how to draw them.
// ground(x, z) names the kind of ground, for its color. shape(x, z, hills) changes the height of the land.
// attack: on attack and defend maps, how far over (x) the attackers start. The points are in a line behind each other from there, and the defenders' last base is behind them all.
function newPlan(points = [270, 0, -270], attack = null) {
  const P = { points: points.map((x, i) => ({ name: "ABC"[i], x, z: 0, r: CFG.battle.pointSize })), houses: [], rocks: [], trees: [], west: -HALF, hills: 1, ground: () => "", shape: (x, z, h) => h };
  // Soldiers start at camps closer to the front, one facing each point, so they don't have to run all the way from base.
  P.bases = attack === null ? TWO_SIDES : [{ x: attack, z: 0, yaw: Math.PI / 2, r: 48 }, { x: 530, z: 0, yaw: -Math.PI / 2, r: 48 }]; // the attackers' one first
  P.camps = [0, 1].map(t => attack === null ? P.points.map(p => ({ x: p.x, z: t ? 230 : -230, r: 20 })) : []);
  P.open = (x, z, gap) => P.bases.every(b => Math.hypot(x - b.x, z - b.z) > b.r + 15 + gap) && FIELDS.every(f => fieldDist(f, x, z) > 25 + gap) && P.camps.flat().every(c => Math.hypot(x - c.x, z - c.z) > c.r + gap);
  P.nearPoint = (x, z) => Math.min(...P.points.map(p => Math.hypot(x - p.x, z - p.z)));
  P.house = (x, z, w, d, h, k = "house") => P.houses.push({ x, z, w, d, h, k });
  P.clear = (x, z, gap) => P.houses.every(h => Math.abs(x - h.x) > h.w + gap || Math.abs(z - h.z) > h.d + gap);
  P.scatter = (n, range, make) => { for (let i = 0; i < n; i++) make(between(-range, range), between(-range, range)); };
  P.forest = (n, ok) => P.scatter(n, 690, (x, z) => { const s = between(0.8, 1.5); if (x > P.west + 20 && ok(x, z) && P.open(x, z, 0) && P.nearPoint(x, z) > 45 && P.clear(x, z, 3)) P.trees.push({ x, z, s }); });
  return P;
}
// A broken building: outside walls with gaps, so soldiers can fight inside. The gaps are too small for tanks.
function ruin(P, x, z, w, d, tall) {
  for (const [side, long, across] of [[0, w, d], [1, w, d], [2, d, w], [3, d, w]]) {
    const n = Math.max(3, Math.round(long / 2.3)), piece = long / n, door = Math.floor(srand() * n), sign = side % 2 ? 1 : -1;
    let gap = false;
    for (let i = 0; i < n; i++) {
      if (!gap && (i === door || srand() < 0.15) && i > 0 && i < n - 1) { gap = true; continue; }
      gap = false;
      const at = -long + piece * (2 * i + 1), h = between(0.3, 1) * tall;
      if (side < 2) P.house(x + at, z + sign * across, piece, 0.5, h, "ruin"); else P.house(x + sign * across, z + at, 0.5, piece, h, "ruin");
    }
  }
}
// Trenches are lines of [x, z, x, z] between z = -180 and 180. They are 2 m deep.
function dig(P, lines) {
  P.trenches = lines;
  P.trenchAt = (x, z) => Math.min(...P.trenches.map(([a, b, c, d]) => Math.hypot(Math.max(Math.min(a, c) - x, 0, x - Math.max(a, c)), Math.max(Math.min(b, d) - z, 0, z - Math.max(b, d)))));
  P.trenchDepth = (x, z) => Math.abs(z) < 180 && x > -505 && x < 370 ? 2 * (1 - smooth(P.trenchAt(x, z) / 5)) : 0;
}
const zigzag = (x, s, c) => { const l = []; for (let i = 0; i + 3 < c.length; i += 2) l.push([x + c[i], c[i + 1] * s, x + c[i + 2], c[i + 3] * s]); return l; };
// An island: the sea is next to the point on the coast like on Normandy, and also all around the edge of the map.
function island(P) {
  P.west = -560; P.sea = -1.2; P.island = true;
  const edge = (x, z) => Math.max(x, Math.abs(z)) - HALF;
  P.coast = (x, z, h) => h * smooth((x + 400) / 130) * (1 - smooth((edge(x, z) + 60) / 50)) - 3.4 * Math.max(smooth((-498 - x) / 85), smooth((edge(x, z) + 8) / 60));
  P.shore = (x, z) => x < -545 || edge(x, z) > 25 ? "sea" : x < -405 + 14 * Math.sin(x / 9 + z / 40) || edge(x, z) > -22 ? "sand" : "";
}
// City blocks with straight streets between them. The far side is the same layout turned around, so it is fair.
function city(P, chance, allowed, build) {
  for (let gz = 22; gz < 210; gz += 44) for (let gx = -330; gx <= 330; gx += 44) {
    const go = srand() < chance, w = between(9, 13), d = between(9, 13);
    if (go && P.nearPoint(gx, gz) > 48 && P.open(gx, gz, 16) && allowed(gx, gz)) for (const s of [1, -1]) build(gx * s, gz * s, w, d);
  }
}
const PLANS = {
  hills() {
    const P = newPlan();
    for (const [x, z, w, d, h] of [[-30, -28, 7, 6, 7], [32, -24, 6, 8, 8], [-34, 22, 6, 7, 6], [28, 30, 8, 6, 9], [-62, 0, 6, 9, 7], [64, 4, 7, 7, 7],
      [0, -58, 9, 6, 8], [6, 62, 7, 6, 11], [-60, -52, 6, 6, 6], [58, 56, 6, 7, 7], [-52, 58, 7, 6, 7], [54, -58, 6, 6, 6]]) P.house(x, z, w, d, h);
    for (const p of [P.points[0], P.points[2]]) for (const [dx, dz] of [[-30, -34], [34, 28], [-36, 30]]) P.house(p.x + dx, p.z + dz, 6, 6, 6);
    P.scatter(75, 650, (x, z) => { const r = between(2.5, 6); if (P.open(x, z, 10) && P.nearPoint(x, z) > 85) P.rocks.push({ x, z, r }); });
    P.forest(950, (x, z) => Math.sin(x / 70) + Math.cos(z / 60 + x / 200) > -0.1);
    return P;
  },
  // The sea is on one side, next to the last point in the list. Both teams get the same hedgerows.
  normandy() {
    const P = newPlan([270, 0, -215], -455); P.west = -560; P.hills = 0.7; P.sea = -1.2;
    P.shape = (x, z, h) => h * smooth((x + 400) / 130) - 3.4 * smooth((-498 - x) / 85);
    P.ground = x => x < -545 ? "sea" : x < -405 + 14 * Math.sin(x / 9) ? "sand" : "";
    const both = (x, z, ...rest) => { P.house(x, z, ...rest); P.house(x, -z, ...rest); };
    for (const [x, z, w, d, h] of [[-34, 34, 7, 6, 8], [36, 30, 6, 8, 8], [-64, 12, 6, 6, 7], [66, 16, 7, 6, 8], [4, 62, 8, 6, 9], [236, 34, 6, 7, 7], [308, 30, 7, 6, 8], [322, 66, 6, 6, 7], [262, 68, 7, 6, 7]]) both(x, z, w, d, h);
    P.house(-72, -40, 5, 9, 11, "church"); P.house(-72, -28, 3.5, 3.5, 22, "church");
    // Stagger cover along the beach exit and the approaches to the first two flags.
    for (const [x, z] of [[-380, 30], [-249, 18], [-38, 17]]) both(x, z, 5, 7, 4, "bunker");
    // Hedgerows around each field, with gaps at the corners to drive through
    const hedge = (x, z, long, sideways) => {
      for (let i = -long; i < long; i += 12) { const a = x + (sideways ? i + 6 : 0), b = z + (sideways ? 0 : i + 6); if (P.open(a, b, 14) && P.nearPoint(a, b) > 50 && P.clear(a, b, 12)) hedges.push([a, b, sideways ? 6 : 1.1, sideways ? 1.1 : 6]); }
    }, hedges = [];
    for (let x = -300; x <= 600; x += 90) for (const z of [95, 185, 275, 365, 455]) { if (srand() < 0.75) hedge(x + 45, z, 30, true); if (srand() < 0.7) hedge(x, z + 45, 30, false); }
    for (const [x, z, w, d] of hedges) both(x, z, w, d, 2.5, "hedge");
    for (let i = 0; i < 26; i++) { const x = between(-540, -494), z = between(45, 420); for (const s of [1, -1]) if (P.open(x, z * s, 4)) P.rocks.push({ x, z: z * s, r: 1.3, k: "trap" }); }
    P.forest(520, (x, z) => x > -380 && Math.sin(x / 50) + Math.cos(z / 45) > 0.1);
    return P;
  },
  stalingrad() {
    const P = newPlan([270, 0, -270], -530); P.hills = 0.5;
    P.ground = (x, z) => Math.abs(x) < 352 && Math.abs(z) < 218 ? "street" : "";
    for (const s of [1, -1]) { // two factories between the points, a little off the straight road
      ruin(P, 135 * s, 40 * s, 32, 17, 13);
      for (const x of [115, 135]) P.house(x * s, 64 * s, 1.7, 1.7, 30, "chimney");
    }
    city(P, 0.86, (x, z) => Math.abs(Math.abs(x) - 135) > 48 || z > 90, (x, z, w, d) => {
      if (srand() < 0.25) P.house(x, z, w * 0.8, d * 0.8, between(9, 17), "shell"); else ruin(P, x, z, w, d, between(6, 13));
    });
    P.scatter(170, 640, (x, z) => { const r = between(1.2, 2.6); if (P.open(x, z, 8) && P.nearPoint(x, z) > 42 && P.clear(x, z, r + 6)) P.rocks.push({ x, z, r }); });
    P.forest(260, (x, z) => Math.abs(z) > 230);
    P.fires = [[-190, 150], [190, -150], [60, 170], [-60, -170], [340, 60], [-340, -60]];
    return P;
  },
  kursk() {
    const P = newPlan(); P.hills = 0.55;
    // Zigzag trenches in front of each point, and one farther back
    dig(P, P.points.flatMap(p => [1, -1].flatMap(s => [[-80, 60, -45, 60, -45, 75, -10, 75], [15, 75, 45, 75, 45, 60, 80, 60], [-60, 145, -20, 145, -20, 160, 35, 160, 35, 145, 65, 145]].flatMap(c => zigzag(p.x, s, c)))));
    P.shape = (x, z, h) => h - P.trenchDepth(x, z);
    P.ground = (x, z) => Math.abs(z) < 180 && Math.abs(x) < 370 && P.trenchAt(x, z) < 3 ? "trench" : ["", "wheat", "", "stubble"][(Math.floor((x + 2000) / 130) * 3 + Math.floor((z + 2000) / 170)) % 4];
    for (const [x, z] of [[-34, 38], [38, 32], [306, 34], [236, 40]]) for (const s of [1, -1]) P.house(x * s, z * s, 6, 5, 6);
    P.scatter(95, 640, (x, z) => { if (P.open(x, z, 10) && P.nearPoint(x, z) > 50 && P.trenchAt(x, z) > 9) P.rocks.push({ x, z, r: 1.9, k: "hay" }); });
    for (const x of [-540, -135, 135, 540]) for (let z = 200; z < 460; z += 8) for (const s of [1, -1]) { const a = x + between(-3, 3), size = between(0.8, 1.4); if (P.open(a, z * s, 0)) P.trees.push({ x: a, z: z * s, s: size }); }
    return P;
  },
  leningrad() {
    const P = newPlan([270, 0, -270], -530); P.hills = 0.4; P.bridges = [-270, -90, 90, 270];
    // The river winds between the points and goes around point B, which is an island.
    const mid = x => 150 * Math.sin(x / 172);
    P.river = (x, z) => Math.abs(z - mid(x)) / Math.hypot(1, 150 / 172 * Math.cos(x / 172));
    P.riverMid = mid;
    P.shape = (x, z, h) => {
      const wet = (1 - smooth((P.river(x, z) - 24) / 9)) * smooth((P.nearPoint(x, z) - 48) / 9), bank = smooth((P.river(x, z) - 30) / 60);
      return h * bank - 3.2 * wet * (P.bridges.some(b => Math.abs(x - b) < 6) ? 0 : 1);
    };
    P.ground = (x, z) => P.river(x, z) < 26 && P.nearPoint(x, z) > 54 ? "ice" : Math.abs(x) < 352 && Math.abs(z) < 218 ? "street" : "";
    city(P, 0.85, (x, z) => P.river(x, z) > 52 && P.bridges.every(b => Math.abs(x - b) > 21 || P.river(x, z) > 75), (x, z, w, d) => P.house(x, z, w, d, between(11, 20), "block"));
    P.scatter(60, 640, (x, z) => { const r = between(2, 4.5); if (Math.abs(z) > 235 && P.open(x, z, 10)) P.rocks.push({ x, z, r }); });
    P.forest(800, (x, z) => Math.abs(z) > 225 || Math.abs(x) > 370 ? P.river(x, z) > 36 && Math.sin(x / 60) + Math.cos(z / 55) > -0.2 : false);
    return P;
  },
  // Point C is in the crater on top of the volcano. One road goes up from the attackers' side, and one from the defenders'.
  iwojima() {
    const P = newPlan([270, 0, -215], -455), top = 55, at = P.points[0]; island(P); P.hills = 0.55;
    const line = [-80, 60, -45, 60, -45, 75, -10, 75], line2 = [15, 75, 45, 75, 45, 60, 80, 60];
    dig(P, [1, -1].flatMap(s => [...zigzag(0, s, line), ...zigzag(0, s, line2), ...zigzag(-425, s, [-50, 66, -15, 66, -15, 80, 45, 80]), ...zigzag(-210, s, [-40, 40, 0, 40, 0, 55, 40, 55])]));
    P.volcano = (x, z) => {
      const dx = x - at.x, r = Math.hypot(dx, z), k = r ? Math.abs(dx) / r : 0, foot = 135 + 80 * k * k; // steep at the sides, gentler toward the attackers and the defenders
      const rim = 5 * Math.exp(-(((r - 58) / 8) ** 2)) * smooth((Math.abs(z) - 9) / 10); // the edge of the crater, with a gap for each road
      return top * (1 - smooth((r - 50) / (foot - 50))) + rim;
    };
    P.shape = (x, z, h) => { const v = Math.hypot(x - at.x, z) < 225 ? P.volcano(x, z) : 0; return P.coast(x, z, h * (1 - smooth(v / 6))) + v - P.trenchDepth(x, z); };
    const road = (x, z) => { const d = Math.abs(x - at.x); return Math.abs(z - 7 * Math.sin((d - 60) / 25)) < 5 && d > 50 && d < 216; };
    P.ground = (x, z) => P.shore(x, z) || (P.trenchDepth(x, z) > 1.2 ? "trench" : road(x, z) || (Math.abs(z) < 15 && x > -190 && x < 105) ? "road" : P.volcano(x, z) > 4 ? "ash" : ""); // the old airstrip runs through point B
    const both = (x, z, ...rest) => { P.house(x, z, ...rest); P.house(x, -z, ...rest); };
    for (const [x, z] of [[-385, 28], [-310, 19], [-244, 23], [-166, 24], [-78, 19], [32, 18], [300, 20], [236, 19]]) both(x, z, 5, 6, 4, "bunker");
    both(-45, 32, 7, 5, 7, "shell"); both(48, 34, 6, 6, 6, "shell"); both(-120, 34, 6, 5, 5, "shell");
    P.scatter(260, 660, (x, z) => { const r = between(1.2, 4), z2 = Math.abs(z); if (z2 > 45 && x > -480 && !road(x, z2) && Math.abs(x - at.x) > 14 && P.trenchAt(x, z2) > r + 7) for (const s of [1, -1]) if (P.open(x, z2 * s, 8) && P.nearPoint(x, z2) > 62 && P.clear(x, z2 * s, r + 7)) P.rocks.push({ x, z: z2 * s, r }); });
    P.forest(420, (x, z) => x > -370 && Math.abs(x) < 660 && Math.abs(z) < 660 && P.volcano(x, z) < 8 && Math.sin(x / 45) + Math.cos(z / 50) > 0.3 && P.trenchAt(x, z) > 7);
    for (const [x, z] of [[-24, 20], [22, 26], [0, 35]]) for (const s of [1, -1]) P.rocks.push({ x: at.x + x, z: z * s, r: 2.4 }); // cover inside the crater
    P.steam = [[at.x, 72], [at.x, -72]];
    return P;
  },
  // Point B is a castle on a hill. Two steep ridges cross the island, one in front of each team, with passes to drive through.
  okinawa() {
    const P = newPlan([270, 0, -215], -455); island(P); P.hills = 0.6; P.passes = [-215, -90, 90, 215, 400];
    dig(P, [1, -1].flatMap(s => [...zigzag(270, s, [-80, 62, -45, 62, -45, 76, -10, 76]), ...zigzag(270, s, [15, 76, 45, 76, 45, 62, 80, 62]), ...zigzag(-425, s, [-50, 66, -15, 66, -15, 80, 45, 80])]));
    P.ridge = (x, z) => {
      const off = Math.abs(z) - 138 - 9 * Math.sin(x / 48), gap = Math.min(...P.passes.map(p => Math.abs(x - p)));
      return (15 + 3 * Math.sin(x / 31)) * Math.exp(-((off / 19) ** 2)) * smooth((gap - 9) / 24) * smooth((x + 385) / 60) * (1 - smooth((x - 560) / 90));
    };
    P.hill = (x, z) => 9 * (1 - smooth((Math.hypot(x, z) - 58) / 48));
    P.shape = (x, z, h) => P.coast(x, z, h * smooth((Math.abs(z) - 175) / 60)) + (Math.abs(z) < 215 ? P.ridge(x, z) + P.hill(x, z) : 0) - P.trenchDepth(x, z);
    P.ground = (x, z) => P.shore(x, z) || (P.trenchDepth(x, z) > 1.2 ? "trench" : Math.abs(z) < 200 && Math.abs(z) > 85 && P.passes.some(p => Math.abs(x - p) < 6) ? "road" : Math.abs(z) > 250 && Math.sin(x / 38) * Math.sin(z / 44) > 0.45 ? "field" : Math.abs(z) < 215 && P.ridge(x, z) > 5 ? "cliff" : "");
    const both = (x, z, ...rest) => { P.house(x, z, ...rest); P.house(x, -z, ...rest); };
    // Castle walls with a gate in the middle of each side and open corners, and two red halls inside
    for (const s of [1, -1]) { both(22.5 * s, 46, 13.5, 1.4, 6, "castle"); both(46 * s, 22.5, 1.4, 13.5, 6, "castle"); P.house(0, 27 * s, 9, 5.5, 7, "hall"); }
    for (const [x, z, w, d, h] of [[232, 36, 6, 5, 5], [306, 34, 5, 6, 5], [330, 28, 6, 5, 5], [212, 26, 5, 6, 5], [150, 40, 6, 5, 5], [-150, 36, 6, 5, 5], [-180, 62, 5, 6, 5]]) both(x, z, w, d, h);
    for (const [x, z] of [[-385, 28], [-308, 17], [-247, 20], [-162, 17], [-108, 30], [106, 28], [173, 18], [245, 16]]) both(x, z, 5, 5, 4, "bunker");
    P.scatter(130, 660, (x, z) => { const r = between(1.5, 4), z2 = Math.abs(z); if (z2 > 85 && x > -480 && P.passes.every(p => Math.abs(x - p) > 18) && P.trenchAt(x, z2) > r + 7) for (const s of [1, -1]) if (P.open(x, z2 * s, 8) && P.nearPoint(x, z2) > 70 && P.clear(x, z2 * s, r + 7)) P.rocks.push({ x, z: z2 * s, r }); });
    P.forest(1000, (x, z) => x > -370 && Math.abs(x) < 660 && Math.abs(z) < 660 && Math.sin(x / 55) + Math.cos(z / 40) > -0.1 && P.trenchAt(x, z) > 7 && P.ground(x, z) === "" && Math.hypot(x, z) > 75);
    return P;
  },
  // Dunes everywhere, four rocky ridges, and trenches and sandbags around the points.
  alamein() {
    const P = newPlan(); P.hills = 0.45;
    dig(P, P.points.flatMap(p => [1, -1].flatMap(s => [[-80, 62, -45, 62, -45, 77, -10, 77], [15, 77, 45, 77, 45, 62, 80, 62]].flatMap(c => zigzag(p.x, s, c)))));
    P.dune = (x, z) => 11 * (0.5 + 0.5 * Math.sin((Math.abs(z) * 0.9 + x * 0.35 + 22 * Math.sin(x / 90)) / 27)) ** 1.6;
    P.ridge = (x, z) => { const a = Math.abs(Math.abs(x) - 135), off = Math.abs(z) - 158 - 7 * Math.sin(x / 23); return (10 + 2 * Math.sin(x / 9)) * Math.exp(-((off / 15) ** 2)) * (1 - smooth((a - 48) / 26)); };
    P.shape = (x, z, h, far) => { const r = P.ridge(x, z); return (h + P.dune(x, z) * far) * (1 - smooth(r / 7)) + r - P.trenchDepth(x, z); };
    P.ground = (x, z) => P.trenchDepth(x, z) > 1.2 ? "trench" : P.ridge(x, z) > 4 ? "cliff" : Math.abs(z) < 4.5 && Math.abs(x) < 620 ? "road" : "";
    for (const p of P.points) for (const s of [1, -1]) for (const a of [-24, -8, 8, 24]) P.house(p.x + a, 47 * s, 3.4, 0.7, 2.7, "bags");
    for (const [x, z] of [[135, 26], [118, 40], [385, 40]]) for (const a of [1, -1]) for (const s of [1, -1]) P.house(x * a, z * s, 5, 4.5, 5.5, "hut");
    const both = (x, z, r, k) => { for (const s of [1, -1]) if (P.open(x, z * s, 8) && P.nearPoint(x, z) > 58 && P.clear(x, z * s, r + 6) && P.trenchAt(x, z * s) > r + 7) P.rocks.push({ x, z: z * s, r, k }); };
    for (let i = 0; i < 36; i++) both((srand() < 0.5 ? 1 : -1) * between(75, 195), between(138, 180), between(1.5, 4)); // rocks on the ridges
    P.scatter(45, 640, (x, z) => { const r = between(1.2, 3.5); if (z > 90) both(x, z, r); });
    for (const [x, z] of [[60, 120], [-70, 105], [190, 95], [-200, 110], [340, 130], [-345, 95], [20, 185], [-480, 60], [470, 75]]) both(x, z, 2.5, "wreck");
    for (const [cx, cz] of [[135, 0], [-135, 0], [500, 150], [500, -150], [-520, 190], [-520, -190]]) for (let i = 0; i < 16; i++) { // palms
      const x = cx + between(-32, 32), z = cz + between(-24, 24), size = between(0.8, 1.3); if (Math.abs(z) > 7 && P.open(x, z, 0) && P.clear(x, z, 2)) P.trees.push({ x, z, s: size });
    }
    return P;
  },
  // One island for each team. The water between them is so shallow that tanks and soldiers can cross it, and sandbars lead to the points.
  midway() {
    const P = newPlan(); island(P); P.hills = 0.22; P.sea = -1.9; P.shoal = true;
    const bar = (x, z, a, b, c, d, r) => { const l = (c - a) ** 2 + (d - b) ** 2, t = l ? clamp(((x - a) * (c - a) + (z - b) * (d - b)) / l, 0, 1) : 0; return Math.hypot(x - a - t * (c - a), z - b - t * (d - b)) - r; };
    const half = (x, z) => Math.min(Math.hypot(Math.max(Math.abs(x - 192) - 248, 0), Math.max(Math.abs(z + 502) - 153, 0)) - 60, // the island with the airfield
      bar(x, z, -40, -400, -270, -230, 56), bar(x, z, 0, -300, 0, -230, 60), bar(x, z, 270, -300, 270, -230, 60), ...P.points.map(p => Math.min(bar(x, z, p.x, -230, p.x, 0, 27), bar(x, z, p.x, 0, p.x, 0, 84))));
    P.land = (x, z) => Math.min(half(x, z), half(-x, -z)) + 5 * Math.sin(x / 19 + 1) * Math.sin(z / 23); // meters to the beach, negative on land
    const open = (x, z) => Math.max(smooth((-562 - x) / 60), smooth((Math.max(x, Math.abs(z)) - 705) / 60)); // the deep ocean
    P.shape = (x, z, h) => { const o = open(x, z); if (o === 1) return -7; const k = smooth(-P.land(x, z) / 34); return (-2.6 + (h + 2.6) * k) * (1 - o) - 7 * o; };
    P.ground = (x, z) => { if (x < -560 || Math.max(x, Math.abs(z)) > 715) return "sea"; const d = P.land(x, z); return d > -9 ? "reef" : d > -34 || Math.abs(z) < 235 ? "sand" : ""; };
    const both = (x, z, ...rest) => { P.house(x, z, ...rest); P.house(-x, -z, ...rest); };
    for (const [x, z, w, d, h, k] of [[120, -330, 9, 14, 8, "warehouse"], [165, -330, 9, 14, 8, "warehouse"], [220, -420, 6, 5, 5, "hut"], [220, -450, 6, 5, 5, "hut"], [250, -420, 6, 5, 5, "hut"], [250, -450, 6, 5, 5, "hut"],
      [160, -480, 5, 5, 14, "shell"], [130, -400, 5, 5, 4, "bunker"], [235, -545, 9, 14, 8, "warehouse"]]) both(x, z, w, d, h, k);
    for (const p of P.points) for (const s of [1, -1]) { for (const a of [-22, 0, 22]) P.house(p.x + a, 45 * s, 4, 0.7, 2.7, "bags"); P.house(p.x + 14 * s, 29 * s, 3.5, 5, 4, "bunker"); }
    P.scatter(420, 690, (x, z) => { const size = between(0.7, 1.3); if (P.land(x, z) < -20 && P.nearPoint(x, z) > 42 && P.open(x, z, 2) && P.clear(x, z, 3)) P.trees.push({ x, z, s: size }); });
    return P;
  },
  // A thick forest with roads cut through it, foxholes beside them, and a village at point B.
  bulge() {
    const P = newPlan([270, 0, -270], -530); P.hills = 0.95;
    const seg = (x, z, [a, b, c, d]) => { const l = (c - a) ** 2 + (d - b) ** 2, t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / l, 0, 1); return Math.hypot(x - a - t * (c - a), z - b - t * (d - b)); };
    const lines = [[-640, 0, 640, 0], [0, 0, 0, 480], [0, 440, 270, 200], [270, 200, 270, 0], [0, 440, -270, 200], [-270, 200, -270, 0], [-270, 200, 270, 200]];
    P.road = (x, z) => { const u = x + 7 * Math.sin(z / 38) * Math.min(1, P.nearPoint(x, z) / 90), v = Math.abs(z + 6 * Math.sin(x / 43) * Math.min(1, P.nearPoint(x, z) / 90)); return Math.min(...lines.map(l => seg(u, v, l))); };
    P.holes = [];
    for (const p of P.points) for (const [x, z] of [[-60, 70], [-30, 80], [25, 75], [55, 85], [-75, 120], [40, 125]]) for (const s of [1, -1]) P.holes.push([p.x + x, z * s]);
    P.hole = (x, z) => { let d = 99; if (Math.abs(z) < 145 && Math.abs(x) < 360) for (const [a, b] of P.holes) d = Math.min(d, Math.hypot(x - a, z - b)); return 1.5 * (1 - smooth((d - 2) / 6)); };
    P.shape = (x, z, h) => h - P.hole(x, z);
    P.ground = (x, z) => P.hole(x, z) > 0.8 ? "trench" : P.road(x, z) < 5 && P.open(x, z, -20) ? "road" : "";
    const both = (x, z, ...rest) => { P.house(x, z, ...rest); P.house(x, -z, ...rest); };
    for (const [x, z, w, d, h] of [[-32, 30, 7, 6, 8], [30, 32, 6, 7, 8], [-62, 20, 6, 6, 7], [62, 22, 7, 6, 8], [-26, 58, 6, 6, 7], [240, 34, 6, 6, 7], [306, 30, 7, 6, 7], [-240, 34, 6, 6, 7], [-306, 30, 7, 6, 7]]) both(x, z, w, d, h);
    P.house(48, -52, 5, 8, 11, "church"); P.house(48, -40, 3.5, 3.5, 22, "church");
    for (const p of P.points) for (const a of [-11, 11]) both(p.x + a, 44, 3.4, 0.7, 2.7, "bags"); // roadblocks
    P.scatter(70, 640, (x, z) => { const r = between(1.2, 3); if (P.open(x, z, 8) && P.nearPoint(x, z) > 60 && P.road(x, z) > r + 9 && P.hole(x, z) < 0.1 && P.clear(x, z, r + 6)) P.rocks.push({ x, z, r }); });
    const tree = (x, z) => { const size = between(1.1, 2); if (P.open(x, z, 0) && P.nearPoint(x, z) > 45 && P.road(x, z) > 9 && P.hole(x, z) < 0.3 && P.clear(x, z, 3)) P.trees.push({ x, z, s: size }); };
    P.scatter(650, 690, tree); for (let i = 0; i < 1850; i++) tree(between(-390, 390), between(-310, 310));
    return P;
  },
  // A stone quay with cranes and warehouses at point A, low houses around point B, and point C on Observatory Hill.
  incheon() {
    const P = newPlan([270, 0, -215], -470); P.west = -560; P.hills = 0.8; P.sea = -1.2; P.quiet = true;
    const quay = z => 1 - smooth((Math.abs(z) - 262) / 28);
    P.hill = (x, z) => 13 * (1 - smooth((Math.hypot(x - 270, z) - 52) / 75));
    P.shape = (x, z, h) => { const q = quay(z); return h * smooth((x + 400) / 130) * (1 - smooth(P.hill(x, z) / 5)) + P.hill(x, z) - 4.2 * (q * smooth((-552 - x) / 10) + (1 - q) * smooth((-480 - x) / 90)); };
    P.ground = (x, z) => x < (quay(z) > 0.5 ? -558 : -530) ? "sea" : x < -372 ? quay(z) > 0.5 ? "street" : x < -420 ? "mud" : "" : P.hill(x, z) > 0.5 ? (Math.abs(z) < 5 ? "road" : "") : x < 352 && Math.abs(z) < 218 ? "street" : "";
    const both = (x, z, ...rest) => { P.house(x, z, ...rest); P.house(x, -z, ...rest); };
    for (let z = 8; z < 255; z += 13) if (z % 39 !== 8 || z < 20) both(-549, z, 0.7, 5, 2.6, "seawall");
    for (const z of [62, 150, 215]) both(-534, z, 2.4, 2.4, 27, "crane");
    for (const [x, z] of [[-500, 92], [-400, 84], [-500, 135], [-400, 132], [-500, 180], [-398, 180]]) both(x, z, 10, 14, 9, "warehouse");
    for (const [x, z] of [[-520, 40], [-516, 45], [-425, 46], [-470, 52], [-466, 57], [-385, 30], [-450, 110], [-446, 116], [-452, 160], [-520, 115]]) both(x, z, 1.7, 1.7, 3.8, "crate");
    P.house(-58, -52, 5, 9, 11, "church"); P.house(-58, -40, 3.5, 3.5, 22, "church");
    for (let gz = 22; gz < 210; gz += 32) for (let gx = -330; gx <= 340; gx += 32) {
      const go = srand() < 0.8, w = between(5, 8), d = between(5, 8), kind = srand(), tall = between(5, 7);
      if (go && P.nearPoint(gx, gz) > 48 && P.open(gx, gz, 12) && P.clear(gx, -gz, 11) && P.hill(gx, gz) < 9) { if (kind < 0.12) both(gx, gz, w, d, between(12, 16), "block"); else if (kind < 0.24) both(gx, gz, w, d, 9, "shell"); else both(gx, gz, w, d, tall); }
    }
    for (const a of [-20, 0, 20]) both(270 + a, 44, 3.4, 0.7, 2.7, "bags");
    P.scatter(60, 640, (x, z) => { const r = between(1.5, 4); if (Math.abs(z) > 240 && x > -400 && P.open(x, z, 10)) P.rocks.push({ x, z, r }); });
    P.forest(620, (x, z) => x > -390 && (Math.abs(z) > 235 || x > 370) && Math.sin(x / 55) + Math.cos(z / 45) > -0.3);
    P.fires = [[-400, 84], [-500, -180], [90, 120], [-120, -150]];
    return P;
  },
  // Tall buildings and wide streets, with a giant square around point B. A row of joined towers stands behind it.
  kharkiv() {
    const P = newPlan([270, 0, -270], -530); P.hills = 0.45;
    const park = (x, z) => Math.abs(Math.abs(x) - 135) < 34 && Math.abs(z) > 62 && Math.abs(z) < 128;
    P.ground = (x, z) => Math.abs(x) < 366 && Math.abs(z) < 236 && !park(x, z) ? "street" : "";
    const both = (x, z, ...rest) => { P.house(x, z, ...rest); P.house(x, -z, ...rest); };
    for (const [x, z, h] of [[92, 20, 24], [96, 44, 33], [88, 68, 27], [72, 90, 36]]) both(x, z, 9, 9, h, "block"); // the towers
    for (const [x, z, h] of [[-84, 34, 14], [-84, 64, 16], [-52, 92, 15], [0, 96, 18], [34, 104, 14]]) both(x, z, 12, 9, h, "block");
    for (let gx = -330; gx <= 330; gx += 50) for (let gz = 24; gz < 225; gz += 50) {
      const go = srand() < 0.88, w = between(10, 15), d = between(10, 15), kind = srand(), tall = between(12, 25);
      if (go && P.nearPoint(gx, gz) > 56 && Math.hypot(gx, gz) > 118 && !park(gx, gz) && P.open(gx, gz, 17) && P.clear(gx, gz, 15)) { if (kind < 0.2) both(gx, gz, w * 0.85, d * 0.85, tall * 0.8, "shell"); else if (kind < 0.35) for (const s of [1, -1]) ruin(P, gx, gz * s, w, d, 9); else both(gx, gz, w, d, tall, "block"); }
    }
    for (const p of P.points) for (const a of [-13, 13]) both(p.x + a, 42, 3.4, 0.7, 2.7, "bags");
    const tree = (x, z, s) => { for (const k of [1, -1]) if (P.open(x, z * k, 0) && P.clear(x, z * k, 2.5) && P.nearPoint(x, z) > 40) P.trees.push({ x, z: z * k, s }); };
    for (let x = -345; x <= 345; x += 11) if (Math.abs(x) > 40) tree(x + between(-1, 1), 11.5, between(0.7, 1)); // along the avenue
    for (let i = 0; i < 130; i++) tree((srand() < 0.5 ? 1 : -1) * between(103, 167), between(66, 125), between(0.8, 1.4)); // the parks
    P.scatter(50, 640, (x, z) => { const r = between(1.2, 2.6); if (P.open(x, z, 8) && P.nearPoint(x, z) > 42 && P.clear(x, z, r + 6)) P.rocks.push({ x, z, r }); });
    P.forest(420, (x, z) => Math.abs(z) > 250 || Math.abs(x) > 385);
    P.fires = [[180, 150], [-190, -160], [-330, 70], [300, -190]];
    return P;
  },
  // Mud-brick houses climb up four hills, an old fort is around point B, and high mountains are all around.
  kabul() {
    const P = newPlan(); P.hills = 0.4;
    P.hill = (x, z) => { let h = 0; for (const a of [-135, 135]) h = Math.max(h, 25 * (1 - smooth((Math.hypot(x - a, (Math.abs(z) - 128) * 1.15) - 9) / 58))); return h; };
    P.shape = (x, z, h) => h * (1 - smooth(P.hill(x, z) / 5)) + P.hill(x, z) + mountains(x, z, 170);
    P.snowline = 95;
    P.ground = (x, z) => P.hill(x, z) > 2 ? "cliff" : Math.abs(z) < 5 && Math.abs(x) < 620 ? "road" : Math.abs(x) < 366 && Math.abs(z) < 222 ? "street" : Math.abs(z) > 250 && Math.max(Math.abs(x), Math.abs(z)) < 700 && Math.sin(x / 40) * Math.sin(z / 46) > 0.5 ? "field" : "";
    const both = (x, z, ...rest) => { for (const s of [1, -1]) P.house(x * s, z * s, ...rest); };
    for (const s of [1, -1]) { both(24 * s, 47, 13, 1.5, 5.5, "fort"); both(47, 24 * s, 1.5, 13, 5.5, "fort"); both(45 * s, 45, 4, 4, 8, "fort"); } // walls with a gate in the middle of each side, and round towers
    for (let gx = -340; gx <= 340; gx += 25) for (let gz = 19; gz < 225; gz += 25) {
      const go = srand() < 0.74, w = between(5, 7.5), d = between(5, 7.5), tall = between(4.5, 7.5), kind = srand(), h = P.hill(gx, gz), flat = Math.abs(P.hill(gx + 7, gz) - h) + Math.abs(P.hill(gx, gz + 7) - h);
      if (go && P.nearPoint(gx, gz) > (Math.abs(gx) < 60 ? 72 : 52) && P.open(gx, gz, 10) && flat < 5 && P.clear(gx, gz, 9)) both(gx, gz, w, d, kind > 0.93 && h < 1 ? 15 : tall, kind > 0.93 && h < 1 ? "block" : kind < 0.1 ? "shell" : "hut");
    }
    for (const p of [P.points[0]]) for (const a of [-22, 0, 22]) for (const s of [1, -1]) both(p.x + a, 44 * s, 3.6, 0.7, 2.7, "bags");
    P.scatter(130, 670, (x, z) => { const r = between(1.5, 4.5); if (z > 0 && P.open(x, z, 9) && P.open(-x, -z, 9) && P.nearPoint(x, z) > 60 && P.clear(x, z, r + 6) && P.clear(-x, -z, r + 6) && Math.abs(z) > 6 + r) for (const s of [1, -1]) P.rocks.push({ x: x * s, z: z * s, r }); });
    P.forest(150, (x, z) => Math.abs(z) > 235 && Math.sin(x / 45) + Math.cos(z / 50) > 0.6);
    return P;
  },
  // The open sea next to a big green island. The small islands stop shells and torpedoes, and ships have to sail around them.
  leyte() {
    const P = openSea([[-140, 150, 34, 11], [135, 175, 26, 8], [420, 120, 40, 14], [-420, 210, 28, 8]]);
    P.mainland = (x, z) => 55 * smooth((-705 - 22 * Math.sin(z / 70) - x) / 330) * (0.75 + 0.25 * Math.sin(z / 95)) + 9 * smooth((-690 - 22 * Math.sin(z / 70) - x) / 60);
    const sea = P.shape; P.shape = (x, z) => Math.max(sea(x, z), -7 + (P.mainland(x, z) ? 7 * smooth((-662 - 22 * Math.sin(z / 70) - x) / 40) + P.mainland(x, z) : 0));
    for (let i = 0; i < 900; i++) { const x = between(-1150, -705), z = between(-1100, 1100), h = P.shape(x, z); if (h > 1.5) P.trees.push({ x, z, s: between(0.8, 1.5) }); }
    return P;
  },
  // Rings of coral just under the water, with sandy islands on them
  coral() {
    const P = openSea([[-135, 130, 30, 5], [135, 215, 24, 4], [430, 60, 36, 6], [-440, 150, 30, 5], [520, 330, 40, 6], [-560, 400, 34, 5]]), rings = P.islets.map(o => ({ x: o.x, z: o.z, r: o.r * 1.75 }));
    const sea = P.shape; P.shape = (x, z) => { let h = sea(x, z); for (const o of rings) { const d = Math.hypot(x - o.x, z - o.z) - o.r; if (Math.abs(d) < 9) h = Math.max(h, -7 + 4.6 * (1 - smooth(Math.abs(d) / 9)) * (0.7 + 0.3 * Math.sin(Math.atan2(x - o.x, z - o.z) * 5))); } return h; };
    P.ground = (x, z) => { const h = P.shape(x, z); return h > -0.6 ? "sand" : h > -6.4 ? "reef" : "sea"; };
    return P;
  },
  // Trenches, shell holes, and wheat. The attackers have to cross the river between points A and B.
  marne() {
    const P = newPlan([270, 0, -270], -530); P.hills = 0.6; P.water = -0.5;
    const long = x => { const l = []; for (let z = -174, k = 0; z < 170; z += 29, k++) { const a = x + (k % 2 ? 7 : -7), b = x + (k % 2 ? -7 : 7); l.push([a, z, a, z + 29], [a, z + 29, b, z + 29]); } return l; };
    dig(P, [...P.points.flatMap(p => [1, -1].flatMap(s => zigzag(p.x, s, [-70, 58, -35, 58, -35, 72, 5, 72, 5, 58, 50, 58]))), ...long(-345), ...long(-68), ...long(80), ...long(188), ...long(345)]);
    P.riverX = z => -148 + 22 * Math.sin(z / 85); P.river = (x, z) => Math.abs(x - P.riverX(z));
    P.holes = []; for (let i = 0; i < 95; i++) { const x = between(-470, 400), z = between(-200, 200); if (P.nearPoint(x, z) > 20 && P.trenchAt(x, z) > 8 && P.river(x, z) > 26) P.holes.push([x, z, between(2.5, 5.5)]); }
    P.hole = (x, z) => { let h = 0; if (Math.abs(z) < 210 && x > -480 && x < 410) for (const [a, b, r] of P.holes) { const d = Math.hypot(x - a, z - b); if (d < r + 4) h = Math.max(h, 0.32 * r * (1 - smooth(d / (r + 4)))); } return h; };
    P.shape = (x, z, h) => { const wet = 1 - smooth((P.river(x, z) - 9) / 10); return h * smooth((P.river(x, z) - 15) / 60) - 1.5 * wet - Math.max(P.trenchDepth(x, z), P.hole(x, z)) * (1 - wet); };
    P.ground = (x, z) => P.river(x, z) < 15 ? "mud" : (P.trenchDepth(x, z) > 1.1 || P.hole(x, z) > 0.45) ? "trench" : Math.abs(z) < 4 && Math.abs(x) < 640 ? "road" : ["wheat", "", "stubble", ""][(Math.floor((x + 2000) / 110) * 3 + Math.floor((z + 2000) / 130)) % 4];
    const both = (x, z, ...rest) => { P.house(x, z, ...rest); P.house(x, -z, ...rest); };
    for (const [x, z] of [[-200, 40], [-30, 36], [32, 34], [236, 30], [306, 36]]) both(x, z, 6, 5, 6);
    P.house(44, -52, 5, 8, 11, "church"); P.house(44, -40, 3.5, 3.5, 22, "church");
    for (const [x, z] of [[-240, 110], [130, 100], [-20, 118], [235, 130]]) for (const s of [1, -1]) ruin(P, x, z * s, 8, 7, 6);
    for (const p of P.points) for (const a of [-24, -8, 8, 24]) both(p.x + a, 48, 3.4, 0.7, 2.7, "bags");
    P.wire = [-385, -105, 45, 155, 312].flatMap(x => [1, -1].flatMap(s => [35, 75, 115, 155].map(z => [x, z * s]))); // only for looks
    P.scatter(80, 640, (x, z) => { if (P.open(x, z, 10) && P.nearPoint(x, z) > 50 && P.trenchAt(x, z) > 9 && P.river(x, z) > 24 && P.clear(x, z, 4)) P.rocks.push({ x, z, r: 1.9, k: "hay" }); });
    P.forest(560, (x, z) => (Math.abs(z) > 215 || x > 420) && P.river(x, z) > 24 && Math.sin(x / 50) + Math.cos(z / 45) > 0);
    for (let z = -640; z <= 640; z += 13) for (const s of [-1, 1]) { const x = P.riverX(z) + s * 25; if (P.nearPoint(x, z) > 50 && Math.abs(z) > 14 && P.open(x, z, 0) && P.clear(x, z, 3) && srand() < 0.6) P.trees.push({ x, z, s: between(0.8, 1.3) }); }
    return P;
  },
  // A frozen lake on one side of the road, steep ridges with foxholes on the other, and mountains all around
  chosin() {
    const P = newPlan([270, 0, -270], -530); P.hills = 0.9;
    P.lake = (x, z) => Math.hypot(Math.max(Math.abs(x) - 190, 0), Math.max(Math.abs(z - 215) - 75, 0)) - 45 + 9 * Math.sin(x / 31) + 6 * Math.sin(z / 19); // meters to the shore, negative on the ice
    P.passes = [-215, -80, 70, 215, 380];
    P.ridge = (x, z) => {
      const off = z + 150 + 10 * Math.sin(x / 48), gap = Math.min(...P.passes.map(p => Math.abs(x - p))), a = Math.min(Math.abs(x - 135), Math.abs(x + 135)); // one long ridge, and a small one between the points
      return Math.max((24 + 5 * Math.sin(x / 27)) * Math.exp(-((off / 26) ** 2)) * smooth((gap - 9) / 26) * (1 - smooth((Math.abs(x) - 400) / 70)), 11 * Math.exp(-((a / 15) ** 2)) * Math.exp(-(((z + 52) / 24) ** 2)));
    };
    P.holes = []; for (const p of P.points) for (const [x, z] of [[-60, 68], [-25, 76], [30, 72], [60, 64], [-62, -66], [-28, -78], [25, -74], [58, -68], [-84, 14], [-84, -16]]) P.holes.push([p.x + x, z]);
    P.hole = (x, z) => { let d = 99; if (Math.abs(z) < 95 && Math.abs(x) < 370) for (const [a, b] of P.holes) d = Math.min(d, Math.hypot(x - a, z - b)); return 1.5 * (1 - smooth((d - 2) / 6)); };
    P.shape = (x, z, h) => { const shore = smooth(P.lake(x, z) / 40), r = P.ridge(x, z); return (h * (1 - smooth(r / 6)) + r) * shore - 0.9 * (1 - smooth(P.lake(x, z) / 12)) - P.hole(x, z) + mountains(x, z, 150); };
    P.ground = (x, z) => P.lake(x, z) < 3 ? "ice" : P.hole(x, z) > 0.8 ? "trench" : Math.abs(z + 5 * Math.sin(x / 40)) < 4.5 && Math.abs(x) < 640 ? "road" : P.ridge(x, z) > 9 ? "cliff" : "";
    for (const p of P.points) { for (const a of [-11, 11]) for (const s of [1, -1]) P.house(p.x + a, 45 * s, 3.4, 0.7, 2.7, "bags"); for (const [x, z] of [[-26, -30], [28, -28], [-34, 24]]) P.house(p.x + x, z, 5, 4, 4.5, "hut"); }
    for (const [x, z] of [[-150, 36], [120, 34], [150, 38], [-120, 30], [385, 40], [-385, -40]]) P.house(x, z, 5, 4, 4.5, "hut");
    P.scatter(330, 670, (x, z) => { const r = between(1.3, 4.2); if (P.open(x, z, 8) && P.nearPoint(x, z) > 60 && P.lake(x, z) > r + 4 && P.hole(x, z) < 0.1 && Math.abs(z) > 11 + r && P.clear(x, z, r + 6) && (P.passes.every(p => Math.abs(x - p) > 14) || Math.abs(z + 150) > 50)) P.rocks.push({ x, z, r }); });
    P.forest(620, (x, z) => P.lake(x, z) > 10 && P.ground(x, z) === "" && Math.sin(x / 52) + Math.cos(z / 47) > 0.1);
    return P;
  },
};
// Mountains around the edge of the map, only to look at (and fly over)
const mountains = (x, z, tall) => { const d = Math.hypot(x, z), a = Math.atan2(x, z); return d < 830 ? 0 : tall * smooth((d - 830) / 520) * (0.68 + 0.2 * Math.sin(a * 9 + 1) + 0.12 * Math.sin(a * 23 + d / 90)) + 9 * smooth((d - 830) / 200) * Math.sin(x / 37) * Math.sin(z / 43); };
// A map that is all sea: three sea zones, a harbor at each end, and small islands [x, z, size, height], with the same ones on the other side.
function openSea(list) {
  const P = newPlan(); P.sea = -1.2; P.open_ = true; P.hills = 0; P.camps = [[], []]; for (const p of P.points) p.r = 95;
  P.islets = list.flatMap(([x, z, r, h]) => [1, -1].map(s => ({ x: x * s, z: z * s, r, h })));
  P.shape = (x, z) => { let h = -7; for (const o of P.islets) { const d = Math.hypot(x - o.x, z - o.z) + 3 * Math.sin(x / 7) * Math.sin(z / 8); if (d < o.r * 1.3) h = Math.max(h, o.h - (o.h + 7) * smooth((d - o.r * 0.25) / (o.r * 0.95))); } return h; };
  P.ground = (x, z) => { const h = P.shape(x, z); return h > 1.6 ? "" : h > -2.5 ? "sand" : "sea"; };
  for (const o of P.islets) for (let i = 0; i < 14; i++) { const a = srand() * 7, d = srand() * o.r * 0.45, x = o.x + Math.sin(a) * d, z = o.z + Math.cos(a) * d; if (P.shape(x, z) > 1) P.trees.push({ x, z, s: between(0.7, 1.2) }); }
  return P;
}
// Finds clear, flat spots around each point for two pillboxes and two anti-air guns, the same on both sides.
function addNests(P, mounts) {
  const ok = (x, z, w, gap) => {
    const land = [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => rawHeight(P, x + a * (w + 1), z + b * (w + 1)));
    return Math.max(...land) - Math.min(...land) < 1.3 && land[0] > (P.sea ?? -99) + 0.8 && P.clear(x, z, w + gap) && P.rocks.every(r => Math.hypot(r.x - x, r.z - z) > r.r + w + gap) && P.open(x, z, 4) && (!P.trenchAt || P.trenchAt(x, z) > 5.5 + w) && P.ground(x, z) !== "road";
  };
  for (const p of P.points) for (const [k, w, h, first] of mounts) {
    let best = null;
    for (let r = p.r + 6; r < p.r + 34 && !best; r += 3) for (const turn of [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6]) for (const side of [1, -1]) {
      const a = (first + turn) * side, x = p.x + Math.sin(a) * r, z = Math.cos(a) * r;
      if (!best && z > 9 && ok(x, z, w, 3) && ok(x, -z, w, 3)) best = [x, z];
    }
    if (!best) continue;
    for (const s of [1, -1]) P.house(best[0], best[1] * s, w, w, h, k);
    P.trees = P.trees.filter(t => Math.hypot(t.x - best[0], Math.abs(t.z) - best[1]) > w + 4);
  }
}
function makePlan(id) { seed = 7; const P = PLANS[id](); if (NESTED.includes(id)) addNests(P, [["pillbox", 2.4, 4.2, 0.25], ["aagun", 1.4, 2.4, 1], ["howitzer", 2, 2.6, 1.32]]);
  if (NESTED.includes(id) || P.camps[0].length) addNests(P, [["flak88", 1.8, 2.5, 0.67]]);
  if (CFG.maps[id].assault) P.points.forEach((p, i) => p.name = "CBA"[i]); // A is the closest one to the attackers
  return Object.assign(P, { id }); }
const NESTED = ["normandy", "iwojima", "okinawa"]; // maps with pillboxes and anti-air guns

// The map in use now. These lists keep their identity and are refilled when the map changes.
const POINTS = [], CAMPS = [[], []], houses = [], rocks = [], trees = [], map = { id: "", plan: null, west: -HALF, HALF, CAMPS, BASES, HOMES, FIELDS, POINTS, houses, rocks, trees };
const CELL = 5, EDGE = 1600, N = EDGE * 2 / CELL + 1, grid = new Float32Array(N * N);
function rawHeight(P, x, z) {
  const s = 9 * Math.sin(x / 95 + 1.3) * Math.cos(z / 110 - 0.4) + 6 * Math.sin(x / 53 + z / 71) + 5 * Math.cos(z / 60 - x / 130) + 4;
  let d = Infinity;
  for (const p of P.points) d = Math.min(d, Math.hypot(x - p.x, z - p.z) - 48);
  for (const b of P.bases) d = Math.min(d, Math.hypot(x - b.x, z - b.z) - 55);
  for (const f of FIELDS) d = Math.min(d, fieldDist(f, x, z) - 12);
  const m = clamp(d / 110, 0, 1);
  const far = m * m * (3 - 2 * m); // 0 at points, bases, and airfields, which must stay flat
  return P.shape(x, z, P.hills * (s + Math.sqrt(s * s + 16)) / 2 * far, far);
}
// Attack and defend maps: the attackers always come from the same side, whichever team they are, and use the airfield there.
// Each team has one starting point, which moves with the fight: the attackers' to the point they just took, and the defenders' to the next one behind the front.
function setBases(w) {
  const A = w.assault; if (isOpenSea()) { for (const t of [0, 1]) { const far = { ...TWO_SIDES[t], x: 9000, z: t ? 9000 : -9000 }; Object.assign(BASES[t], far); HOMES[t] = far; FIELDS[t] = { ...far, w: 1, l: 1 }; } return; } // no land, so no bases
  if (!A) { for (const t of [0, 1]) { Object.assign(BASES[t], TWO_SIDES[t]); HOMES[t] = TWO_SIDES[t]; FIELDS[t] = RUNWAYS[t]; } return; }
  const [from, back] = map.plan.bases; HOMES[A.attacker] = from; HOMES[A.defender] = back; FIELDS[A.attacker] = RUNWAYS[1]; FIELDS[A.defender] = RUNWAYS[0];
  for (const [t, home, q] of [[A.attacker, from, A.order[A.now - 1]], [A.defender, back, A.order[A.now + 1]]]) Object.assign(BASES[t], home, q && { x: q.x, z: q.z });
}
function loadMap(id) {
  if (map.id === id) return;
  for (const t of [0, 1]) FIELDS[t] = RUNWAYS[t]; // the plan needs to know where the runways are
  const P = makePlan(id);
  Object.assign(map, { id, plan: P, west: P.west, sea: P.sea ?? -99, island: !!P.island, sailing: P.open_ ? [-640, 640] : [-990, -655], harborX: P.open_ ? 0 : -750 }); // sailing: how far ships can go to each side. sea: the water level, if there is any
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) grid[j * N + i] = rawHeight(P, i * CELL - EDGE, j * CELL - EDGE);
  for (const [to, from] of [[POINTS, P.points], [CAMPS[0], P.camps[0]], [CAMPS[1], P.camps[1]], [houses, P.houses], [rocks, P.rocks], [trees, P.trees]]) to.splice(0, to.length, ...from);
  for (const o of [...POINTS, ...rocks, ...trees]) o.y = height(o.x, o.z); if (P.open_) for (const q of POINTS) q.y = P.sea;
  for (const h of houses) { // reach down to the lowest corner, so nothing floats on a slope
    const top = height(h.x, h.z) - 1.5 + h.h;
    h.y = Math.min(height(h.x, h.z), ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => height(h.x + a * h.w, h.z + b * h.d))) - 1.5; h.h = top - h.y;
  }
  sortHouses();
}
// The buildings near a spot (within 45 m), so checks don't have to go through the whole city.
const BLOCK = 40, blocks = new Map(), none = [], blockKey = (x, z) => Math.floor((x + 2000) / BLOCK) * 1000 + Math.floor((z + 2000) / BLOCK);
function sortHouses() {
  blocks.clear();
  for (const h of houses) for (let x = Math.floor((h.x - h.w - 45 + 2000) / BLOCK); x <= Math.floor((h.x + h.w + 45 + 2000) / BLOCK); x++) for (let z = Math.floor((h.z - h.d - 45 + 2000) / BLOCK); z <= Math.floor((h.z + h.d + 45 + 2000) / BLOCK); z++) {
    const k = x * 1000 + z; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(h);
  }
}
const forgetHouse = h => { for (const list of blocks.values()) { const i = list.indexOf(h); if (i >= 0) list.splice(i, 1); } };
const housesNear = p => blocks.get(blockKey(p.x, p.z)) || none;
function height(x, z) {
  const u = clamp((x + EDGE) / CELL, 0, N - 1.001), v = clamp((z + EDGE) / CELL, 0, N - 1.001);
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, n = j * N + i;
  return (grid[n] * (1 - a) + grid[n + 1] * a) * (1 - b) + (grid[n + N] * (1 - a) + grid[n + N + 1] * a) * b;
}
const groundNormal = (x, z) => norm(V(height(x - 3, z) - height(x + 3, z), 6, height(x, z - 3) - height(x, z + 3)));
loadMap("hills");

// ---------------- Shapes and lines of sight ----------------
// Where does a line from p (moving by d) enter a box? Returns { t, n } with t from 0 to 1.
function segBox(p, d, c, h) {
  let t0 = 0, t1 = 1, axis = null, sign = 0;
  for (const k of ["x", "y", "z"]) {
    const o = p[k] - c[k];
    if (Math.abs(d[k]) < 1e-9) { if (Math.abs(o) > h[k]) return null; continue; }
    const s = Math.sign(d[k]), near = (-h[k] * s - o) / d[k], far = (h[k] * s - o) / d[k];
    if (near > t0) { t0 = near; axis = k; sign = -s; }
    t1 = Math.min(t1, far);
    if (t0 > t1) return null;
  }
  if (!axis) { axis = Math.abs(d.x) > Math.abs(d.z) ? "x" : "z"; sign = -Math.sign(d[axis]) || 1; }
  const n = V(0, 0, 0); n[axis] = sign;
  return { t: t0, n };
}
const houseBox = h => [V(h.x, h.y + h.h / 2, h.z), V(h.w, h.h / 2, h.d)];
// Out over the sea. "extra" moves the line toward the land.
const isOpenSea = () => !!map.plan && !!map.plan.open_;
const atSea = (x, z, extra = 0) => map.sea > -99 && (isOpenSea() || x < map.west + extra || (map.island && Math.max(x, Math.abs(z)) > HALF + 30 - extra));
function sceneryHit(p, d) {
  let best = null;
  const L = len(d), steps = Math.max(2, Math.ceil(L / 4));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = p.x + d.x * t, z = p.z + d.z * t, y = p.y + d.y * t, land = height(x, z);
    if (y < land || (y < map.sea && atSea(x, z))) { best = { t, ground: true, water: land < map.sea }; break; }
  }
  for (const h of L < 40 ? housesNear(p) : houses) {
    const reach = L + h.w + h.d;
    if (Math.abs(h.x - p.x) > reach || Math.abs(h.z - p.z) > reach) continue;
    const hit = segBox(p, d, ...houseBox(h));
    if (hit && (!best || hit.t < best.t)) best = { t: hit.t, house: h };
  }
  for (const r of rocks) {
    if (Math.abs(r.x - p.x) > L + r.r || Math.abs(r.z - p.z) > L + r.r) continue;
    const o = V(p.x - r.x, p.y - r.y, p.z - r.z), a = dot(d, d), b = dot(o, d), c = dot(o, o) - r.r * r.r * 0.8, q = b * b - a * c;
    if (q < 0) continue;
    const t = (-b - Math.sqrt(q)) / a;
    if (t >= 0 && t <= 1 && (!best || t < best.t)) best = { t, rock: r };
  }
  return best;
}
const open = (a, b) => !sceneryHit(a, sub(b, a)); // nothing solid in the way
// The smoke clouds of the battle that is running now. They grow, stay for a while, and then thin out.
let clouds = [];
function setSmoke(w) {
  clouds = w.smokes; const c = CFG.smoke;
  for (const s of clouds) { const age = w.time - s.born; s.r = c.size * clamp(0.25 + age / 1.6, 0, 1) * clamp((c.time - age) / 2, 0, 1); }
}
const inSmoke = (a, b) => clouds.some(s => { if (s.r < 2 || dist(a, b) < 5) return false; const d = sub(b, a), t = clamp(dot(sub(s, a), d) / dot(d, d), 0, 1); return dist(add(a, d, t), s) < s.r * 0.85; });
// Where something will be in t seconds if it keeps going like this. Helicopters can move any way, everything else goes where it points.
const ahead = (e, t) => e.spec && e.spec.heli ? add(e, V(e.vx || 0, e.vy || 0, e.vz || 0), t) : add(e, e.Z, e.speed * t);
const canSee = (a, b) => !inSmoke(a, b) && open(a, b);
// Radar: how big a plane looks, how far away v can find it, and whether v's radar sees it now. Friends always show, enemies can hide behind things.
const radarSize = e => CFG.radar.size[e.type] || 1;
const radarReach = (v, e) => CFG.radar.range * (v.spec.radar || 1) * Math.min(1, radarSize(e));
const onRadar = (v, e) => e.kind === "plane" && e !== v && !e.dead && !e.ground && (e.team === v.team ? flat(e, v) < CFG.radar.range * (v.spec.radar || 1) : dist(e, v) < radarReach(v, e) && canSee(v, add(e, V(0, 1, 0))));

const toLocal = (v, p) => V(dot(p, v.X), dot(p, v.Y), dot(p, v.Z));
const toWorld = (v, l) => V(v.X.x * l.x + v.Y.x * l.y + v.Z.x * l.z, v.X.y * l.x + v.Y.y * l.y + v.Z.y * l.z, v.X.z * l.x + v.Y.z * l.y + v.Z.z * l.z);
// Aircraft carrier: the hull, the flight deck, and the island (the tower on the right side)
const DECK = { top: 12, x: 19, z: 80 }, ISLAND = [V(-15.5, 19, 15), V(3, 7, 13)];
const CARRIER_BOX = [[V(0, 5, 0), V(13, 6.2, 76)], [V(0, 11.2, 0), V(19, 0.8, 80)], ISLAND];
const SHIP_BOX = { carrier: CARRIER_BOX, destroyer: [[V(0, 2, 0), V(4.4, 3.6, 30)], [V(0, 9, 3), V(3, 4.5, 9)]],
  submarine: [[V(0, 0.4, 0), V(2.6, 2, 28)], [V(0, 3.8, 3), V(1.2, 1.9, 4.5)]],
  battleship: [[V(0, 3, 0), V(8, 5, 54)], [V(0, 12, -3), V(5, 5, 17)], [V(0, 21, 4), V(3, 6, 4)]] };
const MAN_C = V(0, 0.95, 0), MAN_H = V(0.42, 0.95, 0.42);
// The glass over a plane's pilot, as a box
function cockpitBox(v) {
  const [back, front, low, top] = CFG.cockpit[v.type] || CFG.cockpit[v.spec.bombs ? "bomber" : "jet"], k = v.spec.scale || 1;
  return [V(0, (low + top) / 2 * k + 1.6 * (k - 1), (back + front) / 2 * k), V(CFG.cockpit.width * k, (top - low) / 2 * k, (front - back) / 2 * k)];
}
// Where the pilot's eyes are
const pilotEye = v => { const [c, h] = cockpitBox(v); return add(v, toWorld(v, V(0, c.y + h.y * 0.6, c.z))); };
// Does a bullet that hit a plane here go on to reach the pilot? The belly stops bullets from below.
const hitsPilot = (v, local, dir) => { const d = norm(toLocal(v, dir)); return d.y < 0.35 && !!segBox(add(local, d, -0.05), V(d.x * CFG.cockpit.deep, d.y * CFG.cockpit.deep, d.z * CFG.cockpit.deep), ...cockpitBox(v)); };
const HELI_BOX = [[V(0, 0.2, 0.6), V(0.85, 1.15, 3.4)], [V(0, 0.45, -4.4), V(0.3, 0.5, 2)], [V(0, -0.1, 0), V(2.3, 0.3, 0.6)], [V(0, 1.8, 0), V(0.5, 0.5, 0.5)]];
const HULL_C = V(0, 1.25, 0), HULL_H = V(1.8, 0.75, 3.3), TUR_C = V(0, 2.5, 0), TUR_H = V(1.35, 0.55, 1.6);
function vehicleHit(v, p, d) {
  const lp = toLocal(v, sub(p, v)), ld = toLocal(v, d);
  if (v.kind === "ship") {
    let best = null;
    for (const [c, h] of SHIP_BOX[v.type]) { const hit = segBox(lp, ld, c, h); if (hit && (!best || hit.t < best.t)) best = hit; }
    if (best) best.local = add(lp, ld, best.t);
    return best;
  }
  if (v.kind === "soldier") { const hit = segBox(lp, ld, MAN_C, MAN_H); if (hit) hit.local = add(lp, ld, hit.t); return hit; }
  if (v.spec.heli) { // the body, the thin tail, the short wings, and the mast with the rotor's middle
    let best = null;
    for (const [c, h] of [...HELI_BOX, cockpitBox(v)]) { const hit = segBox(lp, ld, c, h); if (hit && (!best || hit.t < best.t)) best = hit; }
    if (best) best.local = add(lp, ld, best.t);
    return best;
  }
  if (v.kind === "plane") {
    let best = null;
    const k = v.spec.scale || 1, up = 1.6 * (k - 1); // bombers are bigger, and stand on the same wheels height
    for (const [c, h] of [[V(0, 0, -0.5), V(0.9, 1.1, 4.8)], [V(0, 0, 0.8), V(5.8, 0.6, 1.3)], [V(0, 0.6, -4.6), V(2.1, 1.1, 0.8)]]) {
      const hit = segBox(lp, ld, V(c.x * k, c.y * k + up, c.z * k), V(h.x * k, h.y * k, h.z * k));
      if (hit && (!best || hit.t < best.t)) best = hit;
    }
    const glass = segBox(lp, ld, ...cockpitBox(v)); if (glass && (!best || glass.t < best.t)) best = glass;
    if (best) best.local = add(lp, ld, best.t);
    return best;
  }
  const hull = segBox(lp, ld, HULL_C, HULL_H);
  const turn = v.spec.traverse ? 0 : v.turret, c = Math.cos(turn), s = Math.sin(turn), spin = a => V(a.x * c - a.z * s, a.y, a.x * s + a.z * c);
  const tp = spin(lp), td = spin(ld), tur = segBox(tp, td, TUR_C, TUR_H);
  if (tur && (!hull || tur.t < hull.t)) return { ...tur, turret: true, local: add(tp, td, tur.t), ld: td };
  return hull && { ...hull, local: add(lp, ld, hull.t), ld };
}
// Used by the camera to find what is under the crosshair.
function raycast(w, p, dir, max, ignore) {
  const d = V(dir.x * max, dir.y * max, dir.z * max), hit = sceneryHit(p, d);
  let t = hit ? hit.t : 1, vehicle = null;
  for (const v of w.vehicles) {
    if (v.id === ignore) continue;
    const h = vehicleHit(v, p, d);
    if (h && h.t < t) { t = h.t; vehicle = v; }
  }
  return { point: add(p, d, t), dist: t * max, vehicle, sky: !hit && !vehicle };
}

// ---------------- Destroying buildings ----------------
// "houses" holds only what is still standing, so a destroyed building stops blocking tanks, shells, and views.
function rebuildHouses() {
  houses.splice(0, houses.length, ...map.plan.houses);
  houses.forEach((h, n) => { h.n = n; h.hits = 0; });
  sortHouses();
}
const BUILDING = { ruin: "Wall", hedge: "Hedge", bunker: "Bunker", chimney: "Chimney", church: "Church", castle: "Castle wall", hall: "Hall", bags: "Sandbags", crane: "Crane", warehouse: "Warehouse", seawall: "Sea wall", crate: "Crate" };
function hitHouse(w, h, by, at) {
  if (CFG.nests[h.k]) return; // see hitNests
  const kind = h.k || "house", name = BUILDING[kind] || "Building", left = (CFG.buildings[kind] ?? CFG.buildings.house) - ++h.hits;
  if (left > 0) { // still standing, but cracked. w.cracks remembers them for someone who joins later. bad: how close to falling, from 0 to 1
    const e = { type: "crack", n: h.n, x: at.x, y: at.y, z: at.z, bad: h.hits / (h.hits + left) }; w.cracks.push(e); w.events.push(e);
    return say(w, by, `${name} hit! ${left} more to destroy it`, true);
  }
  houses.splice(houses.indexOf(h), 1); forgetHouse(h); w.rubble.push(h); w.cracks = w.cracks.filter(e => e.n !== h.n);
  w.events.push({ type: "collapse", n: h.n, x: h.x, y: h.y + h.h / 2, z: h.z });
  say(w, by, `${name} destroyed!`, true);
}

// Makes exactly these buildings be gone. Used when another computer runs the battle. gone and rubble: building numbers
function setDown(w, gone, rubble) {
  const out = new Set(gone), all = map.plan.houses; houses.splice(0, houses.length, ...all.filter(h => !out.has(h.n))); sortHouses(); w.rubble = rubble.map(n => all[n]);
}

// ---------------- World, players and the vehicle menu ----------------
// attacker: the team that attacks on "assault" maps
function createWorld(mapId = "hills", attacker = 0) {
  loadMap(mapId); rebuildHouses(); for (let i = rocks.length; i--;) if (rocks[i].k === "burnt") rocks.splice(i, 1);
  const w = { map: mapId, time: 0, nextId: 1, players: [], vehicles: [], shells: [], missiles: [], drones: [], botDrone: [30, 30], events: [], over: null, downTrees: new Set(), rubble: [], cracks: [],
    tickets: [teams().tickets, teams().tickets], points: POINTS.map(p => ({ ...p, owner: -1, prog: 0 })), aa: [0, 0], flares: [], shipWait: [{}, {}], carriers: [null, null], carrierBack: [0, 0], boats: [{}, {}], boatBack: [{}, {}], stand: [false, false], left: [0, 0], hunt: [null, null], smokes: [] }; // stand: which teams are making a last stand, and left: how many fighters those have
  if (CFG.maps[mapId].assault) {
    const defender = 1 - attacker, rules = { ...CFG.assault, ...(NESTED.includes(mapId) && CFG.assault.forts), ...CFG.maps[mapId].assault };
    w.assault = { attacker, defender, rules, left: rules.time, order: [...w.points].sort((a, b) => a.name < b.name ? -1 : 1), now: 0 }; // now: which point they are fighting for
    w.tickets[attacker] = rules.tickets; w.tickets[defender] = Infinity;
    for (const q of w.points) { q.owner = defender; q.prog = defender ? -1 : 1; q.danger = 0; }
  }
  setBases(w); stepCarriers(w); newBoats(w); w.nests = newNests(w);
  return w;
}
// The points a team should go to now
const frontPoint = w => w.assault ? w.assault.order[Math.min(w.assault.now, 2)] : null;
function targets(w, team) {
  if (w.assault) return [frontPoint(w)];
  const open = w.points.filter(q => q.owner !== team); return open.length ? open : w.points;
}
const emptyInput = () => ({ drone: false, throttle: 0, steer: 0, aim: null, aimDir: null, fire: false, missile: false, dodge: false, boost: false, flares: false, repair: false, reload: false, scope: false, grenade: false, smoke: false, weapon: "cannon" });
function addPlayer(w, { name, team, bot = null }) {
  const p = { id: w.nextId++, name, team, bot, vehicle: null, wait: 0, kills: 0, deaths: 0, assists: 0, damage: 0, score: 0, input: emptyInput(), brain: {} };
  w.players.push(p);
  return p;
}
const isBomber = id => !!(CFG.vehicles[id] && CFG.vehicles[id].bombs);
const isHeli = id => !!(CFG.vehicles[id] && CFG.vehicles[id].heli);
const kindOf = id => CFG.vehicles[id].kind, ofKind = kind => Object.keys(CFG.vehicles).filter(id => kindOf(id) === kind);
// Bots take whatever their team is most short of, so each team stays at 10 soldiers, 5 planes, and 5 tanks
// no matter what the player picks. They get a random tank or plane each time.
const hasSea = () => map.sea > -99;
const hasShips = (w, team) => hasSea() && !(w && w.assault && team === w.assault.defender); // on attack and defend maps, only the attackers have ships
const teams = () => ({ ...CFG.battle, ...CFG.maps[map.id].battle }); // some maps have their own mix
// The ships a team can use here. On attack and defend maps the defenders have only submarines, and the attackers have everything else.
function fleet(w, team) {
  if (!hasSea()) return {};
  const { submarine, ...rest } = teams().ships; return !(w && w.assault) ? { ...rest, submarine } : team === w.assault.defender ? { submarine: teams().subs } : rest;
}
// Can this team use this vehicle on this map?
const canUse = (w, team, type) => { const s = CFG.vehicles[type], only = CFG.maps[map.id].only; return (!only || only.includes(s.kind)) && !(s.bombs && isOpenSea()) && (s.kind !== "ship" || !!fleet(w, team)[type]); };
const shipCount = (w, team) => Object.values(fleet(w, team)).reduce((a, b) => a + b, 0);
const hidden = v => v.deep > 0.5; // a submarine under the water
const onSonar = (v, e) => !!v.spec.sonar && hidden(e) && e.team !== v.team && !e.dead && flat(e, v) < v.spec.sonar;
function botPick(w, p) {
  const need = { ...teams().team, ship: shipCount(w, p.team) }, ships = fleet(w, p.team), guns = Object.fromEntries(Object.entries(teams().soldiers).map(([id, part]) => [id, part * teams().team.soldier])), most = n => Object.keys(n).reduce((a, b) => n[b] > n[a] ? b : a);
  for (const o of w.players) {
    if (o === p || o.team !== p.team) continue;
    const kind = o.vehicle ? o.vehicle.kind : o.next ? kindOf(o.next) : o.bot ? null : o.lastKind || "tank";
    if (kind) need[kind]--;
    const id = o.vehicle ? o.vehicle.type : o.next || (o.bot ? "" : o.lastType);
    if (id in ships) ships[id]--;
    if (id in guns) guns[id]--;
  }
  const kind = most(need);
  if (kind === "plane") { // keep one bomber in the air
    const n = w.players.filter(o => o !== p && o.team === p.team && isBomber(o.vehicle ? o.vehicle.type : o.next || (o.bot ? "" : o.lastType))).length;
    const choppers = w.players.filter(o => o !== p && o.team === p.team && isHeli(o.vehicle ? o.vehicle.type : o.next || (o.bot ? "" : o.lastType))).length;
    return pick(ofKind(kind).filter(id => isBomber(id) === n < teams().bombers && !(isHeli(id) && choppers >= Math.ceil(teams().team.plane / 4)))); // mostly jets, with a helicopter or two
  }
  return kind === "ship" ? most(ships) : kind === "soldier" ? most(guns) : pick(ofKind(kind));
}
function addBots(w, minimum = 0) {
  const names = ["Ash", "Brick", "Comet", "Dusty", "Echo", "Flint", "Grizzly", "Hawk", "Icebox", "Jester", "Kodiak", "Lucky", "Maple", "Nacho", "Otter", "Pepper",
    "Quill", "Rocket", "Shadow", "Tango", "Upton", "Viper", "Waffle", "Xray", "Yeti", "Ziggy", "Acorn", "Biscuit", "Cactus", "Domino", "Ember", "Falcon", "Gizmo", "Husky", "Indigo", "Jaguar", "Kiwi", "Lemon", "Moose", "Noodle", "Pickle", "Quokka", "Radish", "Salsa", "Turnip", "Umbra", "Velvet", "Walnut", "Yodel", "Zebra", "Bagel", "Clover", "Muffin", "Panda", "Raisin", "Sprout", "Taco", "Willow", "Zigzag", "Bamboo"];
  const base = Object.values(teams().team).reduce((a, b) => a + b);
  const size = Math.max(minimum, base + shipCount(w, 0), base + shipCount(w, 1));
  for (const team of [0, 1]) {
    while (w.players.filter(p => p.team === team).length < size) addPlayer(w, { name: names.shift() || "Bot", team, bot: true });
  }
}
// Where ships start, at each team's end of the sea
const harbor = team => V(map.harborX, map.sea, team ? 560 : -560);
// A plane parked at an airfield or on a carrier. Bots leave those alone, but a Harrier in a field is fair game.
const resting = v => (!!v.spec.fly && v.mode === "wait") || !!v.ground && (!!v.deck || FIELDS.some(f => fieldDist(f, v.x, v.z) < 30));
function atHome(v) {
  if (v.boat) return v.boat.mode === "wait"; // still time to change your mind
  if (v.chute || v.deep > 0) return false;
  if (v.kind === "ship") return (isOpenSea() ? Math.abs(v.z - harbor(v.team).z) < 85 : flat(v, harbor(v.team)) < 140) && Math.abs(v.speed) < 1;
  if (v.kind === "soldier") return v.speed < 0.6 && (flat(v, BASES[v.team]) < BASES[v.team].r || CAMPS[v.team].some(c => flat(v, c) < c.r));
  if (v.kind === "tank") return flat(v, BASES[v.team]) < BASES[v.team].r && Math.abs(v.speed) < 0.6;
  if (v.deck) return !v.deck.dead && !v.launch && v.speed < 1.2;
  return v.ground && v.speed < 1.2 && fieldDist(FIELDS[v.team], v.x, v.z) < 1;
}
// The vehicle menu is allowed at base, at the airfield, or with no vehicle. Never in the field.
const canChange = p => !p.vehicle || atHome(p.vehicle);
// ---------------- Aircraft carriers ----------------
// The carrier whose deck is above or below this spot, if any
const deckAt = (w, x, z) => w.carriers.find(c => { if (!c) return false; const l = toLocal(c, V(x - c.x, 0, z - c.z)); return Math.abs(l.x) < DECK.x && Math.abs(l.z) < DECK.z; });
// The height of whatever a plane would touch here: the ground, the water, or a carrier's deck
const floor = (w, x, z) => deckAt(w, x, z) ? map.sea + DECK.top : atSea(x, z, 30) ? Math.max(height(x, z), map.sea) : height(x, z);
function stepCarriers(w) {
  if (!hasSea()) return;
  for (const team of [0, 1]) {
    if (w.carriers[team] || w.time < w.carrierBack[team] || !hasShips(w, team)) continue;
    const spec = CFG.carrier, fw = team ? -1 : 1; // it sails by itself, so its crew is not one of the players
    const crew = { id: w.nextId++, name: spec.names[team], team, bot: true, kills: 0, deaths: 0, assists: 0, damage: 0, score: 0, input: emptyInput(), brain: {} };
    const v = { id: w.nextId++, type: "carrier", spec, kind: "ship", player: crew, team, x: isOpenSea() ? 0 : -890, y: map.sea, z: -fw * (w.carrierBack[team] ? 660 : 530), yaw: TWO_SIDES[team].yaw, speed: 0, way: 1, move: V(0, 0, 0), parts: { hull: 100 }, turrets: spec.guns.spots.map(() => 0), cools: spec.guns.spots.map((_, i) => i * 1.2), up: 0.1, broken: {}, hitBy: null, hitTime: -99, born: w.time };
    axes(v); crew.vehicle = v; w.carriers[team] = v; w.vehicles.push(v);
    if (w.carrierBack[team]) tellTeam(w, team, "A new carrier has arrived!", true);
  }
}
const tellTeam = (w, team, text, good) => { for (const p of w.players) if (p.team === team) say(w, p, text, good); };
// Carriers sail slowly forward, then slowly back, so the deck always points at the battle.
function stepCarrier(w, v, dt) {
  const back = Math.abs(v.z); // meters behind the front line
  if (back < 390) v.way = -1; else if (back > 540) v.way = 1;
  v.speed = toward(v.speed, v.spec.speed * v.way * (v.way < 0 ? 0.6 : 1), 0.8 * dt);
  v.move = V(v.Z.x * v.speed * dt, 0, v.Z.z * v.speed * dt); v.x += v.move.x; v.z += v.move.z; v.y = map.sea;
  stepCarrierGuns(w, v, dt);
}
// The carrier's small guns. They shoot at whoever hit it last, or else the closest enemy ship.
function stepCarrierGuns(w, v, dt) {
  const g = v.spec.guns, foe = v.hitBy && w.time - v.hitTime < 20 && v.hitBy.vehicle, near = (e, range) => e && !e.dead && e.kind === "ship" && !hidden(e) && e.team !== v.team && flat(e, v) < range;
  if (!near(v.foe, g.range) || (v.look = (v.look || 0) - dt) <= 0) {
    v.look = 1;
    v.foe = near(foe, g.back) ? foe : w.vehicles.filter(e => near(e, g.range)).sort((a, b) => flat(a, v) - flat(b, v))[0] || null;
  }
  const e = v.foe;
  g.spots.forEach(([x, y, z], n) => {
    v.cools[n] = Math.max(0, v.cools[n] - dt);
    const from = add(v, toWorld(v, V(x, y, z))), at = e && add(add(e, V(0, 3, 0)), e.Z, e.speed * flat(e, from) / (g.speed * 0.98)), to = at && sub(at, from);
    const want = to ? wrap(Math.atan2(to.x, to.z) - v.yaw) : 0, clear = Math.sin(want) * Math.sign(x) > -0.35; // it can't fire across its own ship
    v.turrets[n] = wrap(v.turrets[n] + clamp(wrap((clear ? want : 0) - v.turrets[n]), -g.turn * dt, g.turn * dt));
    if (!e || !clear || v.cools[n] > 0 || Math.abs(wrap(want - v.turrets[n])) > 0.03) return;
    v.cools[n] = g.reload * rand(0.9, 1.1);
    const miss = 2 + flat(at, from) * g.miss, t = sub(add(at, V(rand(-miss, miss), 0, rand(-miss, miss))), from), d = Math.hypot(t.x, t.z), up = v.up = lob(d, t.y, g.speed), c = Math.cos(up) / d;
    const dir = V(t.x * c, Math.sin(up), t.z * c), start = add(from, dir, 4);
    w.shells.push({ id: w.nextId++, kind: "shell", ...start, v: V(dir.x * g.speed, dir.y * g.speed, dir.z * g.speed), by: v.player, team: v.team, pen: g.pen, penLoss: g.penLoss, ship: g.ship, blast: 4, travel: 0, life: 20 });
    w.events.push({ type: "cannon", ...start, id: v.id, turret: n });
  });
}
// ---------------- Rides ----------------
// A "boat" is something that carries players: now only the transport plane. It waits for riders, takes them to the battle, and goes back for more.
// Riders are kept in boat.riders, not in w.vehicles, so nothing can hit them or aim at them. If it is shot down, everyone in it is lost.
const riders = w => (w.boats || []).flatMap(b => Object.values(b)).flatMap(b => b ? b.riders : []);
const boatFor = (w, team, kind) => Object.values(w.boats[team]).find(b => b && b.spec.carries === kind) || null;
const canBoard = b => !!b && !b.dead && b.mode === "wait" && b.riders.length < b.spec.seats.length;
function newBoats(w) {
  for (const team of [0, 1]) for (const [type, spec] of Object.entries(CFG.landing)) {
    if (isOpenSea()) continue;
    if (w.boats[team][type] || w.time < (w.boatBack[team][type] || 0)) continue;
    const crew = { id: w.nextId++, name: spec.name, team, bot: true, kills: 0, deaths: 0, assists: 0, damage: 0, score: 0, input: emptyInput(), brain: {} };
    newTransport(w, team, type, spec, crew);
  }
}
function board(w, p, boat) {
  const v = p.vehicle; w.vehicles = w.vehicles.filter(o => o !== v);
  if (!boat.riders.length) boat.leave = boat.spec.leave;
  boat.riders.push(v); v.boat = boat; v.yaw = boat.yaw; if (!p.bot) boat.leave = Math.min(boat.leave, boat.spec.hurry);
  if (boat.riders.length === boat.spec.seats.length) boat.leave = Math.min(boat.leave, 3);
  seat(boat);
}
function seat(b) { b.riders.forEach((r, n) => { const [x, z] = b.spec.seats[n]; Object.assign(r, add(b, toWorld(b, V(x, b.spec.floor, z))), { yaw: b.yaw, speed: 0, X: b.X, Y: b.Y, Z: b.Z }); }); }
// Seconds until it can be boarded again, roughly
function boatWait(w, team, type) {
  const b = w.boats[team][type], sp = CFG.landing[type]; if (!b) return Math.max(1, (w.boatBack[team][type] || 0) - w.time);
  if (b.mode === "wait") return 0;
  const f = FIELDS[team], mid = frontPoint(w) || V(0, 0, 0); return Math.max(1, (b.mode === "home" ? flat(b, f) : flat(b, mid) + flat(mid, f)) / sp.speed);
}
// ---------------- Transport planes and parachutes ----------------
function newTransport(w, team, type, spec, crew) {
  const f = FIELDS[team], v = { id: w.nextId++, type, spec, kind: "plane", player: crew, team, x: f.x + spec.circle, y: 0, z: f.z, yaw: 0, pitch: 0, roll: 0, spin: 0, speed: spec.speed, throttle: 0.7, missiles: 0, mode: "wait", leave: 0, riders: [], parts: { engine: 100, wings: 100, tail: 100 }, broken: {}, hitBy: null, hitTime: -99, born: w.time };
  v.y = floor(w, v.x, v.z) + spec.high; axes(v); crew.vehicle = v; w.boats[team][type] = v; w.vehicles.push(v);
}
const overLand = v => v.x > map.west + 12 && v.x < HALF - 12 && Math.abs(v.z) < HALF - 12;
function stepTransport(w, b, dt) {
  const sp = b.spec, f = FIELDS[b.team]; let to;
  b.riders = b.riders.filter(r => !r.dead && r.player.vehicle === r);
  stepFire(w, b, dt); if (b.dead) return;
  if (b.mode === "wait") {
    const a = Math.atan2(b.x - f.x, b.z - f.z) + 0.7; to = V(f.x + Math.sin(a) * sp.circle, 0, f.z + Math.cos(a) * sp.circle);
    repair(b, 6 * dt);
    if (b.riders.length && (b.leave -= dt) <= 0) {
      // Fly over the points that still have to be taken, starting at the closest end, and a bit past the last one
      const list = targets(w, b.team).map(q => V(q.x, 0, q.z)).sort((p, q) => p.x - q.x); if (flat(b, list[0]) > flat(b, list[list.length - 1])) list.reverse();
      const end = list[list.length - 1], from = list.length > 1 ? list[list.length - 2] : V(b.x, 0, b.z), d = flat(end, from) || 1;
      b.route = [...list, add(end, V(end.x - from.x, 0, end.z - from.z), 110 / d)]; b.mode = "go"; b.next = 0;
      for (const r of b.riders) { r.drop = pick(targets(w, b.team)); say(w, r.player, "Here we go! Press Space to jump when you are where you want to land", true); }
    }
  } else if (b.mode === "go") {
    to = b.route[0]; if (flat(b, to) < 45) { b.route.shift(); if (b.route.length === 1) for (const r of b.riders) say(w, r.player, "Last chance to jump!", false); }
    b.next -= dt; const last = !b.route.length;
    for (const r of [...b.riders]) {
      const p = r.player, key = p.input.dodge && !r.jumpKey; r.jumpKey = p.input.dodge;
      if (!p.bot && key && !overLand(b)) say(w, p, "Not here! Wait until you are over the battle", false);
      else if (!p.bot ? key || last : b.next <= 0 && (last || flat(b, r.drop) < 65)) { jumpOut(w, b, r); if (p.bot) b.next = 0.45; }
    }
    if (last && !b.riders.length) b.mode = "home"; else if (last) { b.route = [add(b, b.Z, 60)]; }
  } else { to = f; for (const r of [...b.riders]) jumpOut(w, b, r); if (flat(b, f) < sp.circle + 40) b.mode = "wait"; }
  const off = wrap(Math.atan2(to.x - b.x, to.z - b.z) - b.yaw), ground = Math.max(...[0, 2, 4].map(t => floor(w, b.x + b.Z.x * b.speed * t, b.z + b.Z.z * b.speed * t)));
  b.speed = toward(b.speed, sp.speed * (b.broken.engine ? 0.65 : 1), 6 * dt);
  b.yaw = wrap(b.yaw + clamp(off * 1.5, -sp.turn, sp.turn) * dt); b.roll = toward(b.roll, clamp(-off * 1.6, -0.55, 0.55), 0.6 * dt);
  b.vy = toward(b.vy || 0, clamp((ground + sp.high - b.y) * 0.4, -8, 12), 8 * dt); b.pitch = Math.asin(clamp(b.vy / b.speed, -0.5, 0.5));
  b.x += Math.sin(b.yaw) * b.speed * dt; b.z += Math.cos(b.yaw) * b.speed * dt; b.y += b.vy * dt;
  axes(b); seat(b);
}
function jumpOut(w, b, r) {
  b.riders = b.riders.filter(o => o !== r); r.boat = null; r.born = w.time; r.jumpKey = true;
  Object.assign(r, add(add(b, b.Z, -9), V(0, -2.5, 0)), { yaw: b.yaw, vx: b.Z.x * b.speed * 0.55, vz: b.Z.z * b.speed * 0.55, vy: -2, air: true, chute: "fall" }); axes(r); w.vehicles.push(r);
  if (r.player.bot && r.drop) Object.assign(r.player.brain, { point: r.drop, goal: spotIn(r.drop, 1.2), goalTime: rand(50, 70), stay: rand(3, 9) });
  w.events.push({ type: "jump", x: r.x, y: r.y, z: r.z }); say(w, r.player, "Press Space to open your parachute!", true);
}
// Falling, then hanging under the parachute. You can steer the whole way down, and shoot once it is open.
function stepChute(w, v, dt) {
  const c = CFG.parachute, i = v.player.input, low = v.y - height(v.x, v.z), key = i.dodge && !v.jumpKey; v.jumpKey = i.dodge;
  if (v.chute === "fall" && (key || low < c.auto)) { v.chute = "open"; w.events.push({ type: "chute", x: v.x, y: v.y, z: v.z }); }
  const open = v.chute === "open", top = (open ? c.glide : c.steer) / Math.max(1, Math.hypot(i.throttle, i.steer)), s = Math.sin(v.yaw), k = Math.cos(v.yaw), pull = Math.min(1, (open ? 1.8 : 0.9) * dt);
  v.vx += ((s * i.throttle - k * i.steer) * top - v.vx) * pull; v.vz += ((k * i.throttle + s * i.steer) * top - v.vz) * pull; v.vy = toward(v.vy, open ? -c.sink : -c.fall, (open ? 45 : 14) * dt);
  v.x = clamp(v.x + v.vx * dt, map.west + 5, HALF - 5); v.z = clamp(v.z + v.vz * dt, -HALF + 5, HALF - 5); v.y += v.vy * dt; v.running = false;
  for (const h of housesNear(v)) { // slide off roofs
    const dx = v.x - h.x, dz = v.z - h.z, ox = h.w + 0.6 - Math.abs(dx), oz = h.d + 0.6 - Math.abs(dz);
    if (ox > 0 && oz > 0 && h.k !== "hedge" && v.y < h.y + h.h) { if (ox < oz) v.x += ox * (Math.sign(dx) || 1); else v.z += oz * (Math.sign(dz) || 1); }
  }
  const ground = height(v.x, v.z); if (v.y <= ground) { Object.assign(v, { y: ground, vy: 0, chute: null, air: false }); w.events.push({ type: "touch", x: v.x, y: v.y, z: v.z }); say(w, v.player, "You landed! Take the point", true); }
}
// A plane standing or rolling on a carrier. Returns false if it was lost.
function stepOnDeck(w, v, dt, wantPitch) {
  const c = v.deck, sp = c.spec;
  if (c.dead) { destroy(w, v, null, "went down with the carrier", true); return false; }
  v.x += c.move.x; v.z += c.move.z; v.roll = toward(v.roll, 0, 2 * dt); v.pitch = toward(v.pitch, 0, 1.5 * dt);
  const l = toLocal(c, sub(v, c));
  if (v.caught) { // the cable stops it
    v.throttle = 0; v.speed = Math.max(0, v.speed - sp.cable * dt);
    if (v.speed <= 0) { v.caught = false; say(w, v.player, "Nice landing! Hold W to launch again", true); }
  } else if (!v.launch) { // the deck crew turns it toward the front, and pulls it back if there is too little deck left
    v.speed = 0;
    const off = wrap(c.yaw - v.yaw); v.yaw = wrap(v.yaw + clamp(off, -dt, dt));
    if (l.z > 0) l.z = Math.max(0, l.z - 14 * dt);
    else if (v.throttle > 0.3 && Math.abs(off) < 0.02) { v.launch = true; w.events.push({ type: "catapult", x: v.x, y: v.y, z: v.z }); }
  } else v.speed += sp.catapult * dt;
  const go = toLocal(c, V(Math.sin(v.yaw) * v.speed * dt, 0, Math.cos(v.yaw) * v.speed * dt));
  l.x = clamp(l.x + go.x, -6.5, 14); l.z += go.z;
  if (!v.launch) l.z = clamp(l.z, -74, 74);
  Object.assign(v, add(c, toWorld(c, V(l.x, DECK.top + 1.6, l.z))));
  if (l.z > DECK.z) { v.deck = null; v.launch = false; v.ground = false; v.y += 0.3; v.pitch = clamp(wantPitch, 0.06, 0.15); }
  return true;
}
// ---------------- Upgrades ----------------
// Makes a better copy of a vehicle's settings. levels: { speed, armor, damage, reload }, each from 0 to the number of prices in the settings.
const UPGRADES = ["speed", "armor", "damage", "reload"];
const upgradeLevel = (levels, stat) => clamp(Math.floor(+(levels || {})[stat]) || 0, 0, CFG.upgrades.costs.length);
function upgraded(spec, levels) {
  if (!UPGRADES.some(u => upgradeLevel(levels, u))) return spec;
  const [speed, armor, damage, reload] = UPGRADES.map(u => 1 + CFG.upgrades.step * upgradeLevel(levels, u)), s = { ...spec, gun: { ...spec.gun } };
  const more = (o, keys, k) => { for (const key of keys) if (typeof o[key] === "number") o[key] *= k; }, copy = key => { if (s[key]) s[key] = { ...s[key] }; return s[key] || {}; };
  // quick guns can only fire on a tick of the game clock, so start from the time they really take. "carry" keeps the part of a tick left over.
  const quick = o => { if (o.delay) o.delay = Math.ceil(o.delay * 60 - 1e-6) / 60 / reload; }, mg = copy("mg"), missile = copy("missile"), rocket = copy("rocket"), bomb = copy("bomb"), guard = copy("guard");
  more(s, ["under", "speed", "reverse", "accel", "thrust", "walk", "sprint"], speed); more(copy("boost"), ["top"], speed);
  if (s.kind === "tank") { s.armor = { ...s.armor }; more(s.armor, Object.keys(s.armor), armor); }
  if (s.kind === "ship") s.armor = (s.armor ?? 1) / armor; else if (s.kind === "soldier") s.health *= armor; else s.sturdy = (s.sturdy || 1) * armor; // sturdy: parts take less damage
  more(s.gun, ["pen", "punch", "damage", "hurt", "head", "ship", "blast"], damage); more(mg, ["damage", "hurt", "trackDamage"], damage); more(rocket, ["pen", "blast"], damage);
  more(bomb, ["kill", "blast", "ship"], damage); more(guard, ["damage"], damage); if (s.missile) missile.ship = (missile.ship || 15) * damage;
  if (s.kind === "tank") s.gun.extraHit = Math.min(1, (s.gun.extraHit || 0) + damage - 1);
  if (reload > 1) { more(s.gun, ["reload"], 1 / reload); more(rocket, ["reload"], 1 / reload); more(missile, ["wait"], 1 / reload); more(bomb, ["wait"], 1 / reload); for (const o of [s.gun, mg, guard]) quick(o); s.carry = true; }
  return s;
}
const nextShot = (spec, cool, delay) => delay + (spec.carry ? clamp(cool, -1 / 60, 0) : 0);
// Seconds until a player can have this vehicle. A sunk ship takes longer to replace.
// ---------------- Last stand ----------------
// A team in a last stand can't come back after being destroyed. Anyone who was already waiting when it started gets one last go.
const canReturn = (w, p) => !w.stand[p.team] || !!p.vehicle || w.time < (p.lastGo || 0);
const fighters = (w, t) => w.players.filter(p => p.team === t && (p.vehicle || w.time < (p.lastGo || 0))).length;
function startStand(w, t) {
  w.stand[t] = true; for (const p of w.players) if (p.team === t) p.lastGo = p.vehicle ? 0 : w.time + CFG.battle.lastGo;
  w.left[t] = fighters(w, t); w.events.push({ type: "stand", team: t });
}
// Counts who is left. Returns true for each team that has nobody.
const stepStand = w => [0, 1].map(t => {
  if (!w.stand[t]) return false;
  const before = w.left[t], n = w.left[t] = fighters(w, t);
  if (before > 5 && n <= 5 && n) w.events.push({ type: "few", team: t, n });
  return !n;
});
const deployWait = (w, p, type) => Math.max(p.wait, p.shipReady && p.shipReady[type] ? p.shipReady[type] - w.time : 0);
function deploy(w, p, type, from = "airfield") { // from: planes can also start on the "carrier", and paratroopers in the transport plane ("boat")
  const spec = CFG.vehicles[type] && upgraded(CFG.vehicles[type], p.upgrades && p.upgrades[type]);
  if (w.over) return { ok: false, reason: "The battle is over" };
  if (!spec) return { ok: false, reason: "Unknown vehicle" };
  if (spec.bombs) from = "airfield"; // too big for the carrier
  else if (isOpenSea()) from = "carrier"; // nowhere else to start
  const only = CFG.maps[map.id].only; if (only && !only.includes(spec.kind)) return { ok: false, reason: `This map only has ${only.includes("ship") ? "ships and carrier planes" : "soldiers and paratroopers"}` };
  if (spec.bombs && isOpenSea()) return { ok: false, reason: "Bombers are too big for the carrier" };
  if (!canReturn(w, p)) return { ok: false, reason: "Your team is making its last stand, so nobody can come back" };
  if (!canChange(p)) return { ok: false, reason: "Return to base to change vehicle" };
  if (!canUse(w, p.team, type)) return { ok: false, reason: !hasSea() ? "This map has no sea" : spec.sub ? "Only the defenders have submarines on this map" : "Only the attackers have these ships on this map" };
  if (deployWait(w, p, type) > 0) return { ok: false, reason: "Not ready yet" };
  const boat = from === "boat" ? boatFor(w, p.team, type) : null;
  if (from === "boat" && !canBoard(boat) && !(boat && p.vehicle && p.vehicle.boat === boat)) return { ok: false, reason: "The transport plane can't take anyone right now" };
  const deck = spec.kind === "plane" && from === "carrier" ? w.carriers[p.team] : null;
  if (spec.kind === "plane" && from === "carrier" && !deck) return { ok: false, reason: "Your team has no carrier right now" };
  const go = p.lastGo; p.lastGo = 0;
  if (p.vehicle) { w.vehicles = w.vehicles.filter(v => v !== p.vehicle); if (p.vehicle.boat) { const b = p.vehicle.boat; b.riders = b.riders.filter(r => r !== p.vehicle); seat(b); } }
  if (boat) { const r = deploy(w, Object.assign(p, { vehicle: null, lastGo: go }), type); if (r.ok) board(w, p, boat); return r; }
  if (spec.kind === "soldier") return deploySoldier(w, p, type, spec);
  if (spec.kind === "ship") {
    const back = harbor(p.team).z, room = s => Math.min(type === "battleship" ? 45 : 34, ...w.vehicles.filter(o => o.kind === "ship").map(o => flat(o, s)));
    const { x, z } = (isOpenSea() ? [1, 2, 3, 4, 5, 6].flatMap(n => [[-35 - 72 * n, 1], [35 + 72 * n, 1]]) : spec.sub ? [[-705, 0.83], [-745, 0.83], [-665, 0.83]] : type === "battleship" ? [[-790, 1], [-837, 1], [-790, 0.77]] : [[-675, 1], [-710, 1], [-745, 1]]).map(([x, k]) => V(x, 0, back * k)).reduce((a, b) => room(b) > room(a) + 0.1 ? b : a);
    return enter(w, p, { id: w.nextId++, type, spec, kind: "ship", player: p, team: p.team, x, y: map.sea, z, yaw: TWO_SIDES[p.team].yaw, speed: 0, up: 0.1, turrets: spec.turrets.map(t => t.rear ? Math.PI : 0), cools: Array(spec.tubes || spec.turrets.length).fill(0), ready: 0, ...(spec.sub && { deep: 0, diving: false, oxygen: spec.air, scope: false }), parts: { hull: 100 }, broken: {}, hitBy: null, hitTime: -99, born: w.time });
  }
  const tank = spec.kind === "tank", home = tank ? BASES[p.team] : FIELDS[p.team], fw = tank || !w.assault ? (p.team ? -1 : 1) : Math.sign(Math.cos(home.yaw));
  const slots = tank && w.assault ? baseSpots(home, 4) : tank ? [-30, -18, -6, 6, 18, 30].map(x => V(home.x + x, 0, home.z + 22 * fw))
    : deck ? [[-4, -8], [9.5, -8], [-4, -30], [9.5, -30], [-4, -52], [9.5, -52]].map(([x, z]) => add(deck, toWorld(deck, V(x, 0, z))))
    : [0, 1, 2, 3, 4, 5].map(i => V(home.x + (i % 3 - 1) * 20, 0, home.z - fw * (120 - 26 * Math.floor(i / 3))));
  const room = s => Math.min(99, ...w.vehicles.filter(v => v !== deck).map(v => flat(v, s)));
  const s = slots.reduce((a, b) => room(b) > room(a) + 0.1 ? b : a);
  const v = { id: w.nextId++, type, spec, kind: spec.kind, player: p, team: p.team, x: s.x, y: height(s.x, s.z) + (tank ? 0 : 1.6), z: s.z,
    yaw: deck ? deck.yaw : home.yaw, pitch: 0, roll: 0, speed: 0, cool: 0, ammo: spec.gun.ammo, hitBy: null, hitTime: -99, born: w.time };
  if (tank) Object.assign(v, { turret: 0, gun: 0, weapon: "cannon", mgAmmo: spec.mg.ammo, mgCool: 0, crew: spec.crew, fuel: 100, parts: { engine: 100, tracks: 100, gun: 100 }, broken: {} });
  else Object.assign(v, { y: floor(w, s.x, s.z) + 1.6, deck, ground: true, throttle: 0, spin: 0, dodge: null, dodgeWait: 0, dodgeKey: false, boosting: false, boostLeft: spec.boost.time, boostWait: 0, boostKey: false, bombs: spec.bombs || 0, bombWait: 0, fireKey: true, guardWait: 0, radarAmmo: 2, radarWait: 0, missiles: spec.missiles, missileKey: false, missileWait: 0, flareWait: 0, flareKey: false, lock: null, fuel: 100, parts: { engine: 100, wings: 100, tail: 100 }, broken: {}, ...(spec.heli && { vx: 0, vy: 0, vz: 0, turret: 0, gun: 0 }) });
  return enter(w, p, v);
}
function enter(w, p, v) {
  if (p.upgrades?.[v.type] && v.spec !== CFG.vehicles[v.type]) v.levels = p.upgrades[v.type];
  axes(v); p.vehicle = v; p.lastKind = v.kind; p.lastType = v.type; p.input = emptyInput(); p.brain = {};
  w.vehicles.push(v);
  return { ok: true };
}
// Free spots around a base that may be on a capture point, with no buildings or rocks in the way
function baseSpots(b, gap) {
  const free = s => houses.every(h => Math.abs(s.x - h.x) > h.w + gap || Math.abs(s.z - h.z) > h.d + gap) && rocks.every(r => flat(r, s) > r.r + gap), all = [];
  for (const f of [22, 11, -11, -22]) for (const a of [-30, -18, -6, 6, 18, 30]) all.push(V(b.x + Math.sin(b.yaw) * f + Math.cos(b.yaw) * a, 0, b.z + Math.cos(b.yaw) * f - Math.sin(b.yaw) * a));
  const ok = all.filter(free); return ok.length ? ok : all;
}
function deploySoldier(w, p, type, spec) {
  // Any camp without enemies close by, or else the safest one.
  const danger = c => w.vehicles.filter(e => e.team !== p.team && e.kind !== "plane" && flat(e, c) < 110).length, camps = CAMPS[p.team];
  const least = Math.min(...camps.map(danger)), a = rand(0, 7), r = rand(3, 13);
  const c = w.assault ? pick(baseSpots(BASES[p.team], 3)) : pick(camps.filter(c => danger(c) === least)), near = w.assault ? 0.15 : 1;
  const x = c.x + Math.sin(a) * r * near, z = c.z + Math.cos(a) * r * near;
  return enter(w, p, { id: w.nextId++, type, spec, kind: "soldier", player: p, team: p.team, x, y: height(x, z), z, yaw: BASES[p.team].yaw, pitch: 0, speed: 0, vx: 0, vz: 0, vy: 0, air: false,
    cool: 0, rocketCool: 0, reloading: 0, ammo: spec.gun.clip, rockets: spec.rocket.ammo, grenades: spec.grenades, smokes: spec.smokes, throwWait: 0, nadeRefill: 0, refill: 0, weapon: "rifle", parts: { health: spec.health }, broken: {}, hurtTime: -99, hitBy: null, hitTime: -99, born: w.time });
}
function axes(v) {
  if (v.kind === "soldier" || v.kind === "ship") { v.Y = V(0, 1, 0); v.Z = V(Math.sin(v.yaw), 0, Math.cos(v.yaw)); v.X = V(v.Z.z, 0, -v.Z.x); return; }
  if (v.kind === "tank") {
    v.Y = groundNormal(v.x, v.z);
    v.X = norm(cross(v.Y, V(Math.sin(v.yaw), 0, Math.cos(v.yaw))));
    v.Z = cross(v.X, v.Y);
  } else {
    v.Z = V(Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), Math.cos(v.yaw) * Math.cos(v.pitch));
    const X = norm(cross(V(0, 1, 0), v.Z)), Y = cross(v.Z, X), r = v.roll + v.spin;
    v.Y = add(V(Y.x * Math.cos(r), Y.y * Math.cos(r), Y.z * Math.cos(r)), X, -Math.sin(r));
    v.X = cross(v.Y, v.Z);
  }
}
const say = (w, p, text, good) => { if (p && !p.bot) w.events.push({ type: "message", to: p.id, text, good }); };

// ---------------- Damage ----------------
// Tells a player they were hit and which way the shot came from, and tells the shooter it landed.
function feelHit(w, v, shot, hurt) {
  if (!v.player.bot) w.events.push({ type: "hurt", to: v.player.id, angle: Math.atan2(-shot.v.x, -shot.v.z), hurt });
  if (shot.by && !shot.by.bot && shot.by !== v.player) w.events.push({ type: "landed", to: shot.by.id, target: v.id, hurt }); // tells the shooter
}
// How healthy a vehicle is, from 0 to 100
function condition(v) {
  if (v.kind === "ship") return v.parts.hull;
  if (v.kind === "soldier") return 100 * v.parts.health / v.spec.health;
  const all = Object.values(v.parts), parts = all.reduce((a, b) => a + b, 0) / all.length;
  return v.kind === "tank" ? Math.max(0, 70 * (v.crew - 1) / (v.spec.crew - 1)) + 0.3 * parts : parts; // a tank is lost when one crew member is left
}
// Counts damage for the stats. Destroying a healthy vehicle is worth its points, so big targets count for more.
function credit(w, v, by, lost) {
  if (!by || by.team === v.team || v.dead || lost <= 0) return;
  by.damage += lost / 100 * (v.spec.points || 100);
  (v.helpers = v.helpers || new Map()).set(by, w.time); // remembered for assists
}
// Some destroyed tanks stay behind as burning, rusty wrecks. They work like rocks: cover for soldiers, and in the way of tanks. Never near a base or a camp.
// Returns when the wreck will be gone, or 0 if nothing is left.
function leaveWreck(w, v) {
  const k = CFG.wreck, near = [...BASES, ...HOMES, ...CAMPS[0], ...CAMPS[1]];
  if (v.kind !== "tank" || v.boat || near.some(b => flat(b, v) < (b.r || 0) + 12) || Math.random() >= k.chance) return 0;
  const old = rocks.filter(r => r.k === "burnt"); if (old.length >= k.most) rocks.splice(rocks.indexOf(old[0]), 1);
  rocks.push({ x: v.x, y: v.y + 1, z: v.z, r: k.size, k: "burnt", until: w.time + k.time });
  return w.time + k.time;
}
function clearWrecks(w) { for (let i = rocks.length; i--;) if (rocks[i].until <= w.time) rocks.splice(i, 1); }
function destroy(w, v, by, how, free = false) { // free: costs the team no tickets
  if (v.dead) return;
  const p = v.player;
  if (!by && w.time - v.hitTime < 15) by = v.hitBy;
  credit(w, v, by, condition(v)); v.dead = true; // whoever destroys it gets the rest of its damage
  if (by && by.team !== v.team && v.helpers) for (const [o, time] of v.helpers) if (o !== by && w.time - time < CFG.battle.assistTime) { o.assists++; say(w, o, "Assist!", true); }
  p.vehicle = null; p.wait = p.bot && w.assault && p.team === w.assault.defender ? w.assault.rules.defendWait : CFG.battle.respawn; p.deaths++;
  if (!free) w.tickets[v.team] = Math.max(0, w.tickets[v.team] - (v.spec.lossCost ?? CFG.battle.lossCost));
  if (v.spec.carrier) { w.carriers[v.team] = null; w.carrierBack[v.team] = w.time + v.spec.wait; tellTeam(w, v.team, "Your carrier was sunk! A new one is on its way", false); }
  else if (v.spec.landing) {
    w.boats[v.team][v.type] = null; w.boatBack[v.team][v.type] = w.time + v.spec.wait; const lost = v.riders; v.riders = [];
    if (lost.some(r => !r.player.bot) || lost.length) tellTeam(w, v.team, "Your transport plane was shot down!", false);
    for (const r of lost) destroy(w, r, by, "went down with the transport plane");
  } else if (v.kind === "ship" && !free) { p.shipReady = { ...p.shipReady, [v.type]: w.time + (teams().shipWait || v.spec.wait) }; w.shipWait[v.team][v.type] = w.time + (teams().shipWait || v.spec.wait); }
  const points = (v.spec.points || 100) + Math.round((CFG.prices[v.type] || 0) / 10) * 5; // tanks and planes that cost more coins give a bit more
  if (by && by.team !== v.team) { by.kills++; by.score += points; }
  w.events.push({ type: "destroyed", x: v.x, y: v.y + 1, z: v.z, kind: v.kind, big: !!v.spec.flak, unit: v.spec.landing ? v.spec.name : v.type, pilot: !!v.pilotHit, id: v.id, wreck: free ? 0 : leaveWreck(w, v), points, victim: p.id, by: by ? by.id : 0,
    text: by ? `${by.name} ${{ soldier: "took out", ship: "sank" }[v.kind] || "destroyed"} ${p.name}` : `${p.name} ${how || "crashed"}`, team: by ? by.team : -1 });
}
// Far from base, a player can give up their tank. It costs no tickets, but they still wait for a new vehicle.
// Soldiers can do the same anywhere outside a camp.
const canAbandon = (w, p) => !w.over && !!p.vehicle && (p.vehicle.kind === "soldier" || p.vehicle.kind === "ship" ? !atHome(p.vehicle) : p.vehicle.kind === "tank" && flat(p.vehicle, BASES[p.team]) >= CFG.abandonDistance);
function abandon(w, p) {
  if (!canAbandon(w, p)) return false;
  destroy(w, p.vehicle, null, { tank: "abandoned a tank", ship: "left their ship" }[p.vehicle.kind] || "left the front", true);
  return true;
}
const labelOf = (v, part) => v.spec.heli && part === "wings" ? "Rotor" : v.spec.heli && part === "tail" && !v.spec.coaxial ? "Tail rotor" : LABEL[part];
const LABEL = { engine: "Engine", tracks: "Track", gun: "Gun", wings: "Wings", tail: "Tail" };
function hurtPart(w, v, part, amount, by) {
  if (v.broken[part]) return;
  const after = v.parts[part] - amount / (v.spec.sturdy || 1);
  if (part === "engine" && (v.kind === "tank" || (v.kind === "plane" && !v.ground)) && !v.fire && after < CFG.fire.below && w.time >= (v.fireSafe || 0)) {
    v.fire = { by, dive: 0, time: 0 };
    say(w, v.player, v.spec.heli ? "You're on fire! Go down fast to put it out" : v.kind === "plane" ? "You're on fire! Dive to put it out" : "You're on fire! Stop and hold F", false);
    say(w, by, "Enemy is on fire!", true);
  } else if (part === "engine" && v.fuel !== undefined && !leaking(v) && after < CFG.leak.below && w.time - (v.leakTold ?? -99) > 8) {
    v.leakTold = w.time;
    say(w, v.player, v.kind === "plane" ? "Engine hit! Leaking fuel: land to fix it" : "Engine hit! Leaking fuel: stop and hold F", false);
    say(w, by, "Enemy is leaking fuel!", true);
  }
  const was = condition(v); v.parts[part] = Math.max(0, after); credit(w, v, by, was - condition(v));
  if (v.parts[part] > 0) return;
  v.broken[part] = true;
  say(w, v.player, `${labelOf(v, part)} broken!`, false);
  say(w, by, `Enemy ${labelOf(v, part).toLowerCase()} broken`, true);
}
function loseCrew(w, v, n, by) {
  const was = condition(v); v.crew -= n; credit(w, v, by, was - condition(v));
  say(w, v.player, "Crew member knocked out", false);
  if (v.crew <= 1) destroy(w, v, by);
}
// What happens inside a tank when a shell gets through the armor. Returns how many things it hit.
function penetrate(w, v, side, by, extraHit = 0) {
  const table = { front: ["crew", "crew", "gun", "engine"], side: ["crew", "crew", "ammo", "engine", "gun"], rear: ["engine", "engine", "crew", "ammo"],
    top: ["engine", "crew", "gun"], turret: ["crew", "crew", "gun", "ammo"] }[side];
  const hits = Math.random() < extraHit ? 3 : 2; let done = 0;
  for (; done < hits && !v.dead; done++) {
    const what = pick(table);
    if (what === "crew") loseCrew(w, v, Math.random() < 0.3 ? 2 : 1, by);
    else if (what === "ammo") { if (Math.random() < 0.4) { say(w, by, "Ammo rack hit!", true); destroy(w, v, by); } else hurtPart(w, v, "gun", 50, by); }
    else hurtPart(w, v, what, rand(60, 120), by);
  }
  return done;
}
// Works out the armor a shell must get through. Steeper hits face thicker armor, and very steep ones bounce.
function armorCheck(v, hit, pen, steep = 70) {
  const a = v.spec.armor, n = hit.n;
  let side, mm, normal = n;
  if (n.y > 0) { side = "top"; mm = a.top; }
  else if (n.y < 0) { side = "side"; mm = a.top; }
  else if (n.z > 0) {
    side = hit.turret ? "turret" : "front"; mm = hit.turret ? a.turretFront : a.front;
    if (!hit.turret) normal = V(0, 0.77, 0.64); // the front plate leans back
  } else if (n.z < 0) { side = hit.turret ? "turret" : "rear"; mm = hit.turret ? a.turretRear : a.rear; }
  else { side = hit.turret ? "turret" : "side"; mm = hit.turret ? a.turretSide : a.side; }
  const cos = Math.max(0.01, -dot(norm(hit.ld), normal)), angle = Math.acos(Math.min(1, cos)) * 180 / Math.PI;
  const effective = mm / cos;
  return { side, angle, effective, result: angle > steep ? "bounce" : effective > pen ? "stopped" : "through" };
}
function hurtSoldier(w, v, amount, by, how) {
  if (v.dead) return;
  if (by) { v.hitBy = by; v.hitTime = w.time; }
  const was = condition(v); v.hurtTime = w.time; v.parts.health = Math.max(0, v.parts.health - amount); credit(w, v, by, was - condition(v));
  if (v.parts.health <= 0) destroy(w, v, by, how);
}
// Explosions hurt enemy soldiers nearby: a lot in the middle, less toward the edge. Walls and hills give cover.
function splash(w, at, radius, by, team, skip) {
  for (const v of w.vehicles) {
    if (v.kind !== "soldier" || v.dead || v.team === team || v === skip) continue;
    const mid = add(v, V(0, 1, 0)), d = dist(mid, at);
    if (d > radius || (d > 1.5 && !open(add(at, norm(sub(mid, at)), 0.7), mid))) continue;
    feelHit(w, v, { v: sub(mid, at), by }, true);
    hurtSoldier(w, v, 130 * (1 - 0.7 * d / radius), by);
  }
}
// Ship shells that land close to a tank can break its tracks and engine.
function shake(w, at, radius, by, team, skip) {
  for (const v of w.vehicles) {
    if (v.kind !== "tank" || v.dead || v.team === team || v === skip || dist(middle(v), at) > radius) continue;
    feelHit(w, v, { v: sub(v, at), by }, true);
    if (by) { v.hitBy = by; v.hitTime = w.time; }
    hurtPart(w, v, "tracks", rand(40, 80), by); hurtPart(w, v, "engine", rand(20, 50), by);
    if (Math.random() < 0.3) loseCrew(w, v, 1, by);
  }
}
const reach = v => v.spec.reach || 8; // how far parts of it can be from its middle
function hurtShip(w, v, amount, by) {
  const before = v.parts.hull;
  v.parts.hull = Math.max(0, before - amount * (v.spec.armor ?? 1)); credit(w, v, by, before - v.parts.hull);
  if (v.spec.carrier) { if (before >= 50 && v.parts.hull < 50) tellTeam(w, v.team, "Your carrier is badly damaged! Protect it!", false); }
  else
  if (before >= 50 && v.parts.hull < 50) say(w, v.player, "Your ship is badly damaged!", false);
  if (v.parts.hull <= 0) destroy(w, v, by);
}
function strike(w, s, v, hit, at) {
  const by = s.by;
  if (by) { v.hitBy = by; v.hitTime = w.time; }
  if (v.kind === "ship") { // ships are huge, so only big weapons do much
    const amount = s.ship || (s.kind === "shell" ? 5 : s.kind === "rocket" ? 4 : 0.03);
    feelHit(w, v, s, amount > 0.1);
    w.events.push(s.kind === "bullet" ? { type: "spark", ...at, by: by ? by.id : 0, hit: amount > 0.1 } : { type: "blast", ...at, size: s.big ? 2 * s.boom : 1.2 });
    if (s.kind !== "bullet") { say(w, by, s.kind === "torpedo" ? "Torpedo hit!" : "Ship hit!", true); if (by) by.score += 10; }
    hurtShip(w, v, amount, by);
    return true;
  }
  if (v.kind === "soldier") {
    feelHit(w, v, s, true);
    w.events.push(s.kind === "bullet" ? { type: "spark", ...at, by: by ? by.id : 0, hit: true } : { type: "blast", ...at, size: 0.9 });
    const head = s.kind === "bullet" && s.head && hit.local.y > 1.48; if (head) say(w, by, "Headshot!", true);
    hurtSoldier(w, v, s.kind === "bullet" ? (head ? s.head : s.hurt) : 200, by, s.how);
    return true;
  }
  if (v.kind === "plane") {
    feelHit(w, v, s, true);
    if (s.kind !== "bullet") { say(w, by, "Direct hit!", true); destroy(w, v, by); return true; }
    if (!s.auto && hit.local && hitsPilot(v, hit.local, s.v)) { // automatic guns can't do this
      say(w, by, "Cockpit hit! Pilot down!", true); say(w, v.player, "Your pilot was hit!", false);
      w.events.push({ type: "spark", ...at, by: by ? by.id : 0, hit: true }); v.pilotHit = true; destroy(w, v, by); return true;
    }
    const k = v.spec.scale || 1, l = V(hit.local.x / k, 0, hit.local.z / k), part = v.spec.heli ? (hit.local.y > 1.25 ? "wings" : l.z < -2.6 ? "tail" : Math.abs(l.x) > 1 ? "wings" : "engine") : Math.abs(l.x) > 1.2 && l.z > -3 ? "wings" : l.z < -2.5 ? "tail" : "engine";
    hurtPart(w, v, part, s.damage * (v.spec.tough || 1), by);
    w.events.push({ type: "spark", ...at, by: by ? by.id : 0, hit: true });
    if (v.broken.wings || (v.broken.engine && v.broken.tail)) destroy(w, v, by, "was shot down by flak");
    return true;
  }
  if (s.bomb) { feelHit(w, v, s, true); w.events.push({ type: "blast", ...at, size: 2.2 * s.boom }); say(w, by, "Direct hit!", true); destroy(w, v, by); return true; }
  const pen = s.pen - s.penLoss * s.travel, r = armorCheck(v, hit, pen, s.steep), trackHit = (s.kind !== "bullet" || (s.trackDamage > 0 && !v.broken.tracks)) && r.side === "side" && !hit.turret && hit.local.y < 1.05;
  feelHit(w, v, s, r.result === "through" || trackHit);
  if (s.kind === "bullet") {
    w.events.push({ type: "spark", ...at, by: by ? by.id : 0, hit: r.result === "through" || trackHit });
    if (trackHit) { hurtPart(w, v, "tracks", s.trackDamage, by); return true; }
    // Remind tank players now and then what bullets can do to a tank.
    if (r.result !== "through" && by && by.vehicle && by.vehicle.weapon === "mg" && w.time >= (by.mgHint || 0)) {
      by.mgHint = w.time + 6; say(w, by, v.broken.tracks ? "Tracks are broken. Press 1 for the cannon" : "Armor blocks bullets. Hit the tracks from the side", false);
    }
    if (r.result !== "through" && by && by.vehicle && by.vehicle.kind === "soldier" && w.time >= (by.mgHint || 0)) {
      by.mgHint = w.time + 6; say(w, by, by.vehicle.spec.rocket.ammo ? "Rifles can't hurt tanks. Press 2 for rockets" : "Your rifle can't hurt tanks. Hide!", false);
    }
    if (r.result === "through" && s.punch) { // the A-10's big gun
      hurtPart(w, v, pick(["engine", "gun", "tracks"]), s.punch, by); if (Math.random() < s.crew) loseCrew(w, v, 1, by);
    } else if (r.result === "through") hurtPart(w, v, r.side === "rear" || Math.random() < 0.5 ? "engine" : pick(["gun", "tracks"]), 5, by);
    return true;
  }
  if (trackHit) hurtPart(w, v, "tracks", 110, by);
  if (r.result === "through") {
    w.events.push({ type: "blast", ...at, size: 1.2 });
    const first = w.events.length; say(w, by, "Hit!", true);
    if (by) by.score += 20;
    // New messages go on top, so this one goes in before the others to show up under them.
    if (penetrate(w, v, r.side, by, s.extraHit) === 3 && by && !by.bot) w.events.splice(first, 0, { type: "message", to: by.id, text: "Triple hit!", good: true });
    return true;
  }
  w.events.push({ type: "bounce", ...at });
  say(w, by, r.result === "bounce" ? "Bounced!" : "Armor too thick", false);
  say(w, v.player, r.result === "bounce" ? (s.kind === "rocket" ? "Rocket bounced off you" : "Shell bounced off you") : "Your armor held", true);
  if (r.result === "stopped" || s.kind === "rocket") { if (s.kind === "rocket") w.events.push({ type: "blast", ...at, size: 0.9 }); return true; }
  const n = norm(toWorld(v, hit.n)), k = dot(s.v, n);
  s.v = add(s.v, n, -2 * k); s.v = V(s.v.x * 0.45, s.v.y * 0.45 + 8, s.v.z * 0.45);
  s.spent = true; s.life = 1;
  return false;
}

// ---------------- Moving things ----------------
// A badly damaged engine makes fuel leak out, and less fuel means less speed. Repairing stops the leak and fills the tank again.
const leaking = v => v.fuel !== undefined && v.parts.engine < CFG.leak.below;
function stepLeak(v, dt) {
  const l = CFG.leak;
  if (leaking(v)) v.fuel = Math.max(0, v.fuel - (l.slow + (l.fast - l.slow) * (1 - v.parts.engine / l.below)) * dt);
}
// A burning plane loses its wings bit by bit, and a steep dive blows the fire out. A burning tank loses its crew.
function stepFire(w, v, dt) {
  const f = CFG.fire; if (!v.fire) return;
  if (v.kind === "tank") {
    v.fire.dive = v.repairing ? v.fire.dive + dt : 0; // dive: seconds spent putting it out
    if (v.fire.dive >= f.hold) { v.fire = null; v.fireSafe = w.time + f.safe; say(w, v.player, "The fire is out!", true); }
    else if (!v.repairing && (v.fire.time += dt) >= f.crew) { v.fire.time = 0; loseCrew(w, v, 1, v.fire.by); }
    return;
  }
  v.fire.dive = (v.spec.heli ? v.vy < -4 : v.Z.y < -f.dive) ? v.fire.dive + dt : 0;
  if (v.ground || v.fire.dive >= f.time) { v.fire = null; v.fireSafe = w.time + f.safe; say(w, v.player, "The fire is out!", true); return; }
  hurtPart(w, v, "wings", f.burn * dt, v.fire.by);
  if (v.broken.wings) destroy(w, v, v.fire.by, "burned up");
}
const fuelPower = v => { const least = CFG.leak[v.kind]; return least + (1 - least) * v.fuel / 100; };
function repair(v, amount) {
  if (v.fuel !== undefined) v.fuel = Math.min(100, v.fuel + amount * CFG.leak.refill);
  for (const k in v.parts) {
    v.parts[k] = Math.min(100, v.parts[k] + amount);
    if (v.parts[k] >= 50) v.broken[k] = false;
  }
  if (v.helpers && condition(v) > 99.9) v.helpers = null; // good as new, so old hits don't count as assists
}
// Driving through snow can get a tank stuck for a few seconds. It can still aim, shoot, and repair.
function stepSnow(w, v, dt) {
  const s = CFG.snow;
  if (v.snowed > 0) { if ((v.snowed -= dt) <= 0) { v.snowed = 0; say(w, v.player, "You're free!", true); } return; }
  if (!s.maps[map.id] || atHome(v) || !s.maps[map.id].includes(map.plan.ground(v.x, v.z))) return;
  if ((v.inSnow = (v.inSnow || 0) + Math.abs(v.speed) * dt) < s.every) return;
  v.inSnow = 0;
  if (Math.random() < s.chance) { v.snowed = s.time; v.speed = 0; say(w, v.player, "Stuck in the snow!", false); }
}
function stepTank(w, v, dt) {
  stepSnow(w, v, dt);
  const sp = v.spec, i = v.player.input, stuck = v.broken.engine || v.broken.tracks || v.snowed > 0;
  v.repairing = i.repair && Math.abs(v.speed) < 0.6 && (v.fuel < 100 || Object.values(v.parts).some(h => h < 100));
  stepLeak(v, dt); stepFire(w, v, dt); if (v.dead) return;
  if (v.repairing) repair(v, 11 * dt);
  const power = stuck || v.repairing ? 0 : fuelPower(v);
  const goal = power * (i.throttle > 0 ? sp.speed * i.throttle : sp.reverse * i.throttle) * (1 - clamp(v.Z.y * Math.sign(i.throttle || 1) * 1.1, -0.15, 0.6));
  v.speed = toward(v.speed, goal, (Math.abs(goal) < Math.abs(v.speed) || goal * v.speed < 0 ? 12 : sp.accel) * dt);
  if (!stuck && !v.repairing) v.yaw = wrap(v.yaw - clamp(i.steer, -1, 1) * sp.turn * (v.speed < -0.5 ? -1 : 1) * dt);
  v.x += Math.sin(v.yaw) * v.speed * dt; v.z += Math.cos(v.yaw) * v.speed * dt;
  const push = (nx, nz, depth) => { v.x += nx * depth; v.z += nz * depth; v.speed *= 0.93; };
  const R = 2.6;
  for (const h of housesNear(v)) {
    const nx = clamp(v.x, h.x - h.w, h.x + h.w), nz = clamp(v.z, h.z - h.d, h.z + h.d), dx = v.x - nx, dz = v.z - nz, d = Math.hypot(dx, dz);
    if (d > 0 && d < R) push(dx / d, dz / d, R - d);
  }
  for (const o of [...rocks, ...w.vehicles]) {
    if (o === v || o.dead) continue;
    if (o.kind === "soldier") { // tanks run over enemy soldiers in their way
      if (o.team !== v.team && Math.abs(v.speed) > 3 && Math.abs(o.y - v.y) < 2) { const l = toLocal(v, sub(o, v)); if (Math.abs(l.x) < 1.9 && Math.abs(l.z) < 3.5) destroy(w, o, v.player); }
      continue;
    }
    const need = R + (o.r || 2.6), dx = v.x - o.x, dz = v.z - o.z, d = Math.hypot(dx, dz);
    if (d > 0 && d < need && Math.abs((o.y || 0) - v.y) < 6) push(dx / d, dz / d, (need - d) * (o.r ? 1 : 0.5));
  }
  if (Math.abs(v.speed) > 2) trees.forEach((t, n) => {
    if (Math.abs(t.x - v.x) < 2.6 && Math.abs(t.z - v.z) < 2.6 && !w.downTrees.has(n)) { w.downTrees.add(n); w.events.push({ type: "tree", n, yaw: v.yaw }); }
  });
  v.x = clamp(v.x, map.west + 10, HALF - 10); v.z = clamp(v.z, -HALF + 10, HALF - 10); v.y = height(v.x, v.z);
  axes(v);
  v.weapon = i.weapon === "mg" ? "mg" : "cannon";
  if (i.aim) {
    const pivot = add(v, toWorld(v, V(0, 2.5, 0))), to = sub(i.aim, pivot), d = Math.max(5, len(to));
    // Raise the gun a little to make up for the shell or bullet dropping on the way.
    const up = Math.atan2(to.y, Math.hypot(to.x, to.z)) + G * d / (2 * tankGun(v).speed ** 2), yaw = Math.atan2(to.x, to.z);
    const l = toLocal(v, V(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)));
    const ty = Math.atan2(l.x, l.z), tp = clamp(Math.asin(clamp(l.y, -1, 1)), -0.17, 0.4), turn = sp.turretTurn * dt;
    const arc = sp.traverse || Math.PI, side = clamp(ty, -arc, arc); // no turret: the gun only swings a little
    v.offArc = Math.abs(ty) > arc + 0.01;
    // Without a turret, the whole vehicle turns to aim when you stop.
    if (Math.abs(ty) > arc * 0.8 && sp.traverse && !stuck && !v.repairing && !i.throttle && !i.steer && Math.abs(v.speed) < 2) v.yaw = wrap(v.yaw + clamp(ty - Math.sign(ty) * arc * 0.5, -sp.turn * dt, sp.turn * dt));
    v.turret = wrap(v.turret + clamp(wrap(side - v.turret), -turn, turn)); v.gun = toward(v.gun, tp, 0.6 * dt);
    v.onTarget = Math.abs(wrap(ty - v.turret)) + Math.abs(tp - v.gun) < 0.006;
  }
  v.cool -= dt; v.mgCool -= dt; // the cannon keeps reloading while the machine gun is in use
  if (v.weapon === "mg") { if (i.fire && v.mgCool <= 0 && !v.repairing) fireTankMg(w, v); }
  else if (i.fire && v.cool <= 0 && v.ammo > 0 && !v.repairing) {
    if (v.broken.gun) { if (v.cool < -0.0) { say(w, v.player, "Cannon broken! Hold F to repair, or press 2", false); v.cool = 1; } }
    else {
      const dir = gunDir(v), from = add(v, toWorld(v, V(0, 2.5, 0)));
      w.shells.push({ id: w.nextId++, kind: "shell", ...add(from, dir, 1.7), v: V(dir.x * sp.gun.speed, dir.y * sp.gun.speed, dir.z * sp.gun.speed),
        by: v.player, team: v.team, pen: sp.gun.pen, penLoss: sp.gun.penLoss, extraHit: sp.gun.extraHit, travel: 0, life: 5 });
      v.ammo--; v.reload = v.cool = sp.gun.reload * (1 + 0.3 * (sp.crew - v.crew));
      w.events.push({ type: "cannon", ...add(from, dir, 5), id: v.id });
    }
  }
  if (atHome(v)) {
    v.ammo = sp.gun.ammo; v.mgAmmo = sp.mg.ammo; repair(v, 15 * dt);
    if (v.crew < sp.crew && (v.heal = (v.heal || 0) + dt) > 6) { v.crew++; v.heal = 0; }
  }
}
// The stats of the weapon a tank is using now.
const tankGun = v => v.weapon === "mg" ? v.spec.mg : v.spec.gun;
// The machine gun sits beside the cannon and turns with it. It still works when the cannon is broken.
function fireTankMg(w, v) {
  const mg = v.spec.mg;
  if (v.mgAmmo <= 0) { say(w, v.player, "Out of bullets. Return to base for more", false); v.mgCool = 1; return; }
  const dir = gunDir(v), side = toWorld(v, V(Math.cos(v.turret), 0, -Math.sin(v.turret)));
  const from = add(add(v, toWorld(v, V(0, 2.6, 0))), side, -0.42);
  const aim = norm(V(dir.x + rand(-mg.spread, mg.spread), dir.y + rand(-mg.spread, mg.spread), dir.z + rand(-mg.spread, mg.spread)));
  fireBullet(w, v.player, v.team, add(from, dir, 1.7), aim, mg.speed, mg);
  v.mgAmmo--; v.mgCool = nextShot(v.spec, v.mgCool, mg.delay);
  w.events.push({ type: "mg", ...add(from, dir, 3), id: v.id, flash: true });
}
const gunDir = v => toWorld(v, V(Math.sin(v.turret) * Math.cos(v.gun), Math.sin(v.gun), Math.cos(v.turret) * Math.cos(v.gun)));

// ---------------- Ships ----------------
const turretYaw = (rear, yaw) => rear ? Math.sign(yaw || 1) * Math.max(0.75, Math.abs(yaw)) : clamp(yaw, -2.4, 2.4); // they can't fire through their own ship
// The angle to raise a gun so a shell lands on a spot far away (d) and higher or lower (y).
function lob(d, y, speed) { const s = speed * speed, q = s * s - G * (G * d * d + 2 * y * s); return q < 0 ? Math.PI / 4 : Math.atan((s - Math.sqrt(q)) / (G * Math.max(1, d))); }
function stepShip(w, v, dt) {
  if (v.spec.carrier) return stepCarrier(w, v, dt);
  const sp = v.spec, g = sp.gun, i = v.player.input; if (sp.sub) stepDive(w, v, dt);
  const goal = i.throttle > 0 ? (hidden(v) ? sp.under : sp.speed) * i.throttle : sp.reverse * i.throttle;
  v.speed = toward(v.speed, goal * (v.parts.hull < 30 ? 0.6 : 1), sp.accel * dt);
  v.yaw = wrap(v.yaw - clamp(i.steer, -1, 1) * sp.turn * clamp(v.speed / 6, -1, 1) * dt);
  v.x += Math.sin(v.yaw) * v.speed * dt; v.z += Math.cos(v.yaw) * v.speed * dt; v.y = map.sea - (v.deep ? sp.deep * v.deep : 0);
  if (!hidden(v)) for (const o of w.vehicles) if (o !== v && o.kind === "ship" && !o.dead && !hidden(o)) for (const end of sp.keel ? [-1, 0, 1] : [0]) { // keep clear of the whole length of other ships
    const at = add(v, v.Z, end * sp.keel), q = add(o, o.Z, clamp(dot(sub(at, o), o.Z), -o.spec.keel, o.spec.keel)), d = flat(q, at), room = sp.wide + o.spec.wide;
    if (d > 0 && d < room) { v.x += (at.x - q.x) / d * (room - d) * 0.5; v.z += (at.z - q.z) / d * (room - d) * 0.5; }
  }
  for (const o of map.plan.islets || []) for (const end of [-0.9, 0, 0.9]) { const at = add(v, v.Z, end * sp.long), d = flat(o, at), room = o.r + sp.beam; if (d < room && d > 0) { v.x += (at.x - o.x) / d * (room - d); v.z += (at.z - o.z) / d * (room - d); v.speed *= 1 - 0.6 * dt; } } // islands
  const x = clamp(v.x, ...map.sailing), z = clamp(v.z, -640, 640); v.edge = x !== v.x || z !== v.z; if (v.edge) v.speed *= 1 - dt; v.x = x; v.z = z; // stay in deep water
  axes(v);
  if (atHome(v)) v.parts.hull = Math.min(100, v.parts.hull + 2 * dt);
  v.ready = 0;
  if (sp.sub) return stepTubes(w, v, dt);
  if (sp.charges) stepCharges(w, v, dt);
  for (const [n, { y, z, rear }] of sp.turrets.entries()) {
    v.cools[n] = Math.max(0, v.cools[n] - dt);
    if (!i.aim) continue;
    const from = add(v, toWorld(v, V(0, y, z))), to = sub(i.aim, from), want = wrap(Math.atan2(to.x, to.z) - v.yaw), yaw = turretYaw(rear, want), turn = sp.turretTurn * dt;
    // The rear turret swings around the back, and the front one around the front.
    const a = rear ? wrap(v.turrets[n] + Math.PI) : v.turrets[n], b = rear ? wrap(yaw + Math.PI) : yaw;
    v.turrets[n] = wrap(a + clamp(b - a, -turn, turn) + (rear ? Math.PI : 0));
    const aimed = Math.abs(wrap(want - v.turrets[n])) < 0.03; if (aimed) v.ready++;
    if (n === 0 || aimed) v.up = lob(Math.hypot(to.x, to.z), to.y, g.speed);
    if (!i.fire || !aimed || v.cools[n] > 0) continue;
    v.cools[n] = g.reload;
    const far = Math.hypot(to.x, to.z), miss = 2 + far * g.miss;
    for (const side of g.guns) {
      const spot = add(i.aim, V(rand(-miss, miss), 0, rand(-miss, miss))), t = sub(spot, from), d = Math.hypot(t.x, t.z), first = lob(d, t.y, g.speed);
      const up = lob(d - g.barrel * Math.cos(first), t.y - g.barrel * Math.sin(first), g.speed), c = Math.cos(up) / d; // aimed from the end of the barrel
      const dir = V(t.x * c, Math.sin(up), t.z * c), start = add(add(from, dir, g.barrel), V(dir.z, 0, -dir.x), side);
      w.shells.push({ id: w.nextId++, kind: "shell", big: true, ...start, v: V(dir.x * g.speed, dir.y * g.speed, dir.z * g.speed), by: v.player, team: v.team, pen: g.pen, penLoss: g.penLoss, ship: g.ship, blast: g.blast, boom: g.boom,
        travel: 0, life: 20, spot, warn: w.time + d / (g.speed * Math.cos(up)) - 1.9 });
      if (side === g.guns[g.guns.length - 1]) w.events.push({ type: "cannon", big: true, boom: g.boom, ...start, id: v.id, turret: n });
    }
  }
}

// ---------------- Grenades and smoke ----------------
// Throws at the spot under the crosshair, or as far as possible in that direction
function stepThrow(w, v, dt) {
  const i = v.player.input, c = CFG.grenade; v.throwWait = Math.max(0, v.throwWait - dt);
  for (const [key, left, held] of [["grenade", "grenades", "nadeKey"], ["smoke", "smokes", "smokeKey"]]) {
    const go = i[key] && !v[held]; v[held] = i[key]; if (!go || v.throwWait > 0 || v.chute === "fall") continue;
    if (v[left] <= 0) { say(w, v.player, `No ${key === "smoke" ? "smoke grenades" : "grenades"} left. Stand still at a camp or base to get more`, false); continue; }
    const from = add(add(v, V(0, 1.6, 0)), v.X, -0.3), to = i.aim ? sub(i.aim, from) : V(v.Z.x * 60, 0, v.Z.z * 60), d = Math.hypot(to.x, to.z) || 1, up = clamp(Math.atan2(to.y, d) + 0.35, 0.65, 1.3), low = d * Math.tan(up) - to.y;
    const speed = Math.min(c.speed, low > 0 ? Math.sqrt(G * d * d / (2 * Math.cos(up) ** 2 * low)) : c.speed), k = Math.cos(up) * speed / d;
    v[left]--; v.throwWait = c.wait;
    w.shells.push({ id: w.nextId++, kind: key, ...from, v: V(to.x * k + (v.vx || 0) * 0.3, Math.sin(up) * speed, to.z * k + (v.vz || 0) * 0.3), drop: 1, by: v.player, team: v.team, pen: 0, penLoss: 0, travel: 0, life: 20, fuse: CFG[key].fuse });
    w.events.push({ type: "throw", ...from, id: v.id });
  }
}
function stepGrenade(w, s, dt) {
  if (s.drop) {
    s.v.y -= G * dt; const d = V(s.v.x * dt, s.v.y * dt, s.v.z * dt); let hit = sceneryHit(s, d), t = hit ? hit.t : 1, body = null;
    if (hit && hit.water) { s.life = 0; w.events.push({ type: "splash", x: s.x, y: map.sea, z: s.z, size: 0.4 }); return; }
    if (s.fuse < CFG[s.kind].fuse - 0.15) for (const v of w.vehicles) { if (v.dead || v.kind === "soldier" || dist(v, s) > len(d) + reach(v)) continue; const h = vehicleHit(v, s, d); if (h && h.t <= t) { t = h.t; body = v; } }
    Object.assign(s, add(s, d, Math.max(0, t - 0.05)));
    if (hit || body) s.landed = true;
    if (body) s.v = V(s.v.x * -0.12, Math.abs(s.v.y) * 0.1, s.v.z * -0.12);
    else if (hit && hit.house) { const h = hit.house, side = Math.abs(s.x - h.x) - h.w > Math.abs(s.z - h.z) - h.d, top = s.y > h.y + h.h - 0.3; s.v = top ? V(s.v.x * 0.5, Math.abs(s.v.y) * 0.3, s.v.z * 0.5) : V(s.v.x * (side ? -0.35 : 0.7), s.v.y * 0.7, s.v.z * (side ? 0.7 : -0.35)); }
    else if (hit) { const n = hit.rock ? norm(sub(s, hit.rock)) : groundNormal(s.x, s.z), into = dot(s.v, n); s.v = add(V(s.v.x * 0.4, s.v.y * 0.6, s.v.z * 0.4), n, Math.max(0, -into * 0.95)); }
    const low = height(s.x, s.z) + 0.12; if (s.y < low) s.y = low;
    if (hit && len(s.v) < 1.2) { s.v = V(0, 0, 0); s.drop = 0; }
  }
  if (s.kind === "grenade") for (const v of w.vehicles) if (v.kind === "soldier" && !v.player.bot && v.team !== s.team && !(s.told && s.told.has(v.id)) && dist(v, s) < 9) { (s.told = s.told || new Set()).add(v.id); say(w, v.player, "Grenade! Run!", false); }
  if ((s.fuse -= dt) > 0 || (s.kind === "smoke" && !s.landed)) return; // smoke waits until it has landed
  s.life = 0; const at = V(s.x, s.y + 0.3, s.z), c = CFG.grenade;
  if (s.kind === "smoke") { w.smokes.push({ id: s.id, x: s.x, y: s.y + 2, z: s.z, born: w.time, r: 0 }); w.events.push({ type: "smoke", ...at }); return; }
  w.events.push({ type: "blast", ...at, size: 1.5 }); splash(w, at, c.blast, s.by, s.team);
  for (const v of w.vehicles) {
    if (v.dead || v.team === s.team || (v.kind !== "tank" && !(v.kind === "plane" && v.ground))) continue;
    const l = toLocal(v, sub(at, v)), d = Math.hypot(Math.max(0, Math.abs(l.x) - 1.7), Math.max(0, l.y - 2.4), Math.max(0, Math.abs(l.z) - 3.2)); if (d > c.near) continue;
    feelHit(w, v, { v: sub(v, at), by: s.by }, true); v.hitBy = s.by; v.hitTime = w.time;
    if (v.kind === "plane") { hurtPart(w, v, "wings", 70, s.by); hurtPart(w, v, "engine", 60, s.by); if (v.broken.wings) destroy(w, v, s.by); continue; }
    hurtPart(w, v, "tracks", d < c.close ? 80 : 45, s.by); if (d >= c.close) continue;
    say(w, s.by, "Grenade right on the tank!", true); hurtPart(w, v, "engine", 45, s.by); loseCrew(w, v, Math.min(2, Math.max(1, v.crew - 2)), s.by); // a healthy tank always survives the first one
  }
  const box = w.nests.find(n => n.type === "pillbox" && !n.dead && dist(at, n) < n.h.w + 2.5); hitNests(w, s, at, box ? box.h : null);
}
// ---------------- Drones ----------------
// F sends one up. The soldier stands still and flies it: it goes where they look, and blows up when it rams something, or on a click.
const canFly = v => !v.nest && !v.boat && !v.chute;
function launchDrone(w, v) {
  const c = CFG.drone, i = v.player.input, go = i.drone && !v.droneKey; v.droneKey = i.drone;
  if (!go || !canFly(v)) return;
  if (v.droneWait > 0) return say(w, v.player, `Drone ready in ${Math.ceil(v.droneWait)}`, false);
  const up = add(v, V(0, 2.4, 0)), out = V(Math.sin(v.yaw) * 1.2, 0, Math.cos(v.yaw) * 1.2), at = sceneryHit(up, out) ? up : add(up, out);
  v.drone = { id: w.nextId++, ...at, v: V(0, 4, 0), yaw: v.yaw, pitch: 0, left: c.battery, team: v.team, owner: v, warned: new Set() }; w.drones.push(v.drone);
  w.events.push({ type: "throw", ...at, id: v.id }); say(w, v.player, "Ram it into something! Left click blows it up", true);
}
// Gone, with a bang or just broken
function endDrone(w, d, bang, hit = null, scene = null) {
  if (d.gone) return; const v = d.owner, by = v.player, c = CFG.drone, at = V(d.x, d.y, d.z);
  d.gone = true; w.drones = w.drones.filter(o => o !== d); v.drone = null; v.droneWait = c.wait; v.calm = 0.5; // calm: the keys that flew it don't make the soldier run or shoot right away
  if (scene && scene.water) { w.events.push({ type: "splash", ...at, size: 1 }); return; }
  w.events.push({ type: "blast", ...at, size: bang ? 2 : 0.6 }); if (!bang) return;
  splash(w, at, c.blast, by, d.team, hit); shake(w, at, c.near, by, d.team, hit);
  if (hit) {
    feelHit(w, hit, { v: d.v, by }, true); hit.hitBy = by; hit.hitTime = w.time; by.score += 20;
    if (hit.kind === "plane") blowPlane(w, hit, by, "Drone hit!");
    else if (hit.kind === "soldier") hurtSoldier(w, hit, 200, by);
    else { say(w, by, "Drone hit!", true); if (hit.kind === "ship") hurtShip(w, hit, c.ship, by); else { hurtPart(w, hit, "engine", c.engine, by); hurtPart(w, hit, "tracks", c.tracks, by); loseCrew(w, hit, c.crew, by); } }
  } else if (scene && scene.house) hitHouse(w, scene.house, by, at);
  hitNests(w, { team: d.team, by }, at, !hit && scene && scene.house);
}
function stepDrone(w, d, i, dt) {
  const c = CFG.drone, v = d.owner, dir = i.aimDir || V(Math.sin(d.yaw), 0, Math.cos(d.yaw)), top = c.speed * (v.player.bot ? c.botSpeed : 1);
  d.yaw = Math.atan2(dir.x, dir.z); d.pitch = Math.asin(clamp(dir.y, -1, 1)); d.left -= dt;
  let go = add(V(dir.x * i.throttle * top, dir.y * i.throttle * top, dir.z * i.throttle * top), V(-Math.cos(d.yaw), 0, Math.sin(d.yaw)), i.steer * top * 0.7); go.y += (i.dodge ? c.lift : 0) - (i.boost ? c.lift : 0);
  const far = dist(d, v); if (far > c.range) { const home = norm(sub(v, d)); if (dot(go, home) < 6) go = V(home.x * 10, home.y * 10, home.z * 10); } // too far away to control: it turns back
  const off = sub(go, d.v), L = len(off); d.v = add(d.v, off, L > 1e-6 ? Math.min(1, c.push * dt / L) : 0);
  if (i.fire && !d.trigger && d.left < c.battery - 0.4) return endDrone(w, d, true); d.trigger = i.fire && (d.trigger || d.left >= c.battery - 0.4); // a click that was held since before the launch doesn't count
  const low = height(d.x, d.z) + 0.5; if (len(d.v) < 12.5 && d.y + d.v.y * dt < low && low > map.sea) { d.v.y = Math.max(0, d.v.y); d.y = Math.max(d.y, low); } // a soft touch on the ground is fine
  const step = V(d.v.x * dt, d.v.y * dt, d.v.z * dt), scene = sceneryHit(d, step); let t = scene ? scene.t : 1, hit = null;
  for (const e of w.vehicles) {
    if (e.dead || e.team === d.team || hidden(e) || dist(e, d) > len(step) + reach(e) + 1) continue;
    const h = vehicleHit(e, d, step), near = e.kind === "soldier" && dist(middle(e), d) < 1.1; if (near || (h && h.t <= t)) { t = near ? 0 : h.t; hit = e; }
  }
  Object.assign(d, add(d, step, t));
  if (hit || scene) return endDrone(w, d, true, hit, hit ? null : scene);
  if (d.left <= 0) { say(w, v.player, "The battery is empty", false); return endDrone(w, d, true); }
  for (const e of w.vehicles) if (!e.player.bot && e.team !== d.team && !d.warned.has(e.id) && dist(e, d) < 60) { d.warned.add(e.id); say(w, e.player, "Enemy drone! Shoot it or hide!", false); }
}
// Bullets and shells can knock an enemy drone out of the air
function hitDrone(w, s, d, t) {
  for (const o of w.drones) if (o.team !== s.team) {
    const to = sub(o, s), k = clamp(dot(to, d) / Math.max(1e-6, dot(d, d)), 0, t); if (dist(add(s, d, k), o) > 0.75) continue;
    say(w, s.by, "Drone shot down!", true); if (s.by) s.by.score += 10; say(w, o.owner.player, "Your drone was shot down", false); endDrone(w, o, false); return true;
  }
  return false;
}
// Bots send drones after tanks, and now and then after soldiers. They fly over things, then dive.
function botDrone(w, p, v, dt) {
  const b = p.brain, i = p.input, still = () => Object.assign(i, emptyInput(), { weapon: i.weapon });
  if (!v.drone) {
    i.drone = false;
    if (b.prey) { b.prey = null; still(); return true; } // it is over
    if (v.droneWait > 0 || w.time < w.botDrone[v.team] || v.air || !canFly(v) || (b.target && !b.target.dead)) return false;
    if ((b.droneLook = (b.droneLook ?? rand(1, 4)) - dt) > 0) return false; b.droneLook = 2;
    const over = add(v, V(0, 16, 0)), e = pick(w.vehicles.filter(e => e.team !== v.team && !resting(e) && w.time - e.born > 8 && dist(e, v) > 45 && dist(e, v) < 240 && (e.kind === "tank" || (e.kind === "soldier" && Math.random() < 0.15)) && canSee(over, middle(e))));
    if (!e) return false;
    still(); b.prey = e; const m = 2.6 * p.skill.aim; b.miss = V(rand(-m, m), 0, rand(-m, m)); w.botDrone[v.team] = w.time + CFG.drone.bots * p.skill.react; i.drone = true; i.aimDir = norm(sub(e, v)); return true;
  }
  still(); const d = v.drone;
  if (!b.prey || b.prey.dead) b.prey = w.vehicles.filter(e => e.team !== v.team && !resting(e) && !hidden(e) && (e.kind === "tank" || e.kind === "soldier") && dist(e, v) < 300 && canSee(d, middle(e))).sort((a, c) => flat(a, d) - flat(c, d))[0]; // someone else got it first: take the closest one
  const e = b.prey; if (!e) { i.fire = true; i.aimDir = V(Math.sin(d.yaw), 0, Math.cos(d.yaw)); return true; }
  const far = flat(e, d), aim = add(add(ahead(e, Math.min(2, far / 19)), V(0, middle(e).y - e.y, 0)), b.miss);
  i.throttle = 1; i.aimDir = norm(sub(far > 45 ? V(aim.x, Math.max(aim.y, height(d.x, d.z)) + 15, aim.z) : aim, d));
  if (far > 25 && sceneryHit(d, V(i.aimDir.x * 14, i.aimDir.y * 14, i.aimDir.z * 14))) { i.throttle = 0; i.dodge = true; } // up and over
  return true;
}
// ---------------- Submarines, torpedoes, and depth charges ----------------
// Space dives or comes back up. The air runs out underwater and fills up again on the surface.
function stepDive(w, v, dt) {
  const sp = v.spec, i = v.player.input;
  if (i.dodge && !v.dodgeKey) {
    if (!v.diving && v.oxygen < 8) say(w, v.player, "Not enough air to dive yet", false);
    else { v.diving = !v.diving; w.events.push({ type: "dive", x: v.x, y: map.sea, z: v.z, id: v.id }); say(w, v.player, v.diving ? "Diving! Hold still in here and nobody can see you" : "Going up", true); }
  }
  v.dodgeKey = i.dodge; const before = v.oxygen;
  v.deep = toward(v.deep, v.diving ? 1 : 0, dt / sp.dive);
  if (hidden(v)) v.oxygen = Math.max(0, v.oxygen - dt); else if (!v.diving) v.oxygen = Math.min(sp.air, v.oxygen + dt * sp.air / sp.refill);
  if (before > 10 && v.oxygen <= 10 && v.diving) say(w, v.player, "Only 10 seconds of air left!", false);
  if (v.oxygen <= 0 && v.diving) { v.diving = false; say(w, v.player, "Out of air! Going up", false); }
  v.scope = hidden(v) && i.scope; // the periscope is up
}
// Where to aim so something this fast meets a moving ship
function intercept(from, e, speed) {
  const x = e.x - from.x, z = e.z - from.z, a = e.Z.x * e.speed, c = e.Z.z * e.speed, A = a * a + c * c - speed * speed, B = x * a + z * c, C = x * x + z * z, q = B * B - A * C;
  const t = Math.abs(A) < 1e-6 || q < 0 ? Math.sqrt(C) / speed : Math.max(0, (-B - Math.sqrt(q)) / A); return V(e.x + a * t, map.sea, e.z + c * t);
}
function stepTubes(w, v, dt) {
  const sp = v.spec, g = sp.gun, i = v.player.input;
  for (const n in v.cools) v.cools[n] = Math.max(0, v.cools[n] - dt);
  v.ready = v.cools.filter(c => c <= 0).length; v.bombWait = Math.max(0, (v.bombWait || 0) - dt);
  if (!i.fire || !i.aim || v.bombWait > 0) return;
  const off = wrap(Math.atan2(i.aim.x - v.x, i.aim.z - v.z) - v.yaw), tube = v.cools.findIndex(c => c <= 0);
  if (tube < 0 || Math.abs(off) > sp.arc) { v.bombWait = 1; return say(w, v.player, tube < 0 ? "Loading torpedoes" : "Turn the front of the submarine toward it", false); }
  const start = add(v, v.Z, sp.long + 2), a = Math.atan2(i.aim.x - start.x, i.aim.z - start.z), dir = Math.abs(wrap(a - v.yaw)) < 1.4 ? V(Math.sin(a), 0, Math.cos(a)) : v.Z;
  v.cools[tube] = g.reload; v.bombWait = g.delay;
  w.shells.push({ id: w.nextId++, kind: "torpedo", big: true, boom: g.boom, from: V(v.x, 0, v.z), x: start.x, y: map.sea - 0.5, z: start.z, v: V(dir.x * g.speed, 0, dir.z * g.speed), drop: 0, by: v.player, team: v.team, pen: 0, penLoss: 0, ship: g.ship, blast: 0, travel: 0, life: g.range / g.speed });
  w.events.push({ type: "torpedo", x: start.x, y: map.sea, z: start.z, id: v.id });
}
// Torpedoes run straight, just under the surface. They go under nothing: any enemy ship in the way is hit.
function stepTorpedo(w, s, dt) {
  const d = V(s.v.x * dt, 0, s.v.z * dt), from = V(s.x, map.sea + 0.3, s.z); let t = 1, target = null, hit = null;
  for (const v of w.vehicles) {
    if (v.dead || v.kind !== "ship" || v.team === s.team || hidden(v) || flat(v, s) > reach(v) + 3) { continue; }
    const h = vehicleHit(v, from, d); if (h && h.t <= t) { t = h.t; target = v; hit = h; }
  }
  s.x += d.x * t; s.z += d.z * t; s.travel += len(d) * t; s.life -= dt; const at = V(s.x, map.sea + 0.5, s.z);
  if (target) { s.life = 0; w.hunt[target.team] = { x: s.from.x, z: s.from.z, until: w.time + 40 }; w.events.push({ type: "splash", ...at, size: 3 }); return strike(w, s, target, hit, at); }
  if (height(s.x, s.z) > map.sea - 1) { s.life = 0; w.events.push({ type: "blast", ...at, size: 2 }, { type: "splash", ...at, size: 2.5 }); }
  s.warned = s.warned || new Set(); // each ship in its way hears about it once
  for (const v of w.vehicles) if (v.kind === "ship" && !v.player.bot && v.team !== s.team && !s.warned.has(v.id) && !hidden(v) && flat(v, s) < 260 && dot(norm(sub(V(v.x, 0, v.z), V(s.x, 0, s.z))), norm(s.v)) > 0.94) { s.warned.add(v.id); say(w, v.player, "Torpedo coming! Turn away!", false); }
}
// Destroyers throw three depth charges at once: one behind, and one to each side.
function stepCharges(w, v, dt) {
  const c = v.spec.charges, i = v.player.input; v.bombWait = Math.max(0, (v.bombWait || 0) - dt);
  if (i.dodge && !v.dodgeKey && v.bombWait <= 0) {
    v.bombWait = c.wait; const stern = add(v, v.Z, -v.spec.long * 0.8);
    for (const [side, back, up] of [[0, -5, 3], [-11, 1, 8], [11, 1, 8]]) {
      const go = add(V(v.X.x * side, up, v.X.z * side), v.Z, back + v.speed * 0.6);
      w.shells.push({ id: w.nextId++, kind: "charge", big: true, boom: 1, x: stern.x, y: map.sea + 4, z: stern.z, v: go, drop: 1, by: v.player, team: v.team, pen: 0, penLoss: 0, ship: c.ship, blast: c.blast, fuse: c.fuse * rand(0.9, 1.15), travel: 0, life: 20 });
    }
    w.events.push({ type: "charges", x: stern.x, y: map.sea + 4, z: stern.z });
  }
  v.dodgeKey = i.dodge;
}
function stepCharge(w, s, dt) {
  if (s.drop) s.v.y -= G * dt;
  s.x += s.v.x * dt; s.y += s.v.y * dt; s.z += s.v.z * dt;
  if (s.drop) { if (s.y <= map.sea) { s.drop = 0; s.v = V(0, -5, 0); w.events.push({ type: "splash", x: s.x, y: map.sea, z: s.z, size: 0.8 }); } return; }
  if ((s.fuse -= dt) > 0) return;
  s.life = 0; w.events.push({ type: "depth", x: s.x, y: map.sea, z: s.z });
  for (const v of w.vehicles) if (v.spec.sub && !v.dead && v.team !== s.team) {
    const near = add(v, v.Z, clamp(dot(sub(s, v), v.Z), -v.spec.long, v.spec.long)), d = flat(near, s); if (d > s.blast) continue;
    feelHit(w, v, { v: sub(v, s), by: s.by }, true); v.hitBy = s.by; v.hitTime = w.time; s.by.score += 10; say(w, s.by, "Depth charge hit!", true); say(w, v.player, "Depth charges! Get away from that Destroyer!", false);
    hurtShip(w, v, s.ship * (1 - 0.75 * d / s.blast), s.by);
  }
}
// ---------------- Soldiers ----------------
// ---------------- Pillboxes and anti-air guns ----------------
// Each one is also a box in "houses", so it blocks shells, tanks, and views while it stands.
function newNests(w) {
  return houses.filter(h => CFG.nests[h.k]).map(h => {
    const y = height(h.x, h.z), q = w.points.reduce((a, b) => flat(a, h) < flat(b, h) ? a : b);
    return { id: "n" + h.n, h, type: h.k, spec: CFG.nests[h.k], x: h.x, y, z: h.z, point: q, yaw: h.z > 0 ? Math.PI : 0, pitch: 0, user: null, dead: false, back: 0, cool: 0, belt: CFG.nests[h.k].belt, reload: 0, target: null, look: rand(0, 0.5), react: 0 };
  });
}
const nestDir = n => V(Math.sin(n.yaw) * Math.cos(n.pitch), Math.sin(n.pitch), Math.cos(n.yaw) * Math.cos(n.pitch));
const nestPivot = n => V(n.x, n.y + (n.type === "pillbox" ? 1.85 : 2), n.z);
// Where the bullets come out: just outside the walls of a pillbox
function nestMuzzle(n, dir) {
  if (n.type === "flak88") return add(nestPivot(n), dir, 4);
  if (n.type === "howitzer") return add(nestPivot(n), dir, 4.4);
  if (n.type === "aagun") return add(nestPivot(n), dir, 2.3);
  const side = Math.max(Math.abs(dir.x), Math.abs(dir.z)) || 1; return add(nestPivot(n), dir, n.h.w / side + 0.5);
}
// The gun a soldier is standing next to, if any
const nestNear = (w, v) => w.nests.filter(n => !n.dead && flat(n, v) < n.h.w + 2.6).sort((a, b) => flat(a, v) - flat(b, v))[0] || null;
function useNest(w, v, n) {
  const p = v.player;
  if (n.dead) return false;
  if (n.point.owner !== v.team) { say(w, p, `Capture point ${n.point.name} to use this ${n.spec.name.toLowerCase()}`, false); return false; }
  if (n.user) { if (!n.user.player.bot || p.bot) return false; leaveNest(w, n.user); } // bots make room for you
  n.user = v; v.nest = n; n.target = null; v.vx = v.vz = v.vy = v.speed = 0; v.air = false; v.running = false;
  say(w, p, n.type === "howitzer" ? "Aim at the ground and fire! Press E to leave" : n.type === "flak88" ? "Lead planes with the orange ring. Press E to leave" : n.type === "aagun" ? "Shoot down planes! Press E to get off" : "Hold the line! Press E to get out", true);
  return true;
}
function leaveNest(w, v) {
  const n = v.nest; v.nest = null; if (!n) return; n.user = null;
  for (let k = 0; k < 8; k++) { // get out at the back, or wherever there is room
    const a = n.yaw + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.79, r = n.h.w * 1.42 + 0.9, x = n.x + Math.sin(a) * r, z = n.z + Math.cos(a) * r;
    if (k < 7 && (housesNear({ x, z }).some(h => Math.abs(x - h.x) < h.w + 0.6 && Math.abs(z - h.z) < h.d + 0.6) || rocks.some(o => Math.hypot(x - o.x, z - o.z) < o.r + 0.6))) continue;
    v.x = x; v.z = z; break;
  }
  v.y = height(v.x, v.z); axes(v);
}
// A soldier using a gun can only look, shoot, and get off.
function stepGunner(w, v, dt) {
  const n = v.nest, i = v.player.input, sp = v.spec, back = n.type === "pillbox" ? 0 : 0.95;
  if (w.time - v.hurtTime > sp.healWait) { v.parts.health = Math.min(sp.health, v.parts.health + sp.heal * dt); if (v.parts.health >= sp.health) v.helpers = null; }
  if ((i.flares && !v.useKey) || n.point.owner !== v.team) { v.useKey = i.flares; if (n.point.owner !== v.team) say(w, v.player, `Your team lost point ${n.point.name}`, false); return leaveNest(w, v); }
  v.useKey = i.flares;
  v.x = n.x - Math.sin(n.yaw) * back; v.z = n.z - Math.cos(n.yaw) * back; v.y = n.y + (back ? 0.35 : 0); v.yaw = n.yaw; v.pitch = n.pitch; v.speed = 0; v.weapon = "rifle"; axes(v);
}
// Solve the lower ballistic arc, accounting for the barrel extending past the pivot.
function howitzerAim(n, at) {
  const to = sub(at, nestPivot(n)), range = Math.hypot(to.x, to.z), speed = n.spec.speed;
  if (range < 10) return null;
  let pitch = Math.atan2(to.y, range), time;
  for (let pass = 0; pass < 6; pass++) {
    time = (range / Math.cos(pitch) - 4.4) / speed;
    pitch = Math.atan2(to.y + G * time * time / 2, range);
  }
  if (pitch < n.spec.low || pitch > n.spec.high || Math.abs(range * Math.tan(pitch) - to.y - G * ((range / Math.cos(pitch) - 4.4) / speed) ** 2 / 2) > 1) return null;
  return { dir: V(to.x / range * Math.cos(pitch), Math.sin(pitch), to.z / range * Math.cos(pitch)), time };
}
function stepNests(w, dt) {
  for (const n of w.nests) {
    const sp = n.spec, u = n.user;
    if (n.dead) {
      if (w.time < n.back || w.vehicles.some(v => v.kind !== "plane" && flat(v, n) < (v.kind === "tank" ? 8 : 5))) continue; // wait until nobody is in the way
      n.dead = false; n.h.hits = 0; n.belt = sp.belt; n.reload = 0; houses.push(n.h); sortHouses(); continue;
    }
    if (u && (u.dead || u.nest !== n || u.player.vehicle !== u)) { n.user = null; continue; }
    const team = n.point.owner, pivot = nestPivot(n); let want = null, fire = false, gun = sp;
    n.cool -= dt;
    if (n.reload > 0) { if ((n.reload -= dt) <= 0) n.belt = sp.belt; }
    if (u) {
      const i = u.player.input, to = i.aim ? sub(i.aim, pivot) : null, d = to ? len(to) : 0;
      want = d > 6 ? norm(add(norm(to), V(0, G * d / (2 * sp.speed ** 2), 0))) : i.aimDir; fire = i.fire;
      if (n.type === "flak88") {
        want = i.aimDir;
        fire = fire && want && dot(nestDir(n), want) > 0.999;
      }
      if (n.type === "howitzer") {
        const solution = i.aim && howitzerAim(n, i.aim);
        want = solution?.dir || i.aimDir;
        fire = fire && solution && dot(nestDir(n), want) > 0.99998;
      }
      if (i.reload && n.belt < sp.belt && n.reload <= 0) n.reload = sp.reload;
    } else if (n.type === "pillbox" && team >= 0) { // nobody inside: the gun looks for soldiers by itself
      gun = { ...sp, ...sp.auto, auto: true };
      if ((n.look -= dt) <= 0) {
        n.look = 0.5; const old = n.target;
        n.target = w.vehicles.filter(e => e.kind === "soldier" && e.team !== team && !e.nest && w.time - e.born > 3 && dist(e, n) < sp.range).sort((a, b) => dist(a, n) - dist(b, n)).slice(0, 4)
          .find(e => { const m = middle(e), out = nestMuzzle(n, norm(sub(m, pivot))); return canSee(out, m); }) || null;
        if (n.target !== old) { n.react = rand(0.7, 1.4); n.err = null; }
      }
      const e = n.target;
      if (e && !e.dead) {
        const d = dist(e, n); if (!n.err || (n.errTime -= dt) <= 0) { const s = d * gun.miss; n.err = V(rand(-s, s), rand(-s, s) * 0.6, rand(-s, s)); n.errTime = rand(0.3, 0.7); }
        want = norm(sub(add(add(middle(e), V(e.vx, 0, e.vz), d / sp.speed), n.err), pivot));
        if ((n.react -= dt) <= 0) { fire = true; if (n.react < -(n.burst || 1)) { n.react = rand(0.6, 1.3); n.burst = rand(0.5, 1.1); } }
      }
    }
    if (!want) continue;
    const yaw = Math.atan2(want.x, want.z), pitch = clamp(Math.asin(clamp(want.y, -1, 1)), sp.low, sp.high), off = wrap(yaw - n.yaw);
    n.yaw = wrap(n.yaw + clamp(off, -sp.turn * dt, sp.turn * dt)); n.pitch = toward(n.pitch, pitch, sp.turn * dt);
    if (!fire || n.cool > 0 || n.reload > 0 || (gun.auto && Math.abs(off) > 0.1)) continue;
    const m = gun.spread, dir = nestDir(n), from = nestMuzzle(n, dir), side = V(dir.z, 0, -dir.x);
    n.cool = gun.delay; n.flip = -(n.flip || 1); if (--n.belt <= 0) n.reload = sp.reload;
    if (n.type === "flak88") {
      fireBullet(w, u.player, team, from, dir, sp.speed, sp);
      const shell = w.shells[w.shells.length - 1];
      shell.fuse = sp.radius;
      shell.life = sp.range / sp.speed;
      w.events.push({ type: "cannon", ...from, id: u.id });
      continue;
    }
    if (n.type === "howitzer") {
      w.shells.push({ id: w.nextId++, kind: "shell", ...from, v: V(dir.x * sp.speed, dir.y * sp.speed, dir.z * sp.speed),
        by: u.player, team, pen: sp.pen, penLoss: 0.01, ship: sp.ship, blast: sp.blast, travel: 0, life: 20 });
      w.events.push({ type: "cannon", ...from, id: u.id });
      continue;
    }
    fireBullet(w, u ? u.player : null, team, n.type === "aagun" ? add(from, side, 0.3 * n.flip) : from, norm(add(dir, V(rand(-m, m), rand(-m, m), rand(-m, m)))), sp.speed, gun);
    if (!u) w.shells[w.shells.length - 1].how = "was stopped by a pillbox";
    w.events.push({ type: "mg", ...from, id: u ? u.id : 0, flash: true, heavy: true });
  }
}
// Shells, rockets, and bombs damage enemy guns: a direct hit, or one landing right next to it. Big ones count twice.
function hitNests(w, s, at, house) {
  for (const n of w.nests) {
    const d = dist(at, V(n.x, n.y + 1, n.z)); if (n.dead || n.point.owner === s.team) continue;
    if (n.h !== house && d > (s.big || s.bomb ? 7 : n.type === "aagun" ? 3 : 0)) continue;
    n.h.hits += s.big || s.bomb ? 2 : 1; const left = n.spec.hits - n.h.hits;
    if (left > 0) { say(w, s.by, `${n.spec.name} hit! ${left} more to destroy it`, true); continue; }
    n.dead = true; n.back = w.time + n.spec.back; n.target = null; houses.splice(houses.indexOf(n.h), 1); forgetHouse(n.h);
    w.events.push({ type: "collapse", n: n.h.n, x: n.x, y: n.y + 1, z: n.z });
    say(w, s.by, `${n.spec.name} destroyed!`, true); if (s.by) s.by.score += 50;
    const u = n.user; n.user = null; if (u && !u.dead) { u.nest = null; destroy(w, u, s.by, "went down with the gun"); }
  }
}
function stepSoldier(w, v, dt) {
  const p = v.player, real = p.input, busy = !!v.drone || v.calm > 0; if (!v.drone) v.droneWait = Math.max(0, (v.droneWait || 0) - dt); if (!busy) launchDrone(w, v);
  if (v.drone) { v.droneKey = real.drone; stepDrone(w, v.drone, busy ? real : { ...emptyInput(), aimDir: real.aimDir }, dt); }
  v.calm = v.drone ? 0.5 : Math.max(0, (v.calm || 0) - dt);
  if (!busy && !v.drone) return walk(w, v, dt);
  p.input = { ...emptyInput(), weapon: real.weapon, aimDir: V(Math.sin(v.yaw), 0, Math.cos(v.yaw)) }; walk(w, v, dt); p.input = real; // the soldier stands still meanwhile
}
function walk(w, v, dt) {
  if (v.nest) return stepGunner(w, v, dt);
  if (v.player.input.flares && !v.useKey && !v.air && !v.chute) { v.useKey = true; const n = nestNear(w, v); if (n && useNest(w, v, n)) return; }
  v.useKey = v.player.input.flares;
  const sp = v.spec, i = v.player.input, eye = add(v, V(0, 1.5, 0));
  let face = i.aimDir || (i.aim ? norm(sub(i.aim, eye)) : v.Z);
  const yaw = Math.atan2(face.x, face.z), off = wrap(yaw - v.yaw);
  v.yaw = i.aimDir ? yaw : wrap(v.yaw + clamp(off, -7 * dt, 7 * dt)); // bots take a moment to turn
  v.pitch = Math.asin(clamp(face.y, -1, 1));
  if (v.chute) stepChute(w, v, dt);
  else {
  const run = i.boost && i.throttle > 0 && !i.fire, size = Math.max(1, Math.hypot(i.throttle, i.steer)), top = (run ? sp.sprint : sp.walk) / size;
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw), wx = (s * i.throttle - c * i.steer) * top, wz = (c * i.throttle + s * i.steer) * top;
  const grip = Math.min(1, (v.air ? 2 : 11) * dt);
  v.vx += (wx - v.vx) * grip; v.vz += (wz - v.vz) * grip; v.x += v.vx * dt; v.z += v.vz * dt; v.running = run;
  const push = (x, z, need) => { const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz); if (d > 0 && d < need) { v.x += dx / d * (need - d); v.z += dz / d * (need - d); } };
  for (const h of housesNear(v)) {
    const dx = v.x - h.x, dz = v.z - h.z, ox = h.w + 0.5 - Math.abs(dx), oz = h.d + 0.5 - Math.abs(dz);
    if (ox > 0 && oz > 0 && h.k === "hedge") { v.vx *= 1 - 9 * dt; v.vz *= 1 - 9 * dt; continue; } // slow going
    if (ox > 0 && oz > 0) { if (ox < oz) v.x += ox * (Math.sign(dx) || 1); else v.z += oz * (Math.sign(dz) || 1); }
  }
  for (const o of rocks) if (Math.abs(o.x - v.x) < 8 && Math.abs(o.z - v.z) < 8) push(o.x, o.z, o.r + 0.4);
  for (const o of w.vehicles) if (o !== v && !o.dead && Math.abs(o.x - v.x) < 4 && Math.abs(o.z - v.z) < 4 && Math.abs(o.y - v.y) < 3) push(o.x, o.z, o.kind === "soldier" ? 0.9 : 2.6);
  v.x = clamp(v.x, map.west + 5, HALF - 5); v.z = clamp(v.z, -HALF + 5, HALF - 5);
  const floor = height(v.x, v.z);
  if (i.dodge && !v.jumpKey && !v.air) { v.air = true; v.vy = sp.jump; }
  v.jumpKey = i.dodge;
  if (v.air) { v.vy -= G * 1.3 * dt; v.y += v.vy * dt; if (v.y <= floor) { v.air = false; v.y = floor; } } else v.y = floor;
  }
  v.speed = Math.hypot(v.vx, v.vz); axes(v);

  if (w.time - v.hurtTime > sp.healWait) { v.parts.health = Math.min(sp.health, v.parts.health + sp.heal * dt); if (v.parts.health >= sp.health) v.helpers = null; }
  const home = atHome(v) || w.points.some(q => q.owner === v.team && flat(q, v) < q.r);
  if (home && v.rockets < sp.rocket.ammo) { if ((v.refill += dt) > sp.rocket.refill) { v.refill = 0; v.rockets++; say(w, v.player, "Rocket picked up", true); } } else v.refill = 0;

  if (v.grenades < sp.grenades || v.smokes < sp.smokes) { if (!atHome(v)) v.nadeRefill = 0; else if ((v.nadeRefill += dt) > CFG.grenade.refill) { v.nadeRefill = 0; v.grenades = sp.grenades; v.smokes = sp.smokes; say(w, v.player, "You got new grenades", true); } }
  stepThrow(w, v, dt);
  v.weapon = i.weapon === "rocket" && sp.rocket.ammo ? "rocket" : "rifle";
  if (v.chute === "fall") return; // busy falling
  if (!i.fire) v.pulled = false; // single-shot guns need a new click for each shot
  v.cool -= dt; v.rocketCool -= dt;
  if (v.reloading > 0) { if ((v.reloading -= dt) <= 0) v.ammo = sp.gun.clip; }
  else if (v.ammo <= 0 || (i.reload && v.ammo < sp.gun.clip)) v.reloading = sp.gun.reload;
  if (!i.fire || (!i.aimDir && Math.abs(off) > 0.15)) return;
  const gun = v.weapon === "rocket" ? sp.rocket : sp.gun, from = add(add(v, V(0, 1.45, 0)), v.X, -0.25);
  const to = i.aim ? sub(i.aim, from) : null, d = to ? len(to) : 0;
  let dir = to && d > 3 ? norm(to) : face;
  if (d > 3) dir = norm(add(dir, V(0, G * (gun.drop ?? 1) * d / (2 * gun.speed ** 2), 0))); // make up for the drop
  if (v.weapon === "rocket") {
    if (v.rocketCool > 0) return;
    if (v.rockets <= 0) { say(w, v.player, "No rockets left. Get more at a camp or a point your team holds", false); v.rocketCool = 1; return; }
    v.rockets--; v.rocketCool = gun.reload;
    w.shells.push({ id: w.nextId++, kind: "rocket", ...add(from, dir, 0.6), v: V(dir.x * gun.speed, dir.y * gun.speed, dir.z * gun.speed), by: v.player, team: v.team, pen: gun.pen, penLoss: gun.penLoss, drop: gun.drop, blast: gun.blast, travel: 0, life: 4 });
    w.events.push({ type: "rocket", ...add(from, dir, -1), id: v.id });
  } else if (v.cool <= 0 && v.ammo > 0 && v.reloading <= 0 && !(gun.single && v.pulled)) {
    v.cool = nextShot(sp, v.cool, gun.delay); v.ammo--; v.pulled = true;
    const m = gun.spread * (v.speed > 2 || v.air ? gun.moving : 1);
    fireBullet(w, v.player, v.team, add(from, dir, 0.6), norm(add(dir, V(rand(-m, m), rand(-m, m), rand(-m, m)))), gun.speed, gun);
    w.events.push({ type: "mg", ...add(from, dir, 0.9), id: v.id, flash: true, gun: v.type });
  }
}

// Coming in low over the deck, or a little behind it
const behindDeck = (c, v) => { const l = toLocal(c, sub(v, c)); return Math.abs(l.x) < 30 && l.z > -190 && l.z < DECK.z; };
const hitsIsland = (c, v) => { const l = sub(toLocal(c, sub(v, c)), ISLAND[0]), h = ISLAND[1]; return Math.abs(l.x) < h.x + 1.5 && Math.abs(l.y) < h.y + 0.5 && Math.abs(l.z) < h.z + 2; };
function stepPlane(w, v, dt) {
  if (v.spec.fly) return stepTransport(w, v, dt);
  if (v.spec.heli) return stepHeli(w, v, dt);
  const sp = v.spec, i = v.player.input, by = null, push = stepBoost(w, v, dt);
  v.throttle = clamp(v.throttle + i.throttle * 0.8 * dt, 0, 1);
  let aim = i.aimDir || v.Z;
  v.outside = Math.hypot(v.x, v.z) > 1050 && !w.carriers.some(c => c && flat(c, v) < 700); // there is room to turn around behind a carrier
  if (v.outside) aim = norm(V(-v.x, 0, -v.z)); // fly back to the battle
  stepFlares(w, v, dt);
  const wantYaw = Math.atan2(aim.x, aim.z), wantPitch = clamp(Math.asin(clamp(aim.y, -1, 1)), -1.25, 1.25);
  stepLeak(v, dt); stepFire(w, v, dt); if (v.dead) return;
  const power = v.broken.engine ? 0 : fuelPower(v), ty = floor(w, v.x, v.z), ship = sp.bombs ? null : w.carriers[v.team];
  const hov = sp.hover && !v.broken.engine && !v.ground ? clamp((45 - v.speed) / 25, 0, 1) : 0; v.hovering = hov; // 0 is flying, 1 is fully hovering
  const handling = (v.parts.wings < 50 ? 0.65 : 1) * (v.broken.tail ? 0.3 : v.parts.tail < 50 ? 0.7 : 1);
  if (v.ground) {
    if (v.deck) { if (!stepOnDeck(w, v, dt, wantPitch)) return; }
    else {
    v.speed += (v.throttle * power * sp.thrust + push) * dt - 0.0025 * v.speed ** 2 * dt;
    if (v.throttle < 0.05) v.speed = Math.max(0, v.speed - 11 * dt);
    const turn = i.steer ? -i.steer : clamp(wrap(wantYaw - v.yaw) * 2, -1, 1);
    if (v.speed > 0.5) v.yaw = wrap(v.yaw + turn * 0.6 * Math.min(1, v.speed / 8) * dt);
    v.roll = toward(v.roll, 0, 2 * dt); v.pitch = toward(v.pitch, 0, 1.5 * dt);
    v.x += Math.sin(v.yaw) * v.speed * dt; v.z += Math.cos(v.yaw) * v.speed * dt; v.y = height(v.x, v.z) + 1.6;
    if (v.speed > sp.stall + 5 && wantPitch > 0.03) { v.ground = false; v.pitch = 0.08; v.y += 0.3; }
    else if (sp.hover && !v.broken.engine && v.throttle > 0.3 && wantPitch > 0.12) { v.ground = false; v.y += 0.4; v.rise = 3; } // straight up
    else if (sp.hover) { if (!resting(v)) { v.speed = Math.min(v.speed, 10); if (v.speed < 1.2) repair(v, 5 * dt); } } // parked in a field: slow repairs, so it can always leave
    else if (fieldDist(FIELDS[v.team], v.x, v.z) > 30 && fieldDist(FIELDS[1 - v.team], v.x, v.z) > 30) return destroy(w, v, by, "ran off the runway");
    }
    if (atHome(v)) {
      repair(v, 20 * dt);
      if ((v.rearm = (v.rearm || 0) + dt) > 1.5) {
        if (v.missiles < sp.missiles) { v.missiles++; say(w, v.player, "Missile loaded", true); }
        if (v.bombs < (sp.bombs || 0)) { v.bombs++; say(w, v.player, v.bombs === sp.bombs ? "All bombs loaded" : "Bomb loaded", true); }
        v.ammo = sp.gun.ammo; v.rearm = 0;
      }
    }
  } else {
    const grip = Math.max(hov, clamp((v.speed - sp.stall * 0.6) / 25, 0.15, 1)) * handling, yawErr = wrap(wantYaw - v.yaw);
    const wantRoll = clamp(-yawErr * 2.6, -1.25, 1.25);
    v.roll = toward(v.roll, wantRoll, 3.2 * handling * dt);
    v.yaw = wrap(v.yaw - Math.sin(v.roll) * sp.turn * grip * dt * Math.min(1, Math.abs(yawErr) * 6 + 0.1));
    let pitchGoal = wantPitch;
    // Low over a runway the plane settles gently instead of stalling, which makes landing easier.
    const cushion = v.y - ty < 22 && (FIELDS.some(f => fieldDist(f, v.x, v.z) < 12) || (!!ship && behindDeck(ship, v)));
    v.stalling = v.speed < sp.stall && !cushion && !hov;
    if (v.stalling) pitchGoal = -0.5;
    v.pitch = toward(v.pitch, pitchGoal, clamp(Math.abs(pitchGoal - v.pitch) * 3, 0.05, sp.climb) * (v.stalling ? 0.7 : grip) * dt);
    v.speed += (v.throttle * power * sp.thrust + push - sp.thrust / sp.speed ** 2 * v.speed ** 2 - G * Math.sin(v.pitch) * (1 - hov) - (v.throttle < 0.05 ? sp.hover ? sp.hover.brake : 4 : 0)) * dt;
    v.speed = clamp(v.speed, sp.hover && !v.broken.engine ? 0 : 8, sp.boost.top);
    const sink = Math.min(cushion ? 4 : 99, Math.max(0, sp.stall + 4 - v.speed) * 0.5) + (v.parts.wings < 50 ? 1.5 : 0);
    v.vy = Math.sin(v.pitch) * v.speed - sink * (1 - hov);
    if (hov) { // aim up to rise. Hold S once it has slowed down to sink. Otherwise it stays at the same height.
      const go = wantPitch > 0.12 ? Math.min(1, (wantPitch - 0.12) * 3) * sp.hover.rise : i.throttle < 0 && v.throttle < 0.05 && v.speed < 15 ? -sp.hover.sink : 0;
      v.rise = toward(v.rise || 0, go, 9 * dt); v.vy = v.vy * (1 - hov) + v.rise * hov;
    } else v.rise = 0;
    const c = Math.cos(v.pitch) * v.speed;
    v.x += Math.sin(v.yaw) * c * dt; v.z += Math.cos(v.yaw) * c * dt; v.y = Math.min(480, v.y + v.vy * dt);
    const below = deckAt(w, v.x, v.z), top = map.sea + DECK.top;
    if (w.carriers.some(c => c && hitsIsland(c, v))) return destroy(w, v, by, "hit a carrier");
    if (below) {
      if (v.y < top - 2.5) return destroy(w, v, by, "hit a carrier");
      if (v.y < top + 1.6) {
        if (sp.bombs || below.team !== v.team || v.vy < -9 || v.speed > 62 || Math.abs(v.roll) > 0.6) return destroy(w, v, by, "crashed on a carrier");
        Object.assign(v, { ground: true, deck: below, caught: true, launch: false, y: top + 1.6, boosting: false }); w.events.push({ type: "land", cable: true, x: v.x, y: v.y, z: v.z });
      }
    } else if (v.y < ty + 1.6) {
      const runway = FIELDS.some(f => fieldDist(f, v.x, v.z) < 12);
      if (runway && v.vy > -9 && v.speed < 62 && Math.abs(v.roll) < 0.6) {
        v.ground = true; v.y = ty + 1.6; w.events.push({ type: "land", x: v.x, y: v.y, z: v.z });
        if (fieldDist(FIELDS[v.team], v.x, v.z) < 12) say(w, v.player, "Nice landing! Hold S to stop", true);
      } else if (hov && v.vy > -7 && v.speed < 15 && !atSea(v.x, v.z) && groundNormal(v.x, v.z).y > 0.94) {
        Object.assign(v, { ground: true, y: ty + 1.6, hovering: 0, rise: 0 }); w.events.push({ type: "land", x: v.x, y: v.y, z: v.z }); say(w, v.player, "Landed! Hold W and aim up to lift off", true);
      } else return destroy(w, v, by);
    }
  }
  axes(v);
  for (const h of housesNear(v)) if (v.y < h.y + h.h + 3 && Math.abs(v.x - h.x) < h.w + 2 && Math.abs(v.z - h.z) < h.d + 2) return destroy(w, v, by);
  if (sp.bombs) { stepLaunch(w, v, dt, ship); stepBombs(w, v, dt); stepGuard(w, v, dt); stepDodge(w, v, dt); return; }
  v.cool -= dt;
  if (i.fire && v.cool <= 0 && v.ammo > 0) {
    v.cool = nextShot(sp, v.cool, sp.gun.delay); v.ammo--; v.wing = -(v.wing || 1);
    const spread = add(add(v.Z, v.X, rand(-0.006, 0.006)), v.Y, rand(-0.006, 0.006));
    fireBullet(w, v.player, v.team, add(add(v, v.X, v.wing * 2.2), v.Z, 2), spread, v.speed + sp.gun.speed, sp.gun);
    w.events.push({ type: "mg", x: v.x, y: v.y, z: v.z, id: v.id });
  }
  stepDodge(w, v, dt);
  stepLaunch(w, v, dt, ship);
}
// Locks on, and fires a missile when asked
function stepLaunch(w, v, dt, ship) {
  const sp = v.spec, i = v.player.input;
  const radar = !!(sp.bombs || i.reload);
  const missile = radar ? radarMissile : sp.missile;
  if (v.ground) v.radarAmmo = 2;
  v.radarWait = Math.max(0, v.radarWait - dt);
  stepLock(w, v, dt, missile, radar);
  v.missileWait = Math.max(0, v.missileWait - dt);
  const wait = radar ? v.radarWait : v.missileWait;
  if (i.missile && !v.missileKey && !v.ground) {
    if (radar ? !v.radarAmmo : !v.missiles) say(w, v.player, `No missiles left. Land at your airfield${ship ? " or carrier" : ""} for more`, false);
    else if (wait > 0) say(w, v.player, `Next missile ready in ${Math.ceil(wait)}`, false);
    else if (!v.lock || !v.lock.ready) say(w, v.player, "No lock. Hold the cursor over an enemy", false);
    else {
      if (radar) { v.radarAmmo--; v.radarWait = missile.wait; }
      else { v.missiles--; v.missileWait = missile.wait; }
      const speed = v.speed + 30, go = radar || sp.heli ? norm(sub(middle(v.lock.target), v)) : v.Z; // helicopters don't have to point at the enemy
      w.missiles.push({ id: w.nextId++, ...add(v, v.Y, -1.5), v: V(go.x * speed, go.y * speed, go.z * speed), speed,
        by: v.player, team: v.team, target: v.lock.target, radar, spec: missile, life: missile.life });
      w.events.push({ type: "missile", x: v.x, y: v.y, z: v.z });
      v.lock = null; // each missile needs a fresh lock
    }
  }
  v.missileKey = i.missile;
}
// ---------------- Helicopters ----------------
// W, S, A, and D push it forward, back, and to the sides. Space (dodge) goes up and Shift (boost) goes down. Let go, and it stops and hovers.
// The nose turns to where you look, and the gun under it follows the crosshair by itself.
function stepHeli(w, v, dt) {
  const sp = v.spec, h = sp.heli, i = v.player.input, ship = w.carriers[v.team], dead = v.broken.engine;
  stepFlares(w, v, dt); stepLeak(v, dt); stepFire(w, v, dt); if (v.dead) return;
  const aim = i.aimDir || v.Z, wantYaw = Math.atan2(aim.x, aim.z), up = i.dodge && !dead, down = !!i.boost;
  if (v.ground) {
    const c = v.deck;
    if (c) { // the ship carries it along
      if (c.dead) return destroy(w, v, null, "went down with the carrier", true);
      v.x += c.move.x; v.z += c.move.z;
    }
    v.y = floor(w, v.x, v.z) + 1.6; v.vx = v.vy = v.vz = v.speed = 0; v.throttle = toward(v.throttle, 0.15, 0.5 * dt); v.launch = false;
    v.roll = toward(v.roll, 0, 2 * dt); v.pitch = toward(v.pitch, 0, 1.5 * dt);
    if (atHome(v)) {
      repair(v, 20 * dt);
      if ((v.rearm = (v.rearm || 0) + dt) > 1) { if (v.missiles < sp.missiles) { v.missiles++; say(w, v.player, "Missile loaded", true); } v.ammo = sp.gun.ammo; v.rearm = 0; }
    } else repair(v, 5 * dt);
    if (!dead && (up || i.throttle > 0)) { Object.assign(v, { ground: false, deck: null, vy: 3, y: v.y + 0.3 }); }
  } else {
    v.outside = Math.hypot(v.x, v.z) > 1000 && !w.carriers.some(c => c && flat(c, v) < 700);
    const power = dead ? 0 : fuelPower(v), hurt = v.parts.wings < 50 ? 0.7 : 1, spun = v.broken.tail && !sp.coaxial; // a broken tail rotor lets it spin around
    v.throttle = toward(v.throttle, dead ? 0 : up ? 1 : 0.7, 0.8 * dt);
    v.yaw = wrap(v.yaw + (spun ? 1.7 : clamp(wrap(wantYaw - v.yaw) * 3, -sp.turn, sp.turn) * hurt) * dt);
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw), f = clamp(i.throttle, -1, 1), r = clamp(i.steer, -1, 1), top = sp.speed * hurt * (0.5 + 0.5 * power);
    let gx = (s * f * (f < 0 ? h.back : 1) - c * r * h.side) * top, gz = (c * f * (f < 0 ? h.back : 1) + s * r * h.side) * top; // the speed it is trying to reach. Right is -x
    const over = Math.hypot(gx, gz) / top; if (over > 1) { gx /= over; gz /= over; }
    if (v.outside) { const d = Math.hypot(v.x, v.z); gx = -v.x / d * top; gz = -v.z / d * top; }
    if (dead) { gx = v.vx * 0.9; gz = v.vz * 0.9; }
    const dx = gx - v.vx, dz = gz - v.vz, d = Math.hypot(dx, dz), push = Math.min(d, h.push * dt * (d > 12 ? 1 : 0.35 + d / 18)); if (d > 1e-6) { v.vx += dx / d * push; v.vz += dz / d * push; }
    // Close to the ground it settles softly, and it climbs by itself when there is a hill ahead.
    const low = v.y - 1.6 - floor(w, v.x, v.z), far = Math.max(...[0.6, 1.2, 2].map(t => floor(w, v.x + v.vx * t, v.z + v.vz * t))), near = v.y - 1.6 - far;
    let go = dead ? -8 : up ? h.rise * power * hurt : down ? -Math.min(h.sink, 2 + low * 0.7) : 0;
    if (!dead && !down) { if (near < 5) go = Math.max(go, Math.min(h.rise * 1.4, (5 - near) * 2)); } else if (!dead && near < 2 && v.speed > 14) go = Math.max(go, Math.min(h.rise * 1.4, (3 - near) * 3));
    v.vy += clamp(go - v.vy, -h.lift * dt, h.lift * dt); if (v.y > h.ceiling && v.vy > 0) v.vy = 0;
    const was = V(v.x, v.y, v.z); v.x += v.vx * dt; v.z += v.vz * dt; v.y += v.vy * dt; v.speed = Math.hypot(v.vx, v.vz);
    // It leans the way it is pushed
    const along = v.vx * s + v.vz * c, side = v.vz * s - v.vx * c;
    v.pitch = toward(v.pitch, clamp(-along / sp.speed * 0.22 - (gx * s + gz * c - along) * 0.006, -0.38, 0.3), 1.2 * dt); v.roll = toward(v.roll, clamp(side / sp.speed * 0.3 + (gz * s - gx * c - side) * 0.006, -0.42, 0.42), 1.5 * dt);
    const below = deckAt(w, v.x, v.z), sea = map.sea + DECK.top, ty = floor(w, v.x, v.z);
    const bump = () => { if (v.speed > 16) { destroy(w, v, null); return true; } Object.assign(v, was, { vx: -v.vx * 0.5, vz: -v.vz * 0.5 }); return false; }; // a slow bump only pushes it back
    if (w.carriers.some(c => c && hitsIsland(c, v)) && bump()) return;
    if (below && v.y < sea - 2.5) return destroy(w, v, null, "hit a carrier");
    for (const o of housesNear(v)) if (v.y < o.y + o.h + 1.7 && Math.abs(v.x - o.x) < o.w + 2 && Math.abs(v.z - o.z) < o.d + 2) { if (was.y >= o.y + o.h + 1.6) { v.y = o.y + o.h + 1.7; v.vy = Math.max(0, v.vy); } else if (bump()) return; break; }
    if (v.y < ty + 1.6) {
      if (ty + 1.6 - v.y > 4 || v.vy < -10) return destroy(w, v, null); // flew into a cliff
      const flatland = below ? below.team === v.team : !atSea(v.x, v.z) && height(v.x, v.z) > map.sea - 0.5 && groundNormal(v.x, v.z).y > 0.92;
      if (flatland && v.speed < 9 && (down || dead)) {
        Object.assign(v, { ground: true, deck: below || null, y: ty + 1.6, vx: 0, vy: 0, vz: 0, speed: 0 }); w.events.push({ type: "land", x: v.x, y: v.y, z: v.z });
        say(w, v.player, atHome(v) ? "Nice landing! Loading missiles" : "Landed! Repairing slowly. Hold Space to take off", true);
      } else if (dead && (atSea(v.x, v.z) || !flatland)) return destroy(w, v, null);
      else { v.y = ty + 1.6; v.vy = Math.max(0, v.vy); if (dead) { v.vx *= 1 - 2 * dt; v.vz *= 1 - 2 * dt; } }
    }
  }
  axes(v);
  // The gun. It can point anywhere except behind.
  const from = add(add(v, v.Y, -0.95), v.Z, 2.7), want = i.aim ? norm(sub(i.aim, from)) : aim, l = toLocal(v, want), yaw = Math.atan2(l.x, l.z), pitch = Math.asin(clamp(l.y, -1, 1)), reach = Math.abs(yaw) < 1.9;
  v.turret = toward(v.turret, clamp(yaw, -1.9, 1.9), 6 * dt); v.gun = toward(v.gun, clamp(pitch, -1.1, 0.35), 5 * dt); v.cool -= dt;
  if (i.fire && v.cool <= 0 && v.ammo > 0 && reach && !v.ground && Math.abs(v.turret - yaw) < 0.12 && Math.abs(v.gun - pitch) < 0.3) {
    v.cool = nextShot(sp, v.cool, sp.gun.delay); v.ammo--;
    const at = add(from, want, 1.2), s = sp.gun.miss; fireBullet(w, v.player, v.team, at, norm(add(want, V(rand(-s, s), rand(-s, s), rand(-s, s)))), sp.gun.speed, sp.gun);
    w.events.push({ type: "mg", x: v.x, y: v.y, z: v.z, id: v.id });
  }
  stepLaunch(w, v, dt, ship);
}
// Bot helicopters stay low, stop a few hundred meters from an enemy, slide from side to side, and use the gun and missiles.
function botHeli(w, p, v, dt) {
  const b = p.brain, i = p.input, sp = v.spec; Object.assign(i, { throttle: 0, steer: 0, fire: false, missile: false, dodge: false, boost: false, flares: false, aim: null });
  const threat = w.missiles.find(m => m.target === v && dist(m, v) < 170);
  if (threat && b.seen !== threat.id) { b.seen = threat.id; i.flares = !threat.radar && Math.random() < 0.5 * p.skill.dodge; }
  if ((b.reload = (b.reload || 0) + dt) > 35) { b.reload = 0; v.ammo = sp.gun.ammo; if (v.missiles < sp.missiles) v.missiles++; }
  b.missile = (b.missile ?? rand(6, 14)) - dt; b.look = (b.look || 0) - dt;
  const seen = e => canSee(v, add(middle(e), V(0, 1, 0)));
  if (!b.target || b.target.dead || hidden(b.target) || (b.time -= dt) < 0) {
    const foes = w.vehicles.filter(e => e.team !== p.team && !hidden(e) && !resting(e) && !e.spec.fly && w.time - e.born > 6 && !e.chute && flat(e, BASES[e.team]) > 170 && flat(e, FIELDS[e.team]) > 380).map(e => [dist(e, v) * ({ soldier: 1.3, plane: e.spec.heli ? 1 : 3 }[e.kind] || 1) * rand(0.8, 1.25), e]).sort((x, y) => x[0] - y[0]);
    b.target = foes.length ? foes[0][1] : null; b.time = rand(10, 18); b.range = rand(170, 270); b.high = rand(22, 42); b.side = pick([-1, 1]); b.look = 0; b.err = null;
  }
  const e = b.target, goal = e || (w.points.filter(q => q.owner !== p.team).sort((x, y) => flat(x, v) - flat(y, v))[0] || w.points[0]), d = goal ? flat(goal, v) : 0;
  if (goal) i.aimDir = norm(sub(e ? middle(e) : V(goal.x, v.y, goal.z), v));
  if (b.look <= 0) { b.look = 0.4; b.sees = !!e && seen(e); if (Math.random() < 0.06) b.side = -b.side; }
  const facing = goal ? Math.cos(wrap(Math.atan2(goal.x - v.x, goal.z - v.z) - v.yaw)) : 1, stop = e ? b.range : 60;
  i.throttle = facing < 0.3 ? 0 : d > stop + 25 || (e && !b.sees && d > 90) ? 1 : e && d < stop * 0.6 ? -1 : 0;
  i.steer = e && d < stop + 80 ? b.side : 0; if (threat) i.steer = b.side;
  const low = v.y - Math.max(floor(w, v.x, v.z), ...[1.5, 3].map(t => { const q = V(v.x + v.vx * t, 0, v.z + v.vz * t); return Math.max(floor(w, q.x, q.z), ...housesNear(q).map(o => o.y + o.h)); })), wish = (b.high || 30) + (e && !b.sees ? 18 : 0);
  if (v.ground || low < wish - 4) i.dodge = true; else if (low > wish + 8 || (v.fire && low > 8)) i.boost = true;
  if (v.fire && !v.ground) { i.dodge = false; i.boost = true; }
  if (!e || !b.sees || d > 400) return;
  if (!b.err || (b.errTime -= dt) <= 0) { const m = dist(e, v) * (e.kind === "soldier" ? 0.02 : 0.03) * p.skill.aim; b.err = V(rand(-m, m), rand(-m, m) * 0.6, rand(-m, m)); b.errTime = rand(0.4, 0.9); }
  i.aim = add(add(ahead(e, dist(e, v) / sp.gun.speed), V(0, middle(e).y - e.y, 0)), b.err);
  b.burst = (b.burst || 0) - dt; if (b.burst < -1.4) b.burst = rand(0.8, 1.8); i.fire = b.burst > 0 && d < 340 && !(e.kind === "ship" && !e.spec.sub);
  if (b.missile < 0 && v.lock && v.lock.ready && v.lock.target === e) { i.missile = true; b.missile = rand(9, 18) * p.skill.react; }
}
// ---------------- Flares (E) ----------------
// Missiles that are close, but not too close, chase the flares instead. Dropped too early, they burn out before the missile cares.
function stepFlares(w, v, dt) {
  const f = v.spec.flares, i = v.player.input;
  v.flareWait = Math.max(0, v.flareWait - dt);
  if (i.flares && !v.flareKey) {
    if (v.ground) say(w, v.player, "Take off first", false);
    else if (v.flareWait > 0) say(w, v.player, `Flares ready in ${Math.ceil(v.flareWait)}`, false);
    else {
      v.flareWait = f.wait; v.flareTime = f.fresh;
      for (let n = 0; n < f.count; n++) {
        const side = (n % 2 ? 1 : -1) * (13 + n * 2), go = add(add(add(V(0, 0, 0), v.Z, v.speed * (0.92 - n * 0.02)), v.X, side), v.Y, 5 - n * 0.8); // out to both sides, so you can see them
        w.flares.push({ id: w.nextId++, kind: "flare", owner: v.id, ...add(v, v.Y, -1), v: go, Z: V(0, 0, 1), speed: 0, life: f.burn });
      }
      w.events.push({ type: "flares", x: v.x, y: v.y, z: v.z });
    }
  }
  v.flareKey = i.flares;
  if (!(v.flareTime > 0)) return;
  v.flareTime -= dt; const mine = w.flares.filter(o => o.owner === v.id); let fooled = false;
  for (const m of w.missiles) if (!m.radar && m.target === v && mine.length && dist(m, v) > f.reach[0] && dist(m, v) < f.reach[1]) { m.target = pick(mine); m.fooled = v; fooled = true; }
  if (fooled) say(w, v.player, "Flares worked!", true);
}
function moveFlares(w, dt) {
  for (const f of w.flares) { f.life -= dt; const k = Math.exp(-0.6 * dt); f.v = V(f.v.x * k, f.v.y * k - 7 * dt, f.v.z * k); f.x += f.v.x * dt; f.y = Math.max(floor(w, f.x, f.z) + 0.2, f.y + f.v.y * dt); f.z += f.v.z * dt; }
  w.flares = w.flares.filter(f => f.life > 0);
}
// ---------------- Boost ----------------
// Hold to boost, release to stop. Released early, it refills right away and can be used again.
// Used up completely, it goes on cooldown and then comes back full. Returns the extra engine push.
function stepBoost(w, v, dt) {
  const b = v.spec.boost, held = v.player.input.boost;
  if (v.boostWait > 0) {
    v.boostWait = Math.max(0, v.boostWait - dt);
    if (v.boostWait <= 0) v.boostLeft = b.time;
  } else if (!v.boosting) v.boostLeft = Math.min(b.time, v.boostLeft + b.time / b.refill * dt);
  if (v.boosting) {
    v.boostLeft -= dt;
    if (v.boostLeft <= 1e-6) { v.boosting = false; v.boostLeft = 0; v.boostWait = b.wait; }
    else if (!held || v.broken.engine) v.boosting = false;
  } else if (held && !v.boostKey && v.boostWait <= 0 && !v.broken.engine) {
    v.boosting = true;
    w.events.push({ type: "boost", x: v.x, y: v.y, z: v.z });
  }
  v.boostKey = held;
  return v.boosting && v.speed < b.top ? b.push : 0;
}
// ---------------- Dodge roll ----------------
// Where a bomb would land if it were dropped now, and after how many seconds
function bombSpot(w, v) {
  const at = t => V(v.x + v.Z.x * v.speed * t, v.y - 2.5 + (v.vy || 0) * t - G / 2 * t * (t + 1 / 60), v.z + v.Z.z * v.speed * t);
  let t = 0, high = at(0).y - floor(w, v.x, v.z);
  while (t < 16) {
    const p = at(t + 0.1), h = p.y - floor(w, p.x, p.z);
    if (h <= 0) { const s = t + 0.1 * clamp(high / (high - h || 1), 0, 1), q = at(s); return { x: q.x, y: floor(w, q.x, q.z), z: q.z, t: s }; }
    high = h; t += 0.1;
  }
  return null;
}
function stepBombs(w, v, dt) {
  const i = v.player.input, b = v.spec.bomb;
  v.bombWait = Math.max(0, v.bombWait - dt);
  if (i.fire && !v.fireKey && v.bombWait <= 0) {
    if (v.ground) say(w, v.player, "Take off before you drop bombs", false);
    else if (v.bombs <= 0) say(w, v.player, "No bombs left. Land at your airfield for more", false);
    else {
      const spot = bombSpot(w, v); v.bombs--; v.bombWait = b.wait;
      w.shells.push({ id: w.nextId++, kind: "shell", big: true, bomb: true, x: v.x, y: v.y - 2.5, z: v.z, v: V(v.Z.x * v.speed, v.vy || 0, v.Z.z * v.speed), by: v.player, team: v.team, pen: 200, penLoss: 0,
        ship: b.ship, kill: b.kill, blast: b.blast, boom: b.boom, travel: 0, life: 20, spot, warn: spot && w.time + Math.max(0.1, spot.t - 1.8) });
      w.events.push({ type: "bomb", x: v.x, y: v.y, z: v.z });
    }
  }
  v.fireKey = i.fire;
}
// The automatic guns on bombers
function stepGuard(w, v, dt) {
  const g = v.spec.guard; v.guardWait -= dt; v.guarding = false;
  if (v.ground) return;
  let foe = null, near = g.range;
  for (const e of w.vehicles) if (e.kind === "plane" && e.team !== v.team && !e.dead && !resting(e)) { const d = dist(e, v); if (d <= near && canSee(v, e)) { near = d; foe = e; } }
  if (!foe) return;
  v.guarding = true;
  if (v.guardWait > 0) return;
  v.guardWait = nextShot(v.spec, v.guardWait, g.delay);
  const from = add(v, v.Y, dot(sub(foe, v), v.Y) > 0 ? 3.5 : -1.5), t = near / g.speed, aim = norm(sub(ahead(foe, t), from));
  let dir = aim;
  if (Math.random() >= g.chance) { const side = norm(cross(aim, norm(V(rand(-1, 1), rand(-1, 1), rand(-1, 1))))); dir = norm(add(aim, side, rand(12, 18) * (foe.spec.scale || 1) / Math.max(near, 12))); } // a miss
  fireBullet(w, v.player, v.team, from, add(dir, V(rand(-1, 1), rand(-1, 1), rand(-1, 1)), g.miss), g.speed, { pen: 5, damage: g.damage, auto: true });
  w.events.push({ type: "mg", ...from, id: v.id });
}
function stepDodge(w, v, dt) {
  const d = v.spec.dodge, i = v.player.input;
  if (v.spec.bombs) { if (i.dodge && !v.dodgeKey) say(w, v.player, "Too big to roll! Turn hard instead", false); v.dodgeKey = i.dodge; return; }
  v.dodgeWait = Math.max(0, v.dodgeWait - dt);
  if (i.dodge && !v.dodgeKey && !v.dodge && !v.ground && v.dodgeWait <= 0) {
    // Roll the way you are steering: A or D first, then the mouse. 1 is right, -1 is left.
    const turn = i.aimDir ? -wrap(Math.atan2(i.aimDir.x, i.aimDir.z) - v.yaw) : 0;
    v.dodge = { time: 0, side: Math.sign(i.steer) || (Math.abs(turn) > 0.05 ? Math.sign(turn) : 1) };
    v.dodgeWait = d.wait;
    w.events.push({ type: "roll", x: v.x, y: v.y, z: v.z });
    let shook = false;
    for (const m of w.missiles) if (m.target === v && dist(m, v) > d.shake[0] && dist(m, v) < d.shake[1]) { m.target = null; shook = true; }
    if (shook) say(w, v.player, "Missile dodged!", true);
  }
  v.dodgeKey = i.dodge;
  v.spin = 0;
  if (!v.dodge) return;
  v.dodge.time += dt;
  const p = Math.min(1, v.dodge.time / d.time), slide = v.dodge.side * d.slide * Math.sin(p * Math.PI) * dt;
  v.x -= Math.cos(v.yaw) * slide; v.z += Math.sin(v.yaw) * slide;
  v.spin = v.dodge.side * Math.PI * 2 * p * p * (3 - 2 * p);
  if (p >= 1) { v.dodge = null; v.spin = 0; }
  axes(v);
}
// ---------------- Lock-on missiles ----------------
const middle = v => add(v, V(0, { tank: 1.6, soldier: 1.1, plane: 0, ship: 4, flare: 0 }[v.kind], 0));
// Hold the cursor over an enemy to lock on. It is measured from the camera spot behind the plane, to match the screen.
const planeEye = (v, dir) => add(add(v, dir, -19), V(0, 4.5, 0));
const radarMissile = { wait: 10, lockTime: 1.2, range: 1000, cone: 0.095, speed: 310, turn: 0.85, life: 8 };
const lockTime = v => (v.lock.radar ? radarMissile : v.spec.missile).lockTime * (v.lock.target.spec.sneaky || 1);
function stepLock(w, v, dt, m, radar) {
  const dir = v.player.input.aimDir;
  if (v.ground || !dir || !(radar ? v.radarAmmo : v.missiles)) { v.lock = null; return; }
  const eye = planeEye(v, dir), old = v.lock && v.lock.radar === radar && v.lock.target;
  let best = null, bestAngle = Infinity;
  for (const e of w.vehicles) {
    if (e.dead || hidden(e) || e.kind === "soldier" || e.team === v.team || dist(e, v) > (e.kind === "plane" ? Math.min(m.range, radarReach(v, e)) : m.range)) continue; // soldiers are too small to lock, and stealthy planes have to be closer
    const angle = Math.acos(clamp(dot(norm(sub(middle(e), eye)), dir), -1, 1));
    // An enemy you are already locking is a little easier to hold on to.
    if (angle < m.cone * (e === old ? 1.6 : 1) && angle - (e === old ? 0.03 : 0) < bestAngle && canSee(v, add(middle(e), V(0, 1, 0)))) {
      best = e; bestAngle = angle - (e === old ? 0.03 : 0);
    }
  }
  if (!best) { v.lock = null; return; }
  if (best !== old) v.lock = { radar, target: best, time: 0, ready: false };
  v.lock.time += dt;
  if (!v.lock.ready && v.lock.time >= lockTime(v)) { v.lock.ready = true; w.events.push({ type: "lock", to: v.player.id }); }
}
// A missile or a drone hit a plane. Tough ones can survive it.
function blowPlane(w, v, by, words) {
  if (!v.spec.tough) return destroy(w, v, by);
  say(w, by, words, true); for (const part of ["wings", "engine", "tail"]) hurtPart(w, v, part, 65, by);
  if (v.broken.wings) destroy(w, v, by);
}
// A sustained change in flight direction can break radar lock during the final approach.
function breaksRadar(m, v, dt) {
  if (!m.radar || v.kind !== "plane" || v.ground) return false;
  const [near, far] = v.spec.dodge.shake;
  const range = dist(m, v);
  // Require a hard turn relative to the aircraft’s handling, including slower bombers.
  const rate = Math.min(.6, v.spec.turn * .75);
  const turning = m.heading && dot(m.heading, v.Z) < Math.cos(rate * dt);
  m.heading = v.Z;
  m.turnTime = turning && range > near && range < far ? (m.turnTime || 0) + dt : 0;
  return m.turnTime >= .15;
}
function stepMissiles(w, dt) {
  moveFlares(w, dt);
  for (const m of w.missiles) {
    m.life -= dt; m.speed = Math.min(m.spec.speed, m.speed + 120 * dt);
    let dir = norm(m.v);
    const lure = m.target && m.target.kind === "flare", e = m.target && !m.target.dead && (lure ? m.target.life > 0 : w.vehicles.includes(m.target)) ? m.target : null;
    if (e && breaksRadar(m, e, dt)) {
      m.target = null;
      say(w, e.player, "Radar missile dodged!", true);
    } else if (e) {
      const t = Math.min(2, dist(e, m) / m.speed), want = norm(sub(add(ahead(e, t), sub(middle(e), e)), m));
      const angle = Math.acos(clamp(dot(dir, want), -1, 1)), max = m.spec.turn * (lure ? 6 : 1) * dt;
      if (angle > 2) m.target = null; // it flew past, so it loses track
      else if (angle <= max) dir = want;
      else dir = norm(add(dir, norm(sub(want, V(dir.x * dot(dir, want), dir.y * dot(dir, want), dir.z * dot(dir, want)))), Math.tan(max)));
    }
    m.v = V(dir.x * m.speed, dir.y * m.speed, dir.z * m.speed);
    const d = V(m.v.x * dt, m.v.y * dt, m.v.z * dt), scene = sceneryHit(m, d);
    let t = scene ? scene.t : 1, hit = null;
    for (const v of w.vehicles) {
      if (v.dead || v === m.fooled || v.kind === "soldier" || v.team === m.team || dist(v, m) > reach(v) + 12) continue;
      const h = vehicleHit(v, m, d), near = dist(middle(v), m) < 4; // close enough counts
      if (near || (h && h.t <= t)) { hit = v; t = near ? 0 : h.t; break; }
    }
    const at = add(m, d, t), burst = lure && e && dist(at, e) < 6; // it reached the flare
    m.x = at.x; m.y = at.y; m.z = at.z;
    if (!hit && !scene && !burst && m.life > 0) continue;
    m.done = true; w.events.push({ type: "blast", ...at, size: 2 });
    splash(w, at, 7, m.by, m.team);
    if (!hit) continue;
    feelHit(w, hit, m, true);
    hit.hitBy = m.by; hit.hitTime = w.time; m.by.score += 20;
    if (hit.kind === "plane") { blowPlane(w, hit, m.by, "Missile hit!"); continue; }
    say(w, m.by, "Missile hit!", true);
    if (hit.kind === "ship") { hurtShip(w, hit, m.spec.ship || 15, m.by); continue; }
    hurtPart(w, hit, "engine", 70, m.by); hurtPart(w, hit, "tracks", 70, m.by); loseCrew(w, hit, 2, m.by);
  }
  w.missiles = w.missiles.filter(m => !m.done);
}
function fireBullet(w, by, team, from, dir, speed, gun) {
  w.shells.push({ id: w.nextId++, kind: "bullet", ...from, v: V(dir.x * speed, dir.y * speed, dir.z * speed), by, team,
    pen: gun.pen, penLoss: 0.01, damage: gun.damage, hurt: gun.hurt ?? gun.damage, head: gun.head || 0, trackDamage: gun.trackDamage || 0, punch: gun.punch || 0, crew: gun.crew || 0, steep: gun.steep, auto: !!gun.auto, travel: 0, life: 1.7 });
}
// Check the entire flight segment so a shell cannot skip past a plane between frames.
function airburst(w, s, delta, limit) {
  const airborne = v => v.kind === "plane" && !v.dead && v.team !== s.team && !resting(v);
  let burst = null;
  for (const v of w.vehicles) {
    if (!airborne(v)) continue;
    const t = clamp(dot(sub(v, s), delta) / (dot(delta, delta) || 1), 0, limit);
    const near = add(s, delta, t);
    if (dist(near, v) <= s.fuse && s.travel + len(delta) * t >= 12) {
      burst = near;
      limit = t;
    }
  }
  if (!burst) return false;
  w.events.push({ type: "blast", ...burst, size: 4 });
  for (const v of w.vehicles) {
    if (!airborne(v)) continue;
    const d = dist(v, burst);
    if (d > s.fuse || !canSee(burst, v)) continue;
    hurtPart(w, v, "wings", s.damage * (1 - 0.75 * d / s.fuse) * (v.spec.tough || 1), s.by);
    w.events.push({ type: "spark", x: v.x, y: v.y, z: v.z, by: s.by.id, hit: true });
    if (v.broken.wings) destroy(w, v, s.by, "was shot down by flak");
  }
  return true;
}
function stepShells(w, dt) {
  for (const s of w.shells) {
    if (s.kind === "grenade" || s.kind === "smoke") { stepGrenade(w, s, dt); continue; }
    if (s.kind === "torpedo") { stepTorpedo(w, s, dt); continue; }
    if (s.kind === "charge") { stepCharge(w, s, dt); continue; }
    s.life -= dt; s.v.y -= G * (s.drop ?? 1) * dt;
    const d = V(s.v.x * dt, s.v.y * dt, s.v.z * dt), L = len(d), scene = sceneryHit(s, d);
    let t = scene ? scene.t : 1, target = null, hit = null;
    if (!s.spent) for (const v of w.vehicles) {
      if (v.dead || v.team === s.team || dist(v, s) > L + reach(v)) continue;
      const h = vehicleHit(v, s, d);
      if (h && h.t <= t) { t = h.t; target = v; hit = h; }
    }
    if (s.fuse && airburst(w, s, d, t)) { s.life = 0; continue; }
    if (w.drones.length && hitDrone(w, s, d, t)) { s.life = 0; continue; }
    const at = add(s, d, t);
    s.travel += L * t; s.x = at.x; s.y = at.y; s.z = at.z;
    if (s.warn && w.time > s.warn) { // a whistle just before it lands
      s.warn = 0; w.events.push({ type: "whistle", ...s.spot });
      for (const v of w.vehicles) if (!v.player.bot && v.team !== s.team && v.kind !== "plane" && flat(v, s.spot) < (v.kind === "ship" ? v.spec.long + 15 : 15 + s.blast)) say(w, v.player, s.bomb ? "Incoming bombs! Move!" : "Incoming shells! Move!", false);
    }
    if ((target || scene) && s.kind !== "bullet") splash(w, at, s.blast || 6, s.by, s.team, target);
    if ((target || scene) && s.big) shake(w, at, s.blast - 2, s.by, s.team, target);
    if ((target || scene) && s.bomb) for (const v of w.vehicles) if (v.kind === "tank" && !v.dead && v.team !== s.team && v !== target && dist(middle(v), at) < s.kill) { feelHit(w, v, { v: sub(v, at), by: s.by }, true); destroy(w, v, s.by); }
    if (target) { if (strike(w, s, target, hit, at)) s.life = 0; }
    else if (scene) { s.life = 0; w.events.push(scene.water ? { type: "splash", ...at, size: s.big ? 2 * s.boom : s.kind === "bullet" ? 0.3 : 1 } : s.kind !== "bullet" ? { type: "blast", ...at, size: s.big ? 2.2 * s.boom : 0.8 } : { type: "spark", ...at });if (scene.house && s.kind === "shell" && !s.spent) hitHouse(w, scene.house, s.by, at); }
    if ((target || scene) && s.kind !== "bullet" && !s.spent) hitNests(w, s, at, !target && scene && scene.house);
  }
  w.shells = w.shells.filter(s => s.life > 0);
}
// Flak guns guard each base and airfield so nobody can camp there.
function stepFlak(w, dt) {
  for (const team of [0, 1]) {
    if ((w.aa[team] -= dt) > 0) continue;
    w.aa[team] = 0.16;
    for (const h of [HOMES[team], FIELDS[team], ...w.vehicles.filter(v => v.team === team && !v.dead && v.spec.flak)]) {
      if (h.spec && Math.random() > (h.spec.flak.rate ?? 1)) continue; // rate: how much of the time it fires
      const from = h.spec ? add(h, toWorld(h, V(h.spec.flak.x, h.spec.flak.y, h.spec.flak.z))) : V(h.x + 42, height(h.x + 42, h.z) + 4, h.z);
      const v = w.vehicles.find(v => v.kind === "plane" && v.team !== team && !v.dead && !resting(v) && dist(v, from) < (h.spec ? h.spec.flak.range : 330));
      if (!v) continue;
      const t = dist(v, from) / 480, at = ahead(v, t), dir = norm(sub(at, from));
      fireBullet(w, null, team, from, add(dir, V(rand(-1, 1), rand(-1, 1), rand(-1, 1)), 0.022), 480, { pen: 5, damage: 9, auto: true });
    }
  }
}

// ---------------- Bots ----------------
function blocked(w, v, yaw, reach) {
  const foot = v.kind === "soldier", gap = foot ? 1.2 : 3.2; // soldiers fit through small gaps and can push through hedges
  const near = housesNear(v);
  for (let r = foot ? 2 : 5; r <= reach; r += foot ? 2.5 : 4) {
    const x = v.x + Math.sin(yaw) * r, z = v.z + Math.cos(yaw) * r;
    if (x < map.west + 15 || x > HALF - 15 || Math.abs(z) > HALF - 15) return true;
    if (near.some(h => Math.abs(x - h.x) < h.w + gap && Math.abs(z - h.z) < h.d + gap && !(foot && h.k === "hedge"))) return true;
    if (rocks.some(o => Math.hypot(x - o.x, z - o.z) < o.r + gap)) return true;
    if (r < 14 && w.vehicles.some(o => o !== v && o.kind === "tank" && flat(o, { x, z }) < 5)) return true;
  }
  return false;
}
// A spot inside a point's circle for a bot, spread over the whole circle, on dry land and not in a building or rock
function spotIn(q, gap) {
  let at;
  for (let n = 0; n < 10; n++) {
    const a = rand(0, 7), r = 4 + (q.r - 12) * Math.sqrt(Math.random()); at = V(q.x + Math.sin(a) * r, 0, q.z + Math.cos(a) * r);
    if (height(at.x, at.z) > map.sea + 0.3 && !housesNear(at).some(h => Math.abs(at.x - h.x) < h.w + gap && Math.abs(at.z - h.z) < h.d + gap) && !rocks.some(o => flat(o, at) < o.r + gap)) break;
  }
  return at;
}
function botTank(w, p, v, dt) {
  const b = p.brain, i = p.input;
  Object.assign(i, { throttle: 0, steer: 0, fire: false, repair: false });
  if (!b.goal || (b.goalTime -= dt) < 0) {
    b.goal = spotIn(pick(targets(w, p.team)), 3.5); b.goalTime = rand(35, 60);
  }
  if ((b.look = (b.look || rand(0, 0.5)) - dt) <= 0) {
    b.look = 0.5;
    const eye = add(v, V(0, 3, 0)), old = b.target;
    const nearest = (kind, range) => w.vehicles.filter(e => e.team !== p.team && e.kind === kind && dist(e, v) < range && w.time - e.born > 4)
      .sort((a, c) => dist(a, v) - dist(c, v)).slice(0, 6).find(e => canSee(eye, add(middle(e), V(0, 0.4, 0))));
    b.target = nearest("tank", 360);
    // The machine gun is for soldiers too, when there is no tank to shoot or the cannon is reloading. Out of bullets, use the cannon.
    const oldFoot = b.foot, foot = nearest("soldier", v.spec.mg.footRange);
    if (!b.target && v.mgAmmo <= 0) b.target = foot;
    b.foot = v.mgAmmo > 0 && (!b.target || v.cool > (oldFoot ? 1 : 2)) ? foot : null;
    if (b.foot && b.foot !== oldFoot) { b.mgReact = rand(0.5, 1.4) * p.skill.react; b.mgErr = null; }
    if (b.target !== old) { b.react = rand(0.8, 2) * p.skill.react; b.err = null; }
    // Use the machine gun on a nearby plane when there is no tank to shoot, or while the cannon reloads.
    const oldPlane = b.plane, free = !b.target || v.cool > (oldPlane ? 1 : 2);
    b.plane = !free || v.mgAmmo <= 0 ? null : w.vehicles.filter(e => e.team !== p.team && e.kind === "plane" && !resting(e) && dist(e, v) < v.spec.mg.botRange
      && w.time - e.born > 4 && Math.asin((e.y - v.y) / dist(e, v)) < 0.42 && canSee(eye, e)).sort((a, c) => dist(a, v) - dist(c, v))[0] || null;
    if (b.plane && b.plane !== oldPlane) { b.mgReact = rand(0.5, 1.2) * p.skill.react; b.mgErr = null; }
    // Nobody to shoot? Then clear the way by shelling enemy pillboxes and anti-air guns.
    const oldNest = b.nest, seen = n => { const at = V(n.x, n.y + 1.3, n.z), hit = sceneryHit(eye, sub(at, eye)); return !hit || dist(add(eye, sub(at, eye), hit.t), at) < n.h.w + 1.5; };
    b.nest = b.target ? null : w.nests.filter(n => !n.dead && n.point.owner === 1 - p.team && dist(n, v) < 330).sort((a, c) => dist(a, v) * (a.type === "pillbox" ? 1 : 1.5) - dist(c, v) * (c.type === "pillbox" ? 1 : 1.5)).find(seen) || null;
    if (b.nest && b.nest !== oldNest) { b.react = rand(0.8, 2) * p.skill.react; b.err = null; }
  }
  const e = b.target && !b.target.dead ? b.target : null, home = Object.values(v.broken).some(Boolean) || !!b.fix || !!v.fire;
  b.fix = !e && (b.fix ? v.fuel < 100 || v.parts.engine < 100 : leaking(v) && v.fuel < 60); // nobody around: stop and fix a fuel leak
  const foot = b.foot && !b.foot.dead && !(v.spec.traverse && e) ? b.foot : null, air = foot || v.spec.traverse && e ? foot : (b.plane && !b.plane.dead ? b.plane : null);
  i.weapon = air ? "mg" : "cannon";
  if (air) {
    // Aim ahead of the plane. The aim wanders, so bots miss a lot.
    const d = dist(air, v), mg = v.spec.mg;
    if (!b.mgErr || (b.mgErrTime -= dt) <= 0) { const s = d * (foot ? mg.footMiss : mg.botMiss) * p.skill.aim; b.mgErr = V(rand(-s, s), rand(-s, s), rand(-s, s)); b.mgErrTime = rand(0.3, 0.7); }
    i.aim = add(foot ? middle(foot) : ahead(air, d / mg.speed), b.mgErr);
    b.mgReact -= dt;
    i.fire = b.mgReact <= 0 && dot(gunDir(v), norm(sub(i.aim, add(v, V(0, 2.5, 0))))) > 0.998;
  } else if (e) {
    const d = dist(e, v), t = d / v.spec.gun.speed;
    if (!b.err) { const s = (0.4 + d * 0.0075) * p.skill.aim; b.err = V(rand(-s, s), rand(-s, s) * 0.6, rand(-s, s)); }
    const facing = dot(norm(sub(v, e)), e.Z) > 0.6;
    i.aim = add(add(add(e, toWorld(e, V(0, e.kind === "soldier" ? 0.8 : facing ? 2.5 : 1.6, 0))), e.Z, e.speed * t), b.err);
    b.react -= dt;
    if (b.react <= 0 && v.onTarget && v.cool <= 0) { i.fire = true; b.err = null; b.react = rand(0.2, 0.9) * p.skill.react; }
  } else if (b.nest && !b.nest.dead) {
    const d = dist(b.nest, v); if (!b.err) { const s = (0.4 + d * 0.0075) * p.skill.aim; b.err = V(rand(-s, s), rand(-s, s) * 0.6, rand(-s, s)); }
    i.aim = add(V(b.nest.x, b.nest.y + 1.3, b.nest.z), b.err); b.react -= dt;
    if (b.react <= 0 && v.onTarget && v.cool <= 0) { i.fire = true; b.err = null; b.react = rand(0.2, 0.9) * p.skill.react; }
  } else i.aim = add(add(v, V(0, 2.5, 0)), V(Math.sin(v.yaw), 0, Math.cos(v.yaw)), 100);
  if (home) { i.repair = true; return; }
  if (v.spec.traverse && e) { b.back = 0; return; } // no turret: stop and turn to face the enemy
  const to = sub(b.goal, v), d = Math.hypot(to.x, to.z);
  if ((b.back || 0) > 0) { b.back -= dt; i.throttle = -1; i.steer = b.turn; return; }
  if (d < 6) { if (e) i.steer = clamp(wrap(v.yaw - Math.atan2(e.x - v.x, e.z - v.z)) * 2, -1, 1); return; }
  if ((b.think = (b.think || 0) - dt) <= 0) {
    b.think = 0.2;
    const straight = Math.atan2(to.x, to.z);
    b.course = straight;
    for (const o of [0, 0.3, -0.3, 0.6, -0.6, 1, -1, 1.5, -1.5, 2.1, -2.1]) {
      const yaw = straight + o * (b.flip || 1);
      if (!blocked(w, v, yaw, Math.min(24, d))) { b.course = yaw; if (o) b.flip = Math.sign(o * (b.flip || 1)); break; }
    }
  }
  const turn = wrap(b.course - v.yaw);
  i.steer = clamp(-turn * 2.5, -1, 1);
  i.throttle = Math.abs(turn) > 1 ? 0.15 : e && dist(e, v) < 220 ? 0.35 : 1;
  b.still = Math.abs(v.speed) < 1 && i.throttle > 0.3 && !v.snowed ? (b.still || 0) + dt : 0;
  if (b.still > 2) { b.still = 0; b.back = 1.8; b.turn = pick([-1, 1]); }
}
// On the open sea, ships sail from one sea zone to the next
function seaGoal(w, p, v) {
  const b = p.brain, q = targets(w, p.team).map(q => [flat(q, v) + rand(0, 420), q]).sort((a, c) => a[0] - c[0])[0][1], a = rand(0, 7), r = q.r * rand(0.2, 0.75);
  b.point = q; b.goal = V(q.x + Math.sin(a) * r, 0, q.z + Math.cos(a) * r); b.goalTime = 75;
}
// Where to steer to get somewhere without hitting an island
function around(v, to) {
  const d = flat(to, v), ux = (to.x - v.x) / (d || 1), uz = (to.z - v.z) / (d || 1); let first = null, near = d;
  for (const o of map.plan.islets || []) { const ahead = (o.x - v.x) * ux + (o.z - v.z) * uz, side = (o.x - v.x) * uz - (o.z - v.z) * ux, room = o.r + 38; if (ahead > -10 && ahead < near + room && Math.abs(side) < room && flat(o, to) > o.r) { near = Math.min(near, ahead); first = [o, side, room]; } }
  if (!first) return to;
  const [o, side, room] = first, s = side > 0 ? -1 : 1; return V(o.x + uz * s * (room + 12), 0, o.z - ux * s * (room + 12));
}
function botShip(w, p, v, dt) {
  if (v.spec.sub) return botSub(w, p, v, dt);
  const b = p.brain, i = p.input, side = p.team ? 1 : -1;
  Object.assign(i, { throttle: 0, steer: 0, fire: false, dodge: false });
  if (!b.goal || flat(b.goal, v) < v.spec.long + 10 || (b.goalTime -= dt) < 0 || (b.point && !targets(w, p.team).includes(b.point))) { if (isOpenSea()) seaGoal(w, p, v); else b.goal = v.type === "battleship" ? V(rand(-835, -790), 0, side * rand(w.assault ? -150 : 110, 360)) : V(rand(-750, -680), 0, side * rand(w.assault ? -200 : 110, 460)); b.goalTime = 90; } // patrol its own half of the sea, with destroyers in front
  // Destroyers go after submarines they hear, and drop depth charges on top of them.
  const prey = v.spec.charges && w.vehicles.filter(e => e.spec.sub && e.team !== p.team && !e.dead && flat(e, v) < v.spec.sonar).sort((x, y) => flat(x, v) - flat(y, v))[0];
  const heard = w.hunt[p.team]; if (v.spec.charges && !prey && heard && w.time < heard.until && flat(heard, v) < 480) { b.goal = V(heard.x, 0, heard.z); b.goalTime = 8; if (flat(heard, v) < 60) w.hunt[p.team] = null; } // go and look where a torpedo came from
  if (prey) { b.goal = add(prey, prey.Z, prey.speed * 1.5); b.goalTime = 3; if (flat(add(v, v.Z, -v.spec.long * 0.8), prey) < v.spec.charges.blast && !(v.bombWait > 0)) i.dodge = true; }
  const way = around(v, b.goal), turn = wrap(Math.atan2(way.x - v.x, way.z - v.z) - v.yaw);
  i.steer = clamp(-turn * 2, -1, 1); i.throttle = Math.abs(turn) > 1.2 ? 0.5 : prey ? 1 : 0.8;
  if ((b.look = (b.look ?? rand(1, 4)) - dt) <= 0 || (b.target && (b.target.dead || hidden(b.target)))) {
    b.look = rand(6, 12);
    // Enemies near the coast, but not ones that are still at their base or camp
    const foes = w.vehicles.filter(e => e.team !== p.team && w.time - e.born > 8), ships = foes.filter(e => e.kind === "ship" && !hidden(e) && dist(e, v) < 950);
    const land = foes.filter(e => (e.kind === "tank" || e.kind === "soldier") && (w.assault ? flat(BASES[e.team], e) > 60 : e.x < -230) && dist(e, v) < 850 && CAMPS[e.team].every(c => flat(c, e) > 45));
    b.target = pick(ships.length && (!land.length || Math.random() < 0.45) ? ships : land) || null; b.err = null;
  }
  const e = b.target;
  if (!e) return;
  const d = flat(e, v), t = d / (v.spec.gun.speed * 0.98), s = (3 + d * 0.01) * p.skill.aim;
  if (!b.err) b.err = V(rand(-s, s), 0, rand(-s, s));
  const go = e.kind === "soldier" ? V(e.vx, 0, e.vz) : V(e.Z.x * e.speed, 0, e.Z.z * e.speed), at = add(add(e, go, t * (e.kind === "ship" ? 1 : 0.5)), b.err);
  i.aim = V(at.x, e.kind === "ship" ? map.sea + 3 : Math.max(height(at.x, at.z), map.sea), at.z);
  if (v.ready >= 2 && v.cools.every(c => c <= 0)) { i.fire = true; b.err = null; }
}
// Bot submarines sneak up on ships underwater, look through the periscope, fire, and swim away to load again. They come up for air when nobody is close.
function botSub(w, p, v, dt) {
  const b = p.brain, i = p.input, side = p.team ? 1 : -1, sp = v.spec;
  Object.assign(i, { throttle: 0.9, steer: 0, fire: false, dodge: false, scope: false });
  const foes = w.vehicles.filter(e => e.team !== p.team && !e.dead && !hidden(e));
  if ((b.look = (b.look ?? 0) - dt) <= 0 || (b.target && (b.target.dead || hidden(b.target)))) {
    b.look = rand(8, 14); const score = e => flat(e, v) - (e.spec.carrier ? 120 : e.type === "battleship" ? 150 : 0) + rand(0, 150);
    b.target = foes.filter(e => e.kind === "ship").map(e => [score(e), e]).sort((x, y) => x[0] - y[0]).map(x => x[1])[0] || null; b.err = null;
  }
  const danger = foes.some(e => (e.kind === "ship" && flat(e, v) < 620) || (e.kind === "plane" && !resting(e) && flat(e, v) < 380)), dive = danger ? v.diving || v.oxygen > sp.air * 0.55 : false;
  b.flip = (b.flip || 0) - dt; if (dive !== v.diving && b.flip <= 0) { i.dodge = !v.dodgeKey; if (i.dodge) b.flip = 4; }
  const e = b.target, ready = v.ready > 0; let to = b.goal;
  if (e) {
    const d = flat(e, v), at = intercept(add(v, v.Z, sp.long), e, sp.gun.speed), far = flat(at, v), off = Math.abs(wrap(Math.atan2(at.x - v.x, at.z - v.z) - v.yaw));
    b.away = ready && v.ready >= Math.min(2, sp.tubes) ? 0 : ready ? b.away : 1;
    to = b.away && d < 480 ? add(v, sub(v, e), 1) : at;
    if (ready && far < sp.gun.range * 0.68 && off < sp.arc * 0.8 && !(v.oxygen < sp.air && !hidden(v) && v.diving)) {
      i.scope = true; if (!b.err) { const s = (5 + far * 0.055) * p.skill.aim; b.err = V(rand(-s, s), 0, rand(-s, s)); b.wait = rand(0.8, 2.2) * p.skill.react; }
      i.aim = add(at, b.err); if ((b.wait -= dt) <= 0 && !(v.bombWait > 0)) { i.fire = true; b.err = null; }
    }
  } else if (!to || flat(to, v) < 45 || (b.goalTime -= dt) < 0) { if (isOpenSea()) seaGoal(w, p, v); else { b.goal = V(rand(-790, -680), 0, side * rand(-100, 350)); b.goalTime = 60; } to = b.goal; }
  to = around(v, V(clamp(to.x, map.sailing[0] + 25, map.sailing[1] - 25), 0, clamp(to.z, -610, 610))); const turn = wrap(Math.atan2(to.x - v.x, to.z - v.z) - v.yaw); i.steer = clamp(-turn * 2.5, -1, 1);
}
// A bot on an anti-air gun shoots at planes, and gets off when the sky has been empty for a while.
function botGunner(w, p, v, dt) {
  const b = p.brain, i = p.input, n = v.nest, sp = n.spec;
  Object.assign(i, { throttle: 0, steer: 0, fire: false, flares: false, boost: false, dodge: false, aimDir: null, reload: false });
  if ((b.look = (b.look ?? 0) - dt) <= 0) {
    b.look = 0.4; const old = b.target;
    b.target = w.vehicles.filter(e => e.kind === "plane" && e.team !== p.team && !resting(e) && dist(e, n) < sp.range).sort((x, y) => dist(x, n) - dist(y, n)).slice(0, 3).find(e => canSee(nestMuzzle(n, norm(sub(e, nestPivot(n)))), e)) || null;
    if (b.target !== old) { b.react = rand(0.5, 1.3) * p.skill.react; b.err = null; }
  }
  const e = b.target && !b.target.dead ? b.target : null;
  b.idle = e ? 0 : (b.idle || 0) + dt; if (b.idle > 14) { b.idle = 0; b.goal = null; b.gun = null; b.gunLook = 20; return leaveNest(w, v); }
  if (!e) { i.aim = null; return; }
  const d = dist(e, n); if (!b.err || (b.errTime -= dt) <= 0) { const s = d * sp.miss * p.skill.aim; b.err = V(rand(-s, s), rand(-s, s), rand(-s, s)); b.errTime = rand(0.3, 0.7); }
  i.aim = add(ahead(e, d / sp.speed), b.err);
  if ((b.react -= dt) <= 0) { i.fire = dot(nestDir(n), norm(sub(i.aim, nestPivot(n)))) > 0.99; if (b.react < -1.5) b.react = rand(0.5, 1.2) * p.skill.react; }
}
function botSoldier(w, p, v, dt) {
  const b = p.brain, i = p.input; i.flares = false; if (botDrone(w, p, v, dt)) return; i.aimDir = null;
  if (v.nest) return botGunner(w, p, v, dt);
  if (v.chute) { // steer to the point, and open the parachute at a different height each time
    const g = b.goal || v; Object.assign(i, { throttle: flat(g, v) > 5 ? 1 : 0, steer: 0, fire: false, boost: false, aim: V(g.x, v.y - 4, g.z), dodge: v.chute === "fall" && v.y - height(v.x, v.z) < (b.open ??= rand(42, 70)) }); return;
  }
  // Run to a free anti-air gun when an enemy plane is around.
  const free = n => !n.dead && !n.user && n.type === "aagun" && n.point.owner === p.team;
  if (b.gun && (!free(b.gun) || (b.gunTime -= dt) < 0)) { b.gun = null; b.goal = null; }
  if (b.gun && flat(b.gun, v) < b.gun.h.w + 2.6 && useNest(w, v, b.gun)) return;
  if (!b.gun && (b.gunLook = (b.gunLook ?? rand(0, 3)) - dt) <= 0) {
    b.gunLook = 3;
    const n = w.nests.find(n => free(n) && flat(n, v) < 80 && !w.players.some(o => o.brain.gun === n)), plane = n && w.vehicles.some(e => e.kind === "plane" && e.team !== p.team && !resting(e) && dist(e, n) < 600);
    if (plane && !(b.target && b.target.kind !== "plane")) { b.gun = n; b.gunTime = 18; b.goal = V(n.x, 0, n.z); b.goalTime = 20; b.point = n.point; b.stay = 1; }
  }
  Object.assign(i, { throttle: 0, steer: 0, fire: false, boost: false, dodge: false, grenade: false, smoke: false });
  const spot = q => { b.point = q; b.goal = spotIn(q, 1.2); b.goalTime = rand(40, 60); b.stay = rand(3, 9); };
  if (!b.goal || (b.goalTime -= dt) < 0) {
    const list = targets(w, p.team).map(q => [flat(q, v) + rand(0, 260), q]);
    spot(list.sort((a, c) => a[0] - c[0])[0][1]);
  }
  if ((b.look = (b.look ?? rand(0, 0.5)) - dt) <= 0) {
    b.look = 0.5;
    const eye = add(v, V(0, 1.6, 0)), old = b.target, range = { soldier: v.spec.gun.sight, tank: v.rockets > 0 ? 160 : 0, plane: 150 };
    b.target = w.vehicles.filter(e => e.team !== p.team && !resting(e) && w.time - e.born > 3 && dist(e, v) < range[e.kind] * (e.chute ? 0.5 : 1))
      .map(e => [dist(e, v) + (e.kind === "plane" ? 150 : 0), e]).sort((a, c) => a[0] - c[0]).slice(0, 5).map(a => a[1]).find(e => canSee(eye, middle(e))) || null;
    if (b.target !== old) { b.react = rand(0.4, 1.2) * p.skill.react; b.err = null; }
  }
  const e = b.target && !b.target.dead ? b.target : null;
  i.weapon = e && e.kind === "tank" ? "rocket" : "rifle";
  if (e) {
    const d = dist(e, v), rocket = i.weapon === "rocket", gun = rocket ? v.spec.rocket : v.spec.gun;
    if (!b.err || (b.errTime -= dt) <= 0) { const s = (rocket ? 0.4 + d * 0.012 : 0.15 + d * (gun.scope ? 0.014 : gun.single ? 0.024 : 0.016) * (e.chute ? 2.5 : 1)) * p.skill.aim; b.err = V(rand(-s, s), rand(-s, s) * 0.7, rand(-s, s)); b.errTime = rand(0.3, 0.7); }
    i.aim = add(add(middle(e), e.kind === "soldier" ? V(e.vx, 0, e.vz) : V(e.Z.x * e.speed, e.Z.y * e.speed, e.Z.z * e.speed), d / gun.speed), b.err);
    // Shoot in short bursts.
    if ((b.react -= dt) <= 0) { i.fire = rocket ? v.rocketCool <= 0 : !(gun.single && v.pulled); if (gun.scope && !rocket) { if (v.cool > 0) { i.fire = false; b.react = v.cool + rand(0.3, 1.3) * p.skill.react; } } else if (b.react < -b.burst || !b.burst) { b.react = (rocket ? rand(0.5, 1.5) : rand(0.4, 1.1)) * p.skill.react; b.burst = rand(0.3, 0.8); } }
  }
  // Throw a grenade at someone close, or hide in smoke when badly hurt.
  b.nade = (b.nade ?? rand(4, 16)) - dt;
  if (e && b.nade <= 0 && e.kind !== "plane") {
    const d = dist(e, v), hide = v.parts.health < 55 && v.smokes > 0 && d > 14 && w.time > (w.botSmoke ?? 20) && !w.smokes.length && !w.vehicles.some(o => !o.player.bot && dist(o, v) < CFG.smoke.clear);
    if (hide) { w.botSmoke = w.time + CFG.smoke.bots; i.smoke = true; i.aim = add(v, norm(sub(e, v)), 7); b.nade = rand(12, 24); }
    else if (v.grenades > 0 && d > 11 && d < 31 && !w.vehicles.some(o => o.team === p.team && o.kind === "soldier" && o !== v && dist(o, e) < 5)) { const s = (1 + d * 0.06) * p.skill.aim; i.grenade = true; i.aim = add(e, V(rand(-s, s), 0, rand(-s, s))); b.nade = rand(12, 26); }
    else b.nade = 0.5;
  }
  const to = sub(b.goal, v), d = Math.hypot(to.x, to.z);
  if (d < 3) {
    if ((b.stay -= dt) < 0) { if (!targets(w, p.team).includes(b.point)) b.goal = null; else spot(b.point); }
    if (!e) i.aim = add(v, V(Math.sin(v.yaw + 0.4) * 50, 1.5, Math.cos(v.yaw + 0.4) * 50)); // look around
    return;
  }
  if (b.course === undefined || (b.think -= dt) <= 0) {
    b.think = b.think === undefined ? rand(0, 0.25) : 0.25;
    const straight = Math.atan2(to.x, to.z);
    b.course = straight;
    // Stuck on something? Walk off to the side for a moment.
    b.still = b.was && flat(b.was, v) < 0.35 ? (b.still || 0) + 1 : 0; b.was = V(v.x, 0, v.z);
    if (b.still > 5) { b.still = 0; b.tries = (b.tries || 0) % 4 + 1; b.side = 5 * b.tries; b.sideYaw = straight + pick([-1, 1]) * (b.tries > 1 ? rand(1.4, 3.1) : 1.6); } // farther each time
    if (b.side > 0) { b.side--; b.course = b.sideYaw; }
    else for (const o of [0, 0.4, -0.4, 0.8, -0.8, 1.3, 1.9, -1.3, -1.9]) {
      const yaw = straight + o * (b.flip || 1);
      if (!blocked(w, v, yaw, Math.min(12, b.gun ? d - 4 : d))) { b.course = yaw; if (o) b.flip = Math.sign(o * (b.flip || 1)); break; }
    }
  }
  if (!e) i.aim = add(v, V(Math.sin(b.course) * 50, 1.5, Math.cos(b.course) * 50));
  // Walk toward the goal even while facing an enemy. Slow down in a gunfight, and sprint when it is quiet.
  const rel = wrap(b.course - v.yaw), pace = e && e.kind === "soldier" ? (v.spec.gun.scope && dist(e, v) > 60 ? 0 : 0.6) : 1; // snipers stand still to shoot
  i.throttle = Math.cos(rel) * pace; i.steer = -Math.sin(rel) * pace; i.boost = !e && Math.abs(rel) < 0.5;
}
// Bot bombers fly high and level over tanks, soldiers, and ships, and drop a few bombs on each pass.
function botBomber(w, p, v, dt) {
  const b = p.brain, i = p.input, threat = w.missiles.find(m => m.target === v && dist(m, v) < 130);
  if (threat && b.seen !== threat.id) { b.seen = threat.id; i.flares = !threat.radar && Math.random() < 0.5 * p.skill.dodge; }
  if (v.bombs < v.spec.bombs && (b.reload = (b.reload || 0) + dt) > 9) { v.bombs++; b.reload = 0; }
  b.away = (b.away || 0) - dt; b.wait = (b.wait || 0) - dt;
  if (!b.target || b.target.dead || (b.time -= dt) < 0) {
    const foes = w.vehicles.filter(e => e.team !== p.team && e.kind !== "plane" && !hidden(e) && w.time - e.born > 8 && flat(e, BASES[e.team]) > 170 && CAMPS[e.team].every(c => flat(c, e) > 45)), of = k => { const all = foes.filter(e => e.kind === k), still = all.filter(e => Math.abs(e.speed) < 2); return still.length ? still : all; }, r = Math.random(); // standing still is easier to hit
    b.target = pick(of(r < 0.55 ? "tank" : r < 0.75 ? "ship" : "soldier")) || pick(foes) || null; b.time = 40; const s = 4 * p.skill.aim; b.err = V(rand(-s, s), 0, rand(-s, s));
  }
  const spot = bombSpot(w, v), e = b.target;
  let dir = V(Math.sin(v.yaw), 0, Math.cos(v.yaw));
  if (e) {
    const t = spot ? spot.t : 5, at = add(add(e, e.kind === "soldier" ? V(e.vx || 0, 0, e.vz || 0) : V(e.Z.x * e.speed, 0, e.Z.z * e.speed), t), b.err), to = sub(at, v), d = Math.hypot(to.x, to.z), off = Math.abs(wrap(Math.atan2(to.x, to.z) - v.yaw));
    if (b.away <= 0) { if (off > 0.5 && d < 420) b.away = 3; else dir = V(to.x / d, 0, to.z / d); } // too close to turn: fly on, then come around
    if (spot && v.bombs > 0 && !(b.salvo > 0) && flat(spot, at) < (e.kind === "ship" ? 18 : 12)) { b.salvo = 3; b.wait = 0; }
  }
  if (b.salvo > 0) { b.away = 5; if (b.wait <= 0 && !v.fireKey) { i.fire = true; b.salvo--; b.wait = 0.35; if (!b.salvo || v.bombs <= 1) { b.salvo = 0; b.target = null; } } }
  let low = v.y - floor(w, v.x, v.z);
  for (const t of [2, 4]) low = Math.min(low, v.y - floor(w, v.x + v.Z.x * v.speed * t, v.z + v.Z.z * v.speed * t));
  i.aimDir = norm(V(dir.x, clamp((150 - low) * 0.012, -0.25, v.speed < 38 ? 0.05 : 0.4), dir.z));
}
function botPlane(w, p, v, dt) {
  if (v.spec.heli) return botHeli(w, p, v, dt);
  const b = p.brain, i = p.input;
  Object.assign(i, { throttle: 1, steer: 0, fire: false, missile: false, dodge: false, boost: false, flares: false });
  if (v.ground) { const way = (v.deck || FIELDS[p.team]).yaw; i.aimDir = norm(V(Math.sin(way), v.speed > 38 ? 0.25 : 0, Math.cos(way))); return; }
  // About half of the bot pilots remember to dive when they are on fire, if they are high enough.
  if (v.fire && (v.fire.smart ??= Math.random() < 0.5) && v.y - floor(w, v.x, v.z) > (v.spec.bombs ? 170 : 120)) { i.aimDir = norm(V(v.Z.x, -0.6 * Math.hypot(v.Z.x, v.Z.z), v.Z.z)); return; }
  if (v.spec.bombs) return botBomber(w, p, v, dt);
  // Bots boost to catch up with a far-off plane, or to get away from a missile.
  b.boost = (b.boost ?? rand(5, 20)) - dt;
  const chased = w.missiles.some(m => m.target === v), chasing = b.target && !b.target.dead && b.target.kind === "plane" && dist(b.target, v) > 320;
  if (v.boosting) i.boost = chased || chasing;
  else if (b.boost < 0 && !v.boostKey && (chased || chasing)) { i.boost = true; b.boost = rand(12, 25); }
  // Bot pilots notice some missiles, and drop flares or roll away.
  const threat = w.missiles.find(m => m.target === v && dist(m, v) < 130);
  if (threat && b.seen !== threat.id) { b.seen = threat.id; if (!threat.radar && v.flareWait <= 0 && Math.random() < 0.35 * p.skill.dodge) i.flares = true; else i.dodge = Math.random() < 0.35 * p.skill.dodge; }
  if (v.missiles < v.spec.missiles && (b.reload = (b.reload || 0) + dt) > 45) { v.missiles++; b.reload = 0; }
  b.missile = (b.missile ?? rand(8, 20)) - dt;
  if (b.missile < 0 && v.lock && v.lock.ready && (v.lock.target === b.target || v.lock.target.kind === "plane") && !resting(v.lock.target)) { i.missile = true; b.missile = rand(15, 30) * p.skill.react; }
  if (!b.target || b.target.dead || hidden(b.target) || (b.time -= dt) < 0) {
    const foes = w.vehicles.filter(e => e.team !== p.team && !hidden(e) && w.time - e.born > 6), planes = foes.filter(e => e.kind === "plane" && !resting(e) && (radarSize(e) >= 1 || dist(e, v) < radarReach(v, e))), tanks = foes.filter(e => (e.kind === "tank" || (e.kind === "soldier" && Math.random() < 0.1) || (e.kind === "ship" && Math.random() < 0.5)) && flat(e, BASES[e.team]) > 150);
    b.target = pick(planes.length && (Math.random() < 0.55 || !v.missiles || !tanks.length) ? planes : v.missiles ? tanks : planes) || null;
    b.time = rand(14, 24); b.away = 0;
  }
  const e = b.target; let aim;
  if (e && (b.away -= dt) <= 0) {
    if (e.kind === "plane") {
      const d = dist(e, v), t = d / (v.spec.gun.speed + v.speed), lead = ahead(e, t);
      // Bot pilots aim exactly, except on Easy, where the aim wanders.
      if (p.skill.aim > 1) { if (!b.wobble || (b.wobbleTime -= dt) <= 0) { const s = (p.skill.aim - 1) * 0.025; b.wobble = V(rand(-s, s), rand(-s, s), rand(-s, s)); b.wobbleTime = rand(0.5, 1.2); } Object.assign(lead, add(lead, b.wobble, d)); }
      aim = norm(sub(lead, v)); aim.y += 0.004;
      if (d < 380 && dot(aim, v.Z) > 0.9985) i.fire = true;
      if (d < (e.spec.bombs ? e.spec.guard.range + 90 : 45)) { b.away = e.spec.bombs ? 5 : 2.5; b.dir = e.spec.bombs ? norm(V(v.x - e.x, 40, v.z - e.z)) : null; } // stay out of reach of a bomber's guns
    } else {
      // Come in high, then dive at the tank to lock on and shoot, and pull away before hitting the ground.
      const d = flat(e, v);
      aim = d > 520 ? norm(V(e.x - v.x, (e.y + 130 - v.y) * 1.2, e.z - v.z)) : norm(sub(middle(e), v));
      if (d < 300 && dot(aim, v.Z) > 0.998) i.fire = true;
      if (d < 170) { b.away = 6; b.dir = null; }
    }
  } else {
    if (!b.dir) { const a = v.yaw + rand(-0.8, 0.8); b.dir = norm(V(Math.sin(a), 0.2, Math.cos(a))); }
    aim = V(b.dir.x, v.y > 180 ? -0.05 : b.dir.y, b.dir.z);
  }
  let low = v.y - floor(w, v.x, v.z);
  for (const t of [1, 2, 3]) low = Math.min(low, v.y + v.Z.y * v.speed * t - floor(w, v.x + v.Z.x * v.speed * t, v.z + v.Z.z * v.speed * t));
  if (low < 28) aim = norm(V(aim.x, 0.55, aim.z));
  if (v.speed < 40) aim = norm(V(aim.x, Math.min(aim.y, 0), aim.z));
  i.aimDir = norm(aim);
}

// ---------------- Attack and defend ----------------
const onPoint = (w, q) => { const n = [0, 0]; for (const v of w.vehicles) if (v.kind !== "plane" && !v.chute && !hidden(v) && flat(v, q) < q.r) n[v.team]++; return n; };
const pointsHeld = w => [0, 1].map(t => w.points.filter(q => q.owner === t).length);
function stepAssault(w, dt) {
  const A = w.assault, q = frontPoint(w), n = onPoint(w, q), more = n[A.attacker] - n[A.defender], full = A.defender ? -1 : 1; // full: "prog" when the defenders hold all of it
  const reward = team => { for (const v of w.vehicles) if (v.kind !== "plane" && v.team === team && flat(v, q) < q.r) v.player.score += 50; };
  // With nobody there, it slowly goes back to the defenders.
  const last = w.stand[A.defender], speed = more ? clamp(more, -2, 2) : n[0] ? 0 : last ? 0.5 : -0.5; // last: the defenders lost every point, and are trying to take this one back
  q.prog = clamp(q.prog - full * speed * dt / A.rules.captureTime, -1, 1);
  const taken = (1 - q.prog * full) / 2; q.danger = Math.max(q.danger, taken); // both 0 to 1
  if (last) {
    if (taken <= 0) { // saved! They can come back again
      q.owner = A.defender; q.danger = 0; w.stand[A.defender] = false; reward(A.defender);
      w.events.push({ type: "capture", name: q.name, team: A.defender }, { type: "saved", team: A.defender, name: q.name });
    }
  } else if (taken <= 0) { if (q.danger > 0.4) { w.events.push({ type: "held", name: q.name, team: A.defender }); reward(A.defender); } q.danger = 0; }
  A.left -= dt;
  if (taken >= 1 && !last) { // captured for good, so everyone moves on to the next one
    q.owner = A.attacker; reward(A.attacker); if (++A.now < 3) setBases(w);
    const next = A.order[A.now]; if (next) A.left += A.rules.more;
    w.events.push({ type: "capture", name: q.name, team: A.attacker, next: next && next.name });
    for (const p of w.players) if (p.bot && !p.brain.gun) p.brain.goal = null;
    if (!next) { A.now = 2; if (w.stand[A.attacker]) w.over = { winner: A.attacker, how: "points" }; else startStand(w, A.defender); }
  }
  if (!w.over && w.tickets[A.attacker] <= 0 && !w.stand[A.attacker]) startStand(w, A.attacker);
  const out = stepStand(w);
  if (!w.over && (out[0] || out[1])) w.over = { winner: out[A.attacker] ? A.defender : A.attacker, how: "stand" };
  if (!w.over && A.left <= 0) { const h = pointsHeld(w); w.over = { winner: h[0] > h[1] ? 0 : 1, how: "time", held: h }; } // three points, all owned, so never a tie
}

// ---------------- One tick of the whole battle ----------------
function step(w, dt) {
  if (w.over) return;
  w.time += dt; w.smokes = w.smokes.filter(s => w.time - s.born < CFG.smoke.time); setSmoke(w); clearWrecks(w); stepCarriers(w); newBoats(w);
  const people = [0, 1].map(t => w.players.some(p => !p.bot && p.team === t));
  for (const p of w.players) {
    // Bots on the players' own side stay Normal. With players on both teams, or nobody, every bot uses the chosen level.
    if (p.bot) p.skill = CFG.difficulties[people[p.team] && !people[1 - p.team] ? "normal" : w.difficulty] || CFG.difficulties.normal;
    if (p.wait > 0) p.wait = Math.max(0, p.wait - dt);
    if (!p.bot) continue;
    if (!p.vehicle) {
      if (!canReturn(w, p)) continue;
      p.next = p.next || botPick(w, p);
      if (p.wait <= 0 && !(kindOf(p.next) === "ship" && w.time < (w.shipWait[p.team][p.next] || 0))) { 
        const b = boatFor(w, p.team, p.next), room = canBoard(b) ? b.spec.seats.length - b.riders.length : 0; // bots leave one seat free for you
        deploy(w, p, p.next, room > (w.players.some(o => !o.bot && o.team === p.team && !(o.vehicle && o.vehicle.boat === b)) ? 1 : 0) ? "boat" : w.carriers[p.team] && Math.random() < 0.5 ? "carrier" : "airfield"); p.next = null;
      }
    }
    else if (!p.vehicle.boat) ({ tank: botTank, plane: botPlane, soldier: botSoldier, ship: botShip })[p.vehicle.kind](w, p, p.vehicle, dt);
  }
  for (const v of w.vehicles) if (!v.dead) ({ tank: stepTank, plane: stepPlane, soldier: stepSoldier, ship: stepShip })[v.kind](w, v, dt);
  stepNests(w, dt); stepFlak(w, dt); stepShells(w, dt); stepMissiles(w, dt);
  w.vehicles = w.vehicles.filter(v => !v.dead);
  for (const d of [...w.drones]) if (d.owner.dead || !w.vehicles.includes(d.owner)) endDrone(w, d, false); // nobody is flying it
  if (w.assault) return stepAssault(w, dt);
  for (const q of w.points) {
    const n = onPoint(w, q);
    if (n[0] !== n[1]) {
      const before = q.owner;
      q.prog = clamp(q.prog + Math.sign(n[0] - n[1]) * Math.min(2, Math.abs(n[0] - n[1])) * dt / teams().captureTime, -1, 1);
      if (q.prog >= 1) q.owner = 0; else if (q.prog <= -1) q.owner = 1;
      else if ((q.owner === 0 && q.prog <= 0) || (q.owner === 1 && q.prog >= 0)) q.owner = -1;
      if (q.owner !== before && q.owner >= 0) {
        w.events.push({ type: "capture", name: q.name, team: q.owner });
        for (const v of w.vehicles) if (v.kind !== "plane" && v.team === q.owner && flat(v, q) < q.r) v.player.score += 50;
      }
    }
  }
  const held = pointsHeld(w), diff = held[0] - held[1];
  if (diff) { const loser = diff > 0 ? 1 : 0; w.tickets[loser] = Math.max(0, w.tickets[loser] - Math.abs(diff) * CFG.battle.drain * dt); }
  const most = ([a, b]) => a === b ? -1 : a > b ? 0 : 1;
  for (const t of [0, 1]) if (w.tickets[t] <= 0 && !w.stand[t]) startStand(w, t);
  const out = stepStand(w), all = [0, 1].findIndex(t => w.stand[t] && held[t] === w.points.length);
  if (out[0] || out[1]) w.over = { winner: out[0] && out[1] ? most(held) : out[0] ? 1 : 0, how: "stand" };
  else if (all >= 0) w.over = { winner: all, how: "points" }; // a team in a last stand still wins by taking every point
  else if (w.time >= CFG.battle.maxTime) w.over = { winner: diff ? most(held) : most(w.tickets), how: "time", held }; // same number of points: more tickets wins
}

return { ahead, pilotEye, setSmoke, canUse, isOpenSea, fleet, hidden, onSonar, intercept, canReturn, setDown, setBases, condition, destroy, upgraded, upgradeLevel, UPGRADES, pointsHeld, hasShips, frontPoint, howitzerAim, nestNear, nestPivot, nestDir, nestMuzzle, useNest, leaveNest, leaking, cockpitBox, riders, boatFor, canBoard, boatWait, bombSpot, radarSize, radarReach, onRadar, lockTime, resting, createWorld, addPlayer, addBots, deploy, deployWait, hasSea, lob, DECK, floor, canChange, canAbandon, abandon, step, height, canSee, raycast, gunDir, tankGun, toWorld, armorCheck, vehicleHit, strike, axes,
  map, makePlan, vec: { V, add, sub, dot, cross, len, norm, dist, flat, clamp } };
}
globalThis.Sim = createSimulation();
if (typeof module !== "undefined") module.exports = { ...globalThis.Sim, createSimulation };
