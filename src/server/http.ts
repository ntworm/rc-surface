// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0
import * as http from "node:http";
import * as fs from "node:fs/promises";
import * as fsSync from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { actualPort, actualHttpsPort, actualCaPort, serverInstance, useHttps } from "./state.js";
import { commands } from "../live/mappings.js";
import { authenticateRequest, checkSameOrigin, classifyRequestToken, getAdminToken, getControllerToken, sanitizeRequestUrl, buildSessionCookie } from "./session-auth.js";
import { getQueryParam, stripQueryParam } from "../util/url.js";
import { getPublicCommandsMetadata } from "./command-dispatch.js";
import { lastUpgradeRejection, getRateLimitDiagnostics } from "./ws.js";
import { getPublishedLan } from "./lan-runtime.js";
import { buildServerAccessUrls } from "./access-urls.js";
import { getLocalCaFingerprint } from "./cert.js";

export const MIME_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};

// The phone page is one and a half megabytes of text in some sixty files, and
// it is fetched whole on every opening. Over the Wi-Fi of a stage that is the
// wait before the first touch, so text travels compressed: about a quarter of
// the bytes. Each file is compressed once and kept until it changes on disk.
const COMPRESSIBLE_EXTENSIONS: ReadonlySet<string> = new Set([".html", ".js", ".mjs", ".css", ".json", ".svg", ".webmanifest", ".map"]);
const MIN_COMPRESSIBLE_BYTES = 1024;
const MAX_COMPRESSED_FILES = 256;
const compressedFiles = new Map<string, { mtimeMs: number; size: number; body: Buffer }>();

function acceptsGzip(req: http.IncomingMessage): boolean {
  const header = req.headers["accept-encoding"];
  const value = Array.isArray(header) ? header.join(",") : header ?? "";
  return /(?:^|,)\s*gzip\s*(?:;\s*q=(?!0(?:\.0*)?\s*(?:,|$))[^,]*)?(?:,|$)/i.test(value);
}

/** The gzip of one static file, or null when it cannot be made: the caller then sends the file as it is. */
async function gzipOf(filePath: string, data: Buffer, stat: { mtimeMs: number; size: number }): Promise<Buffer | null> {
  const kept = compressedFiles.get(filePath);
  if (kept && kept.mtimeMs === stat.mtimeMs && kept.size === stat.size) return kept.body;
  try {
    const body = await new Promise<Buffer>((resolve, reject) => {
      zlib.gzip(data, (err, out) => { if (err) reject(err); else resolve(out); });
    });
    // The pages are some hundred files. More names than that are not pages
    // (a file system that ignores case answers to every spelling of a name):
    // the kept copies start over instead of growing with them.
    if (compressedFiles.size >= MAX_COMPRESSED_FILES) compressedFiles.clear();
    compressedFiles.set(filePath, { mtimeMs: stat.mtimeMs, size: stat.size, body });
    return body;
  } catch {
    return null;
  }
}

/** Ends a static answer: gzipped for text a browser accepts compressed, as it is otherwise. */
async function endWithBody(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  filePath: string,
  data: Buffer,
  mtimeMs: number,
): Promise<void> {
  const compressible = COMPRESSIBLE_EXTENSIONS.has(path.extname(filePath).toLowerCase()) && data.length >= MIN_COMPRESSIBLE_BYTES;
  // The answer depends on the header whether or not this request sent it.
  if (compressible) res.setHeader("Vary", "Accept-Encoding");
  // The size is the one of the bytes read: a file replaced between the stat
  // and the read is compressed again on the next request.
  const body = compressible && acceptsGzip(req) ? await gzipOf(filePath, data, { mtimeMs, size: data.length }) : null;
  if (body) res.setHeader("Content-Encoding", "gzip");
  res.end(body ?? data);
}

const MAX_LOG_BODY_BYTES = 64 * 1024;
const LOG_BODY_TIMEOUT_MS = 5_000;

/**
 * Inject server-state globals into the panel HTML so the UI renders
 * the correct phoneUrl / QR code on first paint — no WebSocket needed
 * for the initial state.
 *
 * Admin-gated, because the injected globals include BOTH session tokens. The
 * Although plaintext HTTP is loopback-only, this route remains admin-gated as
 * defense in depth: a plain navigation carries no Origin header, which the
 * origin check deliberately allows for curl/CLI/WebView clients. Ungated, that made
 * `GET /static/panel/index.html` hand the admin token to anyone on the same
 * network, and the admin token is a full command console (`/test`, /admin/ws).
 *
 * The legitimate load already presents it: panel.ts opens
 * `.../static/panel/index.html?token=<adminToken>`.
 */
async function servePanelHtml(
  req: http.IncomingMessage,
  res: http.ServerResponse,
): Promise<void> {
  if (authenticateRequest(req) !== "admin") {
    console.warn(
      `[ableton-rc-surface] 403 panel request without admin token from ` +
        `${req.socket?.remoteAddress ?? "<unknown>"}`,
    );
    res.writeHead(403, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
    res.end("Forbidden: admin role required\n");
    return;
  }
  const htmlPath = path.join(resolveStaticDir(), "panel", "index.html");
  let html: string;
  try {
    html = await fs.readFile(htmlPath, "utf8");
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("panel/index.html not found\n");
    return;
  }

  const isRunning = serverInstance !== null;
  const port = actualPort;
  const httpsPort = actualHttpsPort;
  const { primaryIp, otherIps } = getPublishedLan();
  const ctrlToken = getControllerToken();
  const adminToken = getAdminToken();
  const { phoneUrl, certUrl } = buildServerAccessUrls({
    isRunning,
    httpPort: port,
    httpsPort,
    caPort: actualCaPort,
    primaryIp,
    controllerToken: ctrlToken,
    adminToken,
  });
  const statusText = isRunning
    ? port !== null
      ? `Running (HTTP: ${port}${httpsPort ? `, HTTPS: ${httpsPort}` : ""})`
      : "Running (binding...)"
    : "Stopped";

  // Inject before </head> so scripts that run on DOMContentLoaded
  // already see the correct values.
  const injection = `<script>
    window.INITIAL_IS_RUNNING = ${JSON.stringify(isRunning)};
    window.INITIAL_PORT = ${JSON.stringify(port)};
    window.INITIAL_HTTPS_PORT = ${JSON.stringify(httpsPort)};
    window.INITIAL_PHONE_URL = ${JSON.stringify(phoneUrl)};
    window.INITIAL_CERT_URL = ${JSON.stringify(certUrl)};
    window.INITIAL_CA_FINGERPRINT = ${JSON.stringify(getLocalCaFingerprint())};
    window.INITIAL_PRIMARY_IP = ${JSON.stringify(primaryIp)};
    window.INITIAL_OTHER_IPS = ${JSON.stringify(otherIps)};
    window.INITIAL_STATUS_TEXT = ${JSON.stringify(statusText)};
    window.INITIAL_ADMIN_TOKEN = ${JSON.stringify(adminToken)};
    window.INITIAL_CLIENTS = [];
  </script>`;

  html = html.replace("</head>", `${injection}\n</head>`);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(html);
}

/**
 * The bundle ships its assets next to extension.js (`dist/static`); the
 * sources under tsx have no build yet, so fall back to the checkout's
 * `static/` the same way for every static route.
 */
function resolveStaticDir(): string {
  const bundled = path.join(__dirname, "static");
  return fsSync.existsSync(bundled) ? bundled : path.join(process.cwd(), "static");
}

/**
 * The file inside the static folder that a request names, or null when the
 * address is malformed: a broken percent escape (%E0%A4%A) is a bad request.
 */
function staticFilePath(staticDir: string, reqUrl: string): string | null {
  const rawPath = reqUrl.split("?")[0] ?? "/";
  const relativePath = rawPath.startsWith("/static/")
    ? rawPath.slice("/static/".length)
    : rawPath.replace(/^\/+/, "");
  try {
    const decoded = decodeURIComponent(relativePath);
    return path.join(staticDir, path.normalize(decoded).replace(/^[\\/]+/, ""));
  } catch {
    return null;
  }
}

const PHONE_MANIFEST_PATH = "/static/phone-v3/manifest.webmanifest";

/**
 * The install manifest of the phone page. An app on the iPhone home screen has
 * a cookie store of its own, so it would open without the session and connect
 * as a viewer. A phone that already holds the controller session gets a start
 * address that carries it; "/" moves it into a cookie again on every opening.
 * Nobody else gets one, and no other origin may read the answer.
 */
async function servePhoneManifest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const file = path.join(resolveStaticDir(), "phone-v3", "manifest.webmanifest");
  const manifest = JSON.parse(await fs.readFile(file, "utf8")) as Record<string, unknown>;
  if (authenticateRequest(req) === "controller") {
    manifest["start_url"] = `/?token=${encodeURIComponent(getControllerToken())}`;
    manifest["id"] = "/";
  }
  res.writeHead(200, { "Content-Type": "application/manifest+json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(manifest));
}

async function serveStaticFile(
  req: http.IncomingMessage,
  reqUrl: string,
  res: http.ServerResponse,
): Promise<void> {
  const staticDir = resolveStaticDir();
  let filePath = staticFilePath(staticDir, reqUrl);
  if (filePath === null) {
    res.writeHead(400, { "Content-Type": "text/plain" });
    res.end("bad request\n");
    return;
  }

  if (
    !filePath.startsWith(staticDir + path.sep) &&
    filePath !== staticDir
  ) {
    res.writeHead(403, { "Content-Type": "text/plain" });
    res.end("forbidden\n");
    return;
  }

  let stat: Awaited<ReturnType<typeof fs.stat>>;
  try {
    stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      filePath = path.join(filePath, "index.html");
      stat = await fs.stat(filePath);
    }
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("not found\n");
    return;
  }

  // Delegate panel/index.html to the injecting handler.
  const panelHtmlPath = path.join(staticDir, "panel/index.html");
  if (filePath === panelHtmlPath) {
    await servePanelHtml(req, res);
    return;
  }

  let data: Buffer;
  try {
    data = await fs.readFile(filePath);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("not found\n");
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  // Do NOT send COOP/COEP/CORP here. This server is localhost-only and
  // those isolation headers break WebSocket upgrades and postMessage
  // communication when the panel is hosted inside Ableton Live's
  // embedded CEF/WebView on Windows.
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", MIME_TYPES[ext] ?? "application/octet-stream");
  await endWithBody(req, res, filePath, data, Number(stat.mtimeMs));
}

/**
 * Self-contained connection diagnostic. Runs from the page context so the
 * server sees the SAME Origin header the failing requests carry, then prints
 * one copy-pasteable block: what the server saw, why the origin check decided
 * what it decided, whether the token matched, and the real WebSocket close
 * code (a destroyed socket otherwise surfaces as a bare "failed").
 */
const DIAG_PAGE_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>RC Surface — connection diagnostic</title>
<style>
body { font-family: -apple-system, system-ui, sans-serif; background: #111; color: #ddd; padding: 12px; }
h1 { font-size: 15px; margin: 0 0 8px; }
button { background: #2a2a2a; color: #ddd; border: 1px solid #555; padding: 10px 16px; border-radius: 4px; font-size: 14px; }
pre { background: #000; border: 1px solid #333; padding: 10px; font-size: 11px; white-space: pre-wrap; word-break: break-all; }
.ok { color: #30d158; } .bad { color: #ff453a; }
</style>
</head>
<body>
<h1>RC Surface — connection diagnostic</h1>
<p id="verdict">Running…</p>
<button onclick="navigator.clipboard && navigator.clipboard.writeText(document.getElementById('out').textContent)">Copy report</button>
<pre id="out">…</pre>
<script>
const out = document.getElementById('out');
const verdict = document.getElementById('verdict');
const report = { pageUrl: location.origin + location.pathname, pageOrigin: location.origin, navigatorOnLine: navigator.onLine };

function show() { out.textContent = JSON.stringify(report, null, 2); }

function wsProbe(token) {
  return new Promise((resolve) => {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const url = proto + '://' + location.host + '/ws' + (token ? '?token=' + encodeURIComponent(token) : '');
    const result = { url: url.replace(/token=[^&]+/, 'token=[REDACTED]'), opened: false };
    let ws;
    try { ws = new WebSocket(url); }
    catch (e) { result.constructorError = String(e && e.message || e); return resolve(result); }
    const timer = setTimeout(() => { result.timedOut = true; try { ws.close(); } catch (e) {} resolve(result); }, 8000);
    ws.onopen = () => { result.opened = true; };
    ws.onmessage = (e) => {
      try {
        const m = JSON.parse(e.data);
        if (m.type === 'hello') {
          result.helloRole = m.role;
          result.helloTokenStatus = m.tokenStatus;
          clearTimeout(timer);
          try { ws.close(); } catch (err) {}
          resolve(result);
        }
      } catch (err) {}
    };
    ws.onerror = () => { result.errorEvent = true; };
    ws.onclose = (e) => {
      result.closeCode = e.code; result.closeReason = e.reason; result.wasClean = e.wasClean;
      clearTimeout(timer); resolve(result);
    };
  });
}

(async () => {
  const token = new URLSearchParams(location.search).get('token');
  report.tokenSuppliedToDiagPage = Boolean(token);
  try {
    // POST on purpose: browsers omit the Origin header on same-origin GETs, so
    // only a POST reproduces the header set that /log and the WS upgrade send.
    const r = await fetch('/diag/echo' + (token ? '?token=' + encodeURIComponent(token) : ''), {
      method: 'POST', cache: 'no-store', body: '{}', headers: { 'Content-Type': 'text/plain' },
    });
    report.serverEcho = await r.json();
  } catch (e) {
    report.serverEchoError = String(e && e.message || e);
  }
  show();
  report.webSocketProbe = await wsProbe(token);
  show();
  const okWs = report.webSocketProbe.opened && report.webSocketProbe.helloRole;
  const okOrigin = report.serverEcho && report.serverEcho.originCheck && report.serverEcho.originCheck.ok;
  verdict.innerHTML = okWs
    ? '<span class="ok">WebSocket OK — role ' + report.webSocketProbe.helloRole + ', token ' + report.webSocketProbe.helloTokenStatus + '</span>'
    : '<span class="bad">WebSocket FAILED. originCheck=' + (okOrigin ? 'ok' : (report.serverEcho && report.serverEcho.originCheck ? report.serverEcho.originCheck.reason : 'unknown')) + '</span>';
})();
</script>
</body>
</html>`;

const TEST_PAGE_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>ableton-rc-surface / test</title>
<style>
body { font-family: -apple-system, sans-serif; background: #1e1e1e; color: #ddd; padding: 1em; }
h1 { font-size: 16px; margin-top: 0; }
h2 { font-size: 13px; margin: 1em 0 0.3em; color: #aaa; }
button { background: #2a2a2a; color: #ddd; border: 1px solid #444; padding: 6px 12px; margin: 2px; border-radius: 3px; cursor: pointer; font-size: 12px; }
button:hover { background: #3a3a3a; }
#log { background: #111; padding: 8px; font-family: monospace; font-size: 12px; max-height: 50vh; overflow-y: auto; border: 1px solid #333; white-space: pre-wrap; }
#cmd { width: 100%; box-sizing: border-box; background: #111; color: #6cf; border: 1px solid #333; padding: 6px; font-family: monospace; font-size: 12px; }
</style>
</head>
<body>
<h1>ableton-rc-surface &mdash; WebSocket test (port <span id="port">?</span>)</h1>

<h2>Quick buttons</h2>
<div>
  <button onclick="send('getState')">getState</button>
  <button onclick="send('setTempo', {tempo: 140})">setTempo 140</button>
  <button onclick="send('setTempo', {tempo: 100})">setTempo 100</button>
  <button onclick="send('setTrackMute', {index: 0, mute: true})">mute[0]</button>
  <button onclick="send('setTrackMute', {index: 0, mute: false})">unmute[0]</button>
  <button onclick="send('getDeviceParams', {trackIndex: 0, deviceIndex: 0})">getDeviceParams [0][0]</button>
  <button onclick="send('setDeviceParam', {trackIndex: 0, deviceIndex: 0, paramIndex: 0, value: 0.5})">setParam[0][0][0]=0.5</button>
  <button onclick="clear()">clear log</button>
</div>

<h2>Custom JSON</h2>
<textarea id="cmd" rows="2">{"cmd":"getState"}</textarea>
<div style="margin-top: 4px;">
  <button onclick="sendCustom()">Send custom</button>
  <button onclick="document.getElementById('cmd').value = JSON.stringify({cmd:'setDeviceParam', args:{trackIndex:0, deviceIndex:0, paramIndex:0, value:0.7}}, null, 2)">fill setDeviceParam example</button>
</div>

<pre id="log"></pre>
<script>
const port = location.port;
document.getElementById('port').textContent = port;
const log = document.getElementById('log');
function out(s) { log.textContent += s + '\\n'; log.scrollTop = log.scrollHeight; }
let id = 0;
const ws = new WebSocket('ws://127.0.0.1:' + port + '/ws');
ws.onopen = () => out('ws connected on port ' + port);
ws.onclose = () => out('ws closed');
ws.onerror = (e) => out('ws error: ' + (e && e.message ? e.message : e));
ws.onmessage = (e) => {
  try {
    const msg = JSON.parse(e.data);
    if (msg.event === 'connected') { out('server hello, commands: ' + (msg.commands || []).length); return; }
    if (msg.ok) out('RECV ok [' + msg.id + ']: ' + JSON.stringify(msg.result));
    else out('RECV err [' + msg.id + ']: ' + msg.error);
  } catch { out('RECV raw: ' + e.data); }
};
function send(cmd, args) {
  const idStr = String(++id);
  const msg = { id: idStr, cmd, args: args || {} };
  ws.send(JSON.stringify(msg));
  out('SEND [' + idStr + '] ' + cmd + ' ' + JSON.stringify(args || {}));
}
function sendCustom() {
  try {
    const msg = JSON.parse(document.getElementById('cmd').value);
    msg.id = String(++id);
    ws.send(JSON.stringify(msg));
    out('SEND [' + msg.id + '] ' + JSON.stringify(msg));
  } catch (e) {
    out('PARSE err: ' + e.message);
  }
}
function clear() { log.textContent = ''; }
</script>
</body>
</html>`;

export async function handleHttp(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${req.method} ${sanitizeRequestUrl(req.url)}`);

  const rawDiagPath = req.url ? req.url.split("?")[0] : "";

  // /diag is deliberately exempt from the origin gate: it exists to explain
  // why other requests are being refused, so gating it would hide the answer.
  // It never returns tokens — only whether a presented token matched.
  if (rawDiagPath === "/diag") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(DIAG_PAGE_HTML);
    return;
  }
  if (rawDiagPath === "/diag/echo") {
    const origin = checkSameOrigin(req);
    const token = classifyRequestToken(req);
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify({
      serverTime: ts,
      seenByServer: {
        method: req.method,
        url: sanitizeRequestUrl(req.url),
        origin: origin.originValue,
        host: origin.hostValue,
        userAgent: req.headers["user-agent"] ?? null,
        encrypted: Boolean((req.socket as { encrypted?: boolean } | undefined)?.encrypted),
        remoteAddress: req.socket?.remoteAddress ?? null,
      },
      originCheck: origin,
      tokenCheck: { role: token.role, tokenPresent: token.tokenPresent, tokenValid: token.tokenValid },
      serverPorts: { http: actualPort, https: actualHttpsPort, useHttps },
      rateLimit: getRateLimitDiagnostics(),
      lastUpgradeRejection,
    }, null, 2));
    return;
  }

  const originCheck = checkSameOrigin(req);
  if (!originCheck.ok) {
    console.warn(
      `[ableton-rc-surface] 403 ${req.method} ${sanitizeRequestUrl(req.url)} ` +
        `reason=${originCheck.reason} origin=${originCheck.originValue ?? "<none>"} ` +
        `host=${originCheck.hostValue ?? "<none>"} ` +
        `originPort=${originCheck.originPort ?? "-"} hostPort=${originCheck.hostPort ?? "-"}`,
    );
    res.writeHead(403, { "Content-Type": "text/plain" });
    res.end(`Forbidden: Same-Origin violation (${originCheck.reason})\n`);
    return;
  }

  if (req.method === "POST" && req.url === "/log") {
    const declaredLength = Number(req.headers["content-length"]);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_LOG_BODY_BYTES) {
      res.writeHead(413, { "Content-Type": "text/plain", "Connection": "close" });
      res.end("payload too large\n");
      req.resume();
      return;
    }

    const chunks: Buffer[] = [];
    let bodyBytes = 0;
    let settled = false;
    const rejectBody = (statusCode: number, message: string): void => {
      if (settled) return;
      settled = true;
      req.setTimeout(0);
      res.writeHead(statusCode, { "Content-Type": "text/plain", "Connection": "close" });
      res.end(`${message}\n`);
      req.removeAllListeners("data");
      req.resume();
    };

    req.setTimeout(LOG_BODY_TIMEOUT_MS, () => {
      rejectBody(408, "request timeout");
      req.destroy();
    });
    req.on("data", (chunk) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bodyBytes += buffer.length;
      if (bodyBytes > MAX_LOG_BODY_BYTES) {
        rejectBody(413, "payload too large");
        return;
      }
      chunks.push(buffer);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      req.setTimeout(0);
      try {
        const body = Buffer.concat(chunks).toString("utf-8");
        const payload = JSON.parse(body) as { level?: string; parts?: unknown[]; url?: string };
        const level = typeof payload.level === "string" ? payload.level : "log";
        const url = typeof payload.url === "string" ? sanitizeRequestUrl(payload.url) : "";
        const parts = Array.isArray(payload.parts)
          ? payload.parts.map((p) => (typeof p === "string" ? p : JSON.stringify(p)))
          : [];
        
        const clientUrlBase = url ? ` (${url.split("/").pop()})` : "";
        const msg = `[WebView ${level}]${clientUrlBase} ${parts.join(" ")}`;
        if (level === "error") console.error(msg);
        else if (level === "warn") console.warn(msg);
        else console.log(msg);
      } catch (e) {
        console.warn("[WebView logs] malformed /log payload:", e);
      }
      res.writeHead(204);
      res.end();
    });
    req.on("error", () => {
      if (settled) return;
      settled = true;
      res.writeHead(400);
      res.end();
    });
    return;
  }

  if (req.method !== "GET") {
    res.writeHead(405, { "Content-Type": "text/plain" });
    res.end("method not allowed\n");
    return;
  }

  const rawPath = req.url ? req.url.split("?")[0] : "";

  if (rawPath === "/health") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({
      ok: true,
      ts,
      port: actualPort,
      message: "ableton-rc-surface: hello from inside Live. Etapa B OK.",
      commands: Object.keys(commands),
    }));
    return;
  }

  if (rawPath === "/" || rawPath === "/index.html") {
    // The phone entry point. A token arriving here is moved into a cookie and
    // dropped from the URL: this is the address that gets scanned from a QR
    // code, bookmarked and pasted into chats, and a token in it survives in
    // browser history and in every screenshot of the address bar. The browser
    // sends the cookie on the page load, on /log and on the WebSocket upgrade
    // alike, so nothing downstream needs the query parameter.
    //
    // A token presented explicitly still wins everywhere (see extractToken),
    // so an old bookmarked URL keeps working exactly as before.
    const qs = req.url ? req.url.slice(rawPath.length) : "";
    const token = getQueryParam(req.url, "token");
    const headers: Record<string, string> = { "Cache-Control": "no-store" };
    if (token) {
      const secure = Boolean((req.socket as { encrypted?: boolean } | undefined)?.encrypted);
      headers["Set-Cookie"] = buildSessionCookie(token, secure);
      headers["Location"] = `/static/phone-v3/${stripQueryParam(qs, "token")}`;
    } else {
      headers["Location"] = `/static/phone-v3/${qs}`;
    }
    res.writeHead(302, headers);
    res.end();
    return;
  }

  if (rawPath === "/commands") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(getPublicCommandsMetadata()));
    return;
  }

  if (rawPath === "/test") {
    const role = authenticateRequest(req);
    if (role !== "admin") {
      res.writeHead(403, { "Content-Type": "text/plain" });
      res.end("Forbidden: admin role required\n");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(TEST_PAGE_HTML);
    return;
  }

  if (rawPath === PHONE_MANIFEST_PATH) {
    await servePhoneManifest(req, res);
    return;
  }

  if (req.url?.startsWith("/static/")) {
    await serveStaticFile(req, req.url, res);
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("not found. try /, /health, /commands, /test, or /ws (WebSocket)\n");
}
