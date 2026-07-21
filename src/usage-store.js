"use strict";
const fsDefault = require("fs");
const os = require("os");
const path = require("path");

function usageLogPath(homeDir) { return path.join(homeDir || os.homedir(), ".clawd", "usage-log.jsonl"); }

function appendUsage(record, { fs = fsDefault, homeDir = os.homedir() } = {}) {
  const p = usageLogPath(homeDir);
  try { fs.mkdirSync(path.dirname(p), { recursive: true }); } catch {}
  fs.appendFileSync(p, `${JSON.stringify(record)}\n`, "utf8");
}

function readUsage({ fs = fsDefault, homeDir = os.homedir() } = {}) {
  let text;
  try { text = fs.readFileSync(usageLogPath(homeDir), "utf8"); } catch { return []; }
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try { out.push(JSON.parse(trimmed)); } catch {}
  }
  return out;
}

module.exports = { appendUsage, readUsage, usageLogPath };
