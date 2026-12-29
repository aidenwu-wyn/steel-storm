"use strict";
// Progress in a file: coins, unlocked vehicles, upgrades, paint, and totals. A guest's progress stays in one browser at one address,
// so this is how to move it to another one. The file is text that anyone can change, so everything in it is checked before it is used.
(function () {
const COUNTS = ["battles", "wins", "kills", "deaths"], MOST = 1e6; // no real file comes close to this many letters
const thing = o => o && typeof o === "object" && !Array.isArray(o) ? o : {};
const whole = n => Number.isFinite(n) ? Math.min(1e8, Math.max(0, Math.floor(n))) : 0;
const color = c => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
class BadSave extends Error {}
function clean(s) {
  const known = id => Object.hasOwn(CONFIG.vehicles, id) || Object.hasOwn(CONFIG.refunds, id); // vehicles that left the game give their coins back later
  const p = { coins: whole(s.coins), owned: Array.isArray(s.owned) ? [...new Set(s.owned)].filter(id => typeof id === "string" && known(id)) : [], upgrades: {}, paint: {}, career: {} };
  for (const [id, u] of Object.entries(thing(s.upgrades))) if (known(id)) {
    const levels = Object.fromEntries(Sim.UPGRADES.map(k => [k, Sim.upgradeLevel(thing(u), k)]).filter(([, n]) => n > 0));
    if (Object.keys(levels).length) p.upgrades[id] = levels;
  }
  for (const [id, a] of Object.entries(thing(s.paint))) if (Object.hasOwn(CONFIG.vehicles, id) && a && color(a.body) && color(a.second) && typeof a.pattern === "string" && /^\w{1,20}$/.test(a.pattern))
    p.paint[id] = { body: a.body, second: a.second, pattern: a.pattern, ...(a.own === true ? { own: true } : {}) };
  for (const k of COUNTS) p.career[k] = whole(thing(s.career)[k]);
  return p;
}
function now() {
  const c = thing(Account.read("Coins"));
  return clean({ coins: c.coins, owned: c.owned, upgrades: Account.read("Upgrades"), paint: Account.read("Paint"), career: Account.read("Career") });
}
const text = () => JSON.stringify({ game: "Steelstorm", version: 1, saved: new Date().toISOString(), ...now() }, null, 2);
function read(s) {
  let o; try { o = s.length <= MOST ? JSON.parse(s) : null; } catch (e) {}
  if (thing(o).game !== "Steelstorm" || !Number.isFinite(o.coins) || !Array.isArray(o.owned)) throw new BadSave("That is not a Steelstorm save file. Nothing was changed.");
  if (o.version !== 1) throw new BadSave("That file is from a newer version of the game. Reload this page and try again. Nothing was changed.");
  return clean(o);
}
function use(p) { // takes the place of the progress in this browser. A signed-in player's is then saved online too
  Account.write("Coins", { coins: p.coins, owned: p.owned }); Account.write("Upgrades", p.upgrades); Account.write("Paint", p.paint); Account.write("Career", p.career);
}
function download() {
  const d = new Date(), two = n => String(n).padStart(2, "0"), a = document.createElement("a"), url = URL.createObjectURL(new Blob([text()], { type: "application/json" }));
  a.href = url; a.download = `steelstorm-progress-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  return a.download;
}
globalThis.Saves = { now, text, read, use, download, MOST };
})();
