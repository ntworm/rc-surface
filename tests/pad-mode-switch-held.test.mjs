// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPhone, pointer } from './phone-harness.mjs';

for (const mode of ['B', 'C', 'D']) {
  test(`a pad held through a switch to mode ${mode} is at zero on the host and dark on the phone`, () => {
    const phone = loadPhone();
    const sent = [];
    phone.context.onControl = (control) => { if (control.name === 'pad-1') sent.push(control.value); };
    phone.context.setPadMode('A');
    const pad = phone.pads[0];
    pad.listeners.pointerdown(pointer());
    pad.listeners.pointermove(pointer(1, 20));
    assert.ok(sent.at(-1) > 0, 'the held pad sends a level');
    phone.context.setPadMode(mode);
    assert.equal(sent.at(-1), 0);
    for (const name of ['active', 'latched', 'toggled', 'burst']) assert.equal(pad.classList.contains(name), false, name);
  });
}
