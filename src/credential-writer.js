"use strict";

// Format-aware, surgical, atomic write-back for platform credentials. Only the
// specific known key is changed; every other key/line/comment is preserved.
// Atomic (temp+rename) with a one-time .clawd.bak backup. Refuses to create a
// missing config or to guess an unexpected TOML/YAML shape.

const fsDefault = require("fs");
const os = require("os");
const path = require("path");
const { modify, applyEdits, parse: parseJsoncRaw } = require("jsonc-parser");
const { getCredentialSources } = require("./credential-sources");

const FORMAT_OPTS = { formattingOptions: { insertSpaces: true, tabSize: 2 } };

function normalizeOpts(opts = {}) {
  return {
    fs: opts.fs || fsDefault,
    homeDir: opts.homeDir || os.homedir(),
    env: opts.env || process.env,
    platform: opts.platform || process.platform,
  };
}

function candidatePath(candidate, o) {
  if (typeof candidate.resolve === "function") {
    return candidate.resolve({ homeDir: o.homeDir, env: o.env, platform: o.platform });
  }
  return path.join(o.homeDir, ...candidate.segments);
}

// The candidate that owns a field. json-provider owns all three fields.
function candidateForField(source, field) {
  for (const c of source.candidates) {
    if (c.format === "json-provider") return c;
    if (field === "token" && Array.isArray(c.tokenKeys) && c.tokenKeys.length) return c;
    if (field === "baseUrl" && c.baseUrlKey) return c;
    if (field === "model" && c.modelKey) return c;
  }
  return null;
}

function fieldKey(candidate, field) {
  if (field === "token") return (candidate.tokenKeys || [])[0];
  if (field === "baseUrl") return candidate.baseUrlKey;
  if (field === "model") return candidate.modelKey;
  return null;
}

function setJsonPath(text, pathArr, value) {
  return applyEdits(text, modify(text, pathArr, value, FORMAT_OPTS));
}

function setDotenvKey(text, key, value) {
  const lines = text.split(/\r?\n/);
  const re = new RegExp(`^(\\s*(?:export\\s+)?)${key}(\\s*=)`);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (m) { lines[i] = `${m[1]}${key}=${value}`; return lines.join("\n"); }
  }
  // append if absent (dotenv is a flat KEY=VALUE store; adding a key is safe)
  lines.push(`${key}=${value}`);
  return lines.join("\n");
}

// Returns null (refuse) when the key line is absent — we will not guess which
// TOML table / YAML block a new scalar belongs to.
function setScalarLine(text, key, value, kind) {
  const re = kind === "toml"
    ? new RegExp(`^(\\s*${key}\\s*=\\s*).*$`, "m")
    : new RegExp(`^(${key}\\s*:\\s*).*$`, "m");
  if (!re.test(text)) return null;
  const replacement = kind === "toml" ? `$1"${value}"` : `$1${value}`;
  return text.replace(re, replacement);
}

function firstProviderName(text) {
  const obj = parseJsoncRaw(text) || {};
  const providers = obj && obj.provider && typeof obj.provider === "object" ? obj.provider : {};
  const keys = Object.keys(providers);
  return keys.length ? keys[0] : null;
}

function applyFieldWrite(candidate, text, field, value) {
  const format = candidate.format;
  const key = fieldKey(candidate, field);
  switch (format) {
    case "json-env": return key ? setJsonPath(text, ["env", key], value) : null;
    case "json-flat": return key ? setJsonPath(text, [key], value) : null;
    case "dotenv": return key ? setDotenvKey(text, key, value) : null;
    case "toml-scalar": return key ? setScalarLine(text, key, value, "toml") : null;
    case "yaml-scalar": return key ? setScalarLine(text, key, value, "yaml") : null;
    case "json-provider": {
      const name = firstProviderName(text);
      if (!name) return null;
      if (field === "model") return setJsonPath(text, ["provider", name, "model"], value);
      const opt = field === "token" ? "apiKey" : "baseURL";
      return setJsonPath(text, ["provider", name, "options", opt], value);
    }
    default: return null;
  }
}

function readForEdit(o, filePath) {
  let text;
  try { text = o.fs.readFileSync(filePath, "utf8"); }
  catch { return null; }
  if (typeof text === "string" && text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  return text;
}

function writeAgentCredential(agentId, changes = {}, opts = {}) {
  const o = normalizeOpts(opts);
  const source = getCredentialSources().find((s) => s.agentId === agentId);
  if (!source) return { ok: false, written: [], error: "unknown agent" };

  const fields = ["token", "baseUrl", "model"].filter(
    (f) => typeof changes[f] === "string" && changes[f].trim() !== ""
  );
  if (!fields.length) return { ok: true, written: [] };

  // Accumulate edits per file so multiple fields to the same file compound.
  const byPath = new Map(); // path -> { text }
  for (const field of fields) {
    const candidate = candidateForField(source, field);
    if (!candidate) return { ok: false, written: [], error: `no source for ${field}` };
    const filePath = candidatePath(candidate, o);
    if (!byPath.has(filePath)) {
      const text = readForEdit(o, filePath);
      if (text === null) return { ok: false, written: [], error: `no config to edit: ${filePath}` };
      byPath.set(filePath, { text });
    }
    const entry = byPath.get(filePath);
    const next = applyFieldWrite(candidate, entry.text, field, changes[field].trim());
    if (next === null) return { ok: false, written: [], error: `cannot write ${field} (${candidate.format}) to ${filePath}` };
    entry.text = next;
  }

  const written = [];
  for (const [filePath, entry] of byPath) {
    try {
      const bak = `${filePath}.clawd.bak`;
      if (!o.fs.existsSync(bak)) o.fs.copyFileSync(filePath, bak);
      const tmp = `${filePath}.tmp`;
      o.fs.writeFileSync(tmp, entry.text, "utf8");
      o.fs.renameSync(tmp, filePath);
      written.push(filePath);
    } catch (err) {
      return { ok: false, written, error: err && err.message ? err.message : "write failed" };
    }
  }
  return { ok: true, written };
}

module.exports = { writeAgentCredential };
