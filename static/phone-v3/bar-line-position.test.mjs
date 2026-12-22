// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// A time a hair before a bar line is written as the next bar. Live hands such
// times out: a clip without warp ends wherever its audio ends.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const context = vm.createContext({ setTimeout, clearTimeout, Date });
for (const name of ['recording.js', 'recording-takes.js']) {
  vm.runInContext(fs.readFileSync(new URL(`./modules/${name}`, import.meta.url), 'utf8'), context, { filename: name });
}
const labels = {
  'REC position': (time, meter) => { const at = context.RcRecording.beatsToPosition(time, meter); return at.bar + '.' + at.beat; },
  'take list': (time, meter) => context.RcRecordingTakes.positionLabel(time, meter),
};
const HAIR = 0.0001;

// [numerator, denominator, beats of Live in one bar, the last count of the bar]
const METERS = [[4, 4, 4, 4], [3, 4, 3, 3], [6, 8, 3, 6], [7, 8, 3.5, 7], [2, 2, 4, 2], [5, 16, 1.25, 5]];

for (const [name, label] of Object.entries(labels)) {
  for (const [numerator, denominator, bar, last] of METERS) {
    test(`${name}: the bar line of ${numerator}/${denominator}, a hair before, on it and after it`, () => {
      const meter = { numerator, denominator };
      for (const count of [1, 2, 24, 400]) {
        const next = (count + 1) + '.1';
        assert.equal(label(count * bar - HAIR, meter), next, 'a hair before');
        assert.equal(label(count * bar, meter), next, 'on the line');
        assert.equal(label(count * bar + HAIR, meter), next, 'a hair after');
        assert.equal(label(count * bar - 4 / denominator, meter), count + '.' + last, 'the last count stays in its bar');
        assert.equal(label(count * bar - 2 / denominator, meter), count + '.' + (last + 0.5), 'half a count before the line');
      }
    });
  }

  test(`${name}: the count never reaches one past the meter, at any time`, () => {
    for (const [numerator, denominator] of METERS) {
      for (let step = 0; step < 20000; step += 1) {
        const time = step * 0.00371;
        const text = label(time, { numerator, denominator });
        const [, bar, count] = text.match(/^(\d+)\.(.+)$/);
        assert.ok(Number(count) >= 1 && Number(count) < numerator + 1, `${time} in ${numerator}/${denominator} is ${text}`);
        const back = ((Number(bar) - 1) * numerator + Number(count) - 1) * 4 / denominator;
        assert.ok(Math.abs(back - time) <= 0.0021, `${text} is not ${time}`);
      }
    }
  });
}
