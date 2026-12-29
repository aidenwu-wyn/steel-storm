"use strict";
// Checks saving progress to a file and loading it: node --test tools/test-saves.js
const test = require("node:test"), assert = require("node:assert");
require("../js/config.js"); globalThis.Sim = require("../js/sim.js").createWorld ? require("../js/sim.js") : globalThis.Sim;
const store = {}; globalThis.Account = { read: k => store[k] === undefined ? null : JSON.parse(store[k]), write: (k, v) => { store[k] = JSON.stringify(v); } };
require("../js/saves.js");
const priced = Object.keys(CONFIG.prices).filter(id => CONFIG.prices[id] > 0 && CONFIG.vehicles[id]), stat = Sim.UPGRADES[0];
const mine = { Coins: { coins: 321, owned: priced.slice(0, 3) }, Upgrades: { [priced[0]]: { [stat]: 2 } }, Paint: { [priced[1]]: { body: "#112233", second: "#445566", pattern: "camo", own: true } }, Career: { battles: 9, wins: 4, kills: 30, deaths: 12 } };
const fill = o => { for (const k in store) delete store[k]; for (const k in o) store[k] = JSON.stringify(o[k]); };
test("a saved file brings everything back", () => {
  fill(mine); const s = Saves.text(); fill({ Coins: { coins: 5, owned: [] } }); Saves.use(Saves.read(s));
  for (const k in mine) assert.deepStrictEqual(Account.read(k), mine[k], k);
});
test("a new player can save too", () => { fill({}); const p = Saves.read(Saves.text()); assert.strictEqual(p.coins, 0); assert.deepStrictEqual(p.owned, []); });
test("other files are refused", () => {
  for (const s of ["", "hello", "null", "[]", "5", "{}", '{"coins":5,"owned":[]}', '{"game":"Steelstorm","version":1}', '{"game":"Steelstorm","version":2,"coins":1,"owned":[]}', " ".repeat(Saves.MOST + 1)]) assert.throws(() => Saves.read(s), /Nothing was changed/);
});
test("bad values in a file are dropped", () => {
  const p = Saves.read(JSON.stringify({ game: "Steelstorm", version: 1, coins: -5.5, owned: [priced[0], priced[0], "<b>", 7, "__proto__", null], upgrades: { nope: { [stat]: 3 }, [priced[0]]: { [stat]: 999, bad: 4 } }, paint: { [priced[0]]: { body: "red", second: "#000000", pattern: "camo" } }, career: { wins: "x", kills: 3.9 } }));
  assert.strictEqual(p.coins, 0); assert.deepStrictEqual(p.owned, [priced[0]]); assert.deepStrictEqual(Object.keys(p.upgrades), [priced[0]]);
  assert.ok(p.upgrades[priced[0]][stat] <= CONFIG.upgrades.costs.length); assert.deepStrictEqual(Object.keys(p.upgrades[priced[0]]), [stat]);
  assert.deepStrictEqual(p.paint, {}); assert.deepStrictEqual(p.career, { battles: 0, wins: 0, kills: 3, deaths: 0 });
});
