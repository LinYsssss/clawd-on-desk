# SDD Progress — Multi-Platform Token Reader

Plan: docs/superpowers/plans/2026-07-20-multi-platform-token-reader.md
Branch: feat/multi-platform-token-reader
Base commit: 4fe0cf69d3e402c2430124f5a65c38d60465d06e

## Tasks
- Task 1: credential-sources.js — complete (commit 87c1f3a, tests 4/4)
- Task 2: credential-parsers.js — complete (commit 703273b, tests 8/8)
- Task 3: credential-reader.js — complete (commit 0b9afcd, tests 8/8; deviation: wrapped jsonc-parser to throw on malformed input)
- Task 4: credential-ipc.js + main.js — complete (commit 5a63cd5, tests 3/3)
- Task 5: Settings UI panel — complete (commit 3bb8780; i18n 8/8, settings-renderer browser-env 161/161; npm start manual QA pending real electron install)

## Minor findings (for final review triage)
Final whole-branch review (opus) — security constraints all hold (read-only, no
token leak on read-all, no XSS, no logging). Findings addressed in commit 3f0a451:
- MEDIUM: UTF-8 BOM broke JSON configs (Windows PowerShell Out-File) — fixed via charCodeAt strip in readText
- LOW: dotenv inline comments captured into token — fixed (strip unquoted ` #`)
- LOW: short-token mask disclosed length — fixed (fixed-width mask)
- LOW/by-design: first-match-wins for multi-provider TOML/opencode — left as documented limitation

## Status: COMPLETE
All 5 tasks done + review fixes. 25/25 credential tests pass.
Pending: `npm start` manual QA (needs a full `npm install` with electron binary — this env used --ignore-scripts).

## Phase 1 (Platform Provider Editor) — COMPLETE
Plan: docs/superpowers/plans/2026-07-20-platform-provider-editor.md
- P1-Task1: read model field — complete (a4534f5)
- P1-Task2: credential-writer.js (atomic write-back) — complete (925c926)
- P1-Task3: credential-models.js (fetch models) — complete (938f5d9)
- P1-Task4: save-config/fetch-models IPC + preload — complete (3ad95a5)
- P1-Task5: editable Tokens tab + i18n — complete (f0fe357)
44/44 credential tests pass; i18n 8/8; renderer browser-env 161/161. Dev build relaunched OK.
Manual GUI QA (Edit→Fetch models→Save writing real config) left to the user.

## Phase 2 (Usage stats + cost, cc-switch-style local proxy) — IN PROGRESS
Decomposed into 4 sub-projects. User chose "full gateway".
Reference: cc-switch src-tauri/src/proxy (forwarder.rs ~4769 lines; usage/{parser,logger,calculator}.rs;
proxy_request_logs SQLite table; providers/models/{anthropic,openai}.rs pricing).

### SP1 Proxy Core — COMPLETE
Spec: docs/superpowers/specs/2026-07-20-phase2-sp1-proxy-core-design.md
Plan: docs/superpowers/plans/2026-07-20-phase2-sp1-proxy-core.md
- SP1-T1 proxy-config.js — d63f3f1 (3/3)
- SP1-T2 proxy-server.js (pass-through forward+pipe) — 0f1ec29 (4/4)
- SP1-T3 proxy-controller.js (enable/disable/startIfNeeded) — 97f40bf (4/4)
- SP1-T4 proxy IPC+preload+main (127.0.0.1 listen w/ port fallback) — e8b7dbb (2/2)
- SP1-T5 proxy toggle in Tokens tab + i18n — 2901c64
Full new-module suite 57/57. Storage decision: JSONL (no sqlite dep). Formats: OpenAI/Anthropic/Gemini.

### SP2 usage parse+store — COMPLETE
Plan: docs/superpowers/plans/2026-07-20-phase2-sp2-usage-parse-store.md
- SP2-T1 usage-parser.js (Anthropic/OpenAI/Gemini, SSE+JSON) — 42cbc48 (6/6)
- SP2-T2 usage-store.js (JSONL ~/.clawd/usage-log.jsonl) — 0153c3a (2/2)
- SP2-T3 proxy tee (512KiB tail) → parse+store, wired in main — f29b4f2 (9/9)
66/66 new-module tests. Proxy-enabled requests now log token usage per request.

### SP3 pricing+cost / SP4 dashboard — COMPLETE
- SP3 usage-pricing.js (per-model price table + costOf) — c866b1f (3/3)
- SP4-T1 usage-aggregate.js + usage-ipc.js (usage:stats) + preload/main — 6669c86 (aggregate 2/2, ipc 1/1)
- SP4-T2 usage stats panel in Tokens tab + i18n — 15353fd

## PIVOT (user feedback): cc-switch does NOT use a proxy — it reads session logs.
Confirmed from cc-switch-main/src-tauri/src/services/session_usage*.rs: usage stats come from reading
each CLI's own session logs, not the proxy (proxy is a separate optional path). Rebuilt accordingly:
- usage-pricing.js: swapped in cc-switch's real seed_model_pricing values + prefix match — 5eaad4b
- usage-log-parser.js: Claude assistant-line parser — de7c563
- usage-records.js (keyed store + sync state) + usage-scan.js (incremental Claude scan) — 5dd71c8
- usage-ipc.js: usage:stats runs scan→merge→aggregate; main boot-warms; REMOVED the proxy
  (proxy-*.js, response usage-parser/usage-store, toggle, preload) — b553395
- usage-scan.js +Codex (cumulative token_count delta, model normalize) — 6cf7410
Verified on REAL logs: Claude+Codex = 1.39B tokens, 12,942 requests, $1,189, 91.8% cache hit.
67/67 usage/credential tests. Panel live in dev build.
Known edge: Codex fork/subagent history-replay not handled (may slightly over-count fork sessions).
Not yet done: Gemini (~/.gemini/tmp/*/chats) and opencode (~/.local/share/opencode/opencode.db).
