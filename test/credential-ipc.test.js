"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { registerCredentialIpc } = require("../src/credential-ipc");

function makeIpc() {
  const handlers = {};
  return { handle: (ch, fn) => { handlers[ch] = fn; }, invoke: (ch, ...a) => handlers[ch]({}, ...a), channels: () => Object.keys(handlers) };
}

test("registers the five credential channels", () => {
  const ipc = makeIpc();
  registerCredentialIpc({ ipcMain: ipc, clipboard: { writeText() {} } });
  assert.deepStrictEqual(ipc.channels().sort(), [
    "credentials:copy",
    "credentials:fetch-models",
    "credentials:read-all",
    "credentials:reveal",
    "credentials:save-config",
  ]);
});

test("copy writes the raw token to clipboard and does not return it", async () => {
  const ipc = makeIpc();
  let copied = null;
  registerCredentialIpc({
    ipcMain: ipc,
    clipboard: { writeText: (t) => { copied = t; } },
    reader: {
      readAllCredentials: () => [],
      revealAgentToken: (id) => ({ agentId: id, token: "sk-secret-token", found: true }),
    },
  });
  const res = await ipc.invoke("credentials:copy", "claude-code");
  assert.strictEqual(copied, "sk-secret-token");
  assert.deepStrictEqual(res, { ok: true });
});

test("copy returns ok:false when no token is found", async () => {
  const ipc = makeIpc();
  registerCredentialIpc({
    ipcMain: ipc,
    clipboard: { writeText() { throw new Error("should not be called"); } },
    reader: { readAllCredentials: () => [], revealAgentToken: () => ({ token: null, found: false }) },
  });
  assert.deepStrictEqual(await ipc.invoke("credentials:copy", "x"), { ok: false });
});

test("save-config calls the writer and never echoes the token", async () => {
  const ipc = makeIpc();
  let got = null;
  registerCredentialIpc({
    ipcMain: ipc,
    clipboard: { writeText() {} },
    reader: { readAllCredentials: () => [], revealAgentToken: () => ({}) },
    writer: { writeAgentCredential: (id, changes) => { got = { id, changes }; return { ok: true, written: ["/p"] }; } },
  });
  const res = await ipc.invoke("credentials:save-config", { agentId: "claude-code", token: "sk-secret" });
  assert.deepStrictEqual(res, { ok: true, written: ["/p"] });
  assert.strictEqual(got.id, "claude-code");
  assert.strictEqual(got.changes.token, "sk-secret");
  assert.strictEqual("token" in res, false);
});

test("save-config rejects a non-object payload", async () => {
  const ipc = makeIpc();
  registerCredentialIpc({
    ipcMain: ipc, clipboard: { writeText() {} },
    reader: { readAllCredentials: () => [], revealAgentToken: () => ({}) },
    writer: { writeAgentCredential: () => { throw new Error("should not run"); } },
  });
  assert.deepStrictEqual(await ipc.invoke("credentials:save-config", null), { ok: false, error: "bad payload" });
});

test("fetch-models reads current creds then calls the fetcher", async () => {
  const ipc = makeIpc();
  registerCredentialIpc({
    ipcMain: ipc, clipboard: { writeText() {} },
    reader: {
      readAllCredentials: () => [],
      revealAgentToken: () => ({ token: "sk-1", found: true }),
      readAgentCredentialById: () => ({ baseUrl: "https://x/v1", token: "sk-1" }),
    },
    models: { fetchModels: async () => ({ ok: true, models: ["m1"] }) },
  });
  const res = await ipc.invoke("credentials:fetch-models", { agentId: "codex" });
  assert.deepStrictEqual(res, { ok: true, models: ["m1"] });
});
