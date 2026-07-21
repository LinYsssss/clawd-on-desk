"use strict";

// Aggregate JSONL usage records into the dashboard totals (SP4). Sums each
// token bucket, counts requests, sums per-record cost via the pricing table,
// and computes cache hit rate = cacheRead / (input + cacheCreation + cacheRead)
// — the same ratio cc-switch's usage page reports.

const { costOf } = require("./usage-pricing");

function num(v) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; }

function aggregateUsage(records) {
  const list = Array.isArray(records) ? records : [];
  let input = 0, output = 0, cacheRead = 0, cacheCreation = 0, cost = 0;
  for (const r of list) {
    input += num(r.input);
    output += num(r.output);
    cacheRead += num(r.cacheRead);
    cacheCreation += num(r.cacheCreation);
    cost += costOf(r);
  }
  const inputSide = input + cacheCreation + cacheRead;
  return {
    requests: list.length,
    input,
    output,
    cacheRead,
    cacheCreation,
    totalTokens: input + output + cacheRead + cacheCreation,
    cost,
    cacheHitRate: inputSide > 0 ? cacheRead / inputSide : 0,
  };
}

module.exports = { aggregateUsage };
