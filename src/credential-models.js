"use strict";

// Fetch the model list a provider advertises, so the editor can offer a
// dropdown instead of free text. Best-effort: any failure returns
// { ok:false } and the UI falls back to manual entry. Network is injectable
// for tests. Runs in the main process (keeps the token off the renderer).

function trimSlashes(u) { return String(u || "").replace(/\/+$/, ""); }

function buildModelsUrl(baseUrl, agentId) {
  const b = trimSlashes(baseUrl);
  if (agentId === "gemini-cli") {
    return b.endsWith("/v1beta") ? `${b}/models` : `${b}/v1beta/models`;
  }
  return b.endsWith("/v1") ? `${b}/models` : `${b}/v1/models`;
}

function buildHeaders(agentId, token) {
  if (agentId === "claude-code") {
    return { "x-api-key": token, "anthropic-version": "2023-06-01" };
  }
  if (agentId === "gemini-cli") return {}; // key goes in the query string
  return { Authorization: `Bearer ${token}` };
}

function parseModels(agentId, payload) {
  if (!payload || typeof payload !== "object") return [];
  if (agentId === "gemini-cli" && Array.isArray(payload.models)) {
    return payload.models
      .map((m) => (m && typeof m.name === "string" ? m.name.replace(/^models\//, "") : null))
      .filter(Boolean);
  }
  if (Array.isArray(payload.data)) {
    return payload.data.map((m) => (m && typeof m.id === "string" ? m.id : null)).filter(Boolean);
  }
  return [];
}

async function fetchModels({ baseUrl, token, agentId, fetchImpl } = {}) {
  const doFetch = fetchImpl || (typeof fetch === "function" ? fetch : null);
  if (!doFetch) return { ok: false, models: [], error: "no fetch available" };
  if (!baseUrl) return { ok: false, models: [], error: "no base URL" };
  let url = buildModelsUrl(baseUrl, agentId);
  if (agentId === "gemini-cli" && token) url += `?key=${encodeURIComponent(token)}`;
  try {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
    let resp;
    try {
      resp = await doFetch(url, {
        method: "GET",
        headers: buildHeaders(agentId, token),
        signal: controller ? controller.signal : undefined,
      });
    } finally { if (timer) clearTimeout(timer); }
    if (!resp || !resp.ok) return { ok: false, models: [], error: `HTTP ${resp ? resp.status : "?"}` };
    const payload = await resp.json();
    return { ok: true, models: parseModels(agentId, payload) };
  } catch (err) {
    return { ok: false, models: [], error: err && err.message ? err.message : "fetch failed" };
  }
}

module.exports = { fetchModels, buildModelsUrl };
