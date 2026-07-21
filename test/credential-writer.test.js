"use strict";
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const { writeAgentCredential } = require("../src/credential-writer");
const { getCredentialSources } = require("../src/credential-sources");
const { readAgentCredential } = require("../src/credential-reader");

// In-memory fs: supports read, write, rename, copy, exists.
function makeFs(seed = {}) {
  const files = new Map(Object.entries(seed).map(([k, v]) => [path.resolve(k), v]));
  return {
    _files: files,
    readFileSync(p) {
      const k = path.resolve(p);
      if (files.has(k)) return files.get(k);
      const e = new Error("ENOENT"); e.code = "ENOENT"; throw e;
    },
    writeFileSync(p, data) { files.set(path.resolve(p), data); },
    renameSync(a, b) { files.set(path.resolve(b), files.get(path.resolve(a))); files.delete(path.resolve(a)); },
    copyFileSync(a, b) { files.set(path.resolve(b), files.get(path.resolve(a))); },
    existsSync(p) { return files.has(path.resolve(p)); },
  };
}
const HOME = path.resolve("/fake/home");
const src = (id) => getCredentialSources().find((s) => s.agentId === id);

test("edits claude token+model in settings.json, preserves other keys", () => {
  const p = path.join(HOME, ".claude", "settings.json");
  const fs = makeFs({ [p]: JSON.stringify({ env: { ANTHROPIC_AUTH_TOKEN: "old", ANTHROPIC_MODEL: "old-m" }, other: 1 }, null, 2) });
  const res = writeAgentCredential("claude-code", { token: "sk-new-9999", model: "claude-opus-4-8" }, { fs, homeDir: HOME });
  assert.strictEqual(res.ok, true);
  assert.deepStrictEqual(res.written, [p]);
  const back = readAgentCredential(src("claude-code"), { fs, homeDir: HOME });
  assert.strictEqual(back.token, "sk-new-9999");
  assert.strictEqual(back.model, "claude-opus-4-8");
  const parsed = JSON.parse(fs._files.get(p));
  assert.strictEqual(parsed.other, 1);
});

test("writes a .clawd.bak backup on first write only", () => {
  const p = path.join(HOME, ".claude", "settings.json");
  const fs = makeFs({ [p]: JSON.stringify({ env: { ANTHROPIC_AUTH_TOKEN: "old" } }, null, 2) });
  writeAgentCredential("claude-code", { token: "sk-a-1111" }, { fs, homeDir: HOME });
  assert.strictEqual(fs.existsSync(p + ".clawd.bak"), true);
  const firstBak = fs._files.get(p + ".clawd.bak");
  writeAgentCredential("claude-code", { token: "sk-b-2222" }, { fs, homeDir: HOME });
  assert.strictEqual(fs._files.get(p + ".clawd.bak"), firstBak);
});

test("edits gemini dotenv line, keeps other lines and comments", () => {
  const p = path.join(HOME, ".gemini", ".env");
  const fs = makeFs({ [p]: "# hdr\nGEMINI_API_KEY=old\nGOOGLE_GEMINI_BASE_URL=https://old\nOTHER=keep" });
  const res = writeAgentCredential("gemini-cli", { token: "gm-new-5555", baseUrl: "https://new" }, { fs, homeDir: HOME });
  assert.strictEqual(res.ok, true);
  const text = fs._files.get(p);
  assert.ok(text.includes("# hdr"));
  assert.ok(text.includes("OTHER=keep"));
  assert.ok(text.includes("GEMINI_API_KEY=gm-new-5555"));
  assert.ok(text.includes("GOOGLE_GEMINI_BASE_URL=https://new"));
});

test("codex writes token to auth.json and base_url/model to config.toml", () => {
  const auth = path.join(HOME, ".codex", "auth.json");
  const cfg = path.join(HOME, ".codex", "config.toml");
  const fs = makeFs({
    [auth]: JSON.stringify({ OPENAI_API_KEY: "old" }),
    [cfg]: '[model_providers.custom]\nbase_url = "https://old/v1"\nmodel = "old"\n',
  });
  const res = writeAgentCredential("codex", { token: "sk-c-7777", baseUrl: "https://new/v1", model: "gpt-5-codex" }, { fs, homeDir: HOME });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.written.length, 2);
  assert.ok(fs._files.get(cfg).includes('base_url = "https://new/v1"'));
  assert.ok(fs._files.get(cfg).includes('model = "gpt-5-codex"'));
  assert.ok(fs._files.get(auth).includes("sk-c-7777"));
});

test("refuses when config file is missing", () => {
  const fs = makeFs({});
  const res = writeAgentCredential("hermes", { token: "x-1234" }, { fs, homeDir: HOME });
  assert.strictEqual(res.ok, false);
  assert.ok(/no config/i.test(res.error));
});

test("refuses toml write when the key line is absent", () => {
  const cfg = path.join(HOME, ".codex", "config.toml");
  const auth = path.join(HOME, ".codex", "auth.json");
  const fs = makeFs({ [auth]: JSON.stringify({ OPENAI_API_KEY: "x" }), [cfg]: "# empty\n" });
  const res = writeAgentCredential("codex", { baseUrl: "https://new/v1" }, { fs, homeDir: HOME });
  assert.strictEqual(res.ok, false);
});

test("blank values are ignored (no write)", () => {
  const fs = makeFs({});
  const res = writeAgentCredential("claude-code", { token: "   ", model: "" }, { fs, homeDir: HOME });
  assert.strictEqual(res.ok, true);
  assert.deepStrictEqual(res.written, []);
});
