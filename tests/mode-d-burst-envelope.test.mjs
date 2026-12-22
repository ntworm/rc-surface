// Regression: the attack/release envelope of a mode D burst on a toggle (LFO or Square) never reached
// LUNA. The phone computed the burst window, but the sender in app.js dropped burstDurationMs and
// burstAttackMs from the wire message, so the host ran the burst at full depth from the first value and
// cut it hard at the end. The guide promises: "An LFO or Square opens its depth over the attack and
// closes it over the release."
import test from 'node:test';
import assert from 'node:assert/strict';

import { clearExtensionContext, setExtensionContext } from '../src/context.ts';
import { adminSockets, trackedClients } from '../src/server/ws.ts';
import { oscTransport } from '../src/live/osc-transport.ts';
import {
  activeSmooths, controlMappings, eventModesState, hostModulators, lastMappedValues,
  stopHostModulatorLoop, tickHostModulators, updateHostModulator,
} from '../src/live/mappings.ts';
import { loadPhone, pointer } from './phone-harness.mjs';

test.beforeEach((t) => t.mock.method(Date, 'now', () => 0));

function resetHost() {
  stopHostModulatorLoop();
  for (const map of [controlMappings, lastMappedValues, activeSmooths, eventModesState, hostModulators, trackedClients]) map.clear();
  adminSockets.clear();
  oscTransport.state.available = false; oscTransport.state.connected = false; oscTransport.state.isPlaying = false;
  clearExtensionContext();
}

test('a mode D tap on a toggle reaches the host with its burst window, and the host opens the depth over the attack', async () => {
  resetHost();
  const applied = [];
  setExtensionContext({ application: { song: { tempo: 120, tracks: [{ devices: [{ parameters: [
    { min: 0, max: 1, setValue(value) { applied.push(value); } },
  ] }] }] } } });
  controlMappings.set('toggle-1', [{ type: 'device_param', trackIndex: 0, deviceIndex: 0, paramIndex: 0 }]);
  try {
    const phone = loadPhone();
    phone.context.RcControlConfig.set('toggle-1', { mode: 'D', syncMode: 'free' });
    phone.wire.length = 0;
    phone.toggles[0].listeners.pointerdown(pointer());
    const sent = phone.modulatorMessages().at(-1);
    assert.equal(sent?.active, true, 'the tap started the burst');

    // The host receives exactly what the phone put on the wire.
    updateHostModulator('phone-1', sent);
    await tickHostModulators(4);
    const first = applied[0];
    assert.ok(first > 0.45,
      `4 ms into a 70 ms attack the depth must still be nearly closed (value near 0.5), but LUNA received ${first}; `
      + `burst fields on the wire: burstDurationMs=${sent.burstDurationMs}, burstAttackMs=${sent.burstAttackMs}`);
  } finally {
    resetHost();
  }
});

test('control: the same message WITH the burst window the phone computed gives the enveloped value', async () => {
  resetHost();
  const applied = [];
  setExtensionContext({ application: { song: { tempo: 120, tracks: [{ devices: [{ parameters: [
    { min: 0, max: 1, setValue(value) { applied.push(value); } },
  ] }] }] } } });
  controlMappings.set('toggle-1', [{ type: 'device_param', trackIndex: 0, deviceIndex: 0, paramIndex: 0 }]);
  try {
    const phone = loadPhone();
    phone.context.RcControlConfig.set('toggle-1', { mode: 'D', syncMode: 'free' });
    phone.toggles[0].listeners.pointerdown(pointer());
    const sent = phone.modulatorMessages().at(-1);
    const shape = phone.context.resolveBurstShape('toggle-1');
    updateHostModulator('phone-1', { ...sent, burstDurationMs: shape.durationMs, burstAttackMs: shape.attackMs });
    await tickHostModulators(4);
    assert.ok(applied[0] > 0.45, `enveloped first value: ${applied[0]}`);
  } finally {
    resetHost();
  }
});
