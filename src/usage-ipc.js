"use strict";

// IPC for the usage dashboard: read the JSONL store and return aggregated stats.
const defaultStore = require("./usage-store");
const { aggregateUsage } = require("./usage-aggregate");

function registerUsageIpc({ ipcMain, store = defaultStore, aggregate = aggregateUsage }) {
  ipcMain.handle("usage:stats", () => aggregate(store.readUsage()));
}

module.exports = { registerUsageIpc };
