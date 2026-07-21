"use strict";

// Settings tab: Platform Tokens (read-only).
//
// Lists each supported platform's stored API token, masked by default. The
// renderer never holds a raw token at rest: readAll() returns masked rows, and
// the raw value is fetched on demand via reveal()/copy() (copy routes straight
// to the OS clipboard main-side). Mirrors the DOM-building style of
// settings-tab-about.js — no inline scripts (CSP), no innerHTML for values.

(function initSettingsTabCredentials(root) {
  let helpers = null;
  let ops = null;

  function t(key) {
    return helpers.t(key);
  }

  function buildRow(row) {
    const el = document.createElement("div");
    el.className = "about-info-row";

    const label = document.createElement("div");
    label.className = "about-info-label";
    label.textContent = row.agentName;
    if (row.baseUrl) {
      const base = document.createElement("div");
      base.className = "about-info-description";
      base.style.opacity = "0.7";
      base.style.fontSize = "12px";
      base.textContent = row.baseUrl;
      label.appendChild(base);
    }

    const value = document.createElement("div");
    value.className = "about-info-value";
    value.style.display = "flex";
    value.style.alignItems = "center";
    value.style.gap = "8px";

    const code = document.createElement("code");
    code.className = "credential-token";
    if (row.hasToken) {
      code.textContent = row.tokenMasked;
    } else {
      code.textContent = row.error ? t("credentialsErrorLabel") : t("credentialsNotFound");
      code.style.opacity = "0.6";
    }
    value.appendChild(code);

    if (row.hasToken) {
      let shown = false;
      const revealBtn = document.createElement("button");
      revealBtn.className = "about-check-update-btn";
      revealBtn.type = "button";
      revealBtn.textContent = t("credentialsReveal");
      revealBtn.addEventListener("click", () => {
        if (shown) {
          code.textContent = row.tokenMasked;
          revealBtn.textContent = t("credentialsReveal");
          shown = false;
          return;
        }
        if (!window.credentials || typeof window.credentials.reveal !== "function") return;
        revealBtn.disabled = true;
        window.credentials.reveal(row.agentId)
          .then((res) => {
            code.textContent = (res && res.token) ? res.token : row.tokenMasked;
            revealBtn.textContent = t("credentialsHide");
            shown = true;
          })
          .catch(() => {})
          .finally(() => { revealBtn.disabled = false; });
      });

      const copyBtn = document.createElement("button");
      copyBtn.className = "about-check-update-btn";
      copyBtn.type = "button";
      copyBtn.textContent = t("credentialsCopy");
      copyBtn.addEventListener("click", () => {
        if (!window.credentials || typeof window.credentials.copy !== "function") return;
        copyBtn.disabled = true;
        window.credentials.copy(row.agentId)
          .then((res) => {
            const ok = res && res.ok;
            copyBtn.textContent = t(ok ? "credentialsCopied" : "credentialsCopyFailed");
            if (ops && typeof ops.showToast === "function") {
              ops.showToast(t(ok ? "credentialsCopied" : "credentialsCopyFailed"), { ttl: 2000 });
            }
          })
          .catch(() => { copyBtn.textContent = t("credentialsCopyFailed"); })
          .finally(() => {
            setTimeout(() => { copyBtn.textContent = t("credentialsCopy"); }, 1500);
            copyBtn.disabled = false;
          });
      });

      value.appendChild(revealBtn);
      value.appendChild(copyBtn);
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

    window.credentials.readAll()
      .then((rows) => {
        section.innerHTML = "";
        for (const row of (Array.isArray(rows) ? rows : [])) {
          section.appendChild(buildRow(row));
        }
      })
      .catch(() => {});
  }

  function init(core) {
    helpers = core.helpers;
    ops = core.ops;
    core.tabs.credentials = { render };
  }

  root.ClawdSettingsTabCredentials = { init };
})(globalThis);
