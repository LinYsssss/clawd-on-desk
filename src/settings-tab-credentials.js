"use strict";

// Settings tab: Platform Tokens & Usage.
//   - Top: usage statistics read from each CLI's session logs (summary tiles +
//     per-platform and per-model breakdowns). No proxy.
//   - Below: read-only token display per platform (masked, with Reveal/Copy).
// Editing/write-back was removed. The renderer never holds a raw token at rest
// (reveal fetches on demand).

(function initSettingsTabCredentials(root) {
  let helpers = null;
  let ops = null;

  function t(key) { return helpers.t(key); }

  const AGENT_NAMES = {
    "claude-code": "Claude Code", "codex": "Codex", "gemini-cli": "Gemini",
    "qwen-code": "Qwen", "openclaw": "OpenClaw", "opencode": "opencode", "hermes": "Hermes",
  };
  const num = (x) => Number(x || 0).toLocaleString();
  const usd = (x) => "$" + Number(x || 0).toFixed(2);

  // ── Usage statistics ──────────────────────────────────────────────
  function statTile(label, value) {
    const tile = document.createElement("div");
    tile.className = "about-info-row";
    const l = document.createElement("div"); l.className = "about-info-label"; l.textContent = label;
    const v = document.createElement("div"); v.className = "about-info-value"; v.textContent = value;
    tile.appendChild(l); tile.appendChild(v);
    return tile;
  }

  function breakdownRow(name, detail) {
    const row = document.createElement("div");
    row.className = "about-info-row";
    const l = document.createElement("div");
    l.className = "about-info-label";
    l.textContent = name;
    const v = document.createElement("div");
    v.className = "about-info-value";
    v.style.opacity = "0.85";
    v.style.fontSize = "12px";
    v.textContent = detail;
    row.appendChild(l); row.appendChild(v);
    return row;
  }

  function renderUsageStats(parent) {
    if (!window.usage || typeof window.usage.stats !== "function") return;
    const sec = document.createElement("section");
    sec.className = "section";
    const h = document.createElement("h3");
    h.textContent = t("usageTitle");
    sec.appendChild(h);
    parent.appendChild(sec);
    window.usage.stats().then((s) => {
      if (!s) return;
      sec.appendChild(statTile(t("usageRealTokens"), num(s.totalTokens)));
      sec.appendChild(statTile(t("usageRequests"), num(s.requests)));
      sec.appendChild(statTile(t("usageCost"), "$" + Number(s.cost || 0).toFixed(4)));
      sec.appendChild(statTile(t("usageInput"), num(s.input)));
      sec.appendChild(statTile(t("usageOutput"), num(s.output)));
      sec.appendChild(statTile(t("usageCacheCreate"), num(s.cacheCreation)));
      sec.appendChild(statTile(t("usageCacheHit"), num(s.cacheRead)));
      sec.appendChild(statTile(t("usageCacheRate"), (Number(s.cacheHitRate || 0) * 100).toFixed(1) + "%"));

      if (Array.isArray(s.byAgent) && s.byAgent.length) {
        const ah = document.createElement("h3");
        ah.textContent = t("usageByAgent");
        sec.appendChild(ah);
        for (const g of s.byAgent) {
          const name = AGENT_NAMES[g.key] || g.key;
          sec.appendChild(breakdownRow(name, `${num(g.requests)} · ${num(g.totalTokens)} · ${usd(g.cost)}`));
        }
      }

      if (Array.isArray(s.byModel) && s.byModel.length) {
        const mh = document.createElement("h3");
        mh.textContent = t("usageByModel");
        sec.appendChild(mh);
        for (const g of s.byModel.slice(0, 15)) {
          sec.appendChild(breakdownRow(g.key, `${num(g.requests)} · ${num(g.totalTokens)} · ${usd(g.cost)}`));
        }
      }
    }).catch(() => {});
  }

  // ── Read-only token display ───────────────────────────────────────
  function refresh(list) {
    if (!window.credentials || typeof window.credentials.readAll !== "function") return;
    window.credentials.readAll().then((rows) => {
      list.innerHTML = "";
      for (const row of (Array.isArray(rows) ? rows : [])) list.appendChild(buildReadRow(row));
    }).catch(() => {});
  }

  function buildReadRow(row) {
    const el = document.createElement("div");
    el.className = "about-info-row";
    const label = document.createElement("div");
    label.className = "about-info-label";
    label.textContent = row.agentName;
    const meta = document.createElement("div");
    meta.className = "about-info-description";
    meta.style.opacity = "0.7";
    meta.style.fontSize = "12px";
    meta.textContent = [row.baseUrl || "-", row.model || ""].filter(Boolean).join("  ·  ");
    label.appendChild(meta);

    const value = document.createElement("div");
    value.className = "about-info-value";
    value.style.display = "flex";
    value.style.alignItems = "center";
    value.style.gap = "8px";
    const code = document.createElement("code");
    code.className = "credential-token";
    code.textContent = row.hasToken ? row.tokenMasked : (row.error ? t("credentialsErrorLabel") : t("credentialsNotFound"));
    if (!row.hasToken) code.style.opacity = "0.6";
    value.appendChild(code);

    if (row.hasToken) {
      let shown = false;
      const reveal = document.createElement("button");
      reveal.className = "about-check-update-btn";
      reveal.type = "button";
      reveal.textContent = t("credentialsReveal");
      reveal.addEventListener("click", () => {
        if (shown) {
          code.textContent = row.tokenMasked;
          reveal.textContent = t("credentialsReveal");
          shown = false;
          return;
        }
        if (!window.credentials || typeof window.credentials.reveal !== "function") return;
        reveal.disabled = true;
        window.credentials.reveal(row.agentId)
          .then((res) => {
            code.textContent = (res && res.token) ? res.token : row.tokenMasked;
            reveal.textContent = t("credentialsHide");
            shown = true;
          })
          .catch(() => {})
          .finally(() => { reveal.disabled = false; });
      });

      const copy = document.createElement("button");
      copy.className = "about-check-update-btn";
      copy.type = "button";
      copy.textContent = t("credentialsCopy");
      copy.addEventListener("click", () => {
        if (!window.credentials || typeof window.credentials.copy !== "function") return;
        copy.disabled = true;
        window.credentials.copy(row.agentId)
          .then((res) => {
            copy.textContent = t(res && res.ok ? "credentialsCopied" : "credentialsCopyFailed");
          })
          .catch(() => { copy.textContent = t("credentialsCopyFailed"); })
          .finally(() => {
            setTimeout(() => { copy.textContent = t("credentialsCopy"); }, 1500);
            copy.disabled = false;
          });
      });

      value.appendChild(reveal);
      value.appendChild(copy);
    }

    el.appendChild(label);
    el.appendChild(value);
    return el;
  }

  function render(parent) {
    const title = document.createElement("h2");
    title.className = "about-title";
    title.textContent = t("credentialsTitle");
    parent.appendChild(title);
    const hint = document.createElement("p");
    hint.className = "about-tagline";
    hint.textContent = t("credentialsHint");
    parent.appendChild(hint);

    renderUsageStats(parent);

    const section = document.createElement("section");
    section.className = "section";
    parent.appendChild(section);
    if (!window.credentials || typeof window.credentials.readAll !== "function") {
      const empty = document.createElement("div");
      empty.className = "about-info-value";
      empty.textContent = t("credentialsNotFound");
      section.appendChild(empty);
      return;
    }
    refresh(section);
  }

  function init(core) {
    helpers = core.helpers;
    ops = core.ops;
    core.tabs.credentials = { render };
  }

  root.ClawdSettingsTabCredentials = { init };
})(globalThis);
