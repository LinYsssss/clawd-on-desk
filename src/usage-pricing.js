"use strict";

// Per-model pricing (USD per 1,000,000 tokens) and per-request cost.
// Best-effort public list prices — approximate, edit as prices change. Input is
// FRESH input (usage-parser already excludes cache buckets), so each bucket is
// billed at its own rate with no double-counting. Unknown model -> cost 0.

// Ordered: first pattern the lowercased model id *includes* wins, so put more
// specific patterns before generic ones.
const PRICING_TABLE = Object.freeze([
  ["claude-opus", { input: 15, output: 75, cacheRead: 1.5, cacheCreation: 18.75 }],
  ["opus", { input: 15, output: 75, cacheRead: 1.5, cacheCreation: 18.75 }],
  ["claude-haiku", { input: 0.8, output: 4, cacheRead: 0.08, cacheCreation: 1 }],
  ["haiku", { input: 0.8, output: 4, cacheRead: 0.08, cacheCreation: 1 }],
  ["claude-sonnet", { input: 3, output: 15, cacheRead: 0.3, cacheCreation: 3.75 }],
  ["sonnet", { input: 3, output: 15, cacheRead: 0.3, cacheCreation: 3.75 }],
  ["gpt-4o-mini", { input: 0.15, output: 0.6, cacheRead: 0.075, cacheCreation: 0 }],
  ["gpt-4o", { input: 2.5, output: 10, cacheRead: 1.25, cacheCreation: 0 }],
  ["gpt-5-codex", { input: 1.25, output: 10, cacheRead: 0.125, cacheCreation: 0 }],
  ["gpt-5", { input: 1.25, output: 10, cacheRead: 0.125, cacheCreation: 0 }],
  ["o3", { input: 2, output: 8, cacheRead: 0.5, cacheCreation: 0 }],
  ["gemini-2.5-pro", { input: 1.25, output: 10, cacheRead: 0.31, cacheCreation: 0 }],
  ["gemini-2.5-flash", { input: 0.3, output: 2.5, cacheRead: 0.075, cacheCreation: 0 }],
  ["gemini", { input: 1.25, output: 10, cacheRead: 0.31, cacheCreation: 0 }],
  ["qwen", { input: 0.5, output: 1.5, cacheRead: 0.05, cacheCreation: 0 }],
]);

function priceFor(model) {
  const m = typeof model === "string" ? model.toLowerCase() : "";
  if (!m) return null;
  for (const [pattern, pricing] of PRICING_TABLE) {
    if (m.includes(pattern)) return pricing;
  }
  return null;
}

function num(v) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; }

function costOf(record) {
  const p = priceFor(record && record.model);
  if (!p) return 0;
  const million = 1000000;
  return (
    num(record.input) * p.input +
    num(record.output) * p.output +
    num(record.cacheRead) * p.cacheRead +
    num(record.cacheCreation) * p.cacheCreation
  ) / million;
}

module.exports = { priceFor, costOf, PRICING_TABLE };
