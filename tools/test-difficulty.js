"use strict";
// Checks the bot difficulties: node --test tools/test-difficulty.js
const test = require("node:test"), assert = require("node:assert");
require("../js/config.js"); const { createSimulation } = require("../js/sim.js");
const battle = (map, difficulty, seconds, setup = () => {}) => {
  const Sim = createSimulation(), w = Sim.createWorld(map, 0); w.difficulty = difficulty; setup(Sim, w); Sim.addBots(w);
  for (let i = 0; i < seconds * 60 && !w.over; i++) { Sim.step(w, 1 / 60); w.events = []; }
  return w;
};
const skills = (w, team) => [...new Set(w.players.filter(p => p.bot && p.team === team).map(p => p.skill.name))];
test("bots on your own team stay Normal", () => {
  const w = battle(Object.keys(CONFIG.maps)[0], "hard", 1, (Sim, w) => Sim.addPlayer(w, { name: "You", team: 0 }));
  assert.deepStrictEqual(skills(w, 0), ["Normal"]); assert.deepStrictEqual(skills(w, 1), ["Hard"]);
});
test("with players on both teams, every bot uses the level", () => {
  const w = battle(Object.keys(CONFIG.maps)[0], "easy", 1, (Sim, w) => { Sim.addPlayer(w, { name: "A", team: 0 }); Sim.addPlayer(w, { name: "B", team: 1 }); });
  assert.deepStrictEqual(skills(w, 0), ["Easy"]); assert.deepStrictEqual(skills(w, 1), ["Easy"]);
});
for (const map of Object.keys(CONFIG.maps)) test(`every level runs on ${map}`, () => { for (const d of Object.keys(CONFIG.difficulties)) battle(map, d, 45); });
