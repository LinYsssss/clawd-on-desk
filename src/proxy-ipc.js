"use strict";

// IPC for the proxy controller: status + enable/disable per platform.
function registerProxyIpc({ ipcMain, controller }) {
  ipcMain.handle("proxy:status", () => controller.getStatus());
  ipcMain.handle("proxy:enable", (_e, agentId) => {
    if (typeof agentId !== "string") return { ok: false, error: "bad agentId" };
    return controller.enableProxy(agentId);
  });
  ipcMain.handle("proxy:disable", (_e, agentId) => {
    if (typeof agentId !== "string") return { ok: false, error: "bad agentId" };
    return controller.disableProxy(agentId);
  });
}

module.exports = { registerProxyIpc };
