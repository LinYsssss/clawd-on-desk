"use strict";

// IPC surface for the credential reader/writer. `read-all` returns masked rows
// only; `reveal`/`copy` are the explicit raw-token paths. `save-config` writes
// token/baseUrl/model back to the real config (never echoes the token).
// `fetch-models` reads the current baseUrl+token and queries the provider.

const defaultReader = require("./credential-reader");
const defaultWriter = require("./credential-writer");
const defaultModels = require("./credential-models");

function registerCredentialIpc({
  ipcMain,
  clipboard,
  reader = defaultReader,
  writer = defaultWriter,
  models = defaultModels,
}) {
  ipcMain.handle("credentials:read-all", () => reader.readAllCredentials());

  ipcMain.handle("credentials:reveal", (_event, agentId) => {
    if (typeof agentId !== "string") return { agentId: null, token: null, found: false };
    return reader.revealAgentToken(agentId);
  });

  ipcMain.handle("credentials:copy", (_event, agentId) => {
    if (typeof agentId !== "string") return { ok: false };
    const { token } = reader.revealAgentToken(agentId);
    if (!token) return { ok: false };
    clipboard.writeText(token);
    return { ok: true };
  });

  ipcMain.handle("credentials:save-config", (_event, payload) => {
    if (!payload || typeof payload !== "object" || typeof payload.agentId !== "string") {
      return { ok: false, error: "bad payload" };
    }
    const changes = {};
    for (const f of ["token", "baseUrl", "model"]) {
      if (typeof payload[f] === "string") changes[f] = payload[f];
    }
    return writer.writeAgentCredential(payload.agentId, changes);
  });

  ipcMain.handle("credentials:fetch-models", async (_event, payload) => {
    const agentId = payload && typeof payload === "object" ? payload.agentId : null;
    if (typeof agentId !== "string") return { ok: false, models: [], error: "bad payload" };
    const current = reader.readAgentCredentialById(agentId);
    if (!current || !current.baseUrl) return { ok: false, models: [], error: "no base URL configured" };
    return models.fetchModels({ baseUrl: current.baseUrl, token: current.token, agentId });
  });
}

module.exports = { registerCredentialIpc };
