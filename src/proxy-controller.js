"use strict";
const fsDefault = require("fs");
const os = require("os");
const readerDefault = require("./credential-reader");
const writerDefault = require("./credential-writer");
const { loadProxyConfig, saveProxyConfig, PROXY_DEFAULT_PORT } = require("./proxy-config");
const { createProxyServer } = require("./proxy-server");

function localProxyBase(port, agentId) { return `http://127.0.0.1:${port}/${agentId}`; }

// Owns the proxy lifecycle: enable/disable route a platform's base_url through
// the local proxy (capturing the real upstream) via the Phase 1 reader/writer,
// and start/stop the server. If the server can't start, base_url is left
// untouched so the CLI keeps working.
function createProxyController(deps = {}) {
  const fs = deps.fs || fsDefault;
  const homeDir = deps.homeDir || os.homedir();
  const reader = deps.reader || readerDefault;
  const writer = deps.writer || writerDefault;
  const makeServer = deps.createServer || createProxyServer;
  const listen = deps.listen || (async () => PROXY_DEFAULT_PORT);
  const onCompleteHook = deps.onComplete || null;

  let config = loadProxyConfig({ fs, homeDir });
  let server = null;
  let running = false;

  function persist() { saveProxyConfig(config, { fs, homeDir }); }
  function resolveUpstream(agentId) { const a = config.agents[agentId]; return a && a.enabled ? a.upstream : null; }

  async function ensureServer() {
    if (running) return config.port;
    server = makeServer({ resolveUpstream, onComplete: onCompleteHook });
    const bound = await listen(server, config.port);
    config.port = bound;
    running = true;
    return bound;
  }

  function stopIfIdle() {
    const anyEnabled = Object.values(config.agents).some((a) => a && a.enabled);
    if (!anyEnabled && running && server && typeof server.close === "function") {
      server.close();
      running = false;
      server = null;
    }
  }

  async function enableProxy(agentId) {
    const current = reader.readAgentCredentialById(agentId, { fs, homeDir });
    if (!current || !current.baseUrl) return { ok: false, error: "no base URL to proxy" };
    const upstream = current.baseUrl;
    let port;
    try { port = await ensureServer(); }
    catch (err) { return { ok: false, error: err && err.message ? err.message : "server failed to start" }; }
    const w = writer.writeAgentCredential(agentId, { baseUrl: localProxyBase(port, agentId) }, { fs, homeDir });
    if (!w.ok) { stopIfIdle(); return { ok: false, error: w.error || "failed to rewrite base_url" }; }
    config.agents[agentId] = { enabled: true, upstream };
    persist();
    return { ok: true };
  }

  async function disableProxy(agentId) {
    const a = config.agents[agentId];
    if (!a) return { ok: true };
    if (a.upstream) writer.writeAgentCredential(agentId, { baseUrl: a.upstream }, { fs, homeDir });
    config.agents[agentId] = { enabled: false, upstream: a.upstream };
    persist();
    stopIfIdle();
    return { ok: true };
  }

  async function startIfNeeded() {
    const anyEnabled = Object.values(config.agents).some((a) => a && a.enabled);
    if (anyEnabled) { try { await ensureServer(); } catch {} }
    return getStatus();
  }

  function getStatus() { return { running, port: config.port, agents: { ...config.agents } }; }

  return { enableProxy, disableProxy, startIfNeeded, getStatus };
}

module.exports = { createProxyController, localProxyBase };
