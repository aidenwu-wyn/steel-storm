"use strict";
// Controls, menus, on-screen display, sound, and the main loop.
(function () {
const { V, add, sub, dot, norm, dist, flat, clamp } = Sim.vec, $ = id => document.getElementById(id);
const hud = $("hud"), ctx = hud.getContext("2d"), FONT = '"Avenir Next Condensed", "Arial Narrow", Arial, sans-serif';
let world, me, mode = "title", choice = "medium", keys = {}, buttons = {}, W = 0, H = 0;
let look = { yaw: 0, pitch: -0.12 }, zoom = false, cam = V(0, 60, -200), camDir = V(0, 0, 1), aimAt = null, shake = 0, lastPos = V(0, 0, 0);
let messages = [], feed = [], hitMark = 0, planeFov = 68, hits = [], spotted = new Set(), spotTimer = 0, home = false;

// ---------- Sound (made with code) ----------
let audio = null, noiseBuffer, engine, muted = false;
function startAudio() {
  try {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const d = noiseBuffer.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const o = audio.createOscillator(), f = audio.createBiquadFilter(), g = audio.createGain();
      o.type = "sawtooth"; f.type = "lowpass"; f.frequency.value = 220; g.gain.value = 0; o.connect(f).connect(g).connect(audio.destination); o.start(); engine = { o, g };
    }
    audio.resume();
  } catch (e) { audio = null; }
}
function noise(length, freq, volume) {
  if (!audio || muted || volume < 0.008) return;
  const t = audio.currentTime, s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = noiseBuffer; f.type = "lowpass"; f.frequency.value = freq; g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + length);
  s.connect(f).connect(g).connect(audio.destination); s.start(t, Math.random() * 0.2, length);
}
function tone(from, to, length, volume) {
  if (!audio || muted) return;
  const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
  o.type = "triangle"; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + length); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + length);
}

// ---------- Screens and the vehicle menu ----------
const HELP = [["W A S D", "Drive the tank"], ["Mouse", "Aim, or steer the plane"], ["Left click", "Fire"], ["1 / 2", "Cannon / machine gun (tank)"], ["Right click", "Zoom in (tank)"], ["F (hold)", "Repair while stopped (tank)"],
  ["W / S", "Plane speed up / down"], ["Space", "Roll to dodge missiles (plane)"], ["Left Shift", "Hold to boost (plane)"], ["F", "Fire a missile once locked on (plane)"], ["Esc", "Free the mouse, change vehicle at base"], ["M", "Mute"]];
$("help").innerHTML = $("help2").innerHTML = HELP.map(([k, t]) => `<div><b>${k}</b><span>${t}</span></div>`).join("");
$("cards").innerHTML = Object.entries(CONFIG.vehicles).map(([id, v]) => `<button class="card" data-id="${id}"><h2>${v.name}</h2>${v.role}<br>${v.about}
  <dl>${Object.entries(v.stats).map(([k, s]) => `<dt>${k}</dt><dd>${s}</dd>`).join("")}</dl></button>`).join("");
function show(m) {
  mode = m; askAbandon = false; keys = {}; buttons = {}; zoom = false;
  for (const s of ["title", "menu", "paused", "end"]) $(s).hidden = s !== m;
  if (m !== "play" && document.pointerLockElement) document.exitPointerLock();
  if (m === "menu") pickCard(choice);
  if (m === "menu" || m === "paused") refreshScreens();
}
function pickCard(id) { choice = id; for (const c of $("cards").children) c.setAttribute("aria-pressed", c.dataset.id === id); }
let askAbandon = false; // true while asking "are you sure?"
function refreshScreens() {
  if (!me) return;
  const ok = Sim.canChange(me);
  if (mode === "menu") {
    if (!ok) return show("paused"); // no longer at base
    const wait = me.wait;
    $("deploy").disabled = wait > 0; $("deploy").textContent = wait > 0 ? `Ready in ${Math.ceil(wait)}` : "Deploy";
    $("back").hidden = !me.vehicle;
    $("menuNote").textContent = me.vehicle ? "The battle keeps going while you choose." : me.deaths ? "You lost your vehicle. Pick your next one." : "Pick a vehicle to join the battle.";
  }
  if (mode === "paused") {
    $("change").disabled = !ok;
    $("changeNote").textContent = ok ? "You are at base, so you can change vehicle now." : me.vehicle.kind === "tank" ? "To change vehicle, stop inside your base circle." : "To change vehicle, land at your airfield and stop.";
    const far = Sim.canAbandon(world, me);
    if (!far) askAbandon = false;
    const tank = !!me.vehicle && me.vehicle.kind === "tank";
    $("abandon").hidden = !tank || askAbandon; $("abandon").disabled = !far; $("abandonAsk").hidden = !askAbandon;
    $("abandonText").textContent = `Abandon your tank? You will wait ${CONFIG.battle.respawn} seconds for a new vehicle.`;
    if (far) $("changeNote").textContent += " Or you can abandon your tank.";
    else if (tank) $("changeNote").textContent += ` To abandon your tank, drive ${Math.max(1, Math.ceil(CONFIG.abandonDistance - flat(me.vehicle, Sim.map.BASES[me.team])))} m farther from base.`;
  }
}
function play() { show("play"); grabMouse(); }
function grabMouse() {
  try { const r = $("view").requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {}
}
function newBattle() {
  startAudio(); world = Sim.createWorld(); me = Sim.addPlayer(world, { name: "You", team: 0 }); Sim.addBots(world);
  messages = []; feed = []; hits = []; View.newWorld(); look = { yaw: 0, pitch: -0.12 }; lastPos = V(0, 0, -500); show("menu");
}
$("start").onclick = $("again").onclick = newBattle;
$("resume").onclick = () => me.vehicle ? play() : show("menu");
$("change").onclick = () => { if (Sim.canChange(me)) show("menu"); };
$("abandon").onclick = () => { askAbandon = true; refreshScreens(); $("abandonNo").focus(); };
$("abandonNo").onclick = () => { askAbandon = false; refreshScreens(); };
$("abandonYes").onclick = () => { if (Sim.abandon(world, me)) show("menu"); else refreshScreens(); };
$("back").onclick = () => { if (me.vehicle) play(); };
$("cards").onclick = e => { const c = e.target.closest(".card"); if (c) { pickCard(c.dataset.id); refreshScreens(); } };
$("deploy").onclick = () => {
  const r = Sim.deploy(world, me, choice);
  if (!r.ok) { $("menuNote").textContent = r.reason; return; }
  hits = []; look = { yaw: me.vehicle.yaw, pitch: me.vehicle.kind === "tank" ? -0.12 : 0 }; cam = null; play();
  message(me.vehicle.kind === "tank" ? "Drive to a point and capture it" : "Hold W for power, then aim up to take off", true);
};
let locked = false;
document.addEventListener("pointerlockchange", () => {
  const had = locked; locked = !!document.pointerLockElement;
  if (had && !locked && mode === "play") show("paused");
  if (locked && mode !== "play") document.exitPointerLock(); // the lock arrived after a menu opened
});

// ---------- Input ----------
addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (mode === "play" && /^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (e.code === "KeyM" && !e.repeat) muted = !muted;
  if (e.code === "Escape" && mode === "play") show("paused");
  if (mode === "play" && !e.repeat) {
    if (e.code === "Digit1" || e.code === "Numpad1") pickWeapon("cannon");
    if (e.code === "Digit2" || e.code === "Numpad2") pickWeapon("mg");
  }
  if (mode === "play") keys[e.code] = true;
});
addEventListener("keyup", e => { keys[e.code] = false; });
addEventListener("blur", () => { keys = {}; buttons = {}; });
addEventListener("mousedown", e => { if (mode === "play") { if (!document.pointerLockElement) grabMouse(); buttons[e.button] = true; if (e.button === 2) zoom = !zoom; } });
addEventListener("mouseup", e => { buttons[e.button] = false; });
addEventListener("contextmenu", e => e.preventDefault());
addEventListener("mousemove", e => {
  if (mode !== "play") return;
  const s = zoom ? 0.0006 : 0.0022;
  look.yaw -= clamp(e.movementX, -200, 200) * s;
  const plane = me.vehicle && me.vehicle.kind === "plane";
  look.pitch = clamp(look.pitch - clamp(e.movementY, -200, 200) * s, plane ? -1.2 : -0.7, plane ? 1.2 : 0.4);
});
function pickWeapon(weapon) {
  const v = me.vehicle;
  if (!v || v.kind !== "tank" || me.input.weapon === weapon) return;
  me.input.weapon = weapon; tone(700, 420, 0.07, 0.08);
}
const lookDir = () => V(Math.sin(look.yaw) * Math.cos(look.pitch), Math.sin(look.pitch), Math.cos(look.yaw) * Math.cos(look.pitch));
function readInput() {
  const v = me.vehicle, i = me.input, on = mode === "play", k = (a, b) => on && (keys[a] || keys[b]) ? 1 : 0;
  if (!v) return;
  i.throttle = k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown"); i.steer = k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft");
  i.fire = on && !!buttons[0]; i.repair = !!k("KeyF"); i.missile = !!k("KeyF"); i.dodge = !!k("Space"); i.boost = !!k("ShiftLeft");
  i.aimDir = lookDir(); i.aim = v.kind === "tank" ? aimAt : null;
}

// ---------- Camera ----------
// Enemy planes the tank machine gun can reach, and where to aim so the bullets meet them.
const isTarget = (o, v) => o.kind === "plane" && !o.ground && o.team !== v.team && spotted.has(o.id) && dist(o, v) < 700;
const leadPoint = (o, v) => add(o, o.Z, o.speed * dist(o, v) / v.spec.mg.speed);
function moveCamera(dt) {
  const v = me && me.vehicle; let pos, dir = lookDir(), fov = 65, focus;
  if (!v) {
    if (mode === "title" || !me) { const a = performance.now() / 14000; pos = V(Math.sin(a) * 170, 62, Math.cos(a) * 170); dir = norm(sub(V(0, 8, 0), pos)); focus = V(0, 0, 0); }
    else { pos = add(lastPos, V(-Math.sin(look.yaw) * 45, 28, -Math.cos(look.yaw) * 45)); dir = norm(sub(add(lastPos, V(0, 3, 0)), pos)); focus = lastPos; }
  } else if (v.kind === "tank") {
    if (zoom) { pos = add(v, V(0, 3.1, 0)); fov = 18; }
    else pos = add(add(v, V(0, 5.2, 0)), dir, -13);
    focus = v; lastPos = V(v.x, v.y, v.z);
  } else {
    pos = add(add(v, dir, -19), V(0, 4.5, 0)); fov = planeFov += ((v.boosting ? 82 : 68) - planeFov) * (1 - Math.exp(-5 * dt)); focus = v; lastPos = V(v.x, v.y, v.z);
  }
  pos.y = Math.max(pos.y, Sim.height(pos.x, pos.z) + 1.2);
  shake *= Math.exp(-6 * dt);
  cam = pos; camDir = dir;
  View.look(add(pos, V((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0)), dir, fov, focus);
  if (v && v.kind === "tank") {
    const skip = zoom ? 3 : 16, from = add(pos, dir, skip); // start past our own tank
    aimAt = Sim.raycast(world, from, dir, 900, v.id); aimAt = { ...aimAt.point, sky: aimAt.sky, range: aimAt.dist, vehicle: aimAt.vehicle };
    // With the machine gun, line the bullets up with the crosshair at the distance of the plane being aimed at.
    if (v.weapon === "mg") {
      let far = aimAt.sky ? 400 : Infinity, near = 0.25;
      for (const o of world.vehicles) if (isTarget(o, v)) {
        const to = sub(leadPoint(o, v), pos), angle = Math.acos(clamp(dot(norm(to), dir), -1, 1));
        if (angle < near) { near = angle; far = Math.hypot(to.x, to.y, to.z); }
      }
      if (far < aimAt.range + skip) Object.assign(aimAt, add(pos, dir, far));
    }
  }
}

// ---------- On-screen display ----------
function message(text, good) { messages.unshift({ text, good, life: 2.6 }); messages.length = Math.min(messages.length, 4); }
function handle(e) {
  View.event(e);
  const d = e.x === undefined || !cam ? 0 : dist(e, cam), loud = 1 / (1 + (d / 60) ** 2);
  if (e.type === "message" && e.to === me.id) { message(e.text, e.good); if (e.good) tone(520, 760, 0.1, 0.08); else tone(260, 160, 0.14, 0.09); }
  if (e.type === "destroyed") {
    feed.unshift({ text: e.text, team: e.team, life: 7 }); feed.length = Math.min(feed.length, 5); noise(1.1, 380, 0.7 * loud); shake = Math.max(shake, 1.2 * loud);
    if (e.by === me.id) { message("Enemy destroyed! +100", true); tone(440, 880, 0.3, 0.16); }
    if (e.victim === me.id) setTimeout(() => { if (!me.vehicle && !world.over && mode !== "title") show("menu"); }, 1300);
  }
  if (e.type === "secondWind") {
    feed.unshift({ text: `${e.name} got a second wind`, team: e.team, life: 7 }); feed.length = Math.min(feed.length, 5); noise(1.1, 380, 0.7 * loud); shake = Math.max(shake, 1.2 * loud);
    if (e.to === me.id) { message("Second wind! You're back, but 25% weaker", true); tone(330, 990, 0.5, 0.18); }
    if (e.by === me.id) message("They got a second wind! Hit them again", false);
  }
  if (e.type === "collapse") { noise(1.6, 260, 0.8 * loud); shake = Math.max(shake, 1.2 * loud); }
  if (e.type === "blast") { noise(0.4 + e.size * 0.15, 500, Math.min(0.6, 0.2 * e.size) * loud); shake = Math.max(shake, e.size * 0.3 * loud); }
  if (e.type === "cannon") { noise(0.5, 700, 0.5 * loud); if (me.vehicle && e.id === me.vehicle.id) shake = 0.5; }
  if (e.type === "mg") noise(0.05, 2200, 0.13 * loud);
  if (e.type === "bounce") tone(1500, 500, 0.25, 0.14 * loud);
  if (e.type === "spark" && e.by === me.id && e.hit) hitMark = 0.15;
  if (e.type === "missile") noise(0.9, 1300, 0.4 * loud);
  if (e.type === "lock" && e.to === me.id) tone(1100, 1100, 0.22, 0.12);
  if (e.type === "hurt" && e.to === me.id) {
    const same = hits.find(h => h.hurt === e.hurt && Math.cos(h.angle - e.angle) > 0.9); // many bullets from one place share a mark
    if (same) { same.angle = e.angle; same.life = 1.1; } else hits.push({ angle: e.angle, hurt: e.hurt, life: 1.1 });
    noise(0.08, e.hurt ? 450 : 1800, e.hurt ? 0.3 : 0.1);
  }
  if (e.type === "boost") noise(1.2, 1000, 0.4 * loud);
  if (e.type === "roll") noise(0.6, 900, 0.3 * loud);
  if (e.type === "capture") message(`${e.team === me.team ? "Your team" : "The enemy"} captured ${e.name}`, e.team === me.team);
}
const COL = View.TEAM;
function text(s, x, y, size, color, align = "left", bold = true) {
  ctx.font = `${bold ? "bold " : ""}${size}px ${FONT}`; ctx.textAlign = align; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(15,20,24,.65)"; ctx.lineJoin = "round"; ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y);
}
function ring(x, y, r, color, width = 2) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); }
function drawHud(dt) {
  ctx.clearRect(0, 0, W, H);
  if (!me || mode === "title") return;
  const v = me.vehicle, eye = v ? add(v, V(0, 3, 0)) : cam;
  // Tickets and points
  text(Math.ceil(world.tickets[0]), W / 2 - 110, 42, 32, COL[0], "right"); text(Math.ceil(world.tickets[1]), W / 2 + 110, 42, 32, COL[1]);
  world.points.forEach((q, i) => {
    const x = W / 2 + (i - 1) * 58, y = 32, c = q.owner < 0 ? "#f3f1e7" : COL[q.owner];
    ctx.fillStyle = "rgba(20,28,33,.6)"; ctx.beginPath(); ctx.arc(x, y, 21, 0, 7); ctx.fill();
    ctx.strokeStyle = q.prog > 0 ? COL[0] : COL[1]; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.abs(q.prog)); ctx.stroke();
    text(q.name, x, y + 8, 23, c, "center");
    const p = View.project(V(q.x, 22, q.z));
    if (p.front && v) { text(q.name, p.x, p.y, 20, c, "center"); text(`${Math.round(flat(q, v))} m`, p.x, p.y + 16, 14, c, "center", false); }
  });
  // Names over vehicles
  if ((spotTimer -= dt) <= 0) {
    spotTimer = 0.25; spotted.clear();
    for (const o of world.vehicles) if (o.team === me.team || (dist(o, eye) < (o.kind === "plane" || (v && v.kind === "plane") ? 800 : 480) && Sim.canSee(eye, add(o, V(0, 2.4, 0))))) spotted.add(o.id);
  }
  for (const o of world.vehicles) {
    if (o === v || !spotted.has(o.id)) continue;
    const p = View.project(add(o, V(0, o.kind === "tank" ? 5 : 4, 0)));
    if (!p.front) continue;
    text(o.player.name, p.x, p.y - 7, 15, COL[o.team], "center"); 
    if (o.team !== me.team) text(`${Math.round(dist(o, eye))} m`, p.x, p.y + 8, 13, COL[o.team], "center", false);
  }
  if (v) v.kind === "tank" ? tankHud(v) : planeHud(v);
  // Small curved marks near the crosshair point to where a hit came from. Red hurt you, white did not.
  hits = hits.filter(h => (h.life -= dt) > 0);
  if (v) for (const h of hits) {
    const a = -Math.PI / 2 - (h.angle - look.yaw);
    ctx.globalAlpha = Math.min(1, h.life * 1.6); ctx.lineCap = "round";
    for (const [color, width] of [["rgba(15,20,24,.55)", 9], [h.hurt ? "#ff4a30" : "#f3f1e7", 5]]) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(W / 2, H / 2, 72, a - 0.3, a + 0.3); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.lineCap = "butt";
  }
  if (hitMark > 0) { hitMark -= dt; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { ctx.beginPath(); ctx.moveTo(W / 2 + a * 9, H / 2 + b * 9); ctx.lineTo(W / 2 + a * 17, H / 2 + b * 17); ctx.stroke(); } }
  messages.forEach((m, i) => { m.life -= dt; ctx.globalAlpha = clamp(m.life * 2, 0, 1); text(m.text, W / 2, H * 0.15 + i * 27, i ? 19 : 24, m.good ? "#d6f0a4" : "#ffb199", "center"); });
  feed.forEach((m, i) => { m.life -= dt; ctx.globalAlpha = clamp(m.life, 0, 1); text(m.text, 18, 34 + i * 22, 17, m.team < 0 ? "#f3f1e7" : COL[m.team]); });
  ctx.globalAlpha = 1; messages = messages.filter(m => m.life > 0); feed = feed.filter(m => m.life > 0);
  minimap(v);
}
function parts(v, extra) {
  const list = Object.entries(v.parts), y = H - 34 - list.length * 21;
  extra.forEach((s, i) => { const [label, color] = [].concat(s); text(label, 20, y - 12 - (extra.length - 1 - i) * 25, 21, color || "#f3f1e7"); });
  list.forEach(([k, h], i) => {
    const c = v.broken[k] ? "#ff7657" : h < 50 ? "#ffc861" : "#b9d98a";
    text(k[0].toUpperCase() + k.slice(1), 20, y + 16 + i * 21, 16, c); ctx.fillStyle = "rgba(20,28,33,.6)"; ctx.fillRect(82, y + 6 + i * 21, 100, 9); ctx.fillStyle = c; ctx.fillRect(82, y + 6 + i * 21, h, 9);
    if (v.broken[k]) text("Broken", 190, y + 16 + i * 21, 15, c);
  });
}
function tankHud(v) {
  const x = W / 2, y = H / 2, mg = v.weapon === "mg", ready = mg ? v.mgAmmo > 0 : v.cool <= 0;
  ctx.strokeStyle = "#f3f1e7"; ctx.lineWidth = 2; ctx.beginPath();
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1]]) { ctx.moveTo(x + a * 6, y + b * 6); ctx.lineTo(x + a * (zoom ? 60 : 16), y + b * (zoom ? 60 : 16)); } ctx.stroke();
  if (aimAt && !aimAt.sky) text(`${Math.round(aimAt.range)} m`, x + 24, y + 30, 15, "#f3f1e7", "left", false);
  // Circle: where the gun is really pointing
  const from = add(v, Sim.toWorld(v, V(0, 2.5, 0))), d = aimAt ? Math.max(20, dist(aimAt, from)) : 300, g = Sim.gunDir(v), hit = add(from, g, d);
  hit.y -= CONFIG.gravity * d * d / (2 * Sim.tankGun(v).speed ** 2);
  const p = View.project(hit); if (p.front) ring(p.x, p.y, 9, !mg && v.broken.gun ? "#ff7657" : ready ? "#b9f07c" : "#ffc861", 3);
  // Put the crosshair on the orange circle to hit a moving plane
  if (mg) {
    const planes = world.vehicles.filter(o => isTarget(o, v));
    for (const o of planes) {
      const q = View.project(leadPoint(o, v)); if (!q.front) continue;
      ring(q.x, q.y, 14, "rgba(15,20,24,.6)", 7); ring(q.x, q.y, 14, "#ff9d2e", 4); text("Aim here", q.x, q.y + 32, 15, "#ff9d2e", "center");
    }
    if (!planes.length) text("No enemy planes in range", x, y + 62, 16, "#ffc861", "center");
  }
  if (!mg && v.cool > 0 && v.reload) { ctx.strokeStyle = "#ffc861"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 30, -Math.PI / 2, -Math.PI / 2 + 6.283 * (1 - v.cool / v.reload)); ctx.stroke(); }
  const wind = v.spec.secondWind ? [v.revived ? ["Second wind used: 25% weaker", "#ffc861"] : ["Second wind ready", "#b9f07c"]] : [];
  parts(v, [...wind, `${Math.abs(v.speed * 3.6).toFixed(0)} km/h`, `Crew ${v.crew} / ${v.spec.crew}`,
    [`1  Cannon ${v.ammo}${mg && v.cool > 0 ? "  (reloading)" : ""}`, mg ? "#9aa5a8" : "#b9f07c"], [`2  Machine gun ${v.mgAmmo}`, mg ? "#b9f07c" : "#9aa5a8"]]);
  if (v.offArc) text(v.broken.tracks || v.broken.engine ? "Can't turn to aim until you repair" : v.speed > 2 || v.speed < -2 ? "No turret: stop or steer to aim there" : "Turning to aim...", x, y + 86, 16, "#ffc861", "center");
  if (v.repairing) text("Repairing...", x, H * 0.6, 24, "#ffc861", "center");
  else if (Object.values(v.broken).some(Boolean)) text("Stop and hold F to repair", x, H * 0.6, 22, "#ffc861", "center");
  if (home) text("At base: press Esc to change vehicle", x, H - 26, 20, "#f3f1e7", "center");
  else if (Sim.canAbandon(world, me)) text("Far from base: press Esc to abandon tank", x, H - 26, 20, "#f3f1e7", "center");
}
function planeHud(v) {
  ring(W / 2, H / 2, 13, "#f3f1e7"); ctx.fillStyle = "#f3f1e7"; ctx.fillRect(W / 2 - 1.5, H / 2 - 1.5, 3, 3);
  const nose = View.project(add(v, v.Z, 350));
  if (nose.front) { ctx.strokeStyle = "#b9f07c"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(nose.x - 14, nose.y); ctx.lineTo(nose.x + 14, nose.y); ctx.moveTo(nose.x, nose.y - 14); ctx.lineTo(nose.x, nose.y + 14); ctx.stroke(); }
  // Aim the green cross at the orange circle to hit a moving plane
  for (const o of world.vehicles) if (o.kind === "plane" && o.team !== me.team && spotted.has(o.id) && dist(o, v) < 520) {
    const p = View.project(add(o, o.Z, o.speed * dist(o, v) / (v.spec.gun.speed + v.speed))); if (p.front) ring(p.x, p.y, 8, "#ffc861");
  }
  if (v.lock) {
    const o = v.lock.target, p = View.project(add(o, V(0, o.kind === "tank" ? 1.6 : 0, 0)));
    if (p.front) {
      const done = clamp(v.lock.time / v.spec.missile.lockTime, 0, 1), r = 46 - 22 * done, c = v.lock.ready ? "#ff5a3c" : "#ffc861";
      ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); // four corners that close in as the lock builds
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { ctx.moveTo(p.x + a * r, p.y + b * (r - 10)); ctx.lineTo(p.x + a * r, p.y + b * r); ctx.lineTo(p.x + a * (r - 10), p.y + b * r); } ctx.stroke();
      text(v.lock.ready ? (v.missileWait > 0 ? `Locked: ready in ${Math.ceil(v.missileWait)}` : "Locked: press F") : "Locking...", p.x, p.y + r + 22, 18, c, "center");
    }
  }
  const alt = Math.max(0, v.y - 1.6 - Sim.height(v.x, v.z));
  parts(v, [`${(v.speed * 3.6).toFixed(0)} km/h   Height ${alt.toFixed(0)} m`, `Power ${Math.round(v.throttle * 100)}%`, `Bullets ${v.ammo}   Missiles ${v.missiles}${v.missiles && v.missileWait > 0 ? ` (ready in ${Math.ceil(v.missileWait)})` : ""}`, v.dodgeWait > 0 ? `Roll ready in ${Math.ceil(v.dodgeWait)}` : "Roll ready",
    v.boosting ? `Boosting: ${v.boostLeft.toFixed(1)}` : v.boostWait > 0 ? `Boost ready in ${Math.ceil(v.boostWait)}` : "Boost ready"]);
  const threat = Math.min(...world.missiles.filter(m => m.target === v).map(m => dist(m, v))); // no missiles gives Infinity
  if (threat < Infinity) text(threat < v.spec.dodge.shake[1] ? (v.dodgeWait > 0 ? "Turn hard!" : "Press Space to roll!") : `Missile incoming: ${Math.round(threat)} m`, W / 2, H * 0.25, 28, "#ff7657", "center");
  if (v.outside) text("Leaving the battle: turning back", W / 2, H * 0.3, 26, "#ffb199", "center");
  else if (v.stalling && !v.ground) text("Too slow! Hold W", W / 2, H * 0.3, 28, "#ffb199", "center");
  else if (!v.ground && v.vy < -5 && alt / -v.vy < 3) text("Pull up!", W / 2, H * 0.3, 30, "#ffb199", "center");
  if (home) text("At airfield: press Esc to change vehicle", W / 2, H - 26, 20, "#f3f1e7", "center");
}
function minimap(v) {
  const s = Math.min(190, W * 0.24), x0 = W - s - 16, y0 = H - s - 16, k = s / (Sim.map.HALF * 2), X = o => x0 + s - (o.x + Sim.map.HALF) * k, Y = o => y0 + s - (o.z + Sim.map.HALF) * k;
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, s, s); ctx.clip();
  ctx.fillStyle = "rgba(60,74,50,.82)"; ctx.fillRect(x0, y0, s, s);
  Sim.map.BASES.forEach((b, t) => { ctx.fillStyle = COL[t]; ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.arc(X(b), Y(b), b.r * k, 0, 7); ctx.fill(); const f = Sim.map.FIELDS[t]; ctx.fillRect(X(f) - f.w * k, Y(f) - f.l * k, f.w * 2 * k, f.l * 2 * k); ctx.globalAlpha = 1; });
  for (const q of world.points) { const c = q.owner < 0 ? "#f3f1e7" : COL[q.owner]; ring(X(q), Y(q), q.r * k + 2, c); text(q.name, X(q), Y(q) + 5, 13, c, "center"); }
  for (const o of world.vehicles) {
    if (!spotted.has(o.id) && o !== v) continue;
    ctx.save(); ctx.translate(X(o), Y(o)); ctx.rotate(-o.yaw); ctx.fillStyle = o === v ? "#fff" : COL[o.team]; ctx.beginPath();
    if (o.kind === "tank") ctx.rect(-3, -4, 6, 8); else { ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(-5, 5); } ctx.fill(); ctx.restore();
  }
  ctx.restore();
}

// ---------- Main loop ----------
let last = 0, spare = 0, uiTimer = 0;
function tick(dt) {
  if (world && !world.over) {
    readInput(); spare = Math.min(spare + dt, 0.1);
    while (spare >= 1 / 60) { Sim.step(world, 1 / 60); spare -= 1 / 60; }
    const list = world.events; world.events = []; list.forEach(handle);
    home = !!me.vehicle && Sim.canChange(me);
    if ((uiTimer -= dt) <= 0) { uiTimer = 0.2; refreshScreens(); }
    if (world.over) {
      const won = world.over.winner === me.team; show("end");
      $("endTitle").textContent = world.over.winner < 0 ? "Draw" : won ? "Victory!" : "Defeat";
      $("endText").textContent = `You destroyed ${me.kills} and lost ${me.deaths}. Score: ${me.score}.`; tone(won ? 440 : 300, won ? 880 : 90, 0.8, 0.2);
    }
  }
  if (engine) {
    const v = me && me.vehicle, on = v && !muted && !world.over; engine.g.gain.setTargetAtTime(on ? (v.kind === "tank" ? 0.05 : 0.07) : 0, audio.currentTime, 0.1);
    if (on) engine.o.frequency.setTargetAtTime(v.kind === "tank" ? 38 + Math.abs(v.speed) * 2.2 : 55 + v.throttle * 45 + v.speed * 0.3 + (v.boosting ? 35 : 0), audio.currentTime, 0.1);
  }
  moveCamera(dt);
  View.draw(world || idle, dt, zoom && me && me.vehicle && me.vehicle.kind === "tank" ? me.vehicle.id : 0, me && me.vehicle ? me.vehicle.id : 0);
  drawHud(dt);
}
const idle = Sim.createWorld();
function frame(now) { const dt = clamp((now - last) / 1000, 0, 0.1); last = now; tick(dt); requestAnimationFrame(frame); }
function resize() {
  W = innerWidth; H = innerHeight; const r = Math.min(2, devicePixelRatio || 1); hud.width = W * r; hud.height = H * r; ctx.setTransform(r, 0, 0, r, 0, 0); View.resize();
}
try { View.init($("view")); } catch (e) {
  $("title").firstElementChild.innerHTML = "<h1>3D graphics are off</h1><p>This game needs WebGL. Try the latest Chrome, Firefox, or Safari.</p>"; throw e;
}
addEventListener("resize", resize); resize(); requestAnimationFrame(frame);
globalThis.Game = { tick, get world() { return world; }, get me() { return me; }, get mode() { return mode; }, look, setLook(y, p) { look.yaw = y; look.pitch = p; }, setZoom(z) { zoom = z; } };
})();
