// Chrome holds pointermove until the next frame of the screen, so a fader
// that listens only to it sends each position up to a frame late. Where the
// browser has pointerrawupdate, the fader, the knob and the XY pad send the
// value as soon as the screen reports the finger, and still paint once a
// frame, with the pointermove that follows. A browser without it (Safari)
// behaves exactly as before.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const here = import.meta.dirname;

function load(kind, { rawUpdates }) {
  const name = `${kind}-1`;
  const paints = { count: 0 };
  const painted = () => new Proxy({ setProperty() {} }, { set(target, key, value) { if (key === 'top' || key === 'transform' || key === 'left') paints.count += 1; target[key] = value; return true; } });
  const parts = { '.fader-thumb': { style: painted() }, '.fader-fill': { style: { setProperty() {} } }, '.knob-dial': { style: painted() },
    '.xy-dot': { style: painted() }, '.xy-trail-line': { setAttribute() {} } };
  const el = Object.assign(new EventTarget(), {
    dataset: { name }, style: { setProperty() {} },
    classList: { contains: () => false, add() {}, remove() {} },
    setPointerCapture() {}, setAttribute() {},
    getBoundingClientRect: () => ({ ...box }),
    querySelector: (selector) => parts[selector] || null,
  });
  const emitted = [];
  const box = { left: 0, top: 0, width: 200, height: 200 };
  let now = 1000;
  const selectors = { fader: '.fader:not(.bipolar)', knob: '.knob', xy: '.xy-pad' };
  const context = {
    document: {
      readyState: 'complete', body: { dataset: {} },
      addEventListener() {}, getElementById: () => null, querySelector: () => null,
      querySelectorAll: (selector) => (selector === selectors[kind] ? [el] : []),
    },
    localStorage: { getItem: () => null, setItem() {} },
    Date: class extends Date { static now() { return now; } },
    performance: { now: () => now },
    requestAnimationFrame() {}, cancelAnimationFrame() {},
    setTimeout() { return 1; }, clearTimeout() {}, setInterval() {}, clearInterval() {},
    addEventListener() {}, dispatchEvent() {},
    onControl(message) { emitted.push({ ...message }); },
  };
  if (rawUpdates) context.onpointerrawupdate = null;
  context.window = context;
  for (const file of ['mode-engine.js', 'xy-engine.js', 'controls.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(here, file), 'utf8'), context, { filename: file });
  }
  const send = (type, pointerId, clientY, clientX = 50) => el.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), {
    button: 0, pointerId, pointerType: 'touch', clientX, clientY,
  }));
  return { emitted, paints, send, box, advance(ms) { now += ms; }, set: (v) => context.controlSetters?.[name]?.(v) };
}
const position = (message) => message.value ?? message.y;

for (const kind of ['fader', 'knob', 'xy']) {
  test(`${kind}: a raw update sends the value at once and the page is painted by the pointermove`, () => {
    const control = load(kind, { rawUpdates: true });
    control.send('pointerdown', 1, 100);
    control.emitted.length = 0; control.paints.count = 0;

    control.send('pointerrawupdate', 1, 90);
    assert.equal(control.emitted.length, 1, 'the value left with the raw update');
    assert.equal(control.paints.count, 0, 'the raw update did not touch the page');
    const sent = position(control.emitted[0]);

    control.send('pointerrawupdate', 1, 80);
    assert.equal(control.emitted.length, 2);
    assert.notEqual(position(control.emitted[1]), sent);
    assert.equal(control.paints.count, 0);

    control.send('pointermove', 1, 80);
    assert.equal(control.emitted.length, 2, 'the pointermove of a position already sent sends nothing');
    assert.ok(control.paints.count >= 1, 'the pointermove painted the position');

    // A fader never repeats a position; the knob and the pad always did.
    if (kind !== 'fader') return;
    const painted = control.paints.count;
    control.send('pointermove', 1, 80);
    assert.equal(control.emitted.length, 2);
    assert.equal(control.paints.count, painted, 'a position already painted is not painted again');
  });

  test(`${kind}: a finger that lifts before the frame leaves the page on the last value`, () => {
    const control = load(kind, { rawUpdates: true });
    control.send('pointerdown', 1, 100);
    control.paints.count = 0;
    control.send('pointerrawupdate', 1, 70);
    assert.equal(control.paints.count, 0);
    control.send('pointerup', 1, 70);
    assert.ok(control.paints.count >= 1, 'the release painted what the raw update had sent');
  });

  test(`${kind}: a raw update of another finger, or with no finger down, moves nothing`, () => {
    const control = load(kind, { rawUpdates: true });
    control.emitted.length = 0;
    control.send('pointerrawupdate', 1, 60);
    control.send('pointerdown', 1, 100);
    control.emitted.length = 0;
    control.send('pointerrawupdate', 2, 60);
    assert.equal(control.emitted.length, 0);
  });

  test(`${kind}: a browser without pointerrawupdate sends and paints on pointermove, as before`, () => {
    const control = load(kind, { rawUpdates: false });
    control.send('pointerdown', 1, 100);
    control.emitted.length = 0; control.paints.count = 0;
    control.send('pointerrawupdate', 1, 90);
    assert.equal(control.emitted.length, 0, 'nothing listens to an event the browser does not have');
    control.send('pointermove', 1, 90);
    assert.equal(control.emitted.length, 1);
    assert.ok(control.paints.count >= 1);
  });
}

for (const kind of ['fader', 'knob']) {
  test(`${kind}: raw updates that do not move the finger still leave a double tap a double tap`, () => {
    const control = load(kind, { rawUpdates: true });
    control.set(0.3);
    for (const pointer of [1, 2]) {
      control.send('pointerdown', pointer, 100);
      control.send('pointerrawupdate', pointer, 100);
      control.advance(40);
      control.send('pointerup', pointer, 100);
      control.advance(60);
    }
    assert.notEqual(control.emitted.at(-1).value, 0.3, 'the double tap reset the control');
  });

  test(`${kind}: a drag seen only by raw updates is a drag, never half of a double tap`, () => {
    const control = load(kind, { rawUpdates: true });
    control.set(0.3);
    for (const pointer of [1, 2]) {
      control.send('pointerdown', pointer, 100);
      control.send('pointerrawupdate', pointer, 92);
      control.send('pointermove', pointer, 92);
      control.advance(40);
      control.send('pointerup', pointer, 92);
      control.advance(60);
    }
    const last = control.emitted.at(-1).value;
    assert.ok(last > 0.3 + 0.05, `two flicks moved the control twice, it is at ${last}`);
  });
}

test('xy: a pad that moved or changed size during the drag is measured again with the frame', () => {
  const control = load('xy', { rawUpdates: true });
  control.send('pointerdown', 1, 100, 100);
  Object.assign(control.box, { left: 100, width: 400 });
  control.emitted.length = 0;
  control.send('pointerrawupdate', 1, 100, 200);
  control.send('pointermove', 1, 100, 200);
  assert.equal(control.emitted.at(-1).x, 0.25, 'the pointermove sent the position in the box of this frame');
  control.send('pointerrawupdate', 1, 100, 300);
  assert.equal(control.emitted.at(-1).x, 0.5, 'and the raw moves that follow read that box');
});

test('xy: a pad that was hidden during the drag sends nothing more', () => {
  const control = load('xy', { rawUpdates: true });
  control.send('pointerdown', 1, 100, 100);
  Object.assign(control.box, { width: 0, height: 0 });
  control.send('pointermove', 1, 90, 110);
  control.emitted.length = 0;
  control.send('pointerrawupdate', 1, 80, 120);
  control.send('pointermove', 1, 80, 120);
  assert.equal(control.emitted.length, 0);
});
