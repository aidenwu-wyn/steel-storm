"use strict";
// The background worker that runs the battle in the browser of the player who hosts over the internet. It has no page, only messages from online.js:
// in: { make: { code, about } }, { open: id }, { from: id, text }, { shut: id }, { full: id, on }. out: { to: id, text }, { shut: id }, { card }.
// Line 0 is the host's own page. The others are friends.
const V = self.location.search;
importScripts("config.js" + V, "sim.js" + V, "net.js" + V, "room.js" + V);
const LIMITS = { frames: 300, messages: 20, hello: 10, idle: 180, alone: 600, answer: 30 }, lines = new Map(), MOST = 64 * 1024;
let room = null, telling = 0, code = "", about = {};
const everyone = { [Symbol.iterator]: () => lines.values() };
function tell() { if (!telling) telling = setTimeout(() => { telling = 0; postMessage({ card: room && room.card() }); }, 250); }
function open(id) {
  const l = { began: Date.now(), active: Date.now(), asked: 0, watching: false, mine: null, frameOk: Rooms.allow(LIMITS.frames), messageOk: Rooms.allow(LIMITS.messages), full: false };
  l.line = { slow: id !== 0, get full() { return l.full; }, send: m => { if (lines.get(id) === l) postMessage({ to: id, text: JSON.stringify(m) }); }, close: () => { if (lines.get(id) === l) { postMessage({ shut: id }); shut(id); } } };
  l.seat = () => l.mine && l.mine.line === l.line ? l.mine : null; l.room = () => room;
  lines.set(id, l);
}
function shut(id) { const l = lines.get(id); if (!l) return; lines.delete(id); if (l.mine && l.mine.line === l.line) room.drop(l.mine); }
function hear(id, text) {
  const l = lines.get(id); if (!l) return;
  let m = null; if (typeof text === "string" && text.length <= MOST) try { m = JSON.parse(text); } catch (e) {}
  if (!m || typeof m !== "object" || !l.frameOk() || (m.type !== "input" && !l.messageOk())) return l.line.close();
  if (m.type !== "input") { l.active = Date.now(); l.asked = 0; }
  try { // one player can never stop the game for everyone
    if (l.mine) { if (l.seat()) room.hear(l.mine, m); return; }
    if (m.type !== "hello" || !m.key) return;
    if (id === 0) room = Rooms.createRoom(code, { ...Rooms.cleanMap(about), public: about.public === true }, { hosted: true, closed() {}, changed: tell, addresses: () => [], busy: () => "", say() {} });
    if (room) l.mine = room.sit(m, l.line);
  } catch (e) { console.warn("A bad message was thrown away:", e); l.line.close(); }
}
onmessage = ({ data: d }) => {
  if (d.make) ({ code, about } = d.make);
  else if (d.open !== undefined) open(d.open);
  else if (d.from !== undefined) hear(d.from, d.text);
  else if (d.shut !== undefined) shut(d.shut);
  else if (d.full !== undefined) { const l = lines.get(d.full); if (l) l.full = d.on; }
};
Rooms.watchIdle(everyone, LIMITS);
