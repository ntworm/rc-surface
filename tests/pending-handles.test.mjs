// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// The list of pending calls below works as the one in the Extension Host of
// Live 12.4.25b4: an entry whose object was deleted throws on every round.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialize } from '@ableton-extensions/sdk';
import { guardActivation, releaseLostCalls } from '../src/runtime/pending-handles.ts';

const ROOT = 1n, SONG = 2n, MAIN = 3n, MIXER = 4n, MAIN_VOLUME = 5n;
function host() {
  const values = new Map([[MAIN_VOLUME, 0.85], [10n, 0.1], [11n, 0.2]]);
  const connections = new Set(), answers = [];
  const alive = (handle) => {
    if (handle.id > MIXER && !values.has(handle.id)) throw new TypeError('Invalid object reference');
  };
  const send = (handle, answer) => {
    const record = { handle, ready: false, answer: () => { connections.delete(record); answer(); } };
    connections.add(record);
  };
  const dataModel = {
    getRoot: () => ({ id: ROOT }), rootGetSong: () => ({ id: SONG }), songGetMainTrack: () => ({ id: MAIN }),
    trackGetMixerDevice: () => ({ id: MIXER }), mixerdeviceGetVolume: () => ({ id: MAIN_VOLUME }),
    withinTransaction: (fn) => fn(),
    getObjectIsOfClass: (handle, name) => { alive(handle); return name === (handle.id === ROOT ? 'Application' : 'DeviceParameter'); },
    deviceParameterGetInternalValue: (handle, done) => { alive(handle); send(handle, () => done(values.get(handle.id))); },
    deviceParameterSetInternalValue: (handle, value, done) => { alive(handle); send(handle, () => { values.set(handle.id, value); done(); }); },
  };
  return {
    values, connections,
    activation: { initializeExtensionHost: () => ({ commands: {}, dataModel, environment: {}, resources: {}, ui: {} }) },
    /** One look at the Set. `answered` says which objects got their answer. */
    round(answered = () => true) {
      for (const c of connections) { alive(c.handle); if (c.handle.id !== MAIN_VOLUME && answered(c.handle.id)) answers.push(c.answer); }
      for (const answer of answers.splice(0)) answer();
    },
  };
}
function open() {
  const live = host();
  const context = initialize(guardActivation(live.activation), '1.0.0');
  const parameter = (id) => context.getObjectFromHandle({ id }, context.application.constructor.__proto__);
  return { live, parameter };
}

test('a value read of a deleted object is given up and the other calls are answered again', async () => {
  const { live, parameter } = open();
  const gone = parameter(10n), stays = parameter(11n);
  const lost = gone.getValue();
  live.values.delete(10n);
  const other = stays.getValue();
  assert.throws(() => live.round(), /Invalid object reference/);
  assert.equal(releaseLostCalls(), 1);
  await assert.rejects(lost, /left the Set/);
  live.round();
  assert.equal(await other, 0.2);
  assert.equal(gone.handle.id, 10n, 'the handle of the object itself is not touched');
  assert.equal(releaseLostCalls(), 0);
});

test('a value written to a deleted object is given up, and the next write works', async () => {
  const { live, parameter } = open();
  const lost = parameter(10n).setValue(0.5);
  live.values.delete(10n);
  assert.throws(() => live.round(), /Invalid object reference/);
  assert.equal(releaseLostCalls(), 1);
  await assert.rejects(lost, /left the Set/);
  const next = parameter(11n).setValue(0.7);
  live.round();
  await next;
  assert.equal(live.values.get(11n), 0.7);
});

test('a call whose answer was lost in the round that threw does not wait for ever', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { live, parameter } = open();
  const lost = parameter(10n).getValue(), silent = parameter(11n).getValue();
  live.values.delete(10n);
  assert.throws(() => live.round());
  releaseLostCalls();
  await assert.rejects(lost, /left the Set/);
  live.round(() => false);
  t.mock.timers.tick(1000);
  await assert.rejects(silent, /left the Set/);
});

test('nothing is given up while every object is in the Set', async () => {
  const { live, parameter } = open();
  const read = parameter(10n).getValue();
  assert.equal(releaseLostCalls(), 0);
  live.round();
  assert.equal(await read, 0.1);
  assert.equal(live.connections.size, 0);
});
