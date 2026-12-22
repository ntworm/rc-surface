// Regression: two short drags on a fader or knob whose touches began less than 300 ms apart were read as
// a double tap. The control jumped to its reset value (a volume fader to 85%) and the second drag was
// ignored: every pointerdown armed the double tap, whether the touch moved or not.
// A double tap is two touches that both end where they began; it still resets (docs/USER-GUIDE.md, Faders).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const here = import.meta.dirname;

function loadControl(kind) {
  const name = `${kind}-1`;
  const classes = new Set();
  const part = () => ({ style: { setProperty() {} } });
  const parts = { '.fader-thumb': part(), '.fader-fill': part(), '.knob-dial': part() };
  const el = Object.assign(new EventTarget(), {
    dataset: { name },
    style: { setProperty() {} },
    classList: { contains: (n) => classes.has(n), add: (n) => classes.add(n), remove: (n) => classes.delete(n) },
    setPointerCapture() {},
    setAttribute() {},
    querySelector: (selector) => parts[selector] || null,
  });
  const emitted = [];
  let now = 1000;
  const context = {
    document: {
      readyState: 'complete', body: { dataset: {} },
      addEventListener() {}, getElementById: () => null, querySelector: () => null,
      querySelectorAll: (selector) => ((kind === 'fader' && selector === '.fader:not(.bipolar)')
        || (kind === 'knob' && selector === '.knob') ? [el] : []),
    },
    localStorage: { getItem: () => null, setItem() {} },
    Date: class extends Date { static now() { return now; } },
    performance: { now: () => now },
    requestAnimationFrame() {}, cancelAnimationFrame() {},
    setTimeout() { return 1; }, clearTimeout() {}, setInterval() {}, clearInterval() {},
    addEventListener() {}, dispatchEvent() {},
    onControl(message) { emitted.push({ ...message }); },
  };
  context.window = context;
  for (const file of ['mode-engine.js', 'xy-engine.js', 'controls.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(here, file), 'utf8'), context, { filename: file });
  }
  assert.equal(typeof context.controlSetters[name], 'function', `the real ${kind} was built`);
  const send = (type, pointerId, clientY) => el.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), {
    button: 0, pointerId, pointerType: 'touch', clientX: 50, clientY,
  }));
  return { emitted, send, advance(ms) { now += ms; }, set: (v) => context.controlSetters[name](v) };
}

for (const kind of ['fader', 'knob']) {
  test(`two quick flicks on a ${kind} move it twice and never reset it`, () => {
    const control = loadControl(kind);
    control.set(0.3);
    control.emitted.length = 0;

    // First flick: 10 px up in 120 ms.
    control.send('pointerdown', 1, 100);
    control.advance(60);
    control.send('pointermove', 1, 90);
    control.advance(60);
    control.send('pointerup', 1, 90);
    const afterFirst = control.emitted.at(-1).value;
    assert.ok(Math.abs(afterFirst - (0.3 + 10 / 150)) < 1e-9, `first flick lands at ${afterFirst}`);

    // Second flick starts 220 ms after the first touch began.
    control.advance(100);
    control.send('pointerdown', 2, 90);
    control.advance(60);
    control.send('pointermove', 2, 80);
    control.advance(60);
    control.send('pointerup', 2, 80);

    const values = control.emitted.map((item) => Math.round(item.value * 1000) / 1000);
    const reset = kind === 'fader' ? 0.85 : 0.5;
    assert.ok(!values.includes(reset), `the ${kind} jumped to its reset value ${reset}: sent ${JSON.stringify(values)}`);
    assert.ok(Math.abs(control.emitted.at(-1).value - (0.3 + 20 / 150)) < 1e-9,
      `the second flick is followed: sent ${JSON.stringify(values)}`);
  });
}

for (const kind of ['fader', 'knob']) {
  test(`two real taps on a ${kind} still reset it`, () => {
    const control = loadControl(kind);
    control.set(0.3);
    control.emitted.length = 0;

    control.send('pointerdown', 1, 100);
    control.advance(60);
    control.send('pointerup', 1, 100);
    assert.equal(control.emitted.length, 0, 'one tap changes nothing');
    control.advance(100);
    control.send('pointerdown', 2, 101);
    control.advance(60);
    control.send('pointerup', 2, 101);

    assert.equal(control.emitted.at(-1).value, kind === 'fader' ? 0.85 : 0.5, 'the double tap restores the reset value');
  });

  test(`a tap right after a drag on a ${kind} does not reset it`, () => {
    const control = loadControl(kind);
    control.set(0.3);
    control.send('pointerdown', 1, 100);
    control.advance(60);
    control.send('pointermove', 1, 90);
    control.send('pointerup', 1, 90);
    const afterDrag = control.emitted.at(-1).value;
    control.advance(100);
    control.send('pointerdown', 2, 90);
    control.advance(60);
    control.send('pointerup', 2, 90);
    assert.equal(control.emitted.at(-1).value, afterDrag, 'the drag did not arm a double tap');
  });
}

for (const kind of ['fader', 'knob']) {
  test('two fine drags preserve both changes on a ' + kind, () => {
    const control = loadControl(kind);
    control.set(0.3);
    for (const id of [1, 2]) {
      control.send('pointerdown', id, 100);
      control.send('pointermove', id, 96);
      control.send('pointerup', id, 96);
      control.advance(100);
    }
    assert.ok(Math.abs(control.emitted.at(-1).value - (0.3 + 8 / 150)) < 1e-9);
  });
}

test('lost capture cancels the fader once and permits a new drag', () => {
  const control = loadControl('fader');
  control.set(0.3);
  control.send('pointerdown', 1, 100);
  control.send('lostpointercapture', 1, 100);
  control.send('pointerdown', 2, 100);
  control.send('lostpointercapture', 1, 100);
  control.send('pointermove', 2, 85);
  control.send('pointerup', 2, 85);
  assert.equal(control.emitted.at(-1).value, 0.4);
});
