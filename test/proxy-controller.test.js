"use strict";
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const { createProxyController } = require("../src/proxy-controller");

function makeFs(seed = {}) {
  const files = new Map(Object.entries(seed).map(([k, v]) => [path.resolve(k), v]));
  return {
    _files: files,
    readFileSync(p) { const k = path.resolve(p); if (files.has(k)) return files.get(k); const e = new Error("ENOENT"); e.code = "ENOENT"; throw e; },
    writeFileSync(p, d) { files.set(path.resolve(p), d); }, renameSync(a, b) { files.set(path.resolve(b), files.get(path.resolve(a))); files.delete(path.resolve(a)); }, mkdirSync() {},
  };
}
const HOME = path.resolve("/fake/home");

function deps(over = {}) {
  const writes = [];
  return {
    writes,
    fs: over.fs || makeFs({}),
    homeDir: HOME,
    reader: over.reader || { readAgentCredentialById: () => ({ baseUrl: "https://real/v1", token: "sk" }) },
    writer: over.writer || { writeAgentCredential: (id, ch) => { writes.push({ id, ch }); return { ok: true, written: ["/p"] }; } },
    createServer: over.createServer || (() => ({ close() {} })),
    listen: over.listen || (async () => 23400),
  };
}

test("enable stores upstream and rewrites base_url to the local proxy", async () => {
  const d = deps();
  const ctl = createProxyController(d);
  const res = await ctl.enableProxy("codex");
  assert.strictEqual(res.ok, true);
  assert.strictEqual(d.writes[0].id, "codex");
  assert.match(d.writes[0].ch.baseUrl, /^http:\/\/127\.0\.0\.1:23400\/codex$/);
  assert.strictEqual(ctl.getStatus().agents.codex.upstream, "https://real/v1");
});

test("enable refuses when the platform has no base_url", async () => {
  const d = deps({ reader: { readAgentCredentialById: () => ({ baseUrl: null }) } });
  const ctl = createProxyController(d);
  const res = await ctl.enableProxy("codex");
  assert.strictEqual(res.ok, false);
  assert.strictEqual(d.writes.length, 0);
});

test("disable restores base_url to the stored upstream", async () => {
  const d = deps();
  const ctl = createProxyController(d);
  await ctl.enableProxy("codex");
  d.writes.length = 0;
  const res = await ctl.disableProxy("codex");
  assert.strictEqual(res.ok, true);
  assert.strictEqual(d.writes[0].ch.baseUrl, "https://real/v1");
  assert.strictEqual(ctl.getStatus().agents.codex.enabled, false);
});

test("enable does not rewrite base_url if the server fails to start", async () => {
  const d = deps({ listen: async () => { throw new Error("EADDRINUSE"); } });
  const ctl = createProxyController(d);
  const res = await ctl.enableProxy("codex");
  assert.strictEqual(res.ok, false);
  assert.strictEqual(d.writes.length, 0);
});
