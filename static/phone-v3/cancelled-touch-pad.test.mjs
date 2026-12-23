// pad gestures of the phone page, run against the real
// mode-engine.js / control-config.js / controls.js.
//
// Invariants under test:
//   1. The last value of a gesture always reaches Live.
//   2. Nothing sticks after pointercancel, a hidden tab or a reconnect.
//   3. A touch the browser takes away (pointercancel) is not a tap: a latched
//      or toggled control keeps the state it had. The guide states it for the
//      latch (docs/USER-GUIDE.md:686, "A cancelled touch does not reset the
//      latch") and says of the toggle only that "A tap still switches off to
//      zero" (docs/USER-GUIDE.md:687).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const here = import.meta.dirname;
const read = (rel) => fs.readFileSync(path.join(here, rel), 'utf8');

function makeElement(dataset = {}) {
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
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 100, height: 100 }),
    clientHeight: 100,
  };
}

function loadPage({ pads = [] } = {}) {
  const padEls = pads.map((name) => makeElement({ name }));
  const raf = [];
  let now = 0;
  const emitted = [];
  const context = {
    window: null,
    document: {
      readyState: 'complete',
      body: { dataset: {} },
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: (selector) => (selector === '.pad' ? padEls : []),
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
    onModulatorState() {},
  };
  context.window = context;
  for (const file of ['control-config.js', 'mode-engine.js', 'modules/snapshots.js', 'xy-engine.js', 'controls.js']) {
    vm.runInNewContext(read(file), context, { filename: file });
  }
  return { context, padEls, emitted };
}

const pointer = (pointerId, clientY, clientX = 50) => ({
  pointerId, clientX, clientY, button: 0, preventDefault() {},
});

test('pad C: a touch the browser cancels is not a tap, so a lit toggle pad stays on', () => {
  const page = loadPage({ pads: ['pad-1'] });
  page.context.RcControlConfig.set('pad-1', { mode: 'C', padToggleValue: 0.6 });
  const pad = page.padEls[0];
  const send = (type, y = 100) => pad.listeners[type](pointer(1, y));
  const last = () => page.emitted.findLast((control) => control.name === 'pad-1')?.value;

  // A completed tap is a tap: it switches the pad on.
  send('pointerdown');
  send('pointerup');
  assert.equal(last(), 0.6, 'the first tap switches the pad on');

  // The performer puts a finger on the lit pad again. The press of a toggle
  // that is on sends nothing: the switch-off belongs to the release.
  send('pointerdown');
  assert.equal(last(), 0.6, 'the press alone leaves the pad on');

  // The browser takes the touch away before the finger lifts (notification
  // shade, app switch, lock, palm rejection): there is no tap.
  send('pointercancel');
  assert.equal(last(), 0.6, 'a cancelled touch must not switch the pad off');
});
