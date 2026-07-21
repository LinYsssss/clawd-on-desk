"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { priceFor, costOf } = require("../src/usage-pricing");

test("priceFor matches known model families", () => {
  assert.ok(priceFor("claude-opus-4-8"));
  assert.strictEqual(priceFor("claude-sonnet-5").input, 3);
  assert.ok(priceFor("gpt-4o"));
  assert.strictEqual(priceFor("no-such-model-xyz"), null);
});

test("costOf computes per-bucket cost for a known model", () => {
  const c = costOf({ model: "claude-sonnet-5", input: 1000, output: 500, cacheRead: 200, cacheCreation: 100 });
  // 1000*3/1e6 + 500*15/1e6 + 200*0.3/1e6 + 100*3.75/1e6
  assert.ok(Math.abs(c - 0.010935) < 1e-9);
});

test("costOf is 0 for an unknown model", () => {
  assert.strictEqual(costOf({ model: "mystery", input: 1000, output: 1000, cacheRead: 0, cacheCreation: 0 }), 0);
});
