"use strict";
// Turns a tank or plane GLB into a small script, because browsers can't load .glb files when the game is opened by double-clicking.
// Run from the game folder: node tools/convert-model.js
const fs = require("fs"), path = require("path"), T = require("../lib/three.min.js");
const LIGHT = "assets/models/light/vehicles/", SKETCHFAB = (name, page, by, changes = "resized, recolored, and some parts removed") => `"${name}" https://sketchfab.com/3d-models/${page} by ${by}, CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/), changed: ${changes}`;
const MODELS = {
  // made: comes from tools/make-planes.py in parts that are already the right size. skin: a picture with the colors it came with, for "Original" in the paint shop
  sherman: { file: LIGHT + "tank-sherman-own.glb", skin: LIGHT + "tank-sherman-own.jpg", made: true, from: SKETCHFAB("M4 sherman tank (low poly)", "m4-sherman-tank-low-poly-b6077e73ab0049e9aa2e14696c5e6784", "idk63230") },
  t90: { file: LIGHT + "tank-t90.glb", skin: LIGHT + "tank-t90.jpg", made: true, from: SKETCHFAB("T90 (low poly)", "t90-low-poly-408ef69bd74042c08d4d1923ff57ad75", "lm9241221") },
  abrams: { file: LIGHT + "tank-abrams.glb", skin: LIGHT + "tank-abrams.jpg", made: true, from: SKETCHFAB("Low Poly Abrams Free Model", "low-poly-abrams-free-model-ee925340fd0249bfac6f766c7eb81abd", "Lasha-Georgy Bajadze", "resized and rigged for animation") },
  battleship: { file: LIGHT + "ship-dunkerque.glb", skin: LIGHT + "ship-dunkerque.jpg", made: true, unit: 500, from: SKETCHFAB("Dunkerque Fast Battleship", "dunkerque-fast-battleship-aa5630f12ffc493bbb6fe29024b30e06", "adrielcz") },
  leopard2: { file: LIGHT + "tank-leopard2a4.glb", skin: LIGHT + "tank-leopard2a4.jpg", made: true, unit: 5000, from: '"Leopard 2A4" https://sketchfab.com/3d-models/leopard-2a4-480ecd56a6cd4bf5a57f7c50dfec7b6b by 42manako, CC BY-NC 4.0 (https://creativecommons.org/licenses/by-nc/4.0/), changed: resized, repainted, rigged for movement and stripped of interior parts' },
  // forward: which way the model points. split: sorts loose pieces into hull, turret, and gun (or null to leave one out), from the lowest and highest corner of each.
  // These get the game's own rolling tracks. base: the height in the model that touches the ground. deck: the height of the hull's roof, where the turret sits.
  k1: { file: LIGHT + "tank-k1.glb", skin: LIGHT + "tank-k1.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  t34: {
    file: "assets/models/light/vehicles/tank-t34-85.glb", from: "\"T-34/85\" https://opengameart.org/content/t-3485 by Lotnik, CC0 1.0 (from a Blender file, with tools/blend-to-glb.py)",
    forward: "z", size: [3.75, 3.77, 6.7], base: 0.27, turret: "turret", gun: "gun", pivot: [0, 2.5, 0], reach: 5,
    split: (lo, hi, paint) => /^(Circle\.016|Circle\.019|Cube\.015|Cube\.016)$/.test(paint) ? null : paint === "Circle" ? "gun" : lo.y > 0.735 ? "turret" : "hull", // left out: its one wheel and its plain tracks
    paint: { "Circle.015": "steel", "Circle.017": "steel", other: "body" }, // exhaust pipes
  },
  // plane: the whole model is one piece, and is only made this much bigger
  // These come from tools/make-planes.py, already the right size
  typhoon: { file: LIGHT + "jet-typhoon-own.glb", skin: LIGHT + "jet-typhoon-own.jpg", made: true, from: SKETCHFAB("Lowpoly Eurofighter Typhoon F2", "lowpoly-eurofighter-typhoon-f2-e870911a25f84f67a65201ae5de9cea1", "SIpriv") },
  f35: { file: LIGHT + "jet-f35.glb", skin: LIGHT + "jet-f35.png", made: true, from: SKETCHFAB("Low poly F-35 Lightning II", "low-poly-f-35-lightning-ii-561b5c56fbf94636a465f998e9af1224", "SIpriv") },
  f2: { file: LIGHT + "jet-f2.glb", skin: LIGHT + "jet-f2.png", made: true, from: SKETCHFAB("Low-poly mitsubishi F2", "low-poly-mitsubishi-f2-647399ebed4e48f8846356ed09be31c5", "SiTitan") },
  fa50: { file: LIGHT + "jet-fa50.glb", skin: LIGHT + "jet-fa50.jpg", made: true, from: SKETCHFAB("T 50 Golden Eagle", "t-50-golden-eagle-b74aaaa205b540ec9a28e66ab8616d4a", "sakigakefuruzawa") },
  a10: { file: LIGHT + "jet-a10.glb", skin: LIGHT + "jet-a10.jpg", made: true, from: SKETCHFAB("A-10 Thunderbolt II", "a-10-thunderbolt-ii-77279c96a905437e8e8163c83cfbd2aa", "Pan_Ar4ik") },
  su57: { file: LIGHT + "jet-su57.glb", skin: LIGHT + "jet-su57.png", made: true, from: SKETCHFAB("Low poly SU-57", "low-poly-su-57-b9031bc2e94947b18812ce0eca6b8345", "SIpriv") },
  f15j: { file: LIGHT + "jet-f15.glb", skin: LIGHT + "jet-f15.jpg", made: true, from: SKETCHFAB("McDonnell Douglas F-15 Eagle", "mcdonnell-douglas-f-15-eagle-5ff2d6beb2124266848ea957197ab107", "PolyDucky") },
  h6: { file: LIGHT + "bomber-h6.glb", skin: LIGHT + "bomber-h6.jpg", made: true, from: SKETCHFAB("Xian H-6 Strategic Bomber", "xian-h-6-strategic-bomber-07b448a2e9924f48a5fc1c91529f2280", "Muhamad Mirza Arrafi") },
  challenger2: { file: LIGHT + "tank-challenger2.glb", skin: LIGHT + "tank-challenger2.png", made: true, from: SKETCHFAB("Challenger 2 (low-poly)", "challenger-2-low-poly-34dc550c4e024649bdf96b8a6a8f4810", "ScurvyWoof") },
  hellcat: { file: LIGHT + "tank-hellcat.glb", skin: LIGHT + "tank-hellcat.png", made: true, from: SKETCHFAB("Low Poly M18 Hellcat", "low-poly-m18-hellcat-a5c663f8130d4eb094a043ad50497d1e", "SIpriv") },
  type90: { file: LIGHT + "tank-type90.glb", skin: LIGHT + "tank-type90.jpg", made: true, from: SKETCHFAB("Low Poly Type-90 Kyū-maru", "low-poly-type-90-kyu-maru-5cb92778364e4a4296a9ae4af17aa84a", "PolyDucky") },
  su100: { file: LIGHT + "tank-su100.glb", skin: LIGHT + "tank-su100.jpg", made: true, unit: 2000, from: SKETCHFAB("SU-100", "su-100-29fd624d0cfe42779dc4a0a5880ea905", "XxRxX") },
  type99: { file: LIGHT + "tank-type99.glb", skin: LIGHT + "tank-type99.jpg", made: true, from: SKETCHFAB("Type 99 MBT", "type-99-mbt-7075c92c5ef1408497f1530703ff2942", "philano") },
  k2: { file: LIGHT + "tank-k2.glb", skin: LIGHT + "tank-k2.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  type96: { file: LIGHT + "tank-type96.glb", skin: LIGHT + "tank-type96.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  challenger1: { file: LIGHT + "tank-challenger1.glb", skin: LIGHT + "tank-challenger1.jpg", made: true, unit: 5000, from: SKETCHFAB("Challenger 1 Main Battle Tank", "challenger-1-main-battle-tank-a2270041fd6348a1a394d562e62ae9da", "Muhamad Mirza Arrafi") },
  amx30: { file: LIGHT + "tank-amx30.glb", skin: LIGHT + "tank-amx30.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  tiger: { file: LIGHT + "tank-tiger-i.glb", skin: LIGHT + "tank-tiger-i.jpg", made: true, unit: 5000, from: SKETCHFAB("Tiger I", "tiger-i-de3a27a251404a39a7f7ff62c3c11742", "JUST GAME") }, // to go back to the one made for this game: tank-tiger.glb and tank-tiger.jpg
  is2: { file: LIGHT + "tank-is2.glb", skin: LIGHT + "tank-is2.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  challenger3: { file: LIGHT + "tank-challenger3-low.glb", skin: LIGHT + "tank-challenger3-low.jpg", made: true, unit: 5000, from: SKETCHFAB("Challenger 3 MBT – British Army (WARNO mod)", "challenger-3-mbt-british-army-warno-mod-bcd3676f9e874df4b6aeae85d564db23", "rran81").replace("CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/)", "Sketchfab Free Standard (https://sketchfab.com/licenses)") }, // to go back to the one made for this game: tank-challenger3.glb and tank-challenger3.jpg
  achilles: { file: LIGHT + "tank-achilles.glb", skin: LIGHT + "tank-achilles.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  type89: { file: LIGHT + "tank-type89.glb", skin: LIGHT + "tank-type89.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  amx10: { file: LIGHT + "tank-amx10.glb", skin: LIGHT + "tank-amx10.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  asu85: { file: LIGHT + "tank-asu85.glb", skin: LIGHT + "tank-asu85.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  m56: { file: LIGHT + "tank-m56.glb", skin: LIGHT + "tank-m56.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  jagdpanther: { file: LIGHT + "tank-jagdpanther.glb", skin: LIGHT + "tank-jagdpanther.jpg", made: true, unit: 4000, from: "made for this game with tools/make-planes.py" },
  apache: { file: LIGHT + "heli-apache.glb", skin: LIGHT + "heli-apache.jpg", made: true, unit: 4500, from: "made for this game with tools/make-planes.py" },
  viper: { file: LIGHT + "heli-viper.glb", skin: LIGHT + "heli-viper.jpg", made: true, unit: 4500, from: "made for this game with tools/make-planes.py" },
  havoc: { file: LIGHT + "heli-havoc.glb", skin: LIGHT + "heli-havoc.jpg", made: true, unit: 4500, from: "made for this game with tools/make-planes.py" },
  alligator: { file: LIGHT + "heli-alligator.glb", skin: LIGHT + "heli-alligator.jpg", made: true, unit: 4500, from: "made for this game with tools/make-planes.py" },
  ectiger: { file: LIGHT + "heli-ectiger.glb", skin: LIGHT + "heli-ectiger.jpg", made: true, unit: 4500, from: "made for this game with tools/make-planes.py" },
  z10: { file: LIGHT + "heli-z10.glb", skin: LIGHT + "heli-z10.jpg", made: true, unit: 4500, from: "made for this game with tools/make-planes.py" },
  z19: { file: LIGHT + "heli-z19.glb", skin: LIGHT + "heli-z19.jpg", made: true, unit: 4500, from: "made for this game with tools/make-planes.py" },
  kf21: { file: LIGHT + "jet-kf21.glb", skin: LIGHT + "jet-kf21.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  zero: { file: LIGHT + "jet-zero.glb", skin: LIGHT + "jet-zero.jpg", made: true, unit: 5000, from: SKETCHFAB("Mitsubishi Zero", "mitsubishi-zero-a91b661d3bd1416480492787a5597514", "Blue3D") },
  j35: { file: LIGHT + "jet-j35.glb", skin: LIGHT + "jet-j35.jpg", made: true, unit: 5000, from: SKETCHFAB("Shenyang J31 \"Gyrfalcon\"", "shenyang-j31-gyrfalcon-23dbff530e21491299ac67bbab42b553", "andertan") },
  kf16: { file: LIGHT + "jet-kf16.glb", skin: LIGHT + "jet-kf16.jpg", made: true, unit: 5000, from: SKETCHFAB("Lockheed Martin F-16e/f \"Fighting Falcon\"", "lockheed-martin-f-16ef-fighting-falcon-d54c72e055a647ad9173e01548e50db3", "andertan") },
  alphajet: { file: LIGHT + "jet-alphajet.glb", skin: LIGHT + "jet-alphajet.jpg", made: true, unit: 5000, from: SKETCHFAB("Alpha-jet", "alpha-jet-e626b052fbb44694878a435f4e440d6b", "perceval-66") },
  j10: { file: LIGHT + "jet-j10.glb", skin: LIGHT + "jet-j10.png", made: true, unit: 5000, from: SKETCHFAB("Chengdu J10 \"Vigorous Dragon\"", "chengdu-j10-vigorous-dragon-3a1a1863e9ba44e88d35da0d5f23caeb", "andertan") },
  leo451: { file: LIGHT + "bomber-leo451.glb", skin: LIGHT + "bomber-leo451.jpg", made: true, unit: 5000, from: SKETCHFAB("Lioré et Olivier LeO 451", "liore-et-olivier-leo-451-e9189fa42df8428085b37ba5d19a1aef", "RedC130") },
  haneul: { file: LIGHT + "bomber-haneul.glb", skin: LIGHT + "bomber-haneul.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  me262: { file: LIGHT + "jet-me262.glb", skin: LIGHT + "jet-me262.jpg", made: true, unit: 4000, from: SKETCHFAB("Me262", "me262-8bb0a00e65b741fe83aefe12cfe733f3", "manilov.ap") },
  tornado: { file: LIGHT + "jet-tornado.glb", skin: LIGHT + "jet-tornado.jpg", made: true, unit: 4000, from: SKETCHFAB("Tornado", "tornado-9fd925dabddc4c1998b7c3df5ac47bf8", "manilov.ap") },
  mirage2000: { file: LIGHT + "jet-mirage2000.glb", skin: LIGHT + "jet-mirage2000.jpg", made: true, unit: 4000, from: SKETCHFAB("Mirage2000", "mirage2000-3efefc5b6230418eb5d39a4afcb95657", "manilov.ap") },
  j20: { file: LIGHT + "jet-j20.glb", skin: LIGHT + "jet-j20.jpg", made: true, unit: 4000, from: SKETCHFAB("J-20 Stealth Fighter Aircraft", "j-20-stealth-fighter-aircraft-74e1222399f94dc28416fd02edd98938", "Void") },
  harrier: { file: LIGHT + "jet-harrier.glb", skin: LIGHT + "jet-harrier.png", made: true, unit: 4000, from: SKETCHFAB("Low poly AV-8B Harrier II", "low-poly-av-8b-harrier-ii-de581a7b541c4ae29e73557e054d4b68", "SIpriv") },
  g4m: { file: LIGHT + "bomber-g4m.glb", skin: LIGHT + "bomber-g4m.png", made: true, unit: 4000, from: SKETCHFAB("Mitsubishi G4M", "mitsubishi-g4m-f326a41bfa5f4a34a471e95c663c2368", "Jec") },
  lancaster: { file: LIGHT + "bomber-lancaster.glb", skin: LIGHT + "bomber-lancaster.jpg", made: true, unit: 4000, from: SKETCHFAB("Avro Lancaster 12", "avro-lancaster-12-01eda7cee75541999960894331df6851", "mudroljub") },
  he111: { file: LIGHT + "bomber-he111.glb", skin: LIGHT + "bomber-he111.jpg", made: true, unit: 4000, from: SKETCHFAB("Heinkel-He-111", "heinkel-he-111-a173584ff087441098322ce242b7e9a1", "helijah") },
  tu95: { file: LIGHT + "bomber-tu95.glb", skin: LIGHT + "bomber-tu95.jpg", made: true, unit: 4000, from: SKETCHFAB("Tupolev Tu-95 \"Bear\"", "tupolev-tu-95-bear-c0f87ce4c461451a96e9d0a0990831b3", "helijah") },
  destroyer: { file: LIGHT + "ship-fletcher.glb", skin: LIGHT + "ship-fletcher.png", made: true, unit: 500, from: SKETCHFAB("Fletcher", "fletcher-5cddc3309139413e8c08462c8741b884", "JZHU") },
  panzer: { file: LIGHT + "tank-panzer.glb", skin: LIGHT + "tank-panzer.jpg", made: true, from: SKETCHFAB("Panzer IV Medium Tank - Toshueyi", "panzer-iv-medium-tank-toshueyi-14c74d148326448c8edb5fee81be3894", "Joanthan To") },
  leclerc: { file: LIGHT + "tank-leclerc.glb", skin: LIGHT + "tank-leclerc.jpg", made: true, from: SKETCHFAB("AMX-56 Low Poly", "amx-56-low-poly-ee60c5f42e0847d79143b38f5faced57", "Waroxed") },
  type10: { file: LIGHT + "tank-type10.glb", skin: LIGHT + "tank-type10.jpg", made: true, from: SKETCHFAB("Low poly Type 10", "low-poly-type-10-8cad53399940429488b582ed4bc62a99", "SIpriv") },
  mig29: { file: LIGHT + "jet-mig29-own.glb", skin: LIGHT + "jet-mig29-own.png", made: true, from: SKETCHFAB("Low poly Mig 29", "low-poly-mig-29-c0f08d656dae4214b82b8647614f3ec4", "SIpriv") },
  // skin: a picture with the colors it came with, for "Original" in the paint shop
  rafale: { file: "assets/models/light/vehicles/jet-rafale.glb", skin: "assets/models/light/vehicles/jet-rafale.png", from: "\"Low poly Dassault Rafale\" https://sketchfab.com/3d-models/low-poly-dassault-rafale-1a4be5c0ebaa4e99b1ba2d7ea213818b by SIpriv, CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/), changed with tools/make-planes.py: resized, recolored, and some parts removed", plane: 1, paint: { body: "body", glass: "glass", steel: "steel", track: "track", mark: "mark", decal: "decal" } },
  // The downloaded F-22 is still here: change f22 back to file jet-f22.glb and skin jet-f22.png to use it. It is "Low poly F22 Raptor" by SIpriv, CC BY 4.0, https://sketchfab.com/3d-models/low-poly-f22-raptor-6a6014b7c88745fb94e7dfa1c015cc55
  f22: { file: LIGHT + "jet-f22-own.glb", skin: LIGHT + "jet-f22-own.jpg", made: true, unit: 5000, from: "made for this game with tools/make-planes.py" },
  b17: { file: "assets/models/light/vehicles/bomber-b17.glb", from: "https://mint.gg/free-3d-models/vintage-four-engine-bomber, CC0 1.0, slimmed down with tools/make-planes.py", plane: 1, paint: { body: "body", glass: "glass", steel: "steel", track: "track", mark: "mark" } },
};
// These came without a picture, so repainted() in tools/make-planes.py painted one on the finished model. To start over from the downloaded file, take out that line here, convert, and paint again.
for (const [id, name] of [["t34", "tank-t34-own"], ["b17", "bomber-b17-own"]]) MODELS[id] = { file: LIGHT + name + ".glb", skin: LIGHT + name + ".jpg", made: true, from: MODELS[id].from + ", painted with tools/make-planes.py" };
const UNIT = 5000; // positions are saved as whole numbers, this many to a meter (big ships need a smaller number to fit)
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
// The soldier comes standing with the arms straight out. This cuts it into a body, two legs, and arms, and bends the arms to hold the rifle.
function soldierParts(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), V = (x, y, z) => new T.Vector3(x, y, z), K = 1.84 / 3112;
  const get = i => { const a = j.accessors[i], w = j.bufferViews[a.bufferView], A = KIND[a.componentType], s = SIZE[a.type], at = (w.byteOffset || 0) + (a.byteOffset || 0), step = w.byteStride || s * A.BYTES_PER_ELEMENT, out = []; for (let k = 0; k < a.count; k++) { const from = bin.byteOffset + at + k * step; out.push(...new A(bin.buffer.slice(from, from + s * A.BYTES_PER_ELEMENT))); } return out; };
  const KINDS = { "Material.001": "track", "Material.002": "tent", "Material.003": "body", "Material.004": "rubber", Characters_For_Andrewlambert: "skin" }, made = {};
  // Shoulder, elbow, and wrist, in the arms-out pose and holding the rifle (left is +x)
  const arm = (s, elbow, wrist) => {
    const S = V(s * 418, 2481, -29).multiplyScalar(K), E = V(s * 869, 2447, -36).multiplyScalar(K), W = V(s * 1460, 2419, -23).multiplyScalar(K), E2 = V(...elbow), W2 = V(...wrist);
    E2.sub(S).setLength(E.distanceTo(S)).add(S); W2.sub(E2).setLength(W.distanceTo(E)).add(E2);
    const turn = (a, b, c, d, roll) => { const to = d.clone().sub(c).normalize(), q = new T.Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), to); q.premultiply(new T.Quaternion().setFromAxisAngle(to, roll)); return v => v.clone().sub(a).applyQuaternion(q).add(c); };
    return { S, upper: turn(S, E, S, E2, 0), fore: turn(E, W, E2, W2, s * 0.7), hand: turn(W, V(W.x + s, W.y, W.z), W2, W2.clone().add(V(s * -0.25, 0.1, 1)), s * 1.3) };
  };
  const arms = { L: arm(1, [0.3, 1.2, 0.2], [0.0, 1.36, 0.62]), R: arm(-1, [-0.42, 1.2, 0.02], [-0.12, 1.31, 0.24]) };
  j.nodes.forEach(d => {
    if (d.mesh === undefined) return;
    const names = j.skins[d.skin].joints.map(k => j.nodes[k].name);
    for (const p of j.meshes[d.mesh].primitives) {
      const pos = get(p.attributes.POSITION), nor = get(p.attributes.NORMAL), bone = get(p.attributes.JOINTS_0), pull = get(p.attributes.WEIGHTS_0), index = get(p.indices), paint = KINDS[j.materials[p.material].name], gun = /Object_(78|80)/.test(d.name);
      const point = v => {
        const at = V(...pos.slice(v * 3, v * 3 + 3)), n = V(...nor.slice(v * 3, v * 3 + 3)); if (gun) return { at, n, group: "rifle" };
        at.multiplyScalar(K); const w = { body: 0, L: 0, R: 0, armL: [0, 0, 0], armR: [0, 0, 0] };
        for (let k = 0; k < 4; k++) { const name = names[bone[v * 4 + k]], q = pull[v * 4 + k], side = (name.match(/[._]?(L|R)_/) || [])[1]; if (/^(upleg|leg|foot|toe)/.test(name)) w[side] += q; else if (/^arm/.test(name)) w["arm" + side][0] += q; else if (/^forearm/.test(name)) w["arm" + side][1] += q; else if (/^(hand|thumb|index|middle|ring|pinky)/.test(name)) w["arm" + side][2] += q; else w.body += q; }
        const sum = a => a[0] + a[1] + a[2], group = Math.max(sum(w.armL), sum(w.armR)) > 0.5 ? "arms" : w.L > 0.5 ? "legL" : w.R > 0.5 ? "legR" : "hull";
        for (const s of ["L", "R"]) { const a = w["arm" + s], all = sum(a); if (!all) continue; const A = arms[s], out = V(0, 0, 0), far = V(0, 0, 0), tip = at.clone().addScaledVector(n, 0.01); [A.upper, A.fore, A.hand].forEach((f, k) => { out.addScaledVector(f(at), a[k]); far.addScaledVector(f(tip), a[k]); }); out.addScaledVector(at, 1 - all); far.addScaledVector(tip, 1 - all); at.copy(out); n.copy(far.sub(out).normalize()); }
        return { at, n, group };
      };
      const points = Array.from({ length: pos.length / 3 }, (_, v) => point(v));
      for (let i = 0; i < index.length; i += 3) {
        const f = index.slice(i, i + 3).map(v => points[v]), g = f.map(q => q.group), node = g[0] === g[1] || g[0] === g[2] ? g[0] : g[1], q = made[node + paint] ||= { node, paint, at: V(0, 0, 0), P: [], N: [], U: [] };
        for (const v of f) { q.P.push(v.at.clone()); q.N.push(v.n.clone()); }
      }
    }
  });
  // The rifle lies along x in the file. Turned forward, made one meter long, and put in the hands.
  const box = new T.Box3(), rifle = Object.values(made).filter(p => p.node === "rifle"); for (const p of rifle) p.P.forEach(v => box.expandByPoint(v));
  const size = box.getSize(V(0, 0, 0)), mid = box.getCenter(V(0, 0, 0)), k = 1 / size.x; console.log("  rifle", size.toArray().map(x => +x.toFixed(1)));
  for (const p of rifle) for (const [list, move] of [[p.P, true], [p.N, false]]) for (const v of list) { if (move) v.sub(mid).multiplyScalar(k); v.set(-v.y, v.z, -v.x); if (move) v.add(V(-0.1, 1.34, 0.55)); }
  // Every part is measured from where it turns: the hips for the legs, and the shoulders for the arms
  const from = { legL: V(0.104, 0.88, 0), legR: V(-0.104, 0.88, 0), arms: V(0, 1.4, 0), rifle: V(0, 1.4, 0) };
  for (const p of Object.values(made)) if (from[p.node]) p.P.forEach(v => v.sub(from[p.node]));
  return Object.values(made);
}
const TURN = { "-x": v => v.set(v.z, v.y, -v.x), x: v => v.set(-v.z, v.y, v.x), z: v => v, "-z": v => v.set(-v.x, v.y, -v.z) }; // the game's vehicles point along +z

MODELS.soldier = { file: "assets/models/characters/low_poly_soldier.glb", made: true, read: soldierParts, from: SKETCHFAB("low poly soldier", "low-poly-soldier-daf5de38902e458aa57ff5ba9460ca02", "Kolos Studios").replace("some parts removed", "given a new pose") };
const only = process.argv.slice(2); // add names to make only those: node tools/convert-model.js zero j35
for (const [id, t] of Object.entries(MODELS)) {
  if (only.length && !only.includes(id)) continue;
  if (t.made) t.plane = 1;
  let parts = (t.read || readParts)(path.join(__dirname, "..", t.file)); if (t.split) parts = splitParts(parts, t.split);
  const face = TURN[t.forward || (t.plane ? "z" : "-x")]; for (const p of parts) for (const v of new Set([...p.P, ...p.N, p.at])) face(v);
  const hull = new T.Box3(); for (const p of parts) if (p.node !== t.turret && p.node !== t.gun) p.P.forEach(v => hull.expandByPoint(v));
  const ground = t.base ?? hull.min.y, long = hull.getSize(new T.Vector3()), mid = hull.getCenter(new T.Vector3()), scale = t.plane ? new T.Vector3().setScalar(t.plane) : new T.Vector3(t.size[0] / long.x, t.size[1], t.size[2] / long.z), pivot = new T.Vector3(...t.pivot || [0, 0, 0]), out = { hull: {}, turret: {}, gun: {} }, seen = {};
  const gun = new T.Box3(); for (const p of parts) if (p.node === t.gun) p.P.forEach(v => gun.expandByPoint(v));
  const turn = t.plane ? 0 : parts.find(p => p.node === t.turret).at.z, lift = t.plane ? 0 : pivot.y - ((gun.min.y + gun.max.y) / 2 - ground) * scale.y; // the turret turns around its own middle
  const under = Math.min(...parts.filter(p => p.node === t.turret).flatMap(p => p.P.map(v => v.y))) - (gun.min.y + gun.max.y) / 2; // how far the turret reaches below the gun
  for (const p of parts) {
    const where = t.made && !/^(jet|bomber)-/.test(p.node) ? p.node : p.node === t.gun ? "gun" : p.node === t.turret ? "turret" : "hull", kind = t.made ? p.paint.replace("kind_", "").replace(/\.\d+$/, "") : where === "gun" ? "steel" : t.paint[p.paint] || t.paint.other; if (!kind) throw Error("No material for " + p.paint);
    const to = (out[where] ||= {})[kind] ||= { p: [], n: [], u: [] }, box = seen[where] ||= new T.Box3();
    const top = hull.max.y - hull.min.y, tall = y => y < t.round ? y * scale.z : t.round * scale.z + (y - t.round) * (top * scale.y - t.round * scale.z) / (top - t.round);
    const placed = p.P.map(v => {
      const a = v.clone(); if (!t.plane) { a.x -= mid.x; a.y -= ground; a.z -= where === "hull" ? mid.z : turn; } const y = a.y; a.multiply(scale); if (t.round && where === "hull") a.y = tall(y);
      if (where !== "hull" && !t.made) { a.sub(pivot); a.y += lift; }
      if (t.deck !== undefined) { // set the turret down on the hull, by stretching the part below the gun
        const seat = (t.deck - ground) * scale.y - pivot.y - 0.03, low = under * scale.y; if (where === "turret" && a.y < 0) a.y *= seat / low; if (where === "hull") a.y = Math.max(0.3, a.y);
      }
      if (where === "gun" && !t.made) { const end = (gun.max.z - turn) * scale.z; if (a.z > 1) a.z += t.reach - end; }
      return a;
    });
    placed.forEach((a, i) => {
      const first = i - i % 3; if (t.drop && [0, 1, 2].every(k => t.drop(placed[first + k]))) return;
      box.expandByPoint(a); if (t.skin) to.u.push(...p.U.slice(i * 2, i * 2 + 2).map(x => Math.round(Math.min(1, Math.max(0, x)) * 65535))); to.p.push(...a.toArray().map(x => { const n = Math.round(x * (t.unit || UNIT)); if (Math.abs(n) > 32767) throw new Error(id + " is too long: give it a smaller unit"); return n; })); to.n.push(...p.N[i].clone().divide(scale).normalize().toArray().map(x => Math.round(x * 127)));
    });
  }
  let tris = 0; const data = {};
  for (const [where, kinds] of Object.entries(out)) { data[where] = {}; for (const [kind, g] of Object.entries(kinds)) { tris += g.p.length / 9; data[where][kind] = [Buffer.from(Int16Array.from(g.p).buffer).toString("base64"), Buffer.from(Int8Array.from(g.n).buffer).toString("base64"), ...(t.skin ? [Buffer.from(Uint16Array.from(g.u).buffer).toString("base64")] : [])]; } }
  const file = path.join(__dirname, "../js/models", id + ".js");
  fs.writeFileSync(file, `"use strict";\n// Made by tools/convert-model.js, so don't edit it by hand. Model: ${t.from}\n(globalThis.MODELS ||= {}).${id} = ${JSON.stringify({ unit: t.unit || UNIT, ...(t.skin ? { skin: `data:image/${t.skin.endsWith("jpg") ? "jpeg" : "png"};base64,` + fs.readFileSync(path.join(__dirname, "..", t.skin)).toString("base64") } : {}), ...data })};\n`);
  console.log(id, tris, "triangles", (fs.statSync(file).size / 1024 | 0) + " KB", "model size", long.toArray().map(x => +x.toFixed(2)), "scale", scale.toArray().map(x => +x.toFixed(3)));
  for (const [k, b] of Object.entries(seen)) console.log(" ", k, b.min.toArray().map(x => +x.toFixed(2)), b.max.toArray().map(x => +x.toFixed(2)));
}
require("./make-credits.js"); // keeps the Credits menu up to date
