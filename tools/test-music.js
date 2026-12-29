"use strict";
// Run with node tools/test-music.js. Use the actual maps and simulation with a silent media player.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
require("../js/config.js");
require("../js/sim.js");
require("../js/settings.js");
require("../js/music.js");
let current, plays = 0;
globalThis.Audio = class {
  duration = 30;
  pause() { this.paused = true; }
  async play() { this.paused = false; current = this; plays++; this.currentTime = 0; }
};
function run(mode, w, p, mute = false) {
  for (let i = 0; i < 15; i++) Music.update(0.1, mode, w, p, mute);
  if (current) assert.ok(fs.existsSync(path.join(__dirname, "..", current.src)), current.src);
  return current?.name;
}
assert.equal(run("title"), undefined);
Music.unlock();
assert.equal(run("title"), "Solemn-Majesty");
assert.equal(run("paint"), "War-Machine");
assert.equal(run("upgrade"), "War-Machine");
assert.equal(run("together"), "Orders-Received");
assert.equal(run("maps"), "Orders-Received");
const openings = new Map();
for (const [id, map] of Object.entries(CONFIG.maps)) {
  const pool = Array.isArray(map.soundtrack) ? map.soundtrack : CONFIG.soundtracks[map.soundtrack ?? "open"];
  assert.ok(pool?.length);
  for (const track of pool) assert.ok(fs.existsSync(path.join(__dirname, "../music", track + ".mp3")));
  const w = Sim.createWorld(id), p = Sim.addPlayer(w, { name: "Test", team: 0 });
  Music.begin(id);
  assert.equal(run("menu", w, p), "Orders-Received");
  assert.ok(["sherman", "soldier", "destroyer"].some(type => Sim.deploy(w, p, type).ok)); // some maps only have soldiers, or only ships and planes
  const first = run("play", w, p);
  assert.ok(pool.includes(first));
  if (pool.length > 1) assert.notEqual(openings.get(map.soundtrack), first);
  openings.set(map.soundtrack, first);
  const level = current.volume, vehicle = p.vehicle;
  p.vehicle = null;
  assert.equal(run("menu", w, p), first);
  assert.ok(current.volume < level);
  p.vehicle = vehicle;
  current.currentTime = 29;
  const next = run("play", w, p);
  assert.ok(pool.includes(next));
  if (pool.length > 1) assert.notEqual(next, first);
  w.stand[1] = true;
  assert.equal(run("play", w, p), "Last-Stand-Mix");
  w.stand[1] = false;
  assert.equal(run("play", w, p), next);
  w.over = { winner: 0 };
  assert.equal(run("end", w, p), "Victory-Drive");
  assert.equal(current.loop, false);
  const count = plays;
  current.currentTime = 30;
  run("stats", w, p);
  run("end", w, p);
  assert.equal(plays, count);
  w.over.winner = 1;
  assert.equal(run("end", w, p), "Power-Down");
  assert.equal(current.loop, false);
  w.over.winner = -1;
  assert.equal(run("end", w, p), "Solemn-Majesty");
}
const custom = { stand: [false, false] }, driver = { vehicle: {} };
CONFIG.maps.test = { soundtrack: ["Whiteout"] };
Music.begin("test");
assert.equal(run("play", custom, driver), "Whiteout");
current.currentTime = 29;
assert.equal(run("play", custom, driver), "Whiteout");
delete CONFIG.maps.test.soundtrack;
Music.begin("test");
assert.ok(CONFIG.soundtracks.open.includes(run("play", custom, driver)));
delete CONFIG.maps.test;
run("title", null, null, true);
assert.equal(current.volume, 0);
Settings.now.music = 50;
Settings.now.main = 50;
run("title");
assert.equal(current.volume, 0.0625);
Settings.resetPart("sound");
assert.equal(Settings.now.music, 60);
console.log("Music checks passed on", Object.keys(CONFIG.maps).length, "maps.");
