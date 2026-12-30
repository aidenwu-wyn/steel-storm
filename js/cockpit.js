// What you see around you in first person: cockpits with working instruments, and the hatch of a tank.
// Everything is measured from your eyes: x goes left, y up, z forward.
globalThis.Cockpits = (T, box, tube) => {
"use strict";
const OLD = ["zero", "me262"]; // planes with round dials instead of screens
const styleOf = v => v.spec.heli ? "heli" : v.spec.bombs ? "bomber" : OLD.includes(v.type) ? "old" : "jet";
const std = (color, roughness = 0.9, metalness = 0, extra) => new T.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.4, ...extra });
let mats; const materials = () => mats ||= { dash: std(0x1f2426), side: std(0x2b3234), frame: std(0x3a4346, 0.6, 0.3), black: std(0x111415, 0.7), glove: std(0x4a4a38), sleeve: std(0x4d5637), knob: std(0x9a2f26, 0.6), pad: std(0x34373a, 1), green: std(0x4d5b48),
  glass: new T.MeshBasicMaterial({ color: 0x9fe0b8, transparent: true, opacity: 0.05, depthWrite: false, side: T.DoubleSide }), rim: std(0x202628, 0.5, 0.4) };

// ---------------- Instruments ----------------
const W = 1024, H = 384, AMBER = "#ffb04a", GREEN = "#7dff9a", RED = "#ff4d3a", WHITE = "#e6e8dc";
function words(x, s, at, y, size, color, align = "center") { x.font = `bold ${size}px sans-serif`; x.textAlign = align; x.fillStyle = color; x.fillText(s, at, y); }
function dial(x, cx, cy, r, value, most, name, reads) { // value and most: where the needle is on a scale that goes three quarters around
  x.fillStyle = "#07090a"; x.strokeStyle = "#6a7478"; x.lineWidth = 6; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.stroke();
  const at = k => Math.PI * (0.75 + 1.5 * k); x.strokeStyle = WHITE;
  for (let i = 0; i <= 20; i++) { const a = at(i / 20), big = i % 4 === 0; x.lineWidth = big ? 4 : 2; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * (big ? 0.72 : 0.8), cy + Math.sin(a) * r * (big ? 0.72 : 0.8)); x.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9); x.stroke(); if (big) words(x, Math.round(most * i / 20 / (most >= 1000 ? 100 : 1)), cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55 + r * 0.07, r * 0.19, WHITE); }
  words(x, name, cx, cy + r * 0.42, r * 0.16, "#aeb6b0"); words(x, reads, cx, cy + r * 0.72, r * 0.2, AMBER);
  const a = at(Math.max(0, Math.min(1, value / most))); x.strokeStyle = AMBER; x.lineWidth = 6; x.beginPath(); x.moveTo(cx - Math.cos(a) * r * 0.15, cy - Math.sin(a) * r * 0.15); x.lineTo(cx + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74); x.stroke();
  x.fillStyle = "#30383b"; x.beginPath(); x.arc(cx, cy, r * 0.09, 0, 7); x.fill();
}
function horizon(x, cx, cy, r, s, round) { // the ball that shows which way is up
  x.save(); x.beginPath(); if (round) x.arc(cx, cy, r, 0, 7); else x.rect(cx - r, cy - r, r * 2, r * 2); x.clip(); x.translate(cx, cy); x.rotate(-s.bank); const y = s.pitch * r * 1.5;
  x.fillStyle = "#3f86c9"; x.fillRect(-r * 2, -r * 5, r * 4, r * 5 + y); x.fillStyle = "#7d5a36"; x.fillRect(-r * 2, y, r * 4, r * 5); x.strokeStyle = WHITE; x.lineWidth = 4; x.beginPath(); x.moveTo(-r * 2, y); x.lineTo(r * 2, y);
  for (const p of [-2, -1, 1, 2]) { const w = r * (p % 2 ? 0.2 : 0.35); x.moveTo(-w, y - p * r * 0.26); x.lineTo(w, y - p * r * 0.26); } x.stroke(); x.restore();
  x.strokeStyle = AMBER; x.lineWidth = 7; x.beginPath(); x.moveTo(cx - r * 0.55, cy); x.lineTo(cx - r * 0.2, cy); x.lineTo(cx, cy + r * 0.14); x.lineTo(cx + r * 0.2, cy); x.lineTo(cx + r * 0.55, cy); x.stroke();
  x.strokeStyle = "#6a7478"; x.lineWidth = 6; x.beginPath(); if (round) x.arc(cx, cy, r, 0, 7); else x.rect(cx - r, cy - r, r * 2, r * 2); x.stroke();
}
function radar(x, cx, cy, r, s) { // you are at the bottom, forward is up
  x.save(); x.beginPath(); x.rect(cx - r, cy - r, r * 2, r * 2); x.clip(); x.fillStyle = "#03120a"; x.fillRect(cx - r, cy - r, r * 2, r * 2); const by = cy + r * 0.7; x.strokeStyle = "rgba(90,220,130,.45)"; x.lineWidth = 2;
  for (const k of [0.5, 1, 1.5]) { x.beginPath(); x.arc(cx, by, r * k, 0, 7); x.stroke(); } x.beginPath(); x.moveTo(cx, by); x.lineTo(cx - r * 1.2, by - r * 1.7); x.moveTo(cx, by); x.lineTo(cx + r * 1.2, by - r * 1.7); x.stroke();
  for (const b of s.blips) { const px = cx + b.x / 700 * r * 1.5, py = by - b.z / 700 * r * 1.5; x.fillStyle = b.foe ? RED : "#5ab4ff"; x.beginPath(); x.moveTo(px, py - 11); x.lineTo(px + 9, py + 8); x.lineTo(px - 9, py + 8); x.fill(); }
  x.fillStyle = GREEN; x.beginPath(); x.moveTo(cx, by - 12); x.lineTo(cx + 9, by + 9); x.lineTo(cx - 9, by + 9); x.fill(); x.restore(); bezel(x, cx, cy, r);
}
function bezel(x, cx, cy, r) { x.strokeStyle = "#3b4346"; x.lineWidth = 12; x.strokeRect(cx - r - 5, cy - r - 5, r * 2 + 10, r * 2 + 10); x.fillStyle = "#8b9499"; for (let i = 0; i < 5; i++) { const d = (i - 2) * r * 0.36; for (const s of [-1, 1]) { x.fillRect(cx + d - 9, cy + s * (r + 15) - 5, 18, 10); x.fillRect(cx + s * (r + 15) - 5, cy + d - 9, 10, 18); } } }
function status(x, cx, cy, r, s) { // engine, fuel, and weapons
  x.fillStyle = "#04100c"; x.fillRect(cx - r, cy - r, r * 2, r * 2);
  [["POWER", s.power, 1], ["FUEL", s.fuel, 0.25], ["ENGINE", s.engine, 0.5], ["WINGS", s.wings, 0.5]].forEach(([n, k, low], i) => { const y = cy - r + 24 + i * r * 0.32; words(x, n, cx - r + 12, y + 8, 21, GREEN, "left"); x.strokeStyle = "#3f7a52"; x.lineWidth = 2; x.strokeRect(cx - r * 0.1, y - 9, r, 18); x.fillStyle = low < 1 && k < low ? RED : GREEN; x.fillRect(cx - r * 0.1, y - 9, r * Math.max(0, Math.min(1, k)), 18); });
  s.arms.forEach(([n, k], i) => { const y = cy + r * 0.5 + i * r * 0.24; words(x, n, cx - r + 12, y, 21, "#9fd8ff", "left"); words(x, k, cx + r - 12, y, 25, WHITE, "right"); }); bezel(x, cx, cy, r);
}
function lamps(x, s, y, from, to) { const w = (to - from) / s.lamps.length; s.lamps.forEach(([n, on, color], i) => { x.fillStyle = on ? color : "#1a1e1f"; x.fillRect(from + i * w + 4, y, w - 8, 34); words(x, n, from + i * w + w / 2, y + 25, 21, on ? "#140805" : "#4d5557"); }); }
const DRAW = {
  jet(x, s) { lamps(x, s, 8, 190, 834); radar(x, 170, 220, 122, s); horizon(x, 512, 220, 122, s); words(x, `${s.speed}`, 412, 128, 28, WHITE, "left"); words(x, `${s.height}`, 612, 128, 28, WHITE, "right"); words(x, s.heading, 512, 334, 28, WHITE); bezel(x, 512, 220, 122); status(x, 854, 220, 122, s); },
  heli(x, s) { lamps(x, s, 8, 330, 694); radar(x, 170, 200, 130, s); status(x, 854, 200, 130, s); horizon(x, 512, 170, 92, s, true); dial(x, 420, 318, 60, s.speed, 300, "KM/H", s.speed); dial(x, 604, 318, 60, s.height, 200, "METERS", s.height); },
  old(x, s) { lamps(x, s, 6, 340, 684); dial(x, 130, 130, 98, s.speed, 600, "KM/H", s.speed); dial(x, 894, 130, 98, s.height, 1000, "METERS x100", s.height); horizon(x, 512, 160, 100, s, true); dial(x, 325, 220, 84, s.power * 30, 32, "ENGINE", `${Math.round(s.power * 100)}%`); dial(x, 699, 220, 84, s.fuel * 100, 100, "FUEL", `${Math.round(s.fuel * 100)}%`);
    dial(x, 130, 308, 62, s.engine * 100, 100, "OIL", `${Math.round(s.engine * 100)}%`); compass(x, 512, 322, 50, s); words(x, `${s.arms[0][0]} ${s.arms[0][1]}`, 894, 300, 30, AMBER); if (s.arms[1]) words(x, `${s.arms[1][0]} ${s.arms[1][1]}`, 894, 340, 30, AMBER); },
  bomber(x, s) { lamps(x, s, 6, 340, 684); dial(x, 95, 110, 82, s.speed, 600, "KM/H", s.speed); dial(x, 929, 110, 82, s.height, 1000, "METERS x100", s.height); horizon(x, 512, 150, 92, s, true); dial(x, 285, 120, 82, s.fuel * 100, 100, "FUEL", `${Math.round(s.fuel * 100)}%`); compass(x, 739, 120, 82, s);
    [150, 260, 370, 654, 764, 874].forEach((at, i) => dial(x, at, 300, 48, i % 2 ? s.engine * 100 : s.power * 30, i % 2 ? 100 : 32, i % 2 ? "OIL" : "RPM", "")); words(x, `${s.arms[0][0]} ${s.arms[0][1]}`, 512, 310, 34, AMBER); },
};
function compass(x, cx, cy, r, s) { x.fillStyle = "#07090a"; x.strokeStyle = "#6a7478"; x.lineWidth = 6; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.stroke(); ["N", "E", "S", "W"].forEach((n, i) => { const a = i * Math.PI / 2 - s.turn; words(x, n, cx + Math.sin(a) * r * 0.68, cy - Math.cos(a) * r * 0.68 + r * 0.12, r * 0.36, i ? WHITE : AMBER); }); x.strokeStyle = AMBER; x.lineWidth = 5; x.beginPath(); x.moveTo(cx, cy - r * 0.45); x.lineTo(cx, cy + r * 0.3); x.stroke(); }

// ---------------- The cockpit itself ----------------
function bar(g, a, b, r, material) { const A = new T.Vector3(...a), B = new T.Vector3(...b), m = new T.Mesh(new T.CylinderGeometry(r, r, A.distanceTo(B), 8), material); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); g.add(m); return m; }
function arch(g, z, w, low, high, r, material, lean = 0) { let was = null; for (let i = 0; i <= 28; i++) { const a = Math.PI * i / 28, p = [Math.cos(a) * w, low + Math.sin(a) * (high - low), z - Math.sin(a) * lean]; if (was) bar(g, was, p, r, material); was = p; } }
function switches() { // rows of small switches and buttons for the sides
  const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = 128; c.height = 512; x.fillStyle = "#24292b"; x.fillRect(0, 0, 128, 512); let n = 5; const rand = () => (n = n * 16807 % 2147483647) / 2147483647;
  for (let y = 10; y < 490; y += 62) { x.strokeStyle = "#4c5558"; x.lineWidth = 2; x.strokeRect(6, y, 116, 54); for (let i = 0; i < 4; i++) { const k = rand(); x.fillStyle = k < 0.15 ? "#b03a2e" : k < 0.3 ? "#c9a24a" : "#aab2b4"; if (k < 0.6) x.fillRect(16 + i * 27, y + 14, 12, 20); else { x.beginPath(); x.arc(22 + i * 27, y + 26, 9, 0, 7); x.fill(); } x.fillStyle = "#7d8688"; x.fillRect(13 + i * 27, y + 43, 18, 4); } }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
let buttons;
function hand(g, x, y, z, side) { // a glove around something, and the sleeve that goes back to you
  const m = materials(), f = new T.Group(); f.position.set(x, y, z); g.add(f); const palm = new T.Mesh(new T.SphereGeometry(0.052, 12, 9), m.glove); palm.scale.set(0.85, 1.15, 1); f.add(palm);
  for (let i = 0; i < 4; i++) { const k = new T.Mesh(new T.CapsuleGeometry(0.013, 0.05, 3, 8), m.glove); k.rotation.z = Math.PI / 2; k.position.set(0, 0.038 - i * 0.026, 0.045); f.add(k); } bar(f, [0, -0.02, -0.03], [side * 0.12, -0.2, -0.42], 0.05, m.sleeve); return f;
}
// The cockpit is always drawn in front of everything else, so the body of the plane can't poke through it
const near = r => r.getContext().depthRange(0, 0.1), far = r => r.getContext().depthRange(0, 1);
function build(style) {
  const g = new T.Group(), m = materials(), c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"), map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const wide = { jet: 0.8, heli: 0.84, old: 0.8, bomber: 1.05 }[style], tall = wide * H / W, top = { jet: -0.3, heli: -0.31, old: -0.29, bomber: -0.32 }[style], half = style === "bomber" ? 0.92 : 0.62;
  const screen = new T.Mesh(new T.PlaneGeometry(wide, tall), new T.MeshBasicMaterial({ map, toneMapped: false, color: 0xd8d8d8 })); screen.rotation.set(-0.3, Math.PI, 0, "YXZ"); screen.position.set(0, top - 0.035 - tall / 2, 0.84); g.add(screen);
  // the hood over the instruments, a bit higher in the middle, and what is behind them
  const hood = new T.Shape(); hood.moveTo(-half, -0.05); hood.lineTo(-half, 0); hood.quadraticCurveTo(-half * 0.55, 0.055, 0, 0.055); hood.quadraticCurveTo(half * 0.55, 0.055, half, 0); hood.lineTo(half, -0.05); const cover = new T.Mesh(new T.ExtrudeGeometry(hood, { depth: 0.42, bevelEnabled: false, curveSegments: 12 }), m.pad); cover.position.set(0, top, 0.76); g.add(cover);
  box(g, half * 2, tall + 0.35, 0.06, 0, top - 0.2 - tall / 2, 1.02, m.dash);
  buttons ||= new T.MeshBasicMaterial({ map: switches(), color: 0x9a9a9a });
  for (const s of [-1, 1]) { // the sides, with switches on top
    box(g, 0.2, 0.1, 1.5, s * (half - 0.09), -0.62, 0.2, m.side); const p = new T.Mesh(new T.PlaneGeometry(0.17, 0.95), buttons); p.rotation.set(-Math.PI / 2, 0, Math.PI); p.position.set(s * (half - 0.09), -0.568, 0.32); g.add(p);
    box(g, 0.05, 0.62, 2, s * (half + 0.02), -0.62, 0, m.side); const rail = tube(g, 0.02, 0.02, 2, s * (half + 0.01), -0.31, 0, m.frame); rail.scale.y = 1;
  }
  const stick = new T.Group(), push = new T.Group();
  if (style === "bomber") { // a control wheel, and a second one for the copilot
    const wheel = at => { const w = new T.Group(); w.position.set(at, -0.42, 0.66); const ring = new T.Mesh(new T.TorusGeometry(0.13, 0.016, 8, 24, Math.PI * 1.45), m.black); ring.rotation.z = Math.PI * 0.775; w.add(ring); bar(w, [-0.12, 0, 0], [0.12, 0, 0], 0.013, m.black); return w; };
    const own = wheel(0); stick.position.copy(own.position); own.position.set(0, 0, 0); stick.add(own); hand(stick, 0.13, 0.01, -0.01, 1); hand(stick, -0.13, 0.01, -0.01, -1); bar(g, [0, -0.44, 0.67], [0, -0.75, 0.9], 0.025, m.black);
  } else { // a stick between your knees (at the right on newer jets), and the throttle at the left
    const side = style === "jet" ? -0.36 : 0; stick.position.set(side, -0.86, 0.5); bar(stick, [0, 0, 0], [0, 0.3, 0.02], 0.017, m.black); box(stick, 0.045, 0.1, 0.05, 0, 0.34, 0.02, m.black); box(stick, 0.02, 0.02, 0.02, 0, 0.395, 0.02, m.knob); hand(stick, 0, 0.3, 0.01, -1);
    push.position.set(half - 0.17, -0.5, 0.36); box(push, 0.06, 0.05, 0.1, 0, 0, 0, m.black); bar(push, [0, 0, 0], [0, -0.12, 0], 0.014, m.black); hand(push, 0, 0.015, -0.01, 1); g.add(push);
  }
  g.add(stick); for (const s of [-1, 1]) { const leg = bar(g, [s * 0.13, -0.92, 0], [s * 0.2, -0.76, 0.62], 0.085, m.sleeve); leg.scale.x = 1.1; } // your knees
  // the frame of the canopy
  const F = m.frame;
  if (style === "jet") { arch(g, 0.95, half + 0.01, -0.31, 0.55, 0.013, F, 0.38); arch(g, -0.75, half + 0.01, -0.31, 0.62, 0.03, F); }
  if (style === "old") { // flat, thick glass in front, and bars all along the sliding part
    for (const s of [-1, 1]) { bar(g, [s * 0.24, top + 0.05, 1.1], [s * 0.19, 0.27, 0.72], 0.014, F); bar(g, [s * half, -0.31, 0.62], [s * 0.36, 0.3, 0.5], 0.018, F); bar(g, [s * 0.19, 0.27, 0.72], [s * 0.36, 0.3, 0.5], 0.012, F); bar(g, [s * 0.36, 0.33, 0.5], [s * 0.36, 0.33, -0.8], 0.012, F); bar(g, [s * 0.52, 0.05, 0.56], [s * 0.52, 0.05, -0.8], 0.01, F); }
    bar(g, [-0.19, 0.27, 0.72], [0.19, 0.27, 0.72], 0.014, F); bar(g, [-0.36, 0.33, 0.5], [0.36, 0.33, 0.5], 0.02, F); for (const z of [0, -0.45]) arch(g, z, half - 0.02, -0.31, 0.42, 0.014, F);
    box(g, 0.12, 0.08, 0.1, 0, top + 0.09, 0.82, m.black); // the gunsight
  }
  if (style === "heli") { // big flat windows with thick bars
    for (const s of [-1, 1]) { bar(g, [s * 0.4, top + 0.02, 1.15], [s * 0.36, 0.42, 0.72], 0.022, F); bar(g, [s * half, -0.31, 0.45], [s * 0.52, 0.42, 0.4], 0.022, F); bar(g, [s * 0.36, 0.42, 0.72], [s * 0.52, 0.42, 0.4], 0.02, F); bar(g, [s * 0.52, 0.42, 0.4], [s * 0.52, 0.42, -0.8], 0.026, F); }
    bar(g, [-0.36, 0.42, 0.72], [0.36, 0.42, 0.72], 0.022, F); box(g, 1.06, 0.03, 1.1, 0, 0.45, -0.25, m.side);
  }
  if (style === "bomber") { // a row of windows, a roof, and levers in the middle
    for (const at of [-0.85, -0.3, 0.3, 0.85]) bar(g, [at, top + 0.02, 1.18], [at * 0.9, 0.34, 0.84], 0.022, F); bar(g, [-0.78, 0.34, 0.84], [0.78, 0.34, 0.84], 0.028, F); bar(g, [-0.92, top + 0.02, 1.18], [0.92, top + 0.02, 1.18], 0.02, F); box(g, 1.62, 0.04, 1.5, 0, 0.38, 0.08, m.green);
    for (const s of [-1, 1]) { bar(g, [s * 0.92, -0.31, 0.5], [s * 0.8, 0.36, 0.46], 0.02, F); bar(g, [s * 0.92, -0.31, -0.2], [s * 0.8, 0.36, -0.2], 0.02, F); } for (let i = 0; i < 4; i++) { bar(g, [-0.38 - i * 0.04, -0.66, 0.6], [-0.38 - i * 0.04, -0.5, 0.63], 0.008, m.frame); const k = new T.Mesh(new T.SphereGeometry(0.018, 8, 6), m.knob); k.position.set(-0.38 - i * 0.04, -0.49, 0.63); g.add(k); }
  }
  if (style !== "bomber") { // the tilted glass that the sight shines on
    const w = style === "old" ? 0.13 : 0.24, h = style === "old" ? 0.16 : 0.26, y = top + 0.06 + h / 2, z = 0.88, p = new T.Mesh(new T.PlaneGeometry(w * 2, h), m.glass); p.position.set(0, y, z); p.rotation.x = 0.35; g.add(p);
    if (style !== "heli") for (const s of [-1, 1]) bar(g, [s * w, y - h / 2, z + 0.05], [s * w, y + h / 2, z - 0.05], 0.005, m.rim); if (style === "jet") box(g, 0.34, 0.07, 0.2, 0, top + 0.065, 0.93, m.black);
  }
  g.traverse(o => { o.castShadow = o.receiveShadow = false; if (o.isMesh) { o.onBeforeRender = near; o.onAfterRender = far; } }); return { g, x, map, stick, push, screen, style, next: 0, tilt: { x: 0, z: 0 } };
}

// Keeps the instruments, stick, and throttle in step with the plane
const ready = new Map();
function show(v, w, dt) {
  const style = styleOf(v), c = ready.get(style) || ready.set(style, build(style)).get(style);
  const i = v.player.input, sp = v.spec, bank = Math.atan2(v.X.y, v.Y.y), dir = i.aimDir || v.Z, side = dir.x * v.X.x + dir.y * v.X.y + dir.z * v.X.z, up = dir.x * v.Y.x + dir.y * v.Y.y + dir.z * v.Y.z, k = Math.min(1, 8 * dt), lim = n => Math.max(-0.28, Math.min(0.28, n));
  c.tilt.z += (lim(side * 0.9 - (i.steer || 0) * 0.2) - c.tilt.z) * k; c.tilt.x += (lim(-up * 0.9) - c.tilt.x) * k;
  if (style === "bomber") c.stick.rotation.set(c.tilt.x * 0.4, 0, -c.tilt.z * 2.4); else c.stick.rotation.set(c.tilt.x, 0, -c.tilt.z); c.push.position.z = 0.24 + 0.18 * (v.throttle || 0);
  c.next -= dt; if (c.next > 0 && c.of === v.id) return c.g; c.next = 0.08; c.of = v.id;
  const flat = Math.hypot(v.Z.x, v.Z.z) || 1, fx = v.Z.x / flat, fz = v.Z.z / flat, blips = [];
  for (const o of w.vehicles) if (o !== v && o.kind === "plane" && !o.dead) { const x = o.x - v.x, z = o.z - v.z; if (Math.hypot(x, z) < 700 && (o.team === v.team || Sim.onRadar(v, o))) blips.push({ x: -(x * fz - z * fx), z: x * fx + z * fz, foe: o.team !== v.team }); }
  const high = Math.max(0, v.y - 1.6 - Sim.floor(w, v.x, v.z)), turn = (Math.atan2(-v.Z.x, v.Z.z) + Math.PI * 2) % (Math.PI * 2), chased = w.missiles.some(m => m.target === v), blink = performance.now() % 500 < 300;
  c.x.fillStyle = "#1d2224"; c.x.fillRect(0, 0, W, H);
  DRAW[style](c.x, { bank, pitch: Math.asin(Math.max(-1, Math.min(1, v.Z.y))), speed: Math.round(v.speed * 3.6), height: Math.round(high), heading: String(Math.round(turn * 180 / Math.PI) % 360).padStart(3, "0"), turn, power: v.throttle || 0, fuel: (v.fuel ?? 100) / 100, engine: v.parts.engine / 100, wings: v.parts.wings / 100, blips,
    arms: sp.bombs ? [["BOMBS", v.bombs]] : [["GUN", v.ammo], ["MISSILES", v.missiles]],
    lamps: [["FIRE", v.fire && blink, RED], ["ENGINE", v.broken.engine || v.parts.engine < 50, AMBER], ["MISSILE", chased && blink, RED], ["GEAR", v.ground || high < 14, GREEN], ["LOW", !v.ground && v.vy < -5 && high / -v.vy < 3 && blink, AMBER]] });
  c.map.needsUpdate = true; return c.g;
}

// The rim of a tank's hatch around you, with its small windows and the open lid behind
function hatch() {
  const g = new T.Group(), m = materials(), steel = std(0x3b403c, 0.75, 0.35), ring = new T.Mesh(new T.TorusGeometry(0.36, 0.035, 10, 36), steel); ring.rotation.x = Math.PI / 2; g.add(ring);
  const wall = new T.Mesh(new T.CylinderGeometry(0.37, 0.41, 0.13, 36, 1, true), steel); wall.material.side = T.DoubleSide; wall.position.y = -0.07; g.add(wall);
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.52, b = new T.Group(); b.rotation.y = a; g.add(b); box(b, 0.15, 0.075, 0.09, 0, -0.03, 0.43, steel); box(b, 0.11, 0.035, 0.012, 0, -0.025, 0.478, m.black); }
  const lid = new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 0.05, 32), steel); lid.position.set(0, 0.25, -0.5); lid.rotation.x = 1.25; g.add(lid);
  g.traverse(o => { o.castShadow = false; o.receiveShadow = true; }); return g;
}
return { show, hatch, styleOf };
};
