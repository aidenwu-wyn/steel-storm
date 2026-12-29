// Makes pictures/<vehicle>.webp for the vehicle menu, from the game's own models. Needs Node 22 or newer, and Chrome.
// 1. Start the game: PORT=8193 node server.js
// 2. node tools/make-pictures.js http://127.0.0.1:8193/          (add vehicle ids at the end to make only those)
// CHROME is the path to Chrome, if it is not in the usual place on a Mac.
const fs = require("fs"), os = require("os"), path = require("path"), { spawn } = require("child_process");
const [page = "http://127.0.0.1:8193/", ...only] = process.argv.slice(2), out = path.join(__dirname, "..", "pictures");
const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", home = fs.mkdtempSync(path.join(os.tmpdir(), "pictures-"));
const wait = ms => new Promise(r => setTimeout(r, ms));

// Runs in the page: takes a big picture, finds the vehicle in it, and cuts out a 16:9 piece around it.
async function take(id) {
  const c = window.shot = window.shot || Object.assign(document.body.appendChild(document.createElement("canvas")), { style: "position:fixed;left:0;top:0;width:1280px;height:720px;visibility:hidden" });
  const v = CONFIG.vehicles[id], look = { zoom: 1, turn: 0, tilt: v.kind === "soldier" ? 0.12 : 0.32 };
  View.requestModel(id, "high");
  for (let i = 0; !View.preview(c, id, v.paint, 0, look); i++) { if (i > 200) throw new Error("no model for " + id); await new Promise(r => setTimeout(r, 100)); }
  await new Promise(r => setTimeout(r, 250)); View.preview(c, id, v.paint, 0, look); // its picture may still be loading
  const w = c.width, h = c.height, d = c.getContext("2d").getImageData(0, 0, w, h).data;
  let l = w, r = 0, t = h, b = 0;
  for (let y = 0; y < h; y++) { let some = 0; for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 12) { some++; l = Math.min(l, x); r = Math.max(r, x); } } if (some > 9) { t = Math.min(t, y); b = Math.max(b, y); } } // thin antennas may stick out of the picture
  const wide = Math.max((r - l) * 1.1, (b - t) * 1.14 * 16 / 9), high = wide * 9 / 16, p = Object.assign(document.createElement("canvas"), { width: 384, height: 216 }), g = p.getContext("2d");
  g.fillStyle = `rgb(${d[0]},${d[1]},${d[2]})`; g.fillRect(0, 0, 384, 216); g.imageSmoothingQuality = "high";
  g.drawImage(c, (l + r - wide) / 2, (t + b - high) / 2, wide, high, 0, 0, 384, 216);
  return p.toDataURL("image/webp", 0.82).split(",")[1];
}
(async () => {
  const browser = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + home, "--window-size=1400,900", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
  try {
    const file = path.join(home, "DevToolsActivePort"); for (let i = 0; !fs.existsSync(file) && i < 100; i++) await wait(100); await wait(100);
    const port = fs.readFileSync(file, "utf8").split("\n")[0], tab = await (await fetch(`http://127.0.0.1:${port}/json/new?${page}`, { method: "PUT" })).json();
    const line = new WebSocket(tab.webSocketDebuggerUrl), waiting = {}; let n = 0; await new Promise(r => { line.onopen = r; });
    line.onmessage = e => { const m = JSON.parse(e.data); if (m.id) waiting[m.id](m.result); };
    const run = async expression => { const r = await new Promise(done => { waiting[++n] = done; line.send(JSON.stringify({ id: n, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    for (let i = 0; !(await run(`!!window.Game && document.getElementById("loading").hidden`)); i++) { if (i > 150) throw new Error("the game did not start"); await wait(200); }
    fs.mkdirSync(out, { recursive: true });
    for (const id of only.length ? only : JSON.parse(await run("JSON.stringify(Object.keys(CONFIG.vehicles))"))) { fs.writeFileSync(path.join(out, id + ".webp"), Buffer.from(await run(`(${take})(${JSON.stringify(id)})`), "base64")); console.log(id); }
  } finally { browser.kill(); await wait(500); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
})().catch(e => { console.error(e); process.exitCode = 1; });
