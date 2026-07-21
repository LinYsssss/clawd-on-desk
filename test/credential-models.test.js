"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { fetchModels, buildModelsUrl } = require("../src/credential-models");

function fakeFetch(payload, ok = true) {
  return async () => ({ ok, status: ok ? 200 : 500, json: async () => payload });
}

test("buildModelsUrl adds /v1/models unless base already ends in /v1", () => {
  assert.strictEqual(buildModelsUrl("https://x", "codex"), "https://x/v1/models");
  assert.strictEqual(buildModelsUrl("https://x/v1", "codex"), "https://x/v1/models");
  assert.strictEqual(buildModelsUrl("https://x/", "codex"), "https://x/v1/models");
});

test("openai-compatible parses data[].id", async () => {
  const r = await fetchModels({
    baseUrl: "https://x/v1", token: "sk-1", agentId: "codex",
    fetchImpl: fakeFetch({ data: [{ id: "gpt-4o" }, { id: "gpt-5" }] }),
  });
  assert.deepStrictEqual(r, { ok: true, models: ["gpt-4o", "gpt-5"] });
});

test("gemini parses models[].name and strips models/ prefix", async () => {
  const r = await fetchModels({
    baseUrl: "https://gen", token: "k", agentId: "gemini-cli",
    fetchImpl: fakeFetch({ models: [{ name: "models/gemini-2.5-pro" }] }),
  });
  assert.deepStrictEqual(r.models, ["gemini-2.5-pro"]);
});

test("non-ok response yields ok:false", async () => {
  const r = await fetchModels({
    baseUrl: "https://x/v1", token: "sk-1", agentId: "codex",
    fetchImpl: fakeFetch({}, false),
  });
  assert.strictEqual(r.ok, false);
});

test("thrown fetch yields ok:false, not a rejection", async () => {
  const r = await fetchModels({
    baseUrl: "https://x/v1", token: "sk-1", agentId: "codex",
    fetchImpl: async () => { throw new Error("network down"); },
  });
  assert.strictEqual(r.ok, false);
  assert.ok(/network down/.test(r.error));
});
