"use strict";
// Runs the multiplayer game on your own Wi-Fi. "Play together.command" starts this. It needs nothing else installed but Node.
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
require("./js/config.js"); const { createSimulation } = require("./js/sim.js"), Net = require("./js/net.js");
const PORT = +process.env.PORT || Net.PORT, USUAL = +(process.env.USUAL ?? (process.env.PORT ? 0 : Net.USUAL)), CFG = globalThis.CONFIG, HOME = __dirname;
const ONLINE = !!process.env.GAME_ORIGINS; // on the internet, not on your own Wi-Fi
// Nobody can use up the whole server. GAME_LIMITS can change these, for example {"battles":3}. Times are in seconds.
const LIMITS = { battles: 2, lines: 200, each: 10, rooms: 20, joins: 60, hello: 5, frames: 300, messages: 20, idle: 180, alone: 600, answer: 30, ...JSON.parse(process.env.GAME_LIMITS || "{}") };
// battles, lines (connections), rooms: for the whole server. each, joins: connections open, and new ones in a minute, from one address.
// hello: time to join after connecting. frames, messages: how many a second from one player (with, without the controls).
// idle: time without a key or the mouse. alone: the same for a host waiting alone. answer: time to answer "Are you still there?"

// ---------- The game's files, for the other computer's browser ----------
const TYPES = { ".mp3": "audio/mpeg", ".webp": "image/webp", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8" };
const files = (req, res) => {
  const no = code => { res.writeHead(code); res.end(); };
  if (ONLINE) return no(req.url === "/" ? 204 : 404); // the website has the files, so nobody can download them from here again and again
  let url; try { url = decodeURIComponent(req.url.split("?")[0]); } catch (e) { return no(400); }
  if (req.method !== "GET" && req.method !== "HEAD") return no(405);
  if (url === "/") url = "/index.html";
  if (!/^\/(index\.html|music\/[\w-]+\.mp3|pictures\/[\w-]+\.webp|js\/(models\/)?[\w-]+\.js|lib\/[\w.-]+\.js)$/.test(url)) return no(404); // only the game, nothing else on this computer
  const file = path.join(HOME, url);
  fs.stat(file, (err, s) => {
    if (err || !s.isFile()) return no(404);
    const tag = `"${s.size}-${Math.round(s.mtimeMs)}"`, head = { "Content-Type": TYPES[path.extname(file)], "Cache-Control": "no-cache", ETag: tag };
    if (url.startsWith("/js/models/") && /[?&]v=\d+(&|$)/.test(req.url)) head["Cache-Control"] = "public, max-age=2592000, immutable";
    if (req.headers["if-none-match"] === tag) { res.writeHead(304, head); return res.end(); }
    // Media players can request just the first bytes or seek within a track.
    let start = 0, end = s.size - 1;
    const music = url.startsWith("/music/");
    if (music) head["Accept-Ranges"] = "bytes";
    const range = music && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    if (range) {
      start = +range[1];
      if (range[2]) end = Math.min(end, +range[2]);
      if (start > end) { res.writeHead(416, { "Content-Range": "bytes */" + s.size }); return res.end(); }
      head["Content-Range"] = "bytes " + start + "-" + end + "/" + s.size;
    }
    res.writeHead(range ? 206 : 200, { ...head, "Content-Length": end - start + 1 }); if (req.method === "HEAD") return res.end();
    fs.createReadStream(file, range ? { start, end } : undefined).on("error", () => res.destroy()).pipe(res);
  });
};
// The page is also shared on the usual address, because browsers save coins and vehicles for each address.
const server = http.createServer(files), usual = http.createServer(files); let page = PORT;

// ---------- A small WebSocket, the open line between the game and each browser ----------
const nearby = ip => { ip = (ip || "").replace(/^::ffff:/, ""); return ip === "::1" || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) || /^f[cde]/i.test(ip); };
const MOST = 64 * 1024;
function openLine(req, socket, onText, onClose) {
  const key = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n\r\n`); socket.setNoDelay(true); socket.setTimeout(0);
  let data = Buffer.alloc(0), parts = [], open = true, heard = Date.now();
  // Each line may send so many a second. After a slow moment on the network, a few seconds' worth may come at once
  const allow = rate => { let left = rate * 4, at = Date.now(); return () => { const now = Date.now(); left = Math.min(rate * 4, left + (now - at) / 1000 * rate); at = now; return --left >= 0; }; };
  const frameOk = allow(LIMITS.frames), messageOk = allow(LIMITS.messages);
  const frame = (code, body) => {
    if (!open || socket.destroyed) return; if (socket.writableLength > 4 * 1024 * 1024) return socket.destroy(); const n = body.length, head = n < 126 ? Buffer.from([128 | code, n]) : n < 65536 ? Buffer.from([128 | code, 126, n >> 8, n & 255]) : Buffer.alloc(10);
    if (n >= 65536) { head[0] = 128 | code; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); } socket.write(Buffer.concat([head, body]));
  };
  const close = () => { if (!open) return; frame(8, Buffer.alloc(0)); open = false; clearInterval(beat); socket.end(); setTimeout(() => socket.destroy(), 1000).unref(); onClose(); };
  const beat = setInterval(() => { if (Date.now() - heard > 12000) { socket.destroy(); return; } frame(9, Buffer.alloc(0)); }, 3000);
  socket.on("data", chunk => {
    if (!open) return;
    heard = Date.now(); data = Buffer.concat([data, chunk]);
    while (open && data.length >= 2) {
      const code = data[0] & 15, end = data[0] & 128, masked = data[1] & 128; let n = data[1] & 127, at = 2;
      if (n === 126) { if (data.length < 4) return; n = data.readUInt16BE(2); at = 4; } else if (n === 127) return close();
      if (!masked || n > MOST) return close();
      if (data.length < at + 4 + n) return;
      const mask = data.subarray(at, at + 4), body = Buffer.from(data.subarray(at + 4, at + 4 + n)); for (let i = 0; i < n; i++) body[i] ^= mask[i & 3];
      data = data.subarray(at + 4 + n);
      if (!frameOk()) return close();
      if (code === 8) return close(); if (code === 9) { frame(10, body); continue; } if (code === 10) continue;
      parts.push(body); if (parts.length > 64 || parts.reduce((a, b) => a + b.length, 0) > MOST) return close();
      if (!end) continue;
      const text = Buffer.concat(parts).toString("utf8"); parts = []; let m; try { m = JSON.parse(text); } catch (e) { return close(); }
      if (!m || typeof m !== "object" || (m.type !== "input" && !messageOk())) return close();
      try { onText(m); } catch (e) { console.log(`  A bad message was thrown away: ${e.message}`); return close(); } // one player can never stop the game for everyone
    }
  });
  socket.on("end", () => socket.destroy()); // the other side is gone, even if it never said goodbye
  socket.on("error", () => {}); socket.on("close", () => { clearInterval(beat); if (open) { open = false; onClose(); } });
  return { send: m => frame(1, Buffer.from(JSON.stringify(m))), close, get full() { return socket.writableLength > 512 * 1024; } };
}

// ---------- Multiplayer rooms ----------
// seats: a player keeps their seat (and their battle) when their connection drops for a moment
const cleanName = (s, i) => String(s || "").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 14) || `Player ${i + 1}`;
const cleanLogo = s => typeof s === "string" && /^[a-z]{1,12}-[a-z]{1,12}$/.test(s) ? s : ""; // see js/logos.js
const cleanPaint = p => { const out = {}; for (const id in CFG.vehicles) { const a = p && typeof p === "object" && Object.hasOwn(p, id) ? p[id] : null, hex = c => /^#[0-9a-f]{6}$/i.test(c); if (a && hex(a.body) && hex(a.second) && typeof a.pattern === "string" && /^\w{1,20}$/.test(a.pattern)) out[id] = { body: a.body, second: a.second, pattern: a.pattern }; } return out; };
const addresses = () => { const ips = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === "IPv4" && !a.internal && nearby(a.address) && !a.address.startsWith("169.254.")).map(a => `http://${a.address}:${page}`); return ips.sort((a, b) => b.startsWith("http://192.") - a.startsWith("http://192.")); };
const rooms = new Map();
// The pages that show the list of open games. They get it again when something changes, at most 4 times a second
const watchers = new Set(); let telling = null, told = "";
const openGames = () => ({ type: "games", games: [...rooms.values()].map(r => r.card()).filter(Boolean).slice(0, 30) });
function tellWatchers() { if (!telling) telling = setTimeout(() => { telling = null; const list = openGames(), now = JSON.stringify(list); if (now === told) return; told = now; for (const w of watchers) if (!w.full) w.send(list); }, 250); }
// Short codes to share, without letters and numbers that look alike
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newCode() { let c; do c = Array.from({ length: 4 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(""); while (rooms.has(c)); return c; }
server.on("upgrade", (req, socket) => {
  const from = req.headers.origin; let ok = nearby(socket.remoteAddress) && !!req.headers["sec-websocket-key"] && /websocket/i.test(req.headers.upgrade || "");
  if (process.env.GAME_ORIGINS) {
    ok = process.env.GAME_ORIGINS.split("|").includes(from) &&
      !!req.headers["sec-websocket-key"] && /websocket/i.test(req.headers.upgrade || "");
  } else if (ok && from && from !== "null" && !from.startsWith("file:")) { try { ok = new URL(from).hostname === new URL("http://" + req.headers.host).hostname; } catch (e) { ok = false; } } // other websites may not connect
  if (!ok) return socket.destroy();
  const ip = addressOf(req, socket), mine = [...lines].filter(l => l.ip === ip).length, tries = joins.get(ip) || 0; joins.set(ip, tries + 1);
  const why = lines.size >= LIMITS.lines ? "server" : mine >= LIMITS.each || tries >= LIMITS.joins ? "address" : "";
  if (why) { // say why, but only to a few at a time
    if (refusing >= 50) return socket.destroy();
    refusing++; socket.on("close", () => refusing--); const no = openLine(req, socket, () => {}, () => {}); no.send({ type: "busy", why }); return no.close();
  }
  let room, seat; const about = { ip, began: Date.now(), active: Date.now(), asked: 0, watching: false, seat: () => seat && seat.line === line ? seat : null, room: () => room };
  const line = openLine(req, socket, m => {
    if (m.type !== "input") { about.active = Date.now(); about.asked = 0; }
    if (seat) {
      if (seat.line === line) room.hear(seat, m);
      return;
    }
    if (m.type === "watch") { about.watching = true; watchers.add(line); return line.send(openGames()); }
    if (m.type !== "hello") return;
    // want: "quick" (any public room), "create" (a new one), "join" (a code), or "back" (the connection dropped)
    let code = String(m.room || "").trim().toUpperCase();
    const how = ["quick", "create", "join", "back"].includes(m.want) ? m.want : code ? "join" : "quick";
    if (!m.key || !/^[A-Z0-9-]{0,16}$/.test(code)) return line.close();
    if (how === "quick") { const open = [...rooms.values()], r = open.find(r => r.isPublic() && r.knows(m.key)) || open.find(r => r.available()); code = r ? r.code : newCode(); }
    if (how === "create") code = newCode();
    room = rooms.get(code);
    if (!room) {
      if (!code || how === "join") { line.send({ type: "noroom" }); return line.close(); }
      if (rooms.size >= LIMITS.rooms) { line.send({ type: "busy", why: "server" }); return line.close(); }
      room = createRoom(code, { ...cleanMap(m), public: how === "quick" || m.public === true });
      rooms.set(code, room);
    }
    seat = room.sit(m, line);
  }, () => {
    lines.delete(about); watchers.delete(line);
    if (seat && seat.line === line) room.drop(seat);
  });
  about.line = line; line.ip = ip; lines.add(about);
});
// Everyone connected now, and how often each address connected in the last minute
const lines = new Set(), joins = new Map(); let refusing = 0;
setInterval(() => joins.clear(), 60000).unref();
// Online, Google adds the real address at the end. Anything before it could be made up. One home has many IPv6 addresses with the same start
function addressOf(req, socket) {
  const ip = (ONLINE ? String(req.headers["x-forwarded-for"] || "").split(",").pop().trim() : "") || String(socket.remoteAddress).replace(/^::ffff:/, "");
  return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
}
// Those who connect and do nothing, or walk away, make room for others
setInterval(() => {
  const now = Date.now(), end = l => { l.line.send({ type: "idle" }); l.line.close(); };
  for (const l of [...lines]) {
    const seat = l.seat(), quiet = (now - l.active) / 1000;
    if (!seat) { if ((now - l.began) / 1000 > (l.watching ? LIMITS.alone : LIMITS.hello)) end(l); continue; }
    if (l.asked) { if ((now - l.asked) / 1000 > LIMITS.answer) end(l); }
    else if (quiet > (l.room().waiting() ? LIMITS.alone : LIMITS.idle)) { l.asked = now; l.line.send({ type: "still", seconds: LIMITS.answer }); }
  }
}, 1000).unref();
for (const s of [server, usual]) { s.maxConnections = LIMITS.lines + 100; s.headersTimeout = 10000; s.requestTimeout = 20000; }

// The map the host chose, and which side the host's team is on
const cleanMap = m => typeof m.map === "string" && Object.hasOwn(CFG.maps, m.map) ? { map: m.map, side: ["attack", "defend"].includes(m.side) ? m.side : "random" } : {};
function createRoom(code, about) {
  function releaseIfEmpty() {
    if (!battle && !seats.some(s => s && s.line)) rooms.delete(code);
    tellWatchers();
  }

  let Sim; // Each active room needs its own mutable terrain and map state.
  const seats = Array(8).fill(null);
  const settings = { limit: 8, together: true, late: true, map: "", side: "random", ...about };
  let battle = null, host = null, order = 0;
  const online = () => seats.filter(s => s?.line);
  const teamOf = s => settings.together ? 0 : s.team;
  const available = () => settings.public && (!battle || settings.late) &&
    seats.filter(Boolean).length < settings.limit;

  function lobby() {
    const connected = online();
    const byAge = [...connected].sort((a, b) => a.order - b.order); // the one who has been here longest becomes the next host
    if (!host?.line) { const old = host; host = byAge[0]; if (old && host && old !== host) host.line.send({ type: "host", left: old.name }); }
    const players = seats.map(s => s && ({
      name: s.name, logo: s.logo, on: !!s.line, team: teamOf(s), host: s === host
    }));
    const info = {
      type: "lobby", room: code, ...settings, players, battle: !!battle,
      playing: seats.map(s => !!s?.inBattle), next: byAge.find(s => s !== host)?.name || "",
      addresses: process.env.GAME_ORIGINS ? [] : addresses()
    };
    for (const s of connected) s.line.send({ ...info, you: seats.indexOf(s) });
    tellWatchers();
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
    else if (m.type === "deploy") { if (!p) return; const from = ["airfield", "carrier", "boat"].includes(m.from) ? m.from : "airfield", ok = typeof m.vehicle === "string" && Object.hasOwn(CFG.vehicles, m.vehicle), r = ok ? Sim.deploy(w, p, m.vehicle, from) : { ok: false, reason: "Unknown vehicle" }; if (r.ok) { seat.input = null; seat.pressed = {}; } seat.line.send({ type: "deployed", ok: r.ok, reason: r.reason, id: p.vehicle ? p.vehicle.id : 0 }); }
    else if (m.type === "abandon") { if (p) Sim.abandon(w, p); }
    else if (m.type === "paint") { seat.paint = cleanPaint(m.paint); if (battle && seat.player) for (const o of seats) if (o && o !== seat && o.line && o.inBattle) o.line.send({ type: "paint", id: seat.player.id, paint: seat.paint }); }
    else if (m.type === "name") { seat.name = cleanName(m.name, seats.indexOf(seat)); lobby(); }
    else if (m.type === "settings" && seat === host && !battle) {
      if (Number.isInteger(m.limit) && m.limit >= Math.max(4, online().length) && m.limit <= 8)
        settings.limit = m.limit;
      for (const field of ["public", "late", "together"])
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
    const others = [...rooms.values()].map(r => r.fighting()).filter(Boolean), ip = seat.line.ip;
    if (others.length >= LIMITS.battles || others.includes(ip)) return seat.line.send({ type: "nobattle", why: others.includes(ip) ? "address" : "server" }); // one address can't take every battle
    const mine = teamOf(seat), attack = settings.side === "attack" || (settings.side !== "defend" && Math.random() < 0.5);
    Sim = createSimulation();
    const world = Sim.createWorld(settings.map, attack ? mine : 1 - mine);
    for (const s of online()) {
      s.player = Sim.addPlayer(world, { name: s.name, team: teamOf(s) });
      s.inBattle = true;
    }
    Sim.addBots(world, settings.limit);
    battle = { ip, world, attacker: world.assault ? world.assault.attacker : 0, time: performance.now(), empty: 0 };
    online().forEach(join); lobby(); log(); setImmediate(run);
  }
  function join(seat) {
    const w = battle.world, p = seat.player; if (p.bot) bot(seat, false); seat.input = null; seat.pressed = {}; seat.pack = new Net.Packer(w, p, Sim); seat.events = Net.catchUp(w);
    seat.line.send({ type: "start", map: w.map, attacker: battle.attacker, you: p.id, players: w.players.map(({ id, name, team, bot }) => ({ id, name, team, bot: !!bot })), paints: seats.filter(Boolean).map(s => [s.player.id, s.paint]) });
  }
  const STEP = 1000 / 60;
  function run() {
    const b = battle; if (!b) return; const now = performance.now(), w = b.world;
    if (now - b.time > 250) b.time = now - STEP; // the computer was busy or asleep: carry on from here
    while (now - b.time >= STEP && !w.over) {
      b.time += STEP;
      for (const s of seats) if (s && s.input && s.player && !s.player.bot) { Object.assign(s.player.input, s.input); for (const k in s.pressed) s.player.input[k] = true; s.pressed = {}; } // a quick tap always counts
      Sim.step(w, 1 / 60); const events = w.events; w.events = [];
      for (const s of seats) if (s && s.line && s.inBattle && s.pack) { s.events.push(...events); if (s.events.length > 600) s.events.splice(0, s.events.length - 600); }
      for (const s of seats) if (s && s.line && s.inBattle && s.pack && (!s.line.full || w.over)) { s.line.send({ type: "snap", s: s.pack.pack(s.events) }); s.events = []; }
    }
    b.empty = seats.some(s => s && s.line && s.inBattle) ? 0 : b.empty || now;
    if (w.over || (b.empty && now - b.empty > 60000)) { battle = null; Sim = null; seats.forEach((s, i) => { if (!s) return; Object.assign(s, { player: null, inBattle: false, pack: null }); if (!s.line) seats[i] = null; }); lobby(); log(); releaseIfEmpty(); return; }
    setTimeout(run, Math.max(1, b.time + STEP - performance.now()));
  }

  // ---------- What the window shows ----------
  let shown = "";
  function log() { const s = `  ${seats.filter(s => s && s.line).length} of ${settings.limit} players connected${battle ? `, fighting on ${CFG.maps[battle.world.map].name}` : ""}`; if (s !== shown) console.log(shown = s); }
  const isPublic = () => settings.public, knows = key => seats.some(s => s?.key === String(key).slice(0, 60));
  const fighting = () => battle && battle.ip, waiting = () => !battle && online().length < 2;
  return { fighting, waiting, sit, hear, drop, available, isPublic, knows, card, code };
}

server.on("error", e => { console.log(e.code === "EADDRINUSE" ? "\n  The multiplayer game is already on in another window.\n" : `\n  Something went wrong: ${e.message}\n`); process.exit(1); });
const isOn = port => new Promise(yes => { const c = require("net").connect(port, addresses().length ? new URL(addresses()[0]).hostname : "127.0.0.1", () => { c.destroy(); yes(true); }); c.on("error", () => yes(false)); });
usual.on("error", () => {}); // "Start server.command" may already share the game there
server.listen(PORT, async () => {
  if (USUAL) { if (!(await isOn(USUAL))) await new Promise(done => { usual.once("error", done); usual.listen(USUAL, done); }); if (await isOn(USUAL)) page = USUAL; }
  const list = addresses();
  console.log(`\n  Steelstorm: multiplayer game is on!\n\n  On this computer: open the game and click "Play together".\n  On the other computer (same Wi-Fi), open this in a browser:\n\n      ${list[0] || "(connect to Wi-Fi first, then start this again)"}\n\n  Keep this window open while you play. Close it to stop.\n`);
});
