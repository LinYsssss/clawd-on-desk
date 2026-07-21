"use strict";
const fsDefault = require("fs");
const os = require("os");
const path = require("path");

const PROXY_DEFAULT_PORT = 23400;

function configPath(homeDir) { return path.join(homeDir || os.homedir(), ".clawd", "proxy-config.json"); }

function loadProxyConfig({ fs = fsDefault, homeDir = os.homedir() } = {}) {
  let parsed = null;
  try { parsed = JSON.parse(fs.readFileSync(configPath(homeDir), "utf8")); } catch { parsed = null; }
  const port = parsed && Number.isFinite(parsed.port) ? parsed.port : PROXY_DEFAULT_PORT;
  const agents = parsed && parsed.agents && typeof parsed.agents === "object" && !Array.isArray(parsed.agents) ? parsed.agents : {};
  return { port, agents };
}

function saveProxyConfig(config, { fs = fsDefault, homeDir = os.homedir() } = {}) {
  const p = configPath(homeDir);
  try { fs.mkdirSync(path.dirname(p), { recursive: true }); } catch {}
  const tmp = `${p}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ port: config.port, agents: config.agents || {} }, null, 2), "utf8");
  fs.renameSync(tmp, p);
}

module.exports = { loadProxyConfig, saveProxyConfig, PROXY_DEFAULT_PORT, configPath };
