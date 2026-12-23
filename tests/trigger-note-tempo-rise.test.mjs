// Verifier B: an independent check of two claims about the Live side (src/).
//
// Claim 1: a trigger note quantized to the bar is queued; the tempo rises
//          before the bar line; the note goes out long after the bar line
//          although a trigger more than 20 ms late is documented as missed.
// Claim 2: Clear All and Load Preset stop a modulator but leave its parameter
//          where the modulator left it when the Safe loss is "hold".
//
// Every test asserts the behaviour the product documents, so a failure is the
// evidence that confirms a claim and a pass is the evidence that refutes it.
//
// Run with:
//   node --import tsx --test --test-force-exit tests/verif-m4-b.test.mjs

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { TriggerNoteClock, nextTriggerBeat } from "../src/live/trigger-note-clock.ts";
import { TriggerNoteScheduler } from "../src/live/trigger-note-scheduler.ts";
import { pressReceiverNote } from "../src/live/midi-receiver.ts";
import { oscTransport } from "../src/live/osc-transport.ts";
import { trackedClients } from "../src/server/ws.ts";
import { clearExtensionContext, setExtensionContext } from "../src/context.ts";
import { continuousTargetActuator } from "../src/live/continuous-target-actuator.ts";
import {
  applyMapping, commands, controlMappings, eventModesState, lastMappedValues,
  safeInputRegistry, setPresetsDirPath, stopSmoothTimer,
  triggerNoteClock, triggerNoteScheduler,
} from "../src/live/mappings.ts";
import {
  hostModulators, stopHostModulatorLoop, tickHostModulators, updateHostModulator,
} from "../src/live/host-modulators.ts";

// docs/CONTRACTS.md:197 and docs/USER-GUIDE.md:453: a trigger that runs more
// than 20 ms late is dropped as missed, with no catch-up note.
const LATENESS_WINDOW_MS = 20;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ── A fake Live set ────────────────────────────────────────────────────────

let handleSeq = 0;

function fakeParam(name, value = 0.5) {
  const param = {
    name, min: 0, max: 1, isQuantized: false, value, writes: [],
    async getValue() { return param.value; },
    async setValue(next) { param.value = next; param.writes.push(next); },
  };
  return param;
}

function fakeTrack(name, devices = []) {
  return {
    name, handle: { id: BigInt(++handleSeq) }, devices,
    mixer: { volume: fakeParam("Volume"), panning: fakeParam("Pan", 0), sends: [fakeParam("Send A")] },
    mute: false, solo: false, arm: false,
  };
}

/** A track carrying the RC MIDI Receiver that pressReceiverNote looks for. */
function fakeMidiTrack(onPacket = () => {}) {
  const packets = [];
  const receiver = {
    name: "RC-Midi-Receiver",
    parameters: [{
      name: "RC MIDI Packet v2", min: 0, max: 4194303, isQuantized: false,
      async setValue(value) {
        const packet = { note: Math.floor(value / 128) % 128, velocity: value % 128 };
        packets.push(packet);
        onPacket(packet);
      },
    }],
  };
  return { track: fakeTrack("MIDI", [receiver]), packets };
}

function openSong(tracks) {
  const song = {
    tempo: 120, tracks, returnTracks: [], mainTrack: fakeTrack("Main"),
    scenes: [], cuePoints: [],
  };
  setExtensionContext({ application: { song } });
  return song;
}

function resetHost() {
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

// ── Claim 1 ────────────────────────────────────────────────────────────────

/** A clock and a timer queue the test advances by hand. */
function fakeTime(start) {
  let current = start;
  let nextId = 1;
  const queue = new Map();
  return {
    now: () => current,
    timers: {
      set(fn, ms) {
        const id = nextId++;
        queue.set(id, { fn, at: current + Math.max(0, ms) });
        return id;
      },
      clear(id) { queue.delete(id); },
    },
    async advance(ms) {
      const until = current + ms;
      for (;;) {
        let dueId = null;
        let dueAt = Infinity;
        for (const [id, timer] of queue) {
          if (timer.at <= until && timer.at < dueAt) { dueId = id; dueAt = timer.at; }
        }
        if (dueId === null) { current = until; return; }
        current = dueAt;
        const timer = queue.get(dueId);
        queue.delete(dueId);
        timer.fn();
        await new Promise((resolve) => setImmediate(resolve));
      }
    },
  };
}

/**
 * A playing Set, and the two listeners mappings.ts:871-887 runs on every
 * transport message: the clock takes the new position/tempo, the scheduler
 * is told to refresh.
 */
function fakeLiveSet(sys, clock, scheduler, beat, bpm) {
  const live = {
    bpm, beatAt: beat, timeAt: sys.now(),
    beat: () => live.beatAt + (sys.now() - live.timeAt) * live.bpm / 60000,
    pushUpdate() { clock.updateTransport(true, true, live.bpm, 4, 4); scheduler.refresh(); },
    pushPosition() { clock.observePosition(live.beat(), live.bpm, 4, 4); scheduler.refresh(); },
    setTempo(next) {
      live.beatAt = live.beat();
      live.timeAt = sys.now();
      live.bpm = next;
      live.pushUpdate();
      live.pushPosition();
    },
    /** The position poll is answered every 250-500 ms (osc-transport.ts:812-819). */
    streamPositions() {
      const push = () => { live.pushPosition(); sys.timers.set(push, 250); };
      sys.timers.set(push, 250);
    },
  };
  return live;
}

async function queueNoteThenRaiseTempo({ beatAtTap, from = 120, to = 126 }) {
  const sys = fakeTime(1000);
  const clock = new TriggerNoteClock(sys.now);
  const scheduler = new TriggerNoteScheduler(clock, sys.now, sys.timers);
  const live = fakeLiveSet(sys, clock, scheduler, beatAtTap, from);
  live.pushUpdate();
  live.pushPosition();
  live.streamPositions();

  const { track, packets } = fakeMidiTrack();
  const feedback = [];
  let sentAt = null;
  scheduler.enqueue({
    lane: track, key: "phone::pad-1", timing: "bar", durationMs: 80,
    send: () => {
      sentAt = { time: sys.now(), beat: live.beat(), bpm: live.bpm };
      return pressReceiverNote(track, 48, 100, () => true);
    },
    isCurrent: () => true,
    feedback: (state, targetBeat, reason) => feedback.push({ state, targetBeat, reason }),
  });
  assert.equal(feedback[0]?.state, "pending", "the tap must queue the note");
  // The tempo rises 50 ms after the tap, while the note waits for the bar.
  sys.timers.set(() => live.setTempo(to), 50);
  await sys.advance(2600);
  return { targetBeat: feedback[0].targetBeat, outcome: feedback[feedback.length - 1], sentAt, packets };
}

test("claim 1: a Next Bar note pending when the tempo rises is sent within 20 ms of its bar line or dropped as missed", async () => {
  const wrong = [];
  for (const beatAtTap of [8, 9, 10]) {
    const { targetBeat, outcome, sentAt, packets } = await queueNoteThenRaiseTempo({ beatAtTap });
    const label = `bar note tapped at beat ${beatAtTap} for beat ${targetBeat}`;
    if (!sentAt) {
      assert.notEqual(outcome.state, "sent", `${label}: reported sent without a packet`);
      assert.deepEqual(packets, [], `${label}: a packet went out without feedback`);
      continue;
    }
    const lateMs = (sentAt.beat - targetBeat) * 60000 / sentAt.bpm;
    if (lateMs > LATENESS_WINDOW_MS) {
      wrong.push(`${label}: sent ${lateMs.toFixed(1)} ms after its bar line `
        + `(feedback "${outcome.state}", ${packets.length} packet(s), not dropped)`);
    }
  }
  assert.deepEqual(wrong, [], `tempo 120 -> 126 while the note was pending: ${wrong.join("; ")}`);
});

// eslint-disable-next-line max-lines-per-function -- one scenario through the real transport wiring
test("claim 1, real wiring: the transport's own events do not re-time a pending note either", async () => {
  resetHost();
  await triggerNoteScheduler.dispose();

  let live = null;
  const sentPackets = [];
  const { track } = fakeMidiTrack((packet) => {
    sentPackets.push({ ...packet, beat: live ? live.beat() : 0, bpm: live ? live.bpm : 0 });
  });
  openSong([track]);
  controlMappings.set("pad-1", [{
    type: "device_param", trackIndex: 0, deviceIndex: 0, paramIndex: 0,
    mode: "trigger_note", midiNote: "C2", midiVelocity: 100,
    noteTiming: "bar", noteGate: "pulse", noteDurationMs: 80,
  }]);
  const notices = [];
  trackedClients.set("phone", { ws: { readyState: 1, send: (data) => notices.push(JSON.parse(data)) } });

  live = {
    bpm: 120, beatAt: 8, timeAt: performance.now(),
    beat() { return live.beatAt + (performance.now() - live.timeAt) * live.bpm / 60000; },
    pushUpdate() {
      oscTransport.emit("update", {
        isPlaying: true, connected: true, tempo: live.bpm,
        signatureNumerator: 4, signatureDenominator: 4,
      });
    },
    pushPosition() {
      oscTransport.emit("position", {
        beat: live.beat(), tempo: live.bpm, signatureNumerator: 4, signatureDenominator: 4,
      });
    },
    setTempo(next) {
      live.beatAt = live.beat();
      live.timeAt = performance.now();
      live.bpm = next;
    },
  };
  live.pushUpdate();
  live.pushPosition();
  const stream = setInterval(live.pushPosition, 250);
  try {
    // The phone presses a pad mapped to a Next Bar trigger note.
    await applyMapping("phone", "pad-1", 1);
    const queued = notices.find((n) => n.type === "trigger_note_state" && n.state === "pending");
    assert.ok(queued, "the pad press must queue a Next Bar note");
    const targetBeat = queued.targetBeat;
    assert.equal(targetBeat, nextTriggerBeat(8, "bar", 4));

    const rise = setTimeout(() => {
      live.setTempo(126);
      live.pushUpdate();
      live.pushPosition();
    }, 50);
    const finalState = () => notices.find((n) => n.type === "trigger_note_state"
      && ["sent", "missed", "cancelled", "unavailable", "error"].includes(n.state));
    const deadline = performance.now() + 2600;
    while (!finalState() && performance.now() < deadline) await sleep(5);
    clearTimeout(rise);

    const outcome = finalState();
    assert.ok(outcome, "the pending note must reach a final state");
    if (outcome.state === "sent") {
      const noteOn = sentPackets.find((packet) => packet.velocity > 0);
      assert.ok(noteOn, "a sent note must have written a Note-On packet");
      const lateMs = (noteOn.beat - targetBeat) * 60000 / noteOn.bpm;
      assert.ok(lateMs <= LATENESS_WINDOW_MS,
        `real path, tempo 120 -> 126 while pending: the note for beat ${targetBeat} was sent `
        + `${lateMs.toFixed(1)} ms after its bar line (feedback "${outcome.state}", not dropped)`);
    } else {
      assert.deepEqual(sentPackets.filter((packet) => packet.velocity > 0), [],
        `the note ended as "${outcome.state}" but a Note-On packet went out`);
    }
  } finally {
    clearInterval(stream);
    await triggerNoteScheduler.dispose();
    oscTransport.emit("update", {
      isPlaying: false, connected: false, tempo: 120,
      signatureNumerator: 4, signatureDenominator: 4,
    });
    trackedClients.clear();
    resetHost();
  }
});

// ── Claim 2 ────────────────────────────────────────────────────────────────

const settle = () => sleep(60);
const PRESET = "verif-m4-b";

async function withPresetDir(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "rc-verif-m4-b-"));
  await fs.writeFile(path.join(dir, `${PRESET}.json`), JSON.stringify({
    format: "rc-surface-preset", version: 2,
    mappings: { "fader-1": [{ type: "mixer_volume", trackIndex: 0 }] },
    performance: { version: 2, slots: {} },
  }));
  setPresetsDirPath(dir);
  t.after(async () => {
    setPresetsDirPath(null);
    await fs.rm(dir, { recursive: true, force: true });
    resetHost();
  });
}

const stoppers = {
  "switched off by hand": async () => {
    updateHostModulator("phone", { kind: "lfo", name: "toggle-1", active: false, rate: 1, depth: 1, syncMode: "free" });
  },
  "Clear All": async () => { await commands.clearMappings.handler({}); },
  "Load Preset": async () => { await commands.loadPreset.handler({ name: PRESET }); },
};

/** A FREE LFO on toggle-1, ticked by hand to a known point of its cycle. */
async function runModulator() {
  updateHostModulator("phone", { kind: "lfo", name: "toggle-1", active: true, rate: 1, depth: 1, syncMode: "free" });
  stopHostModulatorLoop();
  await tickHostModulators(0);
  await tickHostModulators(200);
  await settle();
}

async function withRunningModulator(target, body) {
  resetHost();
  const param = fakeParam("Cutoff", 0.9);
  openSong([fakeTrack("Synth", [{ name: "A", parameters: [param] }])]);
  controlMappings.set("toggle-1", [{
    type: "device_param", trackIndex: 0, deviceIndex: 0, paramIndex: 0, ...target,
  }]);
  await runModulator();
  assert.ok(Math.abs(param.value - 0.3454915) < 0.001,
    `the modulator must have driven the parameter (it is at ${param.value})`);
  await body(param);
}

test('claim 2: Safe loss "hold" leaves the parameter where the modulator left it, however the modulator stops', async (t) => {
  await withPresetDir(t);
  for (const [name, stop] of Object.entries(stoppers)) {
    await withRunningModulator({ neutralPolicy: "hold" }, async (param) => {
      const driven = param.value;
      const writes = param.writes.length;
      await stop();
      await settle();
      assert.equal(hostModulators.size, 0, `${name}: the modulator must be stopped`);
      assert.equal(param.value, driven,
        `${name}: "hold" must keep the parameter at the value the modulator left (${driven}), it is at ${param.value}`);
      assert.equal(param.writes.length, writes, `${name}: "hold" must not write to Live`);
    });
  }
});

test('claim 2: without "hold" the same three stops park the parameter at 0', async (t) => {
  await withPresetDir(t);
  for (const [name, stop] of Object.entries(stoppers)) {
    await withRunningModulator({}, async (param) => {
      await stop();
      await settle();
      assert.equal(hostModulators.size, 0, `${name}: the modulator must be stopped`);
      assert.equal(param.value, 0, `${name}: the parameter must be parked at 0, it is at ${param.value}`);
    });
  }
});
