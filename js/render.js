"use strict";
// Draws the 3D world. It only reads the game state and never changes the rules.
(function () {
const T = THREE, { map, height, vec } = Sim;
const TEAM = [0x3f7fc4, 0xc8452f];
let renderer, scene, camera, sun, treeMesh, leafMesh, flags = [];
const models = new Map(), shellMeshes = new Map(), missileMeshes = new Map();
let puffs = [], puffMesh, falling = [];
const mat = (color, extra) => new T.MeshLambertMaterial({ color, ...extra });
const M = {}, dummy = new T.Object3D(), tint = new T.Color();

function box(parent, w, h, d, x, y, z, material) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
function tube(parent, r1, r2, l, x, y, z, material, axis = "z") {
  const m = new T.Mesh(new T.CylinderGeometry(r1, r2, l, 12), material);
  if (axis === "z") m.rotation.x = Math.PI / 2; if (axis === "x") m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}
function init(canvas) {
  renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  scene = new T.Scene(); scene.background = new T.Color(0xa9c6d6); scene.fog = new T.Fog(0xa9c6d6, 350, 1500);
  camera = new T.PerspectiveCamera(65, 1, 0.5, 2600);
  scene.add(new T.HemisphereLight(0xdcecf5, 0x6d6a4a, 1.7));
  sun = new T.DirectionalLight(0xfff0d0, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 10, far: 500 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.5; scene.add(sun, sun.target);
  Object.assign(M, { steel: mat(0x2e3130), track: mat(0x37342e), rubber: mat(0x242321), wood: mat(0x6b4f35), wall: mat(0xd8c9a8), wall2: mat(0xb98f6b), roof: mat(0x8e4632),
    rock: mat(0x86857c, { flatShading: true }), road: mat(0x77756c), paint: mat(0xe9e6da), glass: mat(0x9fd0e2), leaf: mat(0x4c6f37, { flatShading: true }),
    bodies: [mat(0x5f7556), mat(0x8a7a50)], planes: [mat(0x748a96), mat(0x8f7d57)], teams: TEAM.map(c => mat(c)), prop: mat(0xdedede, { transparent: true, opacity: 0.25 }) });
  buildGround(); buildScenery(); buildPuffs(); buildRubble(); resize();
}
function buildGround() {
  const size = 3000, n = 250, g = new T.PlaneGeometry(size, size, n, n); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, colors = [], c = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), h = height(x, z); p.setY(i, h);
    const slope = Math.abs(height(x + 6, z) - h) + Math.abs(height(x, z + 6) - h), v = Math.sin(x * 0.11) * Math.sin(z * 0.13 + x * 0.03);
    c.set(0x82954f).lerp(tint.set(0xb3a869), Math.min(1, h / 26 + v * 0.18 + 0.1)).lerp(tint.set(0x7c7358), Math.min(0.7, slope / 7));
    if (Math.max(Math.abs(x), Math.abs(z)) > map.HALF) c.multiplyScalar(0.84);
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3)); g.computeVertexNormals();
  const ground = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true })); ground.receiveShadow = true; scene.add(ground);
}
function disc(x, z, r1, r2, material, y = 0.12) {
  const m = new T.Mesh(new T.RingGeometry(r1, r2, 64), material); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m;
}
// ---------------- Destroyed buildings ----------------
// housePieces remembers what each building is made of, so it can be taken away. Chunks of rubble stay behind; tanks drive over them.
const RUBBLE = 2500; let housePieces = [], rubbleMesh, rubbleNext = 0;
function buildRubble() {
  rubbleMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat(0xffffff), RUBBLE); rubbleMesh.count = 0;
  for (let i = 0; i < RUBBLE; i++) rubbleMesh.setColorAt(i, tint.set(0xffffff));
  rubbleMesh.castShadow = rubbleMesh.receiveShadow = true; rubbleMesh.frustumCulled = false; scene.add(rubbleMesh);
}
function collapse(n) {
  const h = standing[n], hedge = h.k === "hedge", area = h.w * h.d * 4, colors = hedge ? [M.leaf, M.wood] : h.k === "bunker" ? [M.concrete, M.rock] : [M.wall, M.wall2, M.roof];
  for (const m of housePieces[n]) m.visible = false;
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
const standing = [...map.houses];
function buildScenery() {
  map.FIELDS.forEach((f, t) => {
    const strip = new T.Mesh(new T.PlaneGeometry(f.w * 2, f.l * 2), M.road); strip.rotation.x = -Math.PI / 2; strip.position.set(f.x, 0.1, f.z); strip.receiveShadow = true; scene.add(strip);
    for (let i = -7; i <= 7; i++) { const m = new T.Mesh(new T.PlaneGeometry(1.4, 11), M.paint); m.rotation.x = -Math.PI / 2; m.position.set(f.x, 0.17, f.z + i * 22); scene.add(m); }
    for (const e of [-1, 1]) box(scene, f.w * 2, 0.25, 2, f.x, 0.1, f.z + e * f.l, M.teams[t]);
    for (const z of [-60, 0, 60]) { box(scene, 22, 9, 26, f.x - 62 * (f.x > 0 ? -1 : 1), height(f.x + 62 * (f.x > 0 ? 1 : -1), f.z + z) + 4, f.z + z, M.wall2); }
  });
  map.BASES.forEach((b, t) => { disc(b.x, b.z, 0, b.r, M.road); disc(b.x, b.z, b.r - 1.5, b.r, M.teams[t], 0.2); });
  for (const h of [...map.BASES, ...map.FIELDS]) { // flak guns
    const y = height(h.x + 42, h.z); box(scene, 5, 2, 5, h.x + 42, y + 1, h.z, M.wall2); const g = tube(scene, 0.2, 0.25, 6, h.x + 42, y + 4, h.z, M.steel, "y"); g.rotation.x = 0.5;
  }
  for (const q of map.POINTS) {
    const ring = disc(q.x, q.z, q.r - 1.2, q.r, new T.MeshBasicMaterial({ color: 0xf3f1e7 }), 0.25), pole = tube(scene, 0.2, 0.25, 16, q.x, 8, q.z, M.steel, "y");
    const flag = box(scene, 6, 3.6, 0.15, q.x + 3.2, 14, q.z, mat(0xf3f1e7)); flags.push({ ring, flag, pole });
  }
  map.houses.forEach((h, i) => {
    const from = scene.children.length;
    box(scene, h.w * 2, h.h, h.d * 2, h.x, h.y + h.h / 2, h.z, i % 3 ? M.wall : M.wall2);
    const r = new T.Mesh(new T.CylinderGeometry(0.01, 1, 1, 4, 1), M.roof); r.rotation.y = Math.PI / 4;
    const holder = new T.Group(); r.scale.set(Math.SQRT2, 1, Math.SQRT2); holder.add(r); holder.scale.set(h.w + 0.7, 4.5, h.d + 0.7);
    holder.position.set(h.x, h.y + h.h + 2.2, h.z); r.castShadow = true; scene.add(holder);
    for (const s of [-1, 1]) for (const k of [-0.5, 0.5]) box(scene, 1.6, 1.8, 0.2, h.x + k * h.w, h.y + h.h * 0.55, h.z + s * h.d, M.steel);
    housePieces[i] = scene.children.slice(from);
  });
  const rocks = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), M.rock, map.rocks.length); rocks.castShadow = rocks.receiveShadow = true;
  map.rocks.forEach((r, i) => { dummy.position.set(r.x, r.y, r.z); dummy.rotation.set(i, i * 2, 0); dummy.scale.set(r.r, r.r, r.r); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix); });
  rocks.frustumCulled = false; scene.add(rocks);
  const trunk = new T.CylinderGeometry(0.25, 0.4, 3, 6); trunk.translate(0, 1.5, 0);
  const leaf = new T.ConeGeometry(2.1, 7, 7); leaf.translate(0, 5.6, 0);
  treeMesh = new T.InstancedMesh(trunk, M.wood, map.trees.length); leafMesh = new T.InstancedMesh(leaf, M.leaf, map.trees.length);
  leafMesh.castShadow = true; treeMesh.frustumCulled = leafMesh.frustumCulled = false;
  map.trees.forEach((t, i) => { placeTree(i, 0, 0); leafMesh.setColorAt(i, tint.setHSL(0.24 + (i % 7) * 0.008, 0.3, 0.62 + (i % 5) * 0.06)); });
  scene.add(treeMesh, leafMesh);
}
function placeTree(i, yaw, tilt) {
  const t = map.trees[i]; dummy.position.set(t.x, t.y, t.z); dummy.scale.setScalar(t.s);
  dummy.quaternion.setFromAxisAngle(new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), tilt); dummy.updateMatrix();
  treeMesh.setMatrixAt(i, dummy.matrix); leafMesh.setMatrixAt(i, dummy.matrix);
  treeMesh.instanceMatrix.needsUpdate = leafMesh.instanceMatrix.needsUpdate = true;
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
function tracks(g, wheels, radius, y) {
  const end = 2.9, high = 0.85, size = 0.34, turning = []; // the raised wheels at the front and back
  for (const s of [-1, 1]) {
    box(g, 0.5, 0.6, 5, s * 1.42, 0.78, 0, M.rubber); // dark inside
    for (const [z, up, r] of [...wheels.map(z => [z, y, radius]), [end, high, size], [-end, high, size]]) {
      tube(g, r, r, 0.7, s * 1.52, up, z, M.rubber, "x"); tube(g, r * 0.78, r * 0.78, 0.74, s * 1.52, up, z, M.steel, "x"); tube(g, r * 0.28, r * 0.34, 0.82, s * 1.52, up, z, M.rubber, "x");
      turning.push({ s, z, y: up, r });
    }
  }
  const link = step => blocks([[0.66, 0.07, step * 0.88, 0, 0, 0], [0.66, 0.06, 0.09, 0, 0.05, 0]]);
  const spokes = blocks(Array.from({ length: SPOKES }, (_, i) => [0.78, 0.2, 0.2, 0, 0.55, 0, i / SPOKES * Math.PI * 2]));
  loops(g, [[end, high, size], [Math.max(...wheels), y, radius], [Math.min(...wheels), y, radius], [-end, high, size]].map(([z, up, r]) => [z, up, r + 0.04]), 1.5, LINK, link, spokes, turning, M.road);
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
  if (!m.g.visible || v.broken.tracks) return;
  // Never more than 0.4 links in one picture, or fast tracks would seem to run backward, like wheels in old movies.
  const most = t.step * 0.4, move = [v.speed * dt + turn, v.speed * dt - turn].map(d => most * Math.tanh(d / most));
  if (Math.abs(move[0]) + Math.abs(move[1]) < 1e-4) return;
  t.rolled[0] += move[0]; t.rolled[1] += move[1]; placeTracks(t);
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
  // Sherman: tall hull, round turret, short gun, and wheels in pairs
  sherman(g, turret, gun, body, mark) {
    box(g, 2.4, 0.9, 5.4, 0, 1.15, -0.3, body); box(g, 3.6, 0.8, 4.6, 0, 1.75, -0.75, body); box(g, 3.6, 0.2, 1.75, 0, 1.55, 2.1, body).rotation.x = 0.82;
    tube(g, 0.52, 0.52, 2.4, 0, 1.0, 2.65, body, "x"); tracks(g, [-2.3, -1.55, -0.38, 0.38, 1.55, 2.3], 0.35, 0.45);
    tube(turret, 1.02, 1.3, 0.85, 0, 0, 0, body, "y").scale.z = 1.12; box(turret, 1.7, 0.6, 1, 0, 0.05, -1.25, body);
    tube(turret, 0.38, 0.4, 0.25, 0.45, 0.52, -0.3, body, "y"); tube(turret, 0.3, 0.32, 0.14, -0.45, 0.48, -0.3, body, "y");
    for (const s of [-1, 1]) {
      for (const z of [-1.93, 0, 1.93]) box(g, 0.74, 0.3, 0.5, s * 1.52, 0.72, z, body);
      box(g, 0.1, 0.4, 1.2, s * 1.81, 1.8, -1.4, mark); box(turret, 0.12, 0.35, 0.8, s * 0.86, 0.1, -1.3, mark);
    }
    tube(gun, 0.42, 0.42, 1.2, 0, 0, 1.15, body, "x");
    return tube(gun, 0.13, 0.17, 3.2, 0, 0, 2.9, M.steel);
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
function tankModel(team, body, type) {
  const g = new T.Group(), turret = new T.Group(), gun = new T.Group();
  turret.position.y = 2.5; g.add(turret); turret.add(gun);
  const barrel = (TANKS[type] || TANKS.medium)(g, turret, gun, body, M.teams[team]);
  tube(gun, 0.06, 0.06, 1.7, -0.42, 0.1, 2.1, M.steel); // machine gun
  return { g, turret, gun, barrel, kick: 0 };
}
function planeModel(team) {
  const g = new T.Group(), body = M.planes[team], mark = M.teams[team];
  tube(g, 0.95, 0.85, 3, 0, 0, 2.4, body); const tail = tube(g, 0.85, 0.3, 5.4, 0, 0, -1.8, body); tail.scale.y = 1;
  tube(g, 0.3, 0.95, 0.7, 0, 0, 4.2, mark);
  box(g, 11.4, 0.2, 2.2, 0, -0.25, 0.9, body); box(g, 1.6, 0.22, 2.22, 4.3, -0.25, 0.9, mark); box(g, 1.6, 0.22, 2.22, -4.3, -0.25, 0.9, mark);
  box(g, 4.2, 0.15, 1.1, 0, 0.15, -4.1, body); box(g, 0.15, 1.8, 1.2, 0, 1, -4.2, mark);
  const c = new T.Mesh(new T.SphereGeometry(0.72, 10, 8), M.glass); c.scale.set(0.8, 0.9, 1.7); c.position.set(0, 0.75, 0.5); g.add(c);
  const prop = new T.Group(); prop.position.z = 4.5; g.add(prop); box(prop, 0.22, 4.2, 0.06, 0, 0, 0, M.steel);
  const blur = new T.Mesh(new T.CircleGeometry(2.1, 20), M.prop); blur.material.side = T.DoubleSide; prop.add(blur);
  const gear = new T.Group(); g.add(gear);
  for (const s of [-1, 1]) { box(gear, 0.12, 1, 0.15, s * 1.6, -0.8, 1.4, M.steel); tube(gear, 0.38, 0.38, 0.25, s * 1.6, -1.2, 1.4, M.track, "x"); }
  const missiles = []; for (let i = 0; i < 4; i++) missiles.push(tube(g, 0.14, 0.14, 1.9, [-2.6, -1.6, 1.6, 2.6][i], -0.6, 0.8, M.paint));
  return { g, prop, gear, missiles };
}
const basis = new T.Matrix4(), v3 = a => new T.Vector3(a.x, a.y, a.z);
function syncVehicles(w, dt, hideId, myId) {
  const seen = new Set();
  for (const v of w.vehicles) {
    seen.add(v.id);
    let m = models.get(v.id);
    if (!m) { m = v.kind === "tank" ? tankModel(v.team, M.bodies[v.team], v.type) : planeModel(v.team); models.set(v.id, m); scene.add(m.g); }
    m.g.visible = v.id !== hideId;
    m.g.position.set(v.x, v.y, v.z); m.g.quaternion.setFromRotationMatrix(basis.makeBasis(v3(v.X), v3(v.Y), v3(v.Z)));
    if (v.kind === "tank") {
      m.turret.rotation.y = v.turret; m.gun.rotation.x = -v.gun; m.kick *= Math.exp(-7 * dt); m.gun.position.z = -m.kick; rollTracks(m, v, dt);
      if (Math.abs(v.speed) > 5 && Math.random() < dt * 14) puff(v.x - v.Z.x * 3 + rnd(1.5), v.y + 0.4, v.z - v.Z.z * 3 + rnd(1.5), 0xa79a78, 1.2, 1.1, 0.6);
    } else {
      m.prop.rotation.z += (v.broken.engine ? 2 : 14 + v.throttle * 22) * dt; m.gear.visible = v.ground || v.y - height(v.x, v.z) < 14; m.missiles.forEach((b, i) => b.visible = i < v.missiles);
    }
    if (v.boosting) for (let i = 0; i < 2; i++) { const b = 5 + Math.random() * v.speed * dt; puff(v.x - v.Z.x * b, v.y - v.Z.y * b, v.z - v.Z.z * b, i ? 0xff8a34 : 0xffe08a, i ? 0.5 : 0.35, 0.16); }
    const bad = Object.values(v.broken).filter(Boolean).length + (v.parts.engine < 50 ? 1 : 0);
    const air = v.kind === "plane", mine = v.id === myId;
    if (bad && Math.random() < dt * 16 * bad) puff(v.x + rnd(0.6), v.y + (air ? 0.3 : 2.2), v.z + rnd(0.6), 0x3b3a38, air ? (mine ? 0.35 : 1.1) : 1.3, mine && air ? 0.35 : 1.8, 2.5);
  }
  for (const [id, m] of models) if (!seen.has(id)) { scene.remove(m.g); m.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); models.delete(id); }
}
const shellGeo = new T.BoxGeometry(0.16, 0.16, 1);
const tracer = [new T.MeshBasicMaterial({ color: 0xbfe4ff }), new T.MeshBasicMaterial({ color: 0xffb27a })];
function missileModel(m) {
  const g = new T.Group(); tube(g, 0.16, 0.16, 2.2, 0, 0, 0, M.paint); tube(g, 0.01, 0.16, 0.5, 0, 0, 1.35, M.teams[m.team]);
  box(g, 1, 0.06, 0.4, 0, 0, -0.9, M.steel); box(g, 0.06, 1, 0.4, 0, 0, -0.9, M.steel); return g;
}
function syncFlying(list, store, make) {
  const seen = new Set();
  for (const s of list) {
    seen.add(s.id); let m = store.get(s.id);
    if (!m) { m = make(s); store.set(s.id, m); scene.add(m); }
    m.position.set(s.x, s.y, s.z); m.lookAt(s.x + s.v.x, s.y + s.v.y, s.z + s.v.z);
  }
  for (const [id, m] of store) if (!seen.has(id)) { scene.remove(m); store.delete(id); }
}

// ---------------- Smoke, fire and dirt ----------------
const rnd = s => (Math.random() - 0.5) * 2 * s, PUFFS = 700;
function buildPuffs() {
  puffMesh = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0x3a332a }), PUFFS);
  puffMesh.setColorAt(0, tint.set(0xffffff)); puffMesh.frustumCulled = false; puffMesh.count = 0; scene.add(puffMesh);
}
function puff(x, y, z, color, size, life, rise = 0, vx = 0, vy = 0, vz = 0) {
  if (puffs.length >= PUFFS) puffs.shift();
  puffs.push({ x, y, z, color, size, life, max: life, vx, vy: vy + rise, vz });
}
function blast(x, y, z, size) {
  for (let i = 0; i < 9 + size * 6; i++) puff(x + rnd(size), y + rnd(size * 0.5) + 0.5, z + rnd(size), [0xffd36b, 0xff8a34, 0x4a443c, 0x6b6152][i % 4], size * (0.5 + Math.random() * 0.6), 0.4 + Math.random() * (i % 4 > 1 ? 1.6 : 0.4), 2, rnd(6 * size), Math.random() * 7 * size, rnd(6 * size));
}
function event(e) {
  if (e.type === "blast") blast(e.x, e.y, e.z, e.size);
  if (e.type === "destroyed" || e.type === "secondWind") blast(e.x, e.y, e.z, 3.4);
  if (e.type === "cannon") { const m = models.get(e.id); if (m) m.kick = 0.8; for (let i = 0; i < 7; i++) puff(e.x + rnd(0.4), e.y + rnd(0.4), e.z + rnd(0.4), i < 3 ? 0xffd36b : 0xc9c4b6, 0.7, i < 3 ? 0.12 : 0.9, 0.8, rnd(2), 0, rnd(2)); }
  if (e.type === "mg" && e.flash) puff(e.x, e.y, e.z, 0xffd36b, 0.2, 0.05);
  if (e.type === "spark" || e.type === "bounce") for (let i = 0; i < (e.type === "bounce" ? 9 : 2); i++) puff(e.x, e.y, e.z, e.hit === undefined && e.type === "spark" ? 0xa79a78 : 0xffe08a, 0.28, 0.3, 0, rnd(9), Math.random() * 8, rnd(9));
  if (e.type === "collapse") collapse(e.n);
  if (e.type === "tree") falling.push({ n: e.n, yaw: e.yaw, tilt: 0 });
}
function draw(w, dt, hideId, myId) {
  syncVehicles(w, dt, hideId, myId);
  syncFlying(w.shells, shellMeshes, s => { const m = new T.Mesh(shellGeo, tracer[s.team]); s.kind === "shell" ? m.scale.set(1.8, 1.8, 7) : m.scale.set(1, 1, 6); return m; });
  syncFlying(w.missiles, missileMeshes, missileModel);
  for (const m of w.missiles) for (let i = 0; i < 2; i++) { const b = Math.random() * dt; puff(m.x - m.v.x * b, m.y - m.v.y * b, m.z - m.v.z * b, i ? 0xe6e2d8 : 0xffb05c, i ? 0.55 : 0.4, i ? 0.9 : 0.12); }
  w.points.forEach((q, i) => { const c = q.owner < 0 ? 0xf3f1e7 : TEAM[q.owner]; flags[i].flag.material.color.set(c); flags[i].ring.material.color.set(c); });
  for (const f of falling) { f.tilt = Math.min(1.5, f.tilt + dt * 3); placeTree(f.n, f.yaw, f.tilt); }
  falling = falling.filter(f => f.tilt < 1.5);
  for (const p of puffs) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = Math.exp(-2.5 * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k; }
  puffs = puffs.filter(p => p.life > 0);
  puffs.forEach((p, i) => {
    const age = p.life / p.max; dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.x, p.life, p.z); dummy.scale.setScalar(p.size * (1.5 - age * 0.7) * Math.min(1, age * 2.5)); dummy.updateMatrix();
    puffMesh.setMatrixAt(i, dummy.matrix); puffMesh.setColorAt(i, tint.set(p.color));
  });
  puffMesh.count = puffs.length; puffMesh.instanceMatrix.needsUpdate = true; puffMesh.instanceColor.needsUpdate = true;
  renderer.render(scene, camera);
}
function look(pos, dir, fov, focus) {
  camera.position.set(pos.x, pos.y, pos.z); camera.lookAt(pos.x + dir.x, pos.y + dir.y, pos.z + dir.z);
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
  sun.target.position.set(focus.x, focus.y, focus.z); sun.position.set(focus.x + 90, focus.y + 190, focus.z - 110);
}
function project(p) {
  const v = new T.Vector3(p.x, p.y, p.z).project(camera);
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, front: v.z < 1 && v.z > -1 };
}
function newWorld() { housePieces.flat().forEach(m => { m.visible = true; }); rubbleMesh.count = rubbleNext = 0; map.trees.forEach((t, i) => placeTree(i, 0, 0)); falling = []; puffs = []; }
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
globalThis.View = { init, draw, look, project, event, resize, newWorld, TEAM: ["#6fb1f2", "#ff7657"] };
})();
