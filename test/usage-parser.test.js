"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { parseUsage } = require("../src/usage-parser");

test("anthropic SSE: merges message_start + message_delta usage", () => {
  const text = [
    'event: message_start',
    'data: {"type":"message_start","message":{"model":"claude-opus-4-8","usage":{"input_tokens":100,"cache_read_input_tokens":40,"cache_creation_input_tokens":10,"output_tokens":1}}}',
    '',
    'event: message_delta',
    'data: {"type":"message_delta","usage":{"output_tokens":250}}',
    '',
  ].join("\n");
  const u = parseUsage({ text, agentId: "claude-code", contentType: "text/event-stream" });
  assert.deepStrictEqual(u, { input: 100, output: 250, cacheRead: 40, cacheCreation: 10, model: "claude-opus-4-8" });
});

test("anthropic non-stream JSON usage", () => {
  const text = JSON.stringify({ model: "claude-sonnet-5", usage: { input_tokens: 30, output_tokens: 12, cache_read_input_tokens: 5, cache_creation_input_tokens: 0 } });
  const u = parseUsage({ text, agentId: "claude-code", contentType: "application/json" });
  assert.deepStrictEqual(u, { input: 30, output: 12, cacheRead: 5, cacheCreation: 0, model: "claude-sonnet-5" });
});

test("openai stream final chunk usage with cached tokens", () => {
  const text = [
    'data: {"model":"gpt-5-codex","choices":[{"delta":{"content":"hi"}}]}',
    'data: {"model":"gpt-5-codex","usage":{"prompt_tokens":200,"completion_tokens":80,"prompt_tokens_details":{"cached_tokens":50}}}',
    'data: [DONE]',
    '',
  ].join("\n");
  const u = parseUsage({ text, agentId: "codex", contentType: "text/event-stream" });
  assert.deepStrictEqual(u, { input: 150, output: 80, cacheRead: 50, cacheCreation: 0, model: "gpt-5-codex" });
});

test("openai non-stream JSON usage", () => {
  const text = JSON.stringify({ model: "gpt-4o", usage: { prompt_tokens: 90, completion_tokens: 20, prompt_tokens_details: { cached_tokens: 0 } } });
  const u = parseUsage({ text, agentId: "qwen-code", contentType: "application/json" });
  assert.deepStrictEqual(u, { input: 90, output: 20, cacheRead: 0, cacheCreation: 0, model: "gpt-4o" });
});

test("gemini usageMetadata", () => {
  const text = JSON.stringify({ usageMetadata: { promptTokenCount: 300, candidatesTokenCount: 60, cachedContentTokenCount: 20 }, modelVersion: "gemini-2.5-pro" });
  const u = parseUsage({ text, agentId: "gemini-cli", contentType: "application/json" });
  assert.deepStrictEqual(u, { input: 280, output: 60, cacheRead: 20, cacheCreation: 0, model: "gemini-2.5-pro" });
});

test("no usage -> null", () => {
  assert.strictEqual(parseUsage({ text: "data: {}\n", agentId: "codex", contentType: "text/event-stream" }), null);
  assert.strictEqual(parseUsage({ text: "not json", agentId: "codex", contentType: "application/json" }), null);
});
