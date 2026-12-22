// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
//
// A pad mapped to Jump to Cue has to jump on a tap. The tester's report on the
// real LUNA (18/12/2026): the Test button of the mapping jumped, the pad did
// nothing, stopped or playing. A pad in mode A starts at zero and rises with
// the drag, so a tap sent no value and the 0.5 threshold of the jump was never
// crossed. This test presses the real pad (controls.js + mode-engine.js) and
// feeds what it emits to the real engine (src/live/cue-jump.ts).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';

const here = import.meta.dirname;

function makeElement(dataset = {}) {
  const listeners = {};
  const classes = new Set();
  return {
    dataset, listeners,
    style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
    classList: {
      add(...names) { names.forEach((name) => classes.add(name)); },
      remove(...names) { names.forEach((name) => classes.delete(name)); },
      toggle() { return false; },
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

/** The real pads of the phone page, with what they emit collected in order. */
function loadPads() {
  const pads = Array.from({ length: 12 }, (_, i) => makeElement({ name: `pad-${i + 1}` }));
  const emitted = [];
  let now = 0;
  let rafCallbacks = [];
  const storage = new Map();
  const context = {
    document: {
      body: { dataset: {} },
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: (selector) => (selector === '.pad' ? pads : []),
      addEventListener() {},
    },
    navigator: { vibrate() {} },
    performance: { now: () => now },
    Date: { now: () => 100000 + now },
    requestAnimationFrame(cb) { rafCallbacks.push(cb); },
    cancelAnimationFrame() {},
    addEventListener() {}, dispatchEvent() {},
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    setTimeout() {}, clearTimeout() {}, setInterval() {},
    localStorage: { getItem: (key) => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
    onControl(ctrl) { emitted.push({ name: ctrl.name, value: ctrl.value }); },
    onModulatorState() {},
  };
  context.window = context;
  for (const file of ['control-config.js', 'mode-engine.js', 'xy-engine.js', 'controls.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(here, file), 'utf8'), context, { filename: file });
  }
  return {
    context, pads, emitted,
    tick(at) { now = at; const callbacks = rafCallbacks; rafCallbacks = []; callbacks.forEach((cb) => cb()); },
  };
}

const pointer = (clientY = 100) => ({ pointerId: 1, clientX: 50, clientY, button: 0, preventDefault() {} });

/** The real Jump to Cue engine of the host, with the jumps it asks for. */
function loadEngine() {
  const source = fs.readFileSync(path.join(here, '../../src/live/cue-jump.ts'), 'utf8');
  const jumps = [];
  const song = { cuePoints: [{ name: 'Verse', time: 8 }, { name: 'Chorus', time: 16 }] };
  const Engine = vm.runInNewContext(`${stripTypeScriptTypes(source)
    .replace(/^import [^;]+;/gm, '').replace(/^export /gm, '')}\nCueJumpEngine`, {
    getExtensionContext: () => ({ application: { song } }),
    isBinaryControl: () => true,
    oscTransport: {
      state: { available: true, connected: true },
      jumpToLocator: (name) => jumps.push(name), play: () => jumps.push('play'),
    },
  });
  const engine = new Engine();
  const target = { type: 'cue_jump', cue: { name: 'Chorus', time: 16 } };
  const table = new Map([['pad-1', [target]]]);
  engine.configure({ mappings: () => table, broadcast() {} });
  return { engine, target, jumps };
}

/** Send every value the pad emitted to the engine, as the host does. */
async function deliver(app, host) {
  for (const { name, value } of app.emitted.splice(0)) {
    if (name !== 'pad-1') continue;
    await host.engine.handleInput({ clientId: 'phone', control: 'pad-1', targetIndex: 0, target: host.target, value, isDeactivated: false });
  }
}

async function tap(app, host) {
  app.pads[0].listeners.pointerdown(pointer());
  await deliver(app, host);
  app.pads[0].listeners.pointerup(pointer());
  await deliver(app, host);
}

for (const mode of ['A', 'B', 'C', 'D']) {
  test(`three taps on a Jump to Cue pad jump three times in pad mode ${mode}`, async () => {
    const app = loadPads();
    const host = loadEngine();
    // What the host sends with the hello and after every mapping change.
    app.context.actionControls = { 'pad-1': 'shot' };
    app.context.setPadMode(mode);
    for (let i = 0; i < 3; i++) await tap(app, host);
    assert.deepEqual(host.jumps, ['Chorus', 'Chorus', 'Chorus']);
  });
}

test('a held Jump to Cue pad jumps once, and a drag on it neither repeats nor cancels the jump', async () => {
  const app = loadPads();
  const host = loadEngine();
  app.context.actionControls = { 'pad-1': 'shot' };
  app.pads[0].listeners.pointerdown(pointer(100));
  for (const y of [180, 260, 100, 20]) app.pads[0].listeners.pointermove(pointer(y));
  await deliver(app, host);
  assert.deepEqual(host.jumps, ['Chorus']);
  app.pads[0].listeners.pointerup(pointer(20));
  await deliver(app, host);
  assert.deepEqual(host.jumps, ['Chorus']);
});

test('a Trigger Note pad sends a full level on touch in mode A and keeps its own pad mode', () => {
  const app = loadPads();
  app.context.actionControls = { 'pad-2': 'note' };
  const press = (i, type) => app.pads[i].listeners[type](pointer());
  press(1, 'pointerdown');
  assert.equal(app.emitted.at(-1).value, 1, 'the touch crosses the note threshold');
  press(1, 'pointerup');
  assert.equal(app.emitted.at(-1).value, 0, 'the release ends the note');
  // A Touch level the user chose for this pad still wins.
  app.context.RcControlConfig.set('pad-2', { padTouchValue: 0.25 });
  press(1, 'pointerdown');
  assert.equal(app.emitted.at(-1).value, 0.25);
  press(1, 'pointerup');
  // Toggle keeps its meaning for a note: one tap on, the next one off.
  app.context.RcControlConfig.set('pad-2', { mode: 'C', padTouchValue: null });
  press(1, 'pointerdown'); press(1, 'pointerup');
  assert.equal(app.emitted.at(-1).value, 1);
  press(1, 'pointerdown'); press(1, 'pointerup');
  assert.equal(app.emitted.at(-1).value, 0);
});

test('a pad with no action mapping keeps the expression gesture: zero on touch, the drag sets the level', () => {
  const app = loadPads();
  app.context.actionControls = { 'pad-1': 'shot' };
  const pad = app.pads[2];
  pad.listeners.pointerdown(pointer(100));
  assert.equal(app.emitted.at(-1).value, 0);
  pad.listeners.pointermove(pointer(25));
  assert.equal(app.emitted.at(-1).value, 0.5);
  pad.listeners.pointerup(pointer(25));
  assert.equal(app.emitted.at(-1).value, 0);
});
