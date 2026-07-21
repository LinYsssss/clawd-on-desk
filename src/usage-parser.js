"use strict";

// Parse token usage from a provider response body (SSE stream tail or JSON).
// Returns canonical { input, output, cacheRead, cacheCreation, model } or null.
// "input" is FRESH input (cache buckets excluded) for every provider, so cost
// (SP3) multiplies each bucket by its own price without double-counting.

function num(v) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; }

// Collect JSON objects from SSE `data:` lines, plus a whole-body JSON fallback.
function jsonObjects(text) {
  const out = [];
  const lines = String(text || "").split(/\r?\n/);
  let sawData = false;
  for (const line of lines) {
    const m = line.match(/^data:\s*(.*)$/);
    if (!m) continue;
    sawData = true;
    const payload = m[1].trim();
    if (!payload || payload === "[DONE]") continue;
    try { out.push(JSON.parse(payload)); } catch {}
  }
  if (!sawData) {
    try { out.push(JSON.parse(text)); } catch {}
  }
  return out;
}

function anthropic(objs) {
  let input = null, output = 0, cacheRead = 0, cacheCreation = 0, model = "";
  for (const o of objs) {
    const msg = o && o.message && typeof o.message === "object" ? o.message : o;
    if (msg && typeof msg.model === "string" && msg.model) model = msg.model;
    const usage = (msg && msg.usage) || (o && o.usage);
    if (usage && typeof usage === "object") {
      if (usage.input_tokens != null) input = num(usage.input_tokens);
      if (usage.cache_read_input_tokens != null) cacheRead = num(usage.cache_read_input_tokens);
      if (usage.cache_creation_input_tokens != null) cacheCreation = num(usage.cache_creation_input_tokens);
      if (usage.output_tokens != null) output = num(usage.output_tokens);
    }
  }
  if (input === null && !output && !cacheRead && !cacheCreation) return null;
  return { input: input || 0, output, cacheRead, cacheCreation, model };
}

function openai(objs) {
  let found = false, input = 0, output = 0, cacheRead = 0, model = "";
  for (const o of objs) {
    if (o && typeof o.model === "string" && o.model) model = o.model;
    const usage = o && o.usage;
    if (usage && typeof usage === "object" && (usage.prompt_tokens != null || usage.completion_tokens != null)) {
      found = true;
      const cached = usage.prompt_tokens_details && usage.prompt_tokens_details.cached_tokens != null
        ? num(usage.prompt_tokens_details.cached_tokens) : 0;
      cacheRead = cached;
      input = Math.max(0, num(usage.prompt_tokens) - cached); // fresh input
      output = num(usage.completion_tokens);
    }
  }
  if (!found) return null;
  return { input, output, cacheRead, cacheCreation: 0, model };
}

function gemini(objs) {
  for (const o of objs) {
    const u = o && o.usageMetadata;
    if (u && typeof u === "object") {
      const cacheRead = num(u.cachedContentTokenCount);
      return {
        input: Math.max(0, num(u.promptTokenCount) - cacheRead),
        output: num(u.candidatesTokenCount),
        cacheRead,
        cacheCreation: 0,
        model: typeof o.modelVersion === "string" ? o.modelVersion : "",
      };
    }
  }
  return null;
}

function parseUsage({ text, agentId } = {}) {
  const objs = jsonObjects(text);
  if (!objs.length) return null;
  if (agentId === "claude-code") return anthropic(objs);
  if (agentId === "gemini-cli") return gemini(objs);
  return openai(objs); // codex, qwen-code, openclaw, opencode, hermes
}

module.exports = { parseUsage };
