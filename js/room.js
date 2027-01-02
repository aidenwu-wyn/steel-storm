"use strict";
// Rooms and battles for playing together. The Wi-Fi server (server.js) uses this, and so does the browser of a player who hosts over the internet (host.js).
(function () {
const CFG = globalThis.CONFIG, Net = globalThis.Net, createSimulation = typeof module !== "undefined" ? require("./sim.js").createSimulation : globalThis.createSimulation;
// hello, idle, alone, answer: see server.js
const cleanName = (s, i) => String(s || "").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 14) || `Player ${i + 1}`;
const cleanLogo = s => typeof s === "string" && /^[a-z]{1,12}-[a-z]{1,12}$/.test(s) ? s : ""; // see js/logos.js
const cleanPaint = p => { const out = {}; for (const id in CFG.vehicles) { const a = p && typeof p === "object" && Object.hasOwn(p, id) ? p[id] : null, hex = c => /^#[0-9a-f]{6}$/i.test(c); if (a && hex(a.body) && hex(a.second) && typeof a.pattern === "string" && /^\w{1,20}$/.test(a.pattern)) out[id] = { body: a.body, second: a.second, pattern: a.pattern }; } return out; };
// Short codes to share, without letters and numbers that look alike
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
// Each line may send so many a second. After a slow moment on the network, a few seconds' worth may come at once
const allow = rate => { let left = rate * 4, at = Date.now(); return () => { const now = Date.now(); left = Math.min(rate * 4, left + (now - at) / 1000 * rate); at = now; return --left >= 0; }; };
// Those who connect and do nothing, or walk away, make room for others
// asked: when they were asked if they are still there. room(): the room they are in. LIMITS: see server.js
const watchIdle = (lines, LIMITS) => setInterval(() => {
  const now = Date.now(), end = l => { l.line.send({ type: "idle" }); l.line.close(); };
  for (const l of [...lines]) {
    const seat = l.seat(), quiet = (now - l.active) / 1000;
    if (!seat) { if ((now - l.began) / 1000 > (l.watching ? LIMITS.alone : LIMITS.hello)) end(l); continue; }
    if (l.asked) { if ((now - l.asked) / 1000 > LIMITS.answer) end(l); }
    else if (quiet > (l.room().waiting() ? LIMITS.alone : LIMITS.idle)) { l.asked = now; l.line.send({ type: "still", seconds: LIMITS.answer }); }
  }
}, 1000);

// seats: a player keeps their seat (and their battle) when their connection drops for a moment
// The map the host chose, and which side the host's team is on
const cleanMap = m => typeof m.map === "string" && Object.hasOwn(CFG.maps, m.map) ? { map: m.map, side: ["attack", "defend"].includes(m.side) ? m.side : "random", difficulty: Object.hasOwn(CFG.difficulties, m.difficulty) ? m.difficulty : "normal" } : {};
// about: the settings it starts with. env: what is different between the Wi-Fi server (server.js) and a player's browser (host.js):
// closed() and changed() are called when the room is empty and when others should see it again. busy(ip) says why no battle can start, or "".
// addresses(): where others on the same Wi-Fi can join. hosted: the battle runs in the host's browser, so nobody else can take over.
function createRoom(code, about, env) {
  function releaseIfEmpty() {
    if (!battle && !seats.some(s => s && s.line)) env.closed();
    env.changed();
  }

  let Sim; // Each active room needs its own mutable terrain and map state.
  const seats = Array(8).fill(null);
  const settings = { limit: 8, together: true, allowUpgrades: false, late: true, map: "", side: "random", difficulty: "normal", ...about };
  let battle = null, host = null, order = 0;
  const online = () => seats.filter(s => s?.line);
  const teamOf = s => settings.together ? 0 : s.team;
  const available = () => settings.public && (!battle || settings.late) &&
    seats.filter(Boolean).length < settings.limit;

  function lobby() {
    const connected = online();
    const byAge = [...connected].sort((a, b) => a.order - b.order); // the one who has been here longest becomes the next host
    if (!host?.line && !(host && env.hosted)) { const old = host; host = byAge[0]; if (old && host && old !== host) host.line.send({ type: "host", left: old.name }); }
    const players = seats.map(s => s && ({
      name: s.name, logo: s.logo, on: !!s.line, team: teamOf(s), host: s === host
    }));
    const info = {
      type: "lobby", room: code, ...settings, players, battle: !!battle,
      playing: seats.map(s => !!s?.inBattle), hosted: !!env.hosted, next: env.hosted ? "" : byAge.find(s => s !== host)?.name || "",
      addresses: env.addresses()
    };
    for (const s of connected) s.line.send({ ...info, you: seats.indexOf(s) });
    env.changed();
  }
  // What others see in the list of open games. Private rooms are never in it
  function card() {
    if (!settings.public || !host?.line) return null;
    return { room: code, host: host.name, logo: host.logo, map: battle ? battle.world.map : settings.map, together: settings.together, count: seats.filter(Boolean).length, limit: settings.limit, battle: !!battle, open: available() };
  }

  function sit(m, line) {
    const key = String(m.key || "").slice(0, 60);
    let i = seats.findIndex(s => s?.key === key);
    if (i < 0) {
      if (seats.filter(Boolean).length >= settings.limit || (battle && !settings.late)) {
        line.send({ type: "full" });
        line.close();
        return null;
      }
      i = seats.indexOf(null);
      const team = online().filter(s => s.team === 0).length * 2 > online().length ? 1 : 0;
      seats[i] = { key, team, player: null, inBattle: false };
    }
    const seat = seats[i];
    clearTimeout(seat.expiry);
    if (seat.line) {
      const old = seat.line;
      seat.line = null;
      old.send({ type: "moved" });
      old.close();
    }
    Object.assign(seat, { line, order: ++order, name: cleanName(m.name, i), logo: cleanLogo(m.logo),
      paint: cleanPaint(m.paint), input: null, pressed: {} });
    if (battle) {
      if (!seat.player) {
        seat.player = battle.world.players.find(p => p.team === teamOf(seat) && p.bot &&
          !seats.some(other => other?.player === p));
        Object.assign(seat.player, {
          name: seat.name, kills: 0, deaths: 0, assists: 0, damage: 0, score: 0
        });
        seat.inBattle = true;
        for (const other of online()) {
          if (other.inBattle && other !== seat) other.line.send({
            type: "occupant", id: seat.player.id, name: seat.name, paint: seat.paint
          });
        }
      }
      if (seat.inBattle) join(seat);
    }
    lobby();
    log();
    return seat;
  }

  function drop(seat) {
    seat.line = null;
    if (battle && seat.player) {
      bot(seat, true);
      seat.expiry = setTimeout(() => {
        const i = seats.indexOf(seat);
        if (i < 0 || seat.line) return;
        seats[i] = null;
        lobby();
        releaseIfEmpty();
      }, 60000);
    } else seats[seats.indexOf(seat)] = null;
    lobby();
    log();
    releaseIfEmpty();
  }
  // While a player is away, a bot drives for them
  function bot(seat, on) { const p = seat.player; p.bot = on; p.brain = {}; p.next = null; Object.assign(p.input, Net.cleanInput(null)); if (p.vehicle && p.vehicle.kind === "soldier") p.input.weapon = "rifle"; seat.pack = null; seat.events = []; }
  function hear(seat, m) {
    const p = battle && seat.inBattle ? seat.player : null, w = battle && battle.world;
    if (m.type === "input") { if (p) { seat.input = Net.cleanInput(m.i); for (const k of Net.KEYS) if (seat.input[k]) seat.pressed[k] = true; } }
    else if (m.type === "deploy") {
      if (!p) return;
      const from = ["airfield", "carrier", "boat"].includes(m.from) ? m.from : "airfield";
      const ok = typeof m.vehicle === "string" && Object.hasOwn(CFG.vehicles, m.vehicle);
      p.upgrades = null;
      if (ok && settings.allowUpgrades && m.levels) {
        const levels = Object.fromEntries(Sim.UPGRADES.map(stat => [stat, Sim.upgradeLevel(m.levels, stat)]));
        p.upgrades = { [m.vehicle]: levels };
      }
      const r = ok ? Sim.deploy(w, p, m.vehicle, from) : { ok: false, reason: "Unknown vehicle" };
      if (r.ok) { seat.input = null; seat.pressed = {}; }
      seat.line.send({ type: "deployed", ok: r.ok, reason: r.reason, id: p.vehicle ? p.vehicle.id : 0 });
    }
    else if (m.type === "abandon") { if (p) Sim.abandon(w, p); }
    else if (m.type === "paint") { seat.paint = cleanPaint(m.paint); if (battle && seat.player) for (const o of seats) if (o && o !== seat && o.line && o.inBattle) o.line.send({ type: "paint", id: seat.player.id, paint: seat.paint }); }
    else if (m.type === "name") { seat.name = cleanName(m.name, seats.indexOf(seat)); lobby(); }
    else if (m.type === "settings" && seat === host && !battle) {
      if (Number.isInteger(m.limit) && m.limit >= Math.max(4, online().length) && m.limit <= 8)
        settings.limit = m.limit;
      for (const field of ["public", "late", "together", "allowUpgrades"])
        if (typeof m[field] === "boolean") settings[field] = m[field];
      Object.assign(settings, cleanMap(m));
      lobby();
    }
    else if (m.type === "team" && !battle && !settings.together && [0, 1].includes(m.team)) {
      seat.team = m.team;
      lobby();
    }
    else if (m.type === "start") start(seat);
    else if (m.type === "leave") { if (p) { seat.inBattle = false; bot(seat, true); lobby(); } }
    else if (m.type === "join") { if (battle && seat.player && !seat.inBattle) { seat.inBattle = true; join(seat); lobby(); } }
  }

  // ---------- The battle ----------
  function start(seat) {
    if (battle || seat !== host || online().length < 2) return lobby();
    if (!settings.map) return lobby();
    const ip = seat.line.ip || "host", why = env.busy(ip); if (why) return seat.line.send({ type: "nobattle", why });
    const mine = teamOf(seat), attack = settings.side === "attack" || (settings.side !== "defend" && Math.random() < 0.5);
    Sim = createSimulation();
    const world = Sim.createWorld(settings.map, attack ? mine : 1 - mine);
    world.difficulty = settings.difficulty;
    for (const s of online()) {
      s.player = Sim.addPlayer(world, { name: s.name, team: teamOf(s) });
      s.inBattle = true;
    }
    Sim.addBots(world, settings.limit);
    battle = { ip, world, attacker: world.assault ? world.assault.attacker : 0, time: performance.now(), empty: 0, steps: 0 };
    online().forEach(join); lobby(); log(); setTimeout(run, 0);
  }
  function join(seat) {
    const w = battle.world, p = seat.player; if (p.bot) bot(seat, false); seat.input = null; seat.pressed = {}; seat.pack = new Net.Packer(w, p, Sim); seat.events = Net.catchUp(w);
    seat.line.send({ type: "start", allowUpgrades: settings.allowUpgrades, map: w.map, attacker: battle.attacker, you: p.id, players: w.players.map(({ id, name, team, bot }) => ({ id, name, team, bot: !!bot })), paints: seats.filter(Boolean).map(s => [s.player.id, s.paint]) });
  }
  const STEP = 1000 / 60; // a slow line (over the internet) gets every second message, so the host sends half as much
  function run() {
    const b = battle; if (!b) return; const now = performance.now(), w = b.world;
    if (now - b.time > 250) b.time = now - STEP; // the computer was busy or asleep: carry on from here
    while (now - b.time >= STEP && !w.over) {
      b.time += STEP; b.steps++;
      for (const s of seats) if (s && s.input && s.player && !s.player.bot) { Object.assign(s.player.input, s.input); for (const k in s.pressed) s.player.input[k] = true; s.pressed = {}; } // a quick tap always counts
      Sim.step(w, 1 / 60); const events = w.events; w.events = [];
      for (const s of seats) if (s && s.line && s.inBattle && s.pack) { s.events.push(...events); if (s.events.length > 600) s.events.splice(0, s.events.length - 600); }
      for (const s of seats) if (s && s.line && s.inBattle && s.pack && (w.over || (!s.line.full && !(s.line.slow && b.steps % 2)))) { s.line.send({ type: "snap", s: s.pack.pack(s.events) }); s.events = []; }
    }
    b.empty = seats.some(s => s && s.line && s.inBattle) ? 0 : b.empty || now;
    if (w.over || (b.empty && now - b.empty > 60000)) { battle = null; Sim = null; seats.forEach((s, i) => { if (!s) return; Object.assign(s, { player: null, inBattle: false, pack: null }); if (!s.line) seats[i] = null; }); lobby(); log(); releaseIfEmpty(); return; }
    setTimeout(run, Math.max(1, b.time + STEP - performance.now()));
  }

  // ---------- What the window shows ----------
  let shown = "";
  function log() { const s = `  ${seats.filter(s => s && s.line).length} of ${settings.limit} players connected${battle ? `, fighting on ${CFG.maps[battle.world.map].name}` : ""}`; if (s !== shown) env.say(shown = s); }
  const isPublic = () => settings.public, knows = key => seats.some(s => s?.key === String(key).slice(0, 60));
  const fighting = () => battle && battle.ip, waiting = () => !battle && online().length < 2;
  return { fighting, waiting, sit, hear, drop, available, isPublic, knows, card, code };
}

globalThis.Rooms = { createRoom, cleanMap, cleanName, watchIdle, allow, LETTERS };
if (typeof module !== "undefined") module.exports = globalThis.Rooms;
})();
