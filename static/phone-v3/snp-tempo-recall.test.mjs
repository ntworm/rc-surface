// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// static/phone-v3/snp-tempo-recall.test.mjs — a snapshot must restore the
// session tempo, not the fader position.
//
// Song Tempo is a host value: the host reads a fader position as 20..300 BPM
// (src/live/mappings.ts). A fader mapped to Song Tempo that nobody touched
// still sits at the CFG reset default 0.85, so a snapshot that stored the
// local position restored 258 BPM instead of the tempo the session had.
//
// The mapping table is the one mapping-mode.js owns: window.mobileMappingState
// exposes its state, and currentMappings holds one target list per control.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('./modules/snapshots.js', import.meta.url), 'utf8');

const TEMPO_MIN = 20;
const TEMPO_MAX = 300;

function build({ bpm = 120, mappings, reportTempo = true } = {}) {
  let now = 0;
  let frame = null;
  const window = {
    currentControlStates: { 'fader-3': 0.85 },
    // The real accessor: mapping-mode.js exports its state as
    // window.mobileMappingState.
    mobileMappingState: {
      currentMappings: mappings ?? { 'fader-3': [{ type: 'tempo', label: 'Song Tempo' }] },
    },
    // The host maps a fader position to 20..300 BPM.
    controlSetters: {
      'fader-3': (value) => { window.lastSessionBpm = TEMPO_MIN + (TEMPO_MAX - TEMPO_MIN) * value; },
    },
  };
  if (reportTempo) window.lastSessionBpm = bpm;
  vm.runInNewContext(source, {
    window,
    Date: { now: () => now },
    setTimeout() {},
    requestAnimationFrame(callback) { frame = callback; return 1; },
  });
  return {
    window,
    api: window.RCSurface.snapshots,
    // Run the morph to its end: one frame past the 1.0s transition.
    flush() { now = 1000; frame(); },
  };
}

test('slot 1 restores the session tempo captured before the fader moved', () => {
  const { window, api, flush } = build();

  // Capture slot 1 with an untouched fader (local 0.85) mapped to Song Tempo
  // while the session runs at 120 BPM.
  api.setSnapshotCaptureMode(true);
  api.handleSnapshotSlot(0);

  const captured = api.getSnapshots()[0];
  assert.ok(captured, 'slot 1 must hold a snapshot');
  assert.ok(
    Math.abs(captured['fader-3'] - (120 - TEMPO_MIN) / (TEMPO_MAX - TEMPO_MIN)) < 1e-9,
    `the snapshot must store the session tempo normalised (100/280), not the local 0.85, got ${captured['fader-3']}`,
  );

  // The session moves on to 118 BPM on its own.
  window.lastSessionBpm = 118;
  window.currentControlStates['fader-3'] = (118 - TEMPO_MIN) / (TEMPO_MAX - TEMPO_MIN);

  // Recall slot 1.
  api.handleSnapshotSlot(0);
  flush();

  assert.ok(
    Math.abs(window.lastSessionBpm - 120) < 1e-9,
    `recall must restore 120 BPM, got ${window.lastSessionBpm}`,
  );
});

test('a control that is not mapped to Song Tempo keeps its own position', () => {
  const { window, api } = build({
    mappings: { 'fader-3': [{ type: 'tempo', label: 'Song Tempo' }] },
  });

  api.setSnapshotCaptureMode(true);
  api.handleSnapshotSlot(0);

  const captured = api.getSnapshots()[0];
  assert.ok(
    Math.abs(captured['fader-3'] - 100 / 280) < 1e-9,
    'the fader mapped to Song Tempo stores the session tempo',
  );

  // A second control with no mapping at all keeps whatever it holds.
  window.currentControlStates['fader-4'] = 0.25;
  api.setSnapshotCaptureMode(true);
  api.handleSnapshotSlot(1);
  assert.equal(api.getSnapshots()[1]['fader-4'], 0.25, 'an unmapped control keeps its local position');
});

test('without a tempo reported by Live the local position is kept', () => {
  const { window, api } = build({ reportTempo: false });

  api.setSnapshotCaptureMode(true);
  api.handleSnapshotSlot(0);

  const captured = api.getSnapshots()[0];
  assert.equal(
    captured['fader-3'],
    0.85,
    'without a session tempo there is nothing better than the local position',
  );
});
