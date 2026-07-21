"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { registerProxyIpc } = require("../src/proxy-ipc");
function makeIpc() { const h = {}; return { handle: (c, f) => { h[c] = f; }, invoke: (c, ...a) => h[c]({}, ...a), channels: () => Object.keys(h) }; }

test("registers proxy channels and routes enable", async () => {
  const ipc = makeIpc();
  let enabled = null;
  registerProxyIpc({ ipcMain: ipc, controller: {
    getStatus: () => ({ running: true }), enableProxy: async (id) => { enabled = id; return { ok: true }; }, disableProxy: async () => ({ ok: true }),
  } });
  assert.deepStrictEqual(ipc.channels().sort(), ["proxy:disable", "proxy:enable", "proxy:status"]);
  assert.deepStrictEqual(await ipc.invoke("proxy:enable", "codex"), { ok: true });
  assert.strictEqual(enabled, "codex");
  assert.deepStrictEqual(await ipc.invoke("proxy:status"), { running: true });
});

test("enable rejects a non-string agentId", async () => {
  const ipc = makeIpc();
  registerProxyIpc({ ipcMain: ipc, controller: { getStatus: () => ({}), enableProxy: async () => { throw new Error("no"); }, disableProxy: async () => ({}) } });
  assert.deepStrictEqual(await ipc.invoke("proxy:enable", 123), { ok: false, error: "bad agentId" });
});
