"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { parseProxyPath, buildUpstreamUrl, createProxyServer } = require("../src/proxy-server");
const { EventEmitter } = require("events");

test("parseProxyPath splits agentId and rest", () => {
  assert.deepStrictEqual(parseProxyPath("/codex/v1/chat"), { agentId: "codex", rest: "/v1/chat" });
  assert.deepStrictEqual(parseProxyPath("/claude-code/v1/messages?x=1"), { agentId: "claude-code", rest: "/v1/messages?x=1" });
  assert.deepStrictEqual(parseProxyPath("/codex"), { agentId: "codex", rest: "/" });
  assert.deepStrictEqual(parseProxyPath("/"), { agentId: null, rest: "/" });
});

test("buildUpstreamUrl joins upstream and rest without double slashes", () => {
  assert.strictEqual(buildUpstreamUrl("https://u/v1", "/chat"), "https://u/v1/chat");
  assert.strictEqual(buildUpstreamUrl("https://u/v1/", "/chat"), "https://u/v1/chat");
  assert.strictEqual(buildUpstreamUrl("https://u", "/v1/x?y=1"), "https://u/v1/x?y=1");
});

test("forwards to upstream and pipes response", () => {
  const calls = [];
  const fakeHttps = {
    request(opts, cb) {
      calls.push(opts);
      const upRes = new EventEmitter();
      upRes.statusCode = 200; upRes.headers = { "content-type": "text/event-stream" };
      upRes.pipe = (dest) => { dest.end("data: ok\n\n"); };
      const req = new EventEmitter();
      req.pipe = () => {}; req.end = () => {};
      setImmediate(() => cb(upRes));
      return req;
    },
  };
  const fakeHttp = { createServer: (h) => ({ _handler: h }) };
  const server = createProxyServer({ resolveUpstream: () => "https://up/v1", httpImpl: fakeHttp, httpsImpl: fakeHttps });
  let ended = null;
  const res = { writeHead() {}, end(b) { ended = b; }, headersSent: false };
  const req = new EventEmitter(); req.url = "/codex/chat"; req.method = "POST"; req.headers = { host: "x" }; req.pipe = () => {};
  server._handler(req, res);
  return new Promise((r) => setImmediate(() => {
    assert.strictEqual(calls[0].hostname, "up");
    assert.strictEqual(calls[0].path, "/v1/chat");
    assert.strictEqual(ended, "data: ok\n\n");
    r();
  }));
});

test("unknown agent returns 502", () => {
  const fakeHttp = { createServer: (h) => ({ _handler: h }) };
  const server = createProxyServer({ resolveUpstream: () => null, httpImpl: fakeHttp });
  let code = null;
  const res = { writeHead(c) { code = c; }, end() {}, headersSent: false };
  const req = new EventEmitter(); req.url = "/nope/x"; req.headers = {}; req.pipe = () => {};
  server._handler(req, res);
  assert.strictEqual(code, 502);
});

test("tees response body to onComplete while still streaming to client", () => {
  const chunks = ["data: {\"a\":1}\n", "data: {\"usage\":{\"prompt_tokens\":5}}\n"];
  const fakeHttps = {
    request(opts, cb) {
      const upRes = new EventEmitter();
      upRes.statusCode = 200; upRes.headers = { "content-type": "text/event-stream" };
      const req = new EventEmitter(); req.pipe = () => {}; req.end = () => {};
      setImmediate(() => { cb(upRes); for (const c of chunks) upRes.emit("data", Buffer.from(c)); upRes.emit("end"); });
      return req;
    },
  };
  const fakeHttp = { createServer: (h) => ({ _handler: h }) };
  let seen = null; const written = [];
  const server = createProxyServer({
    resolveUpstream: () => "https://up/v1", httpImpl: fakeHttp, httpsImpl: fakeHttps,
    onComplete: (info) => { seen = info; },
  });
  const res = { writeHead() {}, write(c) { written.push(c.toString()); }, end() {}, headersSent: false };
  const req = new EventEmitter(); req.url = "/codex/chat"; req.method = "POST"; req.headers = {}; req.pipe = () => {};
  server._handler(req, res);
  return new Promise((r) => setImmediate(() => setImmediate(() => {
    assert.strictEqual(written.join(""), chunks.join(""));
    assert.strictEqual(seen.agentId, "codex");
    assert.ok(seen.bodyText.includes("prompt_tokens"));
    r();
  })));
});
