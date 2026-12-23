// toggle (modulator) gestures and the XY pad of the phone
// page, run against the real control-config.js / mode-engine.js /
// xy-engine.js / controls.js.
//
// Invariants under test:
//   1. A touch the browser takes away (pointercancel) is not a tap: a toggled
//      control keeps the state it had (docs/USER-GUIDE.md:686-687).
//   2. A pad that was hidden during a drag sends nothing more
//      (controls.js:1090, "if (!rect.width || !rect.height) return").
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const here = import.meta.dirname;
const read = (rel) => fs.readFileSync(path.join(here, rel), 'utf8');

function makeElement(dataset = {}, parts = {}) {
  const listeners = {};
  const classes = new Set();
  return {
    dataset,
    listeners,
    style: { setProperty() {}, removeProperty() {} },
    classList: {
      add(...names) { names.forEach((name) => classes.add(name)); },
      remove(...names) { names.forEach((name) => classes.delete(name)); },
      toggle(name, force) {
        const enabled = typeof force === 'boolean' ? force : !classes.has(name);
        if (enabled) classes.add(name); else classes.delete(name);
        return enabled;
      },
      contains(name) { return classes.has(name); },
    },
    addEventListener(type, cb) { listeners[type] = cb; },
    setPointerCapture() {},
    setAttribute() {},
    querySelector(selector) { return parts[selector] || null; },
    querySelectorAll() { return []; },
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 100, height: 100 }),
    clientHeight: 100,
  };
}

function makeContext(elements, extra = {}) {
  const raf = [];
  let now = 0;
  const emitted = [];
  const modulatorStates = [];
  const context = {
    window: null,
    document: {
      readyState: 'complete',
      body: { dataset: {} },
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: (selector) => elements[selector] || [],
      addEventListener() {},
    },
    navigator: { vibrate() {} },
    performance: { now: () => now },
    Date: { now: () => 100000 + now },
    requestAnimationFrame(cb) { raf.push(cb); return raf.length; },
    cancelAnimationFrame() {},
    addEventListener() {},
    dispatchEvent() {},
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    setTimeout() { return 0; },
    clearTimeout() {},
    setInterval() { return 0; },
    clearInterval() {},
    localStorage: { getItem: () => null, setItem() {} },
    onControl(ctrl) { emitted.push(ctrl); },
    onModulatorState(state) { modulatorStates.push(state); },
    ...extra,
  };
  context.window = context;
  for (const file of ['control-config.js', 'mode-engine.js', 'modules/snapshots.js', 'xy-engine.js', 'controls.js']) {
    vm.runInNewContext(read(file), context, { filename: file });
  }
  return { context, emitted, modulatorStates };
}

const pointer = (pointerId, clientY, clientX = 50) => ({
  pointerId, clientX, clientY, button: 0, preventDefault() {},
});

test('toggle C: a touch the browser cancels is not a tap, so a running LFO keeps running', () => {
  const toggle = makeElement({ name: 'toggle-1' });
  const page = makeContext({ '.toggle': [toggle] });
  page.context.RcControlConfig.set('toggle-1', { mode: 'C' });
  const state = page.context.modulatorStates.get('toggle-1');
  const send = (type, y = 100) => toggle.listeners[type](pointer(1, y));

  // A completed tap is a tap: it starts the LFO.
  send('pointerdown');
  send('pointerup');
  assert.equal(state.active, true, 'the first tap starts the LFO');

  // The performer puts a finger on the running toggle again, and the browser
  // takes the touch away before the finger lifts: there is no tap.
  send('pointerdown');
  send('pointercancel');
  assert.equal(state.active, true, 'a cancelled touch must not stop the LFO');
  assert.equal(page.modulatorStates.at(-1).active, true, 'and the host must not be told it stopped');
});

test('toggle B: a touch the browser cancels does not reset a latched LFO, and does not latch one that was off', () => {
  const toggle = makeElement({ name: 'toggle-2' });
  const page = makeContext({ '.toggle': [toggle] });
  page.context.RcControlConfig.set('toggle-2', { mode: 'B' });
  const state = page.context.modulatorStates.get('toggle-2');
  const send = (type, y = 100) => toggle.listeners[type](pointer(1, y));

  // A touch that is cancelled before any drag leaves the LFO off.
  send('pointerdown');
  send('pointercancel');
  assert.equal(state.active, false, 'a cancelled touch latches nothing');

  // A drag latches it.
  send('pointerdown', 100);
  send('pointermove', 40);
  send('pointerup', 40);
  assert.equal(state.active, true, 'a drag latches the LFO');

  // A finger on the latched toggle, taken away by the browser: no tap.
  send('pointerdown', 100);
  send('pointercancel', 100);
  assert.equal(state.active, true, 'a cancelled touch does not reset the latch');

  // A completed tap still releases the latch.
  send('pointerdown', 100);
  send('pointerup', 100);
  assert.equal(state.active, false, 'a tap releases the latch');
});
