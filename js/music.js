"use strict";
// The playlist belongs to this player, not to the simulation or the network.
globalThis.Music = (() => {
  const title = "Solemn-Majesty", orders = "Orders-Received", stand = "Last-Stand-Mix";
  const previous = new Map();
  let pool, battle, deployed = false;

  function choose(list, last) {
    const choices = list.filter(name => name !== last);
    return choices.length ? choices[Math.floor(Math.random() * choices.length)] : list[0];
  }

  function begin(mapId) {
    const id = CONFIG.maps[mapId].soundtrack;
    pool = Array.isArray(id) ? id : CONFIG.soundtracks[id];
    if (!Array.isArray(pool) || !pool.length) pool = CONFIG.soundtracks.open;
    const key = pool.join("/");
    battle = choose(pool, previous.get(key));
    previous.set(key, battle);
    deployed = false;
  }

  function scene(mode, world, me) {
    if (mode === "maps" || mode === "together") return orders;
    if (world?.over) {
      const winner = world.over.winner;
      return winner < 0 ? title : winner === me.team ? "Victory-Drive" : "Power-Down";
    }
    if (world && !world.over) {
      if (me.vehicle) deployed = true;
      if (world.stand[0] || world.stand[1]) return stand;
      if (deployed) return battle;
    }
    if (mode === "paint" || mode === "upgrade") return "War-Machine";
    return world && !world.over ? orders : title;
  }

  // Two streaming players let the next cue fade in without downloading the whole score.
  let current, outgoing, unlocked = false, blocked = false;
  function play(player) {
    blocked = false;
    player.play().catch(error => {
      if (player === current && error.name === "NotAllowedError") blocked = true;
    });
  }
  function unlock() {
    unlocked = true;
    if (blocked && current) play(current);
  }
  function switchTo(name, once) {
    const next = outgoing || new Audio();
    next.pause();
    outgoing = current;
    current = next;
    current.name = name;
    current.level = 0;
    current.volume = 0;
    current.src = "music/" + name + ".mp3";
    current.loop = !once;
    play(current);
  }
  function update(dt, mode, world, me, muted) {
    if (!unlocked) return;
    const volume = muted ? 0 : Settings.loud("music") * Settings.loud("main");
    let name = scene(mode, world, me);
    const once = name === "Victory-Drive" || name === "Power-Down";
    if (volume && current?.name !== name) {
      switchTo(name, once);
    } else if (volume && !once && current.duration - current.currentTime < 1.3) {
      // Rotate during long battles too. A single-track scene crossfades back to its start.
      if (name === battle) name = battle = choose(pool, battle);
      switchTo(name, false);
    }
    if (!current) return;

    const quiet = world && !world.over && deployed && (!me.vehicle || mode !== "play");
    const target = quiet ? 0.32 : name === battle || name === stand ? 0.65 : 1;
    const step = dt * (once ? 8 : 0.9);
    if (outgoing && !outgoing.paused) {
      outgoing.level = Math.max(0, outgoing.level - step);
      outgoing.volume = volume * outgoing.level;
      if (!outgoing.level) outgoing.pause();
    }
    current.level += Math.max(-step, Math.min(step, target - current.level));
    if (current.volume !== volume * current.level) current.volume = volume * current.level;
  }
  return { begin, unlock, update };
})();
