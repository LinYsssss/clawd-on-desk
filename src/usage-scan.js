"use strict";

// Incremental scanner for Claude Code session logs. Reads
// ~/.claude/projects/*/*.jsonl (plus subagent and workflow-subagent
// transcripts), extracts per-message token usage, dedups by message id, and
// merges into a keyed record map. Mirrors cc-switch's session_usage.rs:
// mtime-guarded incremental reads + line-offset resume + keep-best dedup.
// Pure over injected fs / records / syncState so it is fully unit-testable.

const fsDefault = require("fs");
const os = require("os");
const path = require("path");
const { parseClaudeLine } = require("./usage-log-parser");

function claudeProjectsDir(homeDir) {
  return path.join(homeDir || os.homedir(), ".claude", "projects");
}

function safeReaddir(fs, dir) { try { return fs.readdirSync(dir); } catch { return []; } }
function safeStat(fs, p) { try { return fs.statSync(p); } catch { return null; } }

function pushJsonlChildren(fs, dir, out) {
  for (const name of safeReaddir(fs, dir)) {
    if (!name.endsWith(".jsonl")) continue;
    const p = path.join(dir, name);
    const st = safeStat(fs, p);
    if (st && st.isFile()) out.push(p);
  }
}

// projects/<proj>/*.jsonl, projects/<proj>/<session>/subagents/*.jsonl,
// projects/<proj>/<session>/subagents/workflows/wf_*/*.jsonl
function collectClaudeFiles(fs, projectsDir) {
  const out = [];
  for (const projName of safeReaddir(fs, projectsDir)) {
    const projPath = path.join(projectsDir, projName);
    const st = safeStat(fs, projPath);
    if (!st || !st.isDirectory()) continue;
    for (const child of safeReaddir(fs, projPath)) {
      const childPath = path.join(projPath, child);
      const cst = safeStat(fs, childPath);
      if (!cst) continue;
      if (cst.isFile()) { if (child.endsWith(".jsonl")) out.push(childPath); continue; }
      if (!cst.isDirectory()) continue;
      const subagents = path.join(childPath, "subagents");
      const sst = safeStat(fs, subagents);
      if (!sst || !sst.isDirectory()) continue;
      pushJsonlChildren(fs, subagents, out);
      const workflows = path.join(subagents, "workflows");
      const wst = safeStat(fs, workflows);
      if (wst && wst.isDirectory()) {
        for (const wf of safeReaddir(fs, workflows)) {
          const wfPath = path.join(workflows, wf);
          const wfst = safeStat(fs, wfPath);
          if (wfst && wfst.isDirectory()) pushJsonlChildren(fs, wfPath, out);
        }
      }
    }
  }
  return out;
}

function isoToEpoch(ts, fallback) {
  if (typeof ts === "string") {
    const ms = Date.parse(ts);
    if (Number.isFinite(ms)) return Math.floor(ms / 1000);
  }
  return fallback;
}

// Within a file, one message id can appear multiple times (a message_start
// snapshot then the final block). Prefer the entry with a stop_reason; else
// the larger output.
function betterParsed(a, b) {
  const aStop = a.stopReason != null, bStop = b.stopReason != null;
  if (aStop !== bStop) return aStop ? a : b;
  return a.output >= b.output ? a : b;
}

function scanClaudeFile(fs, filePath, prev) {
  const st = safeStat(fs, filePath);
  if (!st) return null;
  const mtime = st.mtimeMs || 0;
  if (prev && mtime <= prev.mtime) return { unchanged: true, mtime, offset: prev.offset, parsed: {} };
  let text;
  try { text = fs.readFileSync(filePath, "utf8"); } catch { return null; }
  const startOffset = prev ? prev.offset : 0;
  const parsed = {};
  let lineNo = 0;
  const parts = text.split(/\r?\n/);
  // A trailing newline yields a final "" element; dropping it keeps `offset`
  // equal to the real line count, so a line appended later isn't skipped.
  if (parts.length && parts[parts.length - 1] === "") parts.pop();
  for (const rawLine of parts) {
    lineNo += 1;
    if (lineNo <= startOffset) continue;
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    let obj;
    try { obj = JSON.parse(trimmed); } catch { continue; }
    const rec = parseClaudeLine(obj);
    if (!rec) continue;
    const existing = parsed[rec.messageId];
    parsed[rec.messageId] = existing ? betterParsed(existing, rec) : rec;
  }
  return { unchanged: false, mtime, offset: lineNo, parsed };
}

function totalTokens(r) { return r.input + r.output + r.cacheRead + r.cacheCreation; }

function scanClaudeUsage({ fs = fsDefault, homeDir = os.homedir(), records = {}, syncState = { files: {} }, now } = {}) {
  if (!syncState.files) syncState.files = {};
  const files = collectClaudeFiles(fs, claudeProjectsDir(homeDir));
  const nowEpoch = Number.isFinite(now) ? now : Math.floor(Date.now() / 1000);
  let imported = 0;
  for (const filePath of files) {
    const prev = syncState.files[filePath];
    const res = scanClaudeFile(fs, filePath, prev);
    if (!res) continue;
    if (!res.unchanged) {
      for (const rec of Object.values(res.parsed)) {
        const billable = rec.input > 0 || rec.output > 0 || rec.cacheRead > 0 || rec.cacheCreation > 0;
        if (!billable) continue;
        const requestId = `claude:${rec.messageId}`;
        const record = {
          ts: isoToEpoch(rec.ts, nowEpoch),
          agentId: "claude-code",
          model: rec.model,
          input: rec.input,
          output: rec.output,
          cacheRead: rec.cacheRead,
          cacheCreation: rec.cacheCreation,
          status: 200,
        };
        const existing = records[requestId];
        if (!existing || totalTokens(record) > totalTokens(existing)) {
          records[requestId] = record;
          imported += 1;
        }
      }
    }
    syncState.files[filePath] = { mtime: res.mtime, offset: res.offset };
  }
  return { records, syncState, imported };
}

module.exports = { scanClaudeUsage, collectClaudeFiles, scanClaudeFile, claudeProjectsDir };
