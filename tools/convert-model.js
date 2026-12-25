"use strict";
// Turns a tank or plane GLB into a small script, because browsers can't load .glb files when the game is opened by double-clicking.
// Run from the game folder: node tools/convert-model.js
const fs = require("fs"), path = require("path"), T = require("../lib/three.min.js");
const MODELS = {
  sherman: {
    file: "assets/models/light/vehicles/tank-sherman-style.glb",
    from: "https://poly.pizza/m/cW3zvvkMOM by Quaternius, CC0 1.0",
    size: [3.75, 0.479, 6.7], // how wide the hull is (m), how much to scale the height, how long the hull is (m). round: below this height in the model, keep the wheels round, and stretch the hull above them more
    turret: "Tank_Turret", gun: "Tank_Gun", pivot: [0, 2.5, 0], reach: 5, // reach: how far the gun sticks out from the middle of the turret (m)
    paint: { Main: "body", Main_Dark: "body", Main_Details: "track", Wheels: "rubber" }, // which game material each part gets (guns are always steel)
  },
  t90: {
    file: "assets/models/light/vehicles/tank-modern-green.glb", from: "https://poly.pizza/m/jWS1CLA0RO by Quaternius, CC0 1.0",
    size: [3.75, 0.6, 6.7], round: 2.65, turret: "Tank_Turret", gun: "Tank_Gun", pivot: [0, 2.5, 0], reach: 5, paint: { Main: "body", Main_Dark: "body", Main_Light: "body", Main_Details: "track", Wheels: "rubber" },
  },
  leopard2: {
    file: "assets/models/light/vehicles/tank-modern-tan.glb", from: "https://poly.pizza/m/FA5daiyZQq by Quaternius, CC0 1.0",
    size: [3.75, 0.6, 6.7], round: 2.65, turret: "Tank_Turret", gun: "Tank_Gun", pivot: [0, 2.5, 0], reach: 5, paint: { Main: "body", Main_Dark: "body", Main_Light: "body", Main_Details: "track", Wheels: "rubber" },
  },
  // forward: which way the model points. split: sorts loose pieces into hull, turret, and gun (or null to leave one out), from the lowest and highest corner of each.
  // These get the game's own rolling tracks. base: the height in the model that touches the ground. deck: the height of the hull's roof, where the turret sits.
  k1: {
    file: "assets/models/light/vehicles/tank-abrams-style.glb", from: "\"Tank\" https://poly.pizza/m/7GG1xDtc8l by Zsky, CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/), changed: resized, recolored, and split into parts",
    forward: "z", size: [3.75, 2.2, 6.7], base: -0.535, deck: 0.25, turret: "turret", gun: "gun", pivot: [0, 2.5, 0], reach: 5,
    split: (lo, hi, paint) => /^(Gray|DarkBlue)/.test(paint) || (/^(Black|DarkGreen)/.test(paint) && hi.y < 0.1) ? null : hi.z > 2 ? "gun" : lo.y > 0.19 && hi.y > 0.6 ? "turret" : "hull",
    paint: { Green_SuperTank: "body", DarkGreen_SuperTank: "body", Yellow_SuperTank: "body", Black_SuperTank: "steel", Orange_SuperTank: "glass" },
  },
  t34: {
    file: "assets/models/light/vehicles/tank-t34-85.glb", from: "\"T-34/85\" https://opengameart.org/content/t-3485 by Lotnik, CC0 1.0 (from a Blender file, with tools/blend-to-glb.py)",
    forward: "z", size: [3.75, 3.77, 6.7], base: 0.27, turret: "turret", gun: "gun", pivot: [0, 2.5, 0], reach: 5,
    split: (lo, hi, paint) => /^(Circle\.016|Circle\.019|Cube\.015|Cube\.016)$/.test(paint) ? null : paint === "Circle" ? "gun" : lo.y > 0.735 ? "turret" : "hull", // left out: its one wheel and its plain tracks
    paint: { "Circle.015": "steel", "Circle.017": "steel", other: "body" }, // exhaust pipes
  },
  // plane: the whole model is one piece, and is only made this much bigger
  fighter: {
    file: "assets/models/light/vehicles/jet-stealth-grey.glb", from: "\"Jet\" https://poly.pizza/m/6fyLMORhgGK by jeremy, CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/), changed: resized and recolored",
    plane: 1.07, paint: { "455A64": "body", "78909C": "body", "80DEEA": "glass", "1A1A1A": "steel" },
    drop: v => Math.abs(v.x) > 1.94 && Math.abs(v.x) < 3.46 && v.y < 0.07, // its own missiles, because the game adds ones that disappear when fired
  },
  // These come from tools/make-planes.py, already the right size
  typhoon: { file: "assets/models/light/vehicles/jet-typhoon.glb", from: "made for this game with tools/make-planes.py", plane: 1, paint: { body: "body", glass: "glass", steel: "steel", track: "track", mark: "mark" } },
  mig29: { file: "assets/models/light/vehicles/jet-mig29.glb", from: "made for this game with tools/make-planes.py", plane: 1, paint: { body: "body", glass: "glass", steel: "steel", track: "track", mark: "mark" } },
  // skin: a picture with the colors it came with, for "Original" in the paint shop
  rafale: { file: "assets/models/light/vehicles/jet-rafale.glb", skin: "assets/models/light/vehicles/jet-rafale.png", from: "\"Low poly Dassault Rafale\" https://sketchfab.com/3d-models/low-poly-dassault-rafale-1a4be5c0ebaa4e99b1ba2d7ea213818b by SIpriv, CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/), changed with tools/make-planes.py: resized, recolored, and some parts removed", plane: 1, paint: { body: "body", glass: "glass", steel: "steel", track: "track", mark: "mark", decal: "decal" } },
  b17: { file: "assets/models/light/vehicles/bomber-b17.glb", from: "https://mint.gg/free-3d-models/vintage-four-engine-bomber, CC0 1.0, slimmed down with tools/make-planes.py", plane: 1, paint: { body: "body", glass: "glass", steel: "steel", track: "track", mark: "mark" } },
};
const UNIT = 5000; // positions are saved as whole numbers, this many to a meter
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, KIND = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

function readParts(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const get = i => {
    const a = j.accessors[i], w = j.bufferViews[a.bufferView], K = KIND[a.componentType], s = SIZE[a.type], at = (w.byteOffset || 0) + (a.byteOffset || 0), step = w.byteStride || s * K.BYTES_PER_ELEMENT, out = [];
    for (let k = 0; k < a.count; k++) { const from = bin.byteOffset + at + k * step; out.push(...new K(bin.buffer.slice(from, from + s * K.BYTES_PER_ELEMENT))); }
    return out;
  };
  const world = [], local = d => d.matrix ? new T.Matrix4().fromArray(d.matrix) : new T.Matrix4().compose(new T.Vector3(...d.translation || [0, 0, 0]), new T.Quaternion(...d.rotation || [0, 0, 0, 1]), new T.Vector3(...d.scale || [1, 1, 1]));
  const walk = (i, up) => { world[i] = up.clone().multiply(local(j.nodes[i])); (j.nodes[i].children || []).forEach(c => walk(c, world[i])); };
  j.scenes[j.scene || 0].nodes.forEach(i => walk(i, new T.Matrix4()));
  const parts = [];
  j.nodes.forEach((d, i) => {
    if (d.mesh === undefined) return;
    const skin = d.skin === undefined ? null : j.skins[d.skin], back = skin && get(skin.inverseBindMatrices);
    const bones = skin && skin.joints.map((k, n) => world[k].clone().multiply(new T.Matrix4().fromArray(back, n * 16)));
    for (const p of j.meshes[d.mesh].primitives) {
      const pos = get(p.attributes.POSITION), nor = get(p.attributes.NORMAL), uv = p.attributes.TEXCOORD_0 === undefined ? null : get(p.attributes.TEXCOORD_0), U = [], bone = skin && get(p.attributes.JOINTS_0), pull = skin && get(p.attributes.WEIGHTS_0), P = [], N = [];
      for (const v of get(p.indices)) {
        let m = world[i];
        if (skin) { m = new T.Matrix4().set(...Array(16).fill(0)); for (let k = 0; k < 4; k++) for (let e = 0; e < 16; e++) m.elements[e] += pull[v * 4 + k] * bones[bone[v * 4 + k]].elements[e]; }
        if (uv) U.push(uv[v * 2], uv[v * 2 + 1]);
        P.push(new T.Vector3().fromArray(pos, v * 3).applyMatrix4(m)); N.push(new T.Vector3().fromArray(nor, v * 3).applyMatrix3(new T.Matrix3().getNormalMatrix(m)).normalize());
      }
      parts.push({ node: d.name, at: new T.Vector3().setFromMatrixPosition(world[i]), paint: j.materials[p.material].name, P, N, U });
    }
  });
  return parts;
}

// Sorts the pieces of a one-piece model into parts
function splitParts(parts, split) {
  const out = [];
  for (const { paint, P, N } of parts) {
    const up = P.map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map(), boxes = new Map(), made = {};
    P.forEach((v, i) => { const k = v.toArray().map(x => Math.round(x * 2000)).join(); if (seen.has(k)) up[top(i)] = top(seen.get(k)); else seen.set(k, i); if (i % 3) up[top(i)] = top(i - 1); });
    P.forEach((v, i) => { const k = top(i); if (!boxes.has(k)) boxes.set(k, new T.Box3()); boxes.get(k).expandByPoint(v); });
    P.forEach((v, i) => { const b = boxes.get(top(i)), node = b.node === undefined ? b.node = split(b.min, b.max, paint) : b.node; if (!node) return; const p = made[node] ||= { node, paint, at: new T.Vector3(), P: [], N: [] }; p.P.push(v); p.N.push(N[i]); });
    out.push(...Object.values(made));
  }
  const b = new T.Box3(); for (const p of out) if (p.node === "turret") p.P.forEach(v => b.expandByPoint(v));
  for (const p of out) b.getCenter(p.at); return out;
}
const TURN = { "-x": v => v.set(v.z, v.y, -v.x), x: v => v.set(-v.z, v.y, v.x), z: v => v, "-z": v => v.set(-v.x, v.y, -v.z) }; // the game's vehicles point along +z

for (const [id, t] of Object.entries(MODELS)) {
  let parts = readParts(path.join(__dirname, "..", t.file)); if (t.split) parts = splitParts(parts, t.split);
  const face = TURN[t.forward || (t.plane ? "z" : "-x")]; for (const p of parts) for (const v of new Set([...p.P, ...p.N, p.at])) face(v);
  const hull = new T.Box3(); for (const p of parts) if (p.node !== t.turret && p.node !== t.gun) p.P.forEach(v => hull.expandByPoint(v));
  const ground = t.base ?? hull.min.y, long = hull.getSize(new T.Vector3()), mid = hull.getCenter(new T.Vector3()), scale = t.plane ? new T.Vector3().setScalar(t.plane) : new T.Vector3(t.size[0] / long.x, t.size[1], t.size[2] / long.z), pivot = new T.Vector3(...t.pivot || [0, 0, 0]), out = { hull: {}, turret: {}, gun: {} }, seen = {};
  const gun = new T.Box3(); for (const p of parts) if (p.node === t.gun) p.P.forEach(v => gun.expandByPoint(v));
  const turn = t.plane ? 0 : parts.find(p => p.node === t.turret).at.z, lift = t.plane ? 0 : pivot.y - ((gun.min.y + gun.max.y) / 2 - ground) * scale.y; // the turret turns around its own middle
  const under = Math.min(...parts.filter(p => p.node === t.turret).flatMap(p => p.P.map(v => v.y))) - (gun.min.y + gun.max.y) / 2; // how far the turret reaches below the gun
  for (const p of parts) {
    const where = p.node === t.gun ? "gun" : p.node === t.turret ? "turret" : "hull", kind = where === "gun" ? "steel" : t.paint[p.paint] || t.paint.other; if (!kind) throw Error("No material for " + p.paint);
    const to = out[where][kind] ||= { p: [], n: [], u: [] }, box = seen[where] ||= new T.Box3();
    const top = hull.max.y - hull.min.y, tall = y => y < t.round ? y * scale.z : t.round * scale.z + (y - t.round) * (top * scale.y - t.round * scale.z) / (top - t.round);
    const placed = p.P.map(v => {
      const a = v.clone(); if (!t.plane) { a.x -= mid.x; a.y -= ground; a.z -= where === "hull" ? mid.z : turn; } const y = a.y; a.multiply(scale); if (t.round && where === "hull") a.y = tall(y);
      if (where !== "hull") { a.sub(pivot); a.y += lift; }
      if (t.deck !== undefined) { // set the turret down on the hull, by stretching the part below the gun
        const seat = (t.deck - ground) * scale.y - pivot.y - 0.03, low = under * scale.y; if (where === "turret" && a.y < 0) a.y *= seat / low; if (where === "hull") a.y = Math.max(0.3, a.y);
      }
      if (where === "gun") { const end = (gun.max.z - turn) * scale.z; if (a.z > 1) a.z += t.reach - end; }
      return a;
    });
    placed.forEach((a, i) => {
      const first = i - i % 3; if (t.drop && [0, 1, 2].every(k => t.drop(placed[first + k]))) return;
      box.expandByPoint(a); if (t.skin) to.u.push(...p.U.slice(i * 2, i * 2 + 2).map(x => Math.round(Math.min(1, Math.max(0, x)) * 65535))); to.p.push(...a.toArray().map(x => Math.round(x * UNIT))); to.n.push(...p.N[i].clone().divide(scale).normalize().toArray().map(x => Math.round(x * 127)));
    });
  }
  let tris = 0; const data = {};
  for (const [where, kinds] of Object.entries(out)) { data[where] = {}; for (const [kind, g] of Object.entries(kinds)) { tris += g.p.length / 9; data[where][kind] = [Buffer.from(Int16Array.from(g.p).buffer).toString("base64"), Buffer.from(Int8Array.from(g.n).buffer).toString("base64"), ...(t.skin ? [Buffer.from(Uint16Array.from(g.u).buffer).toString("base64")] : [])]; } }
  const file = path.join(__dirname, "../js/models", id + ".js");
  fs.writeFileSync(file, `"use strict";\n// Made by tools/convert-model.js, so don't edit it by hand. Model: ${t.from}\n(globalThis.MODELS ||= {}).${id} = ${JSON.stringify({ unit: UNIT, ...(t.skin ? { skin: "data:image/png;base64," + fs.readFileSync(path.join(__dirname, "..", t.skin)).toString("base64") } : {}), ...data })};\n`);
  console.log(id, tris, "triangles", (fs.statSync(file).size / 1024 | 0) + " KB", "model size", long.toArray().map(x => +x.toFixed(2)), "scale", scale.toArray().map(x => +x.toFixed(3)));
  for (const [k, b] of Object.entries(seen)) console.log(" ", k, b.min.toArray().map(x => +x.toFixed(2)), b.max.toArray().map(x => +x.toFixed(2)));
}
