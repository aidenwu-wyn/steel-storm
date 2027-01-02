"use strict";
// Playing together over the internet, for free: the host's browser runs the battle (host.js), and friends connect straight to it (WebRTC).
// Firebase's Realtime Database only keeps the list of open games and introduces the players. The rules are in database.rules.json:
//   hosts/ID: the code of their room. One player can only have one room
//   rooms/CODE: { host, build, at }   open/CODE: what others see in the list, only for public games   calls/CODE/ID: { offer, answer } to connect
// Online.Line works like the WebSocket to the Wi-Fi server (server.js), and carries the same messages.
globalThis.Online = (() => {
const { LIVE, CONFIG, SDK } = Account.site, BUILD = globalThis.BUILD || "";
// On the website always. On a test copy only with ?online at the end of the address, and then with the Firebase emulator
const on = location.hostname === LIVE || (/^http/.test(location.protocol) && /[?&]online\b/.test(location.search));
const STUN = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
const PATIENCE = 15000, PIECE = 15000, MOST_IN = 64 * 1024, MOST_OUT = 4 * 1024 * 1024, BUSY = 300 * 1024, PEERS = 12, CODE = /^[A-HJKMNP-Z2-9]{4}$/;
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
// A hidden page only gets its timers once a minute, and hosts often look at another page to send a friend the code. A worker's timers keep going
let clock = null, turns = 0; const jobs = new Map();
function timer(job, ms) {
  if (!clock) {
    clock = new Worker(URL.createObjectURL(new Blob(["onmessage = ({ data: [n, ms] }) => setTimeout(() => postMessage(n), ms)"], { type: "text/javascript" })));
    clock.onmessage = ({ data: n }) => { const job = jobs.get(n); jobs.delete(n); if (job) job(); };
  }
  jobs.set(++turns, job); clock.postMessage([turns, ms]); return turns;
}
const stopTimer = n => jobs.delete(n);
const wait = ms => new Promise(done => timer(done, ms));
const soon = (job, ms) => Promise.race([job, wait(ms).then(() => { throw new Error("This took too long"); })]);

// ---------- Firebase: only loaded when you open "Play together" ----------
let fire = null, auth = null, db = null, loading = null;
function load() {
  return loading ||= (async () => {
    const test = location.hostname === LIVE ? "" : location.hostname;
    const [app, a, d] = await Promise.all(["app", "auth", "database"].map(n => import(`${SDK}${n}.js`)));
    const it = app.initializeApp(test ? { apiKey: "demo", projectId: "demo-steelstorm", databaseURL: `http://${test}:9000/?ns=demo-steelstorm-default-rtdb` } : CONFIG, "play");
    // A nameless account for each tab. It is not linked to the player's Google account or profile
    auth = a.initializeAuth(it, { persistence: a.browserSessionPersistence }); db = d.getDatabase(it);
    if (test) { a.connectAuthEmulator(auth, `http://${test}:9099`, { disableWarnings: true }); d.connectDatabaseEmulator(db, test, 9000); }
    fire = { ...a, ...d }; await auth.authStateReady(); if (!auth.currentUser) await a.signInAnonymously(auth);
  })().catch(e => { loading = null; throw e; });
}
const at = path => fire.ref(db, path), id = () => auth.currentUser.uid;
// The free plan allows 100 connections at once, so only hosts and players who look at the list stay connected
const users = new Set();
function using(who, yes) { if (yes) users.add(who); else users.delete(who); if (db) users.size ? fire.goOnline(db) : fire.goOffline(db); }

// A game in the list was written by another player, so check everything
const text = (s, most) => String(s ?? "").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, most);
const count = n => Number.isInteger(n) ? Math.max(0, Math.min(8, n)) : 0;
function games(all) {
  return Object.entries(all || {}).filter(([code, g]) => CODE.test(code) && g && typeof g === "object" && g.build === BUILD).map(([room, g]) => ({ room, host: text(g.host, 14) || "Player", logo: Logos.clean(g.logo),
    map: typeof g.map === "string" && Object.hasOwn(CONFIG_GAME.maps, g.map) ? g.map : "", together: g.together === true, count: count(g.count), limit: count(g.limit), battle: g.battle === true, open: g.open === true }));
}
const CONFIG_GAME = globalThis.CONFIG;
const list = () => fire.query(at("open"), fire.orderByChild("at"), fire.limitToLast(30));

// ---------- One direct connection to another player ----------
// Long messages are cut into pieces: "+" means there is more to come, "." is the last one
class Peer {
  constructor(most, { opened, hear, closed, full = () => {} }) {
    Object.assign(this, { most, opened, hear, closed, full, isFull: false, over: false, slow: 0, channel: null });
    const pc = this.pc = new RTCPeerConnection({ iceServers: STUN });
    pc.onconnectionstatechange = () => {
      stopTimer(this.slow);
      if (pc.connectionState === "failed" || pc.connectionState === "closed") this.close();
      if (pc.connectionState === "disconnected") this.slow = timer(() => this.close(), 8000);
    };
  }
  use(channel) {
    this.channel = channel; channel.bufferedAmountLowThreshold = BUSY / 4; let parts = [], size = 0;
    channel.onopen = () => this.opened(); channel.onclose = () => this.close();
    channel.onbufferedamountlow = () => { if (this.isFull) this.full(this.isFull = false); };
    channel.onmessage = ({ data }) => {
      if (this.over) return;
      if (typeof data !== "string" || (size += data.length) > this.most) return this.close();
      parts.push(data.slice(1)); if (data[0] === "+") return;
      const whole = parts.join(""); parts = []; size = 0; this.hear(whole);
    };
    if (channel.readyState === "open") this.opened();
  }
  send(s) {
    const c = this.channel; if (this.over || !c || c.readyState !== "open") return;
    if (c.bufferedAmount > MOST_OUT) return this.close(); // they can't keep up at all
    try { for (let i = 0; i < s.length || !i; i += PIECE) c.send((i + PIECE < s.length ? "+" : ".") + s.slice(i, i + PIECE)); } catch (e) { return this.close(); }
    if (!this.isFull && c.bufferedAmount > BUSY) this.full(this.isFull = true);
  }
  // The whole description at once, with the ways to reach this computer, so each side only writes to the database one time.
  // "srflx" is the address on the internet. Soon after it is known, there is nothing more worth waiting for
  async describe(make) {
    const pc = this.pc, known = new Promise(done => {
      pc.onicecandidate = e => { if (!e.candidate) done(); else if (e.candidate.type === "srflx") timer(done, 200); };
      timer(done, 2500);
    });
    await pc.setLocalDescription(await make(pc)); await known;
    return pc.localDescription.sdp;
  }
  close() { if (this.over) return; this.over = true; stopTimer(this.slow); try { this.pc.close(); } catch (e) {} this.closed(); }
}

class Line {
  constructor() {
    Object.assign(this, { readyState: 0, onopen: null, onmessage: null, onclose: null, stops: [], peer: null, host: null });
    using(this, true);
    soon(load(), PATIENCE).then(() => { if (this.readyState) return; using(this, true); this.readyState = 1; this.onopen?.(); }).catch(e => this.fail(e));
  }
  say(m) { if (this.readyState === 1) this.onmessage?.({ data: typeof m === "string" ? m : JSON.stringify(m) }); }
  fail(e) { if (this.readyState > 1) return; console.warn("Playing online:", e); this.close(); }
  send(s) {
    if (this.readyState !== 1) return;
    if (this.host) return this.host.worker.postMessage({ from: 0, text: s });
    if (this.peer) return this.peer.send(s);
    const m = JSON.parse(s);
    if (m.type === "watch") this.watch(); else if (m.type === "hello" && !this.entering) { this.entering = true; this.enter(m).catch(e => this.fail(e)); }
  }
  close() {
    if (this.readyState > 1) return; this.readyState = 3;
    for (const stop of this.stops) stop(); this.stops = [];
    if (this.peer) this.peer.close(); if (this.host) this.endHosting();
    if (!this.host) using(this, false); // a host first has to take the game off the list
    timer(() => this.onclose?.(), 0);
  }

  watch() {
    let heard = false; const slow = timer(() => { if (!heard) this.fail(new Error("No answer from the database")); }, PATIENCE), rest = timer(() => { this.say({ type: "idle" }); this.close(); }, 600000);
    this.stops.push(fire.onValue(list(), all => { heard = true; stopTimer(slow); this.say({ type: "games", games: games(all.val()) }); }, e => this.fail(e)), () => { stopTimer(slow); stopTimer(rest); });
  }

  // want: "quick" (any open game), "create" (a new one), "join" (a code), or "back" (the connection dropped)
  async enter(m) {
    if (m.want === "quick") {
      const open = games((await soon(fire.get(list()), PATIENCE)).val()).filter(g => g.open);
      for (const g of open.slice(-3)) { if (this.readyState > 1) return; if (await this.join(g.room, m) === "ok") return; }
      return this.make({ ...m, public: true });
    }
    if (m.want === "create") return this.make(m);
    const how = CODE.test(m.room) ? await this.join(m.room, m) : "noroom";
    if (how !== "ok") { this.say({ type: m.want === "back" && how === "noroom" ? "ended" : how }); this.close(); }
  }

  // ---------- Joining: "ok", or why not ----------
  async join(code, hello) {
    const room = (await soon(fire.get(at(`rooms/${code}`)), PATIENCE)).val(); if (!room || room.host === id()) return "noroom"; if (room.build !== BUILD) return "old";
    if (this.readyState > 1) return "";
    const call = at(`calls/${code}/${id()}`); let ready, stop = () => {}; const opened = new Promise(done => ready = done);
    const peer = this.trying = new Peer(MOST_OUT, { opened: () => ready(true), hear: s => this.say(s), closed: () => { ready(false); if (this.peer === peer) this.close(); } });
    this.stops.push(() => { if (this.peer !== peer) peer.close(); });
    try {
      peer.use(peer.pc.createDataChannel("game"));
      const offer = await peer.describe(pc => pc.createOffer());
      await fire.remove(call); await fire.onDisconnect(call).remove(); await fire.set(call, { offer });
      stop = fire.onValue(at(`calls/${code}/${id()}/answer`), a => { if (a.val() && !peer.pc.remoteDescription) peer.pc.setRemoteDescription({ type: "answer", sdp: a.val() }).catch(() => peer.close()); }, () => peer.close());
      if (!await Promise.race([opened, wait(PATIENCE).then(() => false)])) { peer.close(); return "noway"; }
    } finally { stop(); fire.remove(call).catch(() => {}); fire.onDisconnect(call).cancel().catch(() => {}); }
    if (this.readyState > 1) { peer.close(); return ""; }
    this.peer = peer; peer.send(JSON.stringify(hello)); using(this, false); return "ok"; // the database is not needed any more
  }

  // ---------- Hosting ----------
  async make(m) {
    const worker = new Worker("js/host.js" + BUILD), h = { worker, code: "", card: null, peers: new Map(), next: 1, shown: "" };
    if (this.readyState > 1) return worker.terminate();
    for (let i = 0; ; i++) {
      h.code = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => LETTERS[n % LETTERS.length]).join("");
      try { await soon(this.claim(h), PATIENCE); break; } catch (e) {
        await soon(fire.update(at("/"), this.gone(h)), PATIENCE).catch(() => {}); // leave nothing half made
        if (i >= 3) { worker.terminate(); throw e; }
        if (i === 1) { await fire.signOut(auth); await fire.signInAnonymously(auth); } // a copied tab has the same account, and its own room
      }
    }
    this.host = h; if (this.readyState > 1) return this.endHosting();
    worker.onerror = e => this.fail(e.message || "The battle stopped working");
    worker.onmessage = ({ data: d }) => {
      if (d.to === 0) this.say(d.text); else if (d.to) h.peers.get(d.to)?.send(d.text);
      else if (d.shut === 0) this.close(); else if (d.shut) { const p = h.peers.get(d.shut); timer(() => p?.close(), 300); } // let the last words arrive
      else if ("card" in d) { h.card = d.card; this.show(h); }
    };
    worker.postMessage({ make: { code: h.code, about: { map: m.map, side: m.side, difficulty: m.difficulty, public: m.public === true } } }); worker.postMessage({ open: 0 }); worker.postMessage({ from: 0, text: JSON.stringify(m) });
    let first = true; // after losing the internet for a moment, the database forgot this game, so put it back
    this.stops.push(fire.onValue(at(".info/connected"), c => { if (!c.val()) return; if (first) { first = false; return; } this.claim(h).then(() => { h.shown = ""; this.show(h); }).catch(e => console.warn("Playing online:", e)); }));
    this.stops.push(fire.onChildAdded(at(`calls/${h.code}`), c => this.answer(h, c.key, c.val()).catch(e => console.warn("A player could not connect:", e))));
  }
  // What the database forgets by itself when this page closes. The note in hosts may stay: it is tiny, and the rules allow a new room when the old one is gone
  marks(h) { return [`rooms/${h.code}`, `open/${h.code}`, `calls/${h.code}`].map(path => fire.onDisconnect(at(path))); }
  gone(h) { return { [`rooms/${h.code}`]: null, [`open/${h.code}`]: null, [`calls/${h.code}`]: null, [`hosts/${id()}`]: null }; }
  async claim(h) {
    await fire.update(at("/"), { [`hosts/${id()}`]: h.code, [`rooms/${h.code}`]: { host: id(), build: BUILD, at: fire.serverTimestamp() } });
    await Promise.all(this.marks(h).map(mark => mark.remove())); // if this page closes, the game leaves the list by itself
  }
  show(h) {
    const c = h.card, now = JSON.stringify(c); if (now === h.shown) return; h.shown = now;
    const { room, ...rest } = c || {}; fire.set(at(`open/${h.code}`), c ? { ...rest, map: rest.map || "", logo: rest.logo || "", build: BUILD, at: fire.serverTimestamp() } : null).catch(e => console.warn("Playing online:", e));
  }
  async answer(h, who, call) {
    if (!call || typeof call.offer !== "string" || call.answer) return;
    for (const p of h.peers.values()) if (p.who === who) p.close(); // they are coming back
    if (h.peers.size >= PEERS) return;
    const n = h.next++, tell = m => h.worker.postMessage(m); let was = false;
    const peer = new Peer(MOST_IN, { opened: () => { if (was) return; was = true; stopTimer(slow); tell({ open: n }); }, hear: text => { if (was) tell({ from: n, text }); }, closed: () => { h.peers.delete(n); stopTimer(slow); if (was) tell({ shut: n }); }, full: on => tell({ full: n, on }) });
    const slow = timer(() => peer.close(), PATIENCE + 5000); peer.who = who; h.peers.set(n, peer);
    try {
      peer.pc.ondatachannel = ({ channel }) => { if (!peer.channel) peer.use(channel); };
      await peer.pc.setRemoteDescription({ type: "offer", sdp: call.offer });
      await fire.set(at(`calls/${h.code}/${who}/answer`), await peer.describe(pc => pc.createAnswer()));
    } catch (e) { peer.close(); throw e; }
  }
  endHosting() {
    const h = this.host, bye = JSON.stringify({ type: "ended" }); h.worker.terminate();
    for (const p of h.peers.values()) { p.send(bye); timer(() => p.close(), 500); }
    Promise.resolve(fire.update(at("/"), this.gone(h))).then(() => Promise.all(this.marks(h).map(mark => mark.cancel()))).catch(e => console.warn("Playing online:", e)).finally(() => using(this, false));
  }
}
let hosting = null;
const Watched = class extends Line { async make(m) { hosting = this; return super.make(m); } close() { if (hosting === this) hosting = null; super.close(); } };
addEventListener("pagehide", () => { if (hosting) hosting.close(); }); // tells friends right away
return { on, Line: Watched };
})();
