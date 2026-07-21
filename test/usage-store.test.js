"use strict";
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const { appendUsage, readUsage } = require("../src/usage-store");

function makeFs(seed = {}) {
  const files = new Map(Object.entries(seed).map(([k, v]) => [path.resolve(k), v]));
  return {
    _files: files,
    readFileSync(p) { const k = path.resolve(p); if (files.has(k)) return files.get(k); const e = new Error("ENOENT"); e.code = "ENOENT"; throw e; },
    appendFileSync(p, d) { const k = path.resolve(p); files.set(k, (files.has(k) ? files.get(k) : "") + d); },
    mkdirSync() {},
  };
}
const HOME = path.resolve("/fake/home");

test("append then read round-trips records", () => {
  const fs = makeFs({});
  appendUsage({ ts: 1, agentId: "codex", model: "m", input: 10, output: 5, cacheRead: 0, cacheCreation: 0, status: 200 }, { fs, homeDir: HOME });
  appendUsage({ ts: 2, agentId: "codex", model: "m", input: 20, output: 6, cacheRead: 1, cacheCreation: 0, status: 200 }, { fs, homeDir: HOME });
  const recs = readUsage({ fs, homeDir: HOME });
  assert.strictEqual(recs.length, 2);
  assert.strictEqual(recs[1].input, 20);
});

test("read returns [] when absent, skips corrupt lines", () => {
  const p = path.join(HOME, ".clawd", "usage-log.jsonl");
  assert.deepStrictEqual(readUsage({ fs: makeFs({}), homeDir: HOME }), []);
  const fs = makeFs({ [p]: '{"ts":1,"input":3}\nGARBAGE\n{"ts":2,"input":4}\n' });
  assert.deepStrictEqual(readUsage({ fs, homeDir: HOME }).map((r) => r.input), [3, 4]);
});
