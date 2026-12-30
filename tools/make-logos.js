"use strict";
// Makes js/logo-pictures.js: small see-through pictures of the game's own 3D models, for the player logos (js/logos.js).
// Run it again after a model changes: node tools/make-logos.js   Then open the address it shows in a browser and wait for "Done".
const http = require("http"), fs = require("fs"), path = require("path"), HOME = path.join(__dirname, ".."), PORT = 8195;
// name in the logo (small letters only), what to show, and the angle: around, and from above
const LIST = [
  ["sherman", "sherman"], ["tiger", "tiger"], ["panzer", "panzer"], ["soviet", "t34"], ["abrams", "abrams"], ["leopard", "leopard2"], ["hellcat", "hellcat"], ["jagdpanther", "jagdpanther"],
  ["raptor", "f22"], ["warthog", "a10"], ["typhoon", "typhoon"], ["harrier", "harrier"], ["mustang", "p51"], ["zero", "zero"], ["fortress", "b17"], ["lancaster", "lancaster"], // the P-51 left the game, but its logo stays for the players who picked it. Bring js/models/p51.js back from git before making the logos again
  ["destroyer", "destroyer"], ["battleship", "battleship"], ["submarine", "submarine"], ["antiair", "aagun"], ["rifle", "rifle"], ["rifleman", "soldier"], ["sniper", "sniper"], ["paratrooper", "paratrooper"],
];
function shoot(LIST) { // runs in the browser
  const T = THREE, { makeModel, nestModel, renderer: r } = View, SIZE = 160, BIG = 640;
  const s = new T.Scene(), sun = new T.DirectionalLight(0xfff0d0, 4.6), c = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
  sun.position.set(-5, 10, 9); s.add(new T.HemisphereLight(0xe6f1f8, 0xb8b4a0, 2.5), sun); s.environment = View.scene.environment;
  const thing = what => {
    if (what === "aagun") { const m = nestModel({ type: "aagun", point: { owner: 0 }, x: 0, y: 0, z: 0 }); m.gun.rotation.x = -0.55; return { g: m.g, kind: "gun" }; }
    const type = what === "rifle" ? "sniper" : what, m = makeModel(type, 0, { ...CONFIG.vehicles[type].paint });
    if (what === "rifle") { const g = new T.Group(); m.rifle.position.set(0, 0, 0); g.add(m.rifle); return { g, kind: "rifle" }; }
    return { g: m.g, kind: m.kind };
  };
  // Parts that may stick out of the picture: antennas, and everything but the head and shoulders of soldiers
  const skip = (kind, v) => kind === "tank" ? v.y > 3 : kind === "soldier" && (v.y < 1.2 || Math.abs(v.x) > 0.36 || Math.abs(v.z) > 0.36);
  const views = { tank: [0.75, 0.32], plane: [0.7, 0.55], ship: [0.42, 0.24], soldier: [0.45, 0.08], gun: [0.75, 0.3], rifle: [1.35, 0.15] };
  const shot = (g, kind) => {
    const [yaw, up] = views[kind]; g.rotation.y = 0; s.add(g); g.updateMatrixWorld(true);
    c.position.set(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)).multiplyScalar(500); c.up.set(0, 1, 0); c.lookAt(0, 0, 0); c.updateMatrixWorld(true);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const v = new T.Vector3();
    g.traverseVisible(o => { const p = o.isMesh && o.geometry.attributes.position; if (p) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (skip(kind, v)) continue; v.applyMatrix4(c.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } });
    const half = Math.max(x1 - x0, y1 - y0) / 2 * 1.05, mx = (x0 + x1) / 2, my = kind === "soldier" ? y1 - half * 0.96 : (y0 + y1) / 2; Object.assign(c, { left: mx - half, right: mx + half, bottom: my - half, top: my + half }); c.updateProjectionMatrix();
    const on = back => { s.background = new T.Color(back); r.setPixelRatio(1); r.setSize(BIG, BIG, false); r.setViewport(0, 0, BIG, BIG); r.setScissorTest(false); r.render(s, c); const k = document.createElement("canvas"); k.width = k.height = BIG; const x = k.getContext("2d", { willReadFrequently: true }); x.drawImage(r.domElement, 0, 0); return [k, x]; };
    // Drawn on black and on white: the difference shows what is see-through
    const [k, x] = on(0x000000), [, x2] = on(0xffffff), a = x.getImageData(0, 0, BIG, BIG), b = x2.getImageData(0, 0, BIG, BIG).data, d = a.data;
    for (let i = 0; i < d.length; i += 4) { const al = 255 - Math.max(0, Math.min(255, (b[i] - d[i] + b[i + 1] - d[i + 1] + b[i + 2] - d[i + 2]) / 3)); for (let j = 0; j < 3; j++) d[i + j] = al ? Math.min(255, d[i + j] * 255 / al) : 0; d[i + 3] = al; }
    x.putImageData(a, 0, 0); s.remove(g);
    let from = k; for (let n = BIG / 2; n >= SIZE; n /= 2) { const t = document.createElement("canvas"); t.width = t.height = n; const y = t.getContext("2d"); y.imageSmoothingQuality = "high"; y.drawImage(from, 0, 0, n, n); from = t; }
    return from.toDataURL("image/webp", 0.86);
  };
  // The first round gets the models' own pictures loading, and the second one is kept
  const made = LIST.map(([name, what]) => [name, thing(what)]);
  for (const [, m] of made) shot(m.g, m.kind);
  setTimeout(async () => {
    const out = Object.fromEntries(made.map(([name, m]) => [name, shot(m.g, m.kind)]));
    await fetch("/save", { method: "POST", body: JSON.stringify(out) }); document.body.innerHTML = `<div style="background:#333;color:#fff;font:20px sans-serif;padding:16px;position:fixed;inset:0;overflow:auto">Done<br>${Object.entries(out).map(([n, u], i) => `<span style="display:inline-block;text-align:center;font-size:13px;margin:5px"><img src="${u}" width="140" style="border-radius:16%;background:${["#4c7a34", "#2c62ac", "#c4212b", "#a97a12", "#565b60"][i % 5]}"><br>${n}</span>`).join("")}</div>`;
  }, 6000);
}
http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/save") {
    let body = ""; req.on("data", d => { body += d; if (body.length > 4e6) req.destroy(); }).on("end", () => {
      let got; try { got = JSON.parse(body); } catch (e) { res.writeHead(400); return res.end(); }
      if (!LIST.every(([n]) => /^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(got[n]))) { res.writeHead(400); return res.end(); }
      const text = `"use strict";\n// Made by tools/make-logos.js, so don't edit it by hand. Small pictures of the game's own 3D models. Who made the models is in the Credits menu.\nglobalThis.LOGO_PICTURES = {\n${LIST.map(([n]) => `  ${n}: "${got[n]}",`).join("\n")}\n};\n`;
      fs.writeFileSync(path.join(HOME, "js/logo-pictures.js"), text); console.log(`Saved js/logo-pictures.js (${Math.round(text.length / 1024)} KB)`); res.end("ok");
    }); return;
  }
  const url = req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0];
  if (!/^\/(index\.html|js\/(models\/)?[\w-]+\.js|lib\/[\w.-]+\.js)$/.test(url) || !fs.existsSync(path.join(HOME, url))) { res.writeHead(404); return res.end(); }
  let text = fs.readFileSync(path.join(HOME, url), "utf8");
  if (url === "/js/render.js") text = text.replace("globalThis.View = {", "globalThis.View = { makeModel, nestModel, get renderer() { return renderer; }, get scene() { return scene; },");
  if (url === "/index.html") text = text.replace("</body>", () => `<script>(${async (shoot, list, ids) => { // the game loads its models one by one, so get all of these first
    while (!globalThis.View || !View.scene || !document.getElementById("loading").hidden) await new Promise(r => setTimeout(r, 200));
    await Promise.all(ids.filter(id => !MODELS[id]).map(id => new Promise((yes, no) => { const s = document.createElement("script"); s.src = `js/models/${id}.js`; s.onload = yes; s.onerror = no; document.head.append(s); })));
    shoot(list);
  }})(${shoot}, ${JSON.stringify(LIST)}, ${JSON.stringify(LIST.map(l => l[1]).filter(id => fs.existsSync(path.join(HOME, "js/models", id + ".js"))))});</script></body>`);
  res.writeHead(200, { "Content-Type": url.endsWith(".js") ? "text/javascript; charset=utf-8" : "text/html; charset=utf-8", "Cache-Control": "no-store" }); res.end(text);
}).listen(PORT, () => console.log(`Open http://localhost:${PORT}/ and wait for "Done". Then press Ctrl+C here.`));
