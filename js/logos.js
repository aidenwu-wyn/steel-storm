"use strict";
// Player logos: a picture and a background color, saved as one word, like "tiger-red". These are what other players see. An uploaded picture (js/account.js) is only shown to its owner.
(function () {
const COLORS = { red: "#c4212b", orange: "#c8621b", gold: "#a97a12", green: "#4c7a34", teal: "#1f7d78", blue: "#2c62ac", purple: "#74479f", gray: "#565b60" };
// The pictures are of the game's own 3D models (js/logo-pictures.js, made by tools/make-logos.js)
const NAMES = { sherman: "Sherman", tiger: "Tiger I", panzer: "Panzer IV", soviet: "T-34", abrams: "M1 Abrams", leopard: "Leopard 2", hellcat: "Hellcat", jagdpanther: "Jagdpanther", raptor: "F-22", warthog: "A-10", typhoon: "Typhoon", harrier: "Harrier", mustang: "P-51 Mustang", zero: "Zero", fortress: "B-17", lancaster: "Lancaster", destroyer: "Destroyer", battleship: "Battleship", submarine: "Submarine", antiair: "Anti-air gun", rifle: "Sniper rifle", rifleman: "Rifleman", sniper: "Sniper", paratrooper: "Paratrooper" };
const STAR = '<path fill="#fff" d="M12 3l2.700 6 6.300.6-4.800 4.300 1.500 6.400-5.700-3.400-5.700 3.400 1.500-6.400L3 9.600 9.300 9z"/>'; // for guests, not in the list to pick from
const FIRST = "star-gray";
const START = "sherman-green"; // chosen at first for a new profile
function clean(id) { const [p, c, more] = String(id).split("-"); return more === undefined && (p === "star" || Object.hasOwn(NAMES, p)) && Object.hasOwn(COLORS, c) ? `${p}-${c}` : FIRST; }
function svg(id, label = "") {
  const [p, c] = clean(id).split("-"), name = label ? `role="img" aria-label="${NAMES[p] || "Star"}"` : 'aria-hidden="true"';
  return `<svg class="logo" viewBox="0 0 24 24" ${name} style="background:${COLORS[c]}">${NAMES[p] ? `<image href="${LOGO_PICTURES[p]}" width="24" height="24"/>` : `<g transform="translate(2.900 2.900) scale(.76)">${STAR}</g>`}</svg>`;
}
// Fills a box with buttons to pick a picture and a color
function picker(box, id, pick) {
  const [p, c] = clean(id).split("-"), button = (to, on, inside, title) => `<button type="button" data-logo="${to}" aria-pressed="${on}" title="${title}" aria-label="${title}">${inside}</button>`;
  box.innerHTML = `<div class="logoPictures">${Object.keys(NAMES).map(k => button(`${k}-${c}`, k === p, svg(`${k}-${c}`), NAMES[k])).join("")}</div><div class="logoColors">${Object.keys(COLORS).map(k => button(`${p}-${k}`, k === c, "", k[0].toUpperCase() + k.slice(1)).replace("<button", `<button style="background:${COLORS[k]}"`)).join("")}</div>`;
  box.onclick = e => { const b = e.target.closest("button"); if (!b) return; const to = b.dataset.logo; picker(box, to, pick); box.querySelector(`[data-logo="${to}"]`).focus(); pick(to); };
}
globalThis.Logos = { FIRST, START, clean, svg, picker };
})();
