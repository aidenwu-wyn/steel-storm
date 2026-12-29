"use strict";
// A single speculative download, up to three normal downloads and a fourth slot
// reserved for the player's current choice. Loaded scripts populate MODELS.
globalThis.createModelLoader = function (load, available, ready) {
  const active = new Set(), queue = new Map();
  const limits = { low: 1, auto: 3, high: 4 };
  function pump() {
    while (queue.size) {
      let next, priority;
      for (const [id, rank] of queue) {
        if (!next || limits[rank] > limits[priority] || rank === "high") {
          next = id;
          priority = rank;
        }
      }
      if (active.size >= limits[priority]) return;
      queue.delete(next);
      active.add(next);
      const id = next;
      load(id, priority).catch(error => console.warn(error)).finally(() => {
        active.delete(id);
        pump();
      });
    }
  }
  function request(id, priority = "auto") {
    if (!available(id) || ready(id) || active.has(id)) return;
    if (limits[queue.get(id)] > limits[priority]) return;
    queue.set(id, priority);
    pump();
  }
  function preload(ids) {
    for (const [id, rank] of queue) if (rank === "low") queue.delete(id);
    for (const id of ids) request(id, "low");
  }
  return { request, preload };
};
