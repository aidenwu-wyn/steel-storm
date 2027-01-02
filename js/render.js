"use strict";
// Draws the 3D world. It only reads the game state and never changes the rules.
(function () {
const T = THREE, { map, height, vec } = Sim;
const TEAM = [0x3f7fc4, 0xc8452f], TEXT = ["#6fb1f2", "#ff7657"], SHOTS = [0xd8efff, 0xffb884]; let blue = 0; // blue: which team is blue
let renderer, scene, camera, sun, treeParts = [], flags = [];
const models = new Map(), shellMeshes = new Map(), missileMeshes = new Map();
let puffs = [], falling = [], hemi, skyMesh, grass, burns, smoke, mirror, level = "medium", spots = new Set();
const mat = (color, extra) => new T.MeshLambertMaterial({ color, ...extra });
const paintBody = (color, extra) => Looks.shiny(color, "body", 0.52, 0.25, extra); // painted metal
const M = {}, dummy = new T.Object3D(), tint = new T.Color();

function box(parent, w, h, d, x, y, z, material) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
function tube(parent, r1, r2, l, x, y, z, material, axis = "z") {
  const m = new T.Mesh(new T.CylinderGeometry(r1, r2, l, 18), material);
  if (axis === "z") m.rotation.x = Math.PI / 2; if (axis === "x") m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}
let loader;
function requestModel(type, priority) { loader.request(type, priority); }
function preloadModels(types) { loader.preload(types); }
function init(canvas, loadModel) {
  loader = createModelLoader(loadModel, id => Object.hasOwn(READY, id), id => !!MODELS[id]);
  renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  scene = new T.Scene(); scene.background = new T.Color(0xa9c6d6); scene.fog = new T.Fog(0xa9c6d6, 350, 1500);
  camera = new T.PerspectiveCamera(65, 1, 0.5, 2600);
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
  scene.add(hemi = new T.HemisphereLight(0xc9dff0, 0x6d6448, 1.5));
  sun = new T.DirectionalLight(0xfff0d0, 2.4); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 10, far: 500 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.35; scene.add(sun, sun.target);
  const { plain, shiny } = Looks;
  Object.assign(M, { steel: shiny(0x3a3d3d, "metal", 0.42, 0.75), track: plain(0x37342e, "track"), rubber: plain(0x242321), wood: plain(0x6b4f35, "wood"), tent: plain(0x7d7a55, "stone", { flatShading: true }), skin: mat(0xc99a72), wall: plain(0xd8c9a8, "wall"), wall2: plain(0xb98f6b, "wall"), roof: plain(0x8e4632, "roof"),
    rock: plain(0x86857c, "stone", { flatShading: true }), road: plain(0x77756c, "stone"), paint: mat(0xe9e6da), glass: shiny(0x35525e, "", 0.06, 0.5, { envMapIntensity: 1.6 }), leaf: plain(0x4c6f37, "leaf", { flatShading: true }),
    bodies: [paintBody(0x5f7556), paintBody(0x8a7a50)], planes: [paintBody(0x748a96), paintBody(0x8f7d57)], teams: TEAM.map(c => shiny(c, "", 0.5, 0.1)) });
  Object.assign(M, { ground: Looks.ground(), concrete: plain(0x9a9a94, "stone"), hay: plain(0xd2ae55, "leaf"), sea: Looks.water(), deck: shiny(0x4d5356, "body", 0.7, 0.2), red: plain(0x9c3a2c, "wall") });
  skyMesh = Looks.sky(); scene.add(skyMesh); grass = Looks.grass(); scene.add(grass.mesh); burns = Looks.burns(); scene.add(burns.mesh); setLevel(level);
  buildSnow(); buildLand(); buildPuffs(); buildRubble(); resize();
  Object.keys(FLAGS).forEach(flagMaterial); Object.keys(SCENERY.pics).forEach(n => sceneryPicture(n)); ["forest", "house", "rocks"].forEach(n => sceneryPicture(n, true)); // get the pictures ready
}
// ---------------- How each map looks ----------------
// low, high, steep: ground colors. fog: where it starts and ends. Everything else changes a material's color.
const LOOKS = {
  hills: { sky: 0xa9c6d6, fog: [350, 1500], sun: 0xfff0d0, light: 2.4, low: 0x82954f, high: 0xb3a869, steep: 0x7c7358, leaf: 0x4c6f37, wood: 0x6b4f35, wall: 0xd8c9a8, wall2: 0xb98f6b, roof: 0x8e4632, rock: 0x86857c },
  normandy: { sky: 0xb4c3cb, fog: [320, 1400], sun: 0xf6f0e2, light: 2.1, low: 0x6f9148, high: 0x86a052, steep: 0x7c7358, sand: 0xd3c094, sea: 0xb8a883, leaf: 0x3f6b33, wood: 0x5f4a35, wall: 0xc9c0ab, wall2: 0xa39a88, roof: 0x5c6068, rock: 0x86857c, round: true },
  stalingrad: { sky: 0xa79f96, fog: [180, 1050], sun: 0xffd9ae, light: 1.9, low: 0x84795f, high: 0x958968, steep: 0x675c4c, street: 0x77716a, leaf: 0x55503a, wood: 0x3b322b, wall: 0xa08a78, wall2: 0x8d5f4c, roof: 0x5a4a42, rock: 0x7d756c, bare: true },
  kursk: { sky: 0x9fc8e6, fog: [450, 1800], sun: 0xffeec0, light: 2.7, low: 0x9aa04e, high: 0xbfae5c, steep: 0x8a7650, wheat: 0xd9b44e, stubble: 0xc79f54, trench: 0x6d5639, leaf: 0x5b7f3a, wood: 0x6b4f35, wall: 0xcdb58c, wall2: 0x8f6f4c, roof: 0x7a6236, rock: 0x86857c, round: true },
  iwojima: { sky: 0xb9b8ac, fog: [320, 1400], sun: 0xffe8c4, light: 2.2, low: 0x77785a, high: 0x625a4e, steep: 0x4a433d, sand: 0x45413f, sea: 0x3d3b3a, water: 0x46707f, road: 0x8b7f6a, trench: 0x4b4139, ash: 0x57493f, leaf: 0x5f7040, wood: 0x544636, wall: 0xa9a292, wall2: 0x8c8374, roof: 0x5f5a50, rock: 0x4f4a45, round: true, dust: 0x6f6860 },
  okinawa: { sky: 0xa9cbd8, fog: [380, 1550], sun: 0xfff0cf, light: 2.5, low: 0x5f8a42, high: 0x7d9a4c, steep: 0x8a7a55, sand: 0xe2d3a4, sea: 0xc9b98c, water: 0x3f93a0, road: 0xa8946a, trench: 0x6f5a3b, field: 0x9fae52, cliff: 0x86804f, leaf: 0x3d7336, wood: 0x5f4a35, wall: 0xd6cdb8, wall2: 0xb59f7c, roof: 0xa04f36, rock: 0x8f897c, round: true },
  leningrad: { sky: 0xc3ced8, fog: [200, 1150], sun: 0xe8eefc, light: 2, low: 0xe3e9ee, high: 0xf2f5f8, steep: 0xaeb3b8, street: 0xc4cad0, ice: 0x9cc3d6, leaf: 0xb9cbc4, wood: 0x4f4238, wall: 0xd9c07e, wall2: 0xa9bfae, roof: 0xe9eef2, rock: 0xa4a9ae, snow: true, dust: 0xf2f5f8 },
  // bare ground without any grass: noGrass. palm: palm trees.
  alamein: { sky: 0xd9cfb4, fog: [450, 1750], sun: 0xffe9bd, light: 2.8, low: 0xd2b37a, high: 0xe3c993, steep: 0xb08a55, road: 0xb99a68, trench: 0x8f7046, cliff: 0x8d7558, leaf: 0x5f7a3a, wood: 0x7a6248, wall: 0xd9bf93, wall2: 0xc4a578, roof: 0xb3935f, rock: 0x9a8263, palm: true, noGrass: true },
  midway: { sky: 0xaad4e6, fog: [480, 1900], sun: 0xfff3d6, light: 2.7, low: 0x86a052, high: 0x9fae5e, steep: 0xcdbb88, sand: 0xeadcb0, reef: 0x6cc4c0, sea: 0xc9b98c, water: 0x3fa9b8, leaf: 0x4f8a3c, wood: 0x7d6a50, wall: 0xc9c3ae, wall2: 0x8f9a8a, roof: 0x6d7468, rock: 0x9c9686, palm: true },
  bulge: { sky: 0xbfc8d0, fog: [170, 1050], sun: 0xe6ecf8, light: 1.9, low: 0xe0e6eb, high: 0xf2f5f8, steep: 0xa8a9a8, road: 0xa39b90, trench: 0x7b6e5f, leaf: 0x93aa9c, wood: 0x4a3b30, wall: 0xc4b299, wall2: 0x9c8672, roof: 0xe6ebef, rock: 0xa4a9ae, snow: true, dust: 0xf2f5f8 },
  kharkiv: { sky: 0xb7c6d2, fog: [260, 1300], sun: 0xffecc8, light: 2.2, low: 0x74904c, high: 0x8e9c58, steep: 0x73694f, street: 0x85837e, leaf: 0x5a7d3a, wood: 0x544434, wall: 0xcbb99a, wall2: 0xb58a6c, roof: 0x6d4a3c, rock: 0x86827a, round: true },
  kabul: { sky: 0xbcd0df, fog: [480, 1900], sun: 0xffeac2, light: 2.7, low: 0xb39d72, high: 0xa38b63, steep: 0x7d6a50, street: 0xb3a27f, road: 0x948874, field: 0x8f9a55, cliff: 0x9a8159, leaf: 0x66803c, wood: 0x66533c, wall: 0xc9a877, wall2: 0xb8946a, roof: 0xa48760, rock: 0x8b795f, noGrass: true, snowline: 85 },
  leyte: { sky: 0xb2cfdc, fog: [480, 1900], sun: 0xfff1d2, light: 2.6, low: 0x5d8f40, high: 0x4b7a36, steep: 0x6e6a48, sand: 0xe0d0a0, sea: 0x5d6f63, water: 0x2f7f92, leaf: 0x3d7a36, wood: 0x6a573f, wall: 0xc9c3ae, wall2: 0x8f9a8a, roof: 0x6d7468, rock: 0x86806f, palm: true },
  coral: { sky: 0xa5d6ea, fog: [520, 2000], sun: 0xfff6dc, light: 2.8, low: 0x7fa650, high: 0x8cae58, steep: 0xcdbb88, sand: 0xf0e2b6, reef: 0xe8a58e, sea: 0x6a9a98, water: 0x2f9fbe, leaf: 0x4f8f3c, wood: 0x7d6a50, wall: 0xc9c3ae, wall2: 0x8f9a8a, roof: 0x6d7468, rock: 0x9c9686, palm: true },
  marne: { sky: 0xb3bfc4, fog: [260, 1300], sun: 0xffefd0, light: 2.1, low: 0x7f8f48, high: 0x949a55, steep: 0x7a6a4c, wheat: 0xcfae52, stubble: 0xb8975a, trench: 0x5d4b36, mud: 0x6b5a42, road: 0x8f7f63, water: 0x4d6f6a, leaf: 0x55753a, wood: 0x564432, wall: 0xc6b592, wall2: 0xa07f62, roof: 0x7d4b38, rock: 0x86827a, round: true },
  chosin: { sky: 0xc2cdd9, fog: [200, 1250], sun: 0xe9effc, light: 2, low: 0xe3e9ee, high: 0xf4f7fa, steep: 0x9298a0, road: 0xa9a49c, trench: 0x85796b, cliff: 0xb9bec4, ice: 0x9fc6d8, leaf: 0x9db5a6, wood: 0x4a3d33, wall: 0xb29a7c, wall2: 0x8d7763, roof: 0xe9eef2, rock: 0x9aa0a6, snow: true, dust: 0xf2f5f8 },
  incheon: { sky: 0xb5c5cd, fog: [340, 1450], sun: 0xfff0d4, light: 2.3, low: 0x788f4e, high: 0x93a05a, steep: 0x7f7356, street: 0x8d877c, road: 0x9c8c6c, mud: 0x82745c, sea: 0x82745c, water: 0x557f86, leaf: 0x44703a, wood: 0x5f4a35, wall: 0xcfc3ab, wall2: 0xa87f66, roof: 0x515a63, rock: 0x86857c, round: true },
};
let look_ = LOOKS.hills, land = null, built = "", sky, snow;
// ---------------- Destroyed buildings ----------------
// housePieces remembers what each building is made of, so it can be taken away. Chunks of rubble stay behind; tanks drive over them.
const RUBBLE = 2500; let housePieces = [], rubbleMesh, rubbleNext = 0;
function buildRubble() {
  rubbleMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat(0xffffff), RUBBLE); rubbleMesh.count = 0;
  for (let i = 0; i < RUBBLE; i++) rubbleMesh.setColorAt(i, tint.set(0xffffff));
  rubbleMesh.castShadow = rubbleMesh.receiveShadow = true; rubbleMesh.frustumCulled = false; scene.add(rubbleMesh);
}
function collapse(n) {
  const h = map.plan.houses[n], hedge = h.k === "hedge", area = h.w * h.d * 4, colors = hedge ? [M.leaf, M.wood] : h.k === "bunker" || h.k === "pillbox" || h.k === "castle" ? [M.concrete, M.rock] : [M.wall, M.wall2, M.roof];
  for (const { mesh, at, count } of housePieces[n]) {
    const p = mesh.geometry.attributes.position; p.array.fill(0, at, at + count); p.needsUpdate = true; // squash these triangles to nothing
  }
  razed = true; clearCracks(n);
  for (let i = 0; i < Math.min(34, 5 + area / 7); i++) {
    const s = hedge ? 0.5 : 0.6 + Math.random() * Math.min(2, h.w * 0.35, h.h * 0.3), x = h.x + rnd(h.w + 0.8), z = h.z + rnd(h.d + 0.8);
    dummy.position.set(x, height(x, z) + s * 0.12, z); dummy.rotation.set(rnd(0.5), rnd(3), rnd(0.5)); dummy.scale.set(s * 1.3, s * 0.6, s); dummy.updateMatrix();
    rubbleMesh.setMatrixAt(rubbleNext, dummy.matrix); rubbleMesh.setColorAt(rubbleNext, tint.copy(colors[i % colors.length].color).multiplyScalar(0.8));
    rubbleNext = (rubbleNext + 1) % RUBBLE; rubbleMesh.count = Math.max(rubbleMesh.count, rubbleNext);
  }
  rubbleMesh.instanceMatrix.needsUpdate = rubbleMesh.instanceColor.needsUpdate = true;
  // A cloud of dust hides the fall
  for (let i = 0; i < Math.min(45, 8 + area / 5); i++) puff(h.x + rnd(h.w), h.y + 1.5 + Math.random() * h.h, h.z + rnd(h.d), hedge ? 0x5d7a45 : [0xb9ad97, 0x9a8f7c, 0xd0c6b2][i % 3], hedge ? 0.7 : 1.2 + Math.random() * 1.8, 0.8 + Math.random() * 1.6, 0.6, rnd(6), rnd(2), rnd(6));
}
// Cracks on a building that was hit but still stands. They are the building's own walls drawn once more, a bit farther out, with a picture of cracks on them.
const cracks = new Map(); let crackPaint;
function crackPicture() { // jagged lines from the middle outward, with branches. The edge stays empty, so nothing shows outside the picture.
  const S = 512, c = document.createElement("canvas"), x = c.getContext("2d"); c.width = c.height = S; x.lineCap = x.lineJoin = "round";
  let seed = 7; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647, lines = [];
  const grow = (px, py, way, long, wide) => {
    for (let gone = 0, a = way; gone < long;) {
      const step = 9 + rand() * 17, w = wide * (1 - gone / long) + 1, nx = px + Math.cos(a) * step, ny = py + Math.sin(a) * step; if (Math.hypot(nx - S / 2, ny - S / 2) > S * 0.47) return;
      lines.push([px, py, nx, ny, w]); if (w > 2 && rand() < 0.3) grow(nx, ny, way + (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.6), (long - gone) * 0.6, w * 0.6);
      px = nx; py = ny; gone += step; a = way + (rand() - 0.5) * 1.5; // sharp zigzags that still go outward
    }
  };
  for (let i = 0; i < 10; i++) grow(S / 2, S / 2, i * Math.PI / 5 + rand() * 0.4, S * (0.32 + rand() * 0.22), 8);
  const draw = (color, more, off) => { x.strokeStyle = color; for (const [a, b, d, e, w] of lines) { x.lineWidth = w + more; x.beginPath(); x.moveTo(a + off, b + off); x.lineTo(d + off, e + off); x.stroke(); } };
  draw("rgba(225,215,198,.4)", 1, 2); draw("rgba(24,19,16,.95)", 0, 0); // a light edge makes them look deep
  x.fillStyle = "rgba(24,19,16,.9)"; x.beginPath(); for (let i = 0; i < 14; i++) { const r = 12 + rand() * 20; x.lineTo(S / 2 + Math.cos(i * Math.PI / 7) * r, S / 2 + Math.sin(i * Math.PI / 7) * r); } x.fill(); // the hole the shell made
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
function clearCracks(n) { const m = cracks.get(n); if (m) { m.removeFromParent(); m.geometry.dispose(); cracks.delete(n); } }
function crack(e) {
  const h = map.plan.houses[e.n], C = [h.x, h.y + h.h / 2, h.z], half = [h.w, h.h / 2, h.d], at = [e.x, e.y, e.z], out = { position: [], normal: [], uv: [] };
  const how = at.map((a, i) => (a - C[i]) / half[i]), side = [0, 1, 2].reduce((a, b) => Math.abs(how[b]) > Math.abs(how[a]) ? b : a); // the side that was hit: 0 and 2 are walls, 1 is the top
  const spots = [[side, Math.sign(how[side]) || 1, at, 2.6 + 4 * e.bad]];
  if (e.bad >= 0.5) for (const s of [0, 2]) for (const way of [-1, 1]) if (s !== side || way !== spots[0][1]) { // close to falling: the other walls crack too
    const o = 2 - s, p = [0, 0, 0]; p[s] = C[s] + way * half[s]; p[1] = C[1] + rnd(half[1] * 0.5); p[o] = C[o] + rnd(half[o] * 0.6); spots.push([s, way, p, 2 + 3.5 * e.bad]);
  }
  const P = [0, 1, 2].map(() => new T.Vector3()), N = new T.Vector3();
  for (const { mesh, at: from, count } of housePieces[e.n]) {
    const g = mesh.geometry, p = g.attributes.position, index = g.index, end = index ? index.count : (from + count) / 3; mesh.updateMatrixWorld();
    for (let i = index ? 0 : from / 3; i < end; i += 3) {
      P.forEach((q, k) => q.fromBufferAttribute(p, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld)); N.copy(P[1]).sub(P[0]).cross(dummy.position.copy(P[2]).sub(P[0])).normalize();
      for (const [s, way, mid, size] of spots) {
        if (N.getComponent(s) * way < 0.5) continue;
        const a = s === 0 ? 2 : 0, b = s === 1 ? 2 : 1, uv = P.map(q => [(q.getComponent(a) - mid[a]) / size / 2 + 0.5, (q.getComponent(b) - mid[b]) / size / 2 + 0.5]);
        if ([0, 1].some(k => uv.every(q => q[k] < 0) || uv.every(q => q[k] > 1))) continue; // too far from the cracks
        P.forEach((q, k) => { out.position.push(q.x + N.x * 0.04, q.y + N.y * 0.04, q.z + N.z * 0.04); out.normal.push(N.x, N.y, N.z); out.uv.push(...uv[k]); });
      }
    }
  }
  const old = cracks.get(e.n), g = new T.BufferGeometry(); if (old) for (const k in out) out[k] = [...old.geometry.attributes[k].array, ...out[k]];
  for (const k in out) g.setAttribute(k, new T.Float32BufferAttribute(out[k], k === "uv" ? 2 : 3));
  crackPaint ||= new T.MeshLambertMaterial({ map: crackPicture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  clearCracks(e.n); const m = new T.Mesh(g, crackPaint); m.receiveShadow = true; cracks.set(e.n, m); scene.add(m);
  if (!e.old) for (let i = 0; i < 8; i++) puff(e.x + rnd(1), e.y + rnd(1), e.z + rnd(1), [0xb9ad97, 0x9a8f7c, 0xd0c6b2][i % 3], 0.5 + Math.random() * 0.6, 0.6 + Math.random() * 0.8, -1, rnd(4), rnd(2), rnd(4)); // bits of wall
}
let razed = false; // true once this map has lost a building, so the next battle builds it again
function buildLand() {
  if (built === map.id && !razed) return;
  razed = false; housePieces = map.houses.map(() => []);
  built = map.id; look_ = LOOKS[map.id];
  if (land) { land.removeFromParent(); land.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); flags.forEach(f => { f.ring.material.dispose(); f.flag.material.dispose(); }); }
  flags = []; land = new T.Group(); scene.add(land);
  Looks.setSky(map.id, look_); mirror = Looks.reflections(renderer, mirror); scene.environment = mirror.texture;
  scene.background.set(look_.sky); scene.fog.color.set(look_.sky); scene.fog.near = look_.fog[0]; scene.fog.far = look_.fog[1];
  sun.color.set(look_.sun); sun.intensity = look_.light * 1.5; hemi.color.set(look_.sky).lerp(tint.set(0xffffff), 0.35); hemi.intensity = 1.35;
  for (const k of ["leaf", "wood", "wall", "wall2", "roof", "rock"]) M[k].color.set(look_[k]);
  M.sea.color.set(look_.water || 0x43606b); if (map.plan.water !== undefined) Looks.measureSea((x, z) => { const h = height(x, z), s = map.plan.water; return h < s ? s - (s - h) * 5 : h; }, map.plan.water); // a small river is drawn deeper than it is
  if (map.plan.sea !== undefined) Looks.measureSea(map.plan.shoal ? (x, z) => { const h = height(x, z), s = map.sea, d = (map.plan.land(x, z) - 45) / 170, k = clamp01(d); return h < s ? Math.min(h, s - 2.3 * Math.min(1, (s - h) / 0.35) - 5 * k * k * (3 - 2 * k)) : h; } : height, map.plan.sea); // a shallow lagoon is drawn deeper than it is, or it would be all foam
  spots = new Set(); for (const h of map.houses) for (let x = Math.floor((h.x - h.w) / 2); x <= (h.x + h.w) / 2; x++) for (let z = Math.floor((h.z - h.d) / 2); z <= (h.z + h.d) / 2; z++) spots.add(x * 10007 + z); // no grass inside buildings
  grass.reset(); burns.clear();
  buildGround(); buildScenery(); snow.visible = !!look_.snow;
}
function groundColor(x, z, h, c) {
  const plan = map.plan, L = look_, v = Math.sin(x * 0.11) * Math.sin(z * 0.13 + x * 0.03), kind = plan.ground(x, z);
  const slope = Math.abs(height(x + 6, z) - h) + Math.abs(height(x, z + 6) - h);
  c.set(L.low).lerp(tint.set(L.high), clamp01(h / 26 + v * 0.18 + 0.1)).lerp(tint.set(L.steep), Math.min(0.7, slope / 7));
  if (kind && L[kind]) c.lerp(tint.set(L[kind]), kind === "wheat" || kind === "stubble" ? 0.75 : 0.92).multiplyScalar(1 + v * 0.04);
  if (L.snowline && h > L.snowline) c.lerp(tint.set(0xf2f5f8), clamp01((h - L.snowline + v * 14) / 26)); // snow on the mountain tops
  return kind;
}
// Smooth random numbers from 0 to 1 that change slowly over the ground
function meadow(x, z) {
  const at = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, a = Math.floor(x), b = Math.floor(z), u = x - a, v = z - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  return (at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) + (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t;
}
const STRAW = new T.Color(0xcdbb6a);
// Where grass and wheat grow, how tall, and what color
function plant(x, z, c) {
  if (look_.snow || look_.noGrass || x < map.west || Math.abs(x) > map.HALF || Math.abs(z) > map.HALF || spots.has(Math.floor(x / 2) * 10007 + Math.floor(z / 2))) return 0;
  for (const f of map.FIELDS) if (Math.abs(x - f.x) < f.w + 1 && Math.abs(z - f.z) < f.l + 1) return 0;
  for (const b of map.HOMES) if (Math.hypot(x - b.x, z - b.z) < b.r + 1) return 0;
  const h = height(x, z); if (map.plan.sea !== undefined && h < map.sea + 1.5) return 0;
  const kind = groundColor(x, z, h, c); if (kind === "wheat") return 0.75;
  if (kind && kind !== "field" && kind !== "stubble") return 0;
  if (Math.abs(height(x + 2, z) - h) > 1.5) return 0; // too steep
  const patch = Math.sin(x * 0.21) * Math.cos(z * 0.17) + Math.sin(x * 0.05 + z * 0.07); if (patch < (look_.bare ? 0.4 : -1.1)) return 0;
  const short = (look_.bare ? 0.26 : 0.34) + patch * 0.06;
  if (look_.bare || kind) return short;
  // Patches of tall meadow grass, a few dozen meters across, with shorter grass between them
  const tall = clamp01((meadow(x / 23, z / 23) * 0.75 + meadow(x / 7 + 40, z / 7) * 0.25 - 0.52) * 6);
  c.lerp(STRAW, tall * 0.22);
  return short * (1 + tall * 1.7);
}
function buildGround() {
  // Lines every 5 m on the battlefield, to match the rules exactly, and farther apart outside it.
  const lines = []; for (let a = -1500; a <= 1500; a += Math.abs(a + 1) < 700 || a === -700 ? 5 : 25) lines.push(a);
  const n = lines.length, g = new T.PlaneGeometry(1, 1, n - 1, n - 1); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, colors = [], c = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = lines[i % n], z = lines[Math.floor(i / n)], h = height(x, z); p.setXYZ(i, x, h, z);
    groundColor(x, z, h, c);
    if (x < map.west || Math.max(Math.abs(x), Math.abs(z)) > map.HALF) c.multiplyScalar(0.84);
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3)); g.computeVertexNormals();
  const ground = new T.Mesh(g, M.ground); ground.receiveShadow = true; land.add(ground);
}
const clamp01 = a => Math.max(0, Math.min(1, a));
function disc(x, z, r1, r2, material, y = 0.12) {
  const m = new T.Mesh(new T.RingGeometry(r1, r2, 64), material); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; land.add(m); return m;
}
function buildHouse(h, i) {
  const mid = h.y + h.h / 2, top = h.y + h.h, k = h.k, wall = i % 3 ? M.wall : M.wall2;
  if (k === "house" || k === "block" || k === "shell" || k === "warehouse") { // ready-made ones, stretched to fill the box that stops shells and tanks
    const base = Math.min(top - 3, Math.max(h.y, height(h.x, h.z))), tall = top - base, turned = k === "warehouse" ? h.w > h.d : h.d > h.w, w = turned ? h.d : h.w, d = turned ? h.w : h.d;
    if (base - h.y > 0.15) box(land, h.w * 2 - 0.1, base - h.y + 0.05, h.d * 2 - 0.1, h.x, (base + h.y) / 2, h.z, M.concrete); // a stone foot on slopes
    const color = { house: [0xffffff, 0xffe9c8, 0xdfe6ea], block: [0xffffff, 0xe8d8c0, 0xc9c4cc], shell: [0xc4bcb2, 0xa8a29c], warehouse: [0xffffff, 0xe6dccb] }[k], c = color[i % color.length];
    if (k === "warehouse") { put("warehouse", [w, tall + 1.2, d], h.x, base, h.z, turned, c); box(land, h.w * 1.95, tall * 0.6, h.d * 1.95, h.x, base + tall * 0.3, h.z, M.track); } // dark inside, so you can't see through the open doors
    else if (k !== "house") { put("building", [w, tall, d], h.x, base, h.z, turned, c); if (k === "shell") for (const s of [-1, 1]) box(land, h.w * 0.7, 2.4, 0.6, h.x + s * h.w * 0.6, top + 1, h.z + s * (h.d - 0.3), M.wall2); } // shell: burnt out, with bits of the top floor left
    else {
      const two = tall > 5.6, first = two ? tall * 0.57 : tall; put("houseWall", [w, first, d], h.x, base, h.z, turned, c); if (two) put("houseUpper", [w, tall - first, d], h.x, base + first, h.z, turned, c);
      put("houseRoof", [w, Math.min(w, d) * 0.65, d], h.x, top, h.z, turned, look_.snow ? 0xffffff : c);
    }
    return;
  }
  const roof = (tall, over = 0.7) => { const g = new T.CylinderGeometry(0.01, Math.SQRT2, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(h.w + over, tall, h.d + over); const m = new T.Mesh(g, M.roof); m.position.set(h.x, top + tall / 2 - 0.05, h.z); m.castShadow = true; land.add(m); };
  if (k === "hedge") { box(land, h.w * 2, h.h, h.d * 2, h.x, mid, h.z, M.leaf); for (let a = -4; a <= 4; a += 4) { const b = new T.Mesh(new T.IcosahedronGeometry(1.5, 0), M.leaf); b.position.set(h.x + (h.w > h.d ? a : 0), top - 0.5, h.z + (h.w > h.d ? 0 : a)); b.rotation.set(a + i, i, 0); b.castShadow = true; land.add(b); } return; }
  if (CONFIG.nests[k]) return; // drawn by syncNests
  if (k === "bunker") { box(land, h.w * 2, h.h, h.d * 2, h.x, mid, h.z, M.concrete); box(land, h.w * 2 + 1, 0.6, h.d * 2 + 1, h.x, top, h.z, M.concrete); box(land, 0.3, 0.5, h.d * 1.5, h.x - h.w, top - 1, h.z, M.track); return; }
  if (k === "castle") { // stone wall with a ledge and a tiled top
    box(land, h.w * 2, h.h, h.d * 2, h.x, mid, h.z, M.concrete); box(land, h.w * 2 + 1, 1, h.d * 2 + 1, h.x, h.y + 2, h.z, M.rock); box(land, h.w * 2 + 0.9, 0.5, h.d * 2 + 0.9, h.x, top, h.z, M.roof); return;
  }
  if (k === "hall") { // red hall with two roofs
    box(land, h.w * 2, h.h, h.d * 2, h.x, mid, h.z, M.red); box(land, h.w * 2 + 1.6, 1.6, h.d * 2 + 1.6, h.x, h.y + 1.4, h.z, M.concrete);
    for (const s of [-1, 1]) for (let a = -h.d + 1; a <= h.d - 0.9; a += 3.2) box(land, 0.5, h.h - 2, 0.5, h.x + s * (h.w + 0.3), mid + 0.6, h.z + a, M.wall);
    box(land, h.w * 2 + 3, 0.5, h.d * 2 + 3, h.x, top - 1.8, h.z, M.roof); roof(4, 1.6); return;
  }
  if (k === "bags") { // rows of sandbags
    const long = h.w > h.d, n = Math.round(Math.max(h.w, h.d) * 2 / 1.1);
    for (let row = 0; row < 3; row++) for (let a = 0; a < n - row % 2; a++) { const at = (a - (n - row % 2 - 1) / 2) * 1.1, b = box(land, long ? 1.06 : 1.2 - row * 0.25, 0.42, long ? 1.2 - row * 0.25 : 1.06, h.x + (long ? at : 0), top - 1.0 + row * 0.4, h.z + (long ? 0 : at), M.tent); b.rotation.y = Math.sin(a * 7 + row * 3 + i) * 0.09; }
    box(land, h.w * 1.9, h.h - 1.1, h.d * 1.5, h.x, h.y + (h.h - 1.1) / 2, h.z, M.tent); return;
  }
  if (k === "crane") { // a harbor crane: four legs, a cabin, and a long arm over the water
    for (const a of [-1, 1]) for (const b of [-1, 1]) box(land, 0.5, h.h, 0.5, h.x + a * h.w * 0.85, mid, h.z + b * h.d * 0.85, M.red);
    for (let y = h.y + 4; y < top; y += 4.5) { box(land, h.w * 2, 0.35, 0.35, h.x, y, h.z - h.d * 0.85, M.red); box(land, h.w * 2, 0.35, 0.35, h.x, y, h.z + h.d * 0.85, M.red); box(land, 0.35, 0.35, h.d * 2, h.x - h.w * 0.85, y + 1.5, h.z, M.red); box(land, 0.35, 0.35, h.d * 2, h.x + h.w * 0.85, y + 1.5, h.z, M.red); }
    box(land, h.w * 2.4, 3, h.d * 2.4, h.x, top, h.z, M.steel); box(land, 30, 1, 1.2, h.x - 9, top + 2, h.z, M.red); box(land, 3, 2, 2.4, h.x + 6, top + 1, h.z, M.concrete); tube(land, 0.07, 0.07, 15, h.x - 21, top - 5.5, h.z, M.steel, "y"); box(land, 1, 1.4, 1, h.x - 21, top - 13, h.z, M.steel); return;
  }
  if (k === "fort") { // an old mud wall with teeth on top
    box(land, h.w * 2, h.h, h.d * 2, h.x, mid, h.z, M.wall2); box(land, h.w * 2 + 0.5, 0.5, h.d * 2 + 0.5, h.x, top - 1.6, h.z, M.wall); const long = h.w > h.d, n = Math.max(2, Math.round(Math.max(h.w, h.d) * 2 / 2.4));
    for (let a = 0; a < n; a++) { const at = (a - (n - 1) / 2) * 2.4; for (const s of h.w === h.d ? [-1, 1] : [0]) box(land, long ? 1.3 : 1.2, 1, long ? 1.2 : 1.3, h.x + (long ? at : s ? s * (h.w - 0.6) : 0), top + 0.45, h.z + (long ? 0 : at), M.wall2); } return;
  }
  if (k === "seawall") { box(land, h.w * 2, h.h, h.d * 2, h.x, mid, h.z, M.concrete); box(land, h.w * 2 + 0.4, 0.3, h.d * 2 + 0.2, h.x, top, h.z, M.rock); return; }
  if (k === "crate") { box(land, h.w * 2, h.h, h.d * 2, h.x, mid, h.z, M.wood); for (const s of [-1, 1]) { box(land, h.w * 2 + 0.15, 0.25, h.d * 2 + 0.15, h.x, top - 0.2 - (s + 1) * 0.95, h.z, M.wall2); } return; }
  if (k === "hut") { box(land, h.w * 2, h.h, h.d * 2, h.x, mid, h.z, wall); box(land, h.w * 2 + 0.9, 0.4, h.d * 2 + 0.9, h.x, top, h.z, M.roof); for (const s of [-1, 1]) { box(land, 1.5, 2.3, 0.2, h.x, top - h.h + 2.6, h.z + s * h.d, M.wood); for (const a of [-0.6, 0.6]) box(land, 1, 0.9, 0.2, h.x + a * h.w, top - 1.4, h.z + s * h.d, M.steel); } return; }
  if (k === "chimney") { box(land, h.w * 2, h.h, h.d * 2, h.x, mid, h.z, M.wall2); box(land, h.w * 2 + 0.6, 1, h.d * 2 + 0.6, h.x, top - 0.5, h.z, M.steel); return; }
  const wide = box(land, h.w * 2, h.h, h.d * 2, h.x, mid, h.z, k === "ruin" ? (Math.floor(h.x / 60 + h.z / 60) % 2 ? M.wall : M.wall2) : wall);
  if (k === "ruin") return;
  if (k === "church") { roof(h.w < 4 ? 11 : 6, 0.4); return; }
}
// The sea, bridges, boats, and balloons
function buildExtras() {
  const P = map.plan;
  if (P.water !== undefined) { const m = new T.Mesh(new T.PlaneGeometry(110, 3000), M.sea); m.rotation.x = -Math.PI / 2; m.position.set(P.riverX(0), P.water, 0); land.add(m); } // a river
  for (const [x, z] of P.wire || []) { // barbed wire: crossed posts with loops between them
    const at = a => height(x, z + a); for (const a of [-7, 0, 7]) for (const s of [-1, 1]) box(land, 0.12, 2, 0.12, x, at(a) + 0.7, z + a, M.wood).rotation.set(0, 0, s * 0.6);
    for (let a = -7; a <= 7; a += 1) { const r = new T.Mesh(new T.TorusGeometry(0.6, 0.025, 4, 12), M.steel); r.position.set(x, at(a) + 0.65, z + a); r.rotation.y = a % 2 ? 0.35 : -0.35; land.add(r); }
  }
  if (P.open_) { const m = new T.Mesh(new T.PlaneGeometry(4200, 4200), M.sea); m.rotation.x = -Math.PI / 2; m.position.set(0, P.sea, 0); land.add(m); }
  else if (P.sea !== undefined) {
    const sea = new T.Mesh(new T.PlaneGeometry(1300, 3000), M.sea); sea.rotation.x = -Math.PI / 2; sea.position.set(-1160, P.sea, 0); land.add(sea);
    if (P.island) for (const [w, d, x, z] of [[2320, 1100, 650, 1250], [2320, 1100, 650, -1250], [1110, 1400, 1255, 0]]) { // the other sides of the island
      const m = new T.Mesh(new T.PlaneGeometry(w, d), M.sea); m.rotation.x = -Math.PI / 2; m.position.set(x, P.sea, z); land.add(m);
    }
    if (P.shoal) { const m = new T.Mesh(new T.PlaneGeometry(1210, 1400), M.sea); m.rotation.x = -Math.PI / 2; m.position.set(95, P.sea, 0); land.add(m); } // the lagoon
    for (const z of P.shoal ? [] : [-260, -90, 70, 240]) { // landing craft, and on Normandy balloons above the sea
      box(land, 13, 0.6, 5, -566, P.sea + 0.2, z, M.steel); for (const s of [-1, 1]) box(land, 13, 2, 0.4, -566, P.sea + 1.2, z + s * 2.5, M.concrete); box(land, 4, 3.4, 5, -571, P.sea + 1.6, z, M.concrete); box(land, 3.5, 0.3, 4.6, -558.5, P.sea + 0.5, z, M.steel).rotation.z = -0.25;
      if (P.island || P.quiet) continue;
      const b = new T.Mesh(new T.SphereGeometry(5, 12, 8), M.concrete); b.scale.set(2, 0.9, 0.9); b.position.set(-640, 85, z + 30); land.add(b); tube(land, 0.06, 0.06, 85, -640, 42, z + 30, M.steel, "y");
    }
  }
  for (const x of P.bridges || []) {
    const z = P.riverMid(x), half = 36 * Math.hypot(1, 150 / 172 * Math.cos(x / 172));
    box(land, 13, 3.4, half * 2, x, -1.72, z, M.concrete); // stone sides
    for (const s of [-1, 1]) { box(land, 0.6, 1, half * 2, x + s * 6.4, 0.4, z, M.concrete); for (const e of [-1, 0, 1]) { box(land, 1.1, 2.2, 1.1, x + s * 6.4, 1, z + e * half, M.concrete); tube(land, 0.1, 0.1, 3, x + s * 6.4, 3, z + e * half, M.steel, "y"); } }
  }
}
function buildSnow() {
  const g = new T.BufferGeometry(), a = new Float32Array(1500 * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 90;
  g.setAttribute("position", new T.BufferAttribute(a, 3)); snow = new T.Points(g, new T.PointsMaterial({ color: 0xffffff, size: 0.2, map: Looks.flake(), depthWrite: false, transparent: true, opacity: 0.9 })); snow.frustumCulled = false; snow.visible = false; scene.add(snow);
}
// Snow falls in a box that follows the camera. Smoke rises from the burning city.
function weather(dt) {
  if (snow.visible) {
    const a = snow.geometry.attributes.position, p = a.array, c = camera.position, near = (v, m) => m + ((v - m + 45) % 90 + 90) % 90 - 45;
    for (let i = 0; i < p.length; i += 3) { p[i] = near(p[i] + dt * 1.5, c.x); p[i + 1] = near(p[i + 1] - dt * 5, c.y); p[i + 2] = near(p[i + 2] + dt * Math.sin(i), c.z); }
    a.needsUpdate = true;
  }
  for (const [x, z] of map.plan.steam || []) if (Math.random() < dt * 1.6) puff(x + rnd(3), height(x, z) + 1, z + rnd(3), 0xd8d4ca, 2 + Math.random() * 2, 5, 0, rnd(1), 7, rnd(1));
  for (const [x, z] of map.plan.fires || []) if (Math.random() < dt * 2.2) puff(x + rnd(3), height(x, z) + 9, z + rnd(3), Math.random() < 0.5 ? 0x4a4440 : 0x5b544e, 4 + Math.random() * 3, 8, 0, 6 + rnd(1), 26, rnd(2));
}
// The colored ring around each base. On attack and defend maps the bases move with the fight.
let baseDiscs = [], basesAt = "";
function drawBases() {
  const at = map.id + map.BASES.map(b => [b.x, b.z]).join(); if (at === basesAt && (baseDiscs.length || map.plan.open_)) return;
  for (const d of baseDiscs) { land.remove(d); d.geometry.dispose(); }
  basesAt = at; baseDiscs = map.plan.open_ ? [] : map.BASES.map((b, t) => disc(b.x, b.z, b.r - 1.5, b.r, M.teams[t], height(b.x, b.z) + 0.2));
}
function buildScenery() {
  if (!map.plan.open_) map.FIELDS.forEach((f, t) => {
    const strip = new T.Mesh(new T.PlaneGeometry(f.w * 2, f.l * 2), M.road); strip.rotation.x = -Math.PI / 2; strip.position.set(f.x, 0.1, f.z); strip.receiveShadow = true; land.add(strip);
    for (let i = -7; i <= 7; i++) { const m = new T.Mesh(new T.PlaneGeometry(1.4, 11), M.paint); m.rotation.x = -Math.PI / 2; m.position.set(f.x, 0.17, f.z + i * 22); land.add(m); }
    for (const e of [-1, 1]) box(land, f.w * 2, 0.25, 2, f.x, 0.1, f.z + e * f.l, M.teams[t]);
    for (const z of [-60, 0, 60]) { const x = f.x + 62 * (f.x > 0 ? 1 : -1); put("warehouse", [11, 9, 13], x, height(x, f.z + z) - 0.5, f.z + z); } // hangars
  });
  baseDiscs = []; map.HOMES.forEach(b => { if (!map.plan.open_ && (map.sea < -99 + 1 || b.x > -400)) disc(b.x, b.z, 0, b.r, M.road); }); // not on a beach
  for (const h of map.plan.open_ ? [] : [...map.HOMES, ...map.FIELDS]) { // flak guns
    const y = height(h.x + 42, h.z); box(land, 5, 2, 5, h.x + 42, y + 1, h.z, M.wall2); const g = tube(land, 0.2, 0.25, 6, h.x + 42, y + 4, h.z, M.steel, "y"); g.rotation.x = 0.5;
  }
  map.CAMPS.forEach((camps, t) => camps.forEach(c => { // tents and a flag where soldiers start
    for (const [dx, dz] of [[-15, 2], [-15, -7], [15, 2], [15, -7]]) {
      const x = c.x + dx, z = c.z + dz * (t ? -1 : 1); put("tent", [1.35, 1.35, 1.35], x, height(x, z) - 0.1, z, false, 0xffffff);
      box(land, 0.9, 0.7, 0.9, x + 4 * Math.sign(-dx), height(x + 4 * Math.sign(-dx), z) + 0.3, z, M.wood);
    }
    const y = height(c.x, c.z + (t ? 14 : -14)), z = c.z + (t ? 14 : -14); tube(land, 0.1, 0.12, 8, c.x, y + 4, z, M.steel, "y"); box(land, 3, 1.8, 0.1, c.x + 1.6, y + 7, z, M.teams[t]);
  }));
  for (const q of map.POINTS) {
    const ring = disc(q.x, q.z, q.r - 1.2, q.r, new T.MeshBasicMaterial({ color: 0xf3f1e7 }), q.y + 0.25), pole = tube(land, 0.2, 0.25, 16, q.x, q.y + 8, q.z, M.steel, "y");
    if (map.plan.open_) { // a sea zone: a ring of buoys, and a big one with the flag
      tube(land, 2.6, 3.4, 2.4, q.x, q.y + 0.6, q.z, M.red, "y"); tube(land, 2.2, 2.6, 0.7, q.x, q.y + 2.1, q.z, M.paint, "y");
      for (let n = 0; n < 24; n++) { const a = n / 24 * Math.PI * 2, x = q.x + Math.sin(a) * q.r, z = q.z + Math.cos(a) * q.r; tube(land, 0.5, 1.1, 1.9, x, q.y + 0.8, z, n % 2 ? M.red : M.paint, "y"); }
    } else { const at = ring.geometry.attributes.position; for (let n = 0; n < at.count; n++) at.setZ(n, height(q.x + at.getX(n), q.z - at.getY(n)) - q.y + 0.1); } // the ring follows the ground
    const flag = box(land, 6, 3.6, 0.15, q.x + 3.2, q.y + 14, q.z, mat(0xf3f1e7)); flags.push({ ring, flag, pole });
  }
  map.houses.forEach((h, i) => { const from = land.children.length; buildHouse(h, i); for (const m of land.children.slice(from)) m.house = i; });
  const stones = map.rocks.filter(r => !r.k), stoneColor = tint.set(look_.rock).lerp(new T.Color(0xffffff), 0.25).multiplyScalar(1.7).getHex();
  for (let k = 0; k < 6; k++) {
    const some = stones.filter((r, i) => i % 6 === k), m = copies("rock" + k, some.length, stoneColor); // half of each rock is in the ground, just like the ball that stops shells
    some.forEach((r, i) => { dummy.position.set(r.x, r.y - r.r * 0.75, r.z); dummy.rotation.set(0, i * 2 + k, 0); dummy.scale.setScalar(r.r); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
  }
  map.rocks.forEach((r, i) => {
    if (r.k === "hay") tube(land, 1.5, 1.5, 2.4, r.x, r.y + 1.3, r.z, M.hay).rotation.z = i;
    if (r.k === "wreck") { // a burnt-out tank
      const from = new T.Group(); from.position.set(r.x, r.y, r.z); from.rotation.set(0.05, i * 1.7, 0.08); land.add(from);
      box(from, 2.2, 0.9, 5.2, 0, 1.1, 0, M.track); for (const s of [-1, 1]) box(from, 0.6, 1, 5.4, s * 1.45, 0.6, 0, M.rubber); const top = box(from, 2, 0.7, 2.4, 0.4, 1.8, -0.4, M.track); top.rotation.set(0.12, 0.6, 0.1); tube(from, 0.1, 0.12, 3, 1.6, 1.8, 1.6, M.steel).rotation.y = 0.6;
    }
    if (r.k === "trap") for (const [a, b] of [[0.8, 0.6], [-0.8, 0.6], [0, -0.9]]) { const m = box(land, 0.25, 3, 0.25, r.x, r.y + 0.9, r.z, M.steel); m.rotation.set(b, i, a); }
  });
  buildExtras();
  buildTrees();
  join(land);
}
// Many copies of one shape, drawn together
function copies(name, count, color) {
  const m = new T.InstancedMesh(piece(name), name === "stump" ? M.wood : sceneryPaint(SCENERY.parts[name].pic, color), Math.max(1, count)); m.count = count; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; land.add(m); return m;
}
// Which trees grow on a map: [shape, how tall]. treeParts remembers where each tree went, so it can fall over.
function buildTrees() {
  const kinds = look_.bare ? [["stump", 1]] : look_.palm ? [["palm", 8.5]] : look_.round ? ROUND : PINES, groups = kinds.map(() => []); map.trees.forEach((t, i) => groups[(i * 7 + (i >> 3)) % kinds.length].push(i));
  treeParts = [];
  kinds.forEach(([name, tall], k) => {
    const meshes = (name === "palm" ? ["palmTrunk", "palmLeaf"] : [name]).map(n => copies(n, groups[k].length));
    groups[k].forEach((i, n) => { treeParts[i] = { meshes, n, tall, spin: i * 2.4 }; if (name !== "stump") for (const m of meshes) m.setColorAt(n, look_.snow ? tint.setScalar(0.8 + (i % 5) * 0.05) : tint.setHSL((look_.round || look_.palm ? 0.3 : 0.2) + (i % 7) * 0.008, look_.round || look_.palm ? 0.5 : 0.15, 0.68 + (i % 5) * 0.05)); });
  });
  map.trees.forEach((t, i) => placeTree(i, 0, 0));
  if (look_.bare || look_.palm) return;
  for (const [name, size, from] of [["bush2", 1.5, 0], ["bush4", 1.4, 3]]) { // bushes next to some of the trees
    const near = map.trees.filter((t, i) => i % 6 === from), m = copies(name, near.length);
    near.forEach((t, i) => { const x = t.x + Math.sin(i * 2.4) * 2.2, z = t.z + Math.cos(i * 2.4) * 2.2; dummy.position.set(x, height(x, z) - 0.1, z); dummy.rotation.set(0, i * 1.7, 0); dummy.scale.setScalar(size * t.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
  }
}
function placeTree(i, yaw, tilt) {
  const t = map.trees[i], q = treeParts[i]; dummy.position.set(t.x, t.y, t.z); dummy.scale.setScalar(t.s * q.tall);
  dummy.quaternion.setFromAxisAngle(new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), tilt).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), q.spin)); dummy.updateMatrix();
  for (const m of q.meshes) { m.setMatrixAt(q.n, dummy.matrix); m.instanceMatrix.needsUpdate = true; }
}
// ---------------- Ready-made scenery (js/models/scenery.js) ----------------
const PINES = [["tree0", 10.5], ["tree3", 10.5], ["tree7", 11], ["tree6", 11], ["tree5", 12.5], ["tree2", 8]], ROUND = [["tree4", 9], ["tree1", 9.5], ["tree4", 8], ["tree7", 10.5]];
const sceneryPaints = {}, sceneryShapes = {}, sceneryPictures = {};
function sceneryPicture(name, snowy) {
  const key = name + (snowy ? " snow" : ""); if (sceneryPictures[key]) return sceneryPictures[key];
  const c = document.createElement("canvas"), map = new T.CanvasTexture(c), i = new Image(); c.width = c.height = 4; if (!name.endsWith("_see")) map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  i.onload = () => { c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); if (snowy) { g.globalAlpha = name === "house" ? 0.8 : name === "rocks" ? 0.35 : 0.3; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); } map.dispose(); map.needsUpdate = true; };
  i.src = SCENERY.pics[name]; return sceneryPictures[key] = map;
}
// The pictures are a bit dark in this game's light, so this makes them brighter.
const BRIGHT = { forest: 2.1, palm: 1.35, palmTrunk: 1.5, house: 1.7, building: 1.6, warehouse: 3, tent: 4.5 };
function sceneryPaint(name, color = 0xffffff, snowy = !!look_.snow) {
  const leafy = !!SCENERY.pics[name + "_see"], key = name + color + snowy; if (sceneryPaints[key]) return sceneryPaints[key];
  const m = new T.MeshLambertMaterial({ color: new T.Color(color).multiplyScalar((BRIGHT[name] || 1) * (leafy && snowy ? 0.7 : 1)), map: sceneryPicture(name, snowy), side: T.DoubleSide, ...(leafy ? { alphaMap: sceneryPicture(name + "_see"), alphaTest: 0.4 } : {}) });
  if (leafy) { m.onBeforeCompile = Looks.leafy; m.customProgramCacheKey = () => "leafy"; } return sceneryPaints[key] = m;
}
// Avoid allocating an intermediate array of characters for every geometry attribute.
function bytes(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text).buffer;
  const raw = atob(text), data = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) data[i] = raw.charCodeAt(i);
  return data.buffer;
}
function unpack(text, Type, scale) {
  const values = new Type(bytes(text)), result = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) result[i] = values[i] / scale;
  return result;
}
function piece(name) {
  if (sceneryShapes[name]) return sceneryShapes[name];
  if (name === "stump") return sceneryShapes[name] = new T.CylinderGeometry(0.25, 0.4, 3, 6).translate(0, 1.5, 0); // all that is left of a burnt tree
  const d = SCENERY.parts[name], g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(Float32Array.from(new Int16Array(bytes(d.p)), a => a / 32767 * d.most), 3)); g.setAttribute("normal", new T.BufferAttribute(unpack(d.n, Int8Array, 127), 3)); g.setAttribute("uv", new T.BufferAttribute(unpack(d.u, Uint16Array, 65535), 2));
  return sceneryShapes[name] = g;
}
// One building part: how big before it is turned, where, and turned a quarter or not
function put(name, [w, h, d], x, y, z, turned, color) {
  const m = new T.Mesh(piece(name).clone(), sceneryPaint(SCENERY.parts[name].pic, color, !!look_.snow && name === "houseRoof")); m.scale.set(w, h, d); m.rotation.y = turned ? Math.PI / 2 : 0; m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; land.add(m); return m;
}

// ---------------- Custom paint ----------------
// Draws a pattern tile that repeats without visible edges.
function paintMaterial(p, type) {
  if (p.pattern === "original" && MODELS[type] && MODELS[type].skin) { const m = paintBody(0xffffff, { map: skin(type), alphaTest: 0.5 }); m.userData.original = true; return m; }
  if (p.pattern === "plain" || p.pattern === "original") return paintBody(p.body);
  const S = 256, c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d"); x.fillStyle = p.body; x.fillRect(0, 0, S, S); x.fillStyle = p.second;
  let n = 11; const r = () => (n = n * 16807 % 2147483647) / 2147483647;
  const wrapped = draw => { for (const a of [-S, 0, S]) for (const b of [-S, 0, S]) { x.save(); x.translate(a, b); draw(); x.restore(); } };
  if (p.pattern === "camo") for (let i = 0; i < 9; i++) {
    const blobs = [], cx = r() * S, cy = r() * S; for (let k = 0; k < 5; k++) blobs.push([cx + (r() - 0.5) * 60, cy + (r() - 0.5) * 34, 13 + r() * 15]);
    wrapped(() => blobs.forEach(([a, b, s]) => { x.beginPath(); x.arc(a, b, s, 0, 7); x.fill(); }));
  }
  if (p.pattern === "stripes") for (let i = -4; i < 8; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64 + 26, 0); x.lineTo(i * 64 + 26 + S, S); x.lineTo(i * 64 + S, S); x.fill(); }
  if (p.pattern === "digital") for (let i = 0; i < 26; i++) {
    const a = Math.floor(r() * 16) * 16, b = Math.floor(r() * 16) * 16, w = (1 + Math.floor(r() * 4)) * 16, h = (1 + Math.floor(r() * 2)) * 16;
    wrapped(() => { x.fillRect(a, b, w, h); x.fillRect(a + 16, b + h, w, 16); });
  }
  const map = new T.CanvasTexture(c); map.wrapS = map.wrapT = T.RepeatWrapping; map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  return paintBody(0xffffff, { map });
}
// The colors a model came with, as one picture. All vehicles of that type share it.
const skins = {};
function skin(type) {
  if (skins[type]) return skins[type];
  const map = skins[type] = new T.Texture(new Image()); map.flipY = false; map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; map.userData.shared = true;
  map.image.onload = () => { map.needsUpdate = true; }; map.image.src = MODELS[type].skin; return map;
}
// ---------------- Flags ----------------
// Where each vehicle's flag goes, on both sides: [how high, how far forward, how wide], in meters. View.findFlag(type) finds a good flat spot for a new or changed model.
const FLAG_SPOTS = {
  panzer: [2.4, -0.4, 0.7], leopard2: [2.15, 0.3, 0.75], type99: [1.8, 0.6, 0.45], type96: [1.95, -0.35, 0.6], he111: [2.25, -7.09, 1.4], h6: [2.6, -8.4, 1.8],
  a10: [0.7, -4.95, 1], kf21: [0.95, -3.9, 0.65], fa50: [1.05, -4.15, 1], sherman: [2.3, 0.1, 0.6], challenger2: [2.3, -0.5, 0.6], challenger1: [2.05, 0.25, 0.6],
  hellcat: [1.4, -1, 0.7], g4m: [1.2, -4.2, 1.4], tu95: [2.77, -7.35, 1.4], f22: [0.65, -3.25, 0.6], tornado: [1.2, -3.75, 0.9], j10: [0.2, -2.25, 0.5],
  t34: [2.5, 1, 0.85], leclerc: [2.15, -1.05, 0.75], amx30: [1.95, -0.05, 0.6], jagdpanther: [1.85, 0.7, 0.9], leo451: [0.5, -5.77, 0.88], su57: [0.3, -4.65, 0.6],
  typhoon: [1.05, -4.15, 1], harrier: [0.2, -2.25, 0.8], mig29: [0.4, -4.1, 0.8], abrams: [2.3, 0.68, 0.65], type10: [1.8, -0.7, 0.85], type90: [2.1, -1.4, 0.8],
  su100: [2.25, 0.55, 0.8], lancaster: [1.2, -3.67, 1.4], j20: [0.5, -4.5, 0.5], rafale: [0.9, -4.15, 0.95], mirage2000: [1.2, -4.2, 0.9], me262: [0.05, -3.2, 0.75],
  t90: [2.3, -1.2, 0.75], k2: [2.03, -0.9, 0.6], k1: [1.85, -0.2, 0.6], b17: [2.6, -5.42, 1.93], haneul: [2.25, -7.79, 0.88], f35: [0.9, -4.4, 0.6],
  f2: [0.9, -4.4, 0.9], f15j: [0.55, -4.45, 0.8], zero: [0.5, -3.9, 0.8], j35: [0.5, -4.05, 0.8], kf16: [1, -4.35, 1], alphajet: [1, -4.35, 1],
  challenger3: [2.3, -0.35, 0.5], tiger: [2.4, -0.05, 0.7], is2: [1.95, -0.1, 0.8], achilles: [2.04, -0.22, 0.8], type89: [1.96, -0.22, 0.8], amx10: [2.18, -0.6, 0.6], asu85: [1.9, -0.2, 0.75], m56: [1.8, -2.4, 0.6],
  apache: [0.9, -5.65, 0.5], viper: [0.8, -5.8, 0.5], havoc: [0.9, -5.8, 0.5], alligator: [1.4, -5.8, 0.65], ectiger: [-0.1, 0.85, 0.6], z10: [0.7, -5.65, 0.6], z19: [0, 0.85, 0.6],
};
const flagPaint = {}, flagShapes = {};
function flagMaterial(nation) {
  if (flagPaint[nation]) return flagPaint[nation];
  const c = document.createElement("canvas"); c.width = 240; c.height = 160; const map = new T.CanvasTexture(c), i = new Image(); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  i.onload = () => { c.getContext("2d").drawImage(i, 0, 0, 240, 160); map.needsUpdate = true; };
  i.src = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 30 20">${FLAGS[nation]}</svg>`);
  return flagPaint[nation] = paintBody(0xffffff, { map, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
// Presses a flag onto one side (1 or -1) of a model, following its shape. Gives nothing if that spot isn't smooth, painted metal.
function flagShape(meshes, body, s, [y, z, wide], strict) {
  const X = strict ? 6 : 4, Y = strict ? 4 : 2, tall = wide * 2 / 3, ray = new T.Raycaster(), from = new T.Vector3(), dir = new T.Vector3(-s, 0, 0), grid = []; let on = null, near = Infinity, far = -Infinity;
  const at = (u, v) => {
    ray.set(from.set(s * 40, y + (v - 0.5) * tall, z - s * (u - 0.5) * wide), dir); const h = ray.intersectObjects(meshes, false)[0]; if (!h || h.object.material !== body || (on && on !== h.object.parent)) return null;
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.x * s < (strict ? 0.85 : 0.6)) return null; on = h.object.parent; near = Math.min(near, h.point.x * s); far = Math.max(far, h.point.x * s);
    return { p: h.point.clone().addScaledVector(n, 0.02), n, u, v };
  };
  if (strict) for (const [u, v] of [[0.5, 0.5], [-0.06, -0.06], [1.06, 1.06], [-0.06, 1.06], [1.06, -0.06]]) if (!at(u, v)) return null;
  for (let i = 0; i <= X; i++) for (let j = 0; j <= Y; j++) { const h = at(i / X, j / Y); if (!h) return null; grid.push(h); }
  if (strict && far - near > 0.1 * Math.max(1, wide)) return null; // too bumpy
  if (strict) for (const h of [grid[0], grid[Y], grid[grid.length - 1], grid[grid.length - 1 - Y], grid[grid.length >> 1]]) for (const up of [0.35, 0.8]) { ray.set(h.p, dir.set(s, up, 0).normalize()); if (ray.intersectObjects(meshes, false).length) return null; } // something hides it from above
  const P = [], N = [], U = [], back = on.matrixWorld.clone().invert();
  for (let i = 0; i < X; i++) for (let j = 0; j < Y; j++) { const a = i * (Y + 1) + j, b = a + Y + 1; for (const k of [a, b, b + 1, a, b + 1, a + 1]) { const h = grid[k]; P.push(...h.p.clone().applyMatrix4(back).toArray()); N.push(...h.n.toArray()); U.push(h.u, h.v); } }
  return { on, P, N, U, bend: far - near };
}
function addFlags(m, type, body) {
  const nation = (CONFIG.vehicles[type] || {}).nation; if (!nation || !FLAG_SPOTS[type]) return;
  const place = m.turret && [m.g, m.turret]; // a flag on the turret turns with it
  if (!flagShapes[type]) { m.g.updateMatrixWorld(true); const meshes = []; m.g.traverseVisible(o => { if (o.isMesh && o.material === body) meshes.push(o); }); flagShapes[type] = [1, -1].map(s => flagShape(meshes, body, s, FLAG_SPOTS[type])).filter(Boolean).map(f => ({ ...f, on: place ? place.indexOf(f.on) : -1 })); }
  for (const f of flagShapes[type]) {
    const a = new T.BufferGeometry(); for (const [name, list, n] of [["position", f.P, 3], ["normal", f.N, 3], ["uv", f.U, 2]]) a.setAttribute(name, new T.Float32BufferAttribute(list, n));
    const o = new T.Mesh(a, flagMaterial(nation)); o.receiveShadow = true; (f.on >= 0 ? place[f.on] : m.g.children.length === 1 ? m.g.children[0] : m.g).add(o);
  }
}
function findFlag(type) {
  const v = CONFIG.vehicles[type], body = paintBody(0x888888), m = v.kind === "tank" ? tankModel(0, body, type) : planeModel(0, body, type), k = v.scale || 1, meshes = []; m.g.updateMatrixWorld(true); m.g.traverseVisible(o => { if (o.isMesh) meshes.push(o); });
  const areas = v.kind === "tank" ? [[[2.2, 3.2], [-2, 1.4], [1.2, 1, 0.85, 0.7, 0.6, 0.5]], [[1.1, 2.2], [-2.4, 2.2], [1.1, 0.9, 0.75, 0.6, 0.45]]] : [[[0.5, 2.6], [-5.8, -2], [1.1, 0.95, 0.8, 0.65, 0.5]], [[-0.4, 0.6], [-3.5, 4], [0.8, 0.65, 0.5, 0.4]]], lift = v.kind === "tank" ? 0 : 1.6 * (k - 1);
  for (const [[y0, y1], [z0, z1], sizes] of areas) for (const wide of sizes) {
    let best = null; for (let y = y1; y >= y0; y -= 0.1) for (let z = z0; z <= z1; z += 0.15) {
      const spot = [y * k + lift, z * k, wide * k].map(n => +n.toFixed(2)), f = flagShape(meshes, body, 1, spot, true), b = f && flagShape(meshes, body, -1, spot, true); if (!b) continue;
      const score = f.bend + b.bend + Math.abs(z - (z0 + z1) / 2) * 0.05 - y * 0.05; if (!best || score < best.score) best = { score, spot };
    }
    if (best) return best.spot;
  }
  return null;
}
// Lays the pattern over each part by its real size, so it isn't stretched on long pieces.
function fitPattern(group, material, size = 5) {
  group.traverse(m => {
    if (m.material !== material) return;
    m.updateMatrix();
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, uv = g.attributes.uv, a = new T.Vector3(), b = new T.Vector3(), round = g.type === "CylinderGeometry";
    for (let i = 0; i < P.count; i++) {
      a.fromBufferAttribute(P, i).applyMatrix4(m.matrix); b.fromBufferAttribute(N, i).transformDirection(m.matrix);
      const X = Math.abs(b.x), Y = Math.abs(b.y), Z = Math.abs(b.z);
      if (round) uv.setXY(i, a.z / size, (a.x + a.y) / size);
      else if (Y >= X && Y >= Z) uv.setXY(i, a.z / size, a.x / size); else if (X >= Z) uv.setXY(i, a.z / size, a.y / size); else uv.setXY(i, a.x / size, a.y / size);
    }
  });
}
const paintKey = p => p ? [p.body, p.second, p.pattern].join() : "";
// Joins parts of the same color that move together, so big battles run faster.
function join(group) {
  const groups = []; group.traverse(o => { if (!o.isMesh) groups.push(o); });
  for (const g of groups) {
    const same = new Map();
    // Moving tracks update their own vertex buffers. Merging would leave a static copy on screen.
    for (const m of g.children) if (m.isMesh && !m.isInstancedMesh && !m.userData.movingTrack && !m.children.length) same.set(m.material, [...(same.get(m.material) || []), m]);
    for (const [material, list] of same) {
      if (list.length < 2) { for (const m of list) if (m.house !== undefined) housePieces[m.house].push({ mesh: m, at: 0, count: m.geometry.attributes.position.array.length }); continue; }
      const parts = list.map(m => { m.updateMatrix(); const a = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); return a.applyMatrix4(m.matrix); }), all = new T.BufferGeometry();
      for (const [name, n] of [["position", 3], ["normal", 3], ["uv", 2]]) {
        const data = new Float32Array(parts.reduce((t, p) => t + p.attributes[name].array.length, 0)); let at = 0;
        for (const p of parts) { data.set(p.attributes[name].array, at); at += p.attributes[name].array.length; }
        all.setAttribute(name, new T.BufferAttribute(data, n));
      }
      const m = new T.Mesh(all, material); let start = 0;
      list.forEach((o, i) => { const count = parts[i].attributes.position.array.length; if (o.house !== undefined) housePieces[o.house].push({ mesh: m, at: start, count }); start += count; });
      parts.forEach(p => p.dispose()); list.forEach(m => { g.remove(m); m.geometry.dispose(); });
      m.castShadow = list.some(o => o.castShadow); m.receiveShadow = true; g.add(m);
    }
  }
}
function shipModel(team, body) {
  const g = new T.Group(), mark = M.teams[team], turrets = [], ship = CONFIG.vehicles.destroyer;
  ready("destroyer", g, null, null, body, mark, { hull: g });
  for (const s of [-1, 1]) box(g, 0.1, 1.3, 6, s * 4.1, 1.7, -4, mark); // team marks and flag
  tube(g, 0.08, 0.08, 4, 0, 5, -29, M.steel, "y"); box(g, 0.1, 1.5, 2.4, 0, 6.2, -27.8, mark);
  ship.turrets.forEach((at, n) => {
    const t = new T.Group(), guns = new T.Group(); t.position.set(0, at.y, at.z); g.add(t); t.add(guns); guns.position.set(0, 0, 1.4);
    ready("destroyer", null, null, null, body, mark, { turret: t }); box(t, 1.5, 0.08, 1.4, 0, 0.98, -0.5, mark);
    for (const x of ship.gun.guns) { const one = new T.Group(); one.position.x = x * 0.8; guns.add(one); ready("destroyer", null, null, null, body, mark, { gun: one }); }
    turrets.push({ t, guns, kick: 0 });
  });
  return { g, turrets };
}
function battleshipModel(team, body) {
  const g = new T.Group(), mark = M.teams[team], turrets = [], ship = CONFIG.vehicles.battleship;
  ready("battleship", g, null, null, body, mark, { hull: g });
  for (const side of [-1, 1]) {
    const x = side * 7.65;
    for (let z = -15; z <= 7; z += 2) box(g, 0.065, 0.86, 0.065, x, 6.42, z, M.steel);
    for (const y of [6.4, 6.84]) box(g, 0.06, 0.06, 22, x, y, -4, M.steel);
    for (let z = -14; z <= 6; z += 2) tube(g, 0.19, 0.19, 0.16, side * 7.75, 5.25, z, M.track, "x");
  }
  for (const s of [-1, 1]) box(g, 0.1, 1.8, 10, s * 7.75, 3.4, -8, mark); // team marks and flag
  tube(g, 0.1, 0.1, 6, 0, 9, -53, M.steel, "y"); box(g, 0.1, 2.2, 3.6, 0, 11, -51.2, mark);
  ship.turrets.forEach((at, n) => {
    const t = new T.Group(), guns = new T.Group(); t.position.set(0, at.y, at.z); g.add(t); t.add(guns); guns.position.set(0, -0.25, 2.4);
    ready("battleship", null, null, null, body, mark, { turret: t }); box(t, 4.2, 0.1, 2.4, 0, 1.16, -0.6, mark);
    for (const x of ship.gun.guns) { const one = new T.Group(); one.position.x = x * 1.35; guns.add(one); ready("battleship", null, null, null, body, mark, { gun: one }); }
    turrets.push({ t, guns, kick: 0, rest: 2.4 });
  });
  return { g, turrets };
}
function carrierModel(team, body) {
  const g = new T.Group(), mark = M.teams[team], top = Sim.DECK.top;
  const hull = [[-10, -76], [10, -76], [13, -50], [13, 35], [8, 60], [0, 78], [-8, 60], [-13, 35], [-13, -50]];
  panel(g, hull, top, 0, top / 2 - 1.4, body); panel(g, hull.map(([x, z]) => [x * 1.02, z * 1.003]), 2, 0, 0.2, M.track);
  panel(g, [[-15, -80], [15, -80], [19, -66], [19, 42], [13, 80], [-13, 80], [-19, 42], [-19, -66]], 1.2, 0, top - 0.6, M.deck);
  const line = (w, d, x, z, m = M.paint) => { const b = box(g, w, 0.06, d, x, top + 0.03, z, m); b.castShadow = false; return b; };
  for (let z = -70; z < 74; z += 12) line(0.5, 7, 3, z); // middle of the runway
  for (const x of [-8.5, 15]) line(0.35, 140, x, 0);
  for (const x of [-4, 9.5]) line(0.5, 74, x, 38, M.steel); // catapults
  for (const z of [-62, -54, -46, -38]) line(24, 0.22, 3, z, M.steel); // cables
  for (let i = 0; i < 6; i++) line(2, 5, -5 + i * 3.3, -76); // stripes at the back
  line(9, 9, -13.5, -30, M.concrete); line(7, 3, 3, 70, mark);
  // The island: bridge, funnel, mast, and radar
  box(g, 5.6, 7, 25, -15.5, top + 3.5, 15, body); box(g, 6, 3.4, 11, -15.5, top + 8.6, 20, body); box(g, 6.1, 1, 11.1, -15.5, top + 9.2, 20, M.glass); box(g, 6.8, 0.4, 12, -15.5, top + 10.4, 20, body);
  box(g, 4, 5, 6, -15.5, top + 9, 8, body); box(g, 4.1, 1.2, 6.1, -15.5, top + 10.6, 8, mark); box(g, 3.4, 0.4, 5.4, -15.5, top + 11.6, 8, M.track);
  tube(g, 0.25, 0.4, 13, -15.5, top + 16, 16, M.steel, "y"); box(g, 6, 0.25, 0.25, -15.5, top + 18.5, 16, M.steel); box(g, 0.1, 1.8, 3, -15.5, top + 21, 14.4, mark);
  const radar = new T.Group(); radar.position.set(-15.5, top + 12, 23); g.add(radar); box(radar, 5.5, 1.7, 0.4, 0, 0.6, 0, M.steel);
  for (const z of [40, -58]) { box(g, 4, 1.4, 5, 17, top - 0.8, z, body); tube(g, 0.9, 1.1, 1, 17, top + 0.6, z, M.steel, "y"); for (const s of [-1, 1]) tube(g, 0.12, 0.12, 3.4, 17 + s * 0.35, top + 2, z + 1, M.steel).rotation.x = Math.PI / 2 - 0.7; } // flak guns
  for (const s of [-1, 1]) box(g, 0.2, 2.4, 14, s * 13.05, 6, -10, mark);
  const turrets = CONFIG.carrier.guns.spots.map(([x, y, z]) => { // small guns on platforms along the sides
    box(g, 6, 0.6, 7, x - Math.sign(x) * 1.5, y - 1, z, body); box(g, 5, 2.6, 4, x - Math.sign(x) * 4, y - 2.6, z, body);
    const t = new T.Group(), guns = new T.Group(); t.position.set(x, y, z); g.add(t); t.add(guns); guns.position.set(0, 0.2, 0.8);
    box(t, 2.2, 1.5, 2.6, 0, 0, -0.2, body); box(t, 1.4, 0.08, 1.2, 0, 0.8, -0.3, mark); tube(guns, 0.13, 0.18, 3.4, 0, 0, 1.9, M.steel);
    return { t, guns, kick: 0 };
  });
  return { g, turrets, radar };
}
// A long round hull that is mostly under the water, with a tower, a small deck, and a periscope
function submarineModel(team, body) {
  const g = new T.Group(), mark = M.teams[team], ball = (r, x, y, z, m, sx, sy, sz) => { const o = new T.Mesh(new T.SphereGeometry(r, 20, 14), m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  tube(g, 2.4, 2.4, 34, 0, 0, 1, body); ball(2.4, 0, 0, 18, body, 1, 1, 4.1); tube(g, 2.4, 0.5, 11, 0, 0.1, -21.5, body); // tube: the first size is the front
  box(g, 2.3, 0.7, 44, 0, 2.35, 0.5, M.deck); box(g, 1.3, 0.5, 5, 0, 2.3, 24, M.deck); for (let z = -19; z < 22; z += 2) box(g, 2.1, 0.06, 0.18, 0, 2.73, z, M.track);
  box(g, 2, 3.1, 7, 0, 4, 2.5, body); tube(g, 1, 1, 3.1, 0, 4, 6, body, "y"); tube(g, 1, 1, 3.1, 0, 4, -1, body, "y"); box(g, 2.3, 0.25, 7.4, 0, 5.55, 2.5, M.steel); box(g, 2.06, 0.9, 2.2, 0, 4.6, 2.2, mark); // the tower, with the team color
  for (const s of [-1, 1]) { box(g, 0.06, 0.9, 7, s * 1.1, 6.05, 2.5, M.steel).visible = false; for (let z = -0.5; z < 6; z += 1.6) tube(g, 0.04, 0.04, 0.9, s * 1.08, 6.1, z, M.steel, "y"); tube(g, 0.04, 0.04, 6.4, s * 1.08, 6.55, 2.5, M.steel);
    box(g, 3.2, 0.2, 1.9, s * 3, 0, -23, body); box(g, 2.6, 0.2, 1.6, s * 3, 0.6, 19.5, body); tube(g, 0.3, 0.3, 0.3, s * 1, 0.5, 25.6, M.track); }
  box(g, 0.25, 4.2, 2.2, 0, 0.6, -24.6, body); tube(g, 0.05, 0.05, 27, 0, 4.4, -12, M.steel).rotation.x = Math.PI / 2 + 0.09; tube(g, 0.13, 0.13, 3.4, 0, 6.8, 0.6, M.steel, "y"); // rudder, wire, and a mast
  box(g, 0.1, 1, 1.7, 0, 7.6, -0.4, mark); tube(g, 0.05, 0.05, 1.6, 0, 7.4, 0.5, M.steel, "y");
  const scope = new T.Group(); scope.position.set(0, 0, 2.5); g.add(scope); tube(scope, 0.13, 0.16, 7, 0, 5.4, 0, M.steel, "y"); box(scope, 0.42, 0.5, 0.5, 0, 8.95, 0.05, M.steel); box(scope, 0.3, 0.26, 0.05, 0, 8.98, 0.32, M.glass);
  return { g, turrets: [], scope };
}
// The open parachute, above a soldier
function chuteModel(team) {
  const g = new T.Group(), n = 16;
  for (let i = 0; i < n; i++) { const s = new T.Mesh(new T.SphereGeometry(3.3, 3, 7, i / n * Math.PI * 2, Math.PI * 2 / n, 0, 1.35), i % 4 ? chuteCloth() : M.teams[team]); s.scale.y = 0.72; s.position.y = 5.1; s.castShadow = true; g.add(s); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, top = new T.Vector3(Math.sin(a) * 3.2, 5.6, Math.cos(a) * 3.2), low = new T.Vector3(Math.sin(a) * 0.2, 1.5, Math.cos(a) * 0.2), line = tube(g, 0.012, 0.012, top.distanceTo(low), 0, 0, 0, M.paint, "y"); line.position.copy(top).add(low).multiplyScalar(0.5); line.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), top.clone().sub(low).normalize()); }
  return g;
}
let cloth; const chuteCloth = () => cloth = cloth || new T.MeshLambertMaterial({ color: 0xe4e0d0, side: T.DoubleSide });
function soldierModel(team, body, type) {
  const g = new T.Group(), arms = new T.Group(), rifle = new T.Group(), launcher = new T.Group(), mark = M.teams[team], legs = [-1, 1].map(s => { const leg = new T.Group(); leg.position.set(s * 0.104, 0.88, 0); g.add(leg); return leg; });
  arms.position.y = 1.4; g.add(arms); arms.add(rifle, launcher);
  ready("soldier", g, null, null, body, mark, { hull: g, legR: legs[0], legL: legs[1], arms, rifle });
  tube(g, 0.138, 0.146, 0.04, 0, 1.745, 0.01, mark, "y").scale.z = 1.15; box(g, 0.34, 0.28, 0.06, 0, 1.24, -0.19, mark); // team colors on the helmet and the back
  tube(launcher, 0.09, 0.09, 1.4, -0.3, 0.2, 0.2, M.steel); tube(launcher, 0.1, 0.14, 0.3, -0.3, 0.2, -0.6, M.track); box(launcher, 0.04, 0.16, 0.06, -0.3, 0.06, 0.4, M.wood); launcher.visible = false;
  if (type === "marksman" || type === "sniper") { // extra parts, lined up with the gun, which points a little down and inward
    const on = new T.Group(); on.position.set(-0.123, 0.01, 0); on.rotation.set(0.053, 0.054, 0); rifle.add(on);
    if (type === "marksman") { tube(on, 0.013, 0.015, 0.34, 0, 0, 1.14, M.steel); tube(on, 0.024, 0.024, 0.2, 0, 0.115, 0.4, M.steel); box(on, 0.03, 0.05, 0.08, 0, 0.08, 0.4, M.track); }
    else { // a long barrel, a big scope, a wooden front, and folded legs
      tube(on, 0.015, 0.02, 0.6, 0, 0, 1.22, M.steel); tube(on, 0.028, 0.028, 0.09, 0, 0, 1.5, M.steel); tube(on, 0.026, 0.026, 0.34, 0, 0.13, 0.42, M.steel); tube(on, 0.04, 0.03, 0.1, 0, 0.13, 0.62, M.steel); tube(on, 0.034, 0.034, 0.06, 0, 0.13, 0.25, M.steel);
      for (const z of [0.36, 0.5]) box(on, 0.03, 0.07, 0.03, 0, 0.09, z, M.track); box(on, 0.062, 0.055, 0.5, 0, -0.015, 0.76, M.wood); for (const s of [-1, 1]) tube(on, 0.009, 0.009, 0.3, s * 0.03, -0.04, 0.98, M.steel);
    }
  }
  if (type === "paratrooper") { // a parachute bag, straps, and a short gun with a long round of bullets
    box(g, 0.36, 0.42, 0.17, 0, 1.22, -0.27, M.tent); box(g, 0.28, 0.17, 0.12, 0, 1.08, 0.2, M.tent); for (const s of [-1, 1]) box(g, 0.05, 0.5, 0.03, s * 0.12, 1.28, 0.165, M.wood);
    const on = new T.Group(); on.position.set(-0.123, 0.01, 0); on.rotation.set(0.053, 0.054, 0); rifle.add(on); tube(on, 0.055, 0.055, 0.05, 0, -0.09, 0.52, M.steel); box(on, 0.03, 0.2, 0.04, 0, -0.12, 0.52, M.track);
  }
  return { g, legs, arms, rifle, launcher, stride: 0 };
}
function makeModel(type, team, paint) {
  requestModel(type);
  const kind = (CONFIG.vehicles[type] || CONFIG.landing[type] || CONFIG.carrier).kind, body = paint ? paintMaterial(paint, type) : (kind === "tank" ? M.bodies : M.planes)[team], m = kind === "tank" ? tankModel(team, body, type) : kind === "soldier" ? soldierModel(team, body, type) : type === "carrier" ? carrierModel(team, body) : type === "battleship" ? battleshipModel(team, body) : type === "submarine" ? submarineModel(team, body) : kind === "ship" ? shipModel(team, body) : planeModel(team, body, type);
  m.key = paintKey(paint);
  m.temporary = !!READY[type] && !MODELS[type];
  if (paint) m.own = body;
  if (!m.temporary && wingTips[type] && !BOMBERS[type]) wingLights(m.g, type);
  if (!m.temporary) addFlags(m, type, body); // flag positions are cached from the detailed geometry
  if (paint && !body.userData.original) { fitPattern(m.g, body, { soldier: 1.6, ship: 14 }[kind] || 5); }
  join(m.g); m.kind = kind;
  return m;
}
function dropModel(m) {
  m.g.removeFromParent(); m.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.userData.whole) o.userData.whole.dispose(); if (o.isInstancedMesh) o.dispose(); });
  if (m.glow) m.glow.forEach(f => f.material.dispose());
  if (m.own) { if (m.own.map && !m.own.map.userData.shared) m.own.map.dispose(); m.own.dispose(); }
}
// How much room a model needs while it turns: its middle, and how far it reaches from there at each height.
function roomFor(m, kind) {
  const spots = [], p = new T.Vector3(), at = new T.Matrix4(), one = new T.Matrix4();
  m.g.updateMatrixWorld(true); const home = m.g.matrixWorld.clone().invert();
  m.g.traverseVisible(o => {
    const v = o.isMesh && o.geometry.attributes.position; if (!v) return;
    for (let n = 0; n < (o.isInstancedMesh ? o.count : 1); n++) {
      at.multiplyMatrices(home, o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(n, one); at.multiply(one); }
      for (let i = 0; i < v.count; i++) { p.fromBufferAttribute(v, i).applyMatrix4(at); spots.push([p.x, p.y, p.z]); }
    }
  });
  const ends = (list, k) => list.reduce((e, s) => [Math.min(e[0], s[k]), Math.max(e[1], s[k])], [Infinity, -Infinity]), middle = e => (e[0] + e[1]) / 2;
  let [low, high] = ends(spots, 1);
  if (kind === "tank") for (; high > low + 1; high -= 0.1) { // a thin antenna may stick out of the picture
    const slice = spots.filter(s => s[1] <= high && s[1] > high - 0.25), wide = k => { const e = ends(slice, k); return e[1] - e[0]; };
    if (slice.length && Math.max(wide(0), wide(2)) > 0.2) break;
  }
  const x = middle(ends(spots, 0)), z = middle(ends(spots, 2)), y = (low + high) / 2, rings = [], step = (high - low) / 24 || 1;
  for (const s of spots) if (s[1] <= high) { const i = Math.min(23, Math.floor((s[1] - low) / step)), r = Math.hypot(s[0] - x, s[2] - z); const g = rings[i] = rings[i] || { r: 0, from: s[1] - y, to: s[1] - y }; g.r = Math.max(g.r, r); g.from = Math.min(g.from, s[1] - y); g.to = Math.max(g.to, s[1] - y); }
  return { x, y, z, rings: rings.filter(Boolean).flatMap(({ r, from, to }) => [{ r, y: from }, { r, y: to }]) };
}
// How far away the camera must be to see all of it, whichever way it is turned, and how much to move the picture so it is in the middle.
// up: how high the camera looks from.
function farEnough(room, up, aspect) {
  const tall = Math.tan(shop.c.fov * Math.PI / 360) * 0.94, wide = tall * aspect, sin = Math.sin(up), cos = Math.cos(up), spots = []; // 0.94 leaves a small edge
  for (const { r, y } of room.rings) for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, z = Math.cos(a) * r; spots.push([Math.abs(Math.sin(a) * r), y * cos - z * sin, y * sin + z * cos]); }
  let near = Math.max(...spots.map(s => s[2])) + 0.2, far = near + 2000, shift = 0;
  for (let n = 0; n < 24; n++) { // try closer and farther until it just fits
    const mid = (near + far) / 2; let side = 0, top = -Infinity, low = Infinity;
    for (const [x, y, z] of spots) { const d = mid - z; side = Math.max(side, x / d); top = Math.max(top, y / d); low = Math.min(low, y / d); }
    if (side <= wide && top - low <= tall * 2) { far = mid; shift = (top + low) / 2; } else near = mid;
  }
  return { far, shift };
}
// The spinning vehicle in the paint shop and the vehicle menu.
let shop = null;
// close: zoom (1 is normal), turn, how far to turn it now, and tilt, how high to look from (0 is level, less is from below). fit: make it as big as the canvas allows. size: for a canvas that is not on the page
// Gives back true once the detailed model is showing, not just the simple shape used while it downloads.
function preview(canvas, type, paint, dt, close = { zoom: 1, turn: dt * 0.5 }) {
  const kind = CONFIG.vehicles[type].kind;
  if (!shop) {
    const s = new T.Scene(), c = new T.PerspectiveCamera(32, 1, 0.1, 600), l = new T.DirectionalLight(0xfff0d0, 2.4);
    l.position.set(6, 10, 8); s.add(new T.HemisphereLight(0xdcecf5, 0xb8b4a0, 1.9), l); l.intensity = 4; shop = { s, c, spin: 0.7 };
  }
  const key = type + paintKey(paint);
  if (shop.key !== key || (shop.m.temporary && MODELS[type])) { if (shop.m) dropModel(shop.m); shop.m = makeModel(type, 0, { ...paint }); shop.room = null; shop.key = key; shop.s.add(shop.m.g); }
  const [w, h] = close.size || [canvas.clientWidth, canvas.clientHeight];
  if (!w || !h) return;
  shop.c.aspect = w / h; shop.c.zoom = close.zoom;
  shop.c.updateProjectionMatrix();
  shop.spin += close.turn; shop.m.g.rotation.y = shop.spin;
  const up = close.tilt ?? 0.44, d = { tank: 16, plane: BOMBERS[type] ? 31 : 18, soldier: 5.2, ship: type === "battleship" ? 205 : type === "submarine" ? 100 : 112 }[kind], mid = { tank: 1.3, plane: BOMBERS[type] ? 1 : 0, soldier: 0.95, ship: type === "battleship" ? 10 : type === "submarine" ? 1 : 5 }[kind]; shop.c.position.set(0, mid + Math.sin(up) * d, Math.cos(up) * d); shop.c.lookAt(0, mid, 0);
  shop.m.g.position.set(0, 0, 0);
  if (close.fit) {
    const room = shop.room = shop.room || roomFor(shop.m, kind), { far, shift } = farEnough(room, up, shop.c.aspect), sin = Math.sin(shop.spin), cos = Math.cos(shop.spin);
    shop.m.g.position.set(-room.x * cos - room.z * sin, -room.y, room.x * sin - room.z * cos); // turn around its middle
    shop.c.position.set(0, Math.sin(up) * far, Math.cos(up) * far); shop.c.lookAt(0, 0, 0);
    const see = shop.c.projectionMatrix; see.elements[9] += shift * see.elements[5]; shop.c.projectionMatrixInverse.copy(see).invert();
  }
  // Share the battle's WebGL context and copy the preview before the frame ends.
  const view = renderer.domElement;
  const ratio = Math.min(renderer.getPixelRatio(), view.width / w, view.height / h);
  const width = Math.max(1, Math.floor(w * ratio)), height = Math.max(1, Math.floor(h * ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  shop.s.environment = scene.environment;
  if (!shop.s.background) shop.s.background = new T.Color(0x6b6061);
  const viewport = renderer.getViewport(new T.Vector4());
  const scissor = renderer.getScissor(new T.Vector4());
  const enabled = renderer.getScissorTest();
  const scale = renderer.getPixelRatio();
  try {
    renderer.setViewport(0, 0, width / scale, height / scale);
    renderer.setScissor(0, 0, width / scale, height / scale);
    renderer.setScissorTest(true);
    renderer.render(shop.s, shop.c);
    canvas.getContext("2d").drawImage(view, 0, view.height - height, width, height, 0, 0, width, height);
  } finally {
    renderer.setViewport(viewport);
    renderer.setScissor(scissor);
    renderer.setScissorTest(enabled);
  }
  return !shop.m.temporary;
}
// A small picture of a vehicle in this paint, for its card. Gives back a canvas, or null while the detailed model is not here yet.
let photo = null;
function picture(type, paint) {
  if (READY[type] && !MODELS[type]) return null;
  const kind = CONFIG.vehicles[type].kind, spin = shop ? shop.spin : 0.7, old = shop && shop.m && shop.key !== type + paintKey(paint) ? { m: shop.m, key: shop.key, room: shop.room } : null;
  if (old) { old.m.g.visible = false; shop.m = null; } // put the vehicle in the big view aside for a moment
  photo = photo || document.createElement("canvas");
  preview(photo, type, paint, 0, { fit: true, zoom: 1, turn: 0.7 - spin, tilt: kind === "soldier" ? 0.12 : 0.32, size: [1280, 720] });
  shop.spin = spin;
  if (old) { dropModel(shop.m); old.m.g.visible = true; Object.assign(shop, old); }
  // Find the vehicle in the big picture, and cut out a 16:9 piece around it
  const w = photo.width, h = photo.height, d = photo.getContext("2d").getImageData(0, 0, w, h).data;
  let l = w, r = 0, t = h, b = 0;
  for (let y = 0; y < h; y++) { let some = 0; for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 12) { some++; l = Math.min(l, x); r = Math.max(r, x); } } if (some > (CONFIG.vehicles[type].heli ? 2 : 9)) { t = Math.min(t, y); b = Math.max(b, y); } } // thin antennas may stick out of the picture
  const wide = Math.max((r - l) * 1.1, (b - t) * 1.14 * 16 / 9), high = wide * 9 / 16, p = Object.assign(document.createElement("canvas"), { width: 384, height: 216 }), g = p.getContext("2d");
  g.fillStyle = `rgb(${d[0]},${d[1]},${d[2]})`; g.fillRect(0, 0, 384, 216); g.imageSmoothingQuality = "high";
  g.drawImage(photo, (l + r - wide) / 2, (t + b - high) / 2, wide, high, 0, 0, 384, 216);
  return p;
}

// ---------------- Vehicles ----------------
// The shape of each tank. They are all about the same size, so none is easier to hit. Each returns its barrel.
// Small boxes stuck together as one shape: [wide, high, long, x, y, z, turned around the axle]
function blocks(list) {
  const parts = list.map(([w, h, d, x, y, z, turn]) => new T.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z).rotateX(turn || 0)), all = new T.BufferGeometry();
  for (const [name, n] of [["position", 3], ["normal", 3], ["uv", 2]]) all.setAttribute(name, new T.Float32BufferAttribute(parts.flatMap(p => [...p.attributes[name].array]), n));
  return all;
}
// Each track is a loop of separate links around the wheels, so it can roll. LINK: about how long one link is.
const LINK = 0.4, SPOKES = 5;
const linkShape = step => blocks([[0.66, 0.07, step * 0.88, 0, 0, 0], [0.66, 0.06, 0.09, 0, 0.05, 0]]);
function tracks(g, wheels, radius, y) {
  const end = 2.9, high = 0.85, size = 0.34, turning = []; // the raised wheels at the front and back
  for (const s of [-1, 1]) {
    box(g, 0.5, 0.6, 5, s * 1.42, 0.78, 0, M.rubber); // dark inside
    for (const [z, up, r] of [...wheels.map(z => [z, y, radius]), [end, high, size], [-end, high, size]]) {
      tube(g, r, r, 0.7, s * 1.52, up, z, M.rubber, "x"); tube(g, r * 0.78, r * 0.78, 0.74, s * 1.52, up, z, M.steel, "x"); tube(g, r * 0.28, r * 0.34, 0.82, s * 1.52, up, z, M.rubber, "x");
      turning.push({ s, z, y: up, r });
    }
  }
  const spokes = blocks(Array.from({ length: SPOKES }, (_, i) => [0.78, 0.2, 0.2, 0, 0.55, 0, i / SPOKES * Math.PI * 2]));
  loops(g, [[end, high, size], [Math.max(...wheels), y, radius], [Math.min(...wheels), y, radius], [-end, high, size]].map(([z, up, r]) => [z, up, r + 0.04]), 1.5, LINK, linkShape, spokes, turning, M.road);
}
// Makes the moving parts. rounds: the wheels at the corners of the loop, as [forward, up, radius]. x: how far the track is from the middle. about: how long one link is.
function loops(g, rounds, x, about, link, wheel, turning, paint) {
  // The path is the tightest line around the wheels, from the front, over the top, and back underneath.
  const path = []; let long = 0;
  for (let i = 0; i <= 120; i++) {
    const a = i / 60 * Math.PI, c = Math.cos(a), n = Math.sin(a), far = q => q[0] * c + q[1] * n + q[2], o = rounds.reduce((m, q) => far(q) > far(m) ? q : m), p = { z: o[0] + c * o[2], y: o[1] + n * o[2] };
    if (i) long += Math.hypot(p.z - path[i - 1].z, p.y - path[i - 1].y); p.at = long; path.push(p);
  }
  const count = Math.round(long / about), step = long / count, links = new T.InstancedMesh(link(step), M.track, count * 2), wheels = new T.InstancedMesh(wheel, paint, turning.length);
  links.castShadow = links.receiveShadow = true; g.add(links, wheels);
  placeTracks(g.userData.tracks = { path, x, count, step, links, wheels, turning, rolled: [0, 0] });
}
// Puts every link and wheel where it belongs. rolled: how far the two tracks have moved, in meters.
function placeTracks(t) {
  const L = t.links.instanceMatrix.array, W = t.wheels.instanceMatrix.array;
  const put = (A, n, x, y, z, c, s, size, side) => A.set([side, 0, 0, 0, 0, c * size, s * size, 0, 0, -s * size * side, c * size * side, 0, x, y, z, 1], n * 16);
  for (let side = 0; side < 2; side++) {
    const first = ((-t.rolled[side] % t.step) + t.step) % t.step; let p = 0; // all links look the same, so moving by one link is enough
    for (let k = 0; k < t.count; k++) {
      const at = first + k * t.step; while (p < t.path.length - 2 && t.path[p + 1].at < at) p++;
      const a = t.path[p], b = t.path[p + 1], d = b.at - a.at, f = (at - a.at) / d;
      put(L, side * t.count + k, side ? t.x : -t.x, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f, (a.z - b.z) / d, (b.y - a.y) / d, 1, 1);
    }
  }
  t.turning.forEach((w, n) => { const a = t.rolled[w.s > 0 ? 1 : 0] / w.r; put(W, n, w.x || w.s * 1.52, w.y, w.z, Math.cos(a), Math.sin(a), w.size || w.r, w.s); });
  t.links.instanceMatrix.needsUpdate = t.wheels.instanceMatrix.needsUpdate = true;
}
// The tracks follow the ground: one side goes faster in a turn, and they run opposite ways when turning on the spot. Broken tracks lock.
function rollTracks(m, v, dt) {
  const t = m.g.userData.tracks, turn = m.yaw === undefined ? 0 : Math.atan2(Math.sin(v.yaw - m.yaw), Math.cos(v.yaw - m.yaw)) * 1.5; m.yaw = v.yaw;
  if (!t || !m.g.visible || v.broken.tracks) return;
  // Never more than 0.4 links in one picture, or fast tracks would seem to run backward, like wheels in old movies.
  const most = t.step * 0.4, move = [v.speed * dt + turn, v.speed * dt - turn].map(d => most * Math.tanh(d / most));
  if (Math.abs(move[0]) + Math.abs(move[1]) < 1e-4) return;
  t.rolled[0] += move[0]; t.rolled[1] += move[1];
  if (t.running) for (const animate of t.running) animate(t.rolled);
  else placeTracks(t);
}
// Ready-made models have their own links and wheels. This takes them out of the hull, so they can move. Without them, the tracks stay still.
const modelTracks = {};
const shape = a => { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(a.p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(a.n, 3)); return g; };
// Splits a part into pieces that don't touch each other
function pieces({ p }) {
  const up = Array.from({ length: p.length / 3 }, (_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map(), found = new Map();
  for (let i = 0; i < up.length; i++) { const key = [0, 1, 2].map(a => Math.round(p[i * 3 + a] * 200)).join(); if (seen.has(key)) up[top(i)] = top(seen.get(key)); else seen.set(key, i); if (i % 3) up[top(i)] = top(i - 1); }
  for (let i = 0; i < up.length; i++) {
    const k = top(i); if (!found.has(k)) found.set(k, { list: [], lo: [99, 99, 99], hi: [-99, -99, -99] });
    const f = found.get(k); f.list.push(i); for (let a = 0; a < 3; a++) { f.lo[a] = Math.min(f.lo[a], p[i * 3 + a]); f.hi[a] = Math.max(f.hi[a], p[i * 3 + a]); }
  }
  return [...found.values()].map(f => ({ ...f, mid: f.lo.map((l, a) => (l + f.hi[a]) / 2), size: f.lo.map((l, a) => f.hi[a] - l) }));
}
// Keep the supplied wheels and tread pieces in one draw call per mesh.
// Rotate each wheel around its own axle. Each tread follows its neighbours around the belt.
function movingParts(part, geometry) {
  const { p, n, where } = part, { position, normal } = geometry.attributes;
  const wheels = where === "rollers", groups = [];
  if (wheels) groups.push(...pieces(part));
  else {
    // Each exported cleat has 20 triangles and each pad has 8. Adjacent pads can touch.
    const stride = where === "cleats" ? 60 : 24;
    for (let i = 0; i < p.length / 3; i += stride) {
      const list = Array.from({ length: stride }, (_, j) => i + j);
      const mid = [0, 1, 2].map(a => list.reduce((sum, j) => sum + p[j * 3 + a], 0) / stride);
      groups.push({ list, mid });
    }
  }
  const paths = [-1, 1].map(side => {
    const row = groups.filter(f => Math.sign(f.mid[0]) === side);
    if (!wheels) {
      const angle = f => Math.atan2(f.mid[1] - .56, f.mid[2]);
      row.sort((a, b) => angle(a) - angle(b));
      row.forEach((f, i) => {
        const a = row[(i + row.length - 1) % row.length].mid, b = row[(i + 1) % row.length].mid;
        f.tangent = Math.atan2(b[1] - a[1], b[2] - a[2]);
      });
    }
    return row;
  });
  return rolled => {
    paths.forEach((row, side) => {
      const phase = rolled[side] / .2, step = Math.floor(phase), fraction = phase - step;
      row.forEach((f, i) => {
        const [, y, z] = f.mid;
        let dy = y, dz = z, angle;
        if (wheels) angle = rolled[side] / (f.size[1] / 2);
        else {
          const j = ((i + step) % row.length + row.length) % row.length;
          const a = row[j], b = row[(j + 1) % row.length];
          dy = a.mid[1] + (b.mid[1] - a.mid[1]) * fraction;
          dz = a.mid[2] + (b.mid[2] - a.mid[2]) * fraction;
          angle = a.tangent + Math.atan2(Math.sin(b.tangent - a.tangent), Math.cos(b.tangent - a.tangent)) * fraction - f.tangent;
        }
        const c = Math.cos(angle), s = Math.sin(angle);
        for (const v of f.list) {
          const k = v * 3 + 1, h = p[k] - y, l = p[k + 1] - z;
          position.array[k] = dy + h * c + l * s;
          position.array[k + 1] = dz + l * c - h * s;
          normal.array[k] = n[k] * c + n[k + 1] * s;
          normal.array[k + 1] = n[k + 1] * c - n[k] * s;
        }
      });
    });
    position.needsUpdate = normal.needsUpdate = true;
  };
}
function findTracks(parts) {
  const track = parts.find(q => q.where === "hull" && q.paint === "track"), rubber = parts.find(q => q.where === "hull" && q.paint === "rubber"); if (!track || !rubber) return false;
  const links = pieces(track).filter(f => Math.abs(f.mid[0]) > 1 && f.size[0] > 0.5 && f.size[0] < 1 && f.size[1] < 0.8 && f.size[2] < 0.9 && f.hi[1] < 1.5), wheels = pieces(rubber).filter(f => Math.abs(f.mid[0]) > 1 && f.size[1] > 0.4 && Math.abs(f.size[1] / f.size[2] - 1) < 0.25);
  if (links.length < 20 || wheels.length < 4) return false;
  // One link and one wheel are enough to draw them all.
  const cut = (part, f) => ({ p: f.list.flatMap(i => [0, 1, 2].map(a => part.p[i * 3 + a] - f.mid[a])), n: f.list.flatMap(i => [...part.n.subarray(i * 3, i * 3 + 3)]) });
  const highest = Math.max(...links.map(f => f.mid[1])), lowest = Math.min(...links.map(f => f.mid[1])), front = Math.max(...links.map(f => f.mid[2])), back = Math.min(...links.map(f => f.mid[2])), r = (highest - lowest) / 2;
  const own = { link: cut(track, links.find(f => f.mid[1] > highest - 0.02)), wheel: cut(rubber, wheels.find(f => f.mid[0] > 0)), x: Math.abs(links[0].mid[0]), rounds: [[front - r, lowest + r, r], [back + r, lowest + r, r]],
    about: (2 * (front - back - 2 * r) + 2 * Math.PI * r) / (links.length / 2), turning: wheels.map(f => ({ s: Math.sign(f.mid[0]), x: f.mid[0], y: f.mid[1], z: f.mid[2], r: f.size[1] / 2, size: 1 })) };
  for (const [part, gone] of [[track, links], [rubber, wheels]]) { const out = new Set(gone.flatMap(f => f.list)), keep = (_, k) => !out.has(k / 3 | 0); part.p = part.p.filter(keep); part.n = part.n.filter(keep); if (!part.p.length) parts.splice(parts.indexOf(part), 1); }
  return own;
}
// Vehicles that use a ready-made model from js/models. Take one out of this list to get its old blocky look back (except the Sherman, which has no old look).
// hull and turret: where the team marks go. No turret mark: the flag goes there instead. antenna: where the radio antenna stands, if the model has none. tracks: gives it the usual tracks, if the model has none that roll.
const heliRack = (x, y, n = 4) => [[-0.17, -0.18], [0.17, -0.18], [-0.17, -0.42], [0.17, -0.42], [0, -0.64]].slice(0, n).map(([a, b]) => [x + a, y + b, 0]); // where a helicopter's missiles hang
const READY = {
  // up: how high the turret sits, if not the usual 2.5. roll: moving tracks with the model's own wheel. x: how far the tracks are from the middle. wheels: [forward, up, radius], and ends: the same for the raised wheels at the front and back.
  sherman: { up: 2.4, hull: [1.76, 1.75, -0.9], antenna: [-0.6, 0.4, -0.7], roll: { x: 1.45, wheels: [[2.21, 0.37, 0.27], [1.28, 0.37, 0.27], [0.66, 0.37, 0.27], [-0.28, 0.37, 0.27], [-0.95, 0.37, 0.27], [-1.89, 0.37, 0.27]], ends: [[2.72, 0.82, 0.3], [-2.64, 0.77, 0.3]] } },
  t90: { up: 2.1, hull: [1.88, 1.2, -0.9], antenna: [-0.6, 0.35, -0.8], roll: { x: 1.42, wheels: [[2.37, 0.5, 0.44], [1.47, 0.5, 0.44], [0.57, 0.5, 0.44], [-0.33, 0.5, 0.44], [-1.23, 0.5, 0.44], [-2.13, 0.5, 0.44]], ends: [[3.1, 0.83, 0.31], [-2.85, 0.86, 0.33]] } },
  abrams: { up: 2.05, hull: [1.84, 1.35, -0.9] },
  leclerc: { up: 2.1, hull: [1.87, 1.3, -0.9], tracks: [[-2.05, -1.23, -0.41, 0.41, 1.23, 2.05], 0.37, 0.48] },
  type10: { up: 1.9, hull: [1.82, 0.98, -0.9], antenna: [-0.6, 0.3, -1.2], roll: { x: 1.48, wheels: [[1.95, 0.33, 0.28], [0.96, 0.33, 0.28], [0.09, 0.33, 0.28], [-0.68, 0.33, 0.28], [-1.51, 0.33, 0.28]], ends: [[2.71, 0.4, 0.24], [-2.24, 0.48, 0.32]] } },
  panzer: { up: 2.4, hull: [1.48, 1.7, 0.2], antenna: [-0.75, 0.2, -0.6], roll: { x: 1.54, wheels: [[2.03, 0.35, 0.27], [1.47, 0.35, 0.27], [0.91, 0.35, 0.27], [0.34, 0.35, 0.27], [-0.22, 0.35, 0.27], [-0.78, 0.35, 0.27], [-1.35, 0.35, 0.27], [-1.91, 0.35, 0.27]], ends: [[2.63, 0.84, 0.37], [-2.65, 0.77, 0.33]] } },
  challenger2: { up: 2.05, hull: [1.9, 1.3, -0.9], antenna: [-0.8, 0.45, -1.6], roll: { x: 1.53, wheels: [[1.94, 0.36, 0.29], [1.21, 0.36, 0.29], [0.49, 0.36, 0.29], [-0.35, 0.36, 0.29], [-1.11, 0.36, 0.29], [-1.91, 0.36, 0.29]], ends: [[2.75, 0.64, 0.26], [-2.57, 0.65, 0.22]] } },
  hellcat: { up: 2.1, hull: [1.88, 1.35, 0.6], roll: { x: 1.57, wheels: [[1.83, 0.41, 0.41], [0.91, 0.41, 0.41], [0.0, 0.41, 0.41], [-0.94, 0.41, 0.41], [-1.83, 0.41, 0.41]], ends: [[2.47, 0.5, 0.34], [-2.47, 0.51, 0.34]] } },
  type90: { up: 1.95, hull: [1.88, 1.3, -0.9], antenna: [-0.8, 0.3, -1.4], roll: { x: 1.52, wheels: [[2.0, 0.37, 0.32], [1.15, 0.37, 0.32], [0.31, 0.37, 0.32], [-0.37, 0.37, 0.32], [-1.3, 0.37, 0.32], [-2.1, 0.37, 0.32]], ends: [[2.92, 0.71, 0.31], [-2.75, 0.71, 0.3]] } },
  su100: { up: 2.05, hull: [1.88, 1.35, 1.2], roll: { x: 1.43, wheels: [[2.07, 0.58, 0.48], [1.07, 0.58, 0.48], [0.06, 0.58, 0.48], [-0.96, 0.58, 0.48], [-1.95, 0.58, 0.48]], ends: [[2.93, 0.8, 0.28], [-2.84, 0.75, 0.37]] } },
  type99: { up: 1.75, hull: [1.88, 1.25, -0.9], antenna: [-0.6, 0.4, -1.2], roll: { x: 1.58, wheels: [[2.46, 0.39, 0.35], [1.7, 0.39, 0.35], [0.66, 0.39, 0.35], [-0.39, 0.39, 0.35], [-1.44, 0.39, 0.35], [-2.25, 0.39, 0.35]], ends: [[3.12, 0.66, 0.25], [-3.12, 0.66, 0.29]] } },
  k2: { up: 2.05, hull: [1.93, 1.1, -0.9], antenna: [-0.95, 0.24, -1.7], roll: { x: 1.5, wheels: [[2.0, 0.46, 0.4], [1.2, 0.46, 0.4], [0.4, 0.46, 0.4], [-0.4, 0.46, 0.4], [-1.2, 0.46, 0.4], [-2.0, 0.46, 0.4]], ends: [[2.8, 0.74, 0.32], [-2.85, 0.74, 0.33]] } },
  challenger3: { up: 1.92, hull: [1.89, 1.05, -0.9], antenna: [-0.95, 0.5, -2.2], roll: { x: 1.49, wheels: [[2.02, 0.42, 0.35], [1.21, 0.42, 0.35], [0.42, 0.42, 0.35], [-0.45, 0.42, 0.35], [-1.26, 0.42, 0.35], [-2.15, 0.42, 0.35]], ends: [[2.85, 0.72, 0.27], [-2.85, 0.68, 0.32]] } },
  type96: { up: 2, hull: [1.93, 1.1, -0.9], antenna: [-0.7, 0.1, -1.0], roll: { x: 1.5, wheels: [[1.9, 0.44, 0.38], [1.14, 0.44, 0.38], [0.38, 0.44, 0.38], [-0.38, 0.44, 0.38], [-1.14, 0.44, 0.38], [-1.9, 0.44, 0.38]], ends: [[2.6, 0.72, 0.3], [-2.6, 0.74, 0.32]] } },
  challenger1: { up: 2.05, hull: [1.93, 1.1, -0.9], antenna: [-1, 0.6, -1.5], roll: { x: 1.28, wheels: [[2.27, 0.45, 0.38], [1.43, 0.45, 0.38], [0.65, 0.45, 0.38], [-0.29, 0.45, 0.38], [-1.08, 0.45, 0.38], [-2.01, 0.45, 0.38]], ends: [[3.08, 0.69, 0.27], [-2.7, 0.69, 0.32]] } },
  amx30: { up: 2.05, hull: [1.88, 1.38, -1.7], antenna: [-0.7, 0.0, -1.0], roll: { x: 1.5, wheels: [[1.95, 0.5, 0.45], [0.97, 0.5, 0.45], [0.0, 0.5, 0.45], [-0.97, 0.5, 0.45], [-1.95, 0.5, 0.45]], ends: [[2.65, 0.8, 0.3], [-2.7, 0.8, 0.32]] } },
  jagdpanther: { up: 2, hull: [1.94, 1.12, -0.5], roll: { x: 1.5, wheels: [[2.04, 0.5, 0.43], [0.87, 0.5, 0.43], [-0.3, 0.5, 0.43], [-1.47, 0.5, 0.43]], ends: [[2.85, 0.78, 0.34], [-2.75, 0.76, 0.32]] } },
  tiger: { up: 2.25, hull: [1.66, 1.62, -0.6], antenna: [-0.8, 0.25, -1.0], roll: { x: 1.5, wheels: [[2.11, 0.51, 0.42], [1.02, 0.51, 0.42], [-0.08, 0.51, 0.42], [-1.19, 0.51, 0.42]], ends: [[2.77, 0.82, 0.36], [-2.4, 0.55, 0.31]] } },
  is2: { up: 2.05, hull: [1.88, 1.1, -0.6], antenna: [-0.7, 0.2, -1.2], roll: { x: 1.5, wheels: [[1.95, 0.43, 0.36], [1.17, 0.43, 0.36], [0.39, 0.43, 0.36], [-0.39, 0.43, 0.36], [-1.17, 0.43, 0.36], [-1.95, 0.43, 0.36]], ends: [[2.65, 0.68, 0.29], [-2.75, 0.7, 0.32]] } },
  achilles: { up: 2.1, hull: [1.9, 1.18, -0.6], antenna: [-0.75, 0.3, -1.5], roll: { x: 1.5, wheels: [[1.95, 0.43, 0.36], [1.17, 0.43, 0.36], [0.39, 0.43, 0.36], [-0.39, 0.43, 0.36], [-1.17, 0.43, 0.36], [-1.95, 0.43, 0.36]], ends: [[2.65, 0.74, 0.31], [-2.65, 0.7, 0.3]] } },
  // tires: big wheels on the ground, and no tracks around them
  amx10: { up: 2.15, hull: [1.83, 1.42, -0.6], antenna: [-0.85, 0.3, -1.4], roll: { tires: true, x: 1.5, wheels: [[2.1, 0.62, 0.62], [0, 0.62, 0.62], [-2.1, 0.62, 0.62]], ends: [] } },
  asu85: { up: 1.98, hull: [1.8, 1.28, -0.9], roll: { x: 1.47, wheels: [[1.95, 0.46, 0.38], [1.17, 0.46, 0.38], [0.39, 0.46, 0.38], [-0.39, 0.46, 0.38], [-1.17, 0.46, 0.38], [-1.95, 0.46, 0.38]], ends: [[2.68, 0.74, 0.3], [-2.68, 0.72, 0.3]] } },
  m56: { up: 2.2, hull: [1.8, 1.3, -0.2], roll: { x: 1.46, wheels: [[1.8, 0.56, 0.5], [0.6, 0.56, 0.5], [-0.6, 0.56, 0.5], [-1.8, 0.56, 0.5]], ends: [[2.6, 0.78, 0.31], [-2.55, 0.68, 0.3]] } },
  type89: { up: 2.02, hull: [1.92, 1.2, -0.9], antenna: [-0.9, 0.3, -1.8], roll: { x: 1.5, wheels: [[1.95, 0.43, 0.36], [1.17, 0.43, 0.36], [0.39, 0.43, 0.36], [-0.39, 0.43, 0.36], [-1.17, 0.43, 0.36], [-1.95, 0.43, 0.36]], ends: [[2.65, 0.73, 0.3], [-2.65, 0.73, 0.3]] } },
  leopard2: { up: 2.05, hull: [1.92, 1.2, -0.9], antenna: [-0.8, 0.3, -1.9], roll: { x: 1.46, wheels: [[2.35, .39, .33], [1.52, .39, .33], [.77, .39, .33], [.03, .39, .33], [-.77, .39, .33], [-1.56, .39, .33], [-2.39, .39, .33]], ends: [[3.19, .81, .28], [-2.93, .81, .31]] } },
  k1: { up: 2, hull: [1.93, 1.1, -0.9], antenna: [-0.85, 0.2, -1.5], roll: { x: 1.5, wheels: [[1.9, 0.45, 0.39], [1.13, 0.45, 0.39], [0.36, 0.45, 0.39], [-0.41, 0.45, 0.39], [-1.18, 0.45, 0.39], [-1.95, 0.45, 0.39]], ends: [[2.6, 0.73, 0.31], [-2.7, 0.74, 0.32]] } },
  t34: { hull: [1.88, 1.36, -0.9], turret: [0.98, 0, 0], antenna: [-0.45, 0.05, -0.8], tracks: [[-2.1, -1.05, 0, 1.05, 2.1], 0.48, 0.56] },
  // Planes. mark: the team colors on the wing, if they are not already painted on the model. missiles: [how far to each side, up, forward]. engines: the same, and glow: how big the fire is.
  typhoon: { missiles: [[2.36, -0.72, -1.6], [3.45, -0.72, -2.2]], engines: [[0.34, -0.11, -5.55]], glow: 0.24 },
  f35: { missiles: [[2.2, -0.35, -1.4], [3.1, -0.35, -1.9]], engines: [[0, -0.08, -5.22]], glow: 0.3 },
  f2: { missiles: [[2.44, -0.42, -1.1], [3.25, -0.42, -1.1]], engines: [[0, -0.06, -4.9]], glow: 0.25 },
  fa50: { missiles: [[1.9, -0.62, -1], [2.6, -0.62, -1.4]], engines: [[0, 0.1, -4.9]], glow: 0.2 },
  su57: { missiles: [[1.85, -0.5, -1.5], [2.55, -0.5, -1.95]], engines: [[0.82, -0.07, -5.4]], glow: 0.26 },
  f15j: { missiles: [[2.14, -0.5, -1.4], [2.75, -0.5, -1.5]], engines: [[0.43, -0.37, -4.25]], glow: 0.2 },
  kf21: { missiles: [[2.2, -0.3, -1.2], [3.1, -0.33, -1.6]], engines: [[0.47, 0, -4.95]], glow: 0.3 },
  j10: { missiles: [[1.9, -0.62, -2.1], [2.7, -0.6, -2.5]], engines: [[0, -0.05, -5.1]], glow: 0.34 },
  me262: { missiles: [[3.2, -0.72, 0.5], [4, -0.68, 0.3]], engines: [[2.28, -0.77, -0.6]], glow: 0.24, wheels: [[0, 3.4], [-1.2, 0.5], [1.2, 0.5]] },
  // props: a propeller on the nose, propSize times bigger than on the bombers
  zero: { missiles: [[2.3, -0.52, 0.9], [3.2, -0.43, 0.9]], engines: [], props: [[0, 0, 3.92]], propSize: 1.6, wheels: [[0, -3.6], [-1.7, 1.9], [1.7, 1.9]] },
  j35: { missiles: [[2, -0.2, -1.3], [2.8, -0.2, -1.8]], engines: [[0.53, -0.1, -4.95]], glow: 0.3 },
  kf16: { missiles: [[2.1, -0.27, -1.6], [2.9, -0.25, -2]], engines: [[0, -0.05, -5.1]], glow: 0.36, wheels: [[0, 1.6], [-1.05, -1.5], [1.05, -1.5]] },
  alphajet: { missiles: [[2, -0.13, -0.6], [3, -0.2, -1.1]], engines: [[0.62, -0.27, -2.6]], glow: 0.18 },
  tornado: { missiles: [[1.9, -0.05, -0.3], [2.9, -0.05, -0.8]], engines: [[0.33, 0.34, -4.26]], glow: 0.24, wheels: [[0, 3.1], [-0.75, -1], [0.75, -1]] },
  mirage2000: { missiles: [[1.5, -0.62, -1.8], [2.4, -0.6, -2.6]], engines: [[0, 0.35, -5.35]], glow: 0.34 },
  j20: { missiles: [[1.9, -0.3, -1.6], [2.7, -0.3, -2.3]], engines: [[0.42, -0.05, -5.2]], glow: 0.26 },
  // Helicopters. missiles: on both sides. rotors: [how high, how far forward, how long the blades are, how many, which way it turns]. tail: the small rotor [x, y, z, size, blades]. chin: where the gun turns [y, z, length] or [y, z, length, x]
  apache: { missiles: heliRack(1.85, -0.5), rotors: [[2.05, 0.1, 5.1, 4, 1]], tail: [0.34, 1.72, -6.05, 1, 4], chin: [-0.95, 2.45, 1.5] },
  viper: { missiles: heliRack(1.75, -0.58), rotors: [[2, 0, 4.8, 4, 1]], tail: [0.32, 1.62, -6.15, 0.95, 4], chin: [-0.72, 3.05, 1.2] },
  havoc: { missiles: heliRack(2.05, -0.58), rotors: [[2.2, 0, 5.5, 5, -1]], tail: [-0.38, 1.62, -6.15, 1.1, 4], chin: [-0.98, 3.1, 1.6] },
  alligator: { missiles: heliRack(2.15, -0.64), rotors: [[1.95, 0, 4.9, 3, 1], [2.9, 0, 4.9, 3, -1]], chin: [-0.62, 1.4, 1.7, -0.9] },
  ectiger: { missiles: heliRack(1.72, -0.6), rotors: [[1.95, 0, 4.7, 4, 1]], tail: [-0.32, 1.6, -6.05, 0.95, 3], chin: [-0.78, 2.9, 1.3] },
  z10: { missiles: heliRack(1.78, -0.58, 5), rotors: [[2.05, 0, 4.7, 5, 1]], tail: [-0.34, 1.66, -6.08, 1, 4], chin: [-0.92, 2.8, 1.3] },
  z19: { missiles: heliRack(1.6, -0.5, 3), rotors: [[1.95, 0, 4.3, 4, 1]], tail: [0, 0.62, -5.85, 0.6, 9], chin: [-0.8, 2.6, 1.1] },
  // swivel: the Harrier's four nozzles, which point down to hover
  harrier: { missiles: [[1.95, -0.25, -0.6], [2.75, -0.3, -1]], engines: [[0.85, 0.12, -0.75]], glow: 0.16, swivel: [[0.85, 0.12, -0.1], [0.9, 0.12, 1.5]], wheels: [[0, 2.6], [0, -1], [-3.5, -1.2], [3.5, -1.2]] },
  a10: { missiles: [[3.2, -0.6, 0.3], [4.2, -0.45, 0.1]], engines: [[0.88, 1.02, -3.05]], glow: 0.36 },
  mig29: { missiles: [[2.06, -0.46, -1], [2.65, -0.46, -1.5]], engines: [[0.54, -0.32, -4.7]], glow: 0.26 },
  rafale: { missiles: [[2.98, -0.62, -2], [4.05, -0.6, -2.5]], engines: [[0.72, -0.1, -5.5]], glow: 0.32 },
  f22: { missiles: [[2.2, -0.2, -1.3], [3.05, -0.2, -1.9]], engines: [[0.42, 0, -5.05]], glow: 0.14 },
  // A bomber: spins its own propellers. props: where they are. guns: the automatic ones, on top and underneath.
  leo451: { props: [[1.42, 0.05, 3.42]], guns: [[0.42, 0.1], [-1, -0.8]], tailGun: [-0.85, -4.2], wheels: [[0, -3.3], [-1.42, 1.3], [1.42, 1.3]] },
  haneul: { props: [], jets: [[0.82, 0.3, -2.8]], guns: [[0.7, -0.7], [-0.47, -0.7]], tailGun: [0.07, -4.9], wheels: [[0, 3.1], [-1.6, -0.3], [1.6, -0.3]] },
  g4m: { props: [[1.56, -0.22, 3.72]], guns: [[0.8, -0.6], [-0.6, -1.2]], tailGun: [0.05, -5.1], wheels: [[0, -4], [-1.55, 1.6], [1.55, 1.6]] },
  lancaster: { props: [[1.59, 0.09, 3.5], [3.52, 0.2, 3.25]], guns: [[0.75, -1.45], [-0.5, -1.6]], tailGun: [0.1, -4.4], wheels: [[0, -3.6], [-1.6, 1.5], [1.6, 1.5]] },
  he111: { props: [[1.02, -0.2, 4.35]], guns: [[0.75, 0.9], [-0.6, -0.2]], tailGun: [0, -4.8], wheels: [[0, -3.9], [-1, 1.8], [1, 1.8]] },
  tu95: { props: [[1.52, -0.06, 2.95], [2.93, -0.04, 2.15]], guns: [[0.35, 0.8], [-0.35, -1.5]], tailGun: [0.15, -5.4], wheels: [[0, 4.1], [-1.5, 0.8], [1.5, 0.8]] },
  h6: { props: [], jets: [[0.66, 0, -1.1]], guns: [[0.45, -0.7], [-0.4, -1]], tailGun: [0.25, -6.15], wheels: [[0, 3.6], [-1.6, -0.6], [1.6, -0.6]] }, // jets: where its engines blow fire
  b17: { props: [[1.3, -0.12, 2.68], [2.95, -0.12, 2.68]], guns: [[0.75, 1.75], [-0.42, 0.2]], tailGun: [-0.05, -4.45], wheels: [[0, 3.1], [-1.3, 1], [1.3, 1]] },
};
// Builds a vehicle from a ready-made model (see tools/convert-model.js). The hull, turret, and gun still move on their own.
const unpacked = {};
function ready(id, g, turret, gun, body, mark, more) { // more: groups for other parts
  const R = READY[id], data = MODELS[id];
  const parts = unpacked[id] ||= Object.keys(data).filter(k => k !== "unit" && k !== "skin").flatMap(where => Object.entries(data[where]).map(([paint, [p, n, u]]) => ({ where, paint, u: u && unpack(u, Uint16Array, 65535), p: unpack(p, Int16Array, data.unit), n: unpack(n, Int8Array, 127) })));
  const own = R && R.roll ? null : modelTracks[id] ??= findTracks(parts); if (own) loops(g, own.rounds, own.x, own.about, () => shape(own.link), shape(own.wheel), own.turning, M.rubber);
  const original = body.userData.original, places = more || { hull: g, turret, gun };
  if (data.rollers) Object.assign(places, { rollers: g, cleats: g, pads: g });
  if (R && R.roll) {
    const { x, wheels, ends } = R.roll, w = parts.find(p => p.where === "wheel"), all = [...wheels, ...ends], one = shape(w); if (w.u && original) one.setAttribute("uv", new T.BufferAttribute(w.u.slice(), 2)); else one.setAttribute("uv", new T.BufferAttribute(new Float32Array(w.p.length / 3 * 2), 2));
    loops(g, all.map(([z, y, r]) => [z, y, r + 0.05]), x, LINK, linkShape, one, [-1, 1].flatMap(s => all.map(([z, y, r]) => ({ s, x: s * x, y, z, r }))), original ? body : w.paint === "track" || R.roll.tires ? M.rubber : M.road);
    if (R.roll.tires) g.userData.tracks.links.count = 0;
  }
  const running = [];
  let last; for (const part of parts) {
    const { where, paint, p, n, u } = part;
    if (!places[where] || (paint === "decal" && !original)) continue; // small pictures that only belong to the original look
    const a = new T.BufferGeometry(); a.setAttribute("position", new T.BufferAttribute(p.slice(), 3)); a.setAttribute("normal", new T.BufferAttribute(n.slice(), 3)); a.setAttribute("uv", new T.BufferAttribute(original && u ? u.slice() : new Float32Array(p.length / 3 * 2), 2));
    last = new T.Mesh(a, paint === "body" || (original && paint !== "mark") ? body : paint === "mark" ? mark : M[paint]); last.castShadow = last.receiveShadow = true; places[where].add(last);
    if (where === "rollers" || where === "cleats" || where === "pads") {
      last.userData.movingTrack = true;
      running.push(movingParts(part, a));
    }
  }
  if (running.length) g.userData.tracks = { step: .2, rolled: [0, 0], running };
  return last;
}
const TANKS = {
  medium(g, turret, gun, body, mark) {
    box(g, 2.5, 0.85, 6.2, 0, 1.35, -0.1, body); box(g, 3.7, 0.35, 5.6, 0, 1.85, -0.3, body); box(g, 2.5, 0.25, 1.5, 0, 1.5, 3, body).rotation.x = 0.7;
    tracks(g, [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5], 0.42, 0.5);
    box(turret, 2.5, 0.85, 2.6, 0, 0, -0.1, body); box(turret, 1.8, 0.7, 0.9, 0, 0, -1.7, body); tube(turret, 0.45, 0.5, 0.35, 0.5, 0.58, -0.4, body, "y");
    for (const s of [-1, 1]) { box(g, 0.1, 0.35, 1.2, s * 1.87, 1.85, -1.4, mark); box(turret, 0.08, 0.4, 1.1, s * 1.28, 0, -0.3, mark); }
    box(gun, 1.1, 0.7, 0.5, 0, 0, 1.35, body); tube(gun, 0.22, 0.22, 0.5, 0, 0, 5.1, M.steel);
    return tube(gun, 0.13, 0.17, 3.9, 0, 0, 3.3, M.steel);
  },
  // Panzer IV: boxy, with armored skirts around the hull and turret, and lots of small wheels
  panzer(g, turret, gun, body, mark) {
    box(g, 2.4, 0.8, 6, 0, 1.2, -0.1, body); box(g, 3.5, 0.65, 4.5, 0, 1.83, -0.5, body); box(g, 2.4, 0.2, 1.4, 0, 1.62, 2.35, body).rotation.x = 0.15;
    tracks(g, [-2.52, -1.8, -1.08, -0.36, 0.36, 1.08, 1.8, 2.52], 0.31, 0.42);
    box(turret, 2, 0.85, 2.2, 0, 0, 0, body); box(turret, 1.7, 0.6, 0.7, 0, 0, -1.55, body); tube(turret, 0.38, 0.42, 0.45, 0, 0.6, -0.7, body, "y");
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) box(g, 0.07, 0.8, 1.2, s * 1.88, 1.5, -2.2 + i * 1.27, body);
      box(turret, 0.07, 0.75, 2.6, s * 1.3, 0, -0.5, body); box(turret, 0.5, 0.08, 0.08, s * 1.1, 0.2, 0.3, M.steel); box(turret, 0.5, 0.08, 0.08, s * 1.1, 0.2, -1.2, M.steel);
      box(g, 0.1, 0.35, 1, s * 1.9, 1.6, -0.93, mark); box(turret, 0.1, 0.4, 1, s * 1.31, 0, -0.6, mark);
    }
    box(gun, 1, 0.65, 0.45, 0, 0, 1.25, body); tube(gun, 0.21, 0.21, 0.2, 0, 0, 5.2, M.steel); tube(gun, 0.21, 0.21, 0.2, 0, 0, 5.55, M.steel);
    return tube(gun, 0.11, 0.15, 4.3, 0, 0, 3.4, M.steel);
  },
  // T-34: sloped sides, five big wheels, turret near the front, and fuel drums at the back
  t34(g, turret, gun, body, mark) {
    box(g, 2.4, 0.75, 5.8, 0, 1.15, -0.1, body); box(g, 2.6, 0.75, 4.5, 0, 1.8, -0.7, body); box(g, 3.1, 0.18, 2.1, 0, 1.6, 2.2, body).rotation.x = 0.68;
    tracks(g, [-2.4, -1.2, 0, 1.2, 2.4], 0.53, 0.55);
    tube(turret, 0.92, 1.3, 0.85, 0, 0, 0.25, body, "y").scale.z = 1.2; box(turret, 1.5, 0.6, 0.7, 0, -0.05, -1.2, body);
    for (const s of [-1, 1]) {
      box(g, 0.14, 0.95, 4.5, s * 1.52, 1.8, -0.7, body).rotation.z = s * 0.6; tube(turret, 0.33, 0.33, 0.1, s * 0.4, 0.47, 0, body, "y");
      tube(g, 0.25, 0.25, 1.2, s * 1.65, 2, -2.1, body); box(g, 0.16, 0.45, 1.2, s * 1.54, 1.82, 0.1, mark).rotation.z = s * 0.6; box(turret, 0.12, 0.35, 0.6, s * 0.76, 0, -1.2, mark);
    }
    box(gun, 0.8, 0.6, 0.6, 0, 0, 1.45, body);
    return tube(gun, 0.12, 0.15, 4.1, 0, 0, 3.6, M.steel);
  },
  // Hellcat: low and light, five big wheels, and a turret with no roof
  hellcat(g, turret, gun, body, mark) {
    box(g, 2.4, 0.7, 5.8, 0, 1.1, -0.1, body); box(g, 3.5, 0.5, 4.5, 0, 1.68, -0.75, body); box(g, 3.5, 0.16, 1.9, 0, 1.5, 2.2, body).rotation.x = 0.5;
    tracks(g, [-2.35, -1.18, 0, 1.18, 2.35], 0.47, 0.5);
    box(turret, 2.3, 0.1, 2.6, 0, -0.42, -0.2, M.steel); box(turret, 2.1, 0.85, 0.2, 0, 0, 1.1, body).rotation.x = -0.25; box(turret, 2.2, 0.75, 0.75, 0, 0.05, -1.65, body);
    for (const s of [-1, 1]) { box(turret, 0.14, 0.85, 2.5, s * 1.12, 0, -0.15, body).rotation.z = s * 0.14; box(turret, 0.12, 0.35, 1, s * 1.2, 0, -0.3, mark); box(g, 0.1, 0.3, 1.1, s * 1.77, 1.68, -1.6, mark); box(turret, 0.35, 0.35, 0.35, s * 0.55, 0.05, -0.5, M.track); }
    box(gun, 0.9, 0.6, 0.5, 0, 0, 1.35, body); tube(gun, 0.2, 0.2, 0.45, 0, 0, 5.6, M.steel);
    return tube(gun, 0.1, 0.14, 4.3, 0, 0, 3.5, M.steel);
  },
  // Jagdpanther: no turret. One big sloped body, overlapping wheels, and a very long gun
  jagdpanther(g, turret, gun, body, mark) {
    box(g, 2.4, 0.8, 6.3, 0, 1.1, 0, body); box(g, 3.6, 0.5, 5.4, 0, 1.75, -0.4, body);
    box(g, 2.7, 1.1, 2.7, 0, 2.5, -0.4, body); box(g, 2.9, 0.2, 2.75, 0, 2.23, 1.85, body).rotation.x = 0.78; box(g, 2.5, 0.2, 1.5, 0, 2.42, -2.05, body).rotation.x = -0.75;
    tracks(g, [-2.45, -1.75, -1.05, -0.35, 0.35, 1.05, 1.75, 2.45], 0.46, 0.5);
    for (const s of [-1, 1]) {
      box(g, 0.16, 1.2, 3.1, s * 1.5, 2.45, -0.4, body).rotation.z = s * 0.32; box(g, 0.08, 0.45, 5.2, s * 1.85, 1.4, -0.3, body);
      box(g, 0.12, 0.4, 1.2, s * 1.56, 2.5, -0.7, mark).rotation.z = s * 0.32; tube(g, 0.14, 0.14, 0.9, s * 0.5, 2.1, -3.05, M.steel, "y");
    }
    tube(g, 0.35, 0.38, 0.2, 0.7, 3.12, -0.9, body, "y");
    tube(gun, 0.36, 0.55, 0.9, 0, 0, 1.75, body); tube(gun, 0.24, 0.24, 0.25, 0, 0, 6.3, M.steel); tube(gun, 0.24, 0.24, 0.25, 0, 0, 6.7, M.steel);
    return tube(gun, 0.13, 0.18, 5, 0, 0, 4.4, M.steel);
  },
  // SU-100: no turret. A T-34 body with a tall cabin at the front, and a fat gun
  su100(g, turret, gun, body, mark) {
    box(g, 2.4, 0.75, 5.8, 0, 1.15, -0.1, body); box(g, 3.3, 0.55, 5, 0, 1.75, -0.5, body);
    box(g, 2.6, 1.05, 2.4, 0, 2.5, 0.3, body); box(g, 2.8, 0.2, 2.1, 0, 2.2, 2.2, body).rotation.x = 0.95;
    tracks(g, [-2.4, -1.2, 0, 1.2, 2.4], 0.53, 0.55);
    for (const s of [-1, 1]) { box(g, 0.16, 1.15, 2.6, s * 1.42, 2.45, 0.3, body).rotation.z = s * 0.25; box(g, 0.12, 0.4, 1.1, s * 1.5, 2.5, 0.2, mark).rotation.z = s * 0.25; for (const z of [-1.7, -2.6]) tube(g, 0.27, 0.27, 0.8, s * 1.45, 2.25, z, body); }
    tube(g, 0.5, 0.5, 0.95, -1.15, 2.75, 0, body, "y"); tube(g, 0.4, 0.45, 0.2, -1.15, 3.3, 0, body, "y");
    box(gun, 1.1, 0.8, 0.8, 0, 0, 1.7, body);
    return tube(gun, 0.16, 0.2, 5, 0, 0, 4.4, M.steel);
  },
};
// Modern tanks share one body plan: a low, wide hull with side skirts, a flat turret, and a long smooth gun.
// roof: the turret seen from above, right side only, as [across, forward] from front to back. wheels: how many on each side. long: how long the gun is.
const MODERN = {
  abrams: { roof: [[1.05, 1.55], [1.65, 0.75], [1.62, -1.9]], wheels: 7, long: 4.1, extra(t, body) { box(t, 1.9, 0.5, 0.45, 0, 0, -2.15, M.steel); box(t, 0.5, 0.35, 0.45, 0.75, 0.55, 0.5, body); for (const s of [-1, 1]) box(t, 0.25, 0.4, 1.4, s * 1.7, 0, -1.1, body); } },
  t90: { roof: [[0.55, 1.5], [1.2, 1.05], [1.5, 0.1], [1.15, -1], [0.6, -1.35]], wheels: 6, long: 4.4, extra(t, body, g) {
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { const b = box(t, 0.55, 0.5, 0.3, s * (0.62 + i * 0.36), 0.02, 1.5 - i * 0.42, body); b.rotation.y = s * 0.75; } tube(t, 0.17, 0.17, 0.12, s * 0.62, 0.3, 1.62, M.red); tube(g, 0.33, 0.33, 1.3, s * 0.75, 2.05, -3.25, body, "x"); } } }, // armor bricks, "eyes", and fuel drums
  leopard2: { roof: [[0.32, 2.15], [1.55, 0.75], [1.5, -2]], wheels: 7, long: 4.5, extra(t, body) { box(t, 2.5, 0.35, 0.4, 0, 0.02, -2.2, M.steel); box(t, 0.42, 0.4, 0.5, 0.6, 0.55, 0.6, body); } },
  challenger2: { roof: [[0.65, 1.5], [1.6, 0.15], [1.5, -1.95]], wheels: 6, long: 4.3, extra(t, body, g, gun) { box(gun, 0.55, 0.4, 0.8, 0, 0.5, 1.4, body); for (const s of [-1, 1]) box(t, 0.4, 0.5, 1.1, s * 1.55, -0.02, -1.6, body); } },
  leclerc: { roof: [[0.85, 1.75], [1.4, 1.2], [1.42, -2.2]], wheels: 6, long: 4.3, extra(t, body) { tube(t, 0.24, 0.27, 0.42, -0.65, 0.6, 0.35, body, "y"); for (const s of [-1, 1]) for (const z of [-0.4, -1.2]) box(t, 0.18, 0.42, 0.7, s * 1.48, 0, z, body); } },
  type10: { roof: [[1.0, 1.8], [1.38, 1.45], [1.45, -1.7]], wheels: 5, long: 4.1, extra(t, body) { for (const y of [-0.2, 0.15]) box(t, 2.6, 0.06, 0.7, 0, y, -2.05, M.steel); for (const x of [-1.25, 0, 1.25]) box(t, 0.06, 0.45, 0.06, x, 0, -2.38, M.steel); tube(t, 0.2, 0.22, 0.45, 0.5, 0.6, 0.1, body, "y"); } },
  k2: { roof: [[1.1, 1.75], [1.6, 0.8], [1.35, -2.05]], wheels: 6, long: 4.6, extra(t, body) { box(t, 0.5, 0.3, 0.5, 0.7, 0.52, 0.7, body); tube(t, 0.19, 0.22, 0.4, -0.55, 0.58, 0.25, body, "y"); box(t, 1.7, 0.45, 0.35, 0, 0, -2.2, body); } },
  challenger1: { roof: [[0.8, 1.45], [1.45, 0.4], [1.5, -1.9]], wheels: 6, long: 4.2, extra(t, body) { box(t, 0.45, 0.55, 1.3, -1.7, 0.05, 0.1, body); box(t, 0.6, 0.4, 0.6, 0.6, 0.55, -0.9, body); box(t, 2.4, 0.45, 0.4, 0, 0, -2.1, M.steel); } },
  amx30: { roof: [[0.5, 1.45], [1.15, 0.95], [1.35, 0], [1.1, -1.1], [0.6, -1.6]], wheels: 5, long: 4.6, bare: true, extra(t, body) { tube(t, 0.9, 1.25, 0.35, 0, 0.45, -0.1, body, "y"); tube(t, 0.36, 0.4, 0.5, 0.45, 0.8, -0.4, body, "y"); box(t, 0.4, 0.35, 0.3, -0.85, 0.35, 1, M.glass); box(t, 1.7, 0.4, 0.4, 0, -0.02, -1.75, M.steel); } }, // round turret, no skirts
  type90: { roof: [[1.3, 1.65], [1.42, 1.5], [1.42, -1.95]], wheels: 6, long: 4.3, extra(t, body) { box(t, 0.55, 0.42, 0.6, 0.75, 0.56, 0.9, body); box(t, 0.4, 0.3, 0.4, -0.7, 0.52, 0.5, M.glass); box(t, 2.5, 0.06, 0.5, 0, -0.2, -2.2, M.steel); box(t, 2.5, 0.06, 0.5, 0, 0.1, -2.2, M.steel); } },
  k1: { roof: [[0.75, 1.6], [1.45, 0.85], [1.4, -0.9], [0.95, -1.7]], wheels: 6, long: 4, extra(t, body) { tube(t, 0.22, 0.25, 0.35, 0.65, 0.58, 0.45, body, "y"); for (const s of [-1, 1]) box(t, 0.3, 0.4, 0.9, s * 1.45, 0, -0.9, M.steel); } },
  type96: { roof: [[0.35, 1.75], [1.25, 0.75], [1.35, -0.4], [0.95, -1.35]], wheels: 6, long: 4.4, extra(t, body, g) { for (const s of [-1, 1]) for (let i = 0; i < 2; i++) box(t, 0.5, 0.45, 0.25, s * (0.55 + i * 0.4), 0.05, 1.68 - i * 0.42, body).rotation.y = s * 0.8; box(t, 1.9, 0.35, 0.45, 0, -0.02, -1.6, M.steel); tube(g, 0.3, 0.3, 2.6, 0, 2.02, -3.2, body, "x"); } },
  type99: { roof: [[0.45, 1.95], [1.55, 0.65], [1.2, -1.55]], wheels: 6, long: 4.5, extra(t, body, g) { for (const s of [-1, 1]) { box(t, 0.1, 0.4, 1.5, s * 1.55, 0, -0.95, M.steel); tube(g, 0.3, 0.3, 1.2, s * 0.8, 2.02, -3.2, body, "x"); } box(t, 2.2, 0.4, 0.45, 0, 0, -1.8, M.steel); } },
};
for (const [id, D] of Object.entries(MODERN)) TANKS[id] = (g, turret, gun, body, mark) => {
  box(g, 2.4, 0.8, 6.1, 0, 1.15, -0.1, body); box(g, 3.6, 0.42, 5.3, 0, 1.8, -0.55, body); box(g, 3.6, 0.14, 1.55, 0, 1.68, 2.78, body).rotation.x = 0.43;
  tracks(g, Array.from({ length: D.wheels }, (_, i) => -2.15 + i * 4.3 / (D.wheels - 1)), D.wheels < 6 ? 0.46 : 0.37, 0.48);
  for (const s of [-1, 1]) {
    if (!D.bare) for (let i = 0; i < 5; i++) box(g, 0.09, 0.62, 1.04, s * 1.87, 1.42, -2.55 + i * 1.07, body); // side skirts
    box(g, 0.1, 0.3, 1, s * 1.89, 1.5, -1.48, mark); box(g, 0.4, 0.18, 0.12, s * 1.25, 1.86, 2.35, M.glass); // team mark and lights
    for (let i = 0; i < 4; i++) { const m = tube(turret, 0.055, 0.055, 0.32, s * (D.roof[1][0] - 0.05), 0.38, 0.1 - i * 0.16, M.steel); m.rotation.y = s * 0.7; m.rotation.x = Math.PI / 2 - 0.4; } // smoke launchers
    const side = D.roof.at(-1), x = (side[0] + D.roof.at(-2)[0]) / 2; box(turret, 0.12, 0.34, 0.8, s * x, 0.05, (side[1] + D.roof.at(-2)[1]) / 2, mark).rotation.y = s * Math.atan2(D.roof.at(-2)[0] - side[0], D.roof.at(-2)[1] - side[1]);
  }
  const outline = k => [...D.roof.map(([x, z]) => [x * k, z * k]), ...D.roof.map(([x, z]) => [-x * k, z * k]).reverse()];
  panel(turret, outline(1), 0.62, 0, -0.08, body); panel(turret, outline(0.9), 0.24, 0, 0.32, body); tube(turret, 1.15, 1.2, 0.2, 0, -0.44, -0.1, M.track, "y");
  for (const x of [-0.5, 0.55]) tube(turret, 0.33, 0.35, 0.12, x, 0.48, -0.5, body, "y"); // hatches
  tube(turret, 0.04, 0.04, 1.1, 0.55, 0.78, -0.1, M.steel); box(turret, 0.14, 0.2, 0.5, 0.55, 0.72, -0.6, M.steel); // roof machine gun
  D.extra(turret, body, g, gun);
  box(gun, 0.8, 0.5, 0.6, 0, 0, 1.5, body); tube(gun, 0.2, 0.2, 0.75, 0, 0, 1.4 + D.long * 0.55, body); tube(gun, 0.17, 0.17, 0.18, 0, 0, 1.4 + D.long, M.steel);
  return tube(gun, 0.115, 0.15, D.long, 0, 0, 1.4 + D.long / 2, M.steel);
};
// Rear fittings on the simpler hulls. Coordinates follow each model's deck and rear plate.
const rearFittings = {
  leclerc: [1.74, -2.98, 1.32, -3.44],
  type90: [1.73, -3.07, 1.44, -3.63],
  t34: [1.86, -2.8, 1.35, -3.24],
};
function engineDeck(g, type, body) {
  const [top, z, y, rear] = rearFittings[type];
  for (const side of [-1, 1]) {
    const x = side * 0.65;
    box(g, 1.12, 0.09, 0.79, x, top, z, M.track);
    for (let i = -3; i <= 3; i++) {
      box(g, 1.02, 0.045, 0.064, x, top + 0.06, z + i * 0.1, M.steel).rotation.x = -0.32;
    }
    for (const edge of [-1, 1]) box(g, 0.065, 0.12, 0.82, x + edge * 0.54, top, z, body);
    box(g, 0.36, 0.19, 0.22, side * 1.45, y, rear + 0.05, M.track);
    box(g, 0.25, 0.11, 0.04, side * 1.45, y, rear - 0.07, M.red);
    tube(g, 0.09, 0.09, 0.26, x, y, rear + 0.08, M.steel);
    const eye = new T.Mesh(new T.TorusGeometry(0.105, 0.034, 5, 12), M.steel);
    eye.position.set(x, y - 0.09, rear - 0.065);
    g.add(eye);
  }
}
function tankModel(team, body, type) {
  const g = new T.Group(), turret = new T.Group(), gun = new T.Group();
  turret.position.y = 2.5; g.add(turret); turret.add(gun);
  const R = MODELS[type] && READY[type], mark = M.teams[team], barrel = R ? ready(type, g, turret, gun, body) : (TANKS[type] || TANKS.medium)(g, turret, gun, body, mark), antenna = R ? R.antenna : [-0.75, 0, -1.45];
  if (R && rearFittings[type]) engineDeck(g, type, body);
  if (R && R.up) turret.position.y = R.up;
  if (R && R.tracks) tracks(g, ...R.tracks);
  if (R) for (const s of [-1, 1]) { box(g, 0.1, 0.32, 1.1, s * R.hull[0], R.hull[1], R.hull[2], mark); if (R.turret) box(turret, 0.1, 0.3, 0.55, s * R.turret[0], R.turret[1], R.turret[2], mark); }
  tube(gun, 0.06, 0.06, 1.7, -0.42, 0.1, 2.1, M.steel); // machine gun
  if (antenna && !(CONFIG.vehicles[type] || {}).traverse) { const [x, y, z] = antenna; tube(turret, 0.012, 0.02, 2.6, x, y + 1.5, z, M.track, "y"); tube(turret, 0.05, 0.07, 0.25, x, y + 0.32, z, M.steel, "y"); } // radio antenna
  for (const s of [-1, 1]) tube(g, 0.1, 0.12, 0.5, s * 0.7, 1.4, -3.15, M.steel); // exhaust pipes
  return { g, turret, gun, barrel, kick: 0 };
}
// A flat panel cut to any shape, for wings and fins. Points are [across, forward], or [forward, up] when standing.
function panel(parent, points, thick, x, y, material, standing) {
  const g = new T.ExtrudeGeometry(new T.Shape(points.map(p => new T.Vector2(p[0], p[1]))), { depth: thick, bevelEnabled: false });
  g.translate(0, 0, -thick / 2); if (standing) g.rotateY(-Math.PI / 2); else g.rotateX(Math.PI / 2);
  const m = new T.Mesh(g, material); m.position.set(x, y, 0); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
// The shape of each plane. Wing and tail points are [across, forward] for the right side; the left is mirrored.
const JETS = {
  fighter: { wing: [[0.9, 1.7], [5.4, -1.8], [5.4, -2.9], [0.9, -3.2]], tail: [[0.95, -3.5], [3, -4.9], [3, -5.6], [0.95, -5.2]],
    fin: [[-2.5, 0], [-4.2, 2.1], [-5.2, 2.1], [-4.9, 0]], finX: 0.92, cant: 0.32, engines: [0.55], strake: [[0.4, 3.3], [1.45, 1.4], [0.4, 1.4]], rails: true },
  su57: { wing: [[0.9, 2.1], [5.4, -2.1], [5.4, -2.8], [3.6, -3.1], [0.9, -3]], tail: [[1.2, -3.2], [3.5, -4.9], [3.4, -5.6], [1.2, -5.3]], bodyW: 3, bodyH: 0.62, intakeX: 1.25,
    fin: [[-3.2, 0], [-4.6, 1.7], [-5.5, 1.7], [-5.2, 0]], finX: 1.4, cant: 0.45, engines: [0.98], strake: [[0.35, 4], [1.75, 1.5], [0.35, 1.2]] },
  j20: { wing: [[0.9, 0.7], [5, -3], [5, -3.7], [0.9, -4.1]], canard: [[0.9, 2.5], [2.9, 1.2], [2.9, 0.7], [0.9, 1.2]], noseLong: 0.5,
    fin: [[-3.4, 0], [-4.6, 1.6], [-5.5, 1.6], [-5.1, 0]], finX: 0.95, cant: 0.42, engines: [0.52], strake: [[0.4, 3], [1.2, 2.4], [1.3, 1], [0.4, 1]], canopyZ: 2.7 },
  f35: { wing: [[0.9, 1.3], [4.7, -1.2], [4.7, -2.3], [0.9, -2.9]], tail: [[0.8, -3.3], [3, -4.6], [3, -5.5], [0.8, -5.2]], bodyH: 1.05, noseLong: -0.4,
    fin: [[-2.4, 0], [-3.8, 1.9], [-4.8, 1.9], [-4.6, 0]], finX: 1.05, cant: 0.4, engines: [0], nozzle: 0.68, strake: [[0.4, 2.6], [1.3, 1.6], [0.4, 1.2]] },
  a10: { wing: [[0.6, 1.2], [5.6, 0.7], [5.6, -0.7], [0.6, -1]], tail: [[0.2, -4.2], [2.5, -4.3], [2.5, -5.3], [0.2, -5.4]], slim: true, noseLong: -0.3,
    fin: [[-4.1, 0], [-4.5, 1.9], [-5.3, 1.9], [-5.5, 0]], finX: 2.45, finY: -0.1, cant: 0, engines: [1.15], pods: true, canopyZ: 2.6, bigGun: true, wingY: -0.25, missileZ: 0.4 },
  f22: { wing: [[0.9, 1.7], [5.2, -1.5], [5.2, -2.3], [0.9, -3.4]], tail: [[1.1, -3.3], [3.5, -4.8], [2.7, -5.7], [1.1, -5.3]], bodyW: 2.5,
    fin: [[-2.3, 0], [-3.6, 2.2], [-4.8, 2.2], [-4.7, 0]], finX: 1.05, cant: 0.48, engines: [0.55], square: true, strake: [[0.4, 3], [1.5, 1.7], [0.4, 1.3]] },
  typhoon: { wing: [[0.9, 1.5], [5.1, -3.2], [5.1, -3.8], [0.9, -4]], canard: [[0.6, 4], [2.1, 2.9], [2.1, 2.5], [0.7, 3.1]], fin: [[-2, 0], [-4.2, 2.6], [-5.1, 2.6], [-5, 0]], finX: 0, cant: 0, engines: [0.48], bodyW: 2 },
  rafale: { wing: [[0.9, 1.2], [5.4, -1.8], [5.4, -3], [0.9, -3.8]], canard: [[0.8, 2.9], [2.7, 1.5], [2.7, 1], [0.8, 1.7]], fin: [[-1.9, 0], [-4, 2.4], [-4.9, 2.4], [-4.8, 0]], finX: 0, cant: 0, engines: [0.5], strake: [[0.4, 3.2], [1.2, 2], [0.4, 1.4]], rails: true, bodyW: 2.1 },
  f2: { wing: [[0.8, 1.4], [5.4, -1.6], [5.4, -2.7], [0.8, -2.8]], tail: [[0.8, -3.4], [2.9, -4.7], [2.9, -5.5], [0.8, -5.3]], fin: [[-1.8, 0], [-4, 2.5], [-5, 2.5], [-4.9, 0]], finX: 0, cant: 0, engines: [0], nozzle: 0.7, strake: [[0.35, 3.6], [1.2, 1.4], [0.35, 1]], rails: true, bodyW: 1.8 },
  kf21: { wing: [[0.9, 1.7], [5, -1.3], [5, -2.3], [0.9, -3.1]], tail: [[1, -3.3], [3.2, -4.7], [3, -5.6], [1, -5.3]], fin: [[-2.4, 0], [-3.9, 1.9], [-4.9, 1.9], [-4.7, 0]], finX: 1, cant: 0.42, engines: [0.52], bodyW: 2.3, strake: [[0.4, 3.2], [1.35, 1.6], [0.4, 1.2]] },
  tornado: { wing: [[1, 1.2], [5.3, -1.9], [5.3, -2.8], [1, -1.3]], tail: [[1, -3], [3.2, -4.6], [3.2, -5.6], [1, -5.2]], fin: [[-1.8, 0], [-4.2, 3], [-5.4, 3], [-5.1, 0]], finX: 0, cant: 0, engines: [0.5], bodyH: 1, wingY: 0.38, noseLong: 0.3, strake: [[0.4, 2.6], [1.6, 1.2], [1.6, -1], [0.4, -1.2]] },
  harrier: { wing: [[0.9, 0.9], [4.4, -1.5], [4.4, -2.5], [0.9, -2]], tail: [[0.4, -3.8], [2.2, -4.8], [2.2, -5.6], [0.4, -5.2]], fin: [[-2.9, 0], [-4.4, 2.2], [-5.3, 2.2], [-5.1, 0]], finX: 0, cant: 0, engines: [0], nozzle: 0.32, bodyW: 1.9, bodyH: 0.95, intakeX: 1.05, wingY: 0.42, noseLong: -0.3, swivel: true },
  mirage2000: { wing: [[0.8, 1.9], [4.9, -3.3], [4.9, -3.9], [0.8, -4.1]], fin: [[-1.6, 0], [-4.1, 2.5], [-5, 2.5], [-4.9, 0]], finX: 0, cant: 0, engines: [0], nozzle: 0.66, bodyW: 1.7, intakeX: 0.85 },
  f15j: { wing: [[1.2, 1.5], [5.5, -1.7], [5.5, -2.7], [1.2, -3]], tail: [[1.5, -3.5], [3.8, -5], [3.8, -5.9], [1.5, -5.6]], fin: [[-2.9, 0], [-4.3, 2.5], [-5.2, 2.5], [-5.2, 0]], finX: 1.5, cant: 0, engines: [0.72], nozzle: 0.6, bodyW: 2.9, bodyH: 0.9, intakeX: 1.35, noseLong: 0.4 },
  fa50: { wing: [[0.7, 1], [4.2, -1.1], [4.2, -2], [0.7, -2.2]], tail: [[0.6, -3.4], [2.4, -4.6], [2.4, -5.3], [0.6, -5]], fin: [[-2.3, 0], [-4.1, 2.1], [-4.9, 2.1], [-4.8, 0]], finX: 0, cant: 0, engines: [0], nozzle: 0.5, bodyW: 1.5, bodyH: 0.75, intakeX: 0.8, strake: [[0.35, 3.4], [1.2, 1.2], [0.35, 0.9]], noseLong: -0.2 },
  j10: { wing: [[0.8, 0.9], [4.8, -2.9], [4.8, -3.7], [0.8, -3.9]], canard: [[0.7, 3.1], [2.6, 1.7], [2.6, 1.2], [0.7, 1.9]], fin: [[-1.9, 0], [-4.1, 2.6], [-5.1, 2.6], [-4.9, 0]], finX: 0, cant: 0, engines: [0], nozzle: 0.66, bodyW: 1.6, intakeX: 0.55 },
  mig29: { wing: [[1.1, 1.3], [5.2, -1.7], [5.2, -2.6], [1.1, -3]], tail: [[1.5, -3.5], [3.6, -5], [3.6, -5.8], [1.5, -5.5]], fin: [[-2.5, 0], [-4.2, 2.2], [-5.2, 2.2], [-5, 0]], finX: 1.45, cant: 0.12, engines: [0.85], nozzle: 0.56, bodyW: 2.7, bodyH: 0.7, intakeX: 1.05, strake: [[0.35, 3.7], [1.8, 1.5], [0.35, 1.2]] },
  me262: { wing: [[0.6, 1], [5.6, -0.5], [5.6, -1.4], [0.6, -1.3]], tail: [[0.2, -4.2], [2.2, -4.7], [2.2, -5.3], [0.2, -5.3]], fin: [[-3.8, 0], [-4.9, 1.8], [-5.5, 1.8], [-5.5, 0]], finX: 0, finY: 0.15, cant: 0, slim: true, engines: [1.75], pods: true, podY: -0.55, podZ: -1.5, nozzle: 0.42, canopyZ: 1, wingY: -0.2, noseLong: -0.2 },
};
// Bombers, in the same measurements as the jets, then made bigger. engines: how far out they are. props: propellers instead of jets.
const BOMBERS = {
  c47: { wing: [[0.6, 1.5], [2.4, 1.4], [5.8, -0.1], [5.8, -0.6], [2.4, -0.9], [0.6, -0.9]], tail: [[0.2, -4.1], [2.3, -4.7], [2.3, -5.3], [0.2, -5.3]], fin: [[-3.2, 0], [-4.5, 2], [-5.4, 2], [-5.5, 0]], engines: [1.6], props: true, fat: 1.08, transport: true },
  b17: { wing: [[0.6, 1.7], [5.7, 0.4], [5.7, -0.4], [0.6, -0.8]], tail: [[0.2, -4], [2.4, -4.5], [2.4, -5.2], [0.2, -5.3]], fin: [[-2.2, 0], [-4.3, 2], [-5.3, 2], [-5.4, 0]], engines: [1.7, 3.1], props: true },
  he111: { wing: [[0.6, 1.6], [3.6, 1.1], [5.5, 0.2], [5.5, -0.3], [3.6, -1], [0.6, -1.3]], tail: [[0.2, -4.1], [1.9, -4.4], [2.1, -4.9], [1.7, -5.3], [0.2, -5.3]], fin: [[-3.8, 0], [-4.5, 1.6], [-5.2, 1.6], [-5.5, 0]], engines: [1.75], props: true, glass: true },
  g4m: { wing: [[0.6, 1.3], [5.6, 0.3], [5.6, -0.3], [0.6, -1.2]], tail: [[0.2, -4.1], [2.2, -4.6], [2.2, -5.1], [0.2, -5.3]], fin: [[-3.4, 0], [-4.6, 1.9], [-5.3, 1.9], [-5.5, 0]], engines: [1.7], props: true, fat: 1.15 },
  leo451: { wing: [[0.6, 1.4], [5.3, 0.5], [5.3, -0.4], [0.6, -1]], tail: [[0.2, -4.3], [2.2, -4.4], [2.2, -5], [0.2, -5.1]], fin: [[-4, -0.8], [-4.2, 1.1], [-5.2, 1.1], [-5.4, -0.8]], finX: 2.2, engines: [1.6], props: true, glass: true, fat: 0.9 },
  lancaster: { wing: [[0.6, 1.4], [2.6, 1.3], [5.8, 0.5], [5.8, -0.3], [2.6, -0.9], [0.6, -1]], tail: [[0.2, -4.2], [2.3, -4.3], [2.3, -5.1], [0.2, -5.1]], fin: [[-3.9, -0.7], [-4.1, 1.4], [-5.2, 1.4], [-5.4, -0.7]], finX: 2.3, engines: [1.6, 3], props: true },
  haneul: { wing: [[0.6, 2.4], [5.7, -2.2], [5.7, -3], [2.6, -2.2], [0.6, -3.4]], fin: [[-3.4, 0], [-4.6, 1.3], [-5.4, 1.3], [-5.2, 0]], finX: 0.7, cant: 0.55, engines: [1.25], fat: 0.9 },
  h6: { wing: [[0.6, 1.9], [5.6, -1.7], [5.6, -2.5], [2.2, -1.1], [0.6, -1.1]], tail: [[0.2, -4], [2.2, -5], [2.2, -5.6], [0.2, -5.1]], fin: [[-2.9, 0], [-4.7, 2.1], [-5.6, 2.1], [-5.3, 0]], engines: [1.05], glass: true },
  tu95: { wing: [[0.6, 2], [5.8, -1.6], [5.8, -2.3], [2.2, -0.6], [0.6, -0.5]], tail: [[0.2, -4], [2.4, -5], [2.4, -5.6], [0.2, -5.1]], fin: [[-2.9, 0], [-4.8, 2.2], [-5.7, 2.2], [-5.3, 0]], engines: [1.8, 3.4], props: true, fat: 0.9 },
};
function bomberModel(team, body, type) {
  const k = (CONFIG.vehicles[type] || CONFIG.landing[type]).scale, B = BOMBERS[type], f = B.fat || 1, outer = new T.Group(), g = new T.Group(), mark = M.teams[team], props = [], engines = [], lift = 1.6 * (k - 1);
  g.scale.setScalar(k); g.position.y = lift; outer.add(g);
  const round = (a, b, l, z, m, x = 0, y = 0) => tube(g, a, b, l, x, y, z, m), ball = (r, x, y, z, m, long = 1) => { const o = new T.Mesh(new T.SphereGeometry(r, 14, 10), m); o.scale.z = long; o.position.set(x, y, z); o.castShadow = true; g.add(o); };
  round(0.45 * f, 0.72 * f, 1.3, 4, body); round(0.72 * f, 0.75 * f, 4.6, 1.05, body); round(0.75 * f, 0.28, 4.3, -3.4, body); ball(0.45 * f, 0, 0, 4.62, !B.transport && (B.glass || B.props) ? M.glass : body, 1.3); ball(0.3, 0, 0, -5.55, M.glass);
  if (B.glass) ball(0.62 * f, 0, 0, 4.1, M.glass, 1.2);
  ball(0.42, 0, 0.62 * f, 2.9, M.glass, 1.9);
  if (B.transport) { for (const s of [-1, 1]) for (let z = 2.2; z > -3; z -= 0.62) ball(0.13, s * 0.72 * f, 0.18, z, M.glass); box(g, 0.1, 1, 0.75, 0.62 * f, 0.02, -3.5, M.track); } // windows, and the open door
  else for (const [y, z, s] of [[0.72 * f, 0.7, 1], [-0.7 * f, -0.9, -1]]) { ball(0.36, 0, y, z, M.glass); for (const x of [-0.12, 0.12]) round(0.04, 0.04, 0.9, z - 0.55, M.steel, x, y + s * 0.18); } // the automatic guns
  if (!B.transport) for (const x of [-0.1, 0.1]) round(0.04, 0.04, 0.7, -6, M.steel, x, 0);
  const edge = x => { const zs = []; B.wing.forEach((a, i) => { const b = B.wing[(i + 1) % B.wing.length]; if ((a[0] - x) * (b[0] - x) < 0) zs.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); }); return [Math.max(...zs), Math.min(...zs)]; };
  const tip = Math.max(...B.wing.map(p => p[0])), F = B.fin, base = F[0][1], top = F[1][1], cut = (p, q) => [p[0] + (q[0] - p[0]) * 0.6, base + (top - base) * 0.6];
  for (const s of [-1, 1]) {
    const flip = pts => pts.map(([a, b]) => [a * s, b]), [a, b] = edge(tip - 1.3), [c, d] = edge(tip - 0.5);
    panel(g, flip(B.wing), 0.2, 0, -0.05, body); panel(g, flip([[tip - 1.3, a], [tip - 0.5, c], [tip - 0.5, d], [tip - 1.3, b]]), 0.24, 0, -0.05, mark);
    if (B.tail) panel(g, flip(B.tail), 0.13, 0, 0.1, body);
    if (B.finX || s > 0) for (const [pts, thick, m] of [[F, 0.13, body], [[cut(F[0], F[1]), F[1], F[2], cut(F[3], F[2])], 0.17, mark]]) panel(g, pts, thick, s * (B.finX || 0), 0.2, m, true).rotation.z = -s * (B.cant || 0);
    for (const e of B.engines) {
      const x = s * e, z = edge(e)[0], y = -0.08;
      if (!B.props) { round(0.42, 0.34, 3, z - 1, body, x, y); round(0.34, 0.34, 0.06, z + 0.51, M.track, x, y); round(0.3, 0.26, 0.4, z - 2.6, M.steel, x, y); engines.push([x * k, y * k + lift, (z - 2.8) * k]); continue; }
      round(0.3, 0.26, 1.7, z + 0.05, body, x, y); round(0.31, 0.31, 0.12, z + 0.9, M.steel, x, y);
      const p = new T.Group(); p.position.set(x, y, z + 1.02); g.add(p); props.push(p); tube(p, 0.03, 0.13, 0.28, 0, 0, 0.08, mark);
      for (const turn of [0, 1, 2]) { const blade = new T.Group(); blade.rotation.z = turn * Math.PI / 3 * 2; p.add(blade); box(blade, 0.13, 0.72, 0.04, 0, 0.4, 0, M.track); }
    }
  }
  const gear = new T.Group(); g.add(gear);
  for (const [x, z] of [[0, 3.1], [-1.6, -0.3], [1.6, -0.3]]) { box(gear, 0.12, 0.95, 0.15, x, -0.75, z, M.steel); tube(gear, 0.34, 0.34, 0.28, x, -1.24, z, M.track, "x"); }
  return { g: outer, glow: [], gear, missiles: [], engines, swivel: [], props };
}
function wheels(g, spots = [[0, 3.1], [-1.15, -1.6], [1.15, -1.6]]) {
  const gear = new T.Group(); g.add(gear);
  for (const [x, z] of spots) { box(gear, 0.12, 0.9, 0.15, x, -0.8, z, M.steel); tube(gear, 0.34, 0.34, 0.25, x, -1.24, z, M.track, "x"); }
  return gear;
}
function missile(g, x, y, z) {
  const m = new T.Group(); m.position.set(x, y, z); g.add(m);
  tube(m, 0.13, 0.13, 2, 0, 0, 0, M.paint); tube(m, 0.01, 0.13, 0.4, 0, 0, 1.2, M.steel); box(m, 0.7, 0.05, 0.3, 0, 0, -0.8, M.steel); box(m, 0.08, 0.3, 0.7, 0, 0.22, 0, M.steel);
  return m;
}
function propeller(g, x, y, z, mark, size = 1) {
  const p = new T.Group(); p.position.set(x, y, z); p.scale.setScalar(size); g.add(p); tube(p, 0.03, 0.13, 0.28, 0, 0, 0.08, mark);
  for (const turn of [0, 1, 2]) { const blade = new T.Group(); blade.rotation.z = turn * Math.PI / 3 * 2; p.add(blade); box(blade, 0.13, 0.72, 0.04, 0, 0.4, 0, M.track); }
  return p;
}
// A bomber made from a ready-made model, in the same measurements as the jets, then made bigger
function readyBomber(team, body, type) {
  const k = CONFIG.vehicles[type].scale, outer = new T.Group(), g = new T.Group(), mark = M.teams[team], R = READY[type], props = []; g.scale.setScalar(k); g.position.y = 1.6 * (k - 1); outer.add(g); ready(type, g, null, null, body, mark);
  if (wingTips[type]) wingLights(g, type);
  for (const s of [-1, 1]) {
    for (const [x, y, z] of R.props) {
      tube(g, 0.27, 0.31, 0.1, s * x, y, z, M.steel); props.push(propeller(g, s * x, y, z + 0.09, mark));
    }
    tube(g, 0.03, 0.03, 0.6, s * 0.08, R.tailGun[0], R.tailGun[1], M.steel);
  }
  R.guns.forEach(([y, z], n) => { const o = new T.Mesh(new T.SphereGeometry(0.3, 16, 12), M.glass); o.position.set(0, y, z); g.add(o); for (const x of [-0.1, 0.1]) tube(g, 0.03, 0.03, 0.8, x, y + (n ? -0.14 : 0.14), z - 0.5, M.steel); });
  const gear = new T.Group(); g.add(gear);
  for (const [x, z] of R.wheels) { box(gear, 0.12, 0.95, 0.15, x, -0.75, z, M.steel); tube(gear, 0.34, 0.34, 0.28, x, -1.24, z, M.track, "x"); }
  return { g: outer, glow: [], gear, missiles: [], engines: (R.jets || []).flatMap(([x, y, z]) => [-1, 1].map(s => [s * x * k, y * k + 1.6 * (k - 1), z * k])), swivel: [], props };
}
// A jet made from a ready-made model
// Wingtip position lights and static discharge wicks, fitted to the outer wing vertices.
const wingTips = {
  fa50: [3.88, -0.27, -2.94], f2: [4.43, -0.1, -2.29], harrier: [3.9, 0.08, -1.53],
  f15j: [3.72, -0.11, -2.29], su57: [4.17, 0, -3.02], mig29: [3.93, -0.06, -2.66],
  typhoon: [4.32, -0.4, -4.05], g4m: [6.55, 0.4, 1.43],
};
function wingLights(g, type) {
  const [x, y, z] = wingTips[type];
  M.portLight ||= new T.MeshBasicMaterial({ color: 0xff392b });
  M.starboardLight ||= new T.MeshBasicMaterial({ color: 0x48ffab });
  for (const side of [-1, 1]) {
    tube(g, 0.055, 0.045, 0.44, side * (x - 0.03), y, z, M.steel);
    tube(g, 0.012, 0.018, 0.38, side * (x - 0.03), y, z - 0.38, M.track);
    tube(g, 0.046, 0.046, 0.14, side * x, y + 0.02, z + 0.1, side > 0 ? M.portLight : M.starboardLight);
  }
}
function readyPlane(team, body, type) {
  const g = new T.Group(), mark = M.teams[team], R = READY[type], glow = [], engines = [], missiles = []; ready(type, g, null, null, body, mark);
  for (const s of [-1, 1]) {
    if (R.mark) panel(g, R.mark.map(([x, z]) => [s * x, z]), 0.3, 0, R.markY, mark); for (const [x, y, z] of R.missiles) missiles.push(missile(g, s * x, y, z));
    for (const [x, y, z] of R.engines) {
      if (!x && s < 0) continue; // a single engine sits in the middle
      if (wingTips[type]) {
        // Separate metal petals around the hot core, leaving the throttle glow visible.
        const radius = R.glow * 1.08;
        for (let i = 0; i < 16; i++) {
          const angle = i * Math.PI / 8;
          const petal = box(g, radius * 0.36, 0.035, 0.28, s * x + radius * Math.sin(angle), y + radius * Math.cos(angle), z + 0.06, i % 2 ? M.steel : M.track);
          petal.rotation.z = -angle;
        }
      }
      const fire = new T.Mesh(new T.CircleGeometry(R.glow, 14), new T.MeshBasicMaterial({ color: 0xff8a34 })); fire.rotation.y = Math.PI; fire.position.set(s * x, y, z); g.add(fire); glow.push(fire); engines.push([s * x, y, z]);
    }
  }
  const swivel = []; if (R.swivel) for (const s of [-1, 1]) for (const [x, y, z] of R.swivel) { const n = new T.Group(); n.position.set(s * x, y, z); g.add(n); swivel.push(n); tube(n, 0.2, 0.23, 0.6, 0, 0, -0.28, M.steel); tube(n, 0.24, 0.24, 0.28, 0, 0, 0, body); }
  const model = { g, glow, gear: wheels(g, R.wheels), missiles, engines, swivel, props: (R.props || []).map(([x, y, z]) => propeller(g, x, y, z, mark, R.propSize)) }; setGlow(model, 0.6); return model;
}
function rotor(g, x, y, z, r, n, tail) { // a big one on top, or a small one on the tail
  const p = new T.Group(), k = r > 2 ? 1 : 0.42; p.position.set(x, y, z); if (tail) p.rotation.z = Math.PI / 2; const turn = new T.Group(); p.add(turn); g.add(p);
  tube(turn, 0.17 * k, 0.24 * k, 0.26 * k, 0, 0, 0, M.steel, "y");
  for (let i = 0; i < n; i++) { const b = new T.Group(); b.rotation.y = i / n * Math.PI * 2; turn.add(b); box(b, 0.12 * k, 0.07 * k, r * 0.2, 0, 0, r * 0.1, M.steel); box(b, r > 2 ? 0.3 : 0.13, 0.035, r * 0.84, 0, 0, r * 0.58, M.rubber); }
  const blur = new T.Mesh(new T.CircleGeometry(r, 40), M.blur ||= new T.MeshBasicMaterial({ color: 0x23282a, transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide })); blur.rotation.x = -Math.PI / 2; blur.visible = false; turn.add(blur);
  return { turn, blur };
}
function heliModel(team, body, type) {
  const g = new T.Group(), mark = M.teams[team], R = READY[type], missiles = [], gear = new T.Group(); g.add(gear);
  if (MODELS[type]) ready(type, g, null, null, body, mark);
  else { // a simple one until the real model has loaded
    const wide = type === "alligator" ? 1.4 : 1; tube(g, 0.3, 0.75, 1.6, 0, -0.2, 3.3, body); box(g, 1.1 * wide, 1.5, 4, 0, -0.1, 0.6, body); box(g, 0.8, 0.6, 2.6, 0, 1.1, -0.6, body); tube(g, 0.45, 0.18, 4.8, 0, 0.3, -3.8, body); box(g, 0.16, 1.7, 0.9, 0, 1.1, -5.7, body);
    const glass = new T.Mesh(new T.SphereGeometry(0.6, 14, 10), M.glass); glass.scale.set(0.75 * wide, 0.95, 2.3); glass.position.set(0, 0.6, 1.9); g.add(glass); box(g, 4.4, 0.14, 0.9, 0, -0.05, 0, body); box(g, 0.5, 0.62, 0.4, 0, 0.3, -4.1, mark);
    for (const s of [-1, 1]) tube(g, 0.33, 0.33, 0.24, s * 0.95, -1.27, 1.3, M.track, "x"); tube(g, 0.1, 0.12, 1, 0, 1.5, 0, M.steel, "y");
  }
  for (const [x, y, z] of R.missiles) for (const s of [-1, 1]) { const m = missile(g, s * x, y, z); m.scale.setScalar(0.62); missiles.push(m); }
  const [cy, cz, long, cx = 0] = R.chin, chin = new T.Group(), barrel = new T.Group(); chin.position.set(cx, cy, cz); g.add(chin); chin.add(barrel);
  tube(chin, 0.2, 0.16, 0.22, 0, 0, 0, M.steel, "y"); box(barrel, 0.16, 0.18, 0.7, 0, -0.1, 0.1, M.track); tube(barrel, 0.045, 0.055, long, 0, -0.1, long / 2, M.steel); tube(barrel, 0.075, 0.075, 0.2, 0, -0.1, long, M.steel);
  return { g, glow: [], gear, missiles, engines: [], swivel: [], chin, barrel, rotors: R.rotors.map(([y, z, r, n, way]) => ({ ...rotor(g, 0, y, z, r, n), way })), tail: R.tail && rotor(g, ...R.tail, true) };
}
function planeModel(team, body, type) {
  if (READY[type] && READY[type].rotors) return heliModel(team, body, type);
  if (BOMBERS[type]) return (MODELS[type] && READY[type] ? readyBomber : bomberModel)(team, body, type);
  if (MODELS[type] && READY[type]) return readyPlane(team, body, type);
  const g = new T.Group(), mark = M.teams[team], J = JETS[type] || JETS.fighter, W = J.bodyW || 2.2, H = J.bodyH || 0.8, wingY = J.wingY ?? 0.12;
  const round = (a, b, l, z, material, x = 0, y = 0) => tube(g, a, b, l, x, y, z, material), n = J.noseLong || 0;
  round(0.03, 0.26, 1.1, 5.25 + n, J.bigGun ? body : M.steel); round(0.26, 0.66, 2 + n, 3.7 + n / 2, body); round(0.66, 0.8, 2.4, 1.5, body);
  if (J.slim) { round(0.8, 0.3, 5.6, -2.5, body); }
  else { box(g, W, H, 4.9, 0, -0.02, -2.1, body); box(g, 0.9, 0.3, 4.4, 0, H / 2 + 0.1, -1.5, body); }
  if (J.bigGun) for (let i = 0; i < 6; i++) round(0.05, 0.05, 1.5, 4.95, M.steel, Math.cos(i * 1.047) * 0.13, -0.12 + Math.sin(i * 1.047) * 0.13);
  const glow = [], engines = [];
  const panelAt = (pts, x) => { // how far forward the wing's front and back edges are at a distance from the body
    const zs = []; pts.forEach((a, k) => { const b = pts[(k + 1) % pts.length]; if ((a[0] - x) * (b[0] - x) < 0) zs.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); }); return [Math.max(...zs), Math.min(...zs)];
  };
  for (const s of [-1, 1]) {
    const flip = pts => pts.map(([a, b]) => [a * s, b]), tipX = Math.max(...J.wing.map(p => p[0]));
    if (!J.slim) { const x = J.intakeX || W / 2 - 0.08; box(g, 0.72, Math.min(0.9, H + 0.1), 2.7, s * x, -0.08, 0.75, body); box(g, 0.54, Math.min(0.7, H - 0.1), 0.06, s * x, -0.08, 2.11, M.track); }
    if (J.strake) panel(g, flip(J.strake), 0.1, 0, 0.3, body);
    panel(g, flip(J.wing), 0.15, 0, wingY, body);
    const [a, b] = panelAt(J.wing, tipX - 1.3), [c, d] = panelAt(J.wing, tipX - 0.5);
    panel(g, flip([[tipX - 1.3, a], [tipX - 0.5, c], [tipX - 0.5, d], [tipX - 1.3, b]]), 0.19, 0, wingY, mark);
    if (J.rails) box(g, 0.1, 0.12, 2.2, s * 5.42, 0.12, -2.1, M.steel);
    if (J.tail) panel(g, flip(J.tail), 0.12, 0, 0, body);
    if (J.canard) panel(g, flip(J.canard), 0.1, 0, 0.32, body);
    const finY = J.finY ?? 0.3, F = J.fin, top = F[1][1], cut = 0.62, mid = (p, q) => [p[0] + (q[0] - p[0]) * cut, top * cut];
    for (const [pts, thick, m] of [[F, 0.12, body], [[mid(F[0], F[1]), F[1], F[2], mid(F[3], F[2])], 0.16, mark]]) panel(g, pts, thick, s * J.finX, finY, m, true).rotation.z = -s * J.cant;
    for (const ex of J.engines) {
      if (ex === 0 && s < 0) continue; // a single engine sits in the middle
      const r = J.nozzle || 0.52, x = s * ex, y = J.pods ? J.podY ?? 1.05 : -0.02, z = J.pods ? J.podZ ?? -3.6 : -4.95;
      if (J.pods) { const fat = J.podY ? 0.48 : 0.62; round(fat, fat, 2.4, z + 1.3, body, x, y); round(fat * 0.8, fat * 0.8, 0.08, z + 2.52, M.track, x, y); if (!J.podY) box(g, 0.7, 0.3, 1.4, s * 0.6, 0.72, -2.2, body); }
      if (J.square) box(g, 0.95, 0.5, 1.1, x, y, z, M.steel); else round(r, r * 0.82, J.pods ? 0.5 : 1, z, M.steel, x, y);
      const fire = new T.Mesh(J.square ? new T.PlaneGeometry(0.75, 0.32) : new T.CircleGeometry(r * 0.7, 14), new T.MeshBasicMaterial({ color: 0xff8a34 }));
      const back = z - (J.square ? 0.57 : J.pods ? 0.27 : 0.51); fire.rotation.y = Math.PI; fire.position.set(x, y, back); g.add(fire); glow.push(fire); engines.push([x, y, back]);
    }
  }
  const canopy = new T.Mesh(new T.SphereGeometry(0.55, 14, 10), M.glass); canopy.scale.set(0.8, 0.95, J.slim ? 1.7 : 2.3); canopy.position.set(0, 0.55, J.canopyZ || 2.2); g.add(canopy);
  for (const z of [-0.45, 0.35]) { const hoop = new T.Mesh(new T.TorusGeometry(0.5, 0.025, 6, 16, Math.PI), M.steel); hoop.scale.set(0.9, 1.05, 1); hoop.position.set(0, 0.55, (J.canopyZ || 2.2) + z); g.add(hoop); } // canopy frame
  tube(g, 0.012, 0.03, 0.9, 0, 0, 6.1 + n, M.steel);
  const gear = wheels(g);
  const missiles = [];
  for (const x of [-3.3, -2.3, 2.3, 3.3]) {
    const [a, b] = panelAt(J.wing, Math.abs(x)); missiles.push(missile(g, x, wingY - 0.42, J.missileZ ?? (a + b) / 2 + 0.2));
  }
  const swivel = []; // the Harrier's four side nozzles, which point down to hover
  if (J.swivel) for (const s of [-1, 1]) for (const z of [0.1, -1.9]) { const n = new T.Group(); n.position.set(s * 1.25, -0.22, z); g.add(n); swivel.push(n); tube(n, 0.27, 0.3, 0.75, 0, 0, -0.35, M.steel); tube(n, 0.32, 0.32, 0.35, 0, 0, 0, body, "x"); }
  const model = { g, glow, gear, missiles, engines, swivel }; setGlow(model, 0.6); return model;
}
// Engine fire: dark when broken, orange in flight, nearly white when boosting.
function setGlow(m, power) {
  for (const f of m.glow) f.material.color.setRGB(0.08 + power * 0.92, 0.05 + power * 0.3 + Math.max(0, power - 1) * 0.6, 0.04 + power * 0.05 + Math.max(0, power - 1) * 0.6);
}
const lost = new Set(); let fallen = [];
// Burnt-out tanks: they stay where they were destroyed, all rusted, burn the whole time, and sink into the ground at the end.
const burnt = new Map(), rusted = new T.MeshLambertMaterial(); let wrecks = [];
rusted.onBeforeCompile = s => { // patches of dark brown rust and black soot, made from the shape itself, so every model can use it
  s.vertexShader = "varying vec3 vRust;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvRust = position;");
  s.fragmentShader = `varying vec3 vRust;
    float rustDot(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float rustSpot(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 o = vec2(0.0, 1.0);
      return mix(mix(mix(rustDot(i), rustDot(i + o.yxx), f.x), mix(rustDot(i + o.xyx), rustDot(i + o.yyx), f.x), f.y), mix(mix(rustDot(i + o.xxy), rustDot(i + o.yxy), f.x), mix(rustDot(i + o.xyy), rustDot(i + o.yyy), f.x), f.y), f.z); }
    ` + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
    float big = rustSpot(vRust * 1.7 + 20.0), small = rustSpot(vRust * 7.0 + 50.0), fine = rustSpot(vRust * 23.0 + 90.0);
    vec3 rust = mix(vec3(0.05, 0.024, 0.013), vec3(0.15, 0.066, 0.03), smoothstep(0.25, 0.75, big * 0.6 + small * 0.4));
    rust = mix(rust, vec3(0.012, 0.01, 0.009), smoothstep(0.44, 0.6, small * 0.55 + (1.0 - big) * 0.45));
    diffuseColor.rgb = rust * (0.7 + 0.6 * fine);`);
};
function burnTank(m, until, w) {
  m.g.traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(() => rusted) : rusted; });
  m.g.visible = true; m.gun.rotation.x = 0.13; m.gun.position.z = 0; // the gun hangs down
  wrecks.push({ m, until, y: m.g.position.y }); if (wrecks.length > CONFIG.wreck.most) dropModel(wrecks.shift().m);
}
function stepWrecks(w, dt) {
  for (const k of wrecks) {
    const p = k.m.g.position, left = k.until - w.time; p.y = k.y - Math.max(0, 1 - left / 3) * 3.5;
    if (Math.random() < dt * 26) puff(p.x + rnd(0.9), p.y + 2.8, p.z + rnd(0.9), Math.random() < 0.65 ? 0xff8a34 : 0xffd36b, 0.95, 0.65, 2);
    if (Math.random() < dt * 4) puff(p.x + rnd(0.6), p.y + 3, p.z + rnd(0.6), 0x3b3a38, 1.1, 2.6, 2);
    if (left <= 0) dropModel(k.m);
  }
  wrecks = wrecks.filter(k => k.until > w.time);
}
const basis = new T.Matrix4(), v3 = a => new T.Vector3(a.x, a.y, a.z);
// Slowing down close to its own carrier, so the wheels come out early
const nearCarrier = (w, v) => { const c = w.carriers[v.team]; return !!c && v.speed < 66 && v.y < 70 && Math.hypot(c.x - v.x, c.z - v.z) < 420; };
// First person. In a plane you see your own real plane around a cockpit (js/cockpit.js). In a tank you stand in the hatch.
let inside = null, cockpit = null, hatch = null; const roofs = new Map();
const kit = () => inside ||= Cockpits(T, box, tube);
// Where the commander's eyes are, measured from the middle of the turret (or of the whole tank if it has no turret). It looks for the highest flat part of the roof.
function hatchSpot(v) {
  const m = models.get(v.id); if (!m || m.temporary) return null; if (roofs.has(v.type)) return roofs.get(v.type);
  const up = m.g.position.clone(), turned = m.g.quaternion.clone(), turret = m.turret.rotation.y, c = m.turret.position, tries = [[-0.45, -0.45], [0.45, -0.45], [0, -0.5], [-0.4, -0.9], [0.4, -0.9], [0, -0.1]], points = tries.flatMap(([x, z]) => [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].map(([a, b]) => [c.x + x + a, c.z + z + b, 0])), front = tries.map(([x, z]) => [0.35, 0.5, 0.65, 0.8, 1, 1.25].flatMap(b => [-0.3, -0.15, 0, 0.15, 0.3].map(a => [c.x + x + a, c.z + z + b, 0]))), every = [...points, ...front.flat()];
  m.g.position.set(0, 0, 0); m.g.quaternion.identity(); m.turret.rotation.y = 0; m.g.updateMatrixWorld(true);
  let shield = 0; m.g.traverse(o => { // the height of the highest triangle over each point
    if (!o.isMesh || o.isInstancedMesh) return; const p = o.geometry.attributes.position, index = o.geometry.index, n = index ? index.count : p.count, A = [0, 1, 2].map(() => new T.Vector3());
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) A[k].fromBufferAttribute(p, index ? index.getX(i + k) : i + k).applyMatrix4(o.matrixWorld); const [q, r, t] = A; if (OPEN.includes(v.type)) for (const a of A) if (Math.abs(a.x - c.x) < 0.9 && a.z > c.z - 0.3 && a.z < c.z + 2.4) shield = Math.max(shield, a.y); if (Math.max(q.y, r.y, t.y) < 1.4 || Math.max(q.z, r.z, t.z) < c.z - 1.3 || Math.min(q.z, r.z, t.z) > c.z + 1.4) continue;
      const area = (r.x - q.x) * (t.z - q.z) - (t.x - q.x) * (r.z - q.z); if (Math.abs(area) < 1e-7) continue;
      for (const at of every) { const u = ((r.x - at[0]) * (t.z - at[1]) - (t.x - at[0]) * (r.z - at[1])) / area, w = ((t.x - at[0]) * (q.z - at[1]) - (q.x - at[0]) * (t.z - at[1])) / area; if (u >= 0 && w >= 0 && u + w <= 1) at[2] = Math.max(at[2], u * q.y + w * r.y + (1 - u - w) * t.y); }
    }
  });
  let best = null; tries.forEach(([x, z], n) => { const all = points.slice(n * 5, n * 5 + 5).map(a => a[2]), y = Math.max(...all), ahead = Math.max(...front[n].map(a => a[2])), score = y - (y - Math.min(...all)) * 0.8 - Math.max(0, ahead - y - 0.15) * 3; if (!best || score > best.score + 0.04) best = { x: x + c.x, y: Math.max(y, shield - 0.05, Math.min(y + 0.3, ahead - 0.1)), z: z + c.z, score }; }); // high enough to see over a shield
  m.g.position.copy(up); m.g.quaternion.copy(turned); m.turret.rotation.y = turret; m.g.updateMatrixWorld(true);
  const spot = { x: best.x, y: Math.max(best.y, 1.9), z: best.z, cx: c.x, cz: c.z, fixed: !!v.spec.traverse }; roofs.set(v.type, spot); return spot;
}
const EYES = 0.31, OPEN = ["m56", "hellcat", "achilles"]; // how far your eyes are above the hatch
function tankEye(v) {
  const s = hatchSpot(v); if (!s) return null; const a = s.fixed ? 0 : v.turret, x = s.x - s.cx, z = s.z - s.cz - 0.12;
  return { x: s.cx + x * Math.cos(a) + z * Math.sin(a), y: s.y + EYES, z: s.cz - x * Math.sin(a) + z * Math.cos(a) };
}
// Takes away the glass, and everything of the plane that is right around your head, and puts it back
const trimmed = new WeakMap();
function openCanopy(v, m, own) {
  const [c, h] = Sim.cockpitBox(v), eye = [0, c.y + h.y * 0.6, c.z], at = new T.Vector3(), back = new T.Matrix4(); m.g.updateMatrixWorld(true); back.copy(m.g.matrixWorld).invert();
  m.g.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.material === M.blur) return; if (o.material === M.glass) { o.visible = !own; return; }
    if (!own) { if (o.userData.whole) o.geometry = o.userData.whole; return; }
    const whole = o.userData.whole ||= o.geometry; let part = trimmed.get(whole);
    if (!part) {
      const p = whole.attributes.position, index = whole.index, n = index ? index.count : p.count, keep = [], to = back.clone().multiply(o.matrixWorld);
      for (let i = 0; i < n; i += 3) {
        const t = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k); let x = 0, y = -99, z = 0; for (const k of t) { at.fromBufferAttribute(p, k).applyMatrix4(to); x += at.x / 3; y = Math.max(y, at.y); z += at.z / 3; } // y: its highest corner
        x -= eye[0]; y -= eye[1]; z -= eye[2]; if (Math.abs(x) < 1.05 && y < 1.1 && z > -2.2 && ((z < 1.15 && y > -0.34) || (z < 2.8 && y > -0.2))) continue; keep.push(...t);
      }
      part = new T.BufferGeometry(); for (const k in whole.attributes) part.setAttribute(k, whole.attributes[k]); part.setIndex(keep); trimmed.set(whole, part);
    }
    o.geometry = part;
  });
}
function syncFirst(w, dt, v, m, hideId, first) {
  if (cockpit) cockpit.visible = false; if (hatch) hatch.visible = false; if (!v || !m || v.kind === "soldier") return;
  const own = first && v.id !== hideId;
  if (v.kind === "plane") {
    if (own !== !!m.open) { openCanopy(v, m, own); m.open = own; if (!own && m.disc) { m.disc.visible = false; for (const p of m.props) p.visible = true; } } if (!own) return;
    for (const p of m.props || []) if (Math.abs(p.position.x) < 0.2) { // a propeller right in front of you: a blur while it spins
      if (!m.disc) { m.disc = new T.Mesh(new T.CircleGeometry(1.5, 40), M.blur ||= new T.MeshBasicMaterial({ color: 0x23282a, transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide })); m.disc.position.copy(p.position); p.parent.add(m.disc); }
      m.disc.visible = !v.broken.engine && v.throttle > 0.1; p.visible = !m.disc.visible;
    }
    const e = Sim.pilotEye(v), g = kit().show(v, w, dt); m.g.visible = !m.temporary; if (g.parent !== scene) scene.add(g); cockpit = g; g.visible = true; g.position.set(e.x, e.y, e.z); g.quaternion.copy(m.g.quaternion);
  } else if (v.kind === "tank" && own) {
    const e = tankEye(v); if (!e) return; if (!hatch) scene.add(hatch = kit().hatch()); hatch.visible = !OPEN.includes(v.type); // no roof, no hatch
    hatch.quaternion.copy(m.g.quaternion); hatch.position.set(e.x, e.y - EYES + 0.02, e.z).applyQuaternion(m.g.quaternion).add(m.g.position); hatch.rotateY(v.spec.traverse ? 0 : v.turret); hatch.translateZ(0.12);
  }
}
function syncVehicles(w, dt, hideId, myId, first) {
  const seen = new Set(); let ours = null;
  let upgraded = false; // Spread geometry work over frames when several downloads finish at once.
  for (const v of [...w.vehicles, ...Sim.riders(w)]) {
    seen.add(v.id);
    let m = models.get(v.id);
    const paint = v.player.paint && v.player.paint[v.type];
    if (m && m.temporary && MODELS[v.type] && (!upgraded || v.id === myId)) {
      dropModel(m); m = null; upgraded = true;
    }
    if (m && m.key !== paintKey(paint)) { dropModel(m); m = null; } // repainted
    if (!m) { m = makeModel(v.type, v.team, paint); models.set(v.id, m); scene.add(m.g); }
    m.g.visible = v.id !== hideId && (v.kind !== "soldier" || v.chute || camera.position.distanceTo(m.g.position) < 700);
    m.g.position.set(v.x, v.y, v.z); m.g.quaternion.setFromRotationMatrix(basis.makeBasis(v3(v.X), v3(v.Y), v3(v.Z)));
    if (v.kind === "soldier") {
      if (v.boat) { m.g.visible = false; continue; } // sitting inside the plane
      const open = v.chute === "open"; if (open && !m.chute) { m.chute = chuteModel(v.team); m.g.add(m.chute); m.open = 0; } if (m.chute) { m.chute.visible = open; if (open) { m.open = Math.min(1, m.open + dt * 2.5); m.chute.scale.set(0.25 + 0.75 * m.open, 0.6 + 0.4 * m.open, 0.25 + 0.75 * m.open); m.g.rotateZ(Math.sin(performance.now() / 900 + v.id) * 0.06); m.g.rotateX(Math.sin(performance.now() / 1100 + v.id) * 0.05); } }
      if (v.nest) { if (v.nest.type === "pillbox") m.g.visible = false; m.legs[0].rotation.x = m.legs[1].rotation.x = 0; m.arms.rotation.x = 0; m.rifle.visible = m.launcher.visible = false; continue; }
      m.stride += v.speed * dt * 1.5; const swing = Math.min(1, v.speed / 5) * (v.running ? 0.95 : 0.6) * Math.sin(m.stride);
      m.legs[0].rotation.x = v.air ? 0.5 : swing; m.legs[1].rotation.x = v.air ? -0.4 : -swing;
      m.toss = Math.max(0, (m.toss || 0) - dt * 2.6); m.arms.rotation.x = (v.running ? 0.5 : -v.pitch) - Math.sin(m.toss * Math.PI) * 1.3; m.rifle.visible = v.weapon !== "rocket"; m.launcher.visible = !m.rifle.visible;
      const own = !!first && v.id === myId; if (own || m.bare) { for (const c of m.g.children) if (c !== m.arms && c !== m.chute) c.visible = !own; m.bare = own; m.arms.position.set(0, 1.4, 0); }
      if (own) { // only your arms and gun, held in front of the camera
        const p = first.pitch, low = 0.25; m.g.rotation.set(0, first.yaw, 0); m.arms.position.set(0, 1.65 - low * Math.cos(p), low * Math.sin(p)); m.arms.rotation.x = -p + (v.running ? 0.3 : 0) - Math.sin(m.toss * Math.PI) * 1.3;
      }
      continue;
    }
    if (v.type === "carrier") { // too big to rock in the waves
      m.radar.rotation.y += dt * 1.5; m.big = true;
      m.turrets.forEach((t, n) => { t.kick *= Math.exp(-6 * dt); t.t.rotation.y = v.turrets[n]; t.guns.rotation.x = -v.up; t.guns.position.z = 0.8 - t.kick; });
      if (Math.abs(v.speed) > 1 && Math.random() < dt * 14) for (const s of [-1, 1]) { const z = v.speed > 0 ? 70 : -74, x = s * (v.speed > 0 ? 6 : 11); puff(v.x + v.X.x * x + v.Z.x * z, v.y + 0.3, v.z + v.X.z * x + v.Z.z * z, 0xe6eef0, 1.2, 2.2, 0.2, v.X.x * s * 1.5, 0, v.X.z * s * 1.5); }
      if (v.parts.hull < 50 && Math.random() < dt * (v.parts.hull < 25 ? 16 : 8)) puff(v.x + v.X.x * 15 + rnd(4), v.y + 10, v.z - v.Z.z * 30 + rnd(8), Math.random() < 0.25 ? 0xff8a34 : 0x3b3a38, 2.8, 4, 6);
      continue;
    }
    if (v.kind === "ship") {
      const bob = Math.sin(performance.now() / 1300 + v.id); const calm = 30 / v.spec.long, L = v.spec.long, B = v.spec.beam; m.big = !!v.spec.flak;
      m.g.position.y += bob * 0.18 * calm; m.g.rotateX(bob * 0.006 * calm); m.g.rotateZ(Math.sin(performance.now() / 1700 + v.id) * 0.012 * calm);
      if (m.scope) { m.g.position.y -= 1.8 * v.deep; m.scope.position.y += ((v.scope ? 1.8 * v.deep : -4.2) - m.scope.position.y) * Math.min(1, 4 * dt); if (v.deep > 0 && v.deep < 1) { if (Math.random() < dt * 40) puff(v.x + v.Z.x * rnd(24) + rnd(2), map.sea + 0.2, v.z + v.Z.z * rnd(24) + rnd(2), 0xe6eef0, 1, 1.4, 0.4); } if (Sim.hidden(v)) { if (v.scope && v.speed > 1 && Math.random() < dt * 14) puff(v.x + v.Z.x * 2.5, map.sea + 0.1, v.z + v.Z.z * 2.5, 0xe6eef0, 0.3, 1.2, 0.1); continue; } } // nothing but the periscope can be seen
      m.turrets.forEach((t, n) => { t.kick *= Math.exp(-4 * dt); t.t.rotation.y = v.turrets[n]; t.guns.rotation.x = -v.up; t.guns.position.z = (t.rest || 1.4) - t.kick; });
      const side = 0.75; if (Math.abs(v.speed) > 2 && Math.random() < dt * 22) for (const [s, z] of [[rnd(B * 0.6), -L], [-B * side - Math.random(), L * 0.6], [B * side + Math.random(), L * 0.6]]) puff(v.x + v.X.x * s + v.Z.x * z, v.y + 0.2, v.z + v.X.z * s + v.Z.z * z, 0xe6eef0, 0.9, 1.8, 0.2, v.X.x * s * 0.5, 0, v.X.z * s * 0.5);
      if (v.parts.hull < 50 && Math.random() < dt * (v.parts.hull < 25 ? 14 : 6)) puff(v.x + rnd(2) - v.Z.x * L * 0.14, v.y + L * 0.3, v.z + rnd(2) - v.Z.z * L * 0.14, Math.random() < 0.25 ? 0xff8a34 : 0x3b3a38, 1.8, 3, 5);
      continue;
    }
    if (v.kind === "tank") {
      m.turret.rotation.y = v.turret; m.gun.rotation.x = -v.gun; m.kick *= Math.exp(-7 * dt); m.gun.position.z = -m.kick; rollTracks(m, v, dt);
      if (v.snowed && v.player.input.throttle && Math.random() < dt * 20) puff(v.x - v.Z.x * 3 + rnd(1.5), v.y + 0.4, v.z - v.Z.z * 3 + rnd(1.5), 0xf4f8fb, 0.9, 0.9, 1.5); // spinning tracks throw up snow
      if (Math.abs(v.speed) > 5 && Math.random() < dt * 14) puff(v.x - v.Z.x * 3 + rnd(1.5), v.y + 0.4, v.z - v.Z.z * 3 + rnd(1.5), look_.dust || 0xa79a78, 1.2, 1.1, 0.6);
    } else {
      if (m.swivel.length) {
        const down = v.spec.hover && (v.hovering > 0 || (v.ground && v.throttle > 0.1)) ? v.ground ? 1 : v.hovering : 0; m.tip = (m.tip || 0) + (down - (m.tip || 0)) * Math.min(1, 5 * dt); for (const n of m.swivel) n.rotation.x = -m.tip * 1.45;
        const low = v.y - height(v.x, v.z); if (down > 0.5 && low < 14 && Math.random() < dt * 30) { const a = Math.random() * 6.3; puff(v.x + Math.cos(a) * 2, Math.max(height(v.x, v.z), map.sea) + 0.4, v.z + Math.sin(a) * 2, low > 0 && height(v.x, v.z) < map.sea ? 0xe6eef0 : look_.dust || 0xa79a78, 1.1, 1.1, 0.4, Math.cos(a) * 14, 0, Math.sin(a) * 14); } // dust blown away from below
      }
      if (m.rotors) {
        const goal = v.broken.engine ? 5 : v.ground ? 9 : 26; m.whirl = (m.whirl ?? goal) + (goal - (m.whirl ?? goal)) * Math.min(1, 1.5 * dt);
        for (const r of m.rotors) { r.turn.rotation.y += r.way * m.whirl * dt; r.blur.visible = m.whirl > 15; } if (m.tail) { m.tail.turn.rotation.y += (v.broken.tail ? 3 : m.whirl * 1.7) * dt; m.tail.blur.visible = m.whirl > 15 && !v.broken.tail; }
        m.chin.rotation.y = v.turret || 0; m.barrel.rotation.x = -(v.gun || 0);
        const under = Sim.floor(w, v.x, v.z), low = v.y - under; if (low < 14 && m.whirl > 12 && Math.random() < dt * 26) { const a = Math.random() * 6.3, wet = under <= map.sea + 0.1 && height(v.x, v.z) < map.sea; puff(v.x + Math.cos(a) * 3, under + 0.4, v.z + Math.sin(a) * 3, wet ? 0xe6eef0 : look_.dust || 0xa79a78, 1, 1, 0.4, Math.cos(a) * 12, 0, Math.sin(a) * 12); } // wind from the rotor
      }
      if (m.props) for (const p of m.props) p.rotation.z += dt * (v.broken.engine ? 1 : 4 + v.throttle * 24);
      setGlow(m, v.broken.engine ? 0 : v.boosting ? 1.5 : 0.2 + v.throttle * 0.8); m.gear.visible = v.ground || v.y - Sim.floor(w, v.x, v.z) < 14 || nearCarrier(w, v); m.missiles.forEach((b, i) => b.visible = i < v.missiles);
    }
    if (v.id === myId) ours = [v, m];
    if (v.boosting) for (const [x, y, z] of m.engines) for (let i = 0; i < 2; i++) {
      const b = -z + 0.2 + Math.random() * v.speed * dt; puff(v.x - v.Z.x * b + v.X.x * x + v.Y.x * y, v.y - v.Z.y * b + v.X.y * x + v.Y.y * y, v.z - v.Z.z * b + v.X.z * x + v.Y.z * y, i ? 0xff8a34 : 0xffe08a, i ? 0.36 : 0.26, 0.14);
    }
    const bad = Object.values(v.broken).filter(Boolean).length + (v.parts.engine < 50 ? 1 : 0);
    const air = v.kind === "plane", mine = v.id === myId;
    if (v.fire && Math.random() < dt * 60) { // flames from the engine, then black smoke
      const b = (air ? 2.5 : 2) + Math.random() * v.speed * dt, big = (mine ? 0.45 : 1) * (v.spec.scale || 1);
      puff(v.x - v.Z.x * b + rnd(0.4), v.y - v.Z.y * b + (air ? 0.3 : 1.7), v.z - v.Z.z * b + rnd(0.4), Math.random() < 0.5 ? 0xff8a34 : 0xffd36b, big, mine ? 0.18 : 0.35, 1);
      const far = air ? b + 7 : b + 0.6; if (Math.random() < 0.2) puff(v.x - v.Z.x * far, v.y - v.Z.y * far + (air ? 0.5 : mine ? 1.8 : 2.6), v.z - v.Z.z * far, 0x3b3a38, big * 0.8, mine ? 0.4 : 1.5, 1.5);
    }
    if (Sim.leaking(v) && v.fuel > 0 && Math.random() < dt * 30) { // fuel dripping out of the back
      const b = air ? 3 + Math.random() * v.speed * dt : 2.6, s = rnd(0.4);
      puff(v.x - v.Z.x * b + v.X.x * s, v.y - v.Z.y * b + (air ? -0.3 : 0.9), v.z - v.Z.z * b + v.X.z * s, 0xc9a24a, air ? (mine ? 0.22 : 0.5) : 0.28, air ? (mine ? 0.5 : 1.3) : 0.7, -2.5);
    }
    const back = air ? 0 : 2.4; // tanks smoke from the engine at the back. Your own smoke is small, so you can still see
    if (bad && !v.fire && Math.random() < dt * 16 * bad) puff(v.x - v.Z.x * back + rnd(0.6), v.y + (air ? 0.3 : mine ? 1.2 : 1.8), v.z - v.Z.z * back + rnd(0.6), 0x3b3a38, air ? (mine ? 0.35 : 1.1) : mine ? 0.3 : 1.3, mine ? (air ? 0.35 : 0.5) : 1.8, mine && !air ? 1 : 2.5);
  }
  syncFirst(w, dt, ...(ours || [null, null]), hideId, !!first);
  for (const [id, m] of models) if (!seen.has(id)) { models.delete(id); const until = burnt.get(id); burnt.delete(id); if (until && m.kind === "tank") burnTank(m, until, w); else if (lost.delete(id)) fallen.push({ m, time: 0 }); else dropModel(m); }
  stepWrecks(w, dt);
  for (const f of fallen) if (f.m.kind === "ship") { // ships tip over and sink
    f.time += dt; f.m.g.position.y -= dt * (0.5 + f.time * 0.5); f.m.g.rotateX(dt * 0.05); f.m.g.rotateZ(dt * 0.06);
    if (Math.random() < dt * 10) puff(f.m.g.position.x + rnd(6), map.sea + 1, f.m.g.position.z + rnd(20), Math.random() < 0.5 ? 0x3b3a38 : 0xe6eef0, 2, 2.5, 3);
    if (f.time > (f.m.big ? 13 : 9)) dropModel(f.m);
  } else { f.time += dt; f.m.g.rotateX(-Math.max(0, Math.min(dt, 0.35 - f.time + dt)) * 4.3); if (f.time > 3) dropModel(f.m); } // soldiers fall over
  fallen = fallen.filter(f => f.time <= (f.m.kind !== "ship" ? 3 : f.m.big ? 13 : 9));
}
const shellGeo = new T.BoxGeometry(0.16, 0.16, 1);
const tracer = SHOTS.map(color => new T.MeshBasicMaterial({ color, toneMapped: false }));
// ---------- Pillboxes and anti-air guns ----------
const nestModels = new Map();
function nestModel(n) {
  const g = new T.Group(), turn = new T.Group(), gun = new T.Group(), mark = n.point.owner < 0 ? M.paint : M.teams[n.point.owner]; turn.add(gun); g.add(turn);
  const drum = (r1, r2, h, y, m) => { const o = new T.Mesh(new T.CylinderGeometry(r1, r2, h, 8), m); o.rotation.y = Math.PI / 8; o.position.y = y; o.castShadow = o.receiveShadow = true; g.add(o); };
  if (n.type === "pillbox") {
    drum(2.75, 2.95, 3.05, -0.02, M.concrete); drum(2.3, 2.3, 0.7, 1.8, M.track); drum(3.05, 3.05, 0.55, 2.4, M.concrete); drum(2.2, 2.9, 0.25, 2.8, M.concrete); drum(2.81, 2.83, 0.2, 1.3, mark); // walls, the dark slit, the roof, and the team color
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; box(g, 0.3, 0.75, 0.3, Math.sin(a) * 2.6, 1.8, Math.cos(a) * 2.6, M.concrete); }
    gun.position.y = 1.85; tube(gun, 0.07, 0.09, 1.5, 0, 0, 2.7, M.steel); tube(gun, 0.12, 0.12, 0.7, 0, 0, 2.4, M.track);
  } else if (n.type === "flak88") {
    drum(1.4, 1.6, 0.4, 0.2, M.concrete);
    drum(0.55, 0.95, 0.95, 0.85, M.steel);
    for (const side of [-1, 1]) {
      box(g, 0.38, 0.32, 4.5, 0, 0.28, 0, M.track).rotation.y = side * Math.PI / 4;
      box(turn, 0.28, 1.14, 0.74, side * 0.52, 1.62, 0, M.steel);
      box(turn, 0.94, 1.42, 0.12, side * 0.92, 1.83, 0.62, mark);
      tube(turn, 0.31, 0.31, 0.14, side * 0.74, 1.76, 0, M.track, "x");
    }
    gun.position.y = 2;
    box(gun, 0.62, 0.55, 1.4, 0, 0, -0.22, M.track);
    tube(gun, 0.09, 0.19, 3.6, 0, 0, 2, M.steel);
    tube(gun, 0.14, 0.14, 0.22, 0, 0, 3.83, M.track);
    tube(gun, 0.1, 0.14, 1.9, 0, 0.25, 0.78, M.steel);
  } else if (n.type === "howitzer") {
    drum(2.2, 2.4, 0.35, 0.1, M.concrete);
    drum(0.8, 1.1, 1.1, 0.8, M.steel);
    box(turn, 1.6, 0.45, 1.8, 0, 1.4, 0, M.track);
    for (const side of [-1, 1]) {
      box(turn, 0.24, 1, 0.7, side * 0.61, 1.9, 0, M.steel);
      box(turn, 1.05, 1.65, 0.14, side * 0.98, 1.95, 0.58, mark);
      tube(turn, 0.74, 0.74, 0.42, side * 1.12, 1, 0, M.track, "x");
      tube(turn, 0.35, 0.35, 0.48, side * 1.12, 1, 0, M.steel, "x");
    }
    gun.position.y = 2;
    box(gun, 0.85, 0.75, 1.55, 0, 0, -0.26, M.track);
    tube(gun, 0.18, 0.28, 3.8, 0, 0, 2.1, M.steel);
    tube(gun, 0.29, 0.29, 0.48, 0, 0, 4, M.track);
    tube(gun, 0.13, 0.13, 2, 0, 0.33, 1.2, M.track);
  } else {
    for (let i = 0; i < 12; i++) for (const y of [0.2, 0.55]) { const a = (i + (y > 0.3 ? 0.5 : 0)) * Math.PI / 6, b = box(g, 0.98, 0.36, 0.5, Math.sin(a) * 1.75, y, Math.cos(a) * 1.75, M.sandbag ||= mat(0x9a8a66)); b.rotation.y = a; } // sandbags
    tube(g, 0.35, 0.75, 1.3, 0, 0.6, 0, M.steel, "y"); box(turn, 0.75, 0.5, 0.9, 0, 1.45, 0, M.track); for (const s of [-1, 1]) box(turn, 0.1, 0.9, 0.5, s * 0.55, 1.8, 0, M.steel);
    gun.position.y = 2; for (const s of [-1, 1]) { tube(gun, 0.05, 0.07, 2.1, s * 0.3, 0, 1.2, M.steel); tube(gun, 0.09, 0.09, 0.25, s * 0.3, 0, 2.2, M.track); box(gun, 0.2, 0.28, 0.9, s * 0.3, 0, -0.1, M.track); box(gun, 0.5, 0.75, 0.06, s * 0.68, 0.1, 0.5, mark); }
  }
  join(g); g.position.set(n.x, n.y, n.z); return { g, turn, gun, owner: n.point.owner };
}
function syncNests(w) {
  for (const n of w.nests) {
    let m = nestModels.get(n.id);
    if (m && m.owner !== n.point.owner) { dropModel(m); m = null; } // captured: new colors
    if (!m) { m = nestModel(n); nestModels.set(n.id, m); scene.add(m.g); }
    m.g.visible = !n.dead; m.turn.rotation.y = n.yaw; m.gun.rotation.x = -n.pitch;
    if (n.dead && Math.random() < 0.05) puff(n.x + rnd(1.5), n.y + 0.8, n.z + rnd(1.5), 0x3b3a38, 0.9, 2.2, 1.6);
  }
}
function missileModel(m) {
  const g = new T.Group(); tube(g, 0.16, 0.16, 2.2, 0, 0, 0, M.paint); tube(g, 0.01, 0.16, 0.5, 0, 0, 1.35, M.teams[m.team]);
  box(g, 1, 0.06, 0.4, 0, 0, -0.9, M.steel); box(g, 0.06, 1, 0.4, 0, 0, -0.9, M.steel); return g;
}
// The small drones that soldiers fly. You don't see your own, because you look out of its camera.
const droneMeshes = new Map(); let ownDrone = 0;
function droneModel(d) {
  const g = new T.Group(), props = []; g.scale.setScalar(1.5);
  box(g, 0.16, 0.09, 0.42, 0, 0, 0, M.track); box(g, 0.12, 0.08, 0.26, 0, 0.08, -0.03, M.teams[d.team]); tube(g, 0.055, 0.055, 0.4, 0, -0.1, 0.05, M.steel); tube(g, 0.005, 0.06, 0.16, 0, -0.1, 0.33, M.teams[d.team]); // the body, the battery, and the charge underneath
  box(g, 0.08, 0.08, 0.06, 0, 0.03, 0.23, M.glass);
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const arm = box(g, 0.04, 0.03, 0.42, x * 0.15, 0, z * 0.15, M.track); arm.rotation.y = x * z * Math.PI / 4; tube(g, 0.035, 0.035, 0.08, x * 0.3, 0.04, z * 0.3, M.steel, "y");
    const p = new T.Group(); p.position.set(x * 0.3, 0.09, z * 0.3); g.add(p); box(p, 0.03, 0.008, 0.34, 0, 0, 0, M.rubber); props.push(p);
  }
  join(g); g.userData.props = props; return g;
}
function syncDrones(w, dt) {
  syncFlying(w.drones, droneMeshes, droneModel);
  for (const d of w.drones) { const g = droneMeshes.get(d.id); g.visible = d.id !== ownDrone; g.rotation.set(Math.min(0.5, Math.hypot(d.v.x, d.v.z) * 0.018), d.yaw, 0, "YXZ"); for (const p of g.userData.props) p.rotation.y += dt * 40; }
}
function syncFlying(list, store, make) {
  const seen = new Set();
  for (const s of list) {
    seen.add(s.id); let m = store.get(s.id);
    if (!m) { m = make(s); store.set(s.id, m); scene.add(m); }
    m.position.set(s.x, s.y, s.z); if (s.v.x || s.v.y || s.v.z) m.lookAt(s.x + s.v.x, s.y + s.v.y, s.z + s.v.z);
  }
  for (const [id, m] of store) if (!seen.has(id)) { scene.remove(m); store.delete(id); }
}

// ---------------- Smoke, fire and dirt ----------------
const rnd = s => (Math.random() - 0.5) * 2 * s, FIRE = new Set([0xffd36b, 0xff8a34, 0xffb347, 0xffb05c, 0xffe08a]);
function buildPuffs() { smoke = Looks.smoke(); scene.add(smoke.mesh); }
// Fire colors glow. Everything else is smoke, dust, or spray. more: { heavy: falls down, spark: a small bright dot, thick: how hard it is to see through }
function puff(x, y, z, color, size, life, rise = 0, vx = 0, vy = 0, vz = 0, more) {
  while (puffs.length >= Looks.LEVELS[level].puffs) puffs.shift();
  const fire = more && more.spark ? 2 : FIRE.has(color) ? 1 : 0;
  puffs.push({ x, y, z, color, size, life, max: life, vx, vy: vy + rise, vz, fire, heavy: more && more.heavy || 0, thick: more && more.thick || 0.8, turn: Math.random() * 6.3, spin: rnd(0.9), seed: Math.random() });
}
function blast(x, y, z, size) {
  const low = y - height(x, z) < 1.5 + size * 0.5 && !(map.plan.sea !== undefined && height(x, z) < map.sea), much = level === "low" ? 0.6 : 1;
  puff(x, y + size * 0.3, z, 0xffe08a, size * 2.4, 0.11, 0, 0, 0, 0, { spark: true }); // flash
  for (let i = 0; i < 5 + size * 3; i++) puff(x + rnd(size * 0.6), y + rnd(size * 0.4) + 0.5, z + rnd(size * 0.6), i % 3 ? 0xff8a34 : 0xffd36b, size * (0.45 + Math.random() * 0.5), 0.3 + Math.random() * 0.35, 2, rnd(5 * size), Math.random() * 6 * size, rnd(5 * size));
  for (let i = 0; i < (4 + size * 3) * much; i++) puff(x + rnd(size * 0.8), y + rnd(size * 0.4) + 0.6, z + rnd(size * 0.8), [0x2b2723, 0x4a443c, 0x6b6152][i % 3], size * (0.7 + Math.random() * 0.7), 1 + Math.random() * 1.5 + size * 0.25, 2.5 + Math.random() * 2, rnd(4 * size), Math.random() * 5 * size, rnd(4 * size), { thick: 0.75 });
  for (let i = 0; i < (5 + size * 3) * much; i++) puff(x, y + 0.4, z, 0xffb347, 0.07 + size * 0.035, 0.4 + Math.random() * 0.6, 0, rnd(16 + size * 5), 5 + Math.random() * (9 + size * 4), rnd(16 + size * 5), { spark: true, heavy: 16 });
  if (!low) return;
  if (size > 0.6) burns.add(x, z, size * 1.25, height);
  for (let i = 0; i < (4 + size * 4) * much; i++) puff(x + rnd(size * 0.4), y + 0.3, z + rnd(size * 0.4), look_.dust || (i % 2 ? 0x4d3f2c : 0x6b5a40), 0.12 + Math.random() * 0.12 * size, 0.7 + Math.random() * 0.8, 0, rnd(5 * size), 6 + Math.random() * 6 * size, rnd(5 * size), { heavy: 18, thick: 1 });
}
function event(e) {
  if (e.type === "blast") blast(e.x, e.y, e.z, e.size);
  if (e.type === "destroyed" && e.wreck) burnt.set(e.id, e.wreck);
  if (e.type === "destroyed" && e.kind === "ship") { lost.add(e.id); for (let i = 0; i < (e.big ? 9 : 4); i++) blast(e.x + rnd(e.big ? 14 : 5), e.y + (e.big ? 11 : 4) + rnd(2), e.z + rnd(e.big ? 60 : 16), e.big ? 4.5 : 3.4); return; }
  if (e.type === "depth" && under) for (let i = 0; i < 40; i++) puff(e.x + rnd(9), map.sea - 6 + rnd(6), e.z + rnd(9), 0xd6eef0, 1 + Math.random() * 1.5, 1.2 + Math.random(), 3, rnd(5), rnd(5), rnd(5)); // bubbles
  if (e.type === "depth") for (let i = 0; i < 46; i++) { const a = Math.random() * 6.3, r = Math.random() * 5; puff(e.x + Math.sin(a) * r, map.sea + 0.3, e.z + Math.cos(a) * r, i % 4 ? 0xeef5f7 : 0xb7d0d8, 1.6 + Math.random(), 1.5 + Math.random(), 0, Math.sin(a) * r * 0.8, 12 + Math.random() * 22, Math.cos(a) * r * 0.8, { heavy: 14 }); }
  if (e.type === "throw") { const m = models.get(e.id); if (m) m.toss = 1; }
  if (e.type === "smoke") for (let i = 0; i < 14; i++) puff(e.x + rnd(1), e.y + 0.3, e.z + rnd(1), 0xe3e5e2, 1.6, 1.6, 0.5, rnd(9), 1, rnd(9));
  if (e.type === "touch") for (let i = 0; i < 8; i++) puff(e.x + rnd(0.7), e.y + 0.2, e.z + rnd(0.7), look_.dust || 0xa79a78, 0.6, 0.8, 0.4, rnd(3), 0, rnd(3));
  if (e.type === "torpedo") for (let i = 0; i < 12; i++) puff(e.x + rnd(2), map.sea + 0.2, e.z + rnd(2), 0xe6eef0, 0.8, 1, 0.3, rnd(3), 2, rnd(3));
  if (e.type === "catapult") for (let i = 0; i < 16; i++) puff(e.x + rnd(3), e.y - 1.2, e.z + rnd(8), 0xeaf0f2, 0.8, 1.3, 1.2, rnd(2), 0, rnd(2));
  if (e.type === "splash") for (let i = 0; i < 4 + e.size * 8; i++) puff(e.x + rnd(e.size), map.sea + 0.3, e.z + rnd(e.size), i % 3 ? 0xeaf3f6 : 0xbfd8e0, 0.35 * e.size + 0.1, 0.7 + e.size * 0.35, 0, rnd(e.size * 2), (4 + Math.random() * 9) * e.size, rnd(e.size * 2));
  if (e.type === "cannon" && e.big) { const m = models.get(e.id); if (m && m.turrets) m.turrets[e.turret].kick = 1.4; for (let i = 0; i < 12 * e.boom; i++) puff(e.x + rnd(1.2 * e.boom), e.y + rnd(e.boom), e.z + rnd(1.2 * e.boom), i < 5 * e.boom ? 0xffb347 : 0xb9b4a8, 1.3 * e.boom, i < 5 * e.boom ? 0.15 : 1.4, 1, rnd(4), 0, rnd(4)); return; }
  if (e.type === "destroyed" && e.kind === "soldier") { lost.add(e.id); for (let i = 0; i < 5; i++) puff(e.x + rnd(0.4), e.y - 0.6, e.z + rnd(0.4), 0xa79a78, 0.4, 0.7, 0.4, rnd(1.5), 0, rnd(1.5)); }
  else if (e.type === "destroyed") blast(e.x, e.y, e.z, 3.4);
  if (e.type === "cannon") { const m = models.get(e.id); if (m && e.turret !== undefined) m.turrets[e.turret].kick = 0.6; else if (m) m.kick = 0.8; for (let i = 0; i < 7; i++) puff(e.x + rnd(0.4), e.y + rnd(0.4), e.z + rnd(0.4), i < 3 ? 0xffd36b : 0xc9c4b6, 0.7, i < 3 ? 0.12 : 0.9, 0.8, rnd(2), 0, rnd(2)); }
  if (e.type === "rocket") for (let i = 0; i < 6; i++) puff(e.x + rnd(0.3), e.y + rnd(0.3), e.z + rnd(0.3), i < 2 ? 0xffd36b : 0xd8d3c6, 0.13, i < 2 ? 0.1 : 0.5, 0.5, rnd(1), 0, rnd(1));
  if (e.type === "mg" && e.flash) puff(e.x, e.y, e.z, 0xffd36b, 0.2, 0.05);
  if (e.type === "spark" || e.type === "bounce") for (let i = 0; i < (e.type === "bounce" ? 9 : 2); i++) puff(e.x, e.y, e.z, e.hit === undefined && e.type === "spark" ? 0xa79a78 : 0xffe08a, 0.28, 0.3, 0, rnd(9), Math.random() * 8, rnd(9));
  if (e.type === "collapse") collapse(e.n);
  if (e.type === "crack") crack(e);
  if (e.type === "tree") falling.push({ n: e.n, yaw: e.yaw, tilt: 0 });
}
// ---------------- Under water ----------------
// What you see from a submarine that dived, without the periscope: dark water, the bottom of the sea, and the surface like a ceiling.
// Only things on layer 1 are drawn then, so ships, planes, and land above the water can't be seen. The real sea is too shallow to look good, so this has its own bottom.
const FLOOR = -26, WATER = 0x0d3f4c, deepWater = new T.Color(WATER);
let under = false, sea = null;
const inDeep = (o, on) => o.traverse(c => on ? c.layers.enable(1) : c.layers.disable(1));
function seaModel() {
  const g = new T.Group(), c = document.createElement("canvas"), x = c.getContext("2d"); c.width = c.height = 256; x.fillStyle = "#8f8a68"; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) { x.fillStyle = ["rgba(60,66,50,.16)", "rgba(196,186,140,.16)", "rgba(40,52,48,.13)"][i % 3]; const r = 2 + Math.random() * 9, a = Math.random() * 256, b = Math.random() * 256; for (const p of [-256, 0, 256]) for (const q of [-256, 0, 256]) { x.beginPath(); x.ellipse(a + p, b + q, r * 1.7, r * 0.7, 0.3, 0, 6.3); x.fill(); } }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(16, 16); t.colorSpace = T.SRGBColorSpace;
  const bottom = new T.Mesh(new T.PlaneGeometry(400, 400), new T.MeshLambertMaterial({ map: t })), top = new T.Mesh(new T.PlaneGeometry(400, 400), new T.MeshBasicMaterial({ color: 0x4fa3ad, side: T.BackSide }));
  bottom.rotation.x = top.rotation.x = -Math.PI / 2; bottom.position.y = FLOOR; bottom.receiveShadow = true; g.add(bottom, top);
  const rocks = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), new T.MeshLambertMaterial({ color: 0x59604f, flatShading: true }), 121), weeds = new T.InstancedMesh(new T.ConeGeometry(0.22, 1, 5), new T.MeshLambertMaterial({ color: 0x3f6b3a, flatShading: true }), 484);
  const specks = new T.Points(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(Float32Array.from({ length: 1200 }, () => Math.random() * 60), 3)), new T.PointsMaterial({ color: 0xb9d8d4, size: 0.13, transparent: true, opacity: 0.55, depthWrite: false })); // they show that you are moving
  for (const m of [rocks, weeds, specks]) { m.frustumCulled = false; g.add(m); }
  inDeep(g, true); for (const o of [hemi, sun, smoke.mesh]) o.layers.enable(1);
  return { g, bottom, top, rocks, weeds, specks, at: "", islands: new T.Group() };
}
function showDeep(w) {
  if (!sea) { sea = seaModel(); scene.add(sea.g); sea.g.add(sea.islands); }
  const c = camera.position, X = Math.round(c.x / 25), Z = Math.round(c.z / 25), at = `${map.id} ${X} ${Z}`;
  if (sea.at !== at) { // rocks and weeds always stand in the same places
    if (!sea.at.startsWith(map.id + " ")) { // islands go all the way down
      for (const o of [...sea.islands.children]) { o.geometry.dispose(); sea.islands.remove(o); }
      for (const o of map.plan.islets || []) { const m = new T.Mesh(new T.CylinderGeometry(o.r, o.r * 1.5, -FLOOR + 2, 14), sea.rocks.material); m.position.set(o.x, map.sea + FLOOR / 2, o.z); m.layers.enable(1); sea.islands.add(m); }
    }
    sea.at = at; for (const m of [sea.bottom, sea.top]) m.position.set(X * 25, m === sea.top ? map.sea : map.sea + FLOOR, Z * 25);
    const hash = (a, b, n) => { const s = Math.sin(a * 127.1 + b * 311.7 + n * 74.7) * 43758.5453; return s - Math.floor(s); }; let n = 0, k = 0;
    for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
      const a = X + i, b = Z + j, px = (a + hash(a, b, 1) - 0.5) * 25, pz = (b + hash(a, b, 2) - 0.5) * 25, s = 0.5 + hash(a, b, 3) ** 3 * 4;
      dummy.position.set(px, map.sea + FLOOR + s * 0.2, pz); dummy.rotation.set(s, s * 3, 0); dummy.scale.set(s * 1.3, s * 0.8, s); dummy.updateMatrix(); sea.rocks.setMatrixAt(n++, dummy.matrix);
      const wx = (a + hash(a, b, 4) - 0.5) * 25, wz = (b + hash(a, b, 5) - 0.5) * 25;
      for (let q = 0; q < 4; q++) { const tall = 1.5 + hash(a, b, 6 + q) * 3.5; dummy.position.set(wx + (hash(a, b, 10 + q) - 0.5) * 3, map.sea + FLOOR + tall / 2, wz + (hash(a, b, 14 + q) - 0.5) * 3); dummy.rotation.set(0.12, q, 0.1); dummy.scale.set(1, tall, 1); dummy.updateMatrix(); sea.weeds.setMatrixAt(k++, dummy.matrix); }
    }
    sea.rocks.instanceMatrix.needsUpdate = sea.weeds.instanceMatrix.needsUpdate = true;
  }
  const s = sea.specks.geometry.attributes.position, p = s.array, wrap = (v, m) => m + ((v - m + 30) % 60 + 60) % 60 - 30;
  for (let i = 0; i < p.length; i += 3) { p[i] = wrap(p[i], c.x); p[i + 1] = Math.min(map.sea - 0.5, wrap(p[i + 1], c.y)); p[i + 2] = wrap(p[i + 2], c.z); } s.needsUpdate = true;
  for (const v of w.vehicles) { const m = models.get(v.id); if (m && m.scope) inDeep(m.g, Sim.hidden(v)); } // submarines that are down here too
  for (const m of shellMeshes.values()) inDeep(m, true); // torpedoes and depth charges
}
// The sea in its own colors, only while this one picture is drawn
function renderDeep(w) {
  showDeep(w); const back = scene.background.clone(), f = scene.fog, was = [f.color.clone(), f.near, f.far];
  scene.background.copy(deepWater); f.color.copy(deepWater); f.near = 8; f.far = 120; camera.layers.set(1); sea.g.visible = true;
  renderer.render(scene, camera);
  camera.layers.set(0); sea.g.visible = false; scene.background.copy(back); f.color.copy(was[0]); f.near = was[1]; f.far = was[2];
}
function draw(w, dt, hideId, myId, first) { // first: where you look in first person
  weather(dt);
  syncVehicles(w, dt, hideId, myId, first); syncNests(w);
  syncFlying(w.shells, shellMeshes, s => { if (s.kind === "torpedo") { const b = new T.Group(); tube(b, 0.3, 0.3, 5, 0, 0, 0, M.steel); tube(b, 0.1, 0.3, 0.7, 0, 0, 2.8, M.teams[s.team]); return b; } if (s.kind === "grenade" || s.kind === "smoke") { const b = new T.Group(), o = s.kind === "smoke" ? tube(b, 0.075, 0.075, 0.26, 0, 0, 0, M.steel) : new T.Mesh(new T.SphereGeometry(0.1, 10, 8), M.track); if (s.kind === "smoke") tube(b, 0.08, 0.08, 0.07, 0, 0, 0.05, M.teams[s.team]); else { o.scale.z = 1.3; b.add(o); } return b; } if (s.kind === "charge") { const b = new T.Group(); tube(b, 0.55, 0.55, 1.5, 0, 0, 0, M.track, "x"); for (const x of [-0.5, 0.5]) tube(b, 0.6, 0.6, 0.12, x, 0, 0, M.steel, "x"); return b; } if (s.bomb) { const b = new T.Group(); tube(b, 0.4, 0.36, 1.9, 0, 0, 0, M.track); tube(b, 0.05, 0.4, 0.6, 0, 0, 1.25, M.teams[s.team]); box(b, 1.1, 0.07, 0.6, 0, 0, -1.1, M.steel); box(b, 0.07, 1.1, 0.6, 0, 0, -1.1, M.steel); return b; } if (s.kind === "rocket") { const r = missileModel(s); r.scale.setScalar(0.55); return r; } const m = new T.Mesh(shellGeo, tracer[s.team]); s.big ? m.scale.set(4 * s.boom, 4 * s.boom, 6 * s.boom) : s.kind === "shell" ? m.scale.set(1.8, 1.8, 7) : m.scale.set(1, 1, 6); return m; });
  syncFlying(w.missiles, missileMeshes, missileModel); syncDrones(w, dt);
  for (const s of w.smokes || []) if (s.r > 1) for (let n = dt * 7 / Math.max(1, w.smokes.length / 2) + Math.random(); n >= 1; n--) { // thick white smoke, rolling slowly
    const a = Math.random() * 6.3, d = Math.sqrt(Math.random()) * s.r * 0.75; puff(s.x + Math.sin(a) * d, Math.max(height(s.x, s.z) + 1, s.y - 1 + Math.random() * s.r * 0.55), s.z + Math.cos(a) * d, [0xe3e5e2, 0xd2d5d2, 0xc4c8c6][n % 3 | 0], s.r * 0.45 + Math.random() * 0.6, 3, 0.15, rnd(0.8), 0, rnd(0.8), { thick: 1 });
  }
  for (const s of w.shells) if (s.kind === "torpedo" && Math.random() < dt * 40) { const b = Math.random() * s.v.z * dt; puff(s.x + rnd(0.5), map.sea + 0.12, s.z - b + rnd(0.5), 0xf0f7f8, 0.75, 3.2, 0.02); } // a white line of bubbles
  for (const s of w.shells) if (s.kind === "rocket") { const b = Math.random() * dt; puff(s.x - s.v.x * b, s.y - s.v.y * b, s.z - s.v.z * b, 0xd8d3c6, 0.28, 0.7); }
  for (const f of w.flares) { // bright burning dots with a trail of white smoke
    puff(f.x, f.y, f.z, 0xffb347, 0.38 + Math.random() * 0.22, 0.05, 0, f.v.x, f.v.y, f.v.z, { spark: true });
    if (Math.random() < dt * 26) puff(f.x, f.y, f.z, 0xe6e2d8, 0.55, 1.3, 0.4);
  }
  for (const m of w.missiles) for (let i = 0; i < 2; i++) { const b = Math.random() * dt; puff(m.x - m.v.x * b, m.y - m.v.y * b, m.z - m.v.z * b, i ? 0xe6e2d8 : 0xffb05c, i ? 0.55 : 0.4, i ? 0.9 : 0.12); }
  drawBases();
  w.points.forEach((q, i) => { const c = q.owner < 0 ? 0xf3f1e7 : TEAM[q.owner]; flags[i].flag.material.color.set(c); flags[i].ring.material.color.set(c); });
  for (const f of falling) { f.tilt = Math.min(1.5, f.tilt + dt * 3); placeTree(f.n, f.yaw, f.tilt); }
  falling = falling.filter(f => f.tilt < 1.5);
  for (const p of puffs) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = Math.exp((p.heavy ? -0.6 : -2.5) * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.heavy * dt; }
  puffs = puffs.filter(p => p.life > 0); smoke.light.copy(sun.color).lerp(tint.set(0xffffff), 0.4); smoke.show(puffs, camera);
  Looks.time.value += dt; skyMesh.position.copy(camera.position); grass.follow(camera.position, height, plant);
  if (under) renderDeep(w); else renderer.render(scene, camera);
}
const sunSide = new T.Vector3(0, 1, 0).cross(Looks.SUN).normalize(), sunUp = new T.Vector3().crossVectors(Looks.SUN, sunSide);
function look(pos, dir, fov, focus, near = 0.5, tilt = 0) { // tilt: how far your head leans to the side
  const out = Math.hypot(dir.x, dir.z) || 1, s = Math.sin(tilt), c = Math.cos(tilt); camera.up.set(-dir.x * dir.y / out * c - dir.z / out * s, out * c, -dir.z * dir.y / out * c + dir.x / out * s);
  camera.position.set(pos.x, pos.y, pos.z); camera.lookAt(pos.x + dir.x, pos.y + dir.y, pos.z + dir.z);
  if (camera.fov !== fov || camera.near !== near) { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
  // Shadows move in steps of one shadow dot, so their edges don't shimmer.
  const dot = 220 / sun.shadow.mapSize.x, side = sunSide.clone().multiplyScalar(Math.round(sunSide.dot(focus) / dot) * dot), up = sunUp.clone().multiplyScalar(Math.round(sunUp.dot(focus) / dot) * dot);
  sun.target.position.copy(Looks.SUN).multiplyScalar(Looks.SUN.dot(focus)).add(side).add(up); sun.position.copy(sun.target.position).addScaledVector(Looks.SUN, 240);
}
function project(p) {
  const v = new T.Vector3(p.x, p.y, p.z).project(camera);
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, front: v.z < 1 && v.z > -1 };
}
// Your own team is always blue and the enemy red, also when you are on the second team
function setBlue(team) {
  if (team === blue) return; blue = team; for (const list of [TEAM, TEXT, SHOTS]) list.reverse();
  M.teams.forEach((m, t) => m.color.set(TEAM[t])); tracer.forEach((m, t) => m.color.set(SHOTS[t]));
}
function newWorld() {
  for (const m of [...models.values(), ...nestModels.values()]) dropModel(m); models.clear(); nestModels.clear(); // vehicle numbers start over in a new battle
  buildLand(); for (const n of [...cracks.keys()]) clearCracks(n); rubbleMesh.count = rubbleNext = 0; map.trees.forEach((t, i) => placeTree(i, 0, 0)); falling = []; puffs = []; fallen.forEach(f => dropModel(f.m)); fallen = []; lost.clear(); wrecks.forEach(k => dropModel(k.m)); wrecks = []; burnt.clear(); }
// Graphics level: low, medium, or high. It can change in the middle of a battle.
function setLevel(l) {
  level = Looks.LEVELS[l] ? l : "medium"; const L = Looks.LEVELS[level]; if (!renderer) return;
  sun.shadow.mapSize.set(L.shadow, L.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  grass.set(L.grass); resize();
}
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Looks.LEVELS[level].ratio)); renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
globalThis.View = { openTank: v => OPEN.includes(v.type), tankEye, set under(on) { under = on; }, set ownDrone(id) { ownDrone = id; }, LOOKS, requestModel, preloadModels, findFlag, setLevel, get level() { return level; }, init, preview, picture, draw, look, project, event, resize, newWorld, drawCalls: () => renderer.info.render.calls, fov: () => camera.fov, TEAM: TEXT, setBlue };
})();
