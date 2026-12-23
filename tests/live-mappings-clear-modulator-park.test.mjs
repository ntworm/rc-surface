// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// Regression: replacing the mapping set wholesale (Clear All, Load Preset)
// must park the parameter a running host modulator was driving at 0.
//
// stopAllHostModulators documents that it parks its target at 0 and names
// exactly these two callers. Both callers used to clear the mapping set
// first, so the park write reached a control that no longer had a mapping
// and was dropped: the parameter kept the value the modulator left on it,
// frozen mid-sweep.
//
// The real modules are driven with a fake Live set (tracks carry a session
// handle, so the target bindings can follow them). Nothing is mocked: the
// functions under test are the ones the extension runs.
//
// Run with:
//   node --import tsx --test --test-force-exit tests/live-mappings-clear-modulator-park.test.mjs

import test from "node:test";
import assert from "node:assert/strict";

import {
  commands,
  controlMappings,
  eventModesState,
  lastMappedValues,
  safeInputRegistry,
  stopSmoothTimer,
} from "../src/live/mappings.ts";
import { clearExtensionContext, setExtensionContext } from "../src/context.ts";
import { continuousTargetActuator } from "../src/live/continuous-target-actuator.ts";
import {
  hostModulators,
  stopHostModulatorLoop,
  tickHostModulators,
  updateHostModulator,
} from "../src/live/host-modulators.ts";

let handleSeq = 0;

function makeParam(name, min = 0, max = 1) {
  const param = {
    name,
    min,
    max,
    isQuantized: false,
    value: (min + max) / 2,
    writes: [],
    getValue: async () => param.value,
    setValue: async (value) => { param.value = value; param.writes.push(value); },
  };
  return param;
}

function makeTrack(name, { devices = [] } = {}) {
  const volume = makeParam("Volume");
  return {
    name,
    handle: { id: BigInt(++handleSeq) },
    devices,
    mixer: { volume, panning: makeParam("Pan", -1, 1), sends: [makeParam("Send A")] },
    mute: false,
    solo: false,
    arm: false,
  };
}

function openSong(tracks) {
  const song = {
    tempo: 120,
    tracks,
    returnTracks: [],
    mainTrack: makeTrack("Main"),
    scenes: [],
    cuePoints: [],
  };
  setExtensionContext({ application: { song } });
  return song;
}

function reset() {
  continuousTargetActuator.cancel();
  controlMappings.clear();
  safeInputRegistry.clear();
  lastMappedValues.clear();
  eventModesState.clear();
  hostModulators.clear();
  stopHostModulatorLoop();
  stopSmoothTimer();
  clearExtensionContext();
}

test.afterEach(reset);

/** Let the actuator hand its value to the fake Live parameter. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 40));

/**
 * A FREE LFO on a modulator slot, frozen at a known phase.
 *
 * The loop is stopped right after the configuration so the phase only moves
 * with the ticks the test asks for: the value is then the sine at 0.55 of a
 * cycle, 0.5 + 0.5 * sin(2 * PI * 0.55) = 0.3454915...
 */
async function runLfo(ticks) {
  updateHostModulator("phone", {
    kind: "lfo",
    name: "toggle-1",
    active: true,
    rate: 1,
    depth: 1,
    syncMode: "free",
  });
  stopHostModulatorLoop();
  for (const time of ticks) await tickHostModulators(time);
  await settle();
}

test("Clear All parks the parameter a running modulator was driving at 0", async () => {
  const param = makeParam("Cutoff");
  const track = makeTrack("Synth", { devices: [{ name: "A", parameters: [param] }] });
  openSong([track]);
  controlMappings.set("toggle-1", [{
    type: "device_param", trackIndex: 0, deviceIndex: 0, paramIndex: 0,
  }]);

  await runLfo([0, 200]);
  const driven = param.value;
  assert.ok(
    Math.abs(driven - 0.3454915) < 0.0005,
    `the modulator did not drive the parameter as expected (${driven})`,
  );

  await commands.clearMappings.handler({});
  await settle();

  assert.equal(
    param.value,
    0,
    `Clear All left the modulator's parameter at ${param.value}: the modulator was stopped ` +
      `but its target was never parked at 0`,
  );
});

test("Clear All parks the parameter when Live takes 15 ms to accept a write", async () => {
  // The park is handed to the actuator, which writes on its own clock. With
  // a slow Live the mapping set used to be cleared while that write was
  // still queued, and the queued write was then dropped.
  for (let round = 0; round < 5; round += 1) {
    reset();
    const param = makeParam("Cutoff");
    param.setValue = async (value) => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      param.value = value;
      param.writes.push(value);
    };
    const track = makeTrack("Synth", { devices: [{ name: "A", parameters: [param] }] });
    openSong([track]);
    controlMappings.set("toggle-1", [{
      type: "device_param", trackIndex: 0, deviceIndex: 0, paramIndex: 0,
    }]);

    await runLfo([0, 200]);
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.ok(Math.abs(param.value - 0.3454915) < 0.0005, `round ${round}: not driven (${param.value})`);

    // Two more values leave for Live, and Clear All arrives while Live is
    // still accepting them, a little later each round.
    await tickHostModulators(300);
    await tickHostModulators(340);
    await tickHostModulators(380);
    await new Promise((resolve) => setTimeout(resolve, round * 4));
    await commands.clearMappings.handler({});
    await new Promise((resolve) => setTimeout(resolve, 120));

    assert.equal(param.value, 0, `round ${round}: Clear All left the parameter at ${param.value}`);
  }
});

test("Clear All does not wait for a fader that is moving when no modulator runs, or one on another parameter", async () => {
  for (const withModulator of [false, true]) {
    reset();
    const cutoff = makeParam("Cutoff");
    const track = makeTrack("Synth", { devices: [{ name: "A", parameters: [cutoff] }] });
    openSong([track]);
    controlMappings.set("fader-1", [{ type: "mixer_volume", trackIndex: 0, smooth: 0.5 }]);
    if (withModulator) {
      controlMappings.set("toggle-1", [{ type: "device_param", trackIndex: 0, deviceIndex: 0, paramIndex: 0 }]);
      await runLfo([0, 200]);
    }
    // A smoothed fader in motion: every frame restarts its ramp.
    const { applyMapping } = await import("../src/live/mappings.ts");
    let value = 0.2;
    const stream = setInterval(() => { value += 0.01; void applyMapping("phone", "fader-1", value); }, 33);
    await new Promise((resolve) => setTimeout(resolve, 150));

    const startedAt = Date.now();
    await commands.clearMappings.handler({});
    const took = Date.now() - startedAt;
    clearInterval(stream);
    await settle();

    assert.ok(took < 300, `modulator ${withModulator}: Clear All took ${took} ms`);
    if (withModulator) assert.equal(cutoff.value, 0);
  }
});

// Last in the file: its write never returns, and the actuator keeps counting it as in flight.
test("Clear All still answers when Live never accepts a write", async () => {
  const param = makeParam("Cutoff");
  const track = makeTrack("Synth", { devices: [{ name: "A", parameters: [param] }] });
  openSong([track]);
  controlMappings.set("toggle-1", [{
    type: "device_param", trackIndex: 0, deviceIndex: 0, paramIndex: 0,
  }]);
  await runLfo([0, 200]);
  param.setValue = () => new Promise(() => {});
  await tickHostModulators(340);

  const startedAt = Date.now();
  const result = await commands.clearMappings.handler({});
  const took = Date.now() - startedAt;

  assert.equal(result.cleared, 1);
  assert.equal(controlMappings.size, 0);
  assert.ok(took < 2000, `Clear All took ${took} ms`);
});
