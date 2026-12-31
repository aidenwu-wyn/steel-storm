"use strict";
// Playing together: what the server sends about the battle, and how each computer turns that back into a battle it can draw.
// The server (server.js) uses Packer. The game in the browser uses Mirror. Only changes are sent, to keep it quick.
(function () {
const CFG = globalThis.CONFIG, S = globalThis.Sim, { V, cross } = S.vec, G = CFG.gravity;
const round = n => Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null;
const xyz = a => [round(a.x), round(a.y), round(a.z)];
// Timers that only the player using the vehicle needs to see
const PRIVATE = new Set(["cool", "cools", "mgCool", "rocketCool", "guardWait", "missileWait", "radarWait", "flareWait", "dodgeWait", "bombWait", "boostWait", "boostLeft", "rearm", "reloading", "refill", "lock", "oxygen", "throwWait", "droneWait", "nadeRefill"]);
// Things the rules remember that nobody has to see
const SKIP = new Set(["Y", "born", "hitTime", "hurtTime", "leakTold", "mgHint", "inSnow", "fireSafe", "player", "spec", "missileKey", "fireKey", "flareKey", "boostKey", "dodgeKey", "useKey", "pulled", "wing", "jumpKey", "drop", "next", "route", "late", "out", "from", "nadeKey", "smokeKey", "droneKey", "calm"]);
const LISTS = new Set(["levels", "parts", "broken", "turrets", "cools"]), POSE = ["x", "y", "z", "yaw", "pitch", "roll", "spin", "turret", "gun", "up", "deep", "turrets", "X", "Z"], TURNS = new Set(["yaw", "roll", "spin", "turret", "turrets"]);

// One value of a vehicle, made small enough to send. undefined means "not sent".
function small(key, a) {
  if (a === undefined) return null;
  if (typeof a === "number") return round(a);
  if (a === null || typeof a !== "object") return typeof a === "function" ? undefined : a;
  if (key === "X" || key === "Z") return xyz(a);
  if (key === "boat" || key === "nest" || key === "deck") return a.id;
  if (key === "riders") return a.map(r => r.id);
  if (key === "lock") return [a.target.id, round(a.time), a.ready, a.radar];
  if (key === "fire") return { dive: round(a.dive), time: round(a.time) };
  if (LISTS.has(key)) return Array.isArray(a) ? a.map(round) : Object.fromEntries(Object.entries(a).map(([k, n]) => [k, typeof n === "number" ? round(n) : n]));
  return undefined;
}
class Packer { // one for each player, because each one gets different timers and messages
  constructor(w, me, simulation = S) { this.simulation = simulation; this.w = w; this.me = me; this.sent = new Map(); this.shells = new Map(); this.last = {}; }
  // Adds a part of the message only when it is different from last time
  part(out, key, value) { const s = JSON.stringify(value); if (this.last[key] !== s) { this.last[key] = s; out[key] = value; } }
  pack(events) {
    const w = this.w, me = this.me, out = { t: round(w.time) }, v0 = me.vehicle, seen = new Set(), vs = [], gone = [];
    for (const v of [...w.vehicles, ...this.simulation.riders(w)]) {
      if (v.dead || seen.has(v.id)) continue;
      seen.add(v.id);
      let old = this.sent.get(v.id); const d = {}; let changed = false;
      if (!old) {
        this.sent.set(v.id, old = {}); changed = true;
        if (w.players.includes(v.player)) d.p = v.player.id; else d.who = v.player.name;
      }
      const mine = v === v0, round_ = v.kind === "soldier" || v.kind === "ship"; // these always stand up straight, so the way they face is enough
      const put = (k, value) => { const s = JSON.stringify(value); if (old[k] !== s) { old[k] = s; d[k] = value; changed = true; } };
      for (const k in v) {
        if (SKIP.has(k) || (PRIVATE.has(k) && !mine) || (round_ && (k === "X" || k === "Z"))) continue;
        const value = small(k, v[k]); if (value !== undefined) put(k, value);
      }
      for (const k in old) if (!(k in v) && old[k] !== "null") put(k, null);
      if (changed) vs.push([v.id, d]);
    }
    for (const id of this.sent.keys()) if (!seen.has(id)) { gone.push(id); this.sent.delete(id); }
    if (vs.length) out.vs = vs;
    if (gone.length) out.gone = gone;
    // Shells fly by themselves on each computer. They are sent when fired, when they bounce, and when they are gone.
    const flying = new Set(), shells = [], ended = [];
    for (const s of w.shells) {
      flying.add(s.id); const o = this.shells.get(s.id), t = o ? w.time - o.t : 0;
      if (o && o.drop === (s.drop ?? 1) && Math.abs(s.v.x - o.v.x) + Math.abs(s.v.z - o.v.z) + Math.abs(s.v.y - (o.v.y - G * (s.drop ?? 1) * t)) < 2) continue;
      this.shells.set(s.id, { t: w.time, v: { ...s.v }, drop: s.drop ?? 1 });
      shells.push([s.id, s.kind, s.team, ...xyz(s), ...xyz(s.v), s.drop ?? 1, s.big ? s.boom : 0, s.bomb ? 1 : 0]);
    }
    for (const id of this.shells.keys()) if (!flying.has(id)) { ended.push(id); this.shells.delete(id); }
    if (shells.length) out.shells = shells;
    if (ended.length) out.ended = ended;
    this.part(out, "missiles", w.missiles.map(m => [m.id, m.team, m.target ? m.target.id : 0, ...xyz(m), ...xyz(m.v), !!m.radar]));
    this.part(out, "drones", w.drones.map(d => [d.id, d.team, d.owner.id, ...xyz(d), ...xyz(d.v), round(d.yaw), round(d.pitch), round(d.left)]));
    this.part(out, "flares", w.flares.map(f => [f.id, ...xyz(f), ...xyz(f.v)]));
    this.part(out, "smokes", w.smokes.map(s => [s.id, ...xyz(s), round(s.born)]));
    this.part(out, "tickets", w.tickets.map(round)); // null: no limit
    this.part(out, "points", w.points.map(q => [q.owner, round(q.prog)]));
    if (w.assault) this.part(out, "assault", [w.assault.now, Math.ceil(w.assault.left * 10) / 10]);
    this.part(out, "stand", [w.stand, w.left]);
    this.part(out, "carriers", w.carriers.map(c => c && c.id));
    this.part(out, "boats", w.boats.map(b => Object.fromEntries(Object.entries(b).map(([k, o]) => [k, o ? o.id : null]))));
    this.part(out, "back", [w.carrierBack.map(round), w.boatBack]);
    this.part(out, "nests", w.nests.map(n => [n.dead ? 1 : 0, round(n.yaw), round(n.pitch), n.belt, n.user === v0 && v0 ? round(n.reload) : 0, n.h.hits, n.user ? n.user.id : 0]));
    const key = `${this.simulation.map.houses.length} ${w.rubble.length} ${w.nests.map(n => n.dead ? 1 : 0).join("")}`; // which buildings are gone
    if (key !== this.houses) { this.houses = key; const up = new Set(this.simulation.map.houses); out.down = this.simulation.map.plan.houses.filter(h => !up.has(h)).map(h => h.n); out.rubble = w.rubble.map(h => h.n); }
    const list = []; w.players.forEach((p, i) => { const a = [p.kills, p.deaths, p.assists, Math.round(p.damage), p.score, p.bot ? 1 : 0], s = a.join(); if (this.last["p" + i] !== s) { this.last["p" + i] = s; list.push([i, ...a]); } });
    if (list.length) out.players = list;
    this.part(out, "you", { wait: round(me.wait), ships: me.shipReady || null, go: round(me.lastGo || 0) });
    if (w.over) out.over = w.over;
    const mine = events.filter(e => e.to === undefined || e.to === me.id).map(e => { const o = {}; for (const k in e) if (e[k] === null || typeof e[k] !== "object") o[k] = typeof e[k] === "number" ? round(e[k]) : e[k]; return o; });
    if (mine.length) out.events = mine;
    return out;
  }
}
// For someone who joins again in the middle: what already fell down, so their view of the map is right
const catchUp = w => [...w.rubble.map(h => ({ type: "collapse", n: h.n, x: h.x, y: h.y, z: h.z, old: true })), ...w.cracks.map(e => ({ ...e, old: true })), ...[...w.downTrees].map(n => ({ type: "tree", n, yaw: 0, old: true }))];

const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const mix = (a, b, k, turns) => typeof b !== "number" || typeof a !== "number" ? b : turns ? turnTo(a, b, k) : a + (b - a) * k;
// A copy of the server's battle. It shows things a tiny moment late, so it can always glide smoothly between two messages.
class Mirror {
  constructor(start, now = () => performance.now() / 1000) {
    this.allowUpgrades = start.allowUpgrades === true;
    const w = this.world = S.createWorld(start.map, start.attacker);
    Object.assign(w, { vehicles: [], carriers: [null, null], boats: [{}, {}], players: start.players.map(p => ({ kills: 0, deaths: 0, assists: 0, damage: 0, score: 0, wait: 0, vehicle: null, input: {}, ...p })) });
    this.me = w.players.find(p => p.id === start.you);
    this.now = now; this.queue = []; this.units = new Map(); this.shells = new Map(); this.time = null; this.ahead = null; this.late = 0.02; this.gap = 1 / 60; this.shown = null;
  }
  push(snap) {
    const seen = snap.t - this.now();
    if (this.ahead === null || seen > this.ahead) this.ahead = seen; else this.ahead += (seen - this.ahead) * 0.02;
    this.late = Math.max(this.ahead - seen, this.late * 0.99);
    const last = this.queue[this.queue.length - 1] || this.shown; if (last) this.gap += (Math.max(1 / 60, Math.min(0.1, snap.t - last.t)) - this.gap) * 0.1; // how often messages come
    this.queue.push(snap);
    while (this.queue.length > 120) this.apply(this.queue.shift()); // the page was hidden for a while
  }
  step(dt) {
    if (this.ahead === null) return;
    const goal = this.now() + this.ahead - Math.min(0.25, Math.max(0.03, this.gap + this.late + 0.008));
    if (this.time === null || Math.abs(goal - this.time) > 0.5) this.time = goal; else this.time = Math.max(this.time, this.time + dt + (goal - this.time - dt) * Math.min(1, dt * 5));
    while (this.queue.length && this.queue[0].t <= this.time) this.apply(this.queue.shift());
    this.glide();
  }
  apply(snap) {
    const w = this.world, first = !this.shown; this.shown = snap; w.time = snap.t;
    for (const id of snap.gone || []) this.units.delete(id);
    const linked = [];
    for (const [id, d] of snap.vs || []) {
      let u = this.units.get(id);
      if (!u) {
        const player = d.p ? w.players.find(p => p.id === d.p) : { name: d.who, team: d.team, bot: true, input: {} };
        const spec = d.type === "carrier" ? CFG.carrier : CFG.landing[d.type] || S.upgraded(CFG.vehicles[d.type], d.levels);
        this.units.set(id, u = { v: { id, spec, player, team: d.team, X: V(1, 0, 0), Y: V(0, 1, 0), Z: V(0, 0, 1) }, pose: {}, from: null });
      }
      for (const k in d) {
        if (k === "p" || k === "who") continue;
        if (POSE.includes(k)) u.pose[k] = d[k];
        else if (k === "boat" || k === "nest" || k === "deck" || k === "riders" || k === "lock") linked.push([u, k, d[k]]);
        else u.v[k] = d[k];
      }
    }
    const find = id => id && this.units.has(id) ? this.units.get(id).v : null;
    if (snap.carriers) this.carriers = snap.carriers; if (snap.boats) this.boats = snap.boats;
    if (snap.back) [w.carrierBack, w.boatBack] = snap.back;
    w.carriers = (this.carriers || [null, null]).map(find);
    w.boats = (this.boats || [{}, {}]).map(b => Object.fromEntries(Object.entries(b).map(([k, id]) => [k, find(id)])));
    for (const [u, k, a] of linked) u.link = { ...u.link, [k]: a };
    for (const u of this.units.values()) if (u.link) for (const k in u.link) {
      const a = u.link[k];
      if (k === "riders") u.v.riders = a.map(find).filter(Boolean);
      else if (k === "lock") { const target = a && find(a[0]); u.v.lock = target ? { target, time: a[1], ready: a[2], radar: a[3] } : null; }
      else u.v[k] = k === "nest" ? w.nests.find(n => n.id === a) || null : find(a);
    }
    for (const p of w.players) p.vehicle = null;
    for (const { v } of this.units.values()) if (w.players.includes(v.player)) v.player.vehicle = v;
    w.vehicles = [...this.units.values()].map(u => u.v).filter(v => !v.boat);
    // Shells
    for (const [id, kind, team, x, y, z, a, b, c, drop, boom, bomb] of snap.shells || []) this.shells.set(id, { t: snap.t, from: V(x, y, z), go: V(a, b, c), drop, s: { id, kind, team, x, y, z, v: V(a, b, c), big: !!boom, boom, bomb: !!bomb } });
    for (const id of snap.ended || []) this.shells.delete(id);
    w.shells = [...this.shells.values()].map(o => o.s);
    if (snap.missiles) this.missiles = new Map(snap.missiles.map(([id, team, target, x, y, z, a, b, c, radar]) => [id, { t: snap.t, from: V(x, y, z), m: { id, team, target: find(target), radar, x, y, z, v: V(a, b, c) } }]));
    w.missiles = [...(this.missiles || new Map()).values()].map(o => o.m);
    if (snap.drones) this.drones = snap.drones.map(([id, team, owner, x, y, z, a, b, c, yaw, pitch, left]) => { const old = w.drones.find(d => d.id === id); return Object.assign(old || { id, team }, { owner: find(owner), from: V(x, y, z), v: V(a, b, c), x, y, z, yaw, pitch, left }); });
    w.drones = (this.drones || []).filter(d => d.owner); for (const o of w.vehicles) o.drone = null; for (const d of w.drones) d.owner.drone = d;
    if (snap.flares) w.flares = snap.flares.map(([id, x, y, z, a, b, c]) => ({ id, x, y, z, v: V(a, b, c) }));
    if (snap.smokes) w.smokes = snap.smokes.map(([id, x, y, z, born]) => ({ id, x, y, z, born, r: 0 }));
    // The battle
    if (snap.tickets) w.tickets = snap.tickets.map(n => n === null ? Infinity : n);
    if (snap.points) snap.points.forEach(([owner, prog], i) => Object.assign(w.points[i], { owner, prog }));
    if (snap.assault) { const moved = w.assault.now !== snap.assault[0]; [w.assault.now, w.assault.left] = snap.assault; if (moved && w.assault.now < 3) S.setBases(w); }
    if (snap.nests) snap.nests.forEach(([dead, yaw, pitch, belt, reload, hits, user], i) => { const n = w.nests[i]; Object.assign(n, { dead: !!dead, yaw, pitch, belt, reload, user: find(user) }); n.h.hits = hits; });
    if (snap.down) S.setDown(w, snap.down, snap.rubble);
    for (const [i, kills, deaths, assists, damage, score, bot] of snap.players || []) Object.assign(w.players[i], { kills, deaths, assists, damage, score, bot: !!bot });
    if (snap.you) { this.me.wait = snap.you.wait; this.me.shipReady = snap.you.ships; this.me.lastGo = snap.you.go; }
    if (snap.stand) [w.stand, w.left] = snap.stand;
    if (snap.over) w.over = snap.over;
    if (snap.events) w.events.push(...(first ? snap.events.filter(e => e.old || e.to !== undefined) : snap.events)); if (w.events.length > 400) w.events.splice(0, w.events.length - 400);
    for (const u of this.units.values()) { u.from = { ...u.pose }; u.to = null; }
    this.ready = null;
  }
  // Moves everything to where it is right now, between the last message and the next one
  glide() {
    const next = this.queue[0], w = this.world; if (!this.shown) return;
    if (next && this.ready !== next) { this.ready = next; for (const [id, d] of next.vs || []) { const u = this.units.get(id); if (u) { u.to = { ...u.from }; for (const k of POSE) if (k in d) u.to[k] = d[k]; if (Math.hypot(u.to.x - u.from.x, u.to.z - u.from.z) > 40) u.to = null; } } }
    const k = next ? Math.max(0, Math.min(1, (this.time - this.shown.t) / (next.t - this.shown.t || 1))) : 0;
    for (const u of this.units.values()) {
      const a = u.from, b = u.to || a, v = u.v;
      for (const key in b) {
        if (key === "X" || key === "Z") { const n = b[key].map((n, i) => mix(a[key] ? a[key][i] : n, n, k)), l = Math.hypot(...n) || 1; v[key] = V(n[0] / l, n[1] / l, n[2] / l); }
        else if (key === "turrets") v.turrets = b.turrets.map((n, i) => mix(a.turrets ? a.turrets[i] : n, n, k, true));
        else v[key] = mix(a[key], b[key], k, TURNS.has(key));
      }
      if (v.kind === "soldier" || v.kind === "ship") { v.Z = V(Math.sin(v.yaw), 0, Math.cos(v.yaw)); v.X = V(v.Z.z, 0, -v.Z.x); v.Y = V(0, 1, 0); } else v.Y = cross(v.Z, v.X);
    }
    for (const d of w.drones) { const to = next && next.drones && next.drones.find(o => o[0] === d.id); d.x = to ? mix(d.from.x, to[3], k) : d.from.x; d.y = to ? mix(d.from.y, to[4], k) : d.from.y; d.z = to ? mix(d.from.z, to[5], k) : d.from.z; }
    w.time = Math.max(w.time, this.time); S.setSmoke(w);
    for (const { t, from, go, drop, s } of this.shells.values()) { const d = Math.max(0, this.time - t); s.x = from.x + go.x * d; s.y = from.y + go.y * d - G * drop * d * d / 2; s.z = from.z + go.z * d; s.v.y = go.y - G * drop * d; }
    for (const { t, from, m } of (this.missiles || new Map()).values()) { const d = Math.max(0, Math.min(0.1, this.time - t)); m.x = from.x + m.v.x * d; m.y = from.y + m.v.y * d; m.z = from.z + m.v.z * d; }
  }
}
// What a player presses, checked before the rules see it
const KEYS = ["fire", "missile", "dodge", "boost", "flares", "repair", "reload", "scope", "grenade", "smoke", "drone"], WEAPONS = ["cannon", "mg", "rifle", "rocket"];
const point = (a, most) => a && [a.x, a.y, a.z].every(n => Number.isFinite(n) && Math.abs(n) <= most) ? V(a.x, a.y, a.z) : null;
function cleanInput(i) {
  const n = a => Math.max(-1, Math.min(1, Number.isFinite(a) ? a : 0)), o = { throttle: n(i && i.throttle), steer: n(i && i.steer), aim: point(i && i.aim, 5000), aimDir: point(i && i.aimDir, 1.01), weapon: i && WEAPONS.includes(i.weapon) ? i.weapon : "cannon" };
  if (o.aimDir && Math.hypot(o.aimDir.x, o.aimDir.y, o.aimDir.z) < 0.5) o.aimDir = null;
  for (const k of KEYS) o[k] = !!(i && i[k]);
  return o;
}
globalThis.Net = { Packer, Mirror, catchUp, cleanInput, KEYS, PORT: 8091, USUAL: 8090 };
if (typeof module !== "undefined") module.exports = globalThis.Net;
})();
