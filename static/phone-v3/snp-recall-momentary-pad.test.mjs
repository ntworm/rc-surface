// Regression: recalling a snapshot that stored a pad above zero drove a momentary pad (mode A or D) up
// through the morph and left it held with no finger on it: the host received the press and never a
// release, so a mapped note or parameter stayed on until the user found the pad and tapped it. The
// vector morph between snapshot slots did the same. A snapshot captures a held pad whenever the user
// holds one while tapping CAP, or latches one in mode B/C and later switches the surface back to mode A.
// A recall and the vector morph restore positions; a pad that is a gesture is left alone. A latched pad
// (mode B/C) is still restored.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const here = import.meta.dirname;

function makeElement(dataset = {}) {
  const listeners = {};
  const classes = new Set();
  return {
    dataset, listeners, classes,
    style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
    classList: {
      add(...names) { names.forEach((name) => classes.add(name)); },
      remove(...names) { names.forEach((name) => classes.delete(name)); },
      toggle(name, force) { const on = typeof force === 'boolean' ? force : !classes.has(name); if (on) classes.add(name); else classes.delete(name); return on; },
      contains: (name) => classes.has(name),
    },
    addEventListener(type, cb) { listeners[type] = cb; },
    removeEventListener() {},
    setPointerCapture() {}, setAttribute() {},
    querySelector: () => null,
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 100, height: 100 }),
    clientHeight: 100,
  };
}

/** The real pads, mode engine, CFG store and snapshot module of the phone page. */
function loadPage() {
  const pads = Array.from({ length: 12 }, (_, i) => makeElement({ name: `pad-${i + 1}` }));
  const emitted = [];
  // The snapshot vector pad: its canvas never gets a size here, so nothing is drawn.
  const vectorPad = makeElement();
  const vectorCanvas = Object.assign(makeElement(), { getContext: () => ({}) });
  vectorPad.querySelector = (selector) => (selector === '#xy-vector-canvas' ? vectorCanvas : null);
  let now = 0;
  let rafCallbacks = [];
  const storage = new Map();
  const context = {
    document: {
      body: { dataset: {} },
      getElementById: (id) => (id === 'xy-vector-pad' ? vectorPad : null),
      querySelector: () => null,
      querySelectorAll: (selector) => (selector === '.pad' ? pads : []),
      addEventListener() {},
    },
    navigator: { vibrate() {} },
    performance: { now: () => now },
    Date: { now: () => 100000 + now },
    requestAnimationFrame(cb) { rafCallbacks.push(cb); return rafCallbacks.length; },
    cancelAnimationFrame() {},
    addEventListener() {}, dispatchEvent() {},
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    setTimeout() {}, clearTimeout() {}, setInterval() {},
    localStorage: { getItem: (key) => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
    onModulatorState() {},
  };
  context.window = context;
  // Stand-in for the one line of app.js onControl that keeps currentControlStates (app.js:292-294) and
  // for the wire: every value a control publishes is what the host receives.
  context.onControl = (ctrl) => {
    if (ctrl.value !== undefined) context.currentControlStates[ctrl.name] = ctrl.value;
    emitted.push({ name: ctrl.name, value: ctrl.value });
  };
  for (const file of ['modules/snapshots.js', 'control-config.js', 'mode-engine.js', 'xy-engine.js', 'controls.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(here, file), 'utf8'), context, { filename: file });
  }
  return {
    context, pads, emitted, vectorPad,
    snapshots: context.RCSurface.snapshots,
    tick(at) { now = at; const callbacks = rafCallbacks; rafCallbacks = []; callbacks.forEach((cb) => cb()); },
  };
}

const pointer = (pointerId = 1) => ({ pointerId, clientX: 50, clientY: 100, button: 0, preventDefault() {} });
const sentFor = (page, name) => page.emitted.filter((item) => item.name === name).map((item) => item.value);

test('a snapshot recall never leaves a mode A pad held with no finger on it', () => {
  const page = loadPage();
  // What the host tells the phone about a pad mapped only to Trigger Note.
  page.context.actionControls = { 'pad-2': 'note' };
  assert.equal(page.context.getControlMode('pad-2'), 'A');

  // Hold the pad and capture slot 1 with another finger.
  page.pads[1].listeners.pointerdown(pointer());
  assert.equal(sentFor(page, 'pad-2').at(-1), 1, 'the held pad is on');
  page.snapshots.setSnapshotCaptureMode(true);
  page.snapshots.handleSnapshotSlot(0);
  assert.equal(page.snapshots.getSnapshots()[0]['pad-2'], 1, 'the snapshot holds the pressed pad');
  page.pads[1].listeners.pointerup(pointer());
  assert.equal(sentFor(page, 'pad-2').at(-1), 0, 'the release reaches the host');

  // Later: recall slot 1. Nobody touches the pad.
  page.emitted.length = 0;
  page.snapshots.handleSnapshotSlot(0);
  for (let at = 100; at <= 3000; at += 100) page.tick(at);

  const sent = sentFor(page, 'pad-2');
  assert.equal(page.context.getControlMode('pad-2'), 'A', 'the pad is still momentary');
  assert.equal(sent.length ? sent.at(-1) : 0, 0,
    `the recall pressed the momentary pad and never released it: pad-2 received ${JSON.stringify(sent.map((v) => Math.round(v * 100) / 100))}`);
});

test('the vector morph between snapshots never presses a mode A pad', () => {
  const page = loadPage();
  page.context.actionControls = { 'pad-2': 'note' };
  page.pads[1].listeners.pointerdown(pointer());
  page.snapshots.setSnapshotCaptureMode(true);
  page.snapshots.handleSnapshotSlot(0);
  page.pads[1].listeners.pointerup(pointer());
  assert.equal(page.snapshots.getSnapshots()[0]['pad-2'], 1, 'setup: slot 1 holds the pressed pad');

  page.emitted.length = 0;
  // Drag the vector pad into the corner of slot 1.
  page.vectorPad.listeners.pointerdown({ ...pointer(7), clientX: 0, clientY: 0 });
  page.tick(50);
  page.vectorPad.listeners.pointerup({ ...pointer(7), clientX: 0, clientY: 0 });

  assert.deepEqual(sentFor(page, 'pad-2'), [], 'the morph left the momentary pad alone');
});

test('a latched pad (mode C) is still restored by a recall', () => {
  const page = loadPage();
  page.context.setPadMode('C');
  page.pads[1].listeners.pointerdown(pointer());
  page.pads[1].listeners.pointerup(pointer());
  assert.equal(page.context.currentControlStates['pad-2'], 1, 'setup: the pad is latched on');
  page.snapshots.setSnapshotCaptureMode(true);
  page.snapshots.handleSnapshotSlot(0);
  page.context.controlSetters['pad-2'](0);

  page.emitted.length = 0;
  page.snapshots.handleSnapshotSlot(0);
  for (let at = 100; at <= 3000; at += 100) page.tick(at);
  assert.equal(sentFor(page, 'pad-2').at(-1), 1, 'the recall brought the latched pad back');
});
