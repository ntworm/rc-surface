// Claim: tapping SYNC/FREE in the header, or a global A/B/C/D mode button, writes the resting value (the bottom of the range) to every
// LUNA parameter mapped to a toggle, including toggles that are not running and never ran.
// User steps: map T3 (LFO) to a LUNA parameter, leave T3 off, set that parameter by hand in LUNA (or with a
// knob mapped to the same parameter) to 70%. On the phone tap SYNC/FREE in the header, or B (or any other
// mode) in the PERF mode strip.
// Expected: a mode change stops what is running; a parameter whose modulator is off is left alone.
// Actual: both keys announce all eight modulators as inactive, and the host answers every inactive
// announcement, even for a modulator it does not have, with a write of the parked value: the parameter
// jumps from 70% to 0. (controls.js itself notes the hazard at the reconnect path: "an inactive update
// parks an unrelated target at 0".) A snapshot recall and the Deep Sync settings send the same announcements.
import test from 'node:test';
import assert from 'node:assert/strict';

import { clearExtensionContext, setExtensionContext } from '../src/context.ts';
import { adminSockets, trackedClients } from '../src/server/ws.ts';
import { oscTransport } from '../src/live/osc-transport.ts';
import {
  activeSmooths, controlMappings, eventModesState, hostModulators, lastMappedValues,
  stopHostModulatorLoop, updateHostModulator,
} from '../src/live/mappings.ts';
import { loadPhone } from './phone-harness.mjs';

function resetHost() {
  stopHostModulatorLoop();
  for (const map of [controlMappings, lastMappedValues, activeSmooths, eventModesState, hostModulators, trackedClients]) map.clear();
  adminSockets.clear();
  oscTransport.state.available = false; oscTransport.state.connected = false; oscTransport.state.isPlaying = false;
  clearExtensionContext();
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

test('a global mode change leaves the parameter of a toggle that is not running alone', async () => {
  resetHost();
  // The parameter sits at 70%, where the user left it in LUNA.
  const parameter = { min: 0, max: 1, value: 0.7, writes: [], setValue(value) { this.value = value; this.writes.push(value); }, getValue() { return this.value; } };
  setExtensionContext({ application: { song: { tempo: 120, tracks: [{ devices: [{ parameters: [parameter] }] }] } } });
  controlMappings.set('toggle-3', [{ type: 'device_param', trackIndex: 0, deviceIndex: 0, paramIndex: 0 }]);
  try {
    const phone = loadPhone();
    assert.equal(phone.context.modulatorStates.get('toggle-3').active, false, 'T3 is off');
    phone.wire.length = 0;

    // The user taps "B" in the mode strip.
    phone.context.setPadMode('B');
    const sent = phone.modulatorMessages();
    for (const modulator of sent) updateHostModulator('phone-1', modulator);
    await settle();

    assert.deepEqual(parameter.writes, [],
      `the mode change wrote ${JSON.stringify(parameter.writes)} to the parameter of an idle toggle `
      + `(parameter now at ${parameter.value}; the phone announced ${sent.length} modulators, `
      + `${sent.filter((m) => !m.active).length} of them inactive)`);
  } finally {
    resetHost();
  }
});

test('the header SYNC/FREE key leaves the parameter of a toggle that is not running alone', async () => {
  resetHost();
  const parameter = { min: 0, max: 1, value: 0.7, writes: [], setValue(value) { this.value = value; this.writes.push(value); }, getValue() { return this.value; } };
  setExtensionContext({ application: { song: { tempo: 120, tracks: [{ devices: [{ parameters: [parameter] }] }] } } });
  controlMappings.set('toggle-3', [{ type: 'device_param', trackIndex: 0, deviceIndex: 0, paramIndex: 0 }]);
  try {
    const phone = loadPhone();
    assert.equal(typeof phone.syncButton.listeners.click, 'function', 'modules/sync.js wired the header key');
    phone.wire.length = 0;

    // The user taps SYNC -> FREE in the header.
    phone.syncButton.listeners.click({ preventDefault() {} });
    assert.equal(phone.context.syncMode, 'free');
    const sent = phone.modulatorMessages();
    for (const modulator of sent) updateHostModulator('phone-1', modulator);
    await settle();

    assert.deepEqual(parameter.writes, [],
      `SYNC/FREE wrote ${JSON.stringify(parameter.writes)} to the parameter of an idle toggle `
      + `(parameter now at ${parameter.value}; the phone announced ${sent.length} modulators, `
      + `${sent.filter((m) => !m.active).length} of them inactive)`);
  } finally {
    resetHost();
  }
});
