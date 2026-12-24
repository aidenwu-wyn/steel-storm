"use strict";
// All the game rules. No graphics or web page code in here, so a multiplayer server can run it too.
(function () {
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

// ---------------- Map (the same every time) ----------------
const HALF = 700;
const BASES = [{ x: 0, z: -540, yaw: 0, r: 48 }, { x: 0, z: 540, yaw: Math.PI, r: 48 }];
const FIELDS = [{ x: 390, z: -500, yaw: 0, w: 32, l: 170 }, { x: -390, z: 500, yaw: Math.PI, w: 32, l: 170 }];
const POINTS = [{ name: "A", x: 270, z: 0, r: 38 }, { name: "B", x: 0, z: 0, r: 38 }, { name: "C", x: -270, z: 0, r: 38 }];
const fieldDist = (f, x, z) => Math.hypot(Math.max(0, Math.abs(x - f.x) - f.w), Math.max(0, Math.abs(z - f.z) - f.l));
function rawHeight(x, z) {
  const s = 9 * Math.sin(x / 95 + 1.3) * Math.cos(z / 110 - 0.4) + 6 * Math.sin(x / 53 + z / 71) + 5 * Math.cos(z / 60 - x / 130) + 4;
  let d = Infinity;
  for (const p of POINTS) d = Math.min(d, Math.hypot(x - p.x, z - p.z) - 48);
  for (const b of BASES) d = Math.min(d, Math.hypot(x - b.x, z - b.z) - 55);
  for (const f of FIELDS) d = Math.min(d, fieldDist(f, x, z) - 12);
  const m = clamp(d / 110, 0, 1);
  return (s + Math.sqrt(s * s + 16)) / 2 * m * m * (3 - 2 * m);
}
const CELL = 5, EDGE = 1600, N = EDGE * 2 / CELL + 1, grid = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) grid[j * N + i] = rawHeight(i * CELL - EDGE, j * CELL - EDGE);
function height(x, z) {
  const u = clamp((x + EDGE) / CELL, 0, N - 1.001), v = clamp((z + EDGE) / CELL, 0, N - 1.001);
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, n = j * N + i;
  return (grid[n] * (1 - a) + grid[n + 1] * a) * (1 - b) + (grid[n + N] * (1 - a) + grid[n + N + 1] * a) * b;
}
const groundNormal = (x, z) => norm(V(height(x - 3, z) - height(x + 3, z), 6, height(x, z - 3) - height(x, z + 3)));

let seed = 7;
const srand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const houses = [], rocks = [], trees = [];
function openSpot(x, z, gap) {
  return BASES.every(b => Math.hypot(x - b.x, z - b.z) > b.r + 15 + gap) && FIELDS.every(f => fieldDist(f, x, z) > 25 + gap);
}
function addHouse(x, z, w, d, h) { houses.push({ x, z, w, d, h, y: height(x, z) - 1.5 }); }
for (const [x, z, w, d, h] of [[-30, -28, 7, 6, 7], [32, -24, 6, 8, 8], [-34, 22, 6, 7, 6], [28, 30, 8, 6, 9], [-62, 0, 6, 9, 7], [64, 4, 7, 7, 7],
  [0, -58, 9, 6, 8], [6, 62, 7, 6, 11], [-60, -52, 6, 6, 6], [58, 56, 6, 7, 7], [-52, 58, 7, 6, 7], [54, -58, 6, 6, 6]]) addHouse(x, z, w, d, h);
for (const p of [POINTS[0], POINTS[2]]) for (const [dx, dz] of [[-30, -34], [34, 28], [-36, 30]]) addHouse(p.x + dx, p.z + dz, 6, 6, 6);
for (let i = 0; i < 75; i++) {
  const x = srand() * 1300 - 650, z = srand() * 1300 - 650, r = 2.5 + srand() * 3.5;
  if (openSpot(x, z, 10) && POINTS.every(p => Math.hypot(x - p.x, z - p.z) > 85)) rocks.push({ x, z, r, y: height(x, z) });
}
for (let i = 0; i < 950; i++) {
  const x = srand() * 1380 - 690, z = srand() * 1380 - 690, s = 0.8 + srand() * 0.7;
  const clump = Math.sin(x / 70) + Math.cos(z / 60 + x / 200);
  if (clump > -0.1 && openSpot(x, z, 0) && POINTS.every(p => Math.hypot(x - p.x, z - p.z) > 45) &&
    houses.every(h => Math.abs(x - h.x) > h.w + 3 || Math.abs(z - h.z) > h.d + 3)) trees.push({ x, z, s, y: height(x, z) });
}
const allHouses = [...houses];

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
function sceneryHit(p, d) {
  let best = null;
  const L = len(d), steps = Math.max(2, Math.ceil(L / 4));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (p.y + d.y * t < height(p.x + d.x * t, p.z + d.z * t)) { best = { t, ground: true }; break; }
  }
  for (const h of houses) {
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
const canSee = (a, b) => !sceneryHit(a, sub(b, a));

const toLocal = (v, p) => V(dot(p, v.X), dot(p, v.Y), dot(p, v.Z));
const toWorld = (v, l) => V(v.X.x * l.x + v.Y.x * l.y + v.Z.x * l.z, v.X.y * l.x + v.Y.y * l.y + v.Z.y * l.z, v.X.z * l.x + v.Y.z * l.y + v.Z.z * l.z);
const HULL_C = V(0, 1.25, 0), HULL_H = V(1.8, 0.75, 3.3), TUR_C = V(0, 2.5, 0), TUR_H = V(1.35, 0.55, 1.6);
function vehicleHit(v, p, d) {
  const lp = toLocal(v, sub(p, v)), ld = toLocal(v, d);
  if (v.kind === "plane") {
    let best = null;
    for (const [c, h] of [[V(0, 0, -0.5), V(0.9, 1.1, 4.8)], [V(0, 0, 0.8), V(5.8, 0.6, 1.3)], [V(0, 0.6, -4.6), V(2.1, 1.1, 0.8)]]) {
      const hit = segBox(lp, ld, c, h);
      if (hit && (!best || hit.t < best.t)) best = hit;
    }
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
  houses.splice(0, houses.length, ...allHouses);
  houses.forEach((h, n) => { h.n = n; h.hits = 0; });
}
const BUILDING = { ruin: "Wall", hedge: "Hedge", bunker: "Bunker", chimney: "Chimney", church: "Church" };
function hitHouse(w, h, by) {
  const kind = h.k || "house", name = BUILDING[kind] || "Building", left = (CFG.buildings[kind] ?? CFG.buildings.house) - ++h.hits;
  if (left > 0) return say(w, by, `${name} hit! ${left} more to destroy it`, true);
  houses.splice(houses.indexOf(h), 1); w.rubble.push(h);
  w.events.push({ type: "collapse", n: h.n, x: h.x, y: h.y + h.h / 2, z: h.z });
  say(w, by, `${name} destroyed!`, true);
}

// ---------------- World, players and the vehicle menu ----------------
function createWorld() {
  rebuildHouses();
  return { time: 0, nextId: 1, players: [], vehicles: [], shells: [], missiles: [], events: [], over: null, downTrees: new Set(), rubble: [],
    tickets: [CFG.battle.tickets, CFG.battle.tickets], points: POINTS.map(p => ({ ...p, owner: -1, prog: 0 })), aa: [0, 0] };
}
const emptyInput = () => ({ throttle: 0, steer: 0, aim: null, aimDir: null, fire: false, missile: false, dodge: false, boost: false, repair: false, weapon: "cannon" });
function addPlayer(w, { name, team, bot = null }) {
  const p = { id: w.nextId++, name, team, bot, vehicle: null, wait: 0, kills: 0, deaths: 0, score: 0, input: emptyInput(), brain: {} };
  w.players.push(p);
  return p;
}
// Bot tank drivers get a random tank each time.
const TANKS = Object.keys(CFG.vehicles).filter(id => CFG.vehicles[id].kind === "tank");
function addBots(w) {
  const names = ["Ash", "Brick", "Comet", "Dusty", "Echo", "Flint", "Grizzly", "Hawk", "Icebox", "Jester", "Kodiak", "Lucky"];
  for (const team of [0, 1]) {
    let planes = CFG.battle.planesPerTeam;
    while (w.players.filter(p => p.team === team).length < CFG.battle.teamSize)
      addPlayer(w, { name: names.shift(), team, bot: planes-- > 0 ? "fighter" : "medium" });
  }
}
function atHome(v) {
  if (v.kind === "tank") return flat(v, BASES[v.team]) < BASES[v.team].r && Math.abs(v.speed) < 0.6;
  return v.ground && v.speed < 1.2 && fieldDist(FIELDS[v.team], v.x, v.z) < 1;
}
// The vehicle menu is allowed at base, at the airfield, or with no vehicle. Never in the field.
const canChange = p => !p.vehicle || atHome(p.vehicle);
function deploy(w, p, type) {
  const spec = CFG.vehicles[type];
  if (w.over) return { ok: false, reason: "The battle is over" };
  if (!spec) return { ok: false, reason: "Unknown vehicle" };
  if (!canChange(p)) return { ok: false, reason: "Return to base to change vehicle" };
  if (p.wait > 0) return { ok: false, reason: "Not ready yet" };
  if (p.vehicle) w.vehicles = w.vehicles.filter(v => v !== p.vehicle);
  const tank = spec.kind === "tank", home = tank ? BASES[p.team] : FIELDS[p.team], fw = p.team ? -1 : 1;
  const slots = tank ? [-30, -18, -6, 6, 18, 30].map(x => V(home.x + x, 0, home.z + 22 * fw))
    : [0, 1, 2, 3, 4, 5].map(i => V(home.x + (i % 3 - 1) * 20, 0, home.z - fw * (120 - 26 * Math.floor(i / 3))));
  const room = s => Math.min(99, ...w.vehicles.map(v => flat(v, s)));
  const s = slots.reduce((a, b) => room(b) > room(a) + 0.1 ? b : a);
  const v = { id: w.nextId++, type, spec, kind: spec.kind, player: p, team: p.team, x: s.x, y: height(s.x, s.z) + (tank ? 0 : 1.6), z: s.z,
    yaw: home.yaw, pitch: 0, roll: 0, speed: 0, cool: 0, ammo: spec.gun.ammo, hitBy: null, hitTime: -99, born: w.time };
  if (tank) Object.assign(v, { turret: 0, gun: 0, weapon: "cannon", mgAmmo: spec.mg.ammo, mgCool: 0, crew: spec.crew, parts: { engine: 100, tracks: 100, gun: 100 }, broken: {} });
  else Object.assign(v, { ground: true, throttle: 0, spin: 0, dodge: null, dodgeWait: 0, dodgeKey: false, boosting: false, boostLeft: spec.boost.time, boostWait: 0, boostKey: false, missiles: spec.missiles, missileKey: false, missileWait: 0, lock: null, parts: { engine: 100, wings: 100, tail: 100 }, broken: {} });
  axes(v); p.vehicle = v; p.input = emptyInput(); p.brain = {};
  w.vehicles.push(v);
  return { ok: true };
}
function axes(v) {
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
// Tells a player they were hit, and which way the shot came from.
function feelHit(w, v, shot, hurt) {
  if (!v.player.bot) w.events.push({ type: "hurt", to: v.player.id, angle: Math.atan2(-shot.v.x, -shot.v.z), hurt });
}
// Second wind (Sherman): the first time it is destroyed it comes straight back on the spot, but weaker until it is replaced.
function weaker(spec, k) { // k: how much worse, such as 0.25
  const less = 1 - k, armor = {};
  for (const side in spec.armor) armor[side] = spec.armor[side] * less;
  return { ...spec, armor, speed: spec.speed * less, reverse: spec.reverse * less, accel: spec.accel * less, turn: spec.turn * less, turretTurn: spec.turretTurn * less, crew: Math.round(spec.crew * less),
    gun: { ...spec.gun, pen: spec.gun.pen * less, ammo: Math.round(spec.gun.ammo * less), reload: spec.gun.reload * (1 + k) },
    mg: { ...spec.mg, damage: spec.mg.damage * less, trackDamage: spec.mg.trackDamage * less, ammo: Math.round(spec.mg.ammo * less) } };
}
function secondWind(w, v, by) {
  const s = v.spec = weaker(v.spec, v.spec.secondWind);
  Object.assign(v, { revived: true, speed: 0, cool: 0, mgCool: 0, ammo: s.gun.ammo, mgAmmo: s.mg.ammo, crew: s.crew, heal: 0, parts: { engine: 100, tracks: 100, gun: 100 }, broken: {} });
  w.events.push({ type: "secondWind", x: v.x, y: v.y + 1, z: v.z, id: v.id, to: v.player.id, by: by ? by.id : 0, name: v.player.name, team: v.team });
}
function destroy(w, v, by, how, free = false) { // free: costs the team no tickets, and there is no second wind
  if (v.dead) return;
  if (v.spec.secondWind && !v.revived && !free) return secondWind(w, v, by);
  v.dead = true;
  const p = v.player;
  if (!by && w.time - v.hitTime < 15) by = v.hitBy;
  p.vehicle = null; p.wait = CFG.battle.respawn; p.deaths++;
  if (!free) w.tickets[v.team] = Math.max(0, w.tickets[v.team] - CFG.battle.lossCost);
  if (by && by.team !== v.team) { by.kills++; by.score += 100; }
  w.events.push({ type: "destroyed", x: v.x, y: v.y + 1, z: v.z, kind: v.kind, victim: p.id, by: by ? by.id : 0,
    text: by ? `${by.name} destroyed ${p.name}` : `${p.name} ${how || "crashed"}`, team: by ? by.team : -1 });
}
// Far from base, a player can give up their tank. It costs no tickets, but they still wait for a new vehicle.
const canAbandon = (w, p) => !w.over && !!p.vehicle && p.vehicle.kind === "tank" && flat(p.vehicle, BASES[p.team]) >= CFG.abandonDistance;
function abandon(w, p) {
  if (!canAbandon(w, p)) return false;
  destroy(w, p.vehicle, null, "abandoned a tank", true);
  return true;
}
const LABEL = { engine: "Engine", tracks: "Track", gun: "Gun", wings: "Wings", tail: "Tail" };
function hurtPart(w, v, part, amount, by) {
  if (v.broken[part]) return;
  v.parts[part] = Math.max(0, v.parts[part] - amount);
  if (v.parts[part] > 0) return;
  v.broken[part] = true;
  say(w, v.player, `${LABEL[part]} broken!`, false);
  say(w, by, `Enemy ${LABEL[part].toLowerCase()} broken`, true);
}
function loseCrew(w, v, n, by) {
  v.crew -= n;
  say(w, v.player, "Crew member knocked out", false);
  if (v.crew <= 1) destroy(w, v, by);
}
// What happens inside a tank when a shell gets through the armor.
function penetrate(w, v, side, by, extraHit = 0) {
  const table = { front: ["crew", "crew", "gun", "engine"], side: ["crew", "crew", "ammo", "engine", "gun"], rear: ["engine", "engine", "crew", "ammo"],
    top: ["engine", "crew", "gun"], turret: ["crew", "crew", "gun", "ammo"] }[side];
  const hits = Math.random() < extraHit ? 3 : 2;
  const spec = v.spec; // changes if the tank gets a second wind, and then this shell is done
  for (let i = 0; i < hits && !v.dead && v.spec === spec; i++) {
    const what = pick(table);
    if (what === "crew") loseCrew(w, v, Math.random() < 0.3 ? 2 : 1, by);
    else if (what === "ammo") { if (Math.random() < 0.4) { say(w, by, "Ammo rack hit!", true); destroy(w, v, by); } else hurtPart(w, v, "gun", 50, by); }
    else hurtPart(w, v, what, rand(60, 120), by);
  }
}
// Works out the armor a shell must get through. Steeper hits face thicker armor, and very steep ones bounce.
function armorCheck(v, hit, pen) {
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
  return { side, angle, effective, result: angle > 70 ? "bounce" : effective > pen ? "stopped" : "through" };
}
function strike(w, s, v, hit, at) {
  const by = s.by;
  if (by) { v.hitBy = by; v.hitTime = w.time; }
  if (v.kind === "plane") {
    feelHit(w, v, s, true);
    if (s.kind === "shell") { say(w, by, "Direct hit!", true); destroy(w, v, by); return true; }
    const l = hit.local, part = Math.abs(l.x) > 1.2 && l.z > -3 ? "wings" : l.z < -2.5 ? "tail" : "engine";
    hurtPart(w, v, part, s.damage, by);
    w.events.push({ type: "spark", ...at, by: by ? by.id : 0, hit: true });
    if (v.broken.wings || (v.broken.engine && v.broken.tail)) destroy(w, v, by, "was shot down by flak");
    return true;
  }
  const pen = s.pen - s.penLoss * s.travel, r = armorCheck(v, hit, pen), trackHit = (s.kind === "shell" || (s.trackDamage > 0 && !v.broken.tracks)) && r.side === "side" && !hit.turret && hit.local.y < 1.05;
  feelHit(w, v, s, r.result === "through" || trackHit);
  if (s.kind === "bullet") {
    w.events.push({ type: "spark", ...at, by: by ? by.id : 0, hit: r.result === "through" || trackHit });
    if (trackHit) { hurtPart(w, v, "tracks", s.trackDamage, by); return true; }
    // Remind tank players now and then what bullets can do to a tank.
    if (r.result !== "through" && by && by.vehicle && by.vehicle.weapon === "mg" && w.time >= (by.mgHint || 0)) {
      by.mgHint = w.time + 6; say(w, by, v.broken.tracks ? "Tracks are broken. Press 1 for the cannon" : "Armor blocks bullets. Hit the tracks from the side", false);
    }
    if (r.result === "through") hurtPart(w, v, r.side === "rear" || Math.random() < 0.5 ? "engine" : pick(["gun", "tracks"]), 5, by);
    return true;
  }
  if (trackHit) hurtPart(w, v, "tracks", 110, by);
  if (r.result === "through") {
    w.events.push({ type: "blast", ...at, size: 1.2 });
    say(w, by, "Hit!", true);
    if (by) by.score += 20;
    penetrate(w, v, r.side, by, s.extraHit);
    return true;
  }
  w.events.push({ type: "bounce", ...at });
  say(w, by, r.result === "bounce" ? "Bounced!" : "Armor too thick", false);
  say(w, v.player, r.result === "bounce" ? "Shell bounced off you" : "Your armor held", true);
  if (r.result === "stopped") return true;
  const n = norm(toWorld(v, hit.n)), k = dot(s.v, n);
  s.v = add(s.v, n, -2 * k); s.v = V(s.v.x * 0.45, s.v.y * 0.45 + 8, s.v.z * 0.45);
  s.spent = true; s.life = 1;
  return false;
}

// ---------------- Moving things ----------------
function repair(v, amount) {
  for (const k in v.parts) {
    v.parts[k] = Math.min(100, v.parts[k] + amount);
    if (v.parts[k] >= 50) v.broken[k] = false;
  }
}
function stepTank(w, v, dt) {
  const sp = v.spec, i = v.player.input, stuck = v.broken.engine || v.broken.tracks;
  v.repairing = i.repair && Math.abs(v.speed) < 0.6 && Object.values(v.parts).some(h => h < 100);
  if (v.repairing) repair(v, 11 * dt);
  const power = stuck || v.repairing ? 0 : v.parts.engine < 50 ? 0.6 : 1;
  const goal = power * (i.throttle > 0 ? sp.speed * i.throttle : sp.reverse * i.throttle) * (1 - clamp(v.Z.y * Math.sign(i.throttle || 1) * 1.1, -0.15, 0.6));
  v.speed = toward(v.speed, goal, (Math.abs(goal) < Math.abs(v.speed) || goal * v.speed < 0 ? 12 : sp.accel) * dt);
  if (!stuck && !v.repairing) v.yaw = wrap(v.yaw - clamp(i.steer, -1, 1) * sp.turn * (v.speed < -0.5 ? -1 : 1) * dt);
  v.x += Math.sin(v.yaw) * v.speed * dt; v.z += Math.cos(v.yaw) * v.speed * dt;
  const push = (nx, nz, depth) => { v.x += nx * depth; v.z += nz * depth; v.speed *= 0.93; };
  const R = 2.6;
  for (const h of houses) {
    const nx = clamp(v.x, h.x - h.w, h.x + h.w), nz = clamp(v.z, h.z - h.d, h.z + h.d), dx = v.x - nx, dz = v.z - nz, d = Math.hypot(dx, dz);
    if (d > 0 && d < R) push(dx / d, dz / d, R - d);
  }
  for (const o of [...rocks, ...w.vehicles]) {
    if (o === v || o.dead) continue;
    const need = R + (o.r || 2.6), dx = v.x - o.x, dz = v.z - o.z, d = Math.hypot(dx, dz);
    if (d > 0 && d < need && Math.abs((o.y || 0) - v.y) < 6) push(dx / d, dz / d, (need - d) * (o.r ? 1 : 0.5));
  }
  if (Math.abs(v.speed) > 2) trees.forEach((t, n) => {
    if (Math.abs(t.x - v.x) < 2.6 && Math.abs(t.z - v.z) < 2.6 && !w.downTrees.has(n)) { w.downTrees.add(n); w.events.push({ type: "tree", n, yaw: v.yaw }); }
  });
  v.x = clamp(v.x, -HALF + 10, HALF - 10); v.z = clamp(v.z, -HALF + 10, HALF - 10); v.y = height(v.x, v.z);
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
  v.mgAmmo--; v.mgCool = mg.delay;
  w.events.push({ type: "mg", ...add(from, dir, 3), id: v.id, flash: true });
}
const gunDir = v => toWorld(v, V(Math.sin(v.turret) * Math.cos(v.gun), Math.sin(v.gun), Math.cos(v.turret) * Math.cos(v.gun)));

function stepPlane(w, v, dt) {
  const sp = v.spec, i = v.player.input, by = null, push = stepBoost(w, v, dt);
  v.throttle = clamp(v.throttle + i.throttle * 0.8 * dt, 0, 1);
  let aim = i.aimDir || v.Z;
  v.outside = Math.hypot(v.x, v.z) > 1050;
  if (v.outside) aim = norm(V(-v.x, 0, -v.z)); // fly back to the battle
  const wantYaw = Math.atan2(aim.x, aim.z), wantPitch = clamp(Math.asin(clamp(aim.y, -1, 1)), -1.25, 1.25);
  const power = v.broken.engine ? 0 : v.parts.engine < 50 ? 0.7 : 1, ty = height(v.x, v.z);
  const handling = (v.parts.wings < 50 ? 0.65 : 1) * (v.broken.tail ? 0.3 : v.parts.tail < 50 ? 0.7 : 1);
  if (v.ground) {
    v.speed += (v.throttle * power * sp.thrust + push) * dt - 0.0025 * v.speed ** 2 * dt;
    if (v.throttle < 0.05) v.speed = Math.max(0, v.speed - 11 * dt);
    const turn = i.steer ? -i.steer : clamp(wrap(wantYaw - v.yaw) * 2, -1, 1);
    if (v.speed > 0.5) v.yaw = wrap(v.yaw + turn * 0.6 * Math.min(1, v.speed / 8) * dt);
    v.roll = toward(v.roll, 0, 2 * dt); v.pitch = toward(v.pitch, 0, 1.5 * dt);
    v.x += Math.sin(v.yaw) * v.speed * dt; v.z += Math.cos(v.yaw) * v.speed * dt; v.y = height(v.x, v.z) + 1.6;
    if (v.speed > sp.stall + 5 && wantPitch > 0.03) { v.ground = false; v.pitch = 0.08; v.y += 0.3; }
    else if (fieldDist(FIELDS[v.team], v.x, v.z) > 30 && fieldDist(FIELDS[1 - v.team], v.x, v.z) > 30) return destroy(w, v, by, "ran off the runway");
    if (atHome(v)) {
      repair(v, 20 * dt);
      if ((v.rearm = (v.rearm || 0) + dt) > 1.5) {
        if (v.missiles < sp.missiles) { v.missiles++; say(w, v.player, "Missile loaded", true); }
        v.ammo = sp.gun.ammo; v.rearm = 0;
      }
    }
  } else {
    const grip = clamp((v.speed - sp.stall * 0.6) / 25, 0.15, 1) * handling, yawErr = wrap(wantYaw - v.yaw);
    const wantRoll = clamp(-yawErr * 2.6, -1.25, 1.25);
    v.roll = toward(v.roll, wantRoll, 3.2 * handling * dt);
    v.yaw = wrap(v.yaw - Math.sin(v.roll) * sp.turn * grip * dt * Math.min(1, Math.abs(yawErr) * 6 + 0.1));
    let pitchGoal = wantPitch;
    // Low over a runway the plane settles gently instead of stalling, which makes landing easier.
    const cushion = v.y - ty < 22 && FIELDS.some(f => fieldDist(f, v.x, v.z) < 12);
    v.stalling = v.speed < sp.stall && !cushion;
    if (v.stalling) pitchGoal = -0.5;
    v.pitch = toward(v.pitch, pitchGoal, clamp(Math.abs(pitchGoal - v.pitch) * 3, 0.05, sp.climb) * (v.stalling ? 0.7 : grip) * dt);
    v.speed += (v.throttle * power * sp.thrust + push - sp.thrust / sp.speed ** 2 * v.speed ** 2 - G * Math.sin(v.pitch) - (v.throttle < 0.05 ? 4 : 0)) * dt;
    v.speed = clamp(v.speed, 8, 125);
    const sink = Math.min(cushion ? 4 : 99, Math.max(0, sp.stall + 4 - v.speed) * 0.5) + (v.parts.wings < 50 ? 1.5 : 0);
    v.vy = Math.sin(v.pitch) * v.speed - sink;
    const c = Math.cos(v.pitch) * v.speed;
    v.x += Math.sin(v.yaw) * c * dt; v.z += Math.cos(v.yaw) * c * dt; v.y = Math.min(480, v.y + v.vy * dt);
    if (v.y < ty + 1.6) {
      const runway = FIELDS.some(f => fieldDist(f, v.x, v.z) < 12);
      if (runway && v.vy > -9 && v.speed < 62 && Math.abs(v.roll) < 0.6) {
        v.ground = true; v.y = ty + 1.6; w.events.push({ type: "land", x: v.x, y: v.y, z: v.z });
        if (fieldDist(FIELDS[v.team], v.x, v.z) < 12) say(w, v.player, "Nice landing! Hold S to stop", true);
      } else return destroy(w, v, by);
    }
  }
  axes(v);
  for (const h of houses) if (v.y < h.y + h.h + 3 && Math.abs(v.x - h.x) < h.w + 2 && Math.abs(v.z - h.z) < h.d + 2) return destroy(w, v, by);
  v.cool -= dt;
  if (i.fire && v.cool <= 0 && v.ammo > 0) {
    v.cool = sp.gun.delay; v.ammo--; v.wing = -(v.wing || 1);
    const spread = add(add(v.Z, v.X, rand(-0.006, 0.006)), v.Y, rand(-0.006, 0.006));
    fireBullet(w, v.player, v.team, add(add(v, v.X, v.wing * 2.2), v.Z, 2), spread, v.speed + sp.gun.speed, sp.gun);
    w.events.push({ type: "mg", x: v.x, y: v.y, z: v.z, id: v.id });
  }
  stepDodge(w, v, dt);
  stepLock(w, v, dt);
  v.missileWait = Math.max(0, v.missileWait - dt);
  if (i.missile && !v.missileKey && !v.ground) {
    if (v.missiles <= 0) say(w, v.player, "No missiles left. Land at your airfield for more", false);
    else if (v.missileWait > 0) say(w, v.player, `Next missile ready in ${Math.ceil(v.missileWait)}`, false);
    else if (!v.lock || !v.lock.ready) say(w, v.player, "No lock. Hold the cursor over an enemy", false);
    else {
      v.missiles--; v.missileWait = sp.missile.wait;
      const speed = v.speed + 30;
      w.missiles.push({ id: w.nextId++, ...add(v, v.Y, -1.5), v: V(v.Z.x * speed, v.Z.y * speed, v.Z.z * speed), speed,
        by: v.player, team: v.team, target: v.lock.target, spec: sp.missile, life: sp.missile.life });
      w.events.push({ type: "missile", x: v.x, y: v.y, z: v.z });
      v.lock = null; // each missile needs a fresh lock
    }
  }
  v.missileKey = i.missile;
}
// ---------------- Boost ----------------
// Hold to boost, release to stop. The wait starts when the boost ends. Returns the extra engine push.
function stepBoost(w, v, dt) {
  const b = v.spec.boost, held = v.player.input.boost;
  v.boostWait = Math.max(0, v.boostWait - dt);
  if (v.boosting) {
    v.boostLeft -= dt;
    if (!held || v.boostLeft <= 1e-6 || v.broken.engine) { v.boosting = false; v.boostWait = b.wait; }
  } else if (held && !v.boostKey && v.boostWait <= 0 && !v.broken.engine) {
    v.boosting = true; v.boostLeft = b.time;
    w.events.push({ type: "boost", x: v.x, y: v.y, z: v.z });
  }
  v.boostKey = held;
  return v.boosting && v.speed < b.top ? b.push : 0;
}
// ---------------- Dodge roll ----------------
function stepDodge(w, v, dt) {
  const d = v.spec.dodge, i = v.player.input;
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
const middle = v => add(v, V(0, v.kind === "tank" ? 1.6 : 0, 0));
// Hold the cursor over an enemy to lock on. It is measured from the camera spot behind the plane, to match the screen.
const planeEye = (v, dir) => add(add(v, dir, -19), V(0, 4.5, 0));
function stepLock(w, v, dt) {
  const m = v.spec.missile, dir = v.player.input.aimDir;
  if (v.ground || !dir || v.missiles <= 0) { v.lock = null; return; }
  const eye = planeEye(v, dir), old = v.lock && v.lock.target;
  let best = null, bestAngle = Infinity;
  for (const e of w.vehicles) {
    if (e.dead || e.team === v.team || dist(e, v) > m.range) continue;
    const angle = Math.acos(clamp(dot(norm(sub(middle(e), eye)), dir), -1, 1));
    // An enemy you are already locking is a little easier to hold on to.
    if (angle < m.cone * (e === old ? 1.6 : 1) && angle - (e === old ? 0.03 : 0) < bestAngle && canSee(v, add(middle(e), V(0, 1, 0)))) {
      best = e; bestAngle = angle - (e === old ? 0.03 : 0);
    }
  }
  if (!best) { v.lock = null; return; }
  if (best !== old) v.lock = { target: best, time: 0, ready: false };
  v.lock.time += dt;
  if (!v.lock.ready && v.lock.time >= m.lockTime) { v.lock.ready = true; w.events.push({ type: "lock", to: v.player.id }); }
}
function stepMissiles(w, dt) {
  for (const m of w.missiles) {
    m.life -= dt; m.speed = Math.min(m.spec.speed, m.speed + 120 * dt);
    let dir = norm(m.v);
    const e = m.target && !m.target.dead && w.vehicles.includes(m.target) ? m.target : null;
    if (e) {
      const t = Math.min(2, dist(e, m) / m.speed), want = norm(sub(add(middle(e), e.Z, e.speed * t), m));
      const angle = Math.acos(clamp(dot(dir, want), -1, 1)), max = m.spec.turn * dt;
      if (angle > 2) m.target = null; // it flew past, so it loses track
      else if (angle <= max) dir = want;
      else dir = norm(add(dir, norm(sub(want, V(dir.x * dot(dir, want), dir.y * dot(dir, want), dir.z * dot(dir, want)))), Math.tan(max)));
    }
    m.v = V(dir.x * m.speed, dir.y * m.speed, dir.z * m.speed);
    const d = V(m.v.x * dt, m.v.y * dt, m.v.z * dt), scene = sceneryHit(m, d);
    let t = scene ? scene.t : 1, hit = null;
    for (const v of w.vehicles) {
      if (v.dead || v.team === m.team || dist(v, m) > 20) continue;
      const h = vehicleHit(v, m, d), near = dist(middle(v), m) < 4; // close enough counts
      if (near || (h && h.t <= t)) { hit = v; t = near ? 0 : h.t; break; }
    }
    const at = add(m, d, t);
    m.x = at.x; m.y = at.y; m.z = at.z;
    if (!hit && !scene && m.life > 0) continue;
    m.done = true; w.events.push({ type: "blast", ...at, size: 2 });
    if (!hit) continue;
    feelHit(w, hit, m, true);
    hit.hitBy = m.by; hit.hitTime = w.time; m.by.score += 20;
    if (hit.kind === "plane") { destroy(w, hit, m.by); continue; }
    say(w, m.by, "Missile hit!", true);
    hurtPart(w, hit, "engine", 70, m.by); hurtPart(w, hit, "tracks", 70, m.by); loseCrew(w, hit, 2, m.by);
  }
  w.missiles = w.missiles.filter(m => !m.done);
}
function fireBullet(w, by, team, from, dir, speed, gun) {
  w.shells.push({ id: w.nextId++, kind: "bullet", ...from, v: V(dir.x * speed, dir.y * speed, dir.z * speed), by, team,
    pen: gun.pen, penLoss: 0.01, damage: gun.damage, trackDamage: gun.trackDamage || 0, travel: 0, life: 1.7 });
}
function stepShells(w, dt) {
  for (const s of w.shells) {
    s.life -= dt; s.v.y -= G * dt;
    const d = V(s.v.x * dt, s.v.y * dt, s.v.z * dt), L = len(d), scene = sceneryHit(s, d);
    let t = scene ? scene.t : 1, target = null, hit = null;
    if (!s.spent) for (const v of w.vehicles) {
      if (v.dead || v.team === s.team || dist(v, s) > L + 8) continue;
      const h = vehicleHit(v, s, d);
      if (h && h.t <= t) { t = h.t; target = v; hit = h; }
    }
    const at = add(s, d, t);
    s.travel += L * t; s.x = at.x; s.y = at.y; s.z = at.z;
    if (target) { if (strike(w, s, target, hit, at)) s.life = 0; }
    else if (scene) { s.life = 0; w.events.push(s.kind === "shell" ? { type: "blast", ...at, size: 0.8 } : { type: "spark", ...at });if (scene.house && s.kind === "shell" && !s.spent) hitHouse(w, scene.house, s.by); }
  }
  w.shells = w.shells.filter(s => s.life > 0);
}
// Flak guns guard each base and airfield so nobody can camp there.
function stepFlak(w, dt) {
  for (const team of [0, 1]) {
    if ((w.aa[team] -= dt) > 0) continue;
    w.aa[team] = 0.16;
    for (const h of [BASES[team], FIELDS[team]]) {
      const from = V(h.x + 42, height(h.x + 42, h.z) + 4, h.z);
      const v = w.vehicles.find(v => v.kind === "plane" && v.team !== team && !v.dead && !v.ground && dist(v, from) < 330);
      if (!v) continue;
      const t = dist(v, from) / 480, at = add(v, v.Z, v.speed * t), dir = norm(sub(at, from));
      fireBullet(w, null, team, from, add(dir, V(rand(-1, 1), rand(-1, 1), rand(-1, 1)), 0.022), 480, { pen: 5, damage: 9 });
    }
  }
}

// ---------------- Bots ----------------
function blocked(w, v, yaw, reach) {
  for (let r = 5; r <= reach; r += 4) {
    const x = v.x + Math.sin(yaw) * r, z = v.z + Math.cos(yaw) * r;
    if (Math.abs(x) > HALF - 15 || Math.abs(z) > HALF - 15) return true;
    if (houses.some(h => Math.abs(x - h.x) < h.w + 3.2 && Math.abs(z - h.z) < h.d + 3.2)) return true;
    if (rocks.some(o => Math.hypot(x - o.x, z - o.z) < o.r + 3.2)) return true;
    if (r < 14 && w.vehicles.some(o => o !== v && o.kind === "tank" && flat(o, { x, z }) < 5)) return true;
  }
  return false;
}
function botTank(w, p, v, dt) {
  const b = p.brain, i = p.input;
  Object.assign(i, { throttle: 0, steer: 0, fire: false, repair: false });
  if (!b.goal || (b.goalTime -= dt) < 0) {
    const open = w.points.filter(q => q.owner !== p.team), q = pick(open.length ? open : w.points), a = rand(0, 7), r = rand(5, 26);
    b.goal = V(q.x + Math.sin(a) * r, 0, q.z + Math.cos(a) * r); b.goalTime = rand(35, 60);
  }
  if ((b.look = (b.look || rand(0, 0.5)) - dt) <= 0) {
    b.look = 0.5;
    const eye = add(v, V(0, 3, 0)), old = b.target;
    b.target = w.vehicles.filter(e => e.team !== p.team && e.kind === "tank" && dist(e, v) < 360 && w.time - e.born > 4 && canSee(eye, add(e, V(0, 2, 0))))
      .sort((a, c) => dist(a, v) - dist(c, v))[0];
    if (b.target !== old) { b.react = rand(0.8, 2); b.err = null; }
    // Use the machine gun on a nearby plane when there is no tank to shoot, or while the cannon reloads.
    const oldPlane = b.plane, free = !b.target || v.cool > (oldPlane ? 1 : 2);
    b.plane = !free || v.mgAmmo <= 0 ? null : w.vehicles.filter(e => e.team !== p.team && e.kind === "plane" && !e.ground && dist(e, v) < v.spec.mg.botRange
      && w.time - e.born > 4 && Math.asin((e.y - v.y) / dist(e, v)) < 0.42 && canSee(eye, e)).sort((a, c) => dist(a, v) - dist(c, v))[0] || null;
    if (b.plane && b.plane !== oldPlane) { b.mgReact = rand(0.5, 1.2); b.mgErr = null; }
  }
  const e = b.target && !b.target.dead ? b.target : null, home = Object.values(v.broken).some(Boolean);
  const air = b.plane && !b.plane.dead && !(v.spec.traverse && e) ? b.plane : null;
  i.weapon = air ? "mg" : "cannon";
  if (air) {
    // Aim ahead of the plane. The aim wanders, so bots miss a lot.
    const d = dist(air, v), mg = v.spec.mg;
    if (!b.mgErr || (b.mgErrTime -= dt) <= 0) { const s = d * mg.botMiss; b.mgErr = V(rand(-s, s), rand(-s, s), rand(-s, s)); b.mgErrTime = rand(0.3, 0.7); }
    i.aim = add(add(air, air.Z, air.speed * d / mg.speed), b.mgErr);
    b.mgReact -= dt;
    i.fire = b.mgReact <= 0 && dot(gunDir(v), norm(sub(i.aim, add(v, V(0, 2.5, 0))))) > 0.998;
  } else if (e) {
    const d = dist(e, v), t = d / v.spec.gun.speed;
    if (!b.err) { const s = 0.4 + d * 0.0075; b.err = V(rand(-s, s), rand(-s, s) * 0.6, rand(-s, s)); }
    const facing = dot(norm(sub(v, e)), e.Z) > 0.6;
    i.aim = add(add(add(e, toWorld(e, V(0, facing ? 2.5 : 1.6, 0))), e.Z, e.speed * t), b.err);
    b.react -= dt;
    if (b.react <= 0 && v.onTarget && v.cool <= 0) { i.fire = true; b.err = null; b.react = rand(0.2, 0.9); }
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
  b.still = Math.abs(v.speed) < 1 && i.throttle > 0.3 ? (b.still || 0) + dt : 0;
  if (b.still > 2) { b.still = 0; b.back = 1.8; b.turn = pick([-1, 1]); }
}
function botPlane(w, p, v, dt) {
  const b = p.brain, i = p.input;
  Object.assign(i, { throttle: 1, steer: 0, fire: false, missile: false, dodge: false, boost: false });
  if (v.ground) { i.aimDir = norm(V(Math.sin(FIELDS[p.team].yaw), v.speed > 38 ? 0.25 : 0, Math.cos(FIELDS[p.team].yaw))); return; }
  // Bots boost to catch up with a far-off plane, or to get away from a missile.
  b.boost = (b.boost ?? rand(5, 20)) - dt;
  const chased = w.missiles.some(m => m.target === v), chasing = b.target && !b.target.dead && b.target.kind === "plane" && dist(b.target, v) > 320;
  if (v.boosting) i.boost = chased || chasing;
  else if (b.boost < 0 && !v.boostKey && (chased || chasing)) { i.boost = true; b.boost = rand(12, 25); }
  // Bot pilots notice some missiles and roll away from them.
  const threat = w.missiles.find(m => m.target === v && dist(m, v) < 130);
  if (threat && b.seen !== threat.id) { b.seen = threat.id; i.dodge = Math.random() < 0.35; }
  if (v.missiles < v.spec.missiles && (b.reload = (b.reload || 0) + dt) > 45) { v.missiles++; b.reload = 0; }
  b.missile = (b.missile ?? rand(8, 20)) - dt;
  if (b.missile < 0 && v.lock && v.lock.ready && (v.lock.target === b.target || v.lock.target.kind === "plane") && !v.lock.target.ground) { i.missile = true; b.missile = rand(15, 30); }
  if (!b.target || b.target.dead || (b.time -= dt) < 0) {
    const foes = w.vehicles.filter(e => e.team !== p.team && w.time - e.born > 6), planes = foes.filter(e => e.kind === "plane" && !e.ground), tanks = foes.filter(e => e.kind === "tank" && flat(e, BASES[e.team]) > 150);
    b.target = pick(planes.length && (Math.random() < 0.55 || !v.missiles || !tanks.length) ? planes : v.missiles ? tanks : planes) || null;
    b.time = rand(14, 24); b.away = 0;
  }
  const e = b.target; let aim;
  if (e && (b.away -= dt) <= 0) {
    if (e.kind === "plane") {
      const d = dist(e, v), t = d / (v.spec.gun.speed + v.speed), lead = add(e, e.Z, e.speed * t);
      aim = norm(sub(lead, v)); aim.y += 0.004;
      if (d < 380 && dot(aim, v.Z) > 0.9985) i.fire = true;
      if (d < 45) { b.away = 2.5; b.dir = null; }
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
  let low = v.y - height(v.x, v.z);
  for (const t of [1, 2, 3]) low = Math.min(low, v.y + v.Z.y * v.speed * t - height(v.x + v.Z.x * v.speed * t, v.z + v.Z.z * v.speed * t));
  if (low < 28) aim = norm(V(aim.x, 0.55, aim.z));
  if (v.speed < 40) aim = norm(V(aim.x, Math.min(aim.y, 0), aim.z));
  i.aimDir = norm(aim);
}

// ---------------- One tick of the whole battle ----------------
function step(w, dt) {
  if (w.over) return;
  w.time += dt;
  for (const p of w.players) {
    if (p.wait > 0) p.wait = Math.max(0, p.wait - dt);
    if (!p.bot) continue;
    if (!p.vehicle) {
      p.next = p.next || (CFG.vehicles[p.bot].kind === "plane" ? p.bot : pick(TANKS));
      if (p.wait <= 0) { deploy(w, p, p.next); p.next = null; }
    }
    else if (p.vehicle.kind === "tank") botTank(w, p, p.vehicle, dt); else botPlane(w, p, p.vehicle, dt);
  }
  for (const v of w.vehicles) if (!v.dead) (v.kind === "tank" ? stepTank : stepPlane)(w, v, dt);
  stepFlak(w, dt); stepShells(w, dt); stepMissiles(w, dt);
  w.vehicles = w.vehicles.filter(v => !v.dead);
  for (const q of w.points) {
    const n = [0, 0];
    for (const v of w.vehicles) if (v.kind === "tank" && flat(v, q) < q.r) n[v.team]++;
    if (n[0] !== n[1]) {
      const before = q.owner;
      q.prog = clamp(q.prog + Math.sign(n[0] - n[1]) * Math.min(2, Math.abs(n[0] - n[1])) * dt / CFG.battle.captureTime, -1, 1);
      if (q.prog >= 1) q.owner = 0; else if (q.prog <= -1) q.owner = 1;
      else if ((q.owner === 0 && q.prog <= 0) || (q.owner === 1 && q.prog >= 0)) q.owner = -1;
      if (q.owner !== before && q.owner >= 0) {
        w.events.push({ type: "capture", name: q.name, team: q.owner });
        for (const v of w.vehicles) if (v.kind === "tank" && v.team === q.owner && flat(v, q) < q.r) v.player.score += 50;
      }
    }
  }
  const held = [0, 1].map(t => w.points.filter(q => q.owner === t).length), diff = held[0] - held[1];
  if (diff) { const loser = diff > 0 ? 1 : 0; w.tickets[loser] = Math.max(0, w.tickets[loser] - Math.abs(diff) * CFG.battle.drain * dt); }
  if (w.tickets[0] <= 0 || w.tickets[1] <= 0 || w.time > CFG.battle.maxTime) w.over = { winner: w.tickets[0] === w.tickets[1] ? -1 : w.tickets[0] > w.tickets[1] ? 0 : 1 };
}

globalThis.Sim = { createWorld, addPlayer, addBots, deploy, canChange, canAbandon, abandon, step, height, canSee, raycast, gunDir, tankGun, toWorld, armorCheck, vehicleHit, strike, axes,
  map: { HALF, BASES, FIELDS, POINTS, houses, rocks, trees }, vec: { V, add, sub, dot, cross, len, norm, dist, flat, clamp } };
if (typeof module !== "undefined") module.exports = globalThis.Sim;
})();
