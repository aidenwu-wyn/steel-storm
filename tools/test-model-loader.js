"use strict";
// node tools/test-model-loader.js
const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../js/model-loader.js");

function setup() {
  const calls = [], active = new Map(), loaded = new Set();
  const loader = createModelLoader((id, priority) => {
    calls.push([id, priority]);
    return new Promise(resolve => active.set(id, resolve));
  }, id => id !== "unknown", id => loaded.has(id));
  async function finish(id) {
    loaded.add(id);
    active.get(id)();
    active.delete(id);
    await new Promise(resolve => setImmediate(resolve));
  }
  return { loader, calls, finish };
}

test("background only loads one model and replaces stale map choices", async () => {
  const { loader, calls, finish } = setup();
  loader.preload(["unknown", "sherman", "panzer"]);
  loader.preload(["sherman", "typhoon", "b17"]);
  assert.deepEqual(calls, [["sherman", "low"]]);
  await finish("sherman");
  assert.deepEqual(calls[1], ["typhoon", "low"]);
  loader.preload([]);
  await finish("typhoon");
  loader.request("sherman");
  assert.equal(calls.length, 2);
});

test("selected model jumps ahead of bots without duplicating a pending request", async () => {
  const { loader, calls, finish } = setup();
  loader.preload(["a10", "t34", "abrams"]);
  for (const id of ["panzer", "tiger", "b17", "typhoon"]) loader.request(id);
  loader.request("t34", "high");
  loader.request("t34");
  assert.deepEqual(calls, [["a10","low"], ["panzer","auto"], ["tiger","auto"], ["t34","high"]]);
  loader.request("typhoon", "high");
  await finish("a10");
  assert.deepEqual(calls[4], ["typhoon", "high"]);
  await finish("t34");
  await finish("tiger");
  assert.deepEqual(calls[5], ["b17", "auto"]);
});
