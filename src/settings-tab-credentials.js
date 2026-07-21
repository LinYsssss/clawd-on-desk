"use strict";

// Settings tab: Platform Tokens — read + edit. Read rows are masked; editing
// writes token/baseUrl/model back to the real config via IPC. The renderer
// never holds a raw token at rest (reveal/edit fetch on demand).

(function initSettingsTabCredentials(root) {
  let helpers = null;
  let ops = null;

  function t(key) { return helpers.t(key); }

  function refresh(list) {
    if (!window.credentials || typeof window.credentials.readAll !== "function") return;
    window.credentials.readAll().then((rows) => {
      list.innerHTML = "";
      for (const row of (Array.isArray(rows) ? rows : [])) list.appendChild(buildRow(row, list));
    }).catch(() => {});
  }

  function buildReadRow(row, list) {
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
    code.textContent = row.hasToken ? row.tokenMasked : (row.error ? t("credentialsErrorLabel") : t("credentialsNotFound"));
    if (!row.hasToken) code.style.opacity = "0.6";
    value.appendChild(code);

    const edit = document.createElement("button");
    edit.className = "about-check-update-btn";
    edit.type = "button";
    edit.textContent = t("credentialsEdit");
    edit.addEventListener("click", () => { el.replaceWith(buildEditRow(row, list)); });
    value.appendChild(edit);

    if (window.proxy && typeof window.proxy.status === "function") {
      const proxyBtn = document.createElement("button");
      proxyBtn.className = "about-check-update-btn";
      proxyBtn.type = "button";
      proxyBtn.textContent = t("credentialsProxy");
      proxyBtn.title = t("credentialsProxyHint");
      window.proxy.status().then((st) => {
        const on = st && st.agents && st.agents[row.agentId] && st.agents[row.agentId].enabled;
        if (on) proxyBtn.textContent = t("credentialsProxyOn");
        proxyBtn.dataset.on = on ? "1" : "0";
      }).catch(() => {});
      proxyBtn.addEventListener("click", () => {
        const turningOn = proxyBtn.dataset.on !== "1";
        proxyBtn.disabled = true;
        const p = turningOn ? window.proxy.enable(row.agentId) : window.proxy.disable(row.agentId);
        p.then((res) => {
          ops.showToast(t(res && res.ok ? "credentialsSaved" : "credentialsSaveFailed"), { ttl: 2000 });
          if (res && res.ok) refresh(list);
        }).catch(() => {}).finally(() => { proxyBtn.disabled = false; });
      });
      value.appendChild(proxyBtn);
    }

    el.appendChild(label);
    el.appendChild(value);
    return el;
  }

  function buildEditRow(row, list) {
    const el = document.createElement("div");
    el.className = "about-info-row";
    el.style.flexDirection = "column";
    el.style.alignItems = "stretch";
    el.style.gap = "6px";

    const title = document.createElement("div");
    title.className = "about-info-label";
    title.textContent = row.agentName;
    el.appendChild(title);

    const baseInput = document.createElement("input");
    baseInput.type = "text";
    baseInput.placeholder = t("credentialsBaseUrl");
    baseInput.value = row.baseUrl || "";
    el.appendChild(baseInput);

    const tokenInput = document.createElement("input");
    tokenInput.type = "text";
    tokenInput.placeholder = t("credentialsTokenKeepHint");
    el.appendChild(tokenInput);

    const modelWrap = document.createElement("div");
    modelWrap.style.display = "flex";
    modelWrap.style.gap = "6px";
    const modelSelect = document.createElement("select");
    const optCurrent = document.createElement("option");
    optCurrent.value = row.model || "";
    optCurrent.textContent = row.model || t("credentialsModel");
    modelSelect.appendChild(optCurrent);
    const optManual = document.createElement("option");
    optManual.value = "__manual__";
    optManual.textContent = t("credentialsManualModel");
    modelSelect.appendChild(optManual);
    const modelManual = document.createElement("input");
    modelManual.type = "text";
    modelManual.placeholder = t("credentialsModel");
    modelManual.style.display = "none";
    modelSelect.addEventListener("change", () => {
      modelManual.style.display = modelSelect.value === "__manual__" ? "" : "none";
    });
    const fetchBtn = document.createElement("button");
    fetchBtn.className = "about-check-update-btn";
    fetchBtn.type = "button";
    fetchBtn.textContent = t("credentialsFetchModels");
    fetchBtn.addEventListener("click", () => {
      fetchBtn.disabled = true;
      window.credentials.fetchModels(row.agentId).then((res) => {
        if (res && res.ok && res.models.length) {
          const keep = modelSelect.value;
          modelSelect.innerHTML = "";
          for (const m of res.models) {
            const o = document.createElement("option");
            o.value = m; o.textContent = m;
            modelSelect.appendChild(o);
          }
          modelSelect.appendChild(optManual);
          if (res.models.includes(keep)) modelSelect.value = keep;
        } else {
          ops.showToast(t("credentialsSaveFailed"), { ttl: 2000 });
        }
      }).catch(() => {}).finally(() => { fetchBtn.disabled = false; });
    });
    modelWrap.appendChild(modelSelect);
    modelWrap.appendChild(modelManual);
    modelWrap.appendChild(fetchBtn);
    el.appendChild(modelWrap);

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "8px";
    const save = document.createElement("button");
    save.className = "about-check-update-btn";
    save.type = "button";
    save.textContent = t("credentialsSave");
    save.addEventListener("click", () => {
      if (typeof window.confirm === "function" && !window.confirm(t("credentialsSaveConfirm"))) return;
      const model = modelSelect.value === "__manual__" ? modelManual.value.trim() : modelSelect.value;
      const payload = { agentId: row.agentId };
      if (baseInput.value.trim()) payload.baseUrl = baseInput.value.trim();
      if (tokenInput.value.trim()) payload.token = tokenInput.value.trim();
      if (model) payload.model = model;
      save.disabled = true;
      window.credentials.saveConfig(payload).then((res) => {
        ops.showToast(t(res && res.ok ? "credentialsSaved" : "credentialsSaveFailed"), { ttl: 2500 });
        if (res && res.ok) refresh(list);
      }).catch(() => {
        ops.showToast(t("credentialsSaveFailed"), { ttl: 2500 });
      }).finally(() => { save.disabled = false; });
    });
    const cancel = document.createElement("button");
    cancel.className = "about-check-update-btn";
    cancel.type = "button";
    cancel.textContent = t("credentialsCancel");
    cancel.addEventListener("click", () => { el.replaceWith(buildReadRow(row, list)); });
    actions.appendChild(save);
    actions.appendChild(cancel);
    el.appendChild(actions);
    return el;
  }

  function buildRow(row, list) { return buildReadRow(row, list); }

  function statTile(label, value) {
    const tile = document.createElement("div");
    tile.className = "about-info-row";
    const l = document.createElement("div"); l.className = "about-info-label"; l.textContent = label;
    const v = document.createElement("div"); v.className = "about-info-value"; v.textContent = value;
    tile.appendChild(l); tile.appendChild(v);
    return tile;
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
      const n = (x) => Number(x || 0).toLocaleString();
      sec.appendChild(statTile(t("usageRealTokens"), n(s.totalTokens)));
      sec.appendChild(statTile(t("usageRequests"), n(s.requests)));
      sec.appendChild(statTile(t("usageCost"), "$" + Number(s.cost || 0).toFixed(4)));
      sec.appendChild(statTile(t("usageInput"), n(s.input)));
      sec.appendChild(statTile(t("usageOutput"), n(s.output)));
      sec.appendChild(statTile(t("usageCacheCreate"), n(s.cacheCreation)));
      sec.appendChild(statTile(t("usageCacheHit"), n(s.cacheRead)));
      sec.appendChild(statTile(t("usageCacheRate"), (Number(s.cacheHitRate || 0) * 100).toFixed(1) + "%"));
    }).catch(() => {});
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
