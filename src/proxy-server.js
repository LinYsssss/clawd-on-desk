"use strict";
const httpDefault = require("http");
const httpsDefault = require("https");
const { URL } = require("url");

// Local pass-through proxy: a platform's base_url points at
// http://127.0.0.1:<port>/<agentId>; requests are forwarded to that agent's
// real upstream (captured at enable time) and the response is piped back
// untouched (SSE/chunked stream through). SP1 does NOT parse or log bodies or
// headers — tokens flow through in headers.

function parseProxyPath(url) {
  const u = typeof url === "string" ? url : "/";
  const withoutLead = u.replace(/^\/+/, "");
  if (!withoutLead) return { agentId: null, rest: "/" };
  const slash = withoutLead.indexOf("/");
  if (slash === -1) return { agentId: withoutLead, rest: "/" };
  return { agentId: withoutLead.slice(0, slash), rest: withoutLead.slice(slash) };
}

function buildUpstreamUrl(upstream, rest) {
  const base = String(upstream || "").replace(/\/+$/, "");
  const suffix = rest && rest !== "/" ? (rest.startsWith("/") ? rest : `/${rest}`) : "";
  return `${base}${suffix}`;
}

function createProxyServer({ resolveUpstream, onComplete, httpImpl = httpDefault, httpsImpl = httpsDefault } = {}) {
  return httpImpl.createServer((req, res) => {
    const { agentId, rest } = parseProxyPath(req.url);
    const upstream = agentId ? resolveUpstream(agentId) : null;
    if (!upstream) {
      res.writeHead(502, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "clawd-proxy: no upstream for this route" }));
      return;
    }
    let target;
    try { target = new URL(buildUpstreamUrl(upstream, rest)); }
    catch { res.writeHead(502); res.end(); return; }
    const agent = target.protocol === "http:" ? httpImpl : httpsImpl;
    const headers = { ...req.headers, host: target.host };
    const upReq = agent.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port,
        path: target.pathname + target.search,
        method: req.method,
        headers,
      },
      (upRes) => {
        res.writeHead(upRes.statusCode || 502, upRes.headers);
        if (!onComplete) { upRes.pipe(res); return; }
        // Tee: raw bytes still stream to the client; keep a bounded decoded tail
        // for usage parsing (usage lives at/near the end of SSE streams).
        const CAP = 512 * 1024;
        let tail = "";
        upRes.on("data", (c) => { res.write(c); tail = (tail + c.toString("utf8")).slice(-CAP); });
        upRes.on("end", () => {
          res.end();
          try { onComplete({ agentId, statusCode: upRes.statusCode || 0, contentType: upRes.headers["content-type"] || "", bodyText: tail }); } catch {}
        });
        upRes.on("error", () => { try { res.end(); } catch {} });
      }
    );
    upReq.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(upReq);
  });
}

module.exports = { parseProxyPath, buildUpstreamUrl, createProxyServer };
