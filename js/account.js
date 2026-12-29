"use strict";
// Signing in with Google, and saving each player's profile online. Signing in is optional.
// Everything is saved in the browser first (read and write), so the game also works without the internet. A signed-in player's
// saves are kept apart from the guest's, and are copied to Firestore: one private record for each player (see firestore.rules).
(function () {
const $ = id => document.getElementById(id), LIVE = "steelstorm.web.app", SDK = "https://www.gstatic.com/firebasejs/13.5.1/firebase-";
// These settings are public on every website that uses Firebase. firestore.rules is what keeps the profiles private
const CONFIG = { apiKey: "AIzaSyB1tUlANxlTQ0gysHzXR_Sj2ZQXCmsErxo", authDomain: LIVE, projectId: "steelstorm-e23d5", databaseURL: "https://steelstorm-e23d5-default-rtdb.firebaseio.com" };
const KINDS = ["Coins", "Upgrades", "Paint", "Name", "Logo", "Photo", "Career"], COUNTS = ["battles", "wins", "kills", "deaths"];

// ---------- Saves in this browser ----------
const memory = new Map(); // for browsers that don't allow saving
const get = key => { try { const s = localStorage.getItem(key); if (s !== null) return s; } catch (e) {} return memory.has(key) ? memory.get(key) : null; };
const set = (key, s) => { try { localStorage.setItem(key, s); memory.delete(key); } catch (e) { memory.set(key, s); } };
const drop = key => { memory.delete(key); try { localStorage.removeItem(key); } catch (e) {} };
const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
let uid = get("steelstormUid") || "", hooks = null;
const keyOf = (kind, who = uid) => "steelAndSky" + kind + (who ? ":" + who : "");
// Names, logos, and pictures are plain text, not JSON
const PLAIN = ["Name", "Logo", "Photo"];
const read = (kind, who = uid) => { const s = get(keyOf(kind, who)); return PLAIN.includes(kind) ? s || "" : parse(s); };
function write(kind, value, who = uid) {
  const s = PLAIN.includes(kind) ? String(value) : JSON.stringify(value), key = keyOf(kind, who);
  if (get(key) === s) return;
  set(key, s); if (who && who === uid) soon();
}

// ---------- Joining the saves of two computers ----------
const cleanName = s => String(s || "").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 14).trim();
const whole = n => Number.isFinite(n) ? Math.min(1e8, Math.max(0, Math.floor(n))) : 0, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const thing = o => o && typeof o === "object" && !Array.isArray(o) ? o : {};
function local(who = uid) {
  const c = thing(read("Coins", who)), career = thing(read("Career", who));
  return { name: read("Name", who), logo: Logos.clean(read("Logo", who)), photo: cleanPhoto(read("Photo", who)), coins: whole(c.coins), owned: Array.isArray(c.owned) ? c.owned : [], upgrades: thing(read("Upgrades", who)), paint: thing(read("Paint", who)), career: Object.fromEntries(COUNTS.map(k => [k, whole(career[k])])) };
}
// The player's own picture, saved as text inside the profile. Only its owner ever sees it: it is not sent to the game server
const MOST = 30000, cleanPhoto = s => typeof s === "string" && s.length <= MOST && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s) ? s : "";
async function shrink(file) { // cut to a square, made small, and drawn again, so nothing hidden in the file (like where a photo was taken) is kept
  if (!file || file.size > 25e6) throw new BadPicture();
  let pic; try { pic = await createImageBitmap(file); } catch (e) { throw new BadPicture(); }
  const c = document.createElement("canvas"), x = c.getContext("2d"), side = Math.min(pic.width, pic.height); c.width = c.height = 168;
  x.fillStyle = "#191314"; x.fillRect(0, 0, 168, 168); x.imageSmoothingQuality = "high"; x.drawImage(pic, (pic.width - side) / 2, (pic.height - side) / 2, side, side, 0, 0, 168, 168); pic.close();
  for (let q = 0.85; q > 0.2; q -= 0.15) { const s = cleanPhoto(c.toDataURL("image/jpeg", q)); if (s) return s; }
  throw new BadPicture();
}
class BadPicture extends Error {}
const face = (p, label) => p.photo ? `<img class="logo" src="${p.photo}" alt="${label ? "Your picture" : ""}">` : Logos.svg(p.logo, label);
const EMPTY = { name: "", logo: Logos.FIRST, photo: "", coins: 0, owned: [], upgrades: {}, paint: {}, career: Object.fromEntries(COUNTS.map(k => [k, 0])) };
// before: what both sides had last time. mine and theirs: what each has now. What changed on either side is kept
function merge(before, mine, theirs) {
  const upgrades = {}, paint = { ...theirs.paint };
  for (const id of new Set([...Object.keys(theirs.upgrades), ...Object.keys(mine.upgrades)])) {
    if (before.upgrades[id] && !mine.upgrades[id]) continue; // the vehicle left the game, and its coins were given back
    const a = thing(mine.upgrades[id]), b = thing(theirs.upgrades[id]); upgrades[id] = {};
    for (const k of new Set([...Object.keys(b), ...Object.keys(a)])) upgrades[id][k] = Math.max(whole(a[k]), whole(b[k]));
  }
  for (const id in mine.paint) if (!same(mine.paint[id], before.paint[id])) paint[id] = mine.paint[id];
  return {
    name: cleanName(mine.name) && mine.name !== before.name ? cleanName(mine.name) : theirs.name,
    logo: mine.logo !== before.logo ? mine.logo : theirs.logo, photo: mine.photo !== before.photo ? mine.photo : theirs.photo,
    coins: whole(theirs.coins + mine.coins - before.coins),
    owned: [...new Set([...theirs.owned, ...mine.owned])].filter(id => mine.owned.includes(id) || !before.owned.includes(id)),
    upgrades, paint, career: Object.fromEntries(COUNTS.map(k => [k, whole(theirs.career[k] + mine.career[k] - before.career[k])])),
  };
}
function keep(p, who = uid) { // puts a profile in this browser
  write("Coins", { coins: p.coins, owned: p.owned }, who); write("Upgrades", p.upgrades, who); write("Paint", p.paint, who); write("Career", p.career, who); write("Name", p.name, who); write("Logo", p.logo, who); write("Photo", p.photo, who);
}
const forget = who => { for (const k of [...KINDS, "Base"]) drop(keyOf(k, who)); };
const toCloud = p => ({ name: p.name, logo: p.logo, photo: p.photo, coins: p.coins, ...p.career, save: JSON.stringify({ owned: p.owned, upgrades: p.upgrades, paint: p.paint }), updated: fire.serverTimestamp() });
function fromCloud(d) {
  const s = thing(parse(d.save));
  return { name: cleanName(d.name), logo: Logos.clean(d.logo), photo: cleanPhoto(d.photo), coins: whole(d.coins), owned: Array.isArray(s.owned) ? s.owned : [], upgrades: thing(s.upgrades), paint: thing(s.paint), career: Object.fromEntries(COUNTS.map(k => [k, whole(d[k])])) };
}

// ---------- Firebase: only loaded for players who sign in ----------
let fire = null, auth = null, db = null, loading = null, user = null;
let view = uid ? "in" : "out", note = "", busy = false, saved = !uid || same(local(), parse(get(keyOf("Base")))), timer = 0, syncing = null;
class Away extends Error {}
function load() {
  return loading ||= (async () => {
    let test = "";
    if (location.hostname !== LIVE) { // anywhere else, only the Firebase emulator with its pretend accounts is used, never the real profiles
      test = location.hostname; if (!test) throw new Away();
      try { await fetch(`http://${test}:9099/`, { mode: "no-cors", signal: AbortSignal.timeout(2000) }); } catch (e) { throw new Away(); }
    }
    const [app, a, f] = await Promise.all(["app", "auth", "firestore-lite"].map(n => import(`${SDK}${n}.js`)));
    const it = app.initializeApp(test ? { apiKey: "demo", authDomain: test, projectId: "demo-steelstorm" } : CONFIG);
    fire = { ...a, ...f }; auth = a.getAuth(it); db = f.getFirestore(it);
    if (test) { a.connectAuthEmulator(auth, `http://${test}:9099`, { disableWarnings: true }); f.connectFirestoreEmulator(db, test, 8080); }
    await auth.authStateReady();
    a.onAuthStateChanged(auth, u => { arrive(u).catch(problem); });
  })().catch(e => { loading = null; throw e; });
}
const record = (id = user.uid) => fire.doc(db, "profiles", id);
// Someone signed in or out, here or in another tab
let arriving = 0, newLogo = Logos.FIRST, newPhoto = ""; // chosen on the "Create your profile" page
async function arrive(u) {
  const turn = ++arriving; user = u;
  if (!u) { if (uid) leave(); else if (view !== "out") { view = "out"; } return draw(); }
  if (uid === u.uid) { view = "in"; draw(); return sync(); }
  const d = await fire.getDoc(record()); if (turn !== arriving) return;
  if (d.exists()) { become(u.uid); await sync(); } else { view = "new"; note = ""; $("accountName").value = cleanName(read("Name", "")); newLogo = Logos.START; newPhoto = ""; Logos.picker($("accountNewLogo"), newLogo, l => { newLogo = l; draw(); }); }
  draw();
}
function become(id) { uid = id; set("steelstormUid", id); view = "in"; saved = false; hooks.reload(); }
function leave() { clearTimeout(timer); if (saved) forget(uid); uid = ""; drop("steelstormUid"); view = "out"; saved = true; hooks.reload(); }

// ---------- Saving online ----------
function soon(wait = 2000) { saved = false; clearTimeout(timer); timer = setTimeout(() => sync().catch(() => {}), wait); draw(); }
const alone = job => navigator.locks ? navigator.locks.request("steelstorm-save", job) : job(); // two tabs never save at the same time
function sync() {
  if (syncing) return syncing.then(() => saved ? undefined : sync());
  if (!uid) return Promise.resolve();
  clearTimeout(timer);
  return syncing = (async () => {
    await load(); if (!user || user.uid !== uid) return;
    const who = uid;
    await alone(async () => {
      const before = { ...EMPTY, ...parse(get(keyOf("Base", who))) }, mine = local(who); let known = !!get(keyOf("Base", who)), all;
      await fire.runTransaction(db, async t => {
        const d = await t.get(record(who)); if (!d.exists()) { all = null; return; }
        const theirs = fromCloud(d.data()); all = merge(before, mine, theirs);
        if (!same(all, theirs)) t.set(record(who), toCloud(all));
      });
      if (uid !== who) return;
      if (!all) { if (known) note = "This profile was deleted."; saved = true; await fire.signOut(auth); return; } // deleted on another computer
      const now = merge(mine, local(who), all); // in case something changed while saving
      set(keyOf("Base", who), JSON.stringify(all)); keep(now, who); clearTimeout(timer);
      saved = same(now, all); note = ""; hooks.reload(); if (!saved) soon();
    });
  })().catch(e => { if (uid) { clearTimeout(timer); timer = setTimeout(() => sync().catch(() => {}), 30000); } throw e; }).finally(() => { syncing = null; draw(); });
}
addEventListener("online", () => { if (uid && !saved) soon(500); });
document.addEventListener("visibilitychange", () => { if (document.hidden && uid && !saved && user) sync().catch(() => {}); }); // leaving the page: save now

// ---------- The profile page ----------
function problem(e) {
  const code = e && e.code || "";
  note = e instanceof BadPicture ? "That picture can't be used. Try a JPG or PNG file, up to 25 MB."
    : e instanceof Away ? `Signing in only works at ${LIVE}.`
    : /popup-closed|cancelled-popup|user-cancelled/.test(code) ? "" : /popup-blocked/.test(code) ? "Your browser blocked the Google window. Allow pop-ups for this page, then try again."
    : /user-mismatch/.test(code) ? "That is a different Google account. Nothing was deleted."
    : /network|unavailable/.test(code) || !navigator.onLine ? "There is no connection. Try again in a moment."
    : "Something went wrong. Try again in a moment.";
  if (note && !(e instanceof Away || e instanceof BadPicture)) console.warn("Profile:", code || e);
  draw();
}
async function doing(job) { if (busy) return; busy = true; note = ""; draw(); try { await job(); } catch (e) { problem(e); } busy = false; draw(); }
const guestHas = () => { const g = local(""); return g.coins > 0 || g.owned.length > 0 || Object.keys(g.upgrades).length > 0 || Object.keys(g.paint).length > 0; };
const count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
function draw() {
  const b = $("accountOpen"); b.hidden = false; b.textContent = uid ? local().name || "Profile" : "Sign in"; if (uid) b.insertAdjacentHTML("afterbegin", face(local()));
  if ($("account").hidden) return;
  $("accountTitle").textContent = view === "in" ? "Your profile" : view === "new" ? "Create your profile" : "Sign in";
  for (const v of ["out", "new", "in"]) $("account-" + v).hidden = v !== view;
  $("accountNote").textContent = note; $("accountNote").hidden = !note;
  for (const x of $("account").querySelectorAll("button")) if (x.id !== "accountBack") x.disabled = busy;
  $("accountGoogle").disabled = busy || !auth;
  if (view === "new") {
    $("accountNewFace").innerHTML = face({ logo: newLogo, photo: newPhoto }, true); $("accountNewUpload").textContent = newPhoto ? "Change profile picture" : "Add profile picture"; $("accountNewNoPhoto").hidden = !newPhoto;
    const g = local(""); $("accountMoveRow").hidden = !guestHas();
    $("accountMoveText").textContent = `Move the progress from this browser into my profile (${count(g.coins, "coin")}, ${count(g.owned.length, "unlocked vehicle")})`;
  }
  if (view === "in") {
    const p = local(), c = p.career; $("accountLogo").innerHTML = face(p, true); $("accountUpload").textContent = p.photo ? "Change profile picture" : "Add profile picture"; $("accountNoPhoto").hidden = $("accountOnlyYou").hidden = !p.photo; if (document.activeElement !== $("accountRename")) $("accountRename").value = p.name;
    $("accountStats").innerHTML = [["Coins", p.coins], ["Vehicles unlocked", p.owned.length], ["Battles", c.battles], ["Wins", c.wins], ["Destroyed", c.kills], ["Lost", c.deaths]].map(([k, n]) => `<div><b>${n}</b>${k}</div>`).join("");
    $("accountSaved").textContent = saved ? "Everything is saved online." : syncing || !loading ? "Saving..." : "Saved in this browser. It will be saved online when there is a connection.";
  }
}
function open() { hooks.show("account"); $("accountSure").hidden = $("accountPick").hidden = true; note = ""; draw(); load().then(() => { draw(); if (uid && user) return sync(); }).catch(problem); } // loads first, so the Google window can open right on the click
function start(h) {
  hooks = h;
  $("accountOpen").onclick = open; $("accountBack").onclick = () => { note = ""; hooks.show("title"); draw(); };
  $("accountGoogle").onclick = () => doing(async () => { const g = new fire.GoogleAuthProvider(); g.setCustomParameters({ prompt: "select_account" }); await fire.signInWithPopup(auth, g); });
  $("accountForm").onsubmit = e => {
    e.preventDefault(); const name = cleanName($("accountName").value);
    if (!name) { note = "Type a player name first. It can have letters, numbers, spaces, _ and -."; return draw(); }
    doing(async () => {
      const move = guestHas() && $("accountMove").checked, first = { ...(move ? local("") : EMPTY), name, logo: newLogo, photo: newPhoto }, me = user.uid;
      await fire.runTransaction(db, async t => { if (!(await t.get(record(me))).exists()) t.set(record(me), toCloud(first)); });
      if (move) forget("");
      become(me); await sync();
    });
  };
  $("accountRename").onchange = () => { const name = cleanName($("accountRename").value); if (name) { write("Name", name); hooks.reload(); } $("accountRename").value = local().name; draw(); };
  for (const b of document.querySelectorAll(".accountOut")) b.onclick = () => doing(async () => {
    if (uid && !saved) await sync(); // never lose anything: without a connection, this stops here
    await fire.signOut(auth);
  });
  $("accountLogo").onclick = $("accountChange").onclick = () => {
    const box = $("accountPick"); box.hidden = !box.hidden;
    if (!box.hidden) Logos.picker(box, local().logo, l => { write("Logo", l); draw(); });
  };
  $("accountUpload").onclick = $("accountNewUpload").onclick = () => $("accountFile").click();
  $("accountFile").onchange = () => { const file = $("accountFile").files[0]; $("accountFile").value = ""; if (file) doing(async () => { const who = uid, s = await shrink(file); if (who !== uid) return; if (who) write("Photo", s); else if (view === "new") newPhoto = s; }); };
  $("accountNewNoPhoto").onclick = () => { newPhoto = ""; draw(); };
  $("accountNoPhoto").onclick = () => { write("Photo", ""); draw(); };
  $("accountDelete").onclick = () => { $("accountSure").hidden = false; $("accountKeep").focus(); };
  $("accountKeep").onclick = () => { $("accountSure").hidden = true; };
  $("accountErase").onclick = () => doing(async () => {
    const me = user; await fire.reauthenticateWithPopup(me, new fire.GoogleAuthProvider()); // Google asks who you are, so nobody else can do this
    if (syncing) await syncing.catch(() => {});
    clearTimeout(timer); saved = true; await fire.deleteDoc(record(me.uid)); await fire.deleteUser(me);
    $("accountSure").hidden = true; note = "Your profile was deleted.";
  });
  draw(); if (uid) load().catch(() => { timer = setTimeout(() => sync().catch(() => {}), 30000); });
}
globalThis.Account = { site: { LIVE, CONFIG, SDK }, read, write, start, merge, cleanName };
})();
