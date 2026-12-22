// Regression: after a reconnect a latched LFO (toggle in mode B or C) mapped to a LUNA parameter kept
// running in LUNA while the phone showed it OFF, and on any connect an idle toggle lit up as running
// when its mapped parameter happened to sit above 50%. The hello carries `values` read from the mapped
// parameters (getControlValues); for a toggle that reading is where the LFO left the parameter, not the
// gate, and the phone fed it to the toggle's setter with emission suppressed.
// The hello's values now go through applyHostControlValues (app.js), which leaves toggle gates alone;
// the phone re-announces its running modulators on the same hello (controls.js, phone-client-id).
import test from 'node:test';
import assert from 'node:assert/strict';

import { clearExtensionContext, setExtensionContext } from '../src/context.ts';
import { adminSockets, trackedClients } from '../src/server/ws.ts';
import { oscTransport } from '../src/live/osc-transport.ts';
import {
  activeSmooths, controlMappings, eventModesState, hostModulators, lastMappedValues,
  stopHostModulatorLoop, updateHostModulator, clearHostModulatorsForClient, getControlValues,
} from '../src/live/mappings.ts';
import { loadPhone, pointer } from './phone-harness.mjs';

function resetHost() {
  stopHostModulatorLoop();
  for (const map of [controlMappings, lastMappedValues, activeSmooths, eventModesState, hostModulators, trackedClients]) map.clear();
  adminSockets.clear();
  oscTransport.state.available = false; oscTransport.state.connected = false; oscTransport.state.isPlaying = false;
  clearExtensionContext();
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
const hostRuns = (name) => [...hostModulators.values()].some((state) => state.name === name);

function mapToggle(value) {
  const parameter = { min: 0, max: 1, value, setValue(next) { this.value = next; }, getValue() { return this.value; } };
  setExtensionContext({ application: { song: { tempo: 120, tracks: [{ devices: [{ parameters: [parameter] }] }] } } });
  controlMappings.set('toggle-1', [{ type: 'device_param', trackIndex: 0, deviceIndex: 0, paramIndex: 0 }]);
  return parameter;
}

/** What session.js + app.js do with a hello, in their order: announce the session, then apply its values. */
function deliverHello(phone, values) {
  phone.wire.length = 0;
  phone.emit('ableton-rc:phone-client-id', { clientId: 'phone-1', role: 'controller' });
  for (const modulator of phone.modulatorMessages()) updateHostModulator('phone-1', modulator);
  phone.context.applyHostControlValues(values);
}

test('a latched LFO survives a reconnect on both sides: the phone does not switch it off behind LUNA', async () => {
  resetHost();
  mapToggle(0);
  try {
    const phone = loadPhone();
    phone.context.setPadMode('C');
    phone.wire.length = 0;
    phone.toggles[0].listeners.pointerdown(pointer());
    phone.toggles[0].listeners.pointerup(pointer());
    for (const modulator of phone.modulatorMessages()) updateHostModulator('phone-1', modulator);
    assert.equal(phone.context.modulatorStates.get('toggle-1').active, true, 'phone: T1 runs');
    assert.equal(hostRuns('toggle-1'), true, 'LUNA: T1 runs');

    // The connection drops: session.js resets the transient controls, ws.ts stops the client's modulators.
    phone.context.resetTransientControls();
    phone.emit('ableton-rc:phone-ws-close');
    clearHostModulatorsForClient('phone-1');
    await settle();
    assert.equal(phone.context.modulatorStates.get('toggle-1').active, true, 'a mode C toggle stays lit while offline');

    // The phone reconnects: the host reads the mapped parameters for the hello, as sendHello does.
    const values = await getControlValues('phone-1');
    deliverHello(phone, values);

    assert.equal(hostRuns('toggle-1'), true, 'LUNA: the re-announced LFO runs again');
    assert.equal(phone.context.modulatorStates.get('toggle-1').active, true,
      `LUNA runs the LFO but the phone switched T1 off: the hello carried ${JSON.stringify(values)}`);
  } finally {
    resetHost();
  }
});

test('opening the page does not light a mode C toggle because its mapped parameter sits at 80%', async () => {
  resetHost();
  mapToggle(0.8);
  try {
    const phone = loadPhone();
    phone.context.setPadMode('C');
    const values = await getControlValues('phone-1');
    deliverHello(phone, values);
    assert.equal(hostRuns('toggle-1'), false, 'nothing runs in LUNA');
    assert.equal(phone.context.modulatorStates.get('toggle-1').active, false,
      `nobody tapped T1, LUNA runs no modulator, but the phone shows T1 running: the hello carried ${JSON.stringify(values)}`);
  } finally {
    resetHost();
  }
});
