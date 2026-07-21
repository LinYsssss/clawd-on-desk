"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { registerUsageIpc } = require("../src/usage-ipc");
function makeIpc() { const h = {}; return { handle: (c, f) => { h[c] = f; }, invoke: (c, ...a) => h[c]({}, ...a), channels: () => Object.keys(h) }; }

test("usage:stats reads the store and aggregates", async () => {
  const ipc = makeIpc();
  registerUsageIpc({
    ipcMain: ipc,
    store: { readUsage: () => [{ input: 10, output: 5, cacheRead: 0, cacheCreation: 0, model: "gpt-4o" }] },
  });
  assert.deepStrictEqual(ipc.channels(), ["usage:stats"]);
  const stats = await ipc.invoke("usage:stats");
  assert.strictEqual(stats.requests, 1);
  assert.strictEqual(stats.totalTokens, 15);
});
