// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// A panel keeps its own copy of each control's targets and writes the whole
// list back on every edit. When the phone changes a mapping the open panels
// have to hear about it, or their next edit removes what the phone added.
import test from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";

import { adminSockets, announceMappingChange } from "../src/server/ws.ts";

function withAdmin(run) {
  adminSockets.clear();
  const frames = [];
  const admin = { readyState: WebSocket.OPEN, bufferedAmount: 0, send(data) { frames.push(JSON.parse(String(data))); } };
  adminSockets.add(admin);
  try { run(); } finally { adminSockets.clear(); }
  return frames;
}

test("a mapping changed by the phone is announced to the open panels", () => {
  for (const cmd of ["setMapping", "removeMapping", "clearMappings", "loadPreset", "confirmProjectRelink"]) {
    const frames = withAdmin(() => announceMappingChange("controller", cmd, true));
    assert.deepEqual(frames, [{ type: "mappings_changed" }], cmd);
  }
});

test("nothing is announced for a failed change, a panel's own change or another command", () => {
  assert.deepEqual(withAdmin(() => announceMappingChange("controller", "setMapping", false)), []);
  assert.deepEqual(withAdmin(() => announceMappingChange("admin", "setMapping", true)), []);
  assert.deepEqual(withAdmin(() => announceMappingChange("controller", "getMappings", true)), []);
  assert.deepEqual(withAdmin(() => announceMappingChange("controller", "savePreset", true)), []);
});
