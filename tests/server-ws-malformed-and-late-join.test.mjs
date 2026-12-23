// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// The server link to the phone, seen from the server (src/server/ws.ts).
//
// The phone page is served from static/phone-v3 and talks to this server over
// one WebSocket; every phone on the LAN is another view onto ONE surface.
//
// Two wrong behaviours a real user can reach are pinned here:
//
//   F1  A malformed message throws inside the WebSocket 'message' handler.
//       The throw leaves the listener, so the session dies with it — and the
//       server with it, when the throw reaches the process.
//   F2  A client that joins late is never told the shared surface state, so
//       it opens on a picture of the surface that nobody else has.
//
// The harness uses the real modules: the real connection handler of
// src/server/ws.ts (F1) and the real server over real sockets (F2). Only the
// socket object is a stand-in in F1, and only because the handler under test
// is reached through the socket's 'message' event.
//
// The tests inside a file run one at a time, so F1 (which owns the module's
// WebSocket servers) runs before the test that starts the real server.

process.env.RC_SURFACE_PORT = "16311";

import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { WebSocket } from "ws";
import path from "node:path";

if (typeof globalThis.__dirname === "undefined") {
  globalThis.__dirname = path.join(process.cwd(), "dist");
}

const serverState = await import("../src/server/state.ts");
const { getControllerToken } = await import("../src/server/session-auth.ts");
const {
  wssInit,
  stopAllWsClients,
  trackedClients,
  adminSockets,
  surfaceControlValues,
} = await import("../src/server/ws.ts");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ── F1: the WebSocket message handler ───────────────────────────────────────

/**
 * A WebSocket stand-in. The server only touches these members of a socket:
 * it subscribes to its events, sends to it, and asks it for its state.
 */
class FakeSocket extends EventEmitter {
  constructor() {
    super();
    this.readyState = WebSocket.OPEN;
    this.bufferedAmount = 0;
    this.sent = [];
  }

  send(data) {
    this.sent.push(String(data));
  }

  close(code, reason) {
    this.readyState = WebSocket.CLOSED;
    this.emit("close", code ?? 1000, Buffer.from(reason ?? ""));
  }

  terminate() {
    this.readyState = WebSocket.CLOSED;
  }

  ping() {}
}

test("F1 a malformed client message must not throw inside the WebSocket message handler", () => {
  const { wsServer } = wssInit();
  const fake = new FakeSocket();
  const clientId = "caca-l1-malformed";
  // A controller phone: the snapshot path is live-write, so the malformed
  // snapshot reaches the code that reads it.
  const req = {
    url: `/ws?token=${getControllerToken()}&client_id=${clientId}`,
    headers: {},
    socket: { remoteAddress: "127.0.0.1", localAddress: "127.0.0.1" },
  };

  try {
    // The real connection handler of src/server/ws.ts.
    wsServer.emit("connection", fake, req);
    const onMessage = fake.listeners("message")[0];
    assert.equal(typeof onMessage, "function", "the server must have subscribed to the socket's messages");

    // Every one of these is a legal JSON document a client can put on the
    // wire. None of them may throw inside the handler.
    const payloads = [
      "null",
      JSON.stringify({ type: "snapshot", data: "x" }),
      JSON.stringify({ type: "snapshot", data: 5 }),
    ];

    const thrown = [];
    for (const payload of payloads) {
      try {
        onMessage(Buffer.from(payload));
      } catch (err) {
        thrown.push(
          `${payload} -> ${err?.constructor?.name ?? "Error"}: ${err?.message ?? String(err)}`,
        );
      }
    }

    assert.deepEqual(
      thrown,
      [],
      "a malformed message must be ignored, not thrown on: the throw leaves the 'message' listener and tears the session down",
    );
  } finally {
    trackedClients.delete(clientId);
    adminSockets.clear();
    stopAllWsClients();
  }
});

// ── F2: the shared surface, and the client that joins late ──────────────────

/** Open a phone socket and collect everything the server sends it. */
async function openPhone(port, clientId) {
  const ws = new WebSocket(
    `ws://127.0.0.1:${port}/ws?token=${getControllerToken()}&client_id=${clientId}`,
  );
  const received = [];
  let resolveHello;
  const hello = new Promise((resolve) => {
    resolveHello = resolve;
  });
  ws.on("message", (data) => {
    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      return;
    }
    received.push(msg);
    if (msg.type === "hello") resolveHello(msg);
  });
  await new Promise((resolve, reject) => {
    ws.once("open", resolve);
    ws.once("error", reject);
  });
  // A phone that never gets its hello would hang the whole run.
  const greeting = await Promise.race([
    hello,
    sleep(5000).then(() => {
      throw new Error(`no hello for ${clientId}`);
    }),
  ]);
  return { ws, received, hello: greeting };
}

/** The control values the server pushed to this client as control_sync. */
function syncedControls(received) {
  const merged = {};
  for (const msg of received) {
    if (msg.type !== "control_sync") continue;
    Object.assign(merged, msg.controls ?? {});
  }
  return merged;
}

test("F2 a client that joins late must be told the shared surface state", async () => {
  await serverState.startServer();
  const port = serverState.actualPort;
  const clients = [];
  try {
    const a = await openPhone(port, "caca-l1-phone-a");
    clients.push(a);
    const b = await openPhone(port, "caca-l1-phone-b");
    clients.push(b);
    await sleep(60);

    // The first phone moves a control of the shared surface.
    a.ws.send(
      JSON.stringify({ type: "snapshot", data: { controls: [{ name: "fader-1", value: 0.7 }] } }),
    );
    await sleep(200);

    assert.equal(
      syncedControls(b.received)["fader-1"],
      0.7,
      "precondition: the phone that was already there follows the surface",
    );
    assert.equal(
      surfaceControlValues.get("fader-1"),
      0.7,
      "precondition: the server holds the current value of the surface",
    );

    // A third phone opens the page now, after the move.
    const late = await openPhone(port, "caca-l1-phone-late");
    clients.push(late);
    await sleep(200);

    // The late phone must learn the state it missed, whichever channel
    // carries it: the hello's value cache or a control_sync.
    const told = { ...(late.hello.values ?? {}) };
    Object.assign(told, syncedControls(late.received));

    assert.equal(
      told["fader-1"],
      0.7,
      "a client that joins late must be told the surface state it missed",
    );
  } finally {
    for (const c of clients) if (c.ws.readyState === WebSocket.OPEN) c.ws.close();
    await serverState.stopServer();
  }
});

test("F3 a pad left on by a phone that went away does not open lit on the next phone", async () => {
  await serverState.startServer();
  const port = serverState.actualPort;
  const clients = [];
  try {
    const a = await openPhone(port, "juncao-phone-a");
    clients.push(a);
    await sleep(60);

    // A toggle pad is on and a fader was moved when the page is reloaded.
    a.ws.send(
      JSON.stringify({
        type: "snapshot",
        data: {
          controls: [
            { name: "pad-1", value: 1 },
            { name: "fader-1", value: 0.4 },
          ],
        },
      }),
    );
    await sleep(200);
    a.ws.close();
    await sleep(200);

    const late = await openPhone(port, "juncao-phone-late");
    clients.push(late);
    await sleep(200);
    const told = { ...(late.hello.values ?? {}) };
    Object.assign(told, syncedControls(late.received));

    assert.equal(told["fader-1"], 0.4, "the fader position is still told to the next phone");
    assert.equal(
      told["pad-1"],
      undefined,
      "the note of that pad was released on disconnect: a pad told as on would need two taps to play",
    );
  } finally {
    for (const c of clients) if (c.ws.readyState === WebSocket.OPEN) c.ws.close();
    await serverState.stopServer();
  }
});
