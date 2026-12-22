// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";

import { controlRolesOf } from "../src/live/control-roles.ts";
import { clearExtensionContext, setExtensionContext } from "../src/context.ts";
import { commands, controlMappings, getControlRoles, setMappingsFilePath } from "../src/live/mappings.ts";
import { trackedClients } from "../src/server/ws.ts";

// The host tells the surface what its mapping table makes of each control.
// The phone only loads the table with its MAP page open, and a pad has to know
// before the touch whether it asks for an action (see static/phone-v3/pad-jump-cue.test.mjs).

const cue = { type: "cue_jump", cue: { name: "Chorus", time: 16 } };
const clip = { type: "clip_launch" };
const note = { type: "device_param", mode: "trigger_note" };
const bind = { type: "mixer_volume", trackIndex: 0 };
const pan = { type: "mixer_pan", trackIndex: 0 };

test("a control whose targets are all one-shot requests is a shot", () => {
  const roles = controlRolesOf(new Map([["pad-1", [cue]], ["pad-2", [cue, clip]]]));
  assert.deepEqual(roles.actionControls, { "pad-1": "shot", "pad-2": "shot" });
});

test("a Trigger Note, alone or beside a one-shot request, makes the control a note", () => {
  const roles = controlRolesOf(new Map([["pad-1", [note]], ["pad-2", [note, cue]]]));
  assert.deepEqual(roles.actionControls, { "pad-1": "note", "pad-2": "note" });
});

test("a control that also moves a parameter keeps its expression gesture", () => {
  const roles = controlRolesOf(new Map([["pad-1", [cue, bind]], ["pad-2", [bind]], ["pad-3", []]]));
  assert.deepEqual(roles.actionControls, {});
});

test("a pan target still marks its control as bipolar", () => {
  const roles = controlRolesOf(new Map([["fader-1", [pan]], ["fader-2", [bind]]]));
  assert.deepEqual(roles.bipolarControls, ["fader-1"]);
});

test("mapping a pad to Jump to Cue tells every open phone, without a reconnect", async (t) => {
  const song = { tempo: 120, tracks: [], returnTracks: [], mainTrack: null, cuePoints: [{ name: "Chorus", time: 16, handle: { id: 7n } }] };
  setExtensionContext({ application: { song } });
  setMappingsFilePath(null);
  const received = [];
  const phone = { id: "phone-roles", isAdmin: false, ws: { readyState: 1, bufferedAmount: 0, send: (text) => received.push(JSON.parse(text)) } };
  trackedClients.set(phone.id, phone);
  t.after(() => {
    trackedClients.delete(phone.id);
    controlMappings.clear();
    clearExtensionContext();
  });
  await commands.setMapping.handler({ control: "pad-1", targets: [cue] });
  assert.deepEqual(getControlRoles().actionControls, { "pad-1": "shot" });
  const roles = received.filter((message) => message.type === "control_roles").at(-1);
  assert.deepEqual(roles?.actionControls, { "pad-1": "shot" });
  // Found by the independent review of 682dc4a: a phone opened with the admin token plays the pads too.
  const admin = { id: "phone-admin", isAdmin: true, got: [], ws: { readyState: 1, bufferedAmount: 0, send(text) { admin.got.push(JSON.parse(text)); } } };
  trackedClients.set(admin.id, admin);
  t.after(() => trackedClients.delete(admin.id));
  await commands.setMapping.handler({ control: "pad-2", targets: [cue] });
  assert.deepEqual(admin.got.filter((message) => message.type === "control_roles").at(-1)?.actionControls, { "pad-1": "shot", "pad-2": "shot" });
  await commands.removeMapping.handler({ control: "pad-2" });
  await commands.removeMapping.handler({ control: "pad-1" });
  assert.deepEqual(received.filter((message) => message.type === "control_roles").at(-1)?.actionControls, {});
});
