"use strict";
// Makes js/credits.js, the list for the Credits menu, from the note at the top of every file in js/models/.
// tools/convert-model.js runs this by itself. After tools/make-scenery.py, run it from the game folder: node tools/make-credits.js
const fs = require("fs"), path = require("path"), DIR = path.join(__dirname, "../js/models"), list = [], ours = [], lost = [];
for (const file of fs.readdirSync(DIR).filter(f => f.endsWith(".js")).sort()) {
  const id = file.slice(0, -3), notes = fs.readFileSync(path.join(DIR, file), "utf8").split("\n").filter(l => l.startsWith("//"));
  const licenseOf = s => { const [, name, url] = s.match(/(CC BY(?:-NC)? \d\.\d|CC0 \d\.\d|Sketchfab Free Standard)(?: \((http[^)]+)\))?/) || []; return name && { license: name, terms: url || "https://creativecommons.org/publicdomain/zero/1.0/" }; };
  if (id === "scenery") { // one line for each model: "title" by maker: page
    const terms = licenseOf(notes[0]), made = notes.slice(1).map(l => l.match(/^\/\/ "(.+)" by (.+): (https:\S+)$/)); if (!terms || !made.length || made.includes(null)) lost.push(id);
    for (const m of made) if (m) list.push({ title: m[1], by: m[2], page: m[3], ...terms }); continue;
  }
  const note = (notes[0] || "").split("Model: ")[1] || "", m = note.match(/^"(.+)" (https:\S+) by (.+?), (?:CC|Sketchfab)/), terms = licenseOf(note);
  if (note.startsWith("made for this game")) ours.push(id);
  else if (m && terms) list.push({ id, title: m[1], by: m[3], page: m[2], ...terms });
  else if (note.startsWith("https://mint.gg/") && terms) list.push({ id, title: "Vintage Four-Engine Bomber", by: "Mint", page: note.split(",")[0], ...terms });
  else lost.push(id);
}
if (lost.length) { console.error("No maker found for: " + lost.join(", ")); process.exit(1); }
fs.writeFileSync(path.join(__dirname, "../js/credits.js"), `"use strict";\n// Made by tools/make-credits.js, so don't edit it by hand. Who made the 3D models. id: the vehicle it's used for. ours: vehicles that were made for this game\nglobalThis.CREDITS = ${JSON.stringify({ list, ours }, null, 1)};\n`);
console.log("credits:", list.length, "models by", new Set(list.map(c => c.by)).size, "makers, and", ours.length, "made for this game");
