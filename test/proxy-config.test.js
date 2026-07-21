"use strict";
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const { loadProxyConfig, saveProxyConfig, PROXY_DEFAULT_PORT } = require("../src/proxy-config");

function makeFs(seed = {}) {
  const files = new Map(Object.entries(seed).map(([k, v]) => [path.resolve(k), v]));
  return {
    _files: files,
    readFileSync(p) { const k = path.resolve(p); if (files.has(k)) return files.get(k); const e = new Error("ENOENT"); e.code = "ENOENT"; throw e; },
    writeFileSync(p, d) { files.set(path.resolve(p), d); },
    renameSync(a, b) { files.set(path.resolve(b), files.get(path.resolve(a))); files.delete(path.resolve(a)); },
    mkdirSync() {},
  };
}
const HOME = path.resolve("/fake/home");

test("load returns defaults when absent", () => {
  const c = loadProxyConfig({ fs: makeFs({}), homeDir: HOME });
  assert.strictEqual(c.port, PROXY_DEFAULT_PORT);
  assert.deepStrictEqual(c.agents, {});
});

test("save then load round-trips", () => {
  const fs = makeFs({});
  saveProxyConfig({ port: 23400, agents: { codex: { enabled: true, upstream: "https://u/v1" } } }, { fs, homeDir: HOME });
  const c = loadProxyConfig({ fs, homeDir: HOME });
  assert.strictEqual(c.agents.codex.upstream, "https://u/v1");
  assert.strictEqual(c.agents.codex.enabled, true);
});

test("corrupt file falls back to defaults", () => {
  const p = path.join(HOME, ".clawd", "proxy-config.json");
  const c = loadProxyConfig({ fs: makeFs({ [p]: "{bad" }), homeDir: HOME });
  assert.strictEqual(c.port, PROXY_DEFAULT_PORT);
});
