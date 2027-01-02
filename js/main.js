"use strict";
// Controls, menus, on-screen display, sound, and the main loop.
(function () {
const { V, add, sub, dot, norm, dist, flat, clamp } = Sim.vec, $ = id => document.getElementById(id);
const hud = $("hud"), ctx = hud.getContext("2d"), FONT = '"Avenir Next Condensed", "Arial Narrow", Arial, sans-serif';
let frozen = false, listening = null, fps = 0; // frozen: the battle is paused. listening: the action that is waiting for a new key
let world, me, mode = "title", choice = "sherman", keys = {}, W = 0, H = 0;
let look = { yaw: 0, pitch: -0.12 }, zoom = false, cam = V(0, 60, -200), camDir = V(0, 0, 1), aimAt = null, shake = 0, lastPos = V(0, 0, 0);
let messages = [], feed = [], hitMark = null, hitSound = 0, planeFov = 68, hits = [], spotted = new Set(), spotTimer = 0, home = false;

// ---------- Sound (made with code) ----------
let audio = null, noiseBuffer, engine, mix, muted = false;
function setVolumes() { if (mix) for (const k in mix) mix[k].gain.value = Settings.loud(k); }
function startAudio() {
  try {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const d = noiseBuffer.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const o = audio.createOscillator(), f = audio.createBiquadFilter(), g = audio.createGain();
      o.type = "sawtooth"; f.type = "lowpass"; f.frequency.value = 220; g.gain.value = 0;
      const main = audio.createGain(); main.connect(audio.destination); mix = { main }; for (const k of ["guns", "engines", "beeps"]) (mix[k] = audio.createGain()).connect(main); setVolumes(); // one volume for each kind of sound
      o.connect(f).connect(g).connect(mix.engines); o.start();
      const jet = audio.createBufferSource(), jf = audio.createBiquadFilter(), jg = audio.createGain(); // the jet's rushing sound
      jet.buffer = noiseBuffer; jet.loop = true; jf.type = "bandpass"; jf.frequency.value = 700; jf.Q.value = 0.6; jg.gain.value = 0; jet.connect(jf).connect(jg).connect(mix.engines); jet.start();
      const ships = audio.createGain(), squeeze = audio.createDynamicsCompressor(); ships.connect(squeeze).connect(mix.guns); // keeps many big guns at once from crackling
      engine = { o, g, jf, jg, ships };
      for (const k of Object.keys(SHIP_GUNS)) setTimeout(() => { const s = shipShot(audio.sampleRate, ...SHIP_GUNS[k]); shipSounds[k] = audio.createBuffer(1, s.length, audio.sampleRate); shipSounds[k].getChannelData(0).set(s); }, 50);
    }
    audio.resume();
  } catch (e) { audio = null; }
}
function noise(length, freq, volume, kind = "guns") {
  if (!audio || muted || volume < 0.008) return;
  const t = audio.currentTime, s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = noiseBuffer; f.type = "lowpass"; f.frequency.value = freq; g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + length);
  s.connect(f).connect(g).connect(mix[kind]); s.start(t, Math.random() * 0.2, length);
}
// Big naval guns. size: bigger is deeper and longer. guns: how many fire, a moment apart.
const SHIP_GUNS = { small: [0.6, 1], big: [1, 2], huge: [1.7, 3] }, shipSounds = {};
function shipShot(rate, size, guns) {
  const deep = Math.sqrt(size), out = new Float32Array(Math.round(rate * (1.6 + 2.2 * deep))), n = out.length, pass = hz => 1 - Math.exp(-6.283 * hz / rate);
  for (let k = 0; k < guns; k++) {
    let low = 0, lower = 0, turn = 0;
    for (let i = Math.round(k * rate * (0.03 + Math.random() * 0.02)), t = 0; i < n && t < 2.5 * deep; i++, t += 1 / rate) {
      const hiss = Math.random() * 2 - 1, p = pass((95 + 3200 * Math.exp(-t / 0.055)) / deep); low += (hiss - low) * p; lower += (low - lower) * p; turn += 6.283 * (42 + 95 * Math.exp(-t / 0.05)) / deep / rate;
      out[i] += (hiss * Math.exp(-t / 0.009) * 0.8 // the crack
        + lower / Math.sqrt(p) * Math.exp(-t / (0.26 * deep)) * 1.9 // the blast, which gets duller as it fades
        + Math.sin(turn) * Math.exp(-t / (0.24 * deep)) * 1.1) / Math.sqrt(guns); // the thump you feel
    }
  }
  let low = 0, lower = 0, roll = 0; const p = pass(130 / deep), slow = pass(3); // the long rumble that rolls away
  for (let i = 0, t = 0; i < n; i++, t += 1 / rate) {
    const hiss = Math.random() * 2 - 1; low += (hiss - low) * p; lower += (low - lower) * p; roll += (Math.random() * 2 - 1 - roll) * slow;
    out[i] += lower / Math.sqrt(p) * (1 - Math.exp(-t / 0.12)) * Math.exp(-t / (0.75 * deep)) * Math.max(0.2, 1 + roll * 40);
  }
  const dry = out.slice(); // echoes off the water and the land
  for (const [wait, loud] of [[0.34, 0.26], [0.61, 0.17], [1.02, 0.12], [1.55, 0.07]]) { let soft = 0; const q = pass(420), from = Math.round(wait * deep * rate); for (let i = from; i < n; i++) { soft += (dry[i - from] - soft) * q; out[i] += soft * loud; } }
  let top = 0; for (let i = 0; i < n; i++) { out[i] = Math.tanh(out[i] * 1.3) * Math.min(1, (n - i) / rate / 0.4); top = Math.max(top, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] *= 0.95 / top; return out;
}
// Far away, a gun sounds duller, and you hear it after you see the flash
function shipGun(kind, volume, far) {
  if (!audio || muted || volume < 0.008 || !shipSounds[kind]) return;
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(); s.buffer = shipSounds[kind]; s.playbackRate.value = 0.93 + Math.random() * 0.14;
  f.type = "lowpass"; f.frequency.value = Math.max(260, 12000 / (1 + (far / 110) ** 1.5)); g.gain.value = volume; s.connect(f).connect(g).connect(engine.ships); s.start(audio.currentTime + Math.min(2.5, Math.max(0, far - 90) / 340));
}
function tone(from, to, length, volume, kind = "beeps") {
  if (!audio || muted) return;
  const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
  o.type = "triangle"; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + length); o.connect(g).connect(mix[kind]); o.start(t); o.stop(t + length);
}

// ---------- Screens and the vehicle menu ----------
function drawHelp() {
  const k = Settings.key, HELP = [[["forward", "left", "back", "right"].map(k).join(" "), "Drive the tank, run, or steer the ship"], ["Mouse", "Aim, or steer the plane"], [k("fire"), "Fire, drop a bomb (bomber), or launch a torpedo (submarine)"], [`${k("cannon")} / ${k("mg")}`, "Cannon / machine gun (tank)"], [`${k("rifle")} / ${k("rocket")}`, "Rifle / rockets (soldier)"], [k("aim"), "Zoom in or out (tank, ship, bomber), or use the periscope (submarine)"], [`${k("aim")} (hold)`, "Aim, or use the scope (soldier)"], [`${k("sprint")} / ${k("jump")}`, "Sprint / jump (soldier)"], [k("jump"), "Jump out of the transport plane, then open your parachute (paratrooper)"], [k("special"), "Dive or come up (submarine), or drop depth charges (Destroyer)"], [k("reload"), "Reload (soldier)"], [k("use"), "Get on or off a gun (soldier)"], [`${k("grenade")} / ${k("smoke")}`, "Throw a grenade / a smoke grenade (soldier)"], [`${k("repair")} (hold)`, "Repair while stopped (tank)"],
    [`${k("forward")} / ${k("back")}`, "Plane speed up / down"], [k("roll"), "Roll to dodge missiles (plane)"], [k("boost"), "Hold to boost (plane)"], [`${k("roll")} / ${k("boost")}`, "Go up / go down (helicopter)"], [["forward", "left", "back", "right"].map(k).join(" "), "Fly forward, sideways, or back (helicopter)"], [k("flares"), "Fool standard missiles with flares. Roll or turn hard against radar missiles."], [k("missile"), `Fire missile after lock. Press ${k("radar")} to switch between standard and radar missiles (bombers use radar only)`], [k("drone"), "Fly a drone and ram it into something (soldier)"], ["Esc", "Free the mouse, change vehicle at base"], [`${k("stats")} (hold)`, "See everyone's stats"], [k("mute"), "Mute"]];
  $("help").innerHTML = $("help2").innerHTML = HELP.map(([key, t]) => `<div><b>${key}</b><span>${t}</span></div>`).join("");
}
drawHelp();
// ---------- Coins and unlocking ----------
const purse = { coins: 0, owned: [] }, priceOf = id => CONFIG.prices[id] || 0, isLocked = id => priceOf(id) > 0 && !purse.owned.includes(id);
function loadCoins() { // read again before every change, in case the game is open in two tabs
  const s = Account.read("Coins") || {};
  purse.coins = Number.isFinite(s.coins) ? Math.max(0, Math.floor(s.coins)) : 0; purse.owned = Array.isArray(s.owned) ? [...new Set(s.owned)].filter(id => Object.hasOwn(CONFIG.vehicles, id) || Object.hasOwn(CONFIG.refunds, id)) : [];
  purse.owned = purse.owned.filter(id => { if (priceOf(id)) return true; purse.coins += CONFIG.refunds[id] || 0; return false; }); // now free or gone, so give the coins back
}
function saveCoins() { Account.write("Coins", purse); drawCoins(); }
function drawCoins() {
  for (const e of document.querySelectorAll(".purse")) e.innerHTML = `<i class="coin"></i>${purse.coins} coin${purse.coins === 1 ? "" : "s"}`;
  for (const c of $("cards").children) { const price = c.querySelector(".price"); c.classList.toggle("locked", isLocked(c.dataset.id)); price.hidden = !isLocked(c.dataset.id); price.innerHTML = `<i class="coin"></i>${priceOf(c.dataset.id)}`; price.title = `${priceOf(c.dataset.id)} coins to unlock`; }
}
// ---------- Upgrades ----------
// Levels you bought: { sherman: { speed: 2 } }
const upgrades = {};
function loadUpgrades() {
  const s = Account.read("Upgrades"); for (const id in upgrades) delete upgrades[id];
  if (s && typeof s === "object") for (const id of Object.keys(CONFIG.vehicles)) if (s[id]) upgrades[id] = Object.fromEntries(Sim.UPGRADES.map(u => [u, Sim.upgradeLevel(s[id], u)]));
}
const levelsOf = id => Sim.UPGRADES.reduce((n, u) => n + Sim.upgradeLevel(upgrades[id], u), 0), MOST = CONFIG.upgrades.costs.length;
const upgradeCost = (id, stat) => CONFIG.upgrades.costs[Sim.upgradeLevel(upgrades[id], stat)]; // undefined at the top level
function buyUpgrade(id, stat) {
  loadCoins(); loadUpgrades(); const cost = upgradeCost(id, stat), ok = !isLocked(id) && cost !== undefined && purse.coins >= cost;
  if (ok) { purse.coins -= cost; upgrades[id] = { ...upgrades[id], [stat]: Sim.upgradeLevel(upgrades[id], stat) + 1 }; Account.write("Upgrades", upgrades); }
  saveCoins(); return ok;
}
// What each upgrade is called and does, for each kind of vehicle
const UPGRADE_TEXT = {
  tank: { speed: ["Speed", "Drives and speeds up faster"], armor: ["Armor", "Thicker armor, and parts break less easily"], damage: ["Damage", "Shells get through thicker armor and hit more inside. Stronger machine gun"], reload: ["Reload", "Both guns fire faster"] },
  plane: { speed: ["Speed", "Flies and boosts faster"], armor: ["Armor", "Bullets do less damage. Missiles are still deadly"], damage: ["Damage", "Stronger bullets, and missiles hurt ships more"], reload: ["Reload", "Guns fire faster, and the next missile is ready sooner"] },
  bomber: { speed: ["Speed", "Flies and boosts faster"], armor: ["Armor", "Bullets and missiles do less damage"], damage: ["Damage", "Bigger bomb blasts and stronger automatic guns"], reload: ["Reload", "Automatic guns fire faster, and bombs drop closer together"] },
  helicopter: { speed: ["Speed", "Flies faster"], armor: ["Armor", "Bullets do less damage. Missiles are still deadly"], damage: ["Damage", "Stronger bullets, and missiles hurt ships more"], reload: ["Reload", "The gun fires faster, and the next missile is ready sooner"] },
  soldier: { speed: ["Speed", "Walks and sprints faster"], armor: ["Health", "Takes more hits"], damage: ["Damage", "Stronger bullets and rockets"], reload: ["Reload", "Shoots and reloads faster"] },
  submarine: { speed: ["Speed", "Sails faster, on the surface and underwater"], armor: ["Armor", "The hull takes less damage"], damage: ["Damage", "Torpedoes hit harder"], reload: ["Reload", "Torpedoes load faster"] },
  ship: { speed: ["Speed", "Sails and speeds up faster"], armor: ["Armor", "The hull takes less damage"], damage: ["Damage", "Shells hit harder, with bigger blasts"], reload: ["Reload", "Big guns fire more often"] },
};
let upgrading = "sherman", upgradeFrom = "title"; const upgradePick = {}; // the last one you looked at on each page
const owned = kind => onPage(kind).filter(id => !isLocked(id));
function pickUpgrade(kind, id) { // stay with the nation you picked, if you own something from it on this page
  const all = owned(kind), mine = all.filter(i => CONFIG.vehicles[i].nation === nation), list = mine.length ? mine : all;
  upgrading = list.includes(id) ? id : list[0]; drawUpgrades(); showCard($("upgradeVehicle"), upgrading);
}
function drawUpgrades() {
  if (isLocked(upgrading)) upgrading = owned(kindOf(upgrading))[0] || "sherman"; // you signed in or out, and this one isn't yours now
  View.requestModel(upgrading, "high");
  const kind = kindOf(upgrading); upgradePick[kind] = upgrading;
  for (const b of $("upgradeKinds").children) { b.hidden = !owned(b.dataset.kind).length; b.setAttribute("aria-pressed", b.dataset.kind === kind); }
  filterCards("upgradeNations", "upgradeVehicle", owned(kind), upgrading);
  for (const c of $("upgradeVehicle").children) { const n = levelsOf(c.dataset.id), e = c.querySelector(".level"); e.textContent = n ? `${n}/${Sim.UPGRADES.length * MOST}` : ""; e.title = `${n} upgrades bought`; }
  const v = CONFIG.vehicles[upgrading], words = UPGRADE_TEXT[v.heli ? "helicopter" : v.bombs ? "bomber" : v.sub ? "submarine" : v.kind], percent = n => Math.round(n * CONFIG.upgrades.step * 100);
  $("upgradeName").innerHTML = flag(v.nation) + v.name; $("upgradePicture").src = pictureOf(upgrading);
  $("upgradeStats").innerHTML = Sim.UPGRADES.map(u => {
    const n = Sim.upgradeLevel(upgrades[upgrading], u), cost = upgradeCost(upgrading, u), short = cost - purse.coins, [name, about] = words[u];
    return `<div class="stat"><h2>${name}</h2><div>${about}</div><div class="pips" role="img" aria-label="Level ${n} of ${MOST}">${Array.from({ length: MOST }, (_, i) => `<i${i < n ? ' class="on"' : ""}></i>`).join("")}</div><b class="plus">${n ? `+${percent(n)}%` : ""}</b>` +
      `<button class="go" data-stat="${u}" ${cost === undefined || short > 0 ? "disabled" : ""} aria-label="${name}: ${cost === undefined ? "all levels bought" : `level ${n + 1} for ${cost} coins`}">${cost === undefined ? "Max" : `<i class="coin"></i>${cost}`}</button></div>`;
  }).join("");
}
const UPGRADE_NOTE = "Each level makes a stat 5% better, up to 5 levels. Upgrades last forever, and bots don't get any.".replace("5%", `${Math.round(CONFIG.upgrades.step * 100)}%`).replace("5 levels", `${MOST} levels`);
function openUpgrades(from) {
  loadCoins(); loadUpgrades(); drawCoins(); upgradeFrom = from;
  if (from === "menu") upgrading = isLocked(choice) ? owned(kindOf(choice))[0] || upgrading : choice;
  $("upgradeNote").textContent = UPGRADE_NOTE + (from === "menu" ? " They start working the next time you deploy. The battle keeps going!" : ""); drawUpgrades(); show("upgrade"); showCard($("upgradeVehicle"), upgrading);
}
function unlock(id) {
  loadCoins(); const ok = isLocked(id) && purse.coins >= priceOf(id);
  if (ok) { purse.coins -= priceOf(id); purse.owned.push(id); }
  saveCoins(); return ok;
}
function payCoins() { // at the end of a battle
  const c = CONFIG.coins, win = world.over.winner === me.team ? c.win : 0, kills = Math.min(c.killMax, me.kills * c.kill);
  const held = world.assault ? Sim.pointsHeld(world)[me.team] : 0, points = held * c.point, all = c.finish + win + kills + points; // points pay only on attack and defend maps
  loadCoins(); purse.coins += all; saveCoins();
  const past = Account.read("Career") || {}, plus = { battles: 1, wins: win ? 1 : 0, kills: me.kills, deaths: me.deaths };
  Account.write("Career", Object.fromEntries(Object.keys(plus).map(k => [k, (past[k] || 0) + (plus[k] || 0)])));
  const next = Object.keys(CONFIG.vehicles).filter(isLocked).map(priceOf).sort((a, b) => a - b)[0];
  $("endCoins").innerHTML = `<b><i class="coin"></i>+${all} coins</b> ${c.finish} for finishing${win ? `, ${win} for winning` : ""}${kills ? `, ${kills} for enemies you destroyed` : ""}${points ? `, ${points} for holding ${held} point${held > 1 ? "s" : ""}` : ""}.<br>You have ${purse.coins}. ${next === undefined ? "You unlocked everything!" : next <= purse.coins ? "That is enough to unlock something new! Start a battle and pick it in the menu." : `The next unlock costs ${next}.`}`;
}
const flag = n => n ? `<svg class="flag" viewBox="0 0 30 20" role="img" aria-label="${CONFIG.nations[n]}">${FLAGS[n]}</svg>` : "";
const dotSize = s => s <= 0.5 ? "Tiny" : s <= 0.75 ? "Small" : s < 1 ? "Medium" : s < 1.3 ? "Big" : "Huge";
const byPrice = Object.keys(CONFIG.vehicles).sort((a, b) => priceOf(a) - priceOf(b)); // cheapest first
// tools/make-pictures.js makes the pictures from the game's own models. Run it again when you add or change a vehicle.
const PICTURES = 2, stockPicture = id => `pictures/${id}.webp?v=${PICTURES}`; // raise this when the pictures change
const cardOf = id => `<button class="card" data-id="${id}"><img src="${stockPicture(id)}" alt="" loading="lazy" draggable="false"><span class="name">${flag(CONFIG.vehicles[id].nation)}${CONFIG.vehicles[id].name}</span><span class="price" hidden></span></button>`;
$("cards").innerHTML = $("paintVehicle").innerHTML = byPrice.map(cardOf).join("");
$("upgradeVehicle").innerHTML = byPrice.map(cardOf).join("").replaceAll('<span class="price" hidden></span>', '<span class="level"></span>');
// The bars for the vehicle you picked. Every vehicle on a page has the same ones, and the best on that page fills the bar.
// Each line: name, the number to compare, what to write, and which of its "stats" in config.js the bar already tells you.
const kmh = v => (v.stats.Speed || `${Math.round(v.speed * 3.6)} km/h`).replace("Sprints at ", ""), count = s => parseInt(s) || 0;
const FLYING = [["Speed", v => parseInt(kmh(v)), kmh, "Speed"], ["Turning", v => v.turn, v => v.stats.Turning, "Turning"]], DOT = ["Radar dot", (v, id) => CONFIG.radar.size[id] || 1, (v, id) => dotSize(CONFIG.radar.size[id] || 1)];
const DRIVING = [
  ["Front armor", v => v.armor.front, v => `${v.armor.front} mm`, "Armor"], ["Side armor", v => v.armor.side, v => `${v.armor.side} mm`],
  ["Cannon", v => v.gun.pen, v => `${v.gun.pen} mm`], ["Reload", v => 1 / v.gun.reload, v => `${v.gun.reload} s`, "Reload"],
  ["Speed", v => v.speed, kmh, "Speed"], ["Turning", v => v.turn, v => v.turn > 1.15 ? "Very good" : v.turn > 1 ? "Good" : v.turn > 0.9 ? "Normal" : "Slow", "Turning"],
  ["Shells carried", v => v.gun.ammo, v => v.gun.ammo], ["Extra damage", v => v.gun.extraHit || 0, v => v.gun.extraHit ? `${Math.round(v.gun.extraHit * 100)}% chance` : "None", "Damage"],
];
const BARS = {
  tank: DRIVING, antitank: DRIVING,
  plane: [...FLYING, ["Missiles", v => v.missiles, v => v.stats.Missiles, "Missiles"], DOT],
  helicopter: [...FLYING, ["Missiles", v => v.missiles, v => v.stats.Missiles, "Missiles"], DOT],
  bomber: [...FLYING, ["Bombs", v => v.bombs, v => v.bombs, "Bombs"], DOT],
  soldier: [["Sprint", v => parseInt(kmh(v)), kmh, "Speed"], ["Fire rate", v => 1 / v.gun.delay, v => `${+(1 / v.gun.delay).toFixed(1)} a second`], ["Power", v => v.gun.hurt, v => `${v.gun.hurt}% per hit`], ["Rockets", v => count(v.stats.Rockets), v => count(v.stats.Rockets) || "None", "Rockets"]],
  ship: [["Speed", v => v.speed, kmh, "Speed"], ["Reload", v => 1 / v.gun.reload, v => `${v.gun.reload} s`]],
};
function drawFacts(id) {
  const v = CONFIG.vehicles[id], kind = kindOf(id), bars = BARS[kind], told = bars.map(b => b[3]);
  const more = Object.entries(v.stats).filter(([k, s]) => !told.includes(k) && !String(s).startsWith("Gets through"));
  $("stagePicture").src = pictureOf(id);
  $("facts").innerHTML = `<h2>${flag(v.nation)}${v.name}<span class="role">${v.role}</span></h2>${v.about}<div class="bars">${bars.map(([name, size, words]) => {
    const most = Math.max(...onPage(kind).map(i => size(CONFIG.vehicles[i], i)));
    return `<div><span>${name}</span><b>${words(v, id)}</b><i style="--full:${Math.round(size(v, id) / most * 100)}%"></i></div>`;
  }).join("")}</div>${more.length ? `<div class="more">${more.map(([k, s]) => `<div><span>${k}:</span> ${s}</div>`).join("")}</div>` : ""}${v.bonus ? `<div class="power"><b>Bonus:</b> ${v.bonus}</div>` : ""}<div class="ups">${levelsOf(id) ? `Upgrades: ${levelsOf(id)} of ${Sim.UPGRADES.length * MOST}` : ""}</div>`;
}
// Gives back the coins spent on upgrades for vehicles that are no longer in the game
function refundUpgrades() {
  const s = Account.read("Upgrades");
  if (!s || typeof s !== "object") return;
  const gone = Object.keys(s).filter(id => !Object.hasOwn(CONFIG.vehicles, id) && Object.hasOwn(CONFIG.refunds, id)); if (!gone.length) return;
  let back = 0; for (const id of gone) { for (const u of Sim.UPGRADES) for (let n = Sim.upgradeLevel(s[id], u); n--;) back += CONFIG.upgrades.costs[n]; delete s[id]; }
  Account.write("Upgrades", s); purse.coins += back;
}
loadUpgrades(); loadCoins(); refundUpgrades(); saveCoins();
// ---------- Stats ----------
// Kills, deaths, assists, and damage of everyone in this battle. Hold Tab to peek while you play, or open it with a button.
let peek = false, statsFrom = "title", lastBattle = null; // the last battle stays here, so you can still look at it on the main menu
function drawStats() {
  const b = lastBattle; $("myStats").hidden = $("board").hidden = !b;
  $("statsNote").textContent = !b ? "Play a battle, and everyone's stats will show up here." : `${world ? "This battle" : "Your last battle"}: ${CONFIG.maps[b.world.map].name}`;
  if (!b) { $("myStats").innerHTML = $("board").innerHTML = ""; return; }
  const n = d => Math.round(d).toLocaleString("en-US"), cells = p => [p.kills, p.deaths, p.assists, n(p.damage)];
  $("myStats").innerHTML = ["Kills", "Deaths", "Assists", "Damage"].map((name, i) => `<div><b>${cells(b.me)[i]}</b>${name}</div>`).join("");
  $("board").innerHTML = [b.me.team, 1 - b.me.team].map(t => `<table><thead><tr style="color:${COL[t]}"><th>${t === b.me.team ? "Your team" : "Enemy team"}</th><th>Kills</th><th>Deaths</th><th>Assists</th><th>Damage</th></tr></thead><tbody>${
    b.world.players.filter(p => p.team === t).sort((a, c) => c.kills - a.kills || c.damage - a.damage).map(p => `<tr${p === b.me ? ' class="me"' : ""}><td>${p.name}</td>${cells(p).map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`).join("");
}
function peekStats(on) {
  if (mode !== "play" || on === peek) return;
  peek = on; $("stats").hidden = !on; $("stats").classList.toggle("peek", on); if (on) drawStats();
}
for (const b of document.querySelectorAll(".openStats")) b.onclick = () => { statsFrom = mode; show("stats"); $("statsBack").focus(); };
$("statsBack").onclick = () => show(statsFrom === "paused" && !me.vehicle ? "menu" : statsFrom);
let graphicsReady = false, pending = null;
function whenReady(action, label) {
  if (graphicsReady) return action();
  pending = action;
  $("waiting").textContent = label + " · ";
}
function show(m) {
  pending = null;
  $("waiting").textContent = "";
  frozen = !mirror && (m === "paused" || (frozen && ["settings", "stats", "quit"].includes(m))); // against bots, the Esc screen and the pages you open from it stop the battle
  if (m === "title") highlightedMap = undefined;
  mode = m; if (listening) stopListening(); peek = false; askAbandon = false; keys = {}; zoom = false;
  for (const s of ["title", "how", "credits", "account", "together", "maps", "menu", "paint", "upgrade", "paused", "stats", "settings", "quit", "end"]) $(s).hidden = s !== m;
  $("stats").classList.remove("peek"); if (m === "stats") drawStats(); if (m === "together") drawLobby();
  if (m === "maps") {
    $("mapsTitle").textContent = lobbyMaps === "create" ? "Create public game" : lobbyMaps ? "Choose a map" : "Fight bots";
    $("mapsNote").textContent = lobbyMaps === "create" ? "Choose a map to open your game. Others see it in the list and can join." : lobbyMaps ? "Everyone in the room sees your choice. You start the battle on the next page." : "Choose a map to start the battle.";
  }
  watchGames();
  if (m === "quit") $("quitNote").textContent = mirror && hosting() ? "You are the host, so the battle runs on your computer. If you leave, it ends for everyone, and nobody gets coins for it." : mirror ? (lobbyInfo?.players[lobbyInfo.you]?.host && lobbyInfo.next ? `${lobbyInfo.next} will become the host. ` : "") + "The battle goes on, and a bot drives for you. To come back while it lasts, use \"Play together\" and the same room. You only get coins if you are there at the end." : "The battle will end, and you won't get any coins for it.";
  if (m !== "play" && document.pointerLockElement) document.exitPointerLock();
  if (graphicsReady) {
    if (m === "title" || m === "maps") warmModels();
    else View.preloadModels([]);
  }
  if (m === "menu") pickCard(choice);
  if (m === "paused") { $("pausedTitle").textContent = mirror ? "Mouse released" : "Paused"; $("pausedNote").textContent = mirror ? "The battle is still going!" : "The battle waits for you."; }
  if (m === "settings") drawSettings();
  if (m === "menu" || m === "paused") refreshScreens();
}
// Tanks and planes each have their own page in the menu. lastPick remembers your choice on each page.
const kindOf = id => CONFIG.vehicles[id].page || CONFIG.vehicles[id].kind, lastPick = {};
for (const id in CONFIG.vehicles) { const k = kindOf(id); if (!lastPick[k] || (isLocked(lastPick[k]) && !isLocked(id))) lastPick[k] = id; } // start on one you own
// Nation buttons: show one nation's vehicles, or all of them. If that nation has nothing on this page, the page shows everything.
let nation = "all";
$("nations").innerHTML = $("paintNations").innerHTML = $("upgradeNations").innerHTML = `<button data-nation="all">All</button>` + Object.entries(CONFIG.nations).map(([n, name]) => `<button data-nation="${n}" title="${name}">${flag(n)}</button>`).join("");
const onPage = kind => byPrice.filter(id => kindOf(id) === kind);
$("nations").onclick = e => {
  if (!e.target.dataset.nation) return; nation = e.target.dataset.nation;
  const list = onPage(kindOf(choice)).filter(id => nation === "all" || CONFIG.vehicles[id].nation === nation); pickCard(list.includes(choice) || !list.length ? choice : list[0]); refreshScreens();
};
const usable = id => world ? Sim.canUse(world, me.team, id) : CONFIG.vehicles[id].kind !== "ship"; // can my team use this on this map?
const sails = () => Sim.hasSea() && (!world || Sim.hasShips(world, me.team)); // does my team have ships and a carrier?
function filterCards(flags, cards, page, id) { // show the cards on this page for the nation you picked, and the flags that have something here
  const from = i => CONFIG.vehicles[i].nation, has = n => page.some(i => from(i) === n), only = from(id) === nation && has(nation) ? nation : "all";
  $(flags).hidden = !Object.keys(CONFIG.nations).some(has);
  for (const b of $(flags).children) { b.hidden = b.dataset.nation !== "all" && !has(b.dataset.nation); b.setAttribute("aria-pressed", b.dataset.nation === only); }
  for (const c of $(cards).children) { c.hidden = !page.includes(c.dataset.id) || (only !== "all" && from(c.dataset.id) !== only); c.setAttribute("aria-pressed", c.dataset.id === id); }
}
function showCard(list, id) { // scroll the list, not the page, until the card shows
  const a = list.querySelector(`[data-id="${id}"]`).getBoundingClientRect(), z = list.getBoundingClientRect();
  if (a.top < z.top) list.scrollTop += a.top - z.top; else if (a.bottom > z.bottom) list.scrollTop += a.bottom - z.bottom + 10;
}
function pickCard(id) {
  for (const b of $("kinds").children) b.hidden = !onPage(b.dataset.kind).some(usable); // some maps only have ships or soldiers
  if (!usable(id)) { const k = kindOf(id), list = onPage(k).filter(usable); id = list[0] || [lastPick.tank, lastPick.ship, lastPick.soldier].find(usable) || byPrice.find(usable) || id; }
  View.requestModel(id, "high");
  askUnlock = false; choice = id; const kind = kindOf(id); lastPick[kind] = id;
  filterCards("nations", "cards", onPage(kind).filter(usable), id);
  for (const b of $("kinds").children) b.setAttribute("aria-pressed", b.dataset.kind === kind);
  drawFacts(id);
  showCard($("cards"), id);
  $("menuTitle").textContent = `Choose your ${kind === "antitank" ? "anti-tank vehicle" : kind}`;
  $("startFrom").hidden = !["plane", "helicopter"].includes(kind) || !sails(); $("startFrom").querySelector("[data-from=airfield]").hidden = Sim.isOpenSea();
  $("startBoat").hidden = !rides();
}
// Planes can start at the airfield, or on the carrier while your team has one. Your choice is remembered.
let startFrom = "airfield";
// Paratroopers can start in the transport plane while it is waiting for riders. This choice is remembered too.
let byPlane = true;
const rides = () => choice === "paratrooper" && !Sim.isOpenSea();
const boatReady = () => { if (!world || !rides()) return false; const b = world.boats[me.team].c47; return Sim.canBoard(b) || !!(b && b.mode === "wait" && me.vehicle && me.vehicle.boat === b); };
$("startBoat").onclick = e => { if (e.target.dataset.boat) { byPlane = e.target.dataset.boat === "yes"; refreshScreens(); } };
const startNow = () => rides() && byPlane && boatReady() ? "boat" : world && world.carriers[me.team] ? startFrom : "airfield";
$("startFrom").onclick = e => { if (e.target.dataset.from) { startFrom = e.target.dataset.from; refreshScreens(); } };
let askUnlock = false; // true while asking "unlock this?"
let askAbandon = false; // true while asking "are you sure?"
function refreshScreens() {
  if (!me) return;
  if (peek || mode === "stats") drawStats();
  const ok = Sim.canChange(me);
  if (mode === "menu") {
    if (!ok) return show("paused"); // no longer at base
    const wait = Sim.deployWait(world, me, choice);
    const short = priceOf(choice) - purse.coins, shut = isLocked(choice);
    if (isOut()) { $("deploy").disabled = false; $("deploy").textContent = "Watch your team"; }
    else if (shut) { $("deploy").disabled = short > 0; $("deploy").textContent = short > 0 ? `You need ${short} more coin${short === 1 ? "" : "s"}` : `Unlock for ${priceOf(choice)} coins`; }
    else { $("deploy").disabled = wait > 0; $("deploy").textContent = wait > 0 ? `Ready in ${Math.ceil(wait)}` : "Deploy"; }
    $("deploy").hidden = $("paintMenu").hidden = askUnlock; $("upgradeMenu").hidden = askUnlock || shut; $("unlockAsk").hidden = $("unlockYes").hidden = $("unlockNo").hidden = !askUnlock;
    if (askUnlock) $("unlockAsk").textContent = `Unlock the ${CONFIG.vehicles[choice].name} for ${priceOf(choice)} coins? You will have ${-short} left.`;
    const carrier = world.carriers[me.team], [, deckButton] = $("startFrom").querySelectorAll("button");
    deckButton.disabled = !carrier; deckButton.textContent = carrier ? "Aircraft carrier" : `Carrier sunk: new one in ${Math.max(1, Math.ceil(world.carrierBack[me.team] - world.time))}`;
    for (const b of $("startFrom").querySelectorAll("button")) b.setAttribute("aria-pressed", b.dataset.from === startNow());
    if (rides()) {
      const type = "c47", b = world.boats[me.team][type], sp = CONFIG.landing[type], [shore, boat] = $("startBoat").querySelectorAll("button"), ready = boatReady(), left = Math.ceil(Sim.boatWait(world, me.team, type));
      shore.textContent = world.assault ? sails() ? "On the beach" : "At base" : "At a camp"; boat.disabled = !ready;
      boat.textContent = ready ? `${sp.name}: ${b.riders.length} of ${sp.seats.length} in` : !b ? `${sp.name} shot down: new one in ${left}` : b.mode === "wait" ? `${sp.name} is full` : `${sp.name} is flying: back in about ${left}`;
      shore.setAttribute("aria-pressed", startNow() !== "boat"); boat.setAttribute("aria-pressed", startNow() === "boat");
    }
    $("back").hidden = !me.vehicle || askUnlock;
    const stand = world.stand[me.team], go = Math.ceil((me.lastGo || 0) - world.time);
    $("menuNote").textContent = isOut() ? `Your team is making its last stand, so nobody can come back. Fighters left: ${world.left[me.team]}.` : stand && !me.vehicle ? `Last stand! You get one last go. Deploy in the next ${go} second${go === 1 ? "" : "s"}!` : me.vehicle ? "The battle keeps going while you choose." : me.deaths ? "You lost your vehicle. Pick your next one." : !world.assault ? "Pick a vehicle to join the battle." : world.assault.attacker === me.team ? "You are attacking! Capture A, then B, then C. If time runs out, you need 2 points to win." : "You are defending! Hold the enemy off until they run out of tickets and fighters, or still have 2 points when time runs out.";
  }
  if (mode === "paused") {
    $("change").disabled = !ok || isOut();
    $("changeNote").textContent = isOut() ? "Your team is making its last stand, so you can't come back in this battle. Go back to watch your team." : ok ? "You are at base, so you can change vehicle now." : me.vehicle.kind === "soldier" ? world.assault ? "To change vehicle, stand still inside your base circle." : "To change vehicle, stand still at one of your camps." : me.vehicle.kind === "ship" ? "To change vehicle, stop where your ships start, at your end of the sea." : me.vehicle.kind === "tank" ? "To change vehicle, stop inside your base circle." : `To change vehicle, land at your airfield${world.carriers[me.team] ? " or carrier" : ""} and stop.`;
    const far = Sim.canAbandon(world, me);
    if (!far) askAbandon = false;
    const tank = !!me.vehicle && me.vehicle.kind === "tank", foot = !!me.vehicle && (me.vehicle.kind === "soldier" || me.vehicle.kind === "ship"), leave = foot ? `Leave this ${me.vehicle.kind}` : "Abandon tank";
    $("abandon").textContent = leave;
    $("abandon").hidden = !(tank || foot) || askAbandon; $("abandon").disabled = !far; $("abandonAsk").hidden = !askAbandon;
    $("abandonText").textContent = `${foot ? leave : "Abandon your tank"}? ${world.stand[me.team] ? "This is your last stand, so you can't come back!" : `You will wait ${CONFIG.battle.respawn} seconds for a new vehicle.`}`;
    if (far) $("changeNote").textContent += foot ? ` Or you can leave this ${me.vehicle.kind} and pick something new.` : " Or you can abandon your tank.";
    else if (tank) $("changeNote").textContent += ` To abandon your tank, drive ${Math.max(1, Math.ceil(CONFIG.abandonDistance - flat(me.vehicle, Sim.map.BASES[me.team])))} m farther from base.`;
  }
}
// ---------- Paint shop ----------
const PAINT = CONFIG.paint, isColor = c => /^#[0-9a-f]{6}$/i.test(c), paints = {};
let painting = "sherman", paintFrom = "title"; const paintPick = {}; // the last one you painted on each page
// Tank and plane textures may still be downloading when saved paint is read.
const hasOriginal = id => CONFIG.vehicles[id].kind !== "soldier";
const defaultPaint = id => ({ ...CONFIG.vehicles[id].paint, ...(hasOriginal(id) ? { pattern: "original" } : {}) }); // the colors in config.js are for when you pick a pattern
const lookOf = p => p.pattern === "original" ? "original" : p.pattern + p.body + (p.pattern === "plain" ? "" : p.second), painted = id => lookOf(paints[id]) !== lookOf(defaultPaint(id));
function loadPaint() {
  const saved = Account.read("Paint") || {};
  for (const [id, v] of Object.entries(CONFIG.vehicles)) {
    // Older versions saved every vehicle, also the ones you never painted. "own" marks the ones you did.
    let s = saved[id] || {}; if (!s.own && ["body", "second", "pattern"].every(k => s[k] === v.paint[k])) s = {};
    const d = defaultPaint(id);
    paints[id] = { body: isColor(s.body) ? s.body : d.body, second: isColor(s.second) ? s.second : d.second, pattern: (Object.hasOwn(PAINT.patterns, s.pattern) || (s.pattern === "original" && hasOriginal(id))) ? s.pattern : d.pattern };
  }
  showPictures();
}
// Pictures of the vehicles you painted. They are made here, from the 3D models, and kept in the browser. The others use the ones in pictures/.
const PHOTOS = `steelstormPaintPictures${PICTURES}`; let photos = {}, photoWait = 0;
try { photos = JSON.parse(localStorage.getItem(PHOTOS)) || {}; } catch (e) {}
const pictureOf = id => painted(id) && photos[id] ? photos[id].url : stockPicture(id);
function showPictures() {
  for (const c of document.querySelectorAll(".vehicles .card")) { const i = c.querySelector("img"), url = pictureOf(c.dataset.id); if (i.getAttribute("src") !== url) i.src = url; }
}
function takePictures(dt) { // one at a time, so the game stays smooth
  if ((photoWait -= dt) > 0) return; photoWait = 0.15;
  for (const id of byPrice) {
    const look = lookOf(paints[id]); if (!painted(id) || (photos[id] && photos[id].look === look)) continue;
    const p = View.picture(id, paints[id]);
    if (!p) { if ([...document.querySelectorAll(`.vehicles .card[data-id="${id}"]`)].some(c => c.offsetParent)) View.requestModel(id); continue; } // only download it if you can see its card
    photos[id] = { look, url: p.toDataURL("image/jpeg", 0.85) }; showPictures();
    try { localStorage.setItem(PHOTOS, JSON.stringify(Object.fromEntries(Object.entries(photos).filter(([i]) => paints[i] && painted(i))))); } catch (e) {} // no room: they are made again next time
    return;
  }
}
loadPaint();
// Some models came with their own colors, which you can pick instead of a pattern
const patternsFor = id => ({ ...(hasOriginal(id) ? { original: "Original" } : {}), ...PAINT.patterns });
const choices = (list, on) => list.map(([id, name]) => `<button data-value="${id}" aria-pressed="${id === on}">${name}</button>`).join("");
const swatches = (on, label) => Object.entries(PAINT.colors).map(([n, c]) => `<button class="swatch" data-value="${c}" title="${n}" aria-label="${n}" aria-pressed="${c === on}" style="background:${c}"></button>`).join("") +
  `<input type="color" value="${on}" title="Pick any color" aria-label="${label}: pick any color">`;
function drawPaintShop() {
  View.requestModel(painting, "high");
  const p = paints[painting];
  const kind = kindOf(painting); paintPick[kind] = painting;
  for (const b of $("paintKinds").children) b.setAttribute("aria-pressed", b.dataset.kind === kind);
  filterCards("paintNations", "paintVehicle", onPage(kind), painting);
  $("paintPattern").innerHTML = choices(Object.entries(patternsFor(painting)), p.pattern);
  $("paintBody").innerHTML = swatches(p.body, "Main color"); $("paintSecond").innerHTML = swatches(p.second, "Pattern color");
  $("secondRow").style.visibility = p.pattern === "plain" || p.pattern === "original" ? "hidden" : "visible"; $("mainRow").style.visibility = p.pattern === "original" ? "hidden" : "visible";
}
function pickPaint(kind, id) { // stay with the nation you picked, if it has something on this page
  const mine = onPage(kind).filter(i => CONFIG.vehicles[i].nation === nation); painting = !mine.length || mine.includes(id) ? id : mine[0]; drawPaintShop(); showCard($("paintVehicle"), painting);
}
function setPaint(part, value, redraw = true) {
  paints[painting][part] = value;
  Account.write("Paint", { ...Account.read("Paint"), [painting]: { ...paints[painting], own: true } }); showPictures(); photoWait = 0.3;
  sendSoon("paint", () => ({ type: "paint", paint: paints }));
  if (redraw) drawPaintShop();
}
function openPaintShop(from) {
  paintFrom = from; painting = from === "menu" ? choice : painting;
  $("paintNote").textContent = from === "menu" ? "The battle keeps going while you paint." : "Your designs are saved for next time."; drawPaintShop(); show("paint"); showCard($("paintVehicle"), painting);
}
$("upgradeTitle").onclick = () => openUpgrades("title"); $("upgradeMenu").onclick = () => openUpgrades("menu");
$("upgradeKinds").onclick = e => { const kind = e.target.dataset.kind; if (kind) pickUpgrade(kind, upgradePick[kind] || lastPick[kind]); };
$("upgradeNations").onclick = e => { if (e.target.dataset.nation) { nation = e.target.dataset.nation; pickUpgrade(kindOf(upgrading), upgrading); } };
$("upgradeVehicle").onclick = e => { const b = e.target.closest("button"); if (b) pickUpgrade(kindOf(b.dataset.id), b.dataset.id); };
$("upgradeStats").onclick = e => {
  const b = e.target.closest("button"); if (!b) return; const stat = b.dataset.stat, ok = buyUpgrade(upgrading, stat); drawUpgrades(); if (ok) tone(500, 1000, 0.3, 0.12);
  const again = $("upgradeStats").querySelector(`[data-stat=${stat}]`); if (!again.disabled) again.focus();
};
$("upgradeDone").onclick = () => { if (upgradeFrom === "menu" && (kindOf(upgrading) !== "ship" || sails())) choice = upgrading; show(upgradeFrom); };
$("paintTitle").onclick = () => whenReady(() => openPaintShop("title"), "Opening paint shop"); $("paintMenu").onclick = () => openPaintShop("menu");
$("paintDone").onclick = () => { if (paintFrom === "menu" && (kindOf(painting) !== "ship" || sails())) choice = painting; show(paintFrom); };
$("paintReset").onclick = () => { Object.assign(paints[painting], defaultPaint(painting)); setPaint("pattern", paints[painting].pattern); };
$("paintKinds").onclick = e => { const kind = e.target.dataset.kind; if (kind) pickPaint(kind, paintPick[kind] || lastPick[kind]); };
$("paintNations").onclick = e => { if (e.target.dataset.nation) { nation = e.target.dataset.nation; pickPaint(kindOf(painting), painting); } };
$("paintVehicle").onclick = e => { const b = e.target.closest("button"); if (b) pickPaint(kindOf(b.dataset.id), b.dataset.id); };
// Looking at the vehicle up close: scroll or use the buttons to zoom, and drag to turn it all the way around, or to see it from above and below
const closeUp = { zoom: 1, still: false, drag: 0, tilt: 0.25, x: 0, y: 0 }, LEAST_ZOOM = 0.6, MOST_ZOOM = 7;
function zoomTo(z) { closeUp.zoom = clamp(z, LEAST_ZOOM, MOST_ZOOM); $("zoomOut").disabled = closeUp.zoom <= LEAST_ZOOM; $("zoomIn").disabled = closeUp.zoom >= MOST_ZOOM; }
function setStill(still) { closeUp.still = still; $("spin").textContent = still ? "Keep turning" : "Stop turning"; }
$("zoomIn").onclick = () => zoomTo(closeUp.zoom * 1.35); $("zoomOut").onclick = () => zoomTo(closeUp.zoom / 1.35); $("spin").onclick = () => setStill(!closeUp.still); zoomTo(1);
function turnable(box, view, zoomTo, hold) { // drag to turn, scroll to zoom
  box.addEventListener("wheel", e => { e.preventDefault(); zoomTo(view.zoom * Math.exp(-clamp(e.deltaY, -60, 60) * 0.005)); }, { passive: false });
  box.onpointerdown = e => { e.preventDefault(); box.setPointerCapture(e.pointerId); view.x = e.clientX; view.y = e.clientY; hold(); };
  box.onpointermove = e => { if (!(e.buttons & 1)) return; const slow = Math.sqrt(view.zoom); // dragging across the whole window turns it once around
    view.drag += (e.clientX - view.x) / box.clientWidth * Math.PI * 2 / slow; view.tilt = clamp(view.tilt + (e.clientY - view.y) / box.clientHeight * Math.PI / slow, -1.5, 1.5); view.x = e.clientX; view.y = e.clientY; };
}
turnable($("preview"), closeUp, zoomTo, () => setStill(true));
// The big views in the vehicle menu and the upgrades do the same. They start turning by themselves again when you pick another vehicle.
const STAGE_TILT = { tank: 0.22, plane: 0.2, soldier: 0.12, ship: 0.13 }; // how high it looks from at first
function makeStage(box, canvas) {
  const view = { zoom: 1, still: false, drag: 0, tilt: 0, x: 0, y: 0, id: "" };
  turnable(box, view, z => { view.zoom = clamp(z, LEAST_ZOOM, MOST_ZOOM); }, () => { view.still = true; });
  return (id, dt) => { // draws it. Until the detailed model is here, the picture shows.
    if (view.id !== id) Object.assign(view, { zoom: 1, still: false, drag: 0, tilt: STAGE_TILT[CONFIG.vehicles[id].kind], id });
    box.classList.toggle("ready", !!View.preview(canvas, id, paints[id], dt, { fit: true, zoom: view.zoom, turn: view.drag + (view.still ? 0 : dt * 0.5), tilt: view.tilt })); view.drag = 0;
  };
}
const drawStage = makeStage($("stage"), $("stageView")), drawUpgradeStage = makeStage($("upgradeStage"), $("upgradeView"));
for (const [id, part] of [["paintPattern", "pattern"], ["paintBody", "body"], ["paintSecond", "second"]]) {
  $(id).onclick = e => { if (e.target.dataset.value) setPaint(part, e.target.dataset.value); };
  $(id).oninput = e => { if (e.target.type === "color") setPaint(part, e.target.value, false); }; // live while dragging
  $(id).onchange = e => { if (e.target.type === "color") setPaint(part, e.target.value); };
}
function play() { show("play"); grabMouse(); }
// In a last stand nobody comes back, so you watch your team instead. Click to watch someone else.
let watched = null;
const isOut = () => !!(world && me && !me.vehicle && !Sim.canReturn(world, me));
const watchable = () => world.vehicles.filter(o => o.team === me.team && world.players.includes(o.player));
function watchNext() { const list = watchable(); watched = list.length ? list[(list.indexOf(watched) + 1) % list.length] : null; }
function grabMouse() {
  try { const r = $("view").requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {}
}
// ---------- Maps ----------
// A picture of a map from above. It is used on the map cards and as the background of the minimap.
const pictures = {};
function mapPicture(id) {
  if (pictures[id]) return pictures[id];
  const c = document.createElement("canvas"), S = c.width = c.height = 280, x = c.getContext("2d"), P = Sim.makePlan(id), L = View.LOOKS[id], half = Sim.map.HALF, k = S / (half * 2), hex = n => "#" + n.toString(16).padStart(6, "0");
  const X = a => S - (a + half) * k, Y = a => S - (a + half) * k, rect = (o, w, d, least) => { const a = Math.max(least, w * 2 * k), b = Math.max(least, d * 2 * k); x.fillRect(X(o.x) - a / 2, Y(o.z) - b / 2, a, b); };
  x.fillStyle = hex(L.low); x.fillRect(0, 0, S, S);
  for (let a = 0; a < S; a += 2) for (let b = 0; b < S; b += 2) { const kind = P.ground(half - a / k, half - b / k); if (kind) { x.fillStyle = kind === "sea" ? hex(L.water || 0x4f7a8c) : hex(L[kind]); x.fillRect(a, b, 2, 2); } }
  x.fillStyle = "#8b8980"; if (!P.open_) for (const f of Sim.map.FIELDS) rect(f, f.w, f.l, 1); for (const b of P.bridges || []) rect({ x: b, z: P.riverMid(b) }, 7, 36, 2);
  x.fillStyle = hex(L.bare ? L.wood : L.leaf); for (const t of P.trees) rect(t, 2.4, 2.4, 1);
  for (const h of P.houses) { x.fillStyle = h.k === "hedge" ? hex(L.leaf) : L.snow ? "#8a7f6a" : h.k === "bunker" || h.k === "pillbox" || h.k === "aagun" || h.k === "castle" ? "#5b5b57" : hex(L.roof); rect(h, h.w, h.d, 1.4); }
  return pictures[id] = c;
}
{
  const cards = [...Object.entries(CONFIG.maps), ["random", { name: "Random", about: "Surprise me!" }]];
  $("mapCards").innerHTML = cards.map(([id, m]) => `<button class="card" data-map="${id}"><canvas width="560" height="260"></canvas><h2>${m.name}</h2>${m.about}${id === "random" ? "" : `<span class="kind">${m.assault ? "Attack and defend" : "Back and forth"}${m.only ? m.only.includes("ship") ? ", ships and carrier planes" : ", only soldiers" : ""}</span>`}</button>`).join("");
  for (const card of $("mapCards").children) {
    const x = card.firstElementChild.getContext("2d"), id = card.dataset.map;
    if (id === "random") { x.fillStyle = "#4d1216"; x.fillRect(0, 0, 560, 260); x.fillStyle = "#f3f1e7"; x.font = `bold 170px ${FONT}`; x.textAlign = "center"; x.fillText("?", 280, 190); continue; }
    x.drawImage(mapPicture(id), 0, 75, 280, 130, 0, 0, 560, 260); // the middle of the map
    Sim.makePlan(id).points.forEach(p => { const a = 560 - (p.x + 700) * 0.4, b = 130; x.fillStyle = "rgba(10,5,6,.75)"; x.beginPath(); x.arc(a, b, 19, 0, 7); x.fill(); x.fillStyle = "#fff"; x.font = `bold 24px ${FONT}`; x.textAlign = "center"; x.fillText(p.name, a, b + 9); });
  }
}
// Which side you are on, on maps where one team attacks and the other defends
let side = "random"; try { side = localStorage.getItem("steelAndSkySide") || side; } catch (e) {}
function setSide(s) {
  side = ["attack", "defend"].includes(s) ? s : "random"; try { localStorage.setItem("steelAndSkySide", side); } catch (e) {}
  for (const b of document.querySelectorAll("#side button")) b.setAttribute("aria-pressed", b.dataset.side === side);
}
$("side").onclick = e => { const b = e.target.closest("button"); if (b) setSide(b.dataset.side); };
setSide(side);
// How good the bots are
let difficulty = "normal"; try { difficulty = localStorage.getItem("steelAndSkyDifficulty") || difficulty; } catch (e) {}
function setDifficulty(d) {
  difficulty = Object.hasOwn(CONFIG.difficulties, d) ? d : "normal"; try { localStorage.setItem("steelAndSkyDifficulty", difficulty); } catch (e) {}
  for (const b of document.querySelectorAll("#difficulty button")) b.setAttribute("aria-pressed", b.dataset.level === difficulty);
}
$("difficulty").onclick = e => { const b = e.target.closest("button"); if (b) setDifficulty(b.dataset.level); };
setDifficulty(difficulty);
// Bots pick randomly within a class. Aircraft-heavy maps favor fighters and bombers.
const recentKey = "steelstormRecentVehicles";
let recent = [];
try {
  const saved = JSON.parse(localStorage.getItem(recentKey));
  if (Array.isArray(saved)) recent = saved.filter(id => typeof id === "string" && Object.hasOwn(CONFIG.vehicles, id)).slice(0, 3);
} catch (e) {}
let highlightedMap;
function warmModels() {
  if (!graphicsReady || navigator.connection?.saveData || document.hidden) return;
  const map = CONFIG.maps[highlightedMap];
  const team = map?.battle?.team || CONFIG.battle.team;
  const aircraft = team.plane > team.tank;
  const starters = aircraft ? ["typhoon", "b17", "a10", "f2", "sherman"] : ["sherman", "typhoon", "panzer", "b17", "t34"];
  const picks = [...new Set([...recent, ...starters])].filter(id => {
    const v = CONFIG.vehicles[id];
    return team[v.kind] && (!map?.only || map.only.includes(v.kind)) && !(v.bombs && map?.battle?.bombers === 0);
  });
  if (aircraft) picks.sort((a, b) => Number(CONFIG.vehicles[b].kind === "plane") - Number(CONFIG.vehicles[a].kind === "plane"));
  View.preloadModels(picks.slice(0, mode === "title" ? 3 : 5));
}
function highlightMap(e) {
  const id = e.target.closest(".card")?.dataset.map;
  if (!id || id === highlightedMap) return;
  highlightedMap = id;
  warmModels();
}
$("mapCards").addEventListener("pointerover", highlightMap);
$("mapCards").addEventListener("focusin", highlightMap);
document.addEventListener("visibilitychange", () => {
  if (!graphicsReady) return;
  if (document.hidden) View.preloadModels([]);
  else if (mode === "title" || mode === "maps") warmModels();
});
let lastMap = "";
$("mapCards").onclick = e => {
  const card = e.target.closest(".card"); if (!card) return;
  let id = card.dataset.map;
  if (id === "random") { const others = Object.keys(CONFIG.maps).filter(m => m !== lastMap); id = others[Math.floor(Math.random() * others.length)]; } // never the same one twice in a row
  lastMap = id;
  if (lobbyMaps === "create") { enterRoom("create", "", { public: true, map: id, side, difficulty }); }
  else if (lobbyMaps) { lobbyMaps = false; send({ type: "settings", map: id, side, difficulty }); show("together"); }
  else whenReady(() => newBattle(id), "Starting " + CONFIG.maps[id].name);
};
$("mapBack").onclick = () => show(lobbyMaps ? "together" : world ? "end" : "title");
function newBattle(mapId) {
  startAudio(); world = Sim.createWorld(mapId, side === "attack" || (side === "random" && Math.random() < 0.5) ? 0 : 1); me = Sim.addPlayer(world, { name: "You", team: 0 }); me.paint = paints; me.upgrades = upgrades; world.difficulty = difficulty; Sim.addBots(world); beginBattle(mapId);
}
function beginBattle(mapId) {
  lastBattle = { world, me }; document.body.classList.toggle("online", !!mirror); document.body.classList.toggle("noUpgrades", !!mirror && !mirror.allowUpgrades); View.setBlue(me.team); messages = []; feed = []; hits = []; View.newWorld(); look = { yaw: 0, pitch: -0.12 }; lastPos = V(0, 0, me.team ? 500 : -500); show("menu"); message(CONFIG.maps[mapId].name + (world.assault ? world.assault.attacker === me.team ? ": you are attacking!" : ": you are defending!" : ""), true);
}
$("start").onclick = () => { lobbyMaps = false; show("maps"); }; $("again").onclick = () => { if (mirror) { mainMenu(); openTogether(); } else { lobbyMaps = false; show("maps"); } };
$("howOpen").onclick = () => show("how"); $("howBack").onclick = () => show("title");
// The Credits menu: one box for each maker, with links to their models. The list comes from js/credits.js
function drawCredits() {
  const link = (text, href) => Object.assign(document.createElement("a"), { textContent: text, href, target: "_blank", rel: "noopener noreferrer" }), makers = new Map();
  for (const c of CREDITS.list) makers.set(c.by, [...(makers.get(c.by) || []), c]);
  $("makers").replaceChildren(...[...makers].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([by, all]) => {
    const card = document.createElement("section"); card.append(Object.assign(document.createElement("h3"), { textContent: by }));
    for (const c of all) { const line = document.createElement("div"); line.append(...(c.id ? [CONFIG.vehicles[c.id].name + ": "] : []), link(c.title, c.page)); card.append(line); }
    const terms = document.createElement("small"); terms.append(link(all[0].license, all[0].terms)); card.append(terms); return card;
  }));
  $("ourModels").textContent = CREDITS.ours.map(id => CONFIG.vehicles[id].name).sort().join(", ");
}
$("creditsOpen").onclick = () => { drawCredits(); show("credits"); $("credits").scrollTop = 0; }; $("creditsBack").onclick = () => show("title");
// Back to the main menu, which ends the battle
function mainMenu() { if (mirror) { mirror = null; send({ type: "leave" }); } landing = null; document.body.classList.remove("online", "noUpgrades"); View.setBlue(0); world = me = null; messages = []; feed = []; hits = []; hitMark = null; aimAt = null; lastPos = V(0, 0, 0); View.newWorld(); show("title"); }
// ---------- Play together: two computers on the same Wi-Fi ----------
// server.js runs the battle. This page sends what you press, and "mirror" shows what the server says is happening.
let mirror = null, line = null, lobbyInfo = null, lobbyMaps = false, lobbyNote = "", retry = 0, landing = null, wanted = false; // wanted: keep the line open
const myKey = (() => { let k = ""; try { k = sessionStorage.getItem("steelAndSkyKey") || ""; } catch (e) {} if (!k) { k = Math.random().toString(36).slice(2) + Date.now().toString(36); try { sessionStorage.setItem("steelAndSkyKey", k); } catch (e) {} } return k; })();
let myName = Account.read("Name"); $("myName").value = myName;
// For things that change quickly, like dragging a color: sends only the newest, at most 3 times a second
const soon = {};
function sendSoon(what, make) { if (!soon[what]) soon[what] = setTimeout(() => { soon[what] = 0; send(make()); }, 330); }
// Tells the server that someone is here. Without a key or the mouse for a few minutes, it asks, and then gives the place to someone else
let toldActive = 0;
function hereNow() {
  if (games === "idle") { games = null; watchGames(); }
  if (!line || ($("still").hidden && Date.now() - toldActive < 10000)) return;
  toldActive = Date.now(); $("still").hidden = true; send({ type: "active" });
}
for (const what of ["keydown", "mousedown", "mousemove", "wheel", "touchstart"]) addEventListener(what, hereNow, { capture: true, passive: true });
function send(m) { if (line && line.readyState === 1) line.send(JSON.stringify(m)); }
// Where the battle runs: on the computer this page came from. A page opened from a folder looks on its own computer, or at the address you typed.
// Coins are saved for each address, so the battle's own address sends you on to the usual one, if the game is shared there.
if (location.protocol === "http:" && location.port === String(Net.PORT)) {
  const usual = `http://${location.hostname}:${Net.USUAL}/`; fetch(usual, { mode: "no-cors", cache: "no-store" }).then(() => { if (!mirror) location.replace(usual); }, () => {});
}
// The page joins nothing until you choose. want: how to enter ("quick", "create", "join", or "back" once you have been in the room)
// room: what the room should be like, for making it, or for making it again if the server restarted
let roomCode = "", want = "quick", room = {}, failed = false, picked = false;
function enterRoom(how, code = "", about = {}) { leaveRoom(); want = how; roomCode = code; room = about; openTogether(); }
$("quickJoin").onclick = () => enterRoom("quick");
$("createRoom").onclick = () => enterRoom("create", "", { public: false });
$("createPublic").onclick = () => { lobbyMaps = "create"; show("maps"); };
// The list of open games. The server sends it again each time something changes, while the choices are on the screen
let watcher = null, games = null, watchAgain = 0;
function watchGames() {
  if (mode !== "together" || wanted) { clearTimeout(watchAgain); const ws = watcher; watcher = null; games = null; if (ws) ws.close(); return; }
  if (watcher) return;
  clearTimeout(watchAgain);
  const ws = watcher = dial();
  ws.onopen = () => ws.send(JSON.stringify({ type: "watch" }));
  ws.onmessage = e => { const m = JSON.parse(e.data); if (ws !== watcher) return; if (m.type === "games") games = m.games; else if (m.type === "busy" || m.type === "idle") { games = m.type; watcher = null; ws.close(); if (games === "busy") watchAgain = setTimeout(watchGames, 10000); } drawGames(); };
  ws.onclose = () => { if (ws !== watcher) return; watcher = null; games = false; drawGames(); watchAgain = setTimeout(watchGames, 2000); };
}
// A small picture of the map, a title, and a line of text
function gameRow(box, map, title, about) {
  const c = document.createElement("canvas"), x = c.getContext("2d"), text = document.createElement("div"), b = document.createElement("b"); c.width = 280; c.height = 130;
  if (map) x.drawImage(mapPicture(map), 0, 75, 280, 130, 0, 0, 280, 130);
  else { x.fillStyle = "#4d1216"; x.fillRect(0, 0, 280, 130); x.fillStyle = "#f3f1e7"; x.font = `bold 90px ${FONT}`; x.textAlign = "center"; x.fillText("?", 140, 97); }
  b.textContent = title; text.append(b, about); box.replaceChildren(c, text); return box;
}
const rulesOf = g => g.together ? "Co-op against bots" : "Versus";
function drawGames() {
  if (games === "busy" || games === "idle") { $("games").textContent = games === "busy" ? "The server is full. Trying again soon..." : "The list is resting. Move the mouse to see it again."; return; }
  if (!games || !games.length) { $("games").textContent = games ? "No open games yet. Create one, or click Quick Join." : games === false ? NO_ANSWER : "Looking for games..."; return; }
  $("games").replaceChildren(...games.map(g => {
    const row = gameRow(Object.assign(document.createElement("div"), { className: "game" }), g.map, g.map ? CONFIG.maps[g.map].name : "No map chosen yet", [`Host: ${g.host}`, rulesOf(g), `${g.count} of ${g.limit} players`, g.battle ? "In battle" : "Waiting to start"].join(" · "));
    row.firstChild.insertAdjacentHTML("afterend", Logos.svg(g.logo));
    const join = document.createElement("button"); join.textContent = g.open ? "Join" : g.count >= g.limit ? "Full" : "Closed"; join.disabled = !g.open;
    join.onclick = () => { enterRoom("join", g.room); picked = true; }; row.append(join); return row;
  }));
}
$("codeForm").onsubmit = e => {
  e.preventDefault();
  const code = $("roomCode").value.trim().toUpperCase();
  if (!/^[A-Z0-9-]{1,16}$/.test(code)) { lobbyNote = code ? "A code only has letters and numbers." : "Type the code your friend gave you."; return drawLobby(); }
  enterRoom("join", code);
};
let typed = ""; try { typed = localStorage.getItem("steelAndSkyServer") || ""; } catch (e) {} $("serverName").value = typed; $("typeServer").hidden = location.protocol !== "file:";
function serverAddress() {
  const endpoint = "__GAME_SERVER__";
  if (endpoint.startsWith("https://")) return endpoint.replace("https:", "wss:");
  if (location.protocol !== "file:") return `ws://${location.hostname}:${["", "80", String(Net.USUAL)].includes(location.port) ? Net.PORT : location.port}`;
  const m = /^(?:https?:\/\/)?([\w.-]+)(?::(\d+))?/.exec(typed.trim()); return m ? `ws://${m[1]}:${m[2] && +m[2] !== Net.USUAL ? m[2] : Net.PORT}` : `ws://localhost:${Net.PORT}`;
}
// On the website, the host's own browser runs the battle (js/online.js). On Wi-Fi, server.js does
const dial = () => Online.on ? new Online.Line() : new WebSocket(serverAddress()), NO_ANSWER = Online.on ? "Can't connect. Check your internet. Trying again..." : "Can't reach the game server. Trying again...";
const hosting = () => !!(lobbyInfo && lobbyInfo.hosted && lobbyInfo.players[lobbyInfo.you].host), friends = () => lobbyInfo.players.filter(p => p && p.on).length > 1;
addEventListener("beforeunload", e => { if (hosting() && friends()) e.preventDefault(); }); // closing the page would end the game for everyone
function connect() {
  clearTimeout(retry); if (!wanted || line) return;
  const ws = line = dial();
  ws.onopen = () => { lobbyNote = ""; failed = false; send({ type: "hello", ...room, want, room: roomCode, key: myKey, name: myName, logo: Account.read("Logo"), paint: paints }); };
  ws.onmessage = e => { if (ws === line) fromServer(JSON.parse(e.data)); };
  ws.onclose = () => {
    if (ws !== line) return; line = null; lobbyInfo = null; failed = true; $("still").hidden = true;
    if (mirror) { mirror = null; mainMenu(); lobbyNote = "The connection was lost. Trying to get back in..."; show("together"); }
    if (mode === "maps" && lobbyMaps) show("together"); else if (mode === "together") drawLobby();
    if (wanted) retry = setTimeout(connect, 1500);
  };
}
function openTogether() { wanted = true; startAudio(); show("together"); connect(); }
function leaveRoom() {
  wanted = false; failed = false; picked = false; lobbyMaps = false; lobbyNote = "";
  roomCode = ""; $("still").hidden = true; clearTimeout(retry);
  const ws = line;
  line = null;
  lobbyInfo = null;
  if (ws) ws.close();
}
function closeTogether() { leaveRoom(); show("title"); }
// A short message on top of any page
let noticeEnd = 0;
function notice(text) { $("notice").textContent = text; $("notice").hidden = false; clearTimeout(noticeEnd); noticeEnd = setTimeout(() => $("notice").hidden = true, 7000); }
function fromServer(m) {
  if (m.type === "lobby") { lobbyInfo = m; want = "back"; roomCode = m.room; room = { public: m.public, map: m.map, side: m.side, difficulty: m.difficulty }; if (!m.public) $("roomCode").value = m.room; if (mode === "together") drawLobby(); if (mode === "maps" && lobbyMaps && !m.players[m.you].host) show("together"); }
  if (m.type === "host") notice(`${m.left} left. You are the host now.`);
  if (m.type === "still") { $("stillNote").textContent = `Press a key or move the mouse in the next ${m.seconds} seconds, or you will leave the room.`; $("still").hidden = false; }
  if (m.type === "nobattle") notice(m.why === "address" ? "Your network already has a battle going. Try again when it ends." : "The server has no room for another battle. Try again in a few minutes.");
  if (["full", "moved", "noroom", "busy", "idle", "ended", "noway", "old"].includes(m.type)) { // back to the choices, with the reason
    const code = roomCode, listed = picked; leaveRoom();
    lobbyNote = { ended: "The host left, so the game ended.", noway: "Couldn't connect to that game. Some networks, like at schools and offices, block it. Try another game, or another network.", old: "That game uses another version. Reload this page, and ask the host to do the same.", busy: m.why === "address" ? "Too many players are connected from your network. Try again in a minute." : "The server is full. Try again in a few minutes.", idle: "You left the room, because nobody was here for a while.", full: "That room is full, or its battle is closed to new players.", moved: "You opened the game in another window, so this one stopped.", noroom: listed ? "That game just closed. Pick another one." : `There is no room with the code ${code}. Check it with your friend.` }[m.type];
    if (mirror) { mirror = null; mainMenu(); }
    show("together"); return;
  }
  if (m.type === "start") {
    startAudio(); mirror = new Net.Mirror(m); world = mirror.world; me = mirror.me; landing = null; lobbyMaps = false;
    for (const [id, paint] of m.paints) { const p = world.players.find(p => p.id === id); if (p) p.paint = p === me ? paints : paint; }
    me.input.weapon = "cannon"; beginBattle(m.map);
  }
  if (!mirror) return;
  if (m.type === "snap") mirror.push(m.s);
  if (m.type === "occupant") {
    const player = world.players.find(p => p.id === m.id);
    if (player) Object.assign(player, { name: m.name, paint: m.paint, bot: false });
  }
  if (m.type === "paint") { const p = world.players.find(p => p.id === m.id); if (p) p.paint = m.paint; }
  if (m.type === "deployed") { if (m.ok) landing = m.id; else if (mode === "menu") $("menuNote").textContent = m.reason; }
}
function drawLobby() {
  const L = lobbyInfo;
  $("chooser").hidden = wanted;
  $("noServer").hidden = !wanted || !!L || !failed || Online.on || location.protocol === "https:";
  $("lobby").hidden = !L;
  $("roomShare").hidden = !L || L.public;
  $("togetherBack").textContent = L ? "Leave room" : "Back";
  $("togetherTitle").textContent = !L ? "Play together" : L.public ? "Public game" : "Private room";
  const go = $("togetherGo");
  go.hidden = $("changeMap").hidden = true;
  if (!L) {
    drawGames();
    $("togetherNote").textContent = lobbyNote || (!wanted ? "Up to 8 players. Bots fill both teams." : failed ? NO_ANSWER : "Connecting...");
    return;
  }
  const you = L.players[L.you];
  const count = L.players.filter(p => p?.on).length;
  $("roomShown").textContent = L.room;
  $("togetherNote").textContent = L.battle ? "A battle is going on."
    : !you.host ? `You're in! Waiting for ${L.players.find(p => p?.host)?.name || "the host"} to ${L.map ? "start the battle" : "choose a map"}.`
    : !L.public && count < 2 ? "Share this code with your friends. Waiting for 1 more player..."
    : !L.map ? "You're the host. Choose a map, so others can see it before they join."
    : count < 2 ? "Your game is open, and others can see it in the list. Waiting for 1 more player..."
    : `${count} of ${L.limit} players are here. Start when everyone is ready.`;
  $("roomMap").hidden = !L.map;
  if (L.map) gameRow($("roomMap"), L.map, CONFIG.maps[L.map].name, rulesOf(L) + (CONFIG.maps[L.map].assault && L.side !== "random" ? `, the host's team ${L.side === "attack" ? "attacks" : "defends"}` : "") + `, ${CONFIG.difficulties[L.difficulty]?.name || "Normal"} bots`);
  go.hidden = L.battle ? L.playing[L.you] : !you.host;
  go.disabled = !L.battle && !!L.map && count < 2;
  $("changeMap").hidden = L.battle || !you.host || !L.map;
  go.textContent = L.battle ? "Back to the battle" : !L.map ? "Choose a map" : count < 2 ? "Waiting for players" : "Start battle";
  $("hostOptions").hidden = !you.host || L.battle;
  $("capacity").value = String(L.limit);
  for (const option of $("capacity").options) option.disabled = Number(option.value) < count;
  $("publicRoom").checked = L.public;
  $("lateJoin").checked = L.late;
  $("allowUpgrades").checked = L.allowUpgrades;
  $("upgradeRule").textContent = L.allowUpgrades ? "Vehicle upgrades on · Your saved upgrades apply" : "Vehicle upgrades off · Everyone uses base stats";
  $("teamPick").hidden = L.together || L.battle;
  for (const b of $("teamPick").querySelectorAll("button"))
    b.setAttribute("aria-pressed", Number(b.dataset.team) === you.team);
  for (const b of $("sides").querySelectorAll("button"))
    b.setAttribute("aria-pressed", (b.dataset.on === "yes") === L.together);
  $("roster").replaceChildren();
  L.players.forEach((p, i) => {
    if (!p) return;
    const box = document.createElement("div");
    const name = document.createElement("b");
    name.textContent = p.name + (i === L.you ? " (you)" : "");
    box.append(name, "Team " + (p.team ? "B" : "A") + (p.host ? " · Host" : "") + (p.on ? "" : " · Reconnecting"));
    box.insertAdjacentHTML("afterbegin", Logos.svg(p.logo));
    box.classList.toggle("on", p.on);
    $("roster").append(box);
  });
  $("address").hidden = !(L.hosted && you.host) && (!L.addresses.length || count >= L.limit);
  $("address").textContent = L.hosted ? "The game runs on your computer. Keep this page open, because it ends for everyone if you leave." : "Wi-Fi address: " + L.addresses.join(" or ");
}
$("capacity").onchange = e => send({ type: "settings", limit: Number(e.target.value) });
$("publicRoom").onchange = e => send({ type: "settings", public: e.target.checked });
$("allowUpgrades").onchange = e => send({ type: "settings", allowUpgrades: e.target.checked });
$("lateJoin").onchange = e => send({ type: "settings", late: e.target.checked });
$("teamPick").onclick = e => {
  if (e.target.dataset.team) send({ type: "team", team: Number(e.target.dataset.team) });
};
$("togetherOpen").onclick = () => whenReady(() => { leaveRoom(); show("together"); }, "Opening lobby");
$("togetherBack").onclick = () => { if (wanted) { leaveRoom(); show("together"); } else closeTogether(); };
$("togetherGo").onclick = () => { startAudio(); if (lobbyInfo.battle) send({ type: "join" }); else if (lobbyInfo.map) send({ type: "start" }); else $("changeMap").onclick(); };
$("changeMap").onclick = () => { lobbyMaps = "room"; show("maps"); };
$("sides").onclick = e => { if (e.target.dataset.on) send({ type: "settings", together: e.target.dataset.on === "yes" }); };
$("serverName").onchange = () => { typed = $("serverName").value; try { localStorage.setItem("steelAndSkyServer", typed); } catch (e) {} const ws = line; line = null; if (ws) ws.close(); connect(); if (watcher) { const old = watcher; watcher = null; old.close(); watchGames(); } };
$("myName").oninput = () => { myName = $("myName").value; Account.write("Name", myName); sendSoon("name", () => ({ type: "name", name: myName })); };
// Nothing is read from the keys while the page is hidden, so let go of everything
document.addEventListener("visibilitychange", () => { if (document.hidden && mirror) { keys = {}; send({ type: "input", i: { weapon: me.input.weapon } }); } });
let quitFrom = "paused"; for (const b of document.querySelectorAll(".quit")) b.onclick = () => { quitFrom = mode; show("quit"); $("quitNo").focus(); };
$("quitNo").onclick = () => show(quitFrom); $("quitYes").onclick = $("endMenu").onclick = () => { mainMenu(); closeTogether(); };
$("resume").onclick = () => me.vehicle ? play() : show("menu");
$("change").onclick = () => { if (Sim.canChange(me)) show("menu"); };
$("abandon").onclick = () => { askAbandon = true; refreshScreens(); $("abandonNo").focus(); };
$("abandonNo").onclick = () => { askAbandon = false; refreshScreens(); };
$("abandonYes").onclick = () => { if (mirror) { send({ type: "abandon" }); askAbandon = false; return refreshScreens(); } if (Sim.abandon(world, me)) show("menu"); else refreshScreens(); };
$("back").onclick = () => { if (me.vehicle) play(); };
$("kinds").onclick = e => { const kind = e.target.dataset.kind; if (kind) { const mine = onPage(kind).filter(id => CONFIG.vehicles[id].nation === nation); pickCard(!mine.length || mine.includes(lastPick[kind]) ? lastPick[kind] : mine[0]); refreshScreens(); } };
$("cards").onclick = e => { const c = e.target.closest(".card"); if (c) { pickCard(c.dataset.id); refreshScreens(); } };
$("unlockNo").onclick = () => { askUnlock = false; refreshScreens(); };
$("unlockYes").onclick = () => { const ok = unlock(choice); askUnlock = false; refreshScreens(); $("menuNote").textContent = ok ? `You unlocked the ${CONFIG.vehicles[choice].name}!` : "You don't have enough coins."; if (ok) tone(500, 1000, 0.4, 0.15); };
$("deploy").onclick = () => {
  if (isOut()) return play();
  if (isLocked(choice)) { askUnlock = purse.coins >= priceOf(choice); refreshScreens(); if (askUnlock) $("unlockNo").focus(); return; }
  if (mirror) return send({ type: "deploy", vehicle: choice, from: startNow(), levels: mirror.allowUpgrades ? upgrades[choice] : undefined }); // "deployed" comes back when it is done
  const r = Sim.deploy(world, me, choice, startNow());
  if (!r.ok) { $("menuNote").textContent = r.reason; return; }
  startDriving();
};
function startDriving() {
  radarSelected = false;
  const type = me.vehicle.type;
  if (me.vehicle.kind === "plane" || me.vehicle.kind === "tank") {
    recent = [type, ...recent.filter(id => id !== type)].slice(0, 3);
    try { localStorage.setItem(recentKey, JSON.stringify(recent)); } catch (e) {}
  }
  hits = []; look = { yaw: me.vehicle.yaw, pitch: { tank: -0.12, soldier: -0.05, plane: 0, ship: -0.1 }[me.vehicle.kind] }; cam = null; play();
  if (me.vehicle.boat) message("You are in the transport plane. It leaves soon!", true);
  else if (me.vehicle.spec.sub) message("Press Space to dive. Press right click to use the periscope", true);
  else message({ tank: world.assault ? `Drive to point ${Sim.frontPoint(world).name}` : "Drive to a point and capture it", soldier: me.vehicle.spec.gun.scope ? "Hold right click to look through the scope. Stand still to shoot straight" : world.assault ? `Run to point ${Sim.frontPoint(world).name}. Hold Shift to sprint` : "Run to a point and capture it. Hold Shift to sprint", plane: me.vehicle.spec.heli ? "Hold Space to take off. Hold Shift to go down" : me.vehicle.spec.hover && !me.vehicle.deck ? "Hold W and aim up to lift off. In the air, hold S to slow down and hover" : me.vehicle.deck ? "Hold W and the catapult will launch you" : "Hold W for power, then aim up to take off", ship: "Fire at the land or enemy ships. Shells take a few seconds to land" }[me.vehicle.kind], true);
}
let locked = false;
document.addEventListener("pointerlockchange", () => {
  const had = locked; locked = !!document.pointerLockElement;
  if (had && !locked && mode === "play") show("paused");
  if (locked && mode !== "play") document.exitPointerLock(); // the lock arrived after a menu opened
});

// ---------- Input ----------
const kindNow = () => me && me.vehicle ? me.vehicle.kind : "none", isKey = (code, action) => Settings.does(code, action, kindNow());
addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey || (e.target.tagName === "INPUT" && e.target.type !== "range")) return; // typing a name is not playing
  if (mode === "play" && (/^(Arrow|Space)/.test(e.code) || Settings.taken(e.code, kindNow()))) e.preventDefault();
  if (e.code === "Escape" && mode === "play") show("paused");
  if (!e.repeat) press(e.code);
});
addEventListener("keyup", e => release(e.code));
// Keys and mouse buttons work the same way. Mouse buttons are called Mouse0 (left), Mouse1 (middle), and Mouse2 (right).
let radarSelected = false;
function press(code) {
  if (isKey(code, "mute")) { muted = !muted; if (world) message(muted ? "Sound off. Press M to turn it on" : "Sound on", !muted); if (mode === "settings") drawSettings(); }
  if (mode !== "play") return;
  if (isKey(code, "stats")) peekStats(true);
  if (isKey(code, "radar") && !me.vehicle.spec.bombs) radarSelected = !radarSelected;
  if (isKey(code, "cannon") || isKey(code, "rifle")) pickWeapon(0);
  if (isKey(code, "mg") || isKey(code, "rocket")) pickWeapon(1);
  if (isKey(code, "aim") && me.vehicle && me.vehicle.kind !== "soldier" && (me.vehicle.kind !== "plane" || me.vehicle.spec.bombs || me.vehicle.spec.heli)) zoom = !zoom;
  keys[code] = true;
}
function release(code) { keys[code] = false; if (isKey(code, "stats")) peekStats(false); }
addEventListener("blur", () => { peekStats(false); keys = {}; });
addEventListener("mousedown", e => { if (mode === "play") { if (!document.pointerLockElement) grabMouse(); else if (isOut() && e.button === 0) watchNext(); press("Mouse" + e.button); if (e.button > 2) e.preventDefault(); } }); // side buttons would leave the page
addEventListener("mouseup", e => { release("Mouse" + e.button); if (e.button > 2 && (mode === "play" || mode === "settings")) e.preventDefault(); });
addEventListener("contextmenu", e => e.preventDefault());
addEventListener("mousemove", e => {
  if (mode !== "play") return;
  const foot = me.vehicle && me.vehicle.kind === "soldier", jet = me.vehicle && me.vehicle.kind === "plane" && !me.vehicle.spec.heli, s = zoom && !jet ? (foot ? 0.000035 * me.vehicle.spec.gun.zoom : 0.0006) : me.vehicle && me.vehicle.kind === "ship" ? 0.0014 : 0.0022;
  const turn = s * (zoom && !jet ? Settings.now.aimMouse : Settings.now.mouse) / 100;
  look.yaw -= clamp(e.movementX, -200, 200) * turn;
  const plane = me.vehicle && me.vehicle.kind !== "tank";
  look.pitch = clamp(look.pitch - clamp(e.movementY, -200, 200) * turn, plane ? -1.2 : -0.7, plane ? 1.2 : 0.4);
});
function pickWeapon(n) {
  const v = me.vehicle, weapon = v && { tank: ["cannon", "mg"], soldier: ["rifle", "rocket"], plane: [], ship: [] }[v.kind][n];
  if (!weapon || me.input.weapon === weapon || (weapon === "rocket" && !v.spec.rocket.ammo)) return;
  me.input.weapon = weapon; tone(700, 420, 0.07, 0.08);
}
const lookDir = () => V(Math.sin(look.yaw) * Math.cos(look.pitch), Math.sin(look.pitch), Math.cos(look.yaw) * Math.cos(look.pitch));
function readInput() {
  const v = me.vehicle, i = me.input, on = mode === "play", k = a => on && Settings.down(keys, a, v.kind) ? 1 : 0;
  if (!v) return;
  if (v.kind === "soldier") zoom = !!k("aim") && !v.drone; // soldiers aim while the button is held, tanks click to switch
  i.throttle = k("forward") - k("back"); i.steer = k("right") - k("left"); i.fire = !!k("fire"); i.repair = !!k("repair"); i.missile = !!k("missile"); i.reload = v.kind === "plane" ? radarSelected : !!k("reload");
  i.dodge = !!(k("roll") || k("jump") || k("special")); i.scope = !!(v.spec.sub && zoom); i.grenade = !!k("grenade"); i.smoke = !!k("smoke"); i.drone = !!k("drone"); i.boost = !!(k("boost") || k("sprint")); i.flares = !!(k("flares") || k("use")); // planes / soldiers
  i.aimDir = v.spec.bombs && zoom ? V(Math.sin(look.yaw), 0, Math.cos(look.yaw)) : lookDir(); i.aim = v.kind !== "plane" || v.spec.heli ? aimAt : null;
}

// Looking through a sniper scope
const scoped = () => !!(zoom && me && me.vehicle && me.vehicle.kind === "soldier" && me.vehicle.spec.gun.scope && !me.vehicle.boat && !me.vehicle.nest && !me.vehicle.drone && me.vehicle.weapon !== "rocket");
// A submarine under the water sees only what is down there with it, or what is inside the periscope
const submerged = v => !!v && !!v.spec.sub && Sim.hidden(v), blind = v => submerged(v) && !zoom;
const periscopeSize = () => Math.min(W, H) * 0.44;
function inSight(o, v) {
  if (!submerged(v) || o === v) return true; if (!zoom) return false;
  const p = View.project(add(o, V(0, o.kind === "ship" ? o.spec.tall / 3 : 1.5, 0))); return p.front && Math.hypot(p.x - W / 2, p.y - H / 2) < periscopeSize();
}
// ---------- Camera ----------
// First person, if the player picked it in the settings. Not while riding in a plane, or on a pillbox or anti-air gun
const firstPerson = v => !!v && (v.kind === "tank" ? Settings.now.firstTank : v.kind === "plane" ? Settings.now.firstPlane : v.kind === "soldier" && Settings.now.firstSoldier && !v.drone && !v.boat && !v.nest);
// Enemy planes the tank machine gun can reach, and where to aim so the bullets meet them.
const isTarget = (o, v) => o.kind === "plane" && !Sim.resting(o) && o.team !== v.team && spotted.has(o.id) && dist(o, v) < 700;
function leadPoint(o, v) {
  if (v.nest?.type !== "flak88") return Sim.ahead(o, dist(o, v) / (v.nest ? v.nest.spec : v.spec.mg).speed);
  const origin = Sim.nestPivot(v.nest), speed = v.nest.spec.speed;
  let time = dist(o, origin) / speed;
  for (let i = 0; i < 3; i++) time = (dist(Sim.ahead(o, time), origin) - 4) / speed;
  return add(Sim.ahead(o, time), V(0, CONFIG.gravity * time * time / 2, 0));
}
// Where a moving enemy ship will be when shells fired now would land
const shipLead = (o, v) => v.spec.sub ? add(Sim.intercept(add(v, v.Z, v.spec.long), o, v.spec.gun.speed), V(0, 3, 0)) : add(add(o, V(0, 3, 0)), o.Z, o.speed * flat(o, v) / (v.spec.gun.speed * 0.98));
const OLD_SIGHTS = { germany: ["panzer", "tiger", "jagdpanther"], russia: ["t34", "is2", "su100", "asu85"], us: ["sherman", "hellcat", "m56", "achilles"] }; // the lines in the gunsight. Every other tank has a modern one
// In first person your head moves a little: it leans with the vehicle, shakes with the engine and on rough ground, and is pushed back by the gun.
const head = { id: 0, tilt: 0, x: 0, y: 0, z: 0, kick: 0, was: null };
const bankOf = v => Math.atan2(v.X.y, v.Y.y);
function moveHead(v, dt) {
  if (head.id !== v.id) Object.assign(head, { id: v.id, tilt: 0, x: 0, y: 0, z: 0, kick: 0, was: { ...v.Z }, speed: v.speed });
  const plane = v.kind === "plane", k = Math.min(1, 6 * dt), t = performance.now() / 1000, ease = (key, to) => { head[key] += (clamp(to, -0.06, 0.06) - head[key]) * k; };
  head.tilt += ((plane ? 0.5 : 0.7) * Math.sin(bankOf(v)) - head.tilt) * k; head.kick *= Math.exp(-7 * dt);
  if (dt > 0) { const rate = V((v.Z.x - head.was.x) / dt, (v.Z.y - head.was.y) / dt, (v.Z.z - head.was.z) / dt); ease("y", -dot(rate, v.Y) * 0.05); ease("x", -dot(rate, v.X) * 0.03); ease("z", -(v.speed - head.speed) / dt * 0.004 - head.kick); head.was = { ...v.Z }; head.speed = v.speed; }
  const rough = plane ? (v.ground ? Math.min(1, v.speed / 30) * 0.008 : v.spec.heli ? 0.002 : 0.0006 + (v.boosting ? 0.003 : 0)) : Math.min(1, Math.abs(v.speed) / 12) * 0.014, hum = Math.sin(t * 31) + Math.sin(t * 47.3) * 0.7 + Math.sin(t * 12.7) * (plane ? 0.4 : 1.2);
  return V(head.x, head.y + rough * hum, head.z);
}
let flight = null; // the drone you are flying, or that just blew up: where it is, and where you looked before
function followDrone(v, dt) {
  const d = v && v.kind === "soldier" && v.drone; View.ownDrone = d ? d.id : 0;
  if (d) { if (!flight || flight.id !== d.id) flight = { id: d.id, v, look: { ...look } }; Object.assign(flight, { pos: V(d.x, d.y, d.z), dir: lookDir(), left: 0.6 }); return true; }
  if (!flight) return false;
  if (flight.left === 0.6) { flight.pos = add(add(flight.pos, flight.dir, -9), V(0, 3, 0)); flight.pos.y = Math.max(flight.pos.y, Sim.floor(world, flight.pos.x, flight.pos.z) + 1.5); } // step back to see the explosion
  if ((flight.left -= dt) > 0 && v) return true;
  if (v) look = flight.look; flight = null; return false;
}
function moveCamera(dt) {
  if (flight && flight.v !== (me && me.vehicle)) flight = null; // that soldier is gone
  const v = me && me.vehicle; let pos, dir = lookDir(), fov = 65, focus; const first = firstPerson(v);
  if (!v) {
    if (mode === "title" || !me) { const a = performance.now() / 14000; pos = V(Math.sin(a) * 170, 62, Math.cos(a) * 170); dir = norm(sub(V(0, 8, 0), pos)); focus = V(0, 0, 0); }
    else { if (isOut()) { if (!watchable().includes(watched)) watchNext(); if (watched) lastPos = V(watched.x, watched.y, watched.z); }
      pos = add(lastPos, V(-Math.sin(look.yaw) * 45, 28, -Math.cos(look.yaw) * 45)); dir = norm(sub(add(lastPos, V(0, 3, 0)), pos)); focus = lastPos; }
  } else if (followDrone(v, dt)) { pos = flight.pos; if (!v.drone) dir = flight.dir; fov = 78; focus = pos; lastPos = V(v.x, v.y, v.z);
  } else if (v.kind === "tank") {
    if (zoom) { pos = add(v, V(0, 3.1, 0)); fov = first ? 13 : 18; }
    else if (first) { const e = View.tankEye(v) || V(0, 3.4, 0), m = moveHead(v, dt); pos = add(v, Sim.toWorld(v, add(V(e.x, e.y, e.z), m))); fov = 70; } // standing in the hatch
    else pos = add(add(v, V(0, 5.2, 0)), dir, -13);
    focus = v; lastPos = V(v.x, v.y, v.z);
  } else if (v.kind === "ship") {
    const c = v.spec.view, sea = Sim.map.sea; if (v.spec.sub) { if (zoom) { pos = add(V(v.x, sea + (Sim.hidden(v) ? 2.4 : 7), v.z), v.Z, 3); fov = 16; } else if (blind(v)) { pos = add(V(v.x, sea - 6.5, v.z), dir, -36); pos.y = clamp(pos.y, sea - 22, sea - 1.2); } else pos = add(V(v.x, sea + c.high, v.z), dir, -c.back); }
    else if (zoom) { pos = add(v, V(0, c.zoom, 0)); fov = 16; } else pos = add(add(v, V(0, c.high, 0)), dir, -c.back);
    focus = v; lastPos = V(v.x, v.y, v.z);
  } else if (v.kind === "soldier") { // over the right shoulder
    const right = V(-Math.cos(look.yaw), 0, Math.sin(look.yaw)), head = add(add(v, V(0, 1.75, 0)), right, 0.75);
    if (v.nest) { // on a gun: over the roof of a pillbox, or behind an anti-air gun
      const at = Sim.nestPivot(v.nest); pos = v.nest.type === "pillbox" ? add(at, V(Math.sin(look.yaw) * 1.6, 1.5, Math.cos(look.yaw) * 1.6)) : add(add(at, V(0, v.nest.type === "flak88" ? 1.65 : v.nest.type === "howitzer" ? 2.4 : 1.1, 0)), dir, -2.9); fov = zoom ? 36 : 68; focus = v; lastPos = V(v.x, v.y, v.z);
    } else {
    let back = zoom ? 2 : 4.2; const wall = Sim.raycast({ vehicles: [] }, head, V(-dir.x, -dir.y, -dir.z), back + 0.4, 0); if (!wall.sky) back = Math.max(0.6, wall.dist - 0.4);
    pos = add(head, dir, -back); fov = zoom ? (v.weapon === "rocket" ? 34 : v.spec.gun.zoom) : 68; if (v.boat) { pos = add(add(v.boat, V(0, 5, 0)), dir, -34); fov = 68; } else if (v.chute) { pos = add(add(v, V(0, 3, 0)), dir, zoom && v.chute === "open" ? -3 : -11); } else if (scoped()) pos = add(v, V(0, 1.65, 0)); if (first) { pos = add(v, V(0, 1.65, 0)); if (!zoom) fov = 72; } focus = v; lastPos = V(v.x, v.y, v.z);
    }
  } else {
    const big = v.spec.scale || 1, spot = zoom && v.spec.bombs && !v.ground && Sim.bombSpot(world, v);
    if (spot) { pos = V(v.x, v.y - 3, v.z); dir = norm(sub(spot, pos)); } // bombsight: looks at the spot where a bomb would land
    else if (first) pos = add(Sim.pilotEye(v), Sim.toWorld(v, moveHead(v, dt)));
    else pos = add(add(v, dir, -19 * big), V(0, 4.5 * big, 0));
    fov = planeFov += ((spot ? 34 : v.spec.heli && zoom ? 26 : v.boosting ? 82 : first ? 74 : 68) - planeFov) * (1 - Math.exp(-5 * dt)); focus = v; lastPos = V(v.x, v.y, v.z);
  }
  if (!blind(v) && !flight) pos.y = Math.max(pos.y, (v && v.kind === "plane" ? Sim.floor(world, pos.x, pos.z) : Sim.height(pos.x, pos.z)) + (v && v.kind === "soldier" ? 0.5 : 1.2));
  shake *= Math.exp(-6 * dt);
  cam = pos; camDir = dir;
  View.look(add(pos, V((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0)), dir, fov, focus, flight || (first && v.kind !== "tank") ? 0.12 : first && !zoom ? 0.25 : 0.5, first && !flight && !zoom && (v.kind === "tank" || v.kind === "plane") ? head.tilt : 0);
  if (v && !flight && (v.kind !== "plane" || v.spec.heli)) {
    const skip = v.spec.heli ? (first ? 3 : 25) : v.kind === "soldier" ? (scoped() || first ? 0.8 : v.nest ? 5.8 : 4.5) : v.kind === "ship" ? (zoom ? 5 : v.spec.view.skip) : zoom || first ? 3 : 16, from = add(pos, dir, skip); // start past our own tank
    aimAt = Sim.raycast(world, from, dir, v.kind === "ship" ? 1500 : 900, v.id); aimAt = { ...aimAt.point, sky: aimAt.sky, range: aimAt.dist, vehicle: aimAt.vehicle };
    if (blind(v)) aimAt = { ...V(v.x + Math.sin(look.yaw) * 400, Sim.map.sea, v.z + Math.cos(look.yaw) * 400), sky: true, range: 400, vehicle: null }; // only a direction
    // On a ship, aiming close to an enemy ship's orange circle uses that ship's distance.
    if (v.kind === "ship") {
      let near = 0.03;
      for (const o of world.vehicles) if (o.kind === "ship" && o.team !== v.team && spotted.has(o.id) && !Sim.hidden(o) && inSight(o, v)) {
        const at = shipLead(o, v), to = sub(at, pos), angle = Math.acos(clamp(dot(norm(to), dir), -1, 1));
        if (angle < near) { near = angle; const p = add(pos, dir, Math.hypot(to.x, to.y, to.z)); aimAt = { ...p, y: Math.max(p.y, Sim.map.sea), sky: false, range: flat(p, v), vehicle: null }; }
      }
    }
    // With the machine gun, line the bullets up with the crosshair at the distance of the plane being aimed at.
    if (v.nest?.type !== "howitzer" && (v.weapon === "mg" || v.nest)) {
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
function message(text, good) { messages.unshift({ text, good, life: 2.6 }); messages.length = Math.min(messages.length, 6); }
// The X at the crosshair when your shot lands. A bigger result is never covered by a smaller one.
const HIT = { blocked: { rank: 0, color: "#c3cbce", size: 9, life: 0.3 }, hurt: { rank: 1, color: "#ffd23c", size: 13, life: 0.4 }, destroyed: { rank: 2, color: "#ff4a30", size: 20, life: 0.9 } };
function markHit(kind) { const k = HIT[kind]; if (!hitMark || k.rank >= hitMark.rank) hitMark = { ...k, max: k.life }; }
function handle(e) {
  View.event(e);
  const d = e.x === undefined || !cam ? 0 : dist(e, cam), loud = 1 / (1 + (d / 60) ** 2);
  if (e.type === "message" && e.to === me.id) { message(e.text, e.good); if (e.good) tone(520, 760, 0.1, 0.08); else tone(260, 160, 0.14, 0.09); }
  if (e.type === "destroyed") {
    feed.unshift({ text: e.text, team: e.team, life: 7 }); feed.length = Math.min(feed.length, 5); if (e.kind !== "soldier") { noise(1.1, 380, 0.7 * loud); shake = Math.max(shake, 1.2 * loud); }
    if (e.by === me.id) { markHit("destroyed"); message(`${{ soldier: "Soldier down", ship: `Enemy ${e.unit} sunk` }[e.kind] || "Enemy destroyed"}! +${e.points}`, true); tone(440, 880, 0.3, 0.16); }
    if (e.victim === me.id) setTimeout(() => { if (me && !me.vehicle && !world.over && mode !== "together" && mode !== "maps" && mode !== "title" && mode !== "paint" && mode !== "stats" && mode !== "settings" && !(isOut() && mode === "play")) show("menu"); }, 1300);
  }
  if (e.type === "collapse") { noise(1.6, 260, 0.8 * loud); shake = Math.max(shake, 1.2 * loud); }
  if (e.type === "blast") { noise(0.4 + e.size * 0.15, 500, Math.min(0.6, 0.2 * e.size) * loud); shake = Math.max(shake, e.size * 0.3 * loud); }
  if (e.type === "splash" && e.size > 0.5) noise(0.8, 900, 0.25 * loud);
  if (e.type === "catapult") { noise(1.1, 1600, 0.5 * loud, "engines"); tone(160, 520, 0.7, 0.08 * loud, "engines"); }
  if (e.type === "land" && e.cable) tone(700, 240, 0.35, 0.12 * loud, "engines");
  if (e.type === "bomb") { noise(0.25, 700, 0.3 * loud); tone(320, 180, 0.2, 0.06 * loud, "guns"); }
  if (e.type === "whistle") tone(1900, 420, 1.8, 0.16 * loud, "guns");
  if (e.type === "cannon" && e.turret !== undefined) shipGun(e.big ? e.boom > 1.2 ? "huge" : "big" : "small", e.big ? Math.min(0.6, 0.45 * e.boom) / (1 + (d / (170 * e.boom)) ** 2) : 0.25 / (1 + (d / 110) ** 2), d); // only ships have numbered turrets
  if (e.type === "cannon") { if (e.turret === undefined) noise(0.5, 700, 0.5 * loud); if (me.vehicle && e.id === me.vehicle.id) { shake = firstPerson(me.vehicle) ? 0.12 : 0.5; head.kick = 0.5; } }
  if (e.type === "flares") { noise(0.35, 2600, 0.45 * loud); tone(900, 300, 0.4, 0.08 * loud, "guns"); }
  if (e.type === "mg" && e.heavy) noise(0.07, 1300, 0.24 * loud);
  else if (e.type === "mg") {
    const gun = e.gun && CONFIG.vehicles[e.gun].gun; if (gun && gun.scope) { noise(0.45, 900, 0.5 * loud); noise(0.06, 3000, 0.3 * loud); } else if (gun && gun.single) noise(0.13, 1500, 0.28 * loud); else noise(0.05, 2200, 0.13 * loud);
    if (gun && gun.kick && me.vehicle && e.id === me.vehicle.id) look.pitch = Math.min(1.2, look.pitch + gun.kick * (scoped() ? 0.4 : 1));
  }
  if (e.type === "bounce") tone(1500, 500, 0.25, 0.14 * loud, "guns");
  if (e.type === "landed" && e.to === me.id) {
    markHit(e.hurt ? "hurt" : "blocked");
    if (performance.now() - hitSound > 80) { hitSound = performance.now(); if (e.hurt) tone(1400, 900, 0.07, 0.11); else tone(420, 300, 0.07, 0.07); }
  }
  if (e.type === "throw") noise(0.12, 1400, 0.18 * loud);
  if (e.type === "smoke") noise(2.2, 3200, 0.22 * loud);
  if (e.type === "torpedo") { noise(0.8, 700, 0.4 * loud); tone(140, 60, 0.6, 0.14 * loud, "guns"); }
  if (e.type === "dive") { noise(1.8, 600, 0.35 * loud, "engines"); tone(300, 90, 1.4, 0.06 * loud, "engines"); }
  if (e.type === "charges") { noise(0.4, 500, 0.45 * loud); tone(200, 90, 0.3, 0.1 * loud, "guns"); }
  if (e.type === "depth") { noise(1.5, 240, 0.9 * loud); shake = Math.max(shake, 1.1 * loud); }
  if (e.type === "jump") noise(0.9, 800, 0.35 * loud, "engines");
  if (e.type === "chute") { noise(0.35, 1100, 0.4 * loud); tone(220, 90, 0.2, 0.09 * loud, "engines"); }
  if (e.type === "touch") noise(0.15, 400, 0.3 * loud);
  if (e.type === "rocket") noise(0.7, 1500, 0.35 * loud);
  if (e.type === "missile") noise(0.9, 1300, 0.4 * loud);
  if (e.type === "lock" && e.to === me.id) tone(1100, 1100, 0.22, 0.12);
  if (e.type === "hurt" && e.to === me.id) {
    const same = hits.find(h => h.hurt === e.hurt && Math.cos(h.angle - e.angle) > 0.9); // many bullets from one place share a mark
    if (same) { same.angle = e.angle; same.life = 1.1; } else hits.push({ angle: e.angle, hurt: e.hurt, life: 1.1 });
    noise(0.08, e.hurt ? 450 : 1800, e.hurt ? 0.3 : 0.1);
  }
  if (e.type === "boost") noise(1.2, 1000, 0.4 * loud, "engines");
  if (e.type === "roll") noise(0.6, 900, 0.3 * loud, "engines");
  if (e.type === "capture") message(`${e.team === me.team ? "Your team" : "The enemy"} captured ${e.name}${e.next ? e.team === me.team ? `! Now take ${e.next}` : `! Fall back to ${e.next}` : ""}`, e.team === me.team);
  if (e.type === "capture" && e.next && e.team === me.team) message(`Your team starts from ${e.name} now`, true);
  if (e.type === "stand") {
    message(e.team === me.team ? world.assault && e.team === world.assault.defender ? "LAST STAND! Take C back, or nobody can come back" : world.assault ? "LAST STAND! No more tickets, so nobody can come back" : "LAST STAND! Nobody can come back. Take all 3 points to win" : "The enemy is making a last stand! Destroy them all", e.team !== me.team);
    tone(e.team === me.team ? 330 : 440, e.team === me.team ? 165 : 660, 1.1, 0.16);
  }
  if (e.type === "saved") message(e.team === me.team ? `You took ${e.name} back! Your team can come back again` : `They took ${e.name} back, so they can come back again`, e.team === me.team);
  if (e.type === "few") message(e.team === me.team ? `Only ${e.n} of you left!` : `Only ${e.n} enem${e.n === 1 ? "y" : "ies"} left! Look at your map`, e.team !== me.team);
  if (e.type === "held") message(e.team === me.team ? `Your team saved ${e.name}!` : `The enemy pushed you back from ${e.name}`, e.team === me.team);
}
const COL = View.TEAM;
function text(s, x, y, size, color, align = "left", bold = true) {
  if (typeof s === "string") s = Settings.reword(s, kindNow());
  ctx.font = `${bold ? "bold " : ""}${size}px ${FONT}`; ctx.textAlign = align; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(8,4,5,.65)"; ctx.lineJoin = "round"; ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y);
}
function ring(x, y, r, color, width = 2) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); }
function drawHud(dt) {
  ctx.clearRect(0, 0, W, H);
  if (!me || mode === "title" || mode === "menu" || mode === "paint" || mode === "upgrade") return; // these pages cover the battle
  const v = me.vehicle, ship = !!v && v.kind === "ship", eye = v && v.drone ? v.drone : v ? add(v, V(0, ship ? 15 : 3, 0)) : cam;
  if (v && v.kind === "tank" && firstPerson(v)) {
    if (zoom) gunSight(v);
    else if (!View.openTank(v)) tankInterior(v);
  } // under everything else
  // Tickets and points
  const A = world.assault, now = Sim.frontPoint(world); // on attack maps, the defenders have a clock instead of tickets
  const left = Math.ceil(Math.max(0, A ? A.left : CONFIG.battle.maxTime - world.time)), clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  panel(W / 2 - 200, 0, 400, 94, "bottom");
  [0, 1].forEach(t => {
    const x = W / 2 + (t ? 110 : -110), side = t ? "left" : "right", stand = world.stand[t], timer = A && t === A.defender && !stand;
    if (stand) { text(world.left[t], x, 42, 32, "#ffc861", side); text(world.left[t] === 1 ? "fighter left" : "fighters left", x, 60, 14, COL[t], side, false); return; }
    text(timer ? clock : Math.ceil(world.tickets[t]), x, 42, 32, timer && A.left < 30 ? "#ffc861" : COL[t], side);
    if (A) text(timer ? "time left" : "tickets", x, 60, 14, COL[t], side, false);
  });
  if (A) {
    const attack = A.attacker === me.team, saving = world.stand[A.defender], wrong = v && v.kind !== "plane" && attack && A.order.find((q, i) => i > A.now && flat(q, v) < q.r);
    text(wrong ? `Point ${wrong.name} is locked. Capture ${now.name} first!` : saving ? attack ? `Destroy them all, or hold ${now.name}! ${clock}` : `Last stand! Take ${now.name} back! ${clock}` : attack ? `${world.stand[me.team] ? "Last stand" : "Attack"}! Capture point ${now.name}` : `Defend! Hold point ${now.name}`, W / 2, 80, 18, wrong ? "#ffc861" : "#f3f1e7", "center");
  } else if (world.stand[me.team] || world.stand[1 - me.team]) text(`${clock}  ${world.stand[me.team] ? "Last stand! Take all 3 points" : "Destroy them all!"}`, W / 2, 82, 18, "#ffc861", "center");
  else text(left > 60 ? clock : `${clock}  Most points wins!`, W / 2, 82, 20, left > 60 ? "#f3f1e7" : "#ffc861", "center");
  (A ? A.order : world.points).forEach((q, i) => {
    const x = W / 2 + (i - 1) * 58, y = 32, c = q.owner < 0 ? "#f3f1e7" : COL[q.owner];
    ctx.globalAlpha = A && q !== now ? 0.45 : 1;
    ctx.fillStyle = "rgba(10,5,6,.6)"; ctx.beginPath(); ctx.arc(x, y, 21, 0, 7); ctx.fill();
    ctx.strokeStyle = q.prog > 0 ? COL[0] : COL[1]; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.abs(q.prog)); ctx.stroke();
    text(q.name, x, y + 8, 23, c, "center");
    const p = View.project(V(q.x, q.y + 22, q.z));
    if (p.front && v && !blind(v)) { text(q.name, p.x, p.y, 20, c, "center"); text(`${Math.round(flat(q, v))} m`, p.x, p.y + 16, 14, c, "center", false); }
    ctx.globalAlpha = 1;
  });
  // Names over your own team. Enemies have none, so you have to look for them.
  if ((spotTimer -= dt) <= 0) {
    spotTimer = 0.25; spotted.clear();
    for (const o of world.vehicles) if (o.team === me.team || (Sim.hidden(o) ? !!v && Sim.onSonar(v, o) : dist(o, eye) < (v && v.spec.radar || 1) * (o.kind === "plane" && Sim.radarSize(o) < 0.8 ? CONFIG.radar.range * Sim.radarSize(o) : o.kind === "ship" || (ship && o.kind !== "soldier") ? 1000 : o.kind === "soldier" ? (o.nest && o.nest.type === "pillbox" ? 0 : ship ? 600 : scoped() ? 500 : 260) : o.kind === "plane" || (v && v.kind === "plane") ? 800 : 480) && Sim.canSee(eye, add(o, V(0, o.kind === "soldier" ? 1.5 : 2.4, 0))))) spotted.add(o.id);
  }
  for (const o of world.vehicles) {
    if (o === v || o.team !== me.team || !inSight(o, v)) continue;
    const foot = o.kind === "soldier", far = dist(o, eye);
    const p = View.project(add(o, V(0, foot ? 2.5 : o.kind === "ship" ? o.spec.tall : o.kind === "tank" ? 5 : 4, 0)));
    if (!p.front) continue;
    if (foot && far > 60) { // far soldiers just get a small arrow, to keep the screen clear
      if (far < (ship ? 700 : scoped() ? 500 : 400)) { ctx.fillStyle = COL[o.team]; ctx.beginPath(); ctx.moveTo(p.x - 4, p.y - 8); ctx.lineTo(p.x + 4, p.y - 8); ctx.lineTo(p.x, p.y - 2); ctx.fill(); }
      continue;
    }
    text(o.player.name, p.x, p.y - 7, foot ? 13 : 15, COL[o.team], "center");
  }
  for (const d of world.drones) if (!v || v.drone !== d) { // red marks around enemy drones close by, blue ones around friends
    const far = dist(d, eye); if (far > 150 || !Sim.canSee(eye, d)) continue; const p = View.project(d); if (p.front) { ring(p.x, p.y, 9 + 60 / (far + 4), COL[d.team], 2); text(d.team === me.team ? "Drone" : "Enemy drone", p.x, p.y - 18, 14, COL[d.team], "center"); }
  }
  if (v) ({ tank: tankHud, plane: planeHud, soldier: soldierHud, ship: shipHud })[v.kind](v);
  if (v && v.boat) {
    const b = v.boat, life = Math.min(b.parts.engine, b.parts.wings, b.parts.tail), n = `${b.riders.length} of ${b.spec.seats.length} in`; text(b.mode !== "wait" ? "Press Space to jump!" : `${b.spec.name}: ${n}, leaving in ${Math.max(1, Math.ceil(b.leave))}`, W / 2, H * 0.3, 26, "#ffd98a", "center");
    ctx.fillStyle = "rgba(10,5,6,.7)"; ctx.fillRect(W / 2 - 90, H * 0.3 + 12, 180, 9); ctx.fillStyle = life > 50 ? "#b9f07c" : "#ff8a3c"; ctx.fillRect(W / 2 - 88, H * 0.3 + 14, 176 * life / 100, 5);
  }
  // Small curved marks near the crosshair point to where a hit came from. Red hurt you, white did not.
  hits = hits.filter(h => (h.life -= dt) > 0);
  if (!v && mode === "play" && isOut()) {
    text("You are out. Your team is making its last stand!", W / 2, H - 78, 24, "#ffc861", "center");
    if (watched) text(`Watching ${watched.player.name}. Click to watch someone else`, W / 2, H - 48, 18, "#f3f1e7", "center");
  }
  if (v) for (const h of hits) {
    const a = -Math.PI / 2 - (h.angle - look.yaw);
    ctx.globalAlpha = Math.min(1, h.life * 1.6); ctx.lineCap = "round";
    for (const [color, width] of [["rgba(8,4,5,.55)", 9], [h.hurt ? "#ff4a30" : "#f3f1e7", 5]]) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(W / 2, H / 2, 72, a - 0.3, a + 0.3); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.lineCap = "butt";
  }
  if (hitMark && (hitMark.life -= dt) <= 0) hitMark = null;
  if (hitMark) {
    const pop = 1 + 0.35 * Math.max(0, 1 - (hitMark.max - hitMark.life) / 0.1), r0 = 8 * pop, r1 = (8 + hitMark.size) * pop; // starts big, then snaps in
    ctx.globalAlpha = Math.min(1, hitMark.life * 6); ctx.lineCap = "round";
    for (const [color, width] of [["rgba(8,4,5,.7)", 7], [hitMark.color, 3.5]]) {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { ctx.moveTo(W / 2 + a * r0, H / 2 + b * r0); ctx.lineTo(W / 2 + a * r1, H / 2 + b * r1); } ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineCap = "butt";
  }
  messages.forEach((m, i) => { m.life -= dt; ctx.globalAlpha = clamp(m.life * 2, 0, 1); text(m.text, W / 2, Math.max(122, H * 0.15) + i * 27, i ? 19 : 24, m.good ? "#d6f0a4" : "#ffb199", "center"); });
  feed.forEach((m, i) => { m.life -= dt; ctx.globalAlpha = clamp(m.life, 0, 1); text(m.text, 18, 34 + i * 22, 17, m.team < 0 ? "#f3f1e7" : COL[m.team]); });
  ctx.globalAlpha = 1; messages = messages.filter(m => m.life > 0); feed = feed.filter(m => m.life > 0);
  if (muted) text(`Sound off (${Settings.key("mute")})`, W - 18, 28, 16, "#ffc861", "right");
  if (Settings.now.fps && fps) text(`${fps} FPS`, W - 18, muted ? 50 : 28, 16, fps < 25 ? "#ff7657" : fps < 45 ? "#ffc861" : "#b9f07c", "right");
  minimap(v); if (v && v.kind === "plane") radar(v, dt);
}
// A black panel with a red edge, behind the battle display
function panel(x, y, w, h, edge = "left") { ctx.fillStyle = "rgba(10,5,6,.62)"; ctx.fillRect(x, y, w, h); ctx.fillStyle = "#d01822"; if (edge === "left") ctx.fillRect(x, y, 4, h); else ctx.fillRect(x, y + h - 3, w, 3); }
function parts(v, extra) {
  const list = [...Object.entries(v.parts).map(([k, h]) => [k, k === "health" ? h / v.spec.health * 100 : h]), ...(v.fuel === undefined ? [] : [["fuel", v.fuel]])], y = H - 34 - list.length * 21;
  ctx.font = `bold 21px ${FONT}`; const top = y - 40 - (extra.length - 1) * 25; panel(8, top, Math.max(250, ...extra.map(s => ctx.measureText([].concat(s)[0]).width + 28)), H - 12 - top);
  extra.forEach((s, i) => { const [label, color] = [].concat(s); text(label, 20, y - 12 - (extra.length - 1 - i) * 25, 21, color || "#f3f1e7"); });
  list.forEach(([k, h], i) => {
    const c = v.broken[k] ? "#ff7657" : h < 50 ? "#ffc861" : "#b9d98a";
    text(k === "wings" && v.spec.heli ? "Rotor" : k[0].toUpperCase() + k.slice(1), 20, y + 16 + i * 21, 16, c); ctx.fillStyle = "rgba(10,5,6,.6)"; ctx.fillRect(82, y + 6 + i * 21, 100, 9); ctx.fillStyle = c; ctx.fillRect(82, y + 6 + i * 21, h, 9);
    if (v.broken[k]) text("Broken", 190, y + 16 + i * 21, 15, c);
    else if (k === "fuel" && Sim.leaking(v)) text("Leaking!", 190, y + 16 + i * 21, 15, "#ffc861");
  });
}
// Crosshairs, in the color and size from the settings. cross: lines from r0 to r1. dotRing: a dot with a circle around it.
function crossPen(g) { const z = Settings.SIZES[Settings.now.size]; g.strokeStyle = g.fillStyle = Settings.COLORS[Settings.now.color]; g.lineWidth = 2 * Math.max(1, z); g.beginPath(); return z; }
function cross(g, x, y, r0, r1, top) { const z = crossPen(g); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], ...(top ? [[0, -1]] : [])]) { g.moveTo(x + a * r0 * z, y + b * r0 * z); g.lineTo(x + a * r1 * z, y + b * r1 * z); } g.stroke(); }
function dotRing(g, x, y, r) { const z = crossPen(g), d = 1.5 * z; if (r) { g.arc(x, y, r * z, 0, 7); g.stroke(); } g.fillRect(x - d, y - d, d * 2, d * 2); }
// What the gunner sees when you zoom in first person: a dark tube with the lines of that country's sight
function gunSight(v) {
  const x = W / 2, y = H / 2, old = Object.keys(OLD_SIGHTS).find(k => OLD_SIGHTS[k].includes(v.type)), r = Math.min(W, H) * 0.45, line = (...p) => { ctx.beginPath(); for (const [a, b, c, d] of p) { ctx.moveTo(x + a, y + b); ctx.lineTo(x + c, y + d); } ctx.stroke(); };
  ctx.save(); ctx.fillStyle = "#040505"; ctx.beginPath(); ctx.rect(0, 0, W, H); if (old) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832, true); ctx.closePath(); } else ctx.roundRect(x - r * 1.45, y - r * 0.95, r * 2.9, r * 1.9, 46); ctx.fill("evenodd");
  const edge = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * (old ? 1 : 1.7)); edge.addColorStop(0, "rgba(4,5,5,0)"); edge.addColorStop(1, old ? "rgba(4,5,5,.75)" : "rgba(4,5,5,.5)"); ctx.fillStyle = edge; ctx.beginPath(); if (old) ctx.arc(x, y, r, 0, 7); else ctx.roundRect(x - r * 1.45, y - r * 0.95, r * 2.9, r * 1.9, 46); ctx.fill();
  const ink = old ? "rgba(12,14,12,.9)" : "#7dff9a"; ctx.strokeStyle = ctx.fillStyle = ink; ctx.lineWidth = 2; ctx.font = `bold 13px ${FONT}`; ctx.textAlign = "left";
  if (old === "germany") { const tri = (at, s) => { ctx.beginPath(); ctx.moveTo(x + at, y + 3); ctx.lineTo(x + at + s, y + 3 + s * 1.7); ctx.lineTo(x + at - s, y + 3 + s * 1.7); ctx.closePath(); ctx.stroke(); }; tri(0, 11); for (const i of [1, 2, 3]) for (const s of [-1, 1]) tri(s * i * 46, 6); line([0, r * 0.5, 0, r * 0.96]); }
  else if (old === "russia") { line([-13, 20, 0, 3], [0, 3, 13, 20], [0, 26, 0, r * 0.96]); for (const i of [1, 2, 3, 4]) for (const s of [-1, 1]) line([s * i * 34, 3, s * i * 34, i % 2 ? 13 : 20]); }
  else if (old) { line([-r * 0.7, 0, -26, 0], [26, 0, r * 0.7, 0], [0, 26, 0, r * 0.7]); for (const i of [1, 2, 3, 4]) for (const s of [-1, 1]) line([s * i * 48, -6, s * i * 48, 6]); }
  else { line([-r * 0.55, 0, -34, 0], [34, 0, r * 0.55, 0], [0, 34, 0, r * 0.45], [0, -34, 0, -r * 0.3]); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) line([a * 34, b * 20, a * 34, b * 34], [a * 34, b * 34, a * 20, b * 34]); }
  if (!old) { const at = x + r * 0.8, top = y + r * 0.8, c = "#7dff9a"; text(aimAt && !aimAt.sky ? `RANGE ${String(Math.round(aimAt.range)).padStart(4, "0")}` : "RANGE ----", x - r * 0.8, top, 19, c); text(v.weapon === "mg" ? "MG" : v.cool > 0 ? "LOADING" : "READY", at, top, 19, v.cool > 0 && v.weapon !== "mg" ? "#ffc861" : c, "right"); // the turret seen from above, on your hull
    const a = v.turret, cx = x, cy = top - 8; ctx.strokeStyle = c; ctx.strokeRect(cx - 9, cy - 14, 18, 28); ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.moveTo(cx, cy); ctx.lineTo(cx - Math.sin(a) * 24, cy - Math.cos(a) * 24); ctx.stroke(); }
  ctx.restore();
}
// Cache the steel surround. Only the traverse dial and breech lamp move.
let armor;
function tankInterior(v) {
  const unit = Math.min(W / 1100, H / 650);
  const sill = H * 0.84;
  if (!armor || armor.width !== W || armor.height !== H) {
    armor = document.createElement("canvas");
    armor.width = W;
    armor.height = H;
    const c = armor.getContext("2d");
    const steel = c.createLinearGradient(0, 0, 0, H);
    ["#111413", "#454940", "#252923", "#101211"].forEach((color, i) => steel.addColorStop(i / 3, color));
    c.fillStyle = steel;
    c.fillRect(0, 0, W, H);
    const port = new Path2D();
    const x = W * 0.065, y = H * 0.105, bevel = 58 * unit;
    port.moveTo(x + bevel, y);
    port.lineTo(W - x - bevel, y);
    port.lineTo(W - x, y + bevel);
    port.lineTo(W - x, sill - bevel);
    port.lineTo(W - x - bevel, sill);
    port.lineTo(x + bevel, sill);
    port.lineTo(x, sill - bevel);
    port.lineTo(x, y + bevel);
    port.closePath();
    c.lineJoin = "round";
    for (const [width, color] of [[65,"#080908"],[61,"#686b5e"],[57,steel],[34,"#161815"],[27,"#070908"]]) {
      c.strokeStyle = color;
      c.lineWidth = width * unit;
      c.stroke(port);
    }
    c.globalCompositeOperation = "destination-out";
    c.fill(port);
    c.globalCompositeOperation = "source-over";
    c.save();
    c.clip(port);
    c.shadowColor = "#000";
    c.shadowBlur = 35 * unit;
    c.stroke(port);
    c.restore();
    // Fasteners along the top and bottom flanges
    for (const row of [y - 21 * unit, sill + 21 * unit]) {
      for (const fraction of [0.19, 0.34, 0.66, 0.81]) {
        c.fillStyle = "#10120f";
        c.strokeStyle = "#808174";
        c.lineWidth = unit;
        c.beginPath();
        c.arc(W * fraction, row, 5 * unit, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
    }
  }
  ctx.drawImage(armor, 0, 0);
  ctx.save();
  ctx.translate(W / 2, sill + 54 * unit);
  ctx.scale(unit, unit);
  ctx.fillStyle = "#101211";
  ctx.strokeStyle = "#77796b";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "#d1c9ab";
  ctx.strokeRect(-7, -16, 14, 32);
  ctx.rotate(v.turret);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -25);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.translate(W / 2 + 54 * unit, sill + 54 * unit);
  ctx.scale(unit, unit);
  ctx.shadowColor = ctx.fillStyle = v.broken.gun ? "#ff573a" : v.cool > 0 ? "#ffb441" : "#acf480";
  ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
}
function tankHud(v) {
  const x = W / 2, y = H / 2, mg = v.weapon === "mg", ready = mg ? v.mgAmmo > 0 : v.cool <= 0;
  if (zoom && firstPerson(v)) dotRing(ctx, x, y, 0); else cross(ctx, x, y, 6, zoom ? 60 : 16);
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
      ring(q.x, q.y, 14, "rgba(8,4,5,.6)", 7); ring(q.x, q.y, 14, "#ff9d2e", 4); text("Aim here", q.x, q.y + 32, 15, "#ff9d2e", "center");
    }
    if (!planes.length) text("No enemy planes in range", x, y + 62, 16, "#ffc861", "center");
  }
  if (!mg && v.cool > 0 && v.reload) { ctx.strokeStyle = "#ffc861"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 30, -Math.PI / 2, -Math.PI / 2 + 6.283 * (1 - v.cool / v.reload)); ctx.stroke(); }
  parts(v, [`${Math.abs(v.speed * 3.6).toFixed(0)} km/h`, `Crew ${v.crew} / ${v.spec.crew}`,
    [`${Settings.key("cannon")}  Cannon ${v.ammo}${mg && v.cool > 0 ? "  (reloading)" : ""}`, mg ? "#9aa5a8" : "#b9f07c"], [`${Settings.key("mg")}  Machine gun ${v.mgAmmo}`, mg ? "#b9f07c" : "#9aa5a8"]]);
  if (v.offArc) text(v.broken.tracks || v.broken.engine ? "Can't turn to aim until you repair" : v.snowed ? "Can't turn to aim while stuck" : v.speed > 2 || v.speed < -2 ? "No turret: stop or steer to aim there" : "Turning to aim...", x, y + 86, 16, "#ffc861", "center");
  if (v.snowed) text(`Stuck in the snow! ${Math.ceil(v.snowed)}`, x, H * 0.42, 26, "#cfe8ff", "center");
  if (v.fire) text(v.repairing ? "Putting out the fire..." : "On fire! Stop and hold F", x, H * 0.36, 26, "#ff9d2e", "center");
  if (v.repairing) text("Repairing...", x, H * 0.6, 24, "#ffc861", "center");
  else if (Object.values(v.broken).some(Boolean)) text("Stop and hold F to repair", x, H * 0.6, 22, "#ffc861", "center");
  if (home) text("At base: press Esc to change vehicle", x, H - 26, 20, "#f3f1e7", "center");
  else if (Sim.canAbandon(world, me)) text("Far from base: press Esc to abandon tank", x, H - 26, 20, "#f3f1e7", "center");
}
// The shape of a submarine that is underwater, drawn on top of the water
function subShape(o, color, label) {
  const s = o.spec, pts = Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI * 2, p = add(add(o, o.Z, Math.cos(a) * s.long), o.X, Math.sin(a) * s.beam * 1.3); return View.project(V(p.x, Sim.map.sea + 0.2, p.z)); });
  if (pts.some(p => !p.front)) return;
  for (const [w, c] of [[5, "rgba(8,4,5,.5)"], [2.5, color]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash([9, 6]); ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); } ctx.setLineDash([]);
  if (label) { const p = View.project(V(o.x, Sim.map.sea + 3, o.z)); text(label, p.x, p.y - 8, 16, color, "center"); }
}
const leadCircles = v => { for (const o of world.vehicles) if (o.kind === "ship" && o.team !== me.team && spotted.has(o.id) && !Sim.hidden(o) && inSight(o, v)) { const p = View.project(shipLead(o, v)); if (p.front && (!submerged(v) || Math.hypot(p.x - W / 2, p.y - H / 2) < periscopeSize())) { ring(p.x, p.y, 12, "rgba(8,4,5,.6)", 6); ring(p.x, p.y, 12, "#ff9d2e", 3); } } };
function subHud(v) {
  const x = W / 2, y = H / 2, sp = v.spec, under = Sim.hidden(v), key = Settings.key("special"), air = v.oxygen ?? sp.air;
  if (zoom) { // the periscope: black around a round view
    const r = periscopeSize(); ctx.fillStyle = "#050607"; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2, true); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(16,19,20,.85)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x - 9, y); ctx.moveTo(x + 9, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y + 9); ctx.lineTo(x, y + r);
    for (let i = -8; i <= 8; i++) if (i) { ctx.moveTo(x + i * r / 9, y - (i % 4 ? 5 : 10)); ctx.lineTo(x + i * r / 9, y + (i % 4 ? 5 : 10)); } ctx.stroke();
  }
  cross(ctx, x, y, 7, 20);
  const off = aimAt ? Math.abs(Math.atan2(Math.sin(Math.atan2(aimAt.x - v.x, aimAt.z - v.z) - v.yaw), Math.cos(Math.atan2(aimAt.x - v.x, aimAt.z - v.z) - v.yaw))) : 0, can = off <= sp.arc;
  ring(x, y, 24, !can ? "#9aa5a8" : v.ready > 0 ? "#b9f07c" : "#ffc861", 2);
  if (!can) text("Turn the front of the submarine toward it", x, y + 56, 16, "#ffc861", "center");
  else if (aimAt && !aimAt.sky) { const d = flat(aimAt, v); text(d > sp.gun.range ? `${Math.round(d)} m: too far` : `${Math.round(d)} m, gets there in ${Math.round(d / sp.gun.speed)} s`, x + 34, y + 34, 15, d > sp.gun.range ? "#ffc861" : "#f3f1e7", "left", false); }
  if (blind(v)) text(`You can't see the surface from down here. ${Settings.key("aim")}: periscope`, x, y + 84, 16, "#8fe3ff", "center");
  leadCircles(v);
  const wait = v.cools.filter(c => c > 0);
  parts(v, [`${Math.abs(v.speed * 3.6).toFixed(0)} km/h, ${under ? "underwater" : v.deep > 0 ? v.diving ? "diving" : "coming up" : "on the surface"}`, [`Torpedoes ${v.ready} of ${sp.tubes}${wait.length ? `, next in ${Math.ceil(Math.min(...wait))}` : ""}`, v.ready > 0 ? "#b9f07c" : "#ffc861"]]);
  const c = air > 15 ? "#8fe3ff" : "#ff7657"; ctx.fillStyle = "rgba(10,5,6,.7)"; ctx.fillRect(x - 110, H - 74, 220, 14); ctx.fillStyle = c; ctx.fillRect(x - 108, H - 72, 216 * air / sp.air, 10);
  text(`Air: ${Math.ceil(air)} s`, x, H - 82, 17, c, "center");
  if (under && air < 10) text("Air is running out!", x, H * 0.3, 28, "#ff7657", "center");
  if (!home) text(v.diving ? `${key}: come up${zoom ? "" : `, ${Settings.key("aim").toLowerCase()}: periscope`}` : `${key}: dive and hide`, x, H - 38, 17, "#f3f1e7", "center");
  if (v.edge) text("Edge of the deep water: turn around", x, H * 0.36, 24, "#ffb199", "center");
  if (home) text("At your harbor: press Esc to change vehicle", x, H - 26, 20, "#f3f1e7", "center");
}
function shipHud(v) {
  if (v.spec.sub) return subHud(v);
  const x = W / 2, y = H / 2, g = v.spec.gun, wait = Math.min(...v.cools), aimed = v.ready > 0;
  cross(ctx, x, y, 7, zoom ? 60 : 20);
  ring(x, y, 24, aimed ? (wait <= 0 ? "#b9f07c" : "#ffc861") : "#9aa5a8", 2);
  if (aimAt && !aimAt.sky) { const d = flat(aimAt, v); text(`${Math.round(d)} m, lands in ${(d / (g.speed * Math.cos(v.up))).toFixed(1)} s`, x + 34, y + 34, 15, "#f3f1e7", "left", false); }
  else text("Aim at the land, the water, or a ship", x, y + 56, 16, "#ffc861", "center");
  if (wait > 0) { ctx.strokeStyle = "#ffc861"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 32, -Math.PI / 2, -Math.PI / 2 + 6.283 * (1 - wait / g.reload)); ctx.stroke(); }
  parts(v, [`${Math.abs(v.speed * 3.6).toFixed(0)} km/h`, ...v.spec.turrets.map(({ name }, n) => v.cools[n] > 0 ? [`${name} guns in ${Math.ceil(v.cools[n])}`, "#ffc861"] : [`${name} guns ready`, "#b9f07c"])]);
  // Put the crosshair on the orange circle to hit a moving ship
  leadCircles(v);
  if (v.spec.charges) { // sonar and depth charges
    const near = world.vehicles.filter(o => Sim.onSonar(v, o)).sort((a, b) => flat(a, v) - flat(b, v)), stern = add(v, v.Z, -v.spec.long * 0.8), ready = !(v.bombWait > 0), key = Settings.key("special");
    for (const o of near) subShape(o, "#ff7657", `Submarine, ${Math.round(flat(o, v))} m`);
    if (near.length) { const hot = flat(near[0], stern) < v.spec.charges.blast; text(hot && ready ? `Drop now! Press ${key}` : `Sonar: submarine ${Math.round(flat(near[0], v))} m away. Sail over it`, x, H * 0.25, hot && ready ? 28 : 22, hot && ready ? "#b9f07c" : "#ff9d7a", "center"); }
    text(ready ? `${key}: depth charges ready` : `Depth charges in ${Math.ceil(v.bombWait)}`, x, H - 52, 17, ready ? "#b9f07c" : "#ffc861", "center");
  }
  if (v.edge) text("Edge of the deep water: turn around", x, H * 0.3, 24, "#ffb199", "center");
  if (home) text("At your harbor: press Esc to change vehicle", x, H - 26, 20, "#f3f1e7", "center");
}
function nestHud(v) {
  const n = v.nest, sp = n.spec, x = W / 2, y = H / 2, aa = n.type === "aagun" || n.type === "flak88", busy = n.reload > 0;
  cross(ctx, x, y, 7, 20, true);
  if (n.type === "howitzer") {
    const shot = aimAt && !aimAt.sky && Sim.howitzerAim(n, aimAt);
    const aligned = shot && dot(shot.dir, Sim.nestDir(n)) > 0.99998;
    const label = shot ? Math.round(flat(n, aimAt)) + " m   ·   " + shot.time.toFixed(1) + " s   ·   " + (busy ? n.reload.toFixed(1) + " s to reload" : aligned ? "Ready" : "Turning") : "Aim at ground within range";
    text(label, x, y + 60, 17, aligned && !busy ? "#b9f07c" : "#ffc861", "center");
  } else {
    const p = View.project(add(Sim.nestPivot(n), Sim.nestDir(n), aimAt ? Math.max(30, aimAt.range) : 300)); if (p.front) ring(p.x, p.y, 9, busy ? "#ffc861" : "#b9f07c", 3); // where the gun really points
  }
  if (aa) {
    const planes = world.vehicles.filter(o => isTarget(o, v));
    for (const o of planes) { const q = View.project(leadPoint(o, v)); if (!q.front) continue; ring(q.x, q.y, 14, "rgba(8,4,5,.6)", 7); ring(q.x, q.y, 14, "#ff9d2e", 4); text("Aim here", q.x, q.y + 32, 15, "#ff9d2e", "center"); }
    if (!planes.length) text("No enemy planes in range", x, y + 62, 16, "#ffc861", "center");
  }
  if (busy) { ctx.strokeStyle = "#ffc861"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 30, -Math.PI / 2, -Math.PI / 2 + 6.283 * (1 - n.reload / sp.reload)); ctx.stroke(); }
  parts(v, [[`${sp.name}: ${sp.hits - n.h.hits} of ${sp.hits} hits left`, "#f3f1e7"], [busy ? "Reloading" : n.type === "flak88" ? "Proximity fuse" : n.type === "howitzer" ? "HE shell" : `Bullets ${n.belt} / ${sp.belt}`, busy ? "#ffc861" : "#b9f07c"]]);
  text("Press E to get off", x, H - 26, 20, "#f3f1e7", "center");
}
// What the drone's camera shows: how much battery is left, how far away it is, and how to fly it
function droneHud(v) {
  const d = v.drone, c = CONFIG.drone, far = dist(d, v), x = W / 2, y = H / 2, s = Math.min(W, H) * 0.3, green = "#b9f07c";
  ctx.strokeStyle = "rgba(243,241,231,.75)"; ctx.lineWidth = 3; ctx.beginPath(); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { ctx.moveTo(x + a * s * 1.3, y + b * (s - 34)); ctx.lineTo(x + a * s * 1.3, y + b * s); ctx.lineTo(x + a * (s * 1.3 - 34), y + b * s); } ctx.stroke();
  cross(ctx, x, y, 8, 20, true); dotRing(ctx, x, y, 0);
  parts(v, [["Flying a drone", green], [`Battery ${Math.ceil(Math.max(0, d.left))} s`, d.left < 6 ? "#ff7657" : "#f3f1e7"], [`${Math.round(far)} m away`, far > c.range * 0.85 ? "#ffc861" : "#f3f1e7"], `${Math.round(Math.hypot(d.v.x, d.v.y, d.v.z) * 3.6)} km/h`]);
  if (far > c.range * 0.92) text("Too far away! Turn back", x, H * 0.3, 26, "#ffb199", "center"); else if (d.left < 6) text("The battery is almost empty!", x, H * 0.3, 26, "#ffb199", "center");
  if (world.time - v.hurtTime < 2) text("You are being shot at!", x, H * 0.25, 28, "#ff7657", "center");
  const k = Settings.key; text(`${k("forward")}: fly where you look    ${k("jump")} / ${k("sprint")}: up / down    ${k("fire")}: blow it up`, x, H - 26, 19, "#f3f1e7", "center");
}
function soldierHud(v) {
  if (v.drone) return droneHud(v);
  if (v.nest) return nestHud(v);
  if (v.chute) { // on the way down
    const high = Math.max(0, v.y - Math.max(Sim.height(v.x, v.z), Sim.map.sea)), fall = v.chute === "fall";
    text(`${Math.round(high)} m`, W / 2, H * 0.74, 30, "#f3f1e7", "center"); text(fall ? high < 60 ? "Press Space now!" : "Press Space to open your parachute" : "Steer to where you want to land. You can shoot!", W / 2, H * 0.74 + 30, 20, fall && high < 60 ? "#ff7657" : "#ffd98a", "center");
    if (fall) return parts(v, ["Falling"]);
  }
  const near = !v.boat && Sim.nestNear(world, v);
  if (near) { const mine = near.point.owner === v.team; text(mine ? `Press E to use the ${near.spec.name.toLowerCase()}` : `Capture point ${near.point.name} to use this ${near.spec.name.toLowerCase()}`, W / 2, H * 0.62, 22, mine ? "#b9f07c" : "#ffc861", "center"); }
  const x = W / 2, y = H / 2, rocket = v.weapon === "rocket", gap = 5 + Math.min(8, v.speed), sp = v.spec, scope = scoped();
  if (scope) { // black around a round view, with thin lines. They turn orange while moving, because then the shot goes wide.
    const r = Math.min(W, H) * 0.42; ctx.fillStyle = "#050607"; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2, true); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = v.speed > 2 || v.air ? "#ff8a3c" : "#101314"; ctx.lineWidth = 1.5; ctx.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + a * 7, y + b * 7); ctx.lineTo(x + a * r, y + b * r); } ctx.stroke();
    ctx.lineWidth = 5; ctx.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1]]) { ctx.moveTo(x + a * r * 0.5, y + b * r * 0.5); ctx.lineTo(x + a * r, y + b * r); } ctx.stroke(); ctx.fillStyle = "#e0312b"; ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
  }
  if (rocket) dotRing(ctx, x, y, 15); else if (!scope) { cross(ctx, x, y, gap, gap + 9, true); dotRing(ctx, x, y, 0); }
  const wait = rocket ? (v.rockets > 0 ? v.rocketCool / sp.rocket.reload : 0) : v.reloading > 0 ? v.reloading / sp.gun.reload : sp.gun.delay > 1 ? v.cool / sp.gun.delay : 0; // the circle also shows the bolt of a sniper
  if (wait > 0) { ctx.strokeStyle = "#ffc861"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 30, -Math.PI / 2, -Math.PI / 2 + 6.283 * (1 - wait)); ctx.stroke(); }
  parts(v, [[`${sp.rocket.ammo ? `${Settings.key("rifle")}  ` : ""}${sp.gun.name} ${v.reloading > 0 ? "(reloading)" : `${v.ammo} / ${sp.gun.clip}`}`, rocket ? "#9aa5a8" : "#b9f07c"], ...(sp.rocket.ammo ? [[`${Settings.key("rocket")}  Rockets ${v.rockets}`, rocket ? "#b9f07c" : "#9aa5a8"]] : []),
    [`${Settings.key("grenade")}  Grenades ${v.grenades}`, v.grenades ? "#f3f1e7" : "#9aa5a8"], [`${Settings.key("smoke")}  Smoke grenades ${v.smokes}`, v.smokes ? "#f3f1e7" : "#9aa5a8"]]);
  if (!v.boat && !v.chute) { const wait = v.droneWait || 0; text(wait > 0 ? `Drone ready in ${Math.ceil(wait)}` : `${Settings.key("drone")}: Fly a drone`, x, H - 52, 19, wait > 0 ? "#9aa5a8" : "#b9f07c", "center"); }
  for (const s of world.shells) if (s.kind === "grenade" && s.team !== v.team && dist(s, v) < 14) { const p = View.project(add(s, V(0, 0.4, 0))); if (p.front) { ring(p.x, p.y, 13, "#ff4a30", 3); text("!", p.x, p.y + 7, 20, "#ff4a30", "center"); } } // run away from it
  if (home) text(`At ${world.assault ? "base" : "camp"}: press Esc to change vehicle`, x, H - 26, 20, "#f3f1e7", "center");
}
// When you fly toward the back of your own carrier, show where to touch down and what to change.
function landingHelp(v) {
  const c = world.carriers[me.team]; if (!c || v.ground || v.spec.bombs) return;
  const rel = sub(v, c), z = dot(rel, c.Z), x = dot(rel, c.X), spot = add(add(add(c, c.Z, -45), c.X, 3), V(0, Sim.DECK.top, 0)), away = -45 - z;
  if (z > -40 || z < -900 || Math.abs(x) > 60 + away * 0.4 || v.y > 220 || dot(v.Z, c.Z) < 0.8) return;
  const p = View.project(spot); if (p.front) { ring(p.x, p.y, 16, "#b9f07c", 3); text(`Land here: ${Math.round(Math.max(0, away))} m`, p.x, p.y - 26, 16, "#b9f07c", "center"); }
  const off = v.y - 1.6 - spot.y - away * 0.1, room = 7 + away * 0.05, kmh = Math.round(v.speed * 3.6);
  const [say, good] = off < -room * 0.7 ? ["Too low: aim up a little"] : v.speed > 60 && away < 600 ? [`Too fast (${kmh} km/h): hold S to get below 220`] : off > room ? ["Too high: aim down a little"] : ["Looking good! Aim for the green circle", true];
  text(say, W / 2, H * 0.36, 22, good ? "#b9f07c" : "#ffc861", "center");
}
// Shows where the next bomb will land. The circle is as big as the blast, and turns green when an enemy is inside.
function bombCircle(v) {
  const s = !v.ground && Sim.bombSpot(world, v); if (!s) return;
  const r = v.spec.bomb.blast, hot = world.vehicles.some(o => o.team !== v.team && o.kind !== "plane" && spotted.has(o.id) && flat(o, s) < (o.kind === "ship" ? o.spec.beam + 8 : r)), c = v.bombs <= 0 ? "#9aa5a8" : hot ? "#b9f07c" : "#ffc861";
  const pts = Array.from({ length: 33 }, (_, i) => { const a = i / 32 * Math.PI * 2, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r; return View.project(V(x, Sim.floor(world, x, z) + 0.6, z)); }), m = View.project(s);
  if (!m.front || pts.some(p => !p.front)) return;
  for (const [w, color] of [[6, "rgba(8,4,5,.55)"], [3, c]]) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); }
  ring(m.x, m.y, 3, c, 3);
  if (zoom) text(hot ? "Drop now!" : v.bombs > 0 ? `Bombsight: ${Settings.key("fire").toLowerCase()} to drop, ${Settings.key("aim").toLowerCase()} to go back` : "No bombs left. Land at your airfield for more", W / 2, H * 0.3, 20, c, "center");
}
// The green display on the glass in front of the pilot. The lines lie on the real horizon. Old planes and bombers don't have it, only a ring in the gunsight.
function flightDisplay(v) {
  const style = v.spec.heli ? "heli" : v.spec.bombs ? "" : ["zero", "me262"].includes(v.type) ? "old" : "jet", eye = Sim.pilotEye(v), n = View.project(add(eye, v.Z, 500)); if (!style || !n.front) return;
  const u = H / 720, r = 118 * u; ctx.save(); ctx.strokeStyle = ctx.fillStyle = "#7dff9a"; ctx.lineWidth = 2; ctx.globalAlpha = 0.95; ctx.shadowColor = "rgba(0,40,15,.8)"; ctx.shadowBlur = 3;
  if (style === "old") { ctx.strokeStyle = "#ffb04a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(n.x, n.y, 46 * u, 0, 7); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(n.x + a * 38 * u, n.y + b * 38 * u); ctx.lineTo(n.x + a * 54 * u, n.y + b * 54 * u); } ctx.stroke(); ctx.restore(); return; }
  const flatZ = Math.hypot(v.Z.x, v.Z.z) || 1, pitch = Math.asin(clamp(v.Z.y, -1, 1)), side = V(v.Z.z / flatZ, 0, -v.Z.x / flatZ), at = (up, s) => { const c = Math.cos(up); return View.project(add(add(eye, V(v.Z.x / flatZ * c, Math.sin(up), v.Z.z / flatZ * c), 500), side, s * 500)); };
  ctx.save(); ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, 7); ctx.clip(); ctx.font = `bold ${12 * u}px ${FONT}`; ctx.beginPath();
  for (let i = -8; i <= 8; i++) { const up = i * Math.PI / 18; if (Math.abs(up - pitch) > 0.3) continue; const w = i ? 0.055 : 0.2; for (const s of [-1, 1]) { const a = at(up, s * 0.03), b = at(up, s * w); if (!a.front || !b.front) continue; ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); if (i && s < 0) ctx.fillText(Math.abs(i * 10), b.x + 4, b.y + 4); } } ctx.stroke(); ctx.restore();
  const high = Math.max(0, v.y - 1.6 - Sim.floor(world, v.x, v.z)), turn = Math.round((Math.atan2(-v.Z.x, v.Z.z) * 180 / Math.PI + 360) % 360) % 360, tag = (s, x, y, al) => { ctx.textAlign = al; ctx.font = `bold ${16 * u}px ${FONT}`; ctx.fillText(s, x, y); };
  tag((v.speed * 3.6).toFixed(0), n.x - r - 6, n.y + 5, "right"); tag(high.toFixed(0), n.x + r + 6, n.y + 5, "left"); tag(String(turn).padStart(3, "0"), n.x, n.y - r + 2, "center"); tag(`${v.lock ? "LOCK" : "GUN"} ${v.lock ? v.missiles : v.ammo}`, n.x - r * 0.8, n.y + r * 0.95, "right");
  ctx.beginPath(); ctx.arc(n.x, n.y, 7 * u, 0, 7); ctx.moveTo(n.x - 20 * u, n.y); ctx.lineTo(n.x - 7 * u, n.y); ctx.moveTo(n.x + 7 * u, n.y); ctx.lineTo(n.x + 20 * u, n.y); ctx.moveTo(n.x, n.y - 7 * u); ctx.lineTo(n.x, n.y - 15 * u); ctx.stroke(); ctx.restore();
}
function planeHud(v) {
  const k = Settings.key;
  if (firstPerson(v) && !(zoom && v.spec.bombs)) flightDisplay(v);
  const heli = !!v.spec.heli, bomber = !!v.spec.bombs, sight = bomber && zoom && !v.ground;
  if (bomber) bombCircle(v);
  const radar = bomber || radarSelected;
  const cooldown = radar ? v.radarWait : v.missileWait;
  text(`${radar ? "Radar" : "Standard"} ×${radar ? v.radarAmmo : v.missiles}${cooldown > 0 ? " · " + Math.ceil(cooldown) + "s" : ""}${bomber ? "" : "   " + k("radar") + " to switch"}`, W / 2, H / 2 + 96, 15, radar ? "#78ffbf" : "#fff", "center");
  if (!sight) dotRing(ctx, W / 2, H / 2, 13);
  const nose = View.project(add(v, v.Z, 350));
  if (nose.front && !sight && !heli && !(firstPerson(v) && !bomber)) { ctx.strokeStyle = "#b9f07c"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(nose.x - 14, nose.y); ctx.lineTo(nose.x + 14, nose.y); ctx.moveTo(nose.x, nose.y - 14); ctx.lineTo(nose.x, nose.y + 14); ctx.stroke(); }
  // Aim the green cross at the orange circle to hit a moving plane
  if (!bomber) for (const o of world.vehicles) if (o.kind === "plane" && o.team !== me.team && spotted.has(o.id) && dist(o, v) < 520) {
    const p = View.project(Sim.ahead(o, dist(o, v) / (v.spec.gun.speed + (heli ? 0 : v.speed)))); if (p.front) ring(p.x, p.y, 8, "#ffc861");
  }
  if (v.lock) {
    const o = v.lock.target, p = View.project(add(o, V(0, { tank: 1.6, ship: 4 }[o.kind] || 0, 0)));
    if (p.front) {
      const done = clamp(v.lock.time / Sim.lockTime(v), 0, 1), r = 46 - 22 * done, c = v.lock.ready ? "#ff5a3c" : "#ffc861";
      ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); // four corners that close in as the lock builds
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { ctx.moveTo(p.x + a * r, p.y + b * (r - 10)); ctx.lineTo(p.x + a * r, p.y + b * r); ctx.lineTo(p.x + a * (r - 10), p.y + b * r); } ctx.stroke();
      text(v.lock.ready ? (cooldown > 0 ? `Locked: ready in ${Math.ceil(cooldown)}` : `Locked: press ${k("missile")}`) : "Locking...", p.x, p.y + r + 22, 18, c, "center");
    }
  }
  const alt = Math.max(0, v.y - 1.6 - Sim.floor(world, v.x, v.z));
  const flares = v.flareWait > 0 ? [`Flares ready in ${Math.ceil(v.flareWait)}`, "#9aa5a8"] : [`${Settings.key("flares")}: Flares ready`, "#b9f07c"];
  if (heli) parts(v, [`${(v.speed * 3.6).toFixed(0)} km/h   Height ${alt.toFixed(0)} m`, `Bullets ${v.ammo}`, `Missiles ${v.missiles}${v.missiles && v.missileWait > 0 ? ` (ready in ${Math.ceil(v.missileWait)})` : ""}`, flares]);
  else parts(v, [`${(v.speed * 3.6).toFixed(0)} km/h   Height ${alt.toFixed(0)} m`, `Power ${Math.round(v.throttle * 100)}%`, bomber ? `Bombs ${v.bombs} of ${v.spec.bombs}` : `Bullets ${v.ammo}   Missiles ${v.missiles}${v.missiles && v.missileWait > 0 ? ` (ready in ${Math.ceil(v.missileWait)})` : ""}`, bomber ? (v.guarding ? ["Automatic guns: firing!", "#ffc861"] : "Automatic guns ready") : v.dodgeWait > 0 ? `Roll ready in ${Math.ceil(v.dodgeWait)}` : "Roll ready",
    v.boosting ? `Boosting: ${v.boostLeft.toFixed(1)}` : v.boostWait > 0 ? `Boost ready in ${Math.ceil(v.boostWait)}` : v.boostLeft < v.spec.boost.time ? `Boost refilling: ${v.boostLeft.toFixed(1)}` : "Boost ready", flares]);
  let incoming = null, threat = Infinity;
  for (const m of world.missiles) {
    if (m.target !== v) continue;
    const range = dist(m, v);
    if (range < threat) { incoming = m; threat = range; }
  }
  if (incoming) {
    const canFlare = !incoming.radar && v.flareWait <= 0 && threat > v.spec.flares.reach[0] && threat < v.spec.flares.reach[1];
    let warning = incoming.radar ? "Radar missile!" : "Missile!";
    if (canFlare) warning += ` Press ${k("flares")} for flares!`;
    else if (threat >= v.spec.dodge.shake[1]) warning += ` ${Math.round(threat)} m`;
    else if (heli) warning += " Turn hard or take cover!";
    else if (bomber || v.dodgeWait > 0 || threat <= v.spec.dodge.shake[0]) warning += " Turn hard!";
    else warning += ` Roll (${k("roll")}) or turn hard!`;
    text(warning, W / 2, H * .25, 28, "#ff7657", "center");
  }
  if (v.fire) text(heli ? (v.fire.dive ? "Keep going down!" : "On fire! Hold Shift to go down fast") : v.fire.dive ? "Keep diving!" : "On fire! Dive to put it out", W / 2, H * 0.36, 26, "#ff9d2e", "center");
  if (v.outside) text("Leaving the battle: turning back", W / 2, H * 0.3, 26, "#ffb199", "center");
  else if (heli) {
    if (v.ground && !home) text(v.broken.engine ? "Repairing the engine..." : "Hold Space to take off", W / 2, H * 0.3, 22, "#b9f07c", "center");
    else if (v.broken.engine && !v.ground) text("The engine stopped! Steer to flat ground", W / 2, H * 0.3, 26, "#ffb199", "center");
    else if (v.broken.tail && !v.spec.coaxial && !v.ground) text("Tail rotor broken! Hold Shift to land", W / 2, H * 0.3, 26, "#ffb199", "center");
  }
  else if (v.hovering > 0.8 && !v.ground) text("Hovering: aim up to rise, hold S to sink, hold W to fly", W / 2, H * 0.3, 20, "#b9f07c", "center");
  else if (v.stalling && !v.ground) text("Too slow! Hold W", W / 2, H * 0.3, 28, "#ffb199", "center");
  else if (!v.ground && v.vy < -5 && alt / -v.vy < 3) text("Pull up!", W / 2, H * 0.3, 30, "#ffb199", "center");
  if (!heli) landingHelp(v);
  if (home) text(heli ? `${v.deck ? "On the carrier" : "At airfield"}: hold Space to take off, or press Esc to change vehicle` : v.deck ? "On the carrier: hold W to launch, or press Esc to change vehicle" : "At airfield: press Esc to change vehicle", W / 2, H - 26, 20, "#f3f1e7", "center");
}
// Round radar above the minimap. You are in the middle, and up is the way you face. A dot is refreshed each time the line passes it, then fades.
let blips = new Map(), sweep = 0, radarFor = 0;
function radar(v, dt) {
  const turn = Math.PI * 2, step = dt / CONFIG.radar.sweep * turn, range = CONFIG.radar.range * (v.spec.radar || 1), map = Math.min(190, W * 0.24), R = map * 0.42, x0 = W - 16 - R, y0 = H - 16 - map - 14 - R;
  if (radarFor !== v.id) { radarFor = v.id; blips.clear(); }
  sweep = (sweep + step) % turn;
  for (const o of world.vehicles) if (o.kind === "plane" && o !== v) {
    const behind = (sweep - Math.atan2(v.x - o.x, o.z - v.z) + turn * 2) % turn; // how long ago the line passed it
    if (behind <= step) { if (Sim.onRadar(v, o)) blips.set(o.id, { x: o.x, z: o.z, team: o.team, size: Sim.radarSize(o), age: 0 }); else blips.delete(o.id); }
  }
  ctx.save(); ctx.fillStyle = "rgba(6,28,16,.82)"; ctx.beginPath(); ctx.arc(x0, y0, R, 0, 7); ctx.fill(); ctx.clip();
  const line = -Math.PI / 2 + sweep + v.yaw; // screen angle, clockwise
  for (let i = 0; i < 12; i++) { ctx.fillStyle = `rgba(110,240,140,${0.2 * (1 - i / 12)})`; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.arc(x0, y0, R, line - (i + 1) * 0.07, line - i * 0.07); ctx.fill(); }
  const green = "rgba(120,235,150,.35)"; ring(x0, y0, R / 2, green, 1); ctx.beginPath(); ctx.moveTo(x0 - R, y0); ctx.lineTo(x0 + R, y0); ctx.moveTo(x0, y0 - R); ctx.lineTo(x0, y0 + R); ctx.stroke();
  const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw), k = (R - 3) / range;
  for (const [id, b] of blips) {
    if ((b.age += dt) > CONFIG.radar.sweep * 1.3) { blips.delete(id); continue; }
    const dx = b.x - v.x, dz = b.z - v.z, x = x0 + (dz * sin - dx * cos) * k, y = y0 - (dx * sin + dz * cos) * k;
    ctx.globalAlpha = 1 - 0.6 * Math.min(1, b.age / CONFIG.radar.sweep); ctx.fillStyle = COL[b.team]; ctx.beginPath(); ctx.arc(x, y, Math.max(1.6, 5 * b.size), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(x0, y0 - 5); ctx.lineTo(x0 + 3.5, y0 + 4); ctx.lineTo(x0 - 3.5, y0 + 4); ctx.fill(); ctx.restore();
  ring(x0, y0, R, "rgba(120,235,150,.8)", 2);
}
function minimap(v) {
  const s = Math.min(190, W * 0.24), x0 = W - s - 16, y0 = H - s - 16, k = s / (Sim.map.HALF * 2), X = o => x0 + s - (o.x + Sim.map.HALF) * k, Y = o => y0 + s - (o.z + Sim.map.HALF) * k;
  ctx.fillStyle = "#d01822"; ctx.fillRect(x0 - 3, y0 - 3, s + 6, s + 6); ctx.fillStyle = "#0d090a"; ctx.fillRect(x0 - 1, y0 - 1, s + 2, s + 2);
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, s, s); ctx.clip();
  ctx.globalAlpha = 0.85; ctx.drawImage(mapPicture(world.map), x0, y0, s, s); ctx.fillStyle = "rgba(10,5,6,.38)"; ctx.globalAlpha = 1; ctx.fillRect(x0, y0, s, s);
  ctx.fillStyle = "#4b4842"; for (const h of world.rubble) ctx.fillRect(X(h) - h.w * k - 0.5, Y(h) - h.d * k - 0.5, h.w * 2 * k + 1, h.d * 2 * k + 1); // destroyed buildings
  Sim.map.BASES.forEach((b, t) => { ctx.fillStyle = COL[t]; ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.arc(X(b), Y(b), b.r * k, 0, 7); ctx.fill(); const f = Sim.map.FIELDS[t]; ctx.fillRect(X(f) - f.w * k, Y(f) - f.l * k, f.w * 2 * k, f.l * 2 * k); ctx.globalAlpha = 1; });
  for (const q of world.points) { const c = q.owner < 0 ? "#f3f1e7" : COL[q.owner]; if (q === Sim.frontPoint(world)) ring(X(q), Y(q), q.r * k + 5, "#fff"); ring(X(q), Y(q), q.r * k + 2, c); text(q.name, X(q), Y(q) + 5, 13, c, "center"); }
  for (const n of world.nests) if (!n.dead) { const q = n.point, far = { x: q.x + (n.x - q.x) * 1.9, z: q.z + (n.z - q.z) * 1.9 }, c = X(far), d = Y(far); ctx.fillStyle = n.point.owner < 0 ? "#f3f1e7" : COL[n.point.owner]; ctx.beginPath(); if (n.type === "pillbox") ctx.rect(c - 2.5, d - 2.5, 5, 5); else if (n.type === "flak88") { ctx.rect(c - 1, d - 5, 2, 10); ctx.rect(c - 5, d - 1, 10, 2); } else if (n.type === "howitzer") ctx.arc(c, d, 4, 0, Math.PI * 2); else { ctx.moveTo(c, d - 4); ctx.lineTo(c + 3.5, d + 2.5); ctx.lineTo(c - 3.5, d + 2.5); } ctx.fill(); } // squares are pillboxes, triangles are anti-air guns, circles are howitzers. Drawn a bit farther out, so the point's circle doesn't cover them
  for (const o of v && v.boat ? [...world.vehicles, v] : world.vehicles) {
    if (!inSight(o, v)) continue;
    if (!spotted.has(o.id) && o !== v && !(world.stand[o.team] && world.left[o.team] <= 5 && world.players.includes(o.player))) continue; // the last few of a last stand can't hide
    ctx.save(); ctx.translate(clamp(X(o), x0 + 6, x0 + s - 6), Y(o)); ctx.rotate(-o.yaw); ctx.fillStyle = o === v ? "#fff" : COL[o.team]; ctx.beginPath();
    if (o.kind === "soldier") ctx.arc(0, 0, o === v ? 3.5 : 2, 0, 7); else if (o.type === "carrier") ctx.rect(-4, -12, 8, 24); else if (o.kind === "ship") ctx.ellipse(0, 0, o.type === "battleship" ? 5 : 3.5, o.type === "battleship" ? 13 : 9, 0, 0, 7); else if (o.kind === "tank") ctx.rect(-3, -4, 6, 8); else { ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(-5, 5); } ctx.fill(); ctx.restore();
  }
  ctx.restore();
}

// ---------- Main loop ----------
let last = 0, spare = 0, uiTimer = 0;
// Music is optional. A missing file or an unsupported audio API must never stop the game loop.
let musicWorld, musicEnabled = true, interacted = false, musicStarted = false;
function updateMusic(dt, gesture = false) {
  if (!musicEnabled || !interacted || !window.Music) return;
  try {
    if (gesture || !musicStarted) { Music.unlock(); musicStarted = true; }
    if (musicWorld !== world) {
      if (world) Music.begin(world.map);
      musicWorld = world;
    }
    Music.update(dt, mode, world, me, muted);
  } catch (error) {
    musicEnabled = false;
    console.warn("Music unavailable", error);
  }
}
function unlockMusic() {
  interacted = true;
  updateMusic(0, true);
}
addEventListener("pointerdown", unlockMusic);
addEventListener("keydown", unlockMusic);
addEventListener("click", unlockMusic);
function tick(dt) {
  if (world && !world.over) {
    if (!frozen) { readInput(); spare = Math.min(spare + dt, 0.1); }
    if (frozen) { /* paused */ } else if (mirror) {
      const { aim, aimDir, ...i } = me.input, at = a => a && { x: a.x, y: a.y, z: a.z }; if (me.vehicle) send({ type: "input", i: { ...i, aim: at(aim), aimDir: at(aimDir) } });
      mirror.step(dt); if (landing && me.vehicle && me.vehicle.id === landing) { landing = null; me.input.weapon = me.vehicle.kind === "soldier" ? "rifle" : "cannon"; startDriving(); }
    } else while (spare >= 1 / 60) { Sim.step(world, 1 / 60); spare -= 1 / 60; }
    const list = world.events; world.events = []; list.forEach(handle);
    home = !!me.vehicle && Sim.canChange(me);
    if ((uiTimer -= dt) <= 0) { uiTimer = 0.2; refreshScreens(); }
    if (world.over) {
      const won = world.over.winner === me.team; payCoins(); show("end");
      $("endTitle").textContent = world.over.winner < 0 ? "Draw" : won ? "Victory!" : "Defeat";
      const attack = world.assault && world.assault.attacker === me.team, how = world.over.how;
      const [mine, theirs] = world.over.held ? [world.over.held[me.team], world.over.held[1 - me.team]] : [];
      const why = how === "time" ? mine === theirs ? `Time ran out with ${mine} points each${world.over.winner < 0 ? " and the same tickets" : won ? ", but you had more tickets" : ", but the enemy had more tickets"}. ` : `Time ran out! You held ${mine} point${mine === 1 ? "" : "s"} and the enemy held ${theirs}. ` : how === "stand" ? world.over.winner < 0 ? "Both teams fell at the same time. " : won ? "You won the enemy's last stand! None of them are left. " : "Your team made a last stand, but nobody is left. "
        : won ? "Your last stand worked! You captured all three points. " : "The enemy made a last stand and captured all three points. ";
      $("endText").textContent = `${why}You destroyed ${me.kills} and lost ${me.deaths}. Score: ${me.score}.`; tone(won ? 440 : 300, won ? 880 : 90, 0.8, 0.2);
    }
  }
  if (engine) {
    engine.ships.gain.setTargetAtTime(muted ? 0 : 1, audio.currentTime, 0.03);
    const v = me && me.vehicle, on = v && !muted && !world.over && !frozen; if (on && v.spec.heli) { const slow = v.ground ? 0.6 : 1; engine.g.gain.setTargetAtTime((performance.now() / 1000 * 11 * slow) % 1 < 0.4 ? 0.11 : 0.025, audio.currentTime, 0.012); } // the beat of the rotor
    else engine.g.gain.setTargetAtTime(on ? { tank: 0.05, plane: 0.025, soldier: v.drone ? 0.03 : 0, ship: 0.06 }[v.kind] : 0, audio.currentTime, 0.1);
    const jet = on && v.kind === "plane" && !v.broken.engine; engine.jg.gain.setTargetAtTime(jet ? (v.spec.heli ? 0.012 : 0.03 + v.throttle * 0.05) + (v.boosting ? 0.06 : 0) : 0, audio.currentTime, 0.15);
    if (jet) engine.jf.frequency.setTargetAtTime(500 + v.throttle * 500 + v.speed * 4, audio.currentTime, 0.2);
    if (on) engine.o.frequency.setTargetAtTime(v.drone ? 210 + Math.hypot(v.drone.v.x, v.drone.v.y, v.drone.v.z) * 5 : v.spec.heli ? 44 + v.throttle * 6 : v.kind === "ship" ? 26 + Math.abs(v.speed) : v.kind === "tank" ? 38 + Math.abs(v.speed) * 2.2 : 55 + v.throttle * 45 + v.speed * 0.3 + (v.boosting ? 35 : 0) || 40, audio.currentTime, 0.1);
  }
  updateMusic(dt);
  if (!graphicsReady) return;
  moveCamera(dt);
  if (["menu", "paint", "upgrade"].includes(mode)) takePictures(dt);
  if (mode === "menu") drawStage(choice, dt);
  if (mode === "upgrade") drawUpgradeStage(upgrading, dt);
  if (mode === "paint") { View.preview($("preview"), painting, paints[painting], dt, { fit: true, zoom: closeUp.zoom, turn: closeUp.drag + (closeUp.still ? 0 : dt * 0.5), tilt: closeUp.tilt }); closeUp.drag = 0; }
  View.under = blind(me && me.vehicle);
  View.draw(world || idle, frozen ? 0 : dt, me && me.vehicle && ((firstPerson(me.vehicle) && me.vehicle.kind === "tank" && !View.openTank(me.vehicle)) || zoom && (scoped() || me.vehicle.kind === "tank" || me.vehicle.kind === "ship" || (me.vehicle.spec.bombs && !me.vehicle.ground))) ? me.vehicle.id : 0, me && me.vehicle ? me.vehicle.id : 0, firstPerson(me && me.vehicle) ? look : null);
  drawHud(frozen ? 0 : dt);
}
const idle = Sim.createWorld();
let frames = 0, countFrom = 0;
function frame(now) { frames++; if (now - countFrom >= 500) { fps = Math.round(frames * 1000 / (now - countFrom)); frames = 0; countFrom = now; } const dt = clamp((now - last) / 1000, 0, 0.1); last = now; tick(dt); requestAnimationFrame(frame); }
function resize() {
  W = innerWidth; H = innerHeight; const r = Math.min(2, devicePixelRatio || 1); hud.width = W * r; hud.height = H * r; ctx.setTransform(r, 0, 0, r, 0, 0); View.resize();
}
// ---------- Settings menu ----------
let settingsFrom = "title", settingsTab = "sound";
for (const b of document.querySelectorAll(".openSettings")) b.onclick = () => { settingsFrom = mode; show("settings"); $("settingsBack").focus(); };
$("settingsBack").onclick = () => show(settingsFrom === "paused" && !me.vehicle ? "menu" : settingsFrom);
$("settingsTabs").onclick = e => { const t = e.target.dataset.tab; if (t) { settingsTab = t; stopListening(); drawSettings(); } };
// Progress in a file (js/saves.js)
let loadedFile = null;
const some = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
const progressWords = p => { const ups = Object.values(p.upgrades).reduce((n, u) => n + Object.values(u).reduce((a, b) => a + b, 0), 0); return `${some(p.coins, "coin")}, ${some(p.owned.length, "unlocked vehicle")}, ${some(ups, "upgrade")}, and ${some(p.career.wins, "win")}`; };
$("fileSave").onclick = () => { $("fileNote").textContent = `Saved as ${Saves.download()}. Look in your Downloads folder.`; };
$("fileLoad").onclick = () => $("filePick").click();
$("filePick").onchange = async () => {
  const file = $("filePick").files[0]; $("filePick").value = ""; if (!file) return;
  loadedFile = null; $("fileSure").hidden = true; $("fileNote").textContent = "";
  try { loadedFile = Saves.read(file.size <= Saves.MOST ? await file.text() : ""); } catch (e) { $("fileNote").textContent = e.message; return; }
  $("fileSureText").textContent = `This file has ${progressWords(loadedFile)}. It will replace what you have now: ${progressWords(Saves.now())}.`;
  $("fileSure").hidden = false; $("fileNo").focus();
};
$("fileNo").onclick = () => { loadedFile = null; $("fileSure").hidden = true; };
$("fileYes").onclick = () => { if (!loadedFile) return; Saves.use(loadedFile); reloadProgress(); photoWait = 0.3; drawSettings(); $("fileNote").textContent = "Your progress is loaded!"; };
$("settingsReset").onclick = () => { Settings.resetPart(settingsTab); if (settingsTab === "screen") setGraphics("medium"); if (settingsTab === "sound") muted = false; stopListening(); changedSettings(); };
function changedSettings() { Settings.save(); setVolumes(); drawHelp(); drawSettings(); }
$("keyRows").innerHTML = Object.entries(Settings.GROUPS).map(([g, title]) => `<section><h2>${title}</h2>${Object.entries(Settings.ACTIONS).filter(([, a]) => a[0] === g).map(([id, a]) => `<div><span>${a[1]}</span><button data-action="${id}" aria-label="${a[1]}"></button></div>`).join("")}</section>`).join("");
$("crossColors").innerHTML = Object.entries(Settings.COLORS).map(([name, c]) => `<button class="swatch" data-color="${name}" style="background:${c}" aria-label="${name}" title="${name}"></button>`).join("");
$("crossSizes").innerHTML = Object.keys(Settings.SIZES).map(s => `<button data-size="${s}">${s}</button>`).join("");
function drawSettings() {
  const S = Settings.now;
  for (const b of $("settingsTabs").children) { const on = b.dataset.tab === settingsTab; b.setAttribute("aria-pressed", on); $(`set-${b.dataset.tab}`).hidden = !on; }
  $("settingsReset").hidden = settingsTab === "file"; loadedFile = null; $("fileSure").hidden = true; $("fileNote").textContent = ""; $("fileHas").textContent = `You have ${progressWords(Saves.now())}.`;
  for (const r of document.querySelectorAll("#settings input[type=range]")) { r.value = S[r.dataset.set]; r.nextElementSibling.textContent = `${S[r.dataset.set]}%`; }
  $("mutedNote").textContent = muted ? `The sound is off. Press ${Settings.key("mute")} or move a slider to turn it on.` : "";
  for (const b of $("keyRows").querySelectorAll("button")) { const on = b.dataset.action === listening; b.textContent = on ? "Press a key..." : Settings.key(b.dataset.action); b.classList.toggle("listening", on); }
  for (const b of $("crossColors").children) b.setAttribute("aria-pressed", b.dataset.color === S.color);
  for (const b of $("crossSizes").children) b.setAttribute("aria-pressed", b.dataset.size === S.size);
  for (const b of document.querySelectorAll(".views button")) b.setAttribute("aria-pressed", (b.dataset.on === "yes") === S[b.dataset.view]);
  for (const b of $("fpsChoice").querySelectorAll("button")) b.setAttribute("aria-pressed", (b.dataset.fps === "on") === S.fps);
  const c = $("crossPreview"), g = c.getContext("2d"), r = 2; c.width = 320 * r; c.height = 120 * r; g.scale(r, r);
  const back = g.createLinearGradient(0, 0, 0, 120); back.addColorStop(0, "#7fa6c4"); back.addColorStop(0.5, "#b9c6c4"); back.addColorStop(0.52, "#6d7a4a"); back.addColorStop(1, "#4c5a35"); g.fillStyle = back; g.fillRect(0, 0, 320, 120);
  cross(g, 65, 60, 6, 16); cross(g, 160, 60, 5, 14, true); dotRing(g, 160, 60, 0); dotRing(g, 255, 60, 13);
}
// Moving a slider works right away. Letting go plays a sound, so you can hear how loud it is.
const TRY = { main: () => tone(520, 760, 0.25, 0.16), beeps: () => tone(520, 760, 0.25, 0.16), guns: () => noise(1.1, 500, 0.6), engines: () => { noise(1.4, 700, 0.16, "engines"); tone(70, 95, 1.4, 0.14, "engines"); } };
for (const r of document.querySelectorAll("#settings input[type=range]")) {
  const k = r.dataset.set; [r.min, r.max] = Settings.SLIDERS[k]; r.step = 5;
  r.oninput = () => { Settings.now[k] = +r.value; if (TRY[k] || k === "music") muted = false; changedSettings(); };
  if (TRY[k]) r.onchange = () => { startAudio(); if (audio) TRY[k](); };
}
$("crossColors").onclick = e => { if (e.target.dataset.color) { Settings.now.color = e.target.dataset.color; changedSettings(); } };
$("crossSizes").onclick = e => { if (e.target.dataset.size) { Settings.now.size = e.target.dataset.size; changedSettings(); } };
for (const b of document.querySelectorAll(".views button")) b.onclick = () => { Settings.now[b.dataset.view] = b.dataset.on === "yes"; changedSettings(); };
$("fpsChoice").onclick = e => { if (e.target.dataset.fps) { Settings.now.fps = e.target.dataset.fps === "on"; changedSettings(); } };
// Changing a key: click its button, then press the new key or mouse button
const KEY_NOTE = "Click a key to change it, then press the new key or mouse button. Esc cancels."; $("keyNote").textContent = KEY_NOTE;
let skipClick = false; // the click that picked a mouse button must not press the button under it
$("keyRows").onclick = e => { if (e.target.dataset.action) { listening = e.target.dataset.action; $("keyNote").textContent = KEY_NOTE; drawSettings(); } };
function stopListening() { listening = null; $("keyNote").textContent = KEY_NOTE; }
function newKey(code) {
  const a = listening, title = x => Settings.ACTIONS[x][1].replace(" (hold)", "");
  if (code === "Escape") { stopListening(); return drawSettings(); }
  if (!Settings.allowed(code)) { $("keyNote").textContent = "That key can't be used. Press a different one."; return; }
  const moved = Settings.setKey(a, code); listening = null; keys = {};
  $("keyNote").textContent = `${title(a)} is now ${Settings.key(a)}.` + (moved.length ? ` That key was taken, so they swapped: ${moved.map(x => `${title(x)} is now ${Settings.key(x)}`).join(", ")}.` : ""); changedSettings();
}
addEventListener("keydown", e => { skipClick = false; if (!listening) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { skipClick = e.code === "Space" || e.code === "Enter"; newKey(e.code); } }, true);
addEventListener("mousedown", e => {
  skipClick = false; if (!listening) return;
  const b = e.target.closest("button"); if (e.button === 0 && b && b.dataset.action !== listening) { stopListening(); return drawSettings(); } // clicked some other button instead
  e.preventDefault(); e.stopImmediatePropagation(); skipClick = e.button === 0; newKey("Mouse" + e.button);
}, true);
addEventListener("click", e => { if (skipClick) { skipClick = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
// Graphics choice, in the settings
function setGraphics(level) {
  View.setLevel(level); try { localStorage.setItem("steelAndSkyGraphics", View.level); } catch (e) {}
  for (const b of document.querySelectorAll(".graphics button")) b.setAttribute("aria-pressed", b.dataset.level === View.level);
}
for (const row of document.querySelectorAll(".graphics")) {
  row.innerHTML = '<span>Graphics</span><button data-level="low">Low (fastest)</button><button data-level="medium">Medium</button><button data-level="high">High (best looking)</button>';
  row.onclick = e => { const b = e.target.closest("button"); if (b) setGraphics(b.dataset.level); };
}
let savedLevel = "medium"; try { savedLevel = localStorage.getItem("steelAndSkyGraphics") || "medium"; } catch (e) {}
setGraphics(savedLevel);
function initGraphics(loadModel) {
  try { View.init($("view"), loadModel); } catch (error) {
    console.error(error);
    throw new Error("Could not start 3D graphics. Check that WebGL is enabled.");
  }
  addEventListener("resize", resize);
  resize();
  graphicsReady = true;
  if (pending) pending();
  else if (mode === "title" || mode === "maps") warmModels();
}
requestAnimationFrame(frame);
// Signing in or out changes whose coins, upgrades, paint, and name these are
function reloadProgress() {
  loadUpgrades(); loadCoins(); refundUpgrades(); saveCoins(); loadPaint();
  if (document.activeElement !== $("myName")) $("myName").value = myName = Account.read("Name");
  if (mode === "upgrade") drawUpgrades(); if (mode === "paint") drawPaintShop();
}
Account.start({ show, reload: reloadProgress });
globalThis.Game = { initGraphics, tick, get world() { return world; }, get me() { return me; }, get mode() { return mode; }, look, setLook(y, p) { look.yaw = y; look.pitch = p; }, setZoom(z) { zoom = z; } };
})();
