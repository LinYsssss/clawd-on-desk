"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { aggregateUsage } = require("../src/usage-aggregate");

test("aggregates totals, tokens, and cache hit rate", () => {
  const recs = [
    { input: 100, output: 50, cacheRead: 400, cacheCreation: 20, model: "claude-sonnet-5", status: 200 },
    { input: 200, output: 60, cacheRead: 0, cacheCreation: 0, model: "gpt-4o", status: 200 },
  ];
  const a = aggregateUsage(recs);
  assert.strictEqual(a.requests, 2);
  assert.strictEqual(a.input, 300);
  assert.strictEqual(a.output, 110);
  assert.strictEqual(a.cacheRead, 400);
  assert.strictEqual(a.cacheCreation, 20);
  assert.strictEqual(a.totalTokens, 830);
  // cacheRead / (input + cacheCreation + cacheRead) = 400 / 720
  assert.ok(Math.abs(a.cacheHitRate - 400 / 720) < 1e-9);
  assert.ok(a.cost > 0);
});

test("empty input yields zeroed stats, no NaN", () => {
  const a = aggregateUsage([]);
  assert.strictEqual(a.requests, 0);
  assert.strictEqual(a.totalTokens, 0);
  assert.strictEqual(a.cost, 0);
  assert.strictEqual(a.cacheHitRate, 0);
});
