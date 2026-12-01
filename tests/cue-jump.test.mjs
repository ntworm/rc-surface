// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0
import assert from "node:assert/strict";
import test from "node:test";

import { clearExtensionContext, setExtensionContext } from "../src/context.ts";
import {
  applyMapping,
  cancelPendingMappingWrites,
  commands,
  controlMappings,
  setMappingsFilePath,
} from "../src/live/mappings.ts";
import { oscTransport } from "../src/live/osc-transport.ts";
import { cueJumpEngine, validateCueJumpTarget } from "../src/live/cue-jump.ts";
import { COMMAND_SIDE_EFFECTS, dispatchCommand } from "../src/server/command-dispatch.ts";

// Jump Cue: a control asks Live for one cue point. The jump is immediate and
// goes out by cue name; a cue that is gone or ambiguous is refused without
// a single OSC write.

const CLIENT = "44444444-4444-4444-8444-444444444444";
const FADER = "fader-2";

let nextId = 900;
const cue = (name, time) => ({ name, time, handle: { id: BigInt(nextId++) } });

let song;
let sent;
let states;
const realSend = oscTransport.send;

function setup(cues = [cue("Intro", 0), cue("Chorus", 32)]) {
  song = { tempo: 120, tracks: [], returnTracks: [], mainTrack: null, cuePoints: cues };
  setExtensionContext({ application: { song } });
  sent = [];
  states = [];
  oscTransport.send = (address, args = []) => {
    sent.push([address, ...args.map((arg) => (arg && typeof arg === "object" && "value" in arg ? arg.value : arg))]);
  };
  Object.assign(oscTransport.state, {
    available: true, connected: true, isPlaying: false, tempo: 120,
    signatureNumerator: 4, signatureDenominator: 4, currentSongTimeBeats: 0, lastSeenAt: Date.now(),
  });
  cueJumpEngine.configure({
    mappings: () => controlMappings,
    broadcast: (status) => { states.push(status); },
  });
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A fader move, the way the phone sends it: the raw value, 0..1. */
async function fader(value) {
  await applyMapping(CLIENT, FADER, value);
  await settle();
}

/** Map the fader to a cue of the open Set. */
async function mapCue(cueRef, extra = {}) {
  await commands.setMapping.handler({
    control: FADER,
    targets: [{ type: "cue_jump", cue: cueRef, ...extra }],
  });
}

const jumps = () => sent.filter(([address]) => address === "/live/song/cue_point/jump").map(([, name]) => name);
const lastState = () => states[states.length - 1];
const clearStates = () => { states.length = 0; };

test.afterEach(async () => {
  await cancelPendingMappingWrites();
  controlMappings.clear();
  cueJumpEngine.reset();
  setMappingsFilePath(null);
  clearExtensionContext();
  oscTransport.send = realSend;
});

test("a Jump Cue target rejects unknown fields and out-of-range values", () => {
  assert.throws(() => validateCueJumpTarget({ type: "cue_jump", cue: { name: "Intro", time: 0 }, extra: 1 }),
    /unexpected field/);
  assert.throws(() => validateCueJumpTarget({ type: "cue_jump", cue: { name: "Intro", time: 0, bogus: 1 } }),
    /unexpected field/);
  assert.throws(() => validateCueJumpTarget({ type: "cue_jump", cue: { name: "  ", time: 0 } }), /empty/);
  assert.throws(() => validateCueJumpTarget({ type: "cue_jump", cue: { name: "Intro", time: -1 } }), /finite/);
  assert.throws(() => validateCueJumpTarget({ type: "cue_jump", cue: { name: "Intro", time: Number.NaN } }), /finite/);
  assert.throws(() => validateCueJumpTarget({ type: "cue_jump", cue: { name: "Intro", time: 0, cueSessionId: "abc" } }),
    /numeric string/);
  assert.throws(() => validateCueJumpTarget({ type: "cue_jump", cue: { name: "Intro", time: 0 }, threshold: 0.01 }),
    /threshold/);
  assert.throws(() => validateCueJumpTarget({ type: "cue_jump", cue: { name: "Intro", time: 0 }, threshold: 0.99 }),
    /threshold/);
  assert.throws(() => validateCueJumpTarget({ type: "clip_launch", cue: { name: "Intro", time: 0 } }), /cue_jump/);
  // Editor-only fields are dropped, not rejected.
  const valid = validateCueJumpTarget({
    type: "cue_jump", cue: { name: " Intro ", time: 0 }, threshold: 0.5, curve: "linear", label: "Intro",
  });
  assert.equal(valid.cue.name, "Intro");
  assert.equal(valid.threshold, 0.5);
  assert.equal(valid.label, "Intro");
});

test("one crossing jumps once, holding does not repeat, a release jumps again", async () => {
  setup();
  await mapCue({ name: "Intro", time: 0 });
  await fader(0);
  await fader(0.6);
  assert.deepEqual(jumps(), ["Intro"], "the first pose jumps to the cue by name");
  await fader(0.9);
  assert.deepEqual(jumps(), ["Intro"], "holding the control does not jump again");
  await fader(0);
  await fader(0.6);
  assert.deepEqual(jumps(), ["Intro", "Intro"], "the release re-arms the jump");
});

test("a continuous control with a 0.05 threshold re-arms below 0.025", async () => {
  setup();
  await mapCue({ name: "Intro", time: 0 }, { threshold: 0.05 });
  await fader(0);
  await fader(0.06);
  assert.deepEqual(jumps(), ["Intro"], "the first pose jumps to the cue");
  await fader(0.03);
  await fader(0.06);
  assert.deepEqual(jumps(), ["Intro"], "0.03 is inside the band: the jump does not re-arm");
  await fader(0);
  await fader(0.06);
  assert.deepEqual(jumps(), ["Intro", "Intro"], "the release re-arms the jump");
});

test("a renamed cue is followed through its handle", async () => {
  setup([cue("Intro", 0)]);
  const point = song.cuePoints[0];
  await mapCue({ name: "Intro", time: 0, cueSessionId: String(point.handle.id) });
  song.cuePoints[0].name = "Opening";
  clearStates();
  await fader(0.6);
  assert.deepEqual(jumps(), ["Opening"], "the jump follows the rename");
  assert.equal(lastState().state, "ok");
  assert.equal(lastState().relinkStatus, "relinked");
});

test("a moved cue relinks and refreshes its time", async () => {
  setup([cue("Intro", 0)]);
  const point = song.cuePoints[0];
  await mapCue({ name: "Intro", time: 0, cueSessionId: String(point.handle.id) });
  song.cuePoints[0].time = 16;
  clearStates();
  await fader(0.6);
  assert.deepEqual(jumps(), ["Intro"]);
  assert.equal(lastState().relinkStatus, "relinked");
  assert.equal(controlMappings.get(FADER)[0].cue.time, 16, "the stored reference follows the move");
});

test("a deleted cue is refused without an OSC write", async () => {
  setup([cue("Intro", 0)]);
  await mapCue({ name: "Intro", time: 0 });
  song.cuePoints = [];
  clearStates();
  await fader(0.6);
  assert.deepEqual(jumps(), [], "a missing cue never reaches Live");
  assert.equal(lastState().state, "missing");
});

test("two cues with the same name are ambiguous and refused", async () => {
  setup([cue("Intro", 0), cue("Intro", 16)]);
  await mapCue({ name: "Intro", time: 0 });
  clearStates();
  await fader(0.6);
  assert.deepEqual(jumps(), [], "an ambiguous cue never reaches Live");
  assert.equal(lastState().state, "ambiguous");
  assert.equal(lastState().relinkStatus, "ambiguous");
});

test("a cue renamed onto another cue's name is refused, since the jump travels by name", async () => {
  setup([cue("Intro", 0), cue("Verse", 16)]);
  const point = song.cuePoints[0];
  await mapCue({ name: "Intro", time: 0, cueSessionId: String(point.handle.id) });
  song.cuePoints[0].name = "Verse";
  clearStates();
  await fader(0.6);
  assert.deepEqual(jumps(), [], "a name two cues share never reaches Live");
  assert.equal(lastState().state, "ambiguous");
});

test("getCueTargets lists the SDK cues sorted, with their ids", async () => {
  setup([cue("Chorus", 32), cue("Intro", 0)]);
  const result = await commands.getCueTargets.handler({});
  assert.deepEqual(result.cues.map((entry) => entry.name), ["Intro", "Chorus"]);
  assert.deepEqual(result.cues.map((entry) => entry.time), [0, 32]);
  assert.ok(result.cues.every((entry) => /^\d+$/.test(entry.sessionId)));
  assert.ok(result.osc);
});

test("the new commands are read and live-write", async () => {
  setup();
  assert.equal(COMMAND_SIDE_EFFECTS.getCueTargets, "read");
  assert.equal(COMMAND_SIDE_EFFECTS.testCueJump, "live-write");
  await mapCue({ name: "Intro", time: 0 });
  assert.equal((await dispatchCommand("viewer", { cmd: "getCueTargets", args: {} })).ok, true);
  assert.equal((await dispatchCommand("viewer", { cmd: "testCueJump", args: { control: FADER } })).ok, false);
  assert.deepEqual(jumps(), [], "a viewer may not jump");
  assert.equal((await dispatchCommand("controller", { cmd: "testCueJump", args: { control: FADER } })).ok, true);
  assert.deepEqual(jumps(), ["Intro"], "the Test button jumps once");
});
