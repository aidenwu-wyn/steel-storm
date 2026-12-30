"use strict";
// The player's own settings: volume, mouse speed, crosshair, FPS, and keys. Saved in the browser.
globalThis.Settings = (() => {
const SAVE = "steelAndSkySettings";
const SLIDERS = { main: [0, 100, 100], music: [0, 100, 60], guns: [0, 100, 100], engines: [0, 100, 100], beeps: [0, 100, 100], mouse: [20, 300, 100], aimMouse: [20, 300, 100] }; // least, most, normal, in percent
const COLORS = { White: "#f3f1e7", Yellow: "#ffe14d", Green: "#7dff6b", "Light blue": "#52e5ff", Pink: "#ff6bd6", Red: "#ff4a30" }, SIZES = { Small: 0.7, Normal: 1, Big: 1.5, Huge: 2 };
// Every action and its normal key. "all" works in everything; the others only in that kind of vehicle, so they can share keys with each other.
const GROUPS = { all: "Everything", tank: "Tanks", plane: "Planes", soldier: "Soldiers", ship: "Ships" };
const ACTIONS = {
  forward: ["all", "Forward / speed up", "KeyW"], back: ["all", "Back / slow down", "KeyS"], left: ["all", "Left", "KeyA"], right: ["all", "Right", "KeyD"],
  fire: ["all", "Fire", "Mouse0"], aim: ["all", "Zoom or aim", "Mouse2"], stats: ["all", "See the stats (hold)", "Tab"], mute: ["all", "Sound on / off", "KeyM"],
  cannon: ["tank", "Cannon", "Digit1"], mg: ["tank", "Machine gun", "Digit2"], repair: ["tank", "Repair (hold)", "KeyF"],
  radar: ["plane", "Switch standard / radar missiles", "KeyR"], missile: ["plane", "Fire a missile", "KeyF"], flares: ["plane", "Flares", "KeyE"], roll: ["plane", "Roll, or go up (helicopter)", "Space"], boost: ["plane", "Boost (hold), or go down (helicopter)", "ShiftLeft"],
  rifle: ["soldier", "Rifle", "Digit1"], rocket: ["soldier", "Rockets", "Digit2"], reload: ["soldier", "Reload", "KeyR"], sprint: ["soldier", "Sprint (hold)", "ShiftLeft"], jump: ["soldier", "Jump, or open the parachute", "Space"], use: ["soldier", "Get on or off a gun", "KeyE"], grenade: ["soldier", "Throw a grenade", "KeyG"], smoke: ["soldier", "Throw a smoke grenade", "KeyQ"], drone: ["soldier", "Fly a drone", "KeyF"],
  special: ["ship", "Dive (submarine) or drop depth charges (Destroyer)", "Space"],
};
const EXTRA = { forward: "ArrowUp", back: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", cannon: "Numpad1", mg: "Numpad2", rifle: "Numpad1", rocket: "Numpad2" }; // these work too, unless you use them for something else
const NAMES = { Mouse0: "Left click", Mouse1: "Middle click", Mouse2: "Right click", Mouse3: "Side button 1", Mouse4: "Side button 2", ShiftLeft: "Left Shift", ShiftRight: "Right Shift", ArrowUp: "Up arrow", ArrowDown: "Down arrow", ArrowLeft: "Left arrow", ArrowRight: "Right arrow",
  Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backquote: "`" };
const nameOf = code => NAMES[code] || code.replace(/^(Key|Digit)(?=.$)/, "").replace(/^Numpad/, "Numpad ");
const allowed = code => /^(Mouse[0-4]|Key[A-Z]|Digit\d|Numpad\w+|Arrow\w+|Shift(Left|Right)|Space|Tab|Enter|Backspace|Delete|Insert|Home|End|PageUp|PageDown|IntlBackslash)$/.test(code) || code in NAMES;
const clash = (a, b) => a !== b && (ACTIONS[a][0] === ACTIONS[b][0] || ACTIONS[a][0] === "all" || ACTIONS[b][0] === "all"); // can these two not share a key?

const now = { keys: {} };
let changed = false; // true when any key is not the normal one
function resetPart(part) {
  if (part === "sound") for (const k of ["main", "music", "guns", "engines", "beeps"]) now[k] = SLIDERS[k][2];
  if (part === "controls") { now.mouse = now.aimMouse = 100; for (const a in ACTIONS) now.keys[a] = ACTIONS[a][2]; changed = false; }
  if (part === "screen") Object.assign(now, { color: "White", size: "Normal", fps: false, firstTank: false, firstPlane: false, firstSoldier: false });
}
function load() {
  for (const p of ["sound", "controls", "screen"]) resetPart(p);
  let s; try { s = JSON.parse(localStorage.getItem(SAVE)); } catch (e) {}
  if (!s || typeof s !== "object") return;
  for (const k in SLIDERS) if (Number.isFinite(s[k])) now[k] = Math.min(SLIDERS[k][1], Math.max(SLIDERS[k][0], s[k]));
  if (Object.hasOwn(COLORS, s.color)) now.color = s.color; if (Object.hasOwn(SIZES, s.size)) now.size = s.size; now.fps = s.fps === true; for (const k of ["firstTank", "firstPlane", "firstSoldier"]) now[k] = s[k] === true; // first person
  const keys = {}; for (const a in ACTIONS) keys[a] = s.keys && typeof s.keys[a] === "string" && allowed(s.keys[a]) ? s.keys[a] : ACTIONS[a][2];
  const ids = Object.keys(ACTIONS);
  // Actions that are newer than the save get a free key if you already use their normal one for something else
  for (const a of ["special", "grenade", "smoke", "drone"]) if (s.keys && typeof s.keys === "object" && !(a in s.keys) && ids.some(b => clash(a, b) && keys[b] === keys[a])) keys[a] = ["KeyG", "KeyQ", "KeyC", "KeyV", "KeyB", "KeyX", "KeyZ", "KeyT", "KeyH", "KeyJ", "KeyK", "KeyL"].find(c => !ids.some(b => b !== a && clash(a, b) && keys[b] === c)) || keys[a];
  if (!ids.some(a => ids.some(b => clash(a, b) && keys[a] === keys[b]))) now.keys = keys; // a broken save goes back to the normal keys
  changed = ids.some(a => now.keys[a] !== ACTIONS[a][2]);
}
function save() { try { localStorage.setItem(SAVE, JSON.stringify(now)); } catch (e) {} }
// Give an action a new key. Anything that used that key gets the old one, so nothing is ever left without a key. Returns what else changed.
function setKey(action, code) {
  const old = now.keys[action], moved = []; if (old === code) return moved;
  (function put(a, to, from) {
    now.keys[a] = to; if (a !== action) moved.push(a);
    for (const b in ACTIONS) if (clash(a, b) && now.keys[b] === to) put(b, from, to);
  })(action, code, old);
  changed = Object.keys(ACTIONS).some(a => now.keys[a] !== ACTIONS[a][2]); save(); return moved;
}
const active = (a, kind) => ACTIONS[a][0] === "all" || ACTIONS[a][0] === kind;
const taken = (code, kind) => Object.keys(ACTIONS).some(a => active(a, kind) && now.keys[a] === code);
// Does this key do this action in this kind of vehicle?
const does = (code, a, kind) => active(a, kind) && (now.keys[a] === code || (EXTRA[a] === code && !taken(code, kind)));
const down = (keys, a, kind) => active(a, kind) && !!(keys[now.keys[a]] || (EXTRA[a] && keys[EXTRA[a]] && !taken(EXTRA[a], kind)));
// Messages are written with the normal keys, like "Press E". This puts your own keys in.
const WORDS = { w: ["forward"], s: ["back"], e: ["flares", "use"], f: ["repair", "missile", "drone"], r: ["reload"], g: ["grenade"], q: ["smoke"], 1: ["cannon", "rifle"], 2: ["mg", "rocket"], space: ["roll", "jump", "special"], shift: ["boost", "sprint"], m: ["mute"], "right click": ["aim"] };
function reword(text, kind) {
  return !changed ? text : text.replace(/\b(press|hold) (right click|space|shift|[wsefrmgq12])\b/gi, (all, verb, word) => {
    const a = WORDS[word.toLowerCase()].find(x => active(x, kind)); return !a || now.keys[a] === ACTIONS[a][2] ? all : `${verb} ${nameOf(now.keys[a])}`;
  });
}
load();
return { now, SLIDERS, COLORS, SIZES, GROUPS, ACTIONS, nameOf, allowed, save, setKey, resetPart, does, down, taken, reword, load, key: a => nameOf(now.keys[a]), loud: k => (now[k] / 100) ** 2 };
})();
