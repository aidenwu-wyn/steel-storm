"use strict";
// The fancy parts of the graphics: textures, sky, water, grass, leaves, soft smoke, and burn marks.
// Every picture here is made by code when the game starts, so there are no image files to load.
(function () {
const T = THREE;
// ratio: sharpness. shadow: shadow detail. puffs: most bits of smoke at once. grass: tufts along one side of the square around you.
const LEVELS = {
  low: { ratio: 1, shadow: 1024, puffs: 450, grass: 0 },
  medium: { ratio: 1.5, shadow: 2048, puffs: 900, grass: 62 },
  high: { ratio: 2, shadow: 4096, puffs: 1400, grass: 96 },
};
// zenith: color of the sky straight up. clouds: 0 is clear, 1 is covered. sunny: how bright the sun looks.
const SKIES = {
  hills: { zenith: 0x3d74ad, clouds: 0.42, sunny: 1 }, normandy: { zenith: 0x6d8699, clouds: 0.72, sunny: 0.45 }, stalingrad: { zenith: 0x6f6a69, clouds: 0.75, sunny: 0.4 }, kursk: { zenith: 0x2f6fb5, clouds: 0.3, sunny: 1 },
  leningrad: { zenith: 0x8297ab, clouds: 0.8, sunny: 0.3 }, iwojima: { zenith: 0x6c7f8d, clouds: 0.6, sunny: 0.6 }, okinawa: { zenith: 0x3277b0, clouds: 0.38, sunny: 1 },
  alamein: { zenith: 0x3f7fb8, clouds: 0.12, sunny: 1 }, midway: { zenith: 0x1f6cb4, clouds: 0.34, sunny: 1 }, bulge: { zenith: 0x8594a3, clouds: 0.85, sunny: 0.2 }, incheon: { zenith: 0x5a7f9e, clouds: 0.6, sunny: 0.7 },
};
const SUN = new T.Vector3(110, 165, -120).normalize(), time = { value: 0 };

// ---------------- Textures ----------------
let seed = 7; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
// Cloudy noise that repeats without visible edges. Returns S*S numbers from 0 to 1.
function clouds(S, first, layers) {
  const out = new Float32Array(S * S); let power = 1, cells = first;
  for (let l = 0; l < layers; l++, power *= 0.55, cells *= 2) {
    const grid = Float32Array.from({ length: cells * cells }, rand), k = cells / S;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const a = Math.floor(x * k), b = Math.floor(y * k), a2 = (a + 1) % cells, b2 = (b + 1) % cells; let u = x * k - a, v = y * k - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      out[y * S + x] += power * ((grid[b * cells + a] * (1 - u) + grid[b * cells + a2] * u) * (1 - v) + (grid[b2 * cells + a] * (1 - u) + grid[b2 * cells + a2] * u) * v);
    }
  }
  let lo = 9, hi = -9; for (const a of out) { lo = Math.min(lo, a); hi = Math.max(hi, a); }
  return out.map(a => (a - lo) / (hi - lo));
}
function pack(S, get) {
  const d = new Uint8Array(S * S * 4); for (let i = 0; i < S * S; i++) get(i).forEach((a, k) => d[i * 4 + k] = Math.max(0, Math.min(255, a * 255)));
  const t = new T.DataTexture(d, S, S); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const S = 256, big = clouds(S, 4, 5), grit = clouds(S, 32, 3), waves = clouds(S, 6, 5).map(a => 1 - Math.abs(a * 2 - 1)), blades = new Float32Array(S * S).fill(0.35);
for (let i = 0; i < 5200; i++) { // short strokes that look like grass from above
  let x = rand() * S, y = rand() * S; const a = rand() * 6.3, c = 0.2 + rand() * 0.65; for (let k = 0; k < 9; k++) { blades[(Math.floor(y) & 255) * S + (Math.floor(x) & 255)] = c; x += Math.cos(a) * 0.8; y += Math.sin(a) * 0.8; }
}
const at = (f, i, dx, dy) => f[(((i / S | 0) + dy) & 255) * S + ((i + dx) & 255)], slope = (f, i, k) => [0.5 + (at(f, i, 0, 0) - at(f, i, 1, 0)) * k, 0.5 + (at(f, i, 0, 0) - at(f, i, 0, 1)) * k];
const detail = pack(S, i => [blades[i], grit[i], big[i], (grit[i] * 7 + big[i]) % 1]); // grass, dirt, clouds, speckles
const bumps = pack(S, i => [...slope(waves, i, 5), ...slope(grit, i, 1.6)]); // waves, dirt
function picture(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const gray = a => `rgb(${a},${a},${a})`;
const leafPicture = () => picture(128, 128, x => { for (let i = 0; i < 150; i++) { const a = rand() * 6.3, r = Math.sqrt(rand()) * 50; x.save(); x.translate(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); x.rotate(rand() * 6.3); x.fillStyle = gray(120 + rand() * 135 | 0); x.beginPath(); x.ellipse(0, 0, 9, 4.5, 0, 0, 7); x.fill(); x.restore(); } });
const branchPicture = () => picture(128, 128, x => { x.lineWidth = 3; for (let i = 0; i < 260; i++) { const y = rand() * 122, side = rand() < 0.5 ? -1 : 1, l = (16 + 44 * (y / 128)) * (0.6 + rand() * 0.4); x.strokeStyle = gray(110 + rand() * 145 | 0); x.beginPath(); x.moveTo(64, y); x.lineTo(64 + side * l, Math.min(127, y + l * 0.45)); x.stroke(); } });
const tuftPicture = () => picture(128, 64, x => { for (let i = 0; i < 80; i++) { const a = 5 + rand() * 118, h = 26 + rand() * 36, lean = (rand() - 0.5) * 22; x.fillStyle = gray(140 + rand() * 115 | 0); x.beginPath(); x.moveTo(a - 1.7, 64); x.quadraticCurveTo(a, 64 - h * 0.6, a + lean, 64 - h); x.quadraticCurveTo(a + 1.3, 64 - h * 0.5, a + 1.7, 64); x.fill(); } });

// ---------------- Surfaces ----------------
// Each kind of surface adds its own marks to a plain color. p is the place on the object in meters, q the same place seen flat on, and f how small it looks from here.
const MARKS = {
  body: `vec4 a = texture2D(tDetail, q * .16), b = texture2D(tDetail, q * .9 + .4);
    vec2 size = vec2(1.9, 1.3), e = abs(fract(q / size + .27) - .5) * size, line = smoothstep(vec2(.009) + f, vec2(.0), size * .5 - e), dots = abs(fract(q / .16) - .5) * .16; float edge = min(size.x * .5 - e.x, size.y * .5 - e.y), rivet = smoothstep(.016, .009, length(dots)) * step(.03, edge) * step(edge, .19) * smoothstep(.012, .004, f);
    float lines = max(line.x, line.y) * smoothstep(.06, .012, f), wear = smoothstep(.62, .85, b.b * .6 + a.g * .5);
    diffuseColor.rgb *= (.82 + .36 * a.b) * (.93 + .14 * b.g) * (1. - .26 * lines) * (1. + .16 * rivet); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + .02, wear * .35); shine = (a.b - .5) * .35 - wear * .12;`,
  metal: `vec4 a = texture2D(tDetail, q * .7); diffuseColor.rgb *= .7 + .6 * a.b; shine = (a.g - .5) * .4;`,
  track: `vec4 a = texture2D(tDetail, q * .6); float s = abs(fract(q.x / .24) - .5) * 2.; diffuseColor.rgb *= (.65 + .7 * a.b) * mix(1., .45 + .8 * smoothstep(.15, .4, s), smoothstep(.12, .03, f));`,
  wall: `vec4 a = texture2D(tDetail, q * .06), b = texture2D(tDetail, q * .45); vec2 br = vec2(q.x / .62 + .5 * mod(floor(q.y / .24), 2.), q.y / .24), e = abs(fract(br) - .5);
    float gap = max(smoothstep(.47 - f, .5, e.x), smoothstep(.43 - f * 2., .5, e.y)) * smoothstep(.25, .05, f), bare = smoothstep(.5, .62, a.b);
    diffuseColor.rgb *= (.72 + .5 * a.b) * (.85 + .3 * b.g); diffuseColor.rgb *= mix(1., (1. - .38 * gap) * (.88 + .2 * texture2D(tDetail, floor(br) * .137).g), bare * step(abs(n.y), .6)); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))), diffuseColor.rgb, .62) * 1.08; diffuseColor.rgb *= mix(.72, 1., smoothstep(.1, .5, a.g * .4 + a.b * .6));`,
  roof: `vec4 a = texture2D(tDetail, q * .09), b = texture2D(tDetail, q * .6); float row = fract(p.y / .42); diffuseColor.rgb *= (.65 + .6 * a.b) * (.85 + .3 * b.g) * mix(1., .72 + .42 * row, smoothstep(.2, .05, f) * step(n.y, .98)); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))), diffuseColor.rgb, .68);`,
  stone: `vec4 a = texture2D(tDetail, q * .07), b = texture2D(tDetail, q * .5); diffuseColor.rgb *= (.62 + .7 * a.b) * (.75 + .5 * b.g);`,
  leaf: `vec4 a = texture2D(tDetail, q * .22), b = texture2D(tDetail, q * .8); diffuseColor.rgb *= (.4 + 1. * b.r) * (.6 + .8 * a.b);`,
  wood: `vec4 a = texture2D(tDetail, q * vec2(2.2, .35)); diffuseColor.rgb *= .55 + .9 * a.b;`,
};
function mark(material, kind) {
  material.onBeforeCompile = s => {
    s.uniforms.tDetail = { value: detail };
    s.vertexShader = "varying vec3 vPlace, vFacing;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlace = position; vFacing = normal;");
    s.fragmentShader = "uniform sampler2D tDetail; varying vec3 vPlace, vFacing;\n" + s.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>\nfloat shine = 0.; { vec3 p = vPlace, n = normalize(vFacing), m = abs(n); vec2 q = m.y > .62 ? p.zx : m.x > m.z ? p.zy : p.xy; float f = length(fwidth(p)); ${MARKS[kind]} }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + shine, .08, 1.);");
  };
  material.customProgramCacheKey = () => "mark " + kind; return material;
}
const plain = (color, kind, extra) => { const m = new T.MeshLambertMaterial({ color, ...extra }); return kind ? mark(m, kind) : m; };
const shiny = (color, kind, roughness, metalness, extra) => { const m = new T.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.55, ...extra }); return kind ? mark(m, kind) : m; };
// Cards of leaves and grass are lit like a round, soft shape, the same from both sides.
const softNormal = s => { s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"); };
function ground() {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.uniforms.tDetail = { value: detail }; s.uniforms.tBumps = { value: bumps };
    s.vertexShader = "varying vec3 vPlace;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlace = position;");
    s.fragmentShader = "uniform sampler2D tDetail, tBumps; varying vec3 vPlace;\n" + s.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 w = vPlace.xz; float away = length(vViewPosition), close = smoothstep(120., 15., away);
        vec4 d1 = texture2D(tDetail, w * .31), d2 = texture2D(tDetail, w * .047 + .3), d3 = texture2D(tDetail, w * .0063 + .7); vec3 c0 = diffuseColor.rgb;
        float green = smoothstep(-.12, .12, (c0.g - c0.r) / c0.g) * step(c0.b, c0.g * .8), snow = smoothstep(.45, .65, min(c0.r, c0.b));
        float fine = mix(d1.g, d1.r, green), wide = d3.b, mid = mix(d2.b, texture2D(tDetail, w.yx * .0171 + d3.g * .06).b, .35 + .65 * smoothstep(60., 260., away)); // bigger patches far away, so they do not repeat
        vec3 c1 = c0 * mix(1., .45 + 1.15 * fine, .35 + .65 * close) * (.72 + .56 * mid) * (.8 + .4 * wide);
        c1 = mix(c1, c1 * vec3(1.25, 1.02, .72), green * smoothstep(.45, .8, wide * .6 + d2.g * .4) * .8);
        c1 = mix(c1, c1 * vec3(.62, .58, .5), smoothstep(.45, .2, mid) * (1. - snow) * .45);
        diffuseColor.rgb = mix(c1, c0 * (.86 + .2 * mid + .06 * fine), snow); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))), diffuseColor.rgb, .74) * .92;`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { vec2 g = texture2D(tBumps, vPlace.xz * .23).ba - .5; normal = normalize(normal + (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz * 1.5 * close); }`);
  };
  return m;
}
// ---------------- Water ----------------
const shore = { value: null }, REACH = 1850;
function water() {
  const m = new T.MeshStandardMaterial({ color: 0x4f7a8c, roughness: 0.16, metalness: 0, envMapIntensity: 1 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tDetail: { value: detail }, tBumps: { value: bumps }, tShore: shore, time });
    s.vertexShader = "varying vec3 vPlace;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlace = (modelMatrix * vec4(position, 1.)).xyz;");
    s.fragmentShader = "uniform sampler2D tDetail, tBumps, tShore; uniform float time; varying vec3 vPlace;\n" + s.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 w = vPlace.xz; float deep = texture2D(tShore, w / ${2 * REACH}. + .5).r * 8. - 1., away = length(vViewPosition);
        float n1 = texture2D(tDetail, w * .035 + time * .006).b, n2 = texture2D(tDetail, w * .11 - time * .012).g;
        diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.05, 1.22, 1.16), diffuseColor.rgb * .42, smoothstep(0., 6., deep));
        float edge = smoothstep(1.7, .1, deep + sin(time * .7 + n1 * 9.) * .45), foam = smoothstep(.55, .8, edge * .75 + n2 * .45) + smoothstep(.86, .98, n1 * .55 + n2 * .5) * .5 * smoothstep(500., 60., away);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .86, .87), clamp(foam, 0., .85));`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(.14, .38, smoothstep(80., 900., away)) + clamp(foam, 0., 1.) * .5;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { vec2 g = (texture2D(tBumps, w * .013 + time * vec2(.006, .004)).rg + texture2D(tBumps, w * .051 + time * vec2(-.014, .011)).rg + texture2D(tBumps, w.yx * .17 + time * vec2(.03, .02)).rg - 1.5) * mix(.55, .1, smoothstep(30., 700., away));
          normal = normalize((viewMatrix * vec4(g.x, 1., g.y, 0.)).xyz); }`);
  };
  return m;
}
// Remembers how deep the water is everywhere, for the pale shallows and the foam on the beach.
function measureSea(height, sea) {
  if (shore.value) shore.value.dispose();
  const N = 420, d = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) d[(j * N + i) * 4] = Math.max(0, Math.min(255, (sea - height(((i + 0.5) / N * 2 - 1) * REACH, ((j + 0.5) / N * 2 - 1) * REACH) + 1) / 8 * 255));
  const t = shore.value = new T.DataTexture(d, N, N); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true;
}

// ---------------- Sky ----------------
const skyParts = { horizon: { value: new T.Color() }, zenith: { value: new T.Color() }, clouds: { value: 0.4 }, sunny: { value: 1 }, sunColor: { value: new T.Color() }, sunAt: { value: SUN }, tDetail: { value: detail }, time };
const skyMaterial = light => new T.ShaderMaterial({ uniforms: { ...skyParts, light: { value: light } }, side: T.BackSide, depthWrite: false, toneMapped: false, fog: false,
  vertexShader: "varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); gl_Position = p.xyww; gl_Position.z *= .99999; }",
  fragmentShader: `uniform vec3 horizon, zenith, sunColor, sunAt; uniform float clouds, sunny, time, light; uniform sampler2D tDetail; varying vec3 vDir;
    void main() {
      vec3 d = normalize(vDir); float up = max(d.y, 0.), toSun = max(dot(d, sunAt), 0.);
      vec3 c = mix(horizon, zenith, 1. - exp(-up * 3.2)); c += sunColor * sunny * (pow(toSun, 6.) * .1 + pow(toSun, 60.) * .22);
      if (d.y > .015) {
        vec2 q = d.xz / (d.y + .12); float n = texture2D(tDetail, q * .055 + time * .0006).b * .68 + texture2D(tDetail, q * .19 - time * .0009).b * .32;
        float thick = smoothstep(.78 - clouds * .55, 1.05 - clouds * .5, n), under = texture2D(tDetail, (q + sunAt.xz * .5) * .055 + time * .0006).b;
        vec3 cloud = mix(horizon * .78, vec3(1.) * mix(max(horizon.r, .75), 1., sunny), clamp(.62 + (n - under) * 1.6 + pow(toSun, 8.) * .4, 0., 1.));
        c = mix(c, cloud, thick * .9 * smoothstep(.015, .16, d.y));
        c += sunColor * smoothstep(.99955, .9998, toSun) * (1. - thick) * sunny * 1.5;
      }
      if (light > 0.) { c = mix(c, horizon * vec3(.42, .42, .36), smoothstep(0., -.12, d.y)); c = pow(c, vec3(2.2)) * light; c += sunColor * pow(toSun, 300.) * 9. * sunny * light; }
      gl_FragColor = vec4(c, 1.);
    }` });
function sky() { const m = new T.Mesh(new T.SphereGeometry(10, 32, 20), skyMaterial(0)); m.frustumCulled = false; m.renderOrder = 50; return m; }
function setSky(id, look) {
  const k = SKIES[id] || SKIES.hills, raw = (c, hex) => c.setRGB((hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255, T.LinearSRGBColorSpace); // these are screen colors, so they are used as they are
  raw(skyParts.horizon.value, look.sky); raw(skyParts.zenith.value, k.zenith); raw(skyParts.sunColor.value, look.sun); skyParts.clouds.value = k.clouds; skyParts.sunny.value = k.sunny;
}
// A blurry copy of the sky, for reflections on metal, glass, and water
function reflections(renderer, old) {
  if (old) old.dispose();
  const s = new T.Scene(), m = new T.Mesh(new T.SphereGeometry(10, 32, 20), skyMaterial(1)), p = new T.PMREMGenerator(renderer); s.add(m); const r = p.fromScene(s, 0, 0.1, 100); p.dispose(); m.geometry.dispose(); m.material.dispose(); return r;
}

// ---------------- Trees and grass ----------------
// Flat cards of leaves: a round crown, or rings of drooping branches for a pine.
function crown(round) {
  const P = [], N = [], U = [], I = [], a = new T.Vector3(), o = new T.Object3D(), out = new T.Vector3();
  const card = (w, h, lift) => { o.updateMatrix(); const s = P.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { a.set((u - 0.5) * w, (v - lift) * h, 0).applyMatrix4(o.matrix); P.push(a.x, a.y, a.z); N.push(out.x, out.y, out.z); U.push(u, v); } I.push(s, s + 1, s + 2, s, s + 2, s + 3); };
  if (round) for (let i = 0; i < 34; i++) {
    const y = 1 - (i + 0.5) / 34 * 1.8, r = Math.sqrt(Math.max(0, 1 - y * y)), t = i * 2.4; out.set(Math.cos(t) * r, y, Math.sin(t) * r).normalize();
    o.position.set(out.x * 1.75, 4.5 + out.y * 1.55, out.z * 1.75); o.rotation.set(rand() * 3, rand() * 6, rand() * 3); out.y += 0.35; out.normalize(); card(2.4, 2.4, 0.5);
  } else for (let k = 0; k < 11; k++) for (let i = 0; i < 7; i++) {
    const t = (i + k * 0.38) / 7 * 6.283, l = 2.6 - k * 0.19; out.set(Math.sin(t) * 0.8, 0.6, Math.cos(t) * 0.8).normalize();
    o.position.set(0, 3 + k * 0.62, 0); o.rotation.set(-0.78 - k * 0.012, t, 0, "YXZ"); card(l * 1.15, l * 1.25, 1);
  }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
// A palm: long leaves that rise from the top of the trunk and then hang down.
function palm() {
  const P = [], N = [], U = [], I = [];
  for (let i = 0; i < 11; i++) {
    const t = i / 11 * 6.283, up = i % 2 * 0.35, line = [[0, 7], [1.5, 7.7 + up], [2.9, 7.3 + up], [3.9, 6 + up]], sx = Math.cos(t), cz = -Math.sin(t), s = P.length / 3;
    line.forEach(([r, y], k) => { for (const e of [-1, 1]) { const w = [0.35, 0.8, 0.75, 0.3][k] * e; P.push(Math.sin(t) * r + sx * w, y, Math.cos(t) * r + cz * w); N.push(Math.sin(t) * 0.4, 0.9, Math.cos(t) * 0.4); U.push(0.5 + e * 0.42, k / 3); } });
    for (let k = 0; k < 3; k++) { const a = s + k * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
function leaves(round) { const m = new T.MeshLambertMaterial({ map: round ? leafPicture() : branchPicture(), alphaTest: 0.45, side: T.DoubleSide }); m.onBeforeCompile = softNormal; m.customProgramCacheKey = () => "leaves"; return m; }
// Tufts of grass on a grid that follows the camera. Only the tufts that just came into reach are moved.
function grass() {
  const STEP = 0.95, MOST = LEVELS.high.grass, dummy = new T.Object3D(), color = new T.Color(), flat = new T.Matrix4().makeScale(0, 0, 0);
  const P = [], N = [], U = []; for (const t of [0, 1.05, 2.1]) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { P.push((u - 0.5) * Math.cos(t), v, (u - 0.5) * Math.sin(t)); N.push(0, 1, 0); U.push(u, v); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(U, 2));
  const m = new T.MeshLambertMaterial({ map: tuftPicture(), alphaTest: 0.4, side: T.DoubleSide }), size = { value: 1 };
  m.onBeforeCompile = s => { softNormal(s); s.uniforms.time = time; s.uniforms.size = size;
    s.vertexShader = "uniform float time, size;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      { vec3 r = instanceMatrix[3].xyz; transformed *= 1. - smoothstep(size * .6, size * .95, distance(r, cameraPosition)); transformed.x += sin(time * 1.7 + r.x * .4 + r.z * .3) * .12 * position.y; }`); };
  const mesh = new T.InstancedMesh(g, m, MOST * MOST); mesh.setColorAt(0, color); mesh.frustumCulled = false; mesh.receiveShadow = true;
  let n = 0, cells = [];
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  return { mesh, set(count) { n = count; cells = new Array(n * n).fill(""); mesh.count = n * n; size.value = n * STEP / 2; }, reset() { cells.fill(""); },
    // plant(x, z, color) gives the height of the tuft, or 0 for none, and sets its color
    follow(c, height, plant) {
      mesh.visible = n > 0 && c.y - height(c.x, c.z) < 30; if (!mesh.visible) return;
      const a0 = Math.round(c.x / STEP) - (n >> 1), b0 = Math.round(c.z / STEP) - (n >> 1); let moved = false;
      for (let b = b0; b < b0 + n; b++) for (let a = a0; a < a0 + n; a++) {
        const i = ((b % n + n) % n) * n + (a % n + n) % n, key = a * 100003 + b; if (cells[i] === key) continue;
        cells[i] = key; moved = true; const r = hash(a, b), r2 = hash(b, a + 9), x = (a + r - 0.5) * STEP, z = (b + r2 - 0.5) * STEP, tall = plant(x, z, color);
        if (!tall) { mesh.setMatrixAt(i, flat); continue; }
        dummy.position.set(x, height(x, z) - 0.03, z); dummy.rotation.y = r * 6.3; dummy.scale.set(0.9 + r2 * 0.6, tall * (0.65 + r * 0.7), 0.9 + r2 * 0.6); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); { const g = color.r * 0.3 + color.g * 0.6 + color.b * 0.1, k = 0.85 + r2 * 0.5; mesh.setColorAt(i, color.setRGB((g + (color.r - g) * 0.74) * k, (g + (color.g - g) * 0.74) * k, (g + (color.b - g) * 0.74) * k)); }
      }
      if (moved) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    } };
}

// ---------------- Smoke, fire, and burn marks ----------------
// Soft round pictures that always face the camera. Fire adds light; smoke covers what is behind it.
function smoke() {
  const MOST = LEVELS.high.puffs, g = new T.InstancedBufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4), color = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4), extra = new T.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
  for (const [n, a] of [["place", place], ["tone", color], ["extra", extra]]) { a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); }
  const uniforms = T.UniformsUtils.clone(T.UniformsLib.fog); uniforms.tDetail = { value: detail }; uniforms.lit = { value: new T.Color(1, 1, 1) };
  const m = new T.ShaderMaterial({ uniforms, fog: true, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 place, tone; attribute vec3 extra; varying vec2 vUv, vFace; varying vec4 vTone; varying vec2 vExtra; varying float vNear;
      #include <fog_pars_vertex>
      void main() { float c = cos(extra.x), s = sin(extra.x); vFace = position.xy; vUv = mat2(c, s, -s, c) * position.xy; vTone = tone; vExtra = extra.yz; vec4 mvPosition = viewMatrix * vec4(place.xyz, 1.); vNear = smoothstep(.4, 1.6 + place.w * 1.2, -mvPosition.z); mvPosition.xy += position.xy * place.w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D tDetail; uniform vec3 lit; varying vec2 vUv, vFace; varying vec4 vTone; varying vec2 vExtra; varying float vNear;
      #include <fog_pars_fragment>
      void main() {
        float r = length(vUv); if (r > 1.) discard;
        float n = texture2D(tDetail, vUv * .17 + vExtra.y).b, n2 = texture2D(tDetail, vUv * .5 + vExtra.y * 1.7).b, fire = vExtra.x;
        float a = smoothstep(0., .55, 1. - r - (n * .7 + n2 * .3) * .5) * vTone.a * vNear; a = mix(a, smoothstep(1., .0, r) * vTone.a * vNear, step(1.5, fire));
        vec3 c = vTone.rgb * mix(lit * (.55 + .4 * clamp(vFace.y + .35 + (n2 - .5), 0., 1.)), vec3(1.2 + 2.6 * smoothstep(.75, .1, r + n * .3)), min(fire, 1.));
        #ifdef TONE_MAPPING
          c = toneMapping(c);
        #endif
        gl_FragColor = linearToOutputTexel(vec4(c, 1.));
        #include <fog_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a * mix(1., .25, min(fire, 1.)));
      }` });
  const mesh = new T.Mesh(g, m), c = new T.Color(); mesh.frustumCulled = false; mesh.renderOrder = 5; g.instanceCount = 0;
  return { mesh, light: uniforms.lit.value, show(list, camera) {
    const e = camera.matrixWorldInverse.elements, n = Math.min(MOST, list.length); for (const p of list) p.far = e[2] * p.x + e[6] * p.y + e[10] * p.z; list = list.slice().sort((a, b) => a.far - b.far);
    for (let i = 0; i < n; i++) {
      const p = list[i], age = 1 - p.life / p.max, grow = p.fire > 1 ? 1 : p.fire ? 0.8 + age * 0.7 : 0.75 + 1.1 * Math.sqrt(age); c.set(p.color);
      place.setXYZW(i, p.x, p.y, p.z, p.size * grow * (p.fire > 1 ? 1 : 1.45)); color.setXYZW(i, c.r, c.g, c.b, p.fire ? Math.min(1, (1 - age) * 2) : (1 - age) * Math.min(1, age * 12 + 0.4) * p.thick); extra.setXYZ(i, p.turn + age * p.spin, p.fire, p.seed);
    }
    g.instanceCount = n; for (const a of [place, color, extra]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } // only send the ones in use
  } };
}
function burns() {
  const MOST = 90, map = picture(128, 128, x => { for (let i = 0; i < 260; i++) { const a = rand() * 6.3, r = Math.pow(rand(), 0.8) * 46, s = (1 - r / 60) * 15; const g = x.createRadialGradient(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 0, 64 + Math.cos(a) * r, 64 + Math.sin(a) * r, s); g.addColorStop(0, "rgba(255,255,255,.13)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } });
  const g = new T.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); const mesh = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color: 0x17130f, map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), MOST); mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 1;
  let next = 0; const o = new T.Object3D(), up = new T.Vector3(0, 1, 0), n = new T.Vector3(), q = new T.Quaternion();
  return { mesh, clear() { mesh.count = next = 0; }, add(x, z, size, height) {
    const h = height(x, z), s = size * 0.7; n.set(height(x - s, z) - height(x + s, z), 2 * s, height(x, z - s) - height(x, z + s)).normalize(); if (n.y < 0.75) return;
    o.position.set(x, h + 0.09, z); o.quaternion.setFromUnitVectors(up, n).multiply(q.setFromAxisAngle(up, Math.random() * 6.3)); o.scale.setScalar(size); o.updateMatrix(); mesh.setMatrixAt(next, o.matrix); next = (next + 1) % MOST; mesh.count = Math.max(mesh.count, next); mesh.instanceMatrix.needsUpdate = true;
  } };
}
// A soft white dot for snowflakes
const flake = () => picture(32, 32, x => { const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0.2, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); });
globalThis.Looks = { flake, LEVELS, SUN, time, plain, shiny, ground, water, measureSea, sky, setSky, reflections, crown, palm, leaves, grass, smoke, burns };
})();
