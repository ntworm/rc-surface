// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0
//
// Regression: a trigger note scheduled for the next bar keeps the wall-clock
// time it was given at the tempo of that moment. A tempo change on the way to
// the bar moves the bar line, and the note must not land on the beat the old
// tempo put it on.
import assert from "node:assert/strict";
import test from "node:test";

import { TriggerNoteClock } from "../src/live/trigger-note-clock.ts";
import { TriggerNoteScheduler } from "../src/live/trigger-note-scheduler.ts";
import { pressReceiverNote } from "../src/live/midi-receiver.ts";

function fakeTimers(startTime = 1000) {
  let currentTime = startTime;
  let nextId = 1;
  const active = new Map();
  const timers = {
    set(fn, ms) {
      const id = nextId++;
      active.set(id, { fn, fireTime: currentTime + ms });
      return id;
    },
    clear(id) { active.delete(id); },
  };
  const now = () => currentTime;
  const advance = async (ms) => {
    const target = currentTime + ms;
    for (;;) {
      let id = null;
      let time = Infinity;
      for (const [key, timer] of active.entries()) {
        if (timer.fireTime <= target && timer.fireTime < time) { id = key; time = timer.fireTime; }
      }
      if (id === null) { currentTime = target; break; }
      currentTime = time;
      const timer = active.get(id);
      active.delete(id);
      timer.fn();
      await new Promise((r) => setImmediate(r));
    }
  };
  return { timers, now, advance };
}

function mockTrack() {
  const packets = [];
  const receiver = {
    name: "RC-Midi-Receiver",
    parameters: [{
      name: "RC MIDI Packet v2", min: 0, max: 4194303, isQuantized: false,
      async setValue(value) {
        packets.push([Math.floor(value / 128) % 128, value % 128]);
      },
    }],
  };
  return { track: { devices: [receiver] }, packets };
}

test('a tempo change on the way to the bar does not let the note land inside the bar', async () => {
  const sys = fakeTimers(1000);
  const clock = new TriggerNoteClock(sys.now);
  clock.updateTransport(true, true, 120, 4, 4);
  clock.observePosition(10.0, 120, 4, 4); // beat 10, the bar line is beat 12

  const { track: midiTrack, packets } = mockTrack();
  const scheduler = new TriggerNoteScheduler(clock, sys.now, sys.timers);
  const feedback = [];
  scheduler.enqueue({
    lane: midiTrack, key: "client-1::pad-1", timing: "bar", durationMs: 80,
    send: () => pressReceiverNote(midiTrack, 48, 100, () => true),
    isCurrent: () => true,
    feedback: (state, targetBeat, reason) => feedback.push({ state, targetBeat, reason }),
  });
  assert.deepEqual(feedback[0], { state: "pending", targetBeat: 12, reason: undefined });

  // The tempo halves while the note waits for the bar.
  await sys.advance(200); // t = 1200
  clock.updateTransport(true, true, 60, 4, 4);
  clock.observePosition(10.4, 60, 4, 4);

  await sys.advance(800); // t = 2000: the time the note was given at 120 BPM
  assert.deepEqual(packets, [],
    "the note must not land on the beat the old tempo put it on");
  assert.deepEqual(feedback.filter((f) => f.state === "sent"), [],
    "no note may go out before the bar line");
});
