// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0
//
// Regression: the jump travels by cue name, so a cue whose name another cue
// carries is refused at the moment of the jump. The status the phone reads
// has to refuse it too, or the phone offers a jump that never happens.
import assert from "node:assert/strict";
import test from "node:test";

import { clearExtensionContext, setExtensionContext } from "../src/context.ts";
import {
  cancelPendingMappingWrites,
  commands,
  controlMappings,
  setMappingsFilePath,
} from "../src/live/mappings.ts";
import { oscTransport } from "../src/live/osc-transport.ts";
import { cueJumpEngine } from "../src/live/cue-jump.ts";

const FADER = "fader-2";

let song;
let sent;
const realSend = oscTransport.send;

function setup() {
  song = { tempo: 120, tracks: [], returnTracks: [], mainTrack: null, cuePoints: [] };
  setExtensionContext({ application: { song } });
  sent = [];
  oscTransport.send = (address, args = []) => {
    sent.push([address, ...args.map((arg) => (arg && typeof arg === "object" && "value" in arg ? arg.value : arg))]);
  };
  Object.assign(oscTransport.state, {
    available: true, connected: true, isPlaying: false, tempo: 120,
    signatureNumerator: 4, signatureDenominator: 4, currentSongTimeBeats: 0, lastSeenAt: Date.now(),
  });
}

test.afterEach(async () => {
  await cancelPendingMappingWrites();
  controlMappings.clear();
  cueJumpEngine.reset();
  setMappingsFilePath(null);
  clearExtensionContext();
  oscTransport.send = realSend;
});

test('the Jump Cue status refuses a cue whose name another cue carries, like the jump itself', async () => {
  setup();
  const intro = { name: "Intro", time: 0, handle: { id: BigInt(901) } };
  const verse = { name: "Verse", time: 16, handle: { id: BigInt(902) } };
  song.cuePoints = [intro, verse];

  const states = [];
  cueJumpEngine.configure({
    mappings: () => controlMappings,
    broadcast: (status) => states.push(status),
  });
  await commands.setMapping.handler({
    control: FADER,
    targets: [{ type: "cue_jump", cue: { name: "Intro", time: 0, cueSessionId: "901" } }],
  });

  // The cue is renamed onto the other cue's name.
  intro.name = "Verse";
  cueJumpEngine.refresh();

  const last = states[states.length - 1];
  assert.equal(last.state, "ambiguous",
    "the phone must not offer a jump the engine refuses");
});
