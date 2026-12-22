// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
//
// A snapshot stores and restores where the mapped parameters really are, not
// where the picture of them happens to sit on the phone.
//
// The tester's report on the real LUNA (18/12/2026): fader 3 mapped to Song
// Tempo and never moved, session at 120 BPM, snapshot captured, tempo changed
// to 118, recall: 258 BPM. The fader still sat at its CFG reset position 0.85,
// and 0.85 of 20..300 is 258. The same happened to any parameter: a fader
// mapped to a volume of 0.5 wrote 0.85 on recall. So the surface asks the host
// for the real positions (command getControlValues) before it captures or
// recalls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('./modules/snapshots.js', import.meta.url), 'utf8');

/**
 * The snapshot module with a stand-in for the page around it: local control
 * positions, the setters that write to the host, and a host that answers
 * getControlValues with `host` (or never answers, with `answers: false`).
 */
function build({ local, host, answers = true, connected = true, physics = [] }) {
  let now = 0;
  let frame = null;
  const timers = [];
  const written = [];
  const commands = [];
  const window = {
    currentControlStates: { ...local },
    controlSetters: Object.fromEntries(Object.keys(local).map((name) => [name, (value) => {
      window.currentControlStates[name] = value;
      written.push([name, Math.round(value * 1000) / 1000]);
    }])),
    // app.js: moves controls to values that came from the host, without sending them back.
    applyRemoteControlValues(values) {
      for (const [name, value] of Object.entries(values)) window.currentControlStates[name] = value;
    },
    sendPhoneCommand(cmd, args, cb) {
      commands.push(cmd);
      if (!connected) { cb({ ok: false, error: 'Not connected to server' }); return false; }
      if (answers) queueMicrotask(() => cb({ ok: true, result: { values: { ...host } } }));
      return true;
    },
    RcControlConfig: { get: (name, key, fallback) => (key === 'behavior' && physics.includes(name) ? 'physics' : fallback) },
  };
  // setupSnapshots() wires the real Clear Slots handler to this element.
  const elements = {};
  const document = {
    getElementById: (id) => elements[id] ?? null,
    querySelectorAll: () => [],
    querySelector: () => null,
  };
  vm.runInNewContext(source, {
    window, document,
    Date: { now: () => now },
    setTimeout(callback, ms) { timers.push({ callback, ms }); return timers.length; },
    clearTimeout(id) { if (timers[id - 1]) timers[id - 1].callback = null; },
    requestAnimationFrame(callback) { frame = callback; return 1; },
    queueMicrotask,
  });
  const api = window.RCSurface.snapshots;
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  return {
    window, api, written, commands, timers, settle,
    async capture(slot = 0) { api.setSnapshotCaptureMode(true); api.handleSnapshotSlot(slot); await settle(); },
    async recall(slot = 0) { api.handleSnapshotSlot(slot); await settle(); },
    finishMorph() { now += 1000; frame?.(); },
    fireTimers() { for (const timer of timers.splice(0)) timer.callback?.(); },
    wireClear(button) { elements['btn-snapshot-clear'] = button; api.setupSnapshots(); },
  };
}

const tempo = (bpm) => (bpm - 20) / 280;

test('a fader mapped to Song Tempo and never moved captures the session tempo, and the recall restores it', async () => {
  const host = { 'fader-3': tempo(120) };
  const page = build({ local: { 'fader-3': 0.85 }, host });
  await page.capture();
  assert.equal(page.api.getSnapshots()[0]['fader-3'], tempo(120), 'the snapshot holds 120 BPM, not the fader position');

  host['fader-3'] = tempo(118); // the tester changed the tempo in LUNA
  page.written.length = 0;
  await page.recall();
  page.finishMorph();
  const bpm = Math.round(20 + page.written.at(-1)[1] * 280);
  assert.equal(bpm, 120);
});

test('a fader mapped to a volume captures the volume: recall never writes the untouched position', async () => {
  const host = { 'fader-2': 0.5 };
  const page = build({ local: { 'fader-2': 0.85 }, host });
  await page.capture();
  host['fader-2'] = 0.3;
  page.written.length = 0;
  await page.recall();
  page.finishMorph();
  assert.deepEqual(page.written.at(-1), ['fader-2', 0.5]);
});

test('a recall starts from where the parameter is, with no sweep from a stale fader position', async () => {
  const host = { 'fader-2': 0.5 };
  const page = build({ local: { 'fader-2': 0.5 }, host });
  await page.capture();
  // The volume was moved in the DAW to 0.2; the fader on the phone still shows 0.9.
  host['fader-2'] = 0.2;
  page.window.currentControlStates['fader-2'] = 0.9;
  page.written.length = 0;
  await page.recall();
  assert.deepEqual(page.written[0], ['fader-2', 0.2], 'the first value written is the real one');
  page.finishMorph();
  assert.ok(page.written.every(([, value]) => value >= 0.2 && value <= 0.5), JSON.stringify(page.written));
});

test('only controls that hold a position follow the host: pads, modulators and an XY in physics keep their own', async () => {
  const local = { 'pad-1': 0, 'toggle-1': 0, 'knob-4': 0.1, 'xy-1.x': 0.5, 'xy-2.x': 0.5 };
  const host = { 'pad-1': 0.7, 'toggle-1': 0.7, 'knob-4': 0.7, 'xy-1.x': 0.7, 'xy-2.x': 0.7 };
  const page = build({ local, host, physics: ['xy-2'] });
  await page.capture();
  const snap = page.api.getSnapshots()[0];
  assert.deepEqual(
    { pad: snap['pad-1'], toggle: snap['toggle-1'], knob: snap['knob-4'], xy1: snap['xy-1.x'], xy2: snap['xy-2.x'] },
    { pad: 0, toggle: 0, knob: 0.7, xy1: 0.7, xy2: 0.5 },
  );
});

test('with no connection the snapshot is taken at once from the phone', async () => {
  const page = build({ local: { 'fader-2': 0.85 }, host: {}, connected: false });
  page.api.setSnapshotCaptureMode(true);
  page.api.handleSnapshotSlot(0);
  assert.equal(page.api.getSnapshots()[0]['fader-2'], 0.85);
});

test('a host that does not answer delays a recall by 200 ms at most, then the recall runs', async () => {
  const page = build({ local: { 'fader-2': 0.85 }, host: {}, answers: false });
  page.api.setSnapshotCaptureMode(true);
  page.api.handleSnapshotSlot(0);
  page.fireTimers();
  assert.equal(page.api.getSnapshots()[0]['fader-2'], 0.85, 'the capture falls back to the phone');
  page.window.currentControlStates['fader-2'] = 0.4;
  page.written.length = 0;
  page.api.handleSnapshotSlot(0);
  assert.equal(page.written.length, 0, 'the recall waits for the host');
  // The only wait the recall adds (the 1500 ms timer is the SAVED flash of the capture).
  assert.deepEqual(page.timers.filter((timer) => timer.callback && timer.ms !== 1500).map((timer) => timer.ms), [200]);
  page.fireTimers();
  page.finishMorph();
  assert.deepEqual(page.written.at(-1), ['fader-2', 0.85]);
});

// Found by the independent review of 493cd14: the wait for the host opened a
// window that the instant capture never had.

test('one tap captures one slot: a second tap while the host is silent is a recall, not another capture', async () => {
  const page = build({ local: { 'fader-2': 0.3 }, host: { 'fader-2': 0.3 }, answers: false });
  page.api.setSnapshotCaptureMode(true);
  page.api.handleSnapshotSlot(0);
  assert.equal(page.api.isCaptureMode(), false, 'capture is disarmed by the tap itself');
  page.api.handleSnapshotSlot(1);
  page.fireTimers();
  assert.ok(page.api.getSnapshots()[0], 'slot 1 was captured');
  assert.equal(page.api.getSnapshots()[1], null, 'slot 2 was not');
});

test('Clear Slots is final: a capture or a recall that was waiting for the host does not write afterwards', async () => {
  const clear = { listeners: {}, addEventListener(type, cb) { this.listeners[type] = cb; } };
  const page = build({ local: { 'fader-2': 0.3 }, host: { 'fader-2': 0.3 }, answers: false });
  page.api.setSnapshotCaptureMode(true);
  page.api.handleSnapshotSlot(0);
  page.fireTimers();
  page.wireClear(clear);
  page.written.length = 0;
  page.api.handleSnapshotSlot(0); // a recall, waiting
  page.api.setSnapshotCaptureMode(true);
  page.api.handleSnapshotSlot(1); // a capture, waiting
  clear.listeners.click();
  page.fireTimers();
  assert.equal(page.api.getSnapshots().filter(Boolean).length, 0);
  assert.equal(page.written.length, 0);
});

test('of two recalls waiting for the host only the newer one runs', async () => {
  const page = build({ local: { 'fader-2': 0.1 }, host: { 'fader-2': 0.1 }, answers: false });
  page.api.setSnapshotCaptureMode(true); page.api.handleSnapshotSlot(0); page.fireTimers();
  page.window.currentControlStates['fader-2'] = 0.9;
  page.api.setSnapshotCaptureMode(true); page.api.handleSnapshotSlot(1); page.fireTimers();
  page.written.length = 0;
  page.api.handleSnapshotSlot(0);
  page.api.handleSnapshotSlot(1);
  page.fireTimers();
  page.finishMorph();
  assert.deepEqual(page.written.at(-1), ['fader-2', 0.9]);
});

test('a fader moved while the host answer travels keeps the position of the hand', async () => {
  const page = build({ local: { 'fader-2': 0.2 }, host: { 'fader-2': 0.2 } });
  page.api.setSnapshotCaptureMode(true);
  page.api.handleSnapshotSlot(0);
  page.window.currentControlStates['fader-2'] = 0.8; // dragged before the answer
  await page.settle();
  assert.equal(page.api.getSnapshots()[0]['fader-2'], 0.8);
});
