// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
//
// With FREE chosen on the header, AUT records and loops an XY while the DAW
// is stopped. The tester's report on the real LUNA (18/12/2026): LUNA
// stopped, FREE selected, AUT on, tap on the XY: "SYNC needs LUNA playback
// and a fresh clock". The header key only reached the modulators; each XY
// kept an AUT timing of its own, SYNC unless changed in a menu that opens
// with a long press. This test presses the real header key (modules/sync.js)
// and arms through the real controller (xy-automation-controller.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function load({ saved = {} } = {}) {
  let time = 0;
  const socket = { readyState: 1 };
  const button = { listeners: {}, textContent: 'SYNC', className: '', addEventListener(type, cb) { this.listeners[type] = cb; } };
  const stored = new Map([['ableton-rc:v2:xy_automation', JSON.stringify(saved)]]);
  let saves = 0;
  const context = {
    RcXYEngine: { stop() {} },
    document: { hidden: false, getElementById: (id) => (id === 'btn-sync-mode' ? button : null) },
    syncMode: 'sync',
    // LUNA stopped: no playing clock.
    triggerNoteClockSnapshot: { playing: false, valid: false, reason: 'stopped' },
  };
  context.window = context;
  for (const file of ['xy-automation.js', 'xy-automation-controller.js', 'modules/sync.js']) {
    vm.runInNewContext(readFileSync(new URL(file, import.meta.url), 'utf8'), context, { filename: file });
  }
  const api = context.RcXYAutomationController.create({
    now: () => time, connection: () => socket, permitted: () => true,
    clock: () => context.triggerNoteClockSnapshot,
    storage: { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) },
    changed() { saves += 1; }, loss() {},
  });
  context.XYAutomation = api;
  context.RCSurface.setupSync();
  const xy = { 'xy-1': { x: 0, y: 1 }, 'xy-2': { x: 0, y: 1 } };
  for (const name of Object.keys(xy)) api.register(name, xy[name], null, () => {});
  return {
    api, xy, context,
    saves: () => saves,
    pressHeaderKey() { button.listeners.click(); },
    /** Run the page clock for `ms`, moving the XY as a hand would. */
    run(ms, name) { for (const end = time + ms; time <= end; time += 50) { if (name) xy[name].x = (time % 1000) / 1000; api.tick(); } },
  };
}

test('FREE on the header: a tap arms the XY with LUNA stopped, and the loop records and plays', () => {
  const page = load();
  assert.throws(() => page.api.arm('xy-1'), /clock/, 'on SYNC a stopped LUNA still refuses, as before');
  page.pressHeaderKey();
  assert.equal(page.context.syncMode, 'free');
  page.api.arm('xy-1');
  assert.equal(page.api.get('xy-1').stage, 'countdown');
  page.run(14000, 'xy-1'); // 3 s count, 10 s loop
  assert.equal(page.api.get('xy-1').stage, 'playing');
  assert.equal(page.api.get('xy-1').saved.timing, 'free');
  assert.ok(page.api.get('xy-1').saved.points.length >= 4);
});

test('the header key reaches only an XY with no loop: a recorded loop keeps its timing', () => {
  const loop = { timing: 'sync', bars: 2, seconds: 10, points: [0, 0, 65535, 65535] };
  const page = load({ saved: { 'xy-2': loop } });
  page.pressHeaderKey();
  assert.equal(page.api.get('xy-1').saved.timing, 'free');
  assert.deepEqual(JSON.parse(JSON.stringify(page.api.get('xy-2').saved)), loop);
  assert.equal(page.saves(), 1, 'the change is saved with the project once');
  page.pressHeaderKey();
  assert.equal(page.context.syncMode, 'sync');
  assert.equal(page.api.get('xy-1').saved.timing, 'sync', 'back on SYNC the empty XY follows again');
});

test('a timing chosen in the XY menu after the header key is kept until the key is pressed again', () => {
  const page = load();
  page.pressHeaderKey(); // FREE
  page.api.configure('xy-1', { timing: 'sync' });
  assert.equal(page.api.get('xy-1').saved.timing, 'sync');
  assert.throws(() => page.api.arm('xy-1'), /clock/);
});

// Found by the independent review of c8ef0bf.
test('the header key leaves a take in progress alone', () => {
  const page = load();
  page.pressHeaderKey(); // FREE
  page.api.arm('xy-1');
  page.run(5000, 'xy-1'); // counted in, recording
  assert.equal(page.api.get('xy-1').stage, 'recording');
  page.pressHeaderKey(); // back to SYNC, for the modulators
  assert.equal(page.api.get('xy-1').stage, 'recording');
  page.run(9000, 'xy-1');
  assert.equal(page.api.get('xy-1').stage, 'playing');
  assert.equal(page.api.get('xy-1').saved.timing, 'free');
});
