// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// A mapping belongs to one Set and to one track of it. Opening a Set that was
// never mapped, or deleting and moving tracks while playing, must not make a
// fader write a track nobody mapped.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { clearExtensionContext, setExtensionContext } from '../src/context.ts';
import {
  activeSmooths, applyMapping, configureMappingStorage, controlMappings, lastMappedValues, loadMappings, saveMappings,
  startHostReconcileTimer, stopHostReconcileTimer,
} from '../src/live/mappings.ts';

let handle = 0;
function track(name) {
  const volume = { name: 'Volume', min: 0, max: 1, value: 0.7, writes: [],
    getValue: async () => volume.value, setValue: async (v) => { volume.value = v; volume.writes.push(v); } };
  return { name, handle: { id: BigInt(++handle) }, devices: [], mixer: { volume, sends: [] } };
}
const song = (...names) => ({ tempo: 120, tracks: names.map(track), returnTracks: [], scenes: [], cuePoints: [] });
const open = (set) => setExtensionContext({ application: { song: set }, environment: {} });
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));
const volumeOf = (trackIndex) => [{ type: 'mixer_volume', trackKind: 'track', trackIndex, takeover: 'jump' }];

let dir;
test.beforeEach(async () => {
  for (const map of [controlMappings, activeSmooths, lastMappedValues]) map.clear();
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rcs-identity-'));
  await configureMappingStorage(dir);
});
test.afterEach(async () => {
  controlMappings.clear();
  clearExtensionContext();
  await fs.rm(dir, { recursive: true, force: true });
});

async function move(value) {
  await applyMapping('phone', 'fader-1', value);
  await settle();
}

test('a Set that was never mapped does not take the mappings of the last one', async () => {
  open(song('Kick', 'Snare', 'Bass'));
  controlMappings.set('fader-1', volumeOf(2));
  await saveMappings();

  const other = song('Lead Vocal', 'Choir', 'Master Tape');
  open(other);
  controlMappings.clear();
  await loadMappings();
  await move(0.2);
  assert.deepEqual(other.tracks.map((t) => t.mixer.volume.writes), [[], [], []], 'a fader mapped in another Set moved this one');
  assert.equal(controlMappings.size, 0);
});

test('two saved copies of one Set open with the mappings that were saved last', async () => {
  open(song('Kick', 'Snare', 'Bass'));
  controlMappings.set('fader-1', volumeOf(0));
  await saveMappings();
  await settle();
  open(song('Kick', 'Snare', 'Bass', 'Keys'));
  controlMappings.set('fader-1', volumeOf(2));
  await saveMappings();

  const third = song('Kick', 'Snare', 'Bass', 'Keys', 'Pad');
  open(third);
  controlMappings.clear();
  await loadMappings();
  await move(0.2);
  assert.deepEqual(third.tracks.map((t) => t.mixer.volume.writes.length > 0), [false, false, true, false, false]);
});

test('a Set whose mapped track was renamed keeps its mapping', async () => {
  open(song('Kick', 'Snare', 'Bass'));
  controlMappings.set('fader-1', volumeOf(1));
  await saveMappings();
  const renamed = song('Kick', 'Snare 2', 'Bass');
  open(renamed);
  controlMappings.clear();
  await loadMappings();
  await move(0.2);
  assert.deepEqual(renamed.tracks.map((t) => t.mixer.volume.writes.length > 0), [false, true, false]);
});

test('a deleted track is not replaced by the other one with its name, and undo brings it back', async () => {
  const set = song('Kick', 'Bass', 'Bass');
  open(set);
  controlMappings.set('fader-1', volumeOf(1));
  await move(0.4);
  set.tracks.splice(1, 1);
  await move(0.9);
  assert.deepEqual(set.tracks.map((t) => t.mixer.volume.writes.length), [0, 0]);
  const back = track('Bass');
  set.tracks.splice(1, 0, back);
  await move(0.6);
  assert.deepEqual(set.tracks.map((t) => t.mixer.volume.writes.length > 0), [false, true, false]);
});

test('the mapping file of a version without profiles still loads', async () => {
  const set = song('Kick', 'Snare');
  open(set);
  await fs.writeFile(path.join(dir, 'surface-v2', 'mappings.json'), JSON.stringify({ 'fader-1': volumeOf(1) }));
  await loadMappings();
  await move(0.2);
  assert.ok(set.tracks[1].mixer.volume.writes.length > 0);
});

for (const trackKind of ['track', 'main']) test(`a device mapping keeps its device when another one is inserted before it (${trackKind})`, async () => {
  const param = () => { const p = { name: 'Freq', min: 0, max: 1, value: 0.5, writes: [], getValue: async () => p.value,
    setValue: async (v) => { p.value = v; p.writes.push(v); } }; return p; };
  const device = (name) => ({ name, handle: { id: BigInt(++handle) }, parameters: [param()] });
  const set = song('Drums'), filter = device('Auto Filter');
  set.mainTrack = track('Main');
  const host = trackKind === 'main' ? set.mainTrack : set.tracks[0];
  host.devices.push(filter);
  open(set);
  controlMappings.set('fader-1', [{ type: 'device_param', trackKind, trackIndex: 0, deviceIndex: 0, paramIndex: 0 }]);
  await move(0.4);
  const eq = device('EQ Eight');
  host.devices.unshift(eq);
  filter.parameters[0].writes.length = 0;
  await move(0.9);
  assert.deepEqual([eq.parameters[0].writes.length, filter.parameters[0].writes.length > 0], [0, true]);
});

test('a deleted track that comes back with undo is written again, and a save meanwhile keeps its name', async () => {
  const set = song('Drums', 'Bass', 'Keys');
  open(set);
  controlMappings.set('fader-1', volumeOf(1));
  await saveMappings();
  set.tracks.splice(1, 1);
  await saveMappings();
  const saved = await Promise.all((await fs.readdir(path.join(dir, 'surface-v2', 'projects'))).filter((f) => f.endsWith('.rcsurface'))
    .map(async (f) => JSON.parse(await fs.readFile(path.join(dir, 'surface-v2', 'projects', f), 'utf8')).mappings['fader-1'][0].signature.trackName));
  assert.deepEqual([...new Set(saved)], ['Bass']);
  const back = track('Bass');
  set.tracks.splice(1, 0, back);
  await move(0.9);
  assert.ok(back.mixer.volume.writes.length > 0);
});

for (const [what, edit, expected] of [
  ['a track is deleted above it', (tracks) => tracks.splice(0, 1), 'Bass'],
  ['a track is inserted above it', (tracks) => tracks.unshift(track('New')), 'Bass'],
  ['it is moved', (tracks) => tracks.unshift(tracks.splice(1, 1)[0]), 'Bass'],
  ['it is deleted', (tracks) => tracks.splice(1, 1), null],
]) {
  test(`a mapped fader keeps its track when ${what}`, async () => {
    const set = song('Drums', 'Bass', 'Keys', 'Vocal');
    const all = [...set.tracks];
    open(set);
    controlMappings.set('fader-1', volumeOf(1));
    await move(0.4);
    assert.ok(all[1].mixer.volume.writes.length > 0, 'the fader reaches its track before the edit');
    for (const t of all) t.mixer.volume.writes.length = 0;
    edit(set.tracks);
    await move(0.9);
    const written = [...new Set([...all, ...set.tracks])].filter((t) => t.mixer.volume.writes.length).map((t) => t.name);
    assert.deepEqual(written, expected ? [expected] : []);
  });
}

// Live names a new track by its position ("2-Audio") and renumbers those names
// when tracks come and go, so the neighbour may take the name of the deleted one.
for (const [when, lookBetween] of [['right after the insert', false], ['after the fader moved again', true]]) {
  test(`a deleted track is not replaced by the neighbour that Live renumbered (${when})`, async () => {
    const set = song('1-Audio', '2-Audio');
    const [first, mapped] = set.tracks;
    const renumber = () => set.tracks.forEach((t, i) => { t.name = `${i + 1}-Audio`; });
    open(set);
    controlMappings.set('fader-1', volumeOf(1));
    await move(0.4);
    set.tracks.unshift(track('new'));
    renumber();
    if (lookBetween) await move(0.5);
    set.tracks.splice(2, 1);
    renumber();
    await move(0.9);
    assert.equal(first.name, '2-Audio');
    assert.deepEqual(set.tracks.map((t) => t.mixer.volume.writes.length), [0, 0], 'the fader wrote a track nobody mapped');
    const back = track('3-Audio');
    set.tracks.push(back);
    mapped.mixer.volume.writes.length = 0;
    await move(0.6);
    assert.deepEqual(set.tracks.map((t) => t.mixer.volume.writes.length > 0), [false, false, lookBetween]);
  });
}

test('a copy with the same name made after the mapping does not replace the deleted track', async () => {
  const set = song('Kick', 'Bass');
  open(set);
  controlMappings.set('fader-1', volumeOf(1));
  await move(0.4);
  set.tracks.push(track('Bass'));
  await move(0.5);
  set.tracks.splice(1, 1);
  await move(0.9);
  assert.deepEqual(set.tracks.map((t) => t.mixer.volume.writes.length), [0, 0]);
});

test('a track inserted beside the mapped one is seen without touching the fader, and is not written after the delete', async () => {
  const set = song('1-Audio', '2-Audio');
  open(set);
  controlMappings.set('fader-1', volumeOf(1));
  startHostReconcileTimer(10);
  try {
    await move(0.4);
    const mapped = set.tracks[1], inserted = track('2-Audio');
    mapped.name = '3-Audio';
    set.tracks.splice(1, 0, inserted);
    await settle();
    set.tracks.splice(2, 1);
    await settle();
    await move(0.9);
    assert.deepEqual(set.tracks.map((t) => t.mixer.volume.writes.length), [0, 0], 'the fader wrote a track nobody mapped');
    const back = track('3-Audio');
    set.tracks.push(back);
    await move(0.6);
    assert.deepEqual(set.tracks.map((t) => t.mixer.volume.writes.length > 0), [false, false, true], 'undo did not bring the fader back');
  } finally { stopHostReconcileTimer(); }
});
