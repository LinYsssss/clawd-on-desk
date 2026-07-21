"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { registerUsageIpc } = require("../src/usage-ipc");
function makeIpc() { const h = {}; return { handle: (c, f) => { h[c] = f; }, invoke: (c, ...a) => h[c]({}, ...a), channels: () => Object.keys(h) }; }

test("usage:stats runs the injected sync function and returns its result", async () => {
  const ipc = makeIpc();
  let called = 0;
  registerUsageIpc({ ipcMain: ipc, sync: () => { called += 1; return { requests: 3, totalTokens: 100 }; } });
  assert.deepStrictEqual(ipc.channels(), ["usage:stats"]);
  const r = await ipc.invoke("usage:stats");
  assert.strictEqual(called, 1);
  assert.strictEqual(r.requests, 3);
});

test("usage:stats never rejects; a failing sync returns a zeroed shape", async () => {
  const ipc = makeIpc();
  registerUsageIpc({ ipcMain: ipc, sync: () => { throw new Error("boom"); } });
  const r = await ipc.invoke("usage:stats");
  assert.strictEqual(r.requests, 0);
  assert.strictEqual(r.totalTokens, 0);
});
