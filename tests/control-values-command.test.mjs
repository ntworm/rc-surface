// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";

import { clearExtensionContext, setExtensionContext } from "../src/context.ts";
import { commands, controlMappings, setMappingsFilePath } from "../src/live/mappings.ts";
import { COMMAND_SIDE_EFFECTS, dispatchCommand } from "../src/server/command-dispatch.ts";

// The surface asks where its mapped controls really are before it takes or
// recalls a snapshot (static/phone-v3/snp-host-sync.test.mjs): the reading the
// hello carries has to be available at any moment, to any role.

test("getControlValues answers with the position of each mapped control, read from its target", async (t) => {
  const song = { tempo: 120, tracks: [], returnTracks: [], mainTrack: null, cuePoints: [] };
  setExtensionContext({ application: { song } });
  setMappingsFilePath(null);
  t.after(() => { controlMappings.clear(); clearExtensionContext(); });
  await commands.setMapping.handler({ control: "fader-3", targets: [{ type: "tempo" }] });

  const at120 = await dispatchCommand("viewer", { cmd: "getControlValues", args: {} });
  assert.equal(at120.ok, true);
  assert.ok(Math.abs(at120.result.values["fader-3"] - (120 - 20) / 280) < 1e-9, JSON.stringify(at120.result));

  song.tempo = 118; // changed in the DAW; nobody touched the fader
  const at118 = await commands.getControlValues.handler({});
  assert.ok(Math.abs(at118.values["fader-3"] - (118 - 20) / 280) < 1e-9, JSON.stringify(at118));
  assert.equal(COMMAND_SIDE_EFFECTS.getControlValues, "read");
});
