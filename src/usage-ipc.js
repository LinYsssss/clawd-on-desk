"use strict";

// IPC for the usage dashboard. `usage:stats` runs an incremental scan of the
// session logs (cheap after the first pass — unchanged files are skipped),
// merges new usage into the keyed record store, and returns aggregated totals.
// No proxy: usage comes straight from the CLIs' own session logs.

const os = require("os");
const records = require("./usage-records");
const { scanClaudeUsage } = require("./usage-scan");
const { aggregateUsage } = require("./usage-aggregate");

const EMPTY = { requests: 0, input: 0, output: 0, cacheRead: 0, cacheCreation: 0, totalTokens: 0, cost: 0, cacheHitRate: 0 };

function syncAndAggregate({ fs, homeDir = os.homedir() } = {}) {
  const opts = fs ? { fs, homeDir } : { homeDir };
  const recMap = records.loadRecords(opts);
  const syncState = records.loadSyncState(opts);
  const result = scanClaudeUsage({ ...opts, records: recMap, syncState });
  if (result.imported > 0) records.saveRecords(result.records, opts);
  records.saveSyncState(result.syncState, opts);
  return aggregateUsage(Object.values(result.records));
}

function registerUsageIpc({ ipcMain, sync = syncAndAggregate }) {
  ipcMain.handle("usage:stats", () => {
    try { return sync(); } catch { return { ...EMPTY }; }
  });
}

module.exports = { registerUsageIpc, syncAndAggregate };
