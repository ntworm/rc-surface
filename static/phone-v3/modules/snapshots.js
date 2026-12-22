// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// modules/snapshots.js — Snapshots & Vector Morphing Engine for RC Surface phone client.
// Extracted from controls.js.

(function () {
  'use strict';
  const T = (k, fallback) => (typeof window !== 'undefined' && window.RcSurfaceI18n)
    ? window.RcSurfaceI18n.t(k) : (fallback ?? k);

  window.RCSurface = window.RCSurface || {};

  const SNAPSHOT_COUNT = 8;
  const emptySnapshots = () => Array.from({ length: SNAPSHOT_COUNT }, () => null);
  let snapshots = emptySnapshots();
  let morphRafId = null;
  let morphMode = 'grid';
  let snapshotCaptureMode = false;
  let morphDurationSec = 1.0;
  let morphTimeSync = false;
  let morphSubdivIndex = 4;

  // Quarter-note beats, not bars: keep stored durations unchanged in 3/4, 7/8,
  // etc. Labels must not promise meter-aware lengths the engine does not use.
  const MORPH_SUBDIVISIONS = [
    { beats: 16, label: '16 beats' },
    { beats: 8, label: '8 beats' },
    { beats: 4, label: '4 beats' },
    { beats: 2, label: '2 beats' },
    { beats: 1, label: '1 beat' },
    { beats: 0.5, label: '1/2 beat' },
    { beats: 0.25, label: '1/4 beat' },
    { beats: 0.125, label: '1/8 beat' },
    { beats: 0.0625, label: '1/16 beat' },
  ];

  // One place decides how long a morph lasts, so the slider, the sync toggle
  // and the recall path cannot drift apart.
  function resolveMorphDurationSec() {
    if (!morphTimeSync) return morphDurationSec;
    const entry = MORPH_SUBDIVISIONS[morphSubdivIndex] || MORPH_SUBDIVISIONS[4];
    const bpm = Number(window.currentBpm);
    // Live has not reported a tempo yet: fall back rather than divide by zero
    // and hand startLinearMorph an Infinity.
    const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
    return entry.beats * (60 / safeBpm);
  }

  function morphTimeLabel() {
    if (morphTimeSync) {
      const entry = MORPH_SUBDIVISIONS[morphSubdivIndex] || MORPH_SUBDIVISIONS[4];
      return entry.label.replace(/beats?$/, T(entry.beats > 1 ? 'sync.beatsUnit' : 'sync.beatUnit', entry.beats > 1 ? 'beats' : 'beat'));
    }
    return `${morphDurationSec.toFixed(1)}s`;
  }

  // Song Tempo lives in the host, not in the control. A fader mapped to it
  // keeps whatever local position it had — the CFG reset default 0.85 when
  // nobody touched it — while the session tempo moves on its own. The host
  // reads a fader position as 20..300 BPM, so a snapshot that stores the
  // local position restores 258 BPM instead of the tempo the session had.
  // Capture the real tempo instead, normalised the way the host reads it
  // back ((tempo - 20) / 280).
  const TEMPO_MIN = 20;
  const TEMPO_MAX = 300;

  function sessionTempoNormalized() {
    const bpm = Number(window.lastSessionBpm);
    if (!Number.isFinite(bpm)) return null;
    return Math.min(1, Math.max(0, (bpm - TEMPO_MIN) / (TEMPO_MAX - TEMPO_MIN)));
  }

  // The mapping editor owns the table: mapping-mode.js exports its state as
  // window.mobileMappingState, whose currentMappings holds one target list
  // per control. window.currentControlMappings is the older mirror of the
  // same table.
  function mappingTargetsForControl(control) {
    const tables = [
      window.mobileMappingState?.currentMappings,
      window.currentControlMappings,
    ];
    for (const table of tables) {
      if (!table || typeof table !== 'object') continue;
      if (Array.isArray(table[control]) && table[control].length > 0) return table[control];
      // Legacy per-client keys: "<clientId>::<control>".
      for (const [key, targets] of Object.entries(table)) {
        if (!key.endsWith(`::${control}`)) continue;
        if (Array.isArray(targets) && targets.length > 0) return targets;
      }
    }
    return null;
  }

  // A control mapped to a parameter of the host is only a picture of it. A
  // fader nobody touched since it was mapped still sits at its own default
  // (0.85 after a CFG reset), and a parameter moved in the DAW leaves the
  // fader behind. A snapshot of that picture restores the default instead of
  // the sound: a tempo of 258 BPM, a volume of 0.85. So before a snapshot is
  // taken or recalled the surface asks the host where its mapped controls
  // really are, the same reading the hello carries on connect.
  //
  // Only the controls that hold a position follow: faders, knobs and a
  // resting XY. A pad or a modulator is a gesture, not a position, and an XY
  // in physics is moving on its own.
  const HOST_SYNC_CAPTURE_MS = 600;
  // A recall is played: it never waits longer than this for the host.
  const HOST_SYNC_RECALL_MS = 200;

  function holdsPosition(name) {
    if (/^(?:fader|knob)-\d+$/.test(name)) return true;
    const xy = /^(xy-[12])\.[xy]$/.exec(name);
    return !!xy && window.RcControlConfig?.get(xy[1], 'behavior', 'static') !== 'physics';
  }

  function syncMappedControls(timeoutMs, done) {
    let finished = false;
    const finish = () => { if (!finished) { finished = true; done(); } };
    const send = window.sendPhoneCommand;
    const apply = window.applyRemoteControlValues;
    if (typeof send !== 'function' || typeof apply !== 'function') { finish(); return; }
    const timer = setTimeout(finish, timeoutMs);
    // A control moved while the answer travels is in a hand: its position on
    // the phone is the newer one, and the host is already being told.
    const asked = { ...(window.currentControlStates || {}) };
    const sent = send('getControlValues', {}, (response) => {
      clearTimeout(timer);
      const values = response && response.ok ? response.result?.values : null;
      if (!finished && values && typeof values === 'object') {
        const now = window.currentControlStates || {};
        const positions = Object.fromEntries(Object.entries(values)
          .filter(([name, value]) => holdsPosition(name) && Number.isFinite(value) && now[name] === asked[name]));
        try { apply(positions); } catch {}
      }
      finish();
    });
    if (sent === false) { clearTimeout(timer); finish(); }
  }

  function cloneControlStates() {
    const states = JSON.parse(JSON.stringify(window.currentControlStates || {}));
    // A control mapped to Song Tempo stores the session tempo, not the
    // position its fader happens to sit at.
    const tempoValue = sessionTempoNormalized();
    if (tempoValue !== null) {
      for (const name of Object.keys(states)) {
        const targets = mappingTargetsForControl(name);
        if (!targets) continue;
        if (targets.some((target) => target && target.type === 'tempo')) states[name] = tempoValue;
      }
    }
    for (const [name, state] of window.modulatorStates || []) {
      states[name] = state.active ? 1 : 0;
      for (const key of ['rate','depth','count']) states[`${name}.${key}`] = state[key];
    }
    if (window.PerformanceSettings) states.__performance = window.PerformanceSettings.capture();
    return states;
  }

  function loadSnapshots() {
    try {
      if (typeof localStorage === 'undefined') return;
      const saved = localStorage.getItem('ableton-rc:v3:snapshots');
      if (!saved) return;
      const parsed = JSON.parse(saved);
      snapshots = Array.isArray(parsed) && parsed.length === SNAPSHOT_COUNT ? parsed : emptySnapshots();
    } catch {
      snapshots = emptySnapshots();
    }
  }

  function saveSnapshots() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem('ableton-rc:v3:snapshots', JSON.stringify(snapshots));
    } catch {}
  }

  function updateSnapshotButton(btn, idx) {
    if (!btn || idx < 0 || idx >= snapshots.length) return;
    const isEmpty = !snapshots[idx];
    btn.classList.toggle('empty', isEmpty);
    const label = btn.querySelector('.status-indicator');
    if (label) {
      if (isEmpty) {
        label.textContent = T('js.empty', 'Empty');
      } else {
        label.textContent = btn.dataset.flashSaved === 'true'
          ? T('snp.saved', 'Saved') : T('snp.ready', 'Ready');
      }
    }
  }

  function updateSnapshotSlotUI() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.snapshot-slot').forEach((btn) => {
      updateSnapshotButton(btn, Number(btn.dataset.slot) - 1);
    });
    document.querySelectorAll('.perf-snapshot-slot').forEach((btn) => {
      updateSnapshotButton(btn, Number(btn.dataset.perfSnapshotSlot) - 1);
    });
    if (typeof window.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new Event('ableton-rc:v3:snapshots-updated'));
    }
  }

  function setSnapshotCaptureMode(active) {
    snapshotCaptureMode = !!active;
    if (typeof document === 'undefined') return;
    [
      document.getElementById('btn-snapshot-capture'),
      document.getElementById('btn-perf-snapshot-capture'),
    ].forEach((btn) => {
      if (!btn) return;
      btn.classList.toggle('active', snapshotCaptureMode);
      btn.setAttribute('aria-pressed', snapshotCaptureMode ? 'true' : 'false');
    });
  }

  function clearMorphingSlots() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.snapshot-slot').forEach((btn) => btn.classList.remove('morphing'));
    document.querySelectorAll('.perf-snapshot-slot').forEach((btn) => btn.classList.remove('morphing'));
  }

  function cancelMorph() {
    if (morphRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(morphRafId);
      morphRafId = null;
    }
    clearMorphingSlots();
  }

  // A pad in mode A or D is only above zero under a finger or inside its own
  // burst. A recall or a vector morph that wrote a stored value into it would
  // press it with nobody there to release it. A latched pad (B/C) is restored.
  function isHeldPad(key) {
    if (!/^pad-\d+$/.test(key)) return false;
    const mode = window.getControlMode?.(key) || document.body?.dataset?.padMode || 'A';
    return mode === 'A' || mode === 'D';
  }

  function applyControlValue(key, value) {
    if (isHeldPad(key)) return;
    if (window.controlSetters && Object.keys(window.controlSetters).length > 0) {
      if (typeof window.controlSetters[key] === 'function') {
        try {
          window.controlSetters[key](value);
        } catch {}
      }
      return;
    }
    if (typeof window.onControl === 'function') {
      try {
        window.onControl({ name: key, value });
      } catch {}
    }
  }

  function isModulatorGateKey(key) {
    return /^toggle-[1-8]$/.test(key);
  }

  function resolveMorphValue(key, startVal, targetVal, progress) {
    if (!isModulatorGateKey(key)) {
      return startVal + (targetVal - startVal) * progress;
    }
    const targetActive = Number(targetVal) > 0.5;
    if (targetActive) return 1;
    const startActive = Number(startVal) > 0.5;
    return startActive && progress < 1 ? 1 : 0;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function getSnapshotNumber(targetState, key, fallback) {
    if (!Object.prototype.hasOwnProperty.call(targetState, key)) return fallback;
    const value = Number(targetState[key]);
    return Number.isFinite(value) ? clamp(value, 0, 1) : fallback;
  }

  function emitSnapshotMorphModulatorTargets(targetState, durationMs) {
    const morphMs = Math.max(0, Math.round(Number(durationMs) || 0));
    for (const [name, state] of window.modulatorStates || []) {
      if (![name, `${name}.rate`, `${name}.depth`, `${name}.count`].some(key => Object.hasOwn(targetState, key))) continue;
      window.sendModulatorState?.(name, {
        ...state,
        active: Object.hasOwn(targetState, name) ? Number(targetState[name]) > .5 : state.active,
        rate: getSnapshotNumber(targetState, `${name}.rate`, state.rate),
        depth: getSnapshotNumber(targetState, `${name}.depth`, state.depth),
        count: getSnapshotNumber(targetState, `${name}.count`, state.count),
      }, {morphMs});
    }
  }

  function startLinearMorph(targetState, durationSec = 1.0, onComplete) {
    cancelMorph();
    // Waveform/mode are categorical: apply before any gate or host morph.
    window.PerformanceSettings?.apply(targetState?.__performance, true);
    const durationMs = Math.max(50, (Number(durationSec) || 1.0) * 1000);
    emitSnapshotMorphModulatorTargets(targetState, durationMs);
    const startState = cloneControlStates();
    const startTime = Date.now();

    const keys = new Set([
      ...Object.keys(startState),
      ...Object.keys(targetState || {}),
    ]);

    function step() {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(1.0, elapsed / durationMs);

      const applyStep = () => {
        for (const key of keys) {
          if (key === '__performance') continue;
          const startVal = Number(startState[key]) || 0;
          const targetVal = Object.prototype.hasOwnProperty.call(targetState, key)
            ? Number(targetState[key])
            : startVal;
          const currentVal = resolveMorphValue(key, startVal, targetVal, progress);
          applyControlValue(key, currentVal);
        }
      };

      if (typeof window.withModulatorEmitSuppressed === 'function') {
        window.withModulatorEmitSuppressed(applyStep);
      } else {
        applyStep();
      }

      if (progress < 1.0) {
        morphRafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(step) : null;
      } else {
        morphRafId = null;
        clearMorphingSlots();
        if (typeof onComplete === 'function') onComplete();
      }
    }

    step();
  }

  // Clear Slots empties the bank for good: nothing that was waiting for the
  // host may write into it afterwards. A recall is retired by a newer one.
  let clearEpoch = 0;
  let recallSeq = 0;

  function handleSnapshotSlot(idx, btn) {
    if (idx < 0 || idx >= snapshots.length) return;
    const epoch = clearEpoch;
    if (snapshotCaptureMode) {
      // One tap, one capture: the next tap is a recall again, even while the
      // host has not answered yet.
      setSnapshotCaptureMode(false);
      syncMappedControls(HOST_SYNC_CAPTURE_MS, () => {
        if (epoch === clearEpoch) captureSnapshotSlot(idx);
      });
      return;
    }

    const snap = snapshots[idx];
    if (!snap) return;
    const recall = ++recallSeq;
    syncMappedControls(HOST_SYNC_RECALL_MS, () => {
      // Clear Slots and a newer recall both retire a recall that was waiting.
      if (epoch !== clearEpoch || recall !== recallSeq) return;
      startLinearMorph(snap, resolveMorphDurationSec(), () => {
        if (btn) btn.classList.remove('morphing');
      });
      if (btn) btn.classList.add('morphing');
    });
  }

  function captureSnapshotSlot(idx) {
    snapshots[idx] = cloneControlStates();
    saveSnapshots();

    const targetSlot = idx + 1;
    if (typeof document !== 'undefined') {
      document.querySelectorAll(`.snapshot-slot[data-slot="${targetSlot}"], .perf-snapshot-slot[data-perf-snapshot-slot="${targetSlot}"]`)
        .forEach(btnEl => {
          btnEl.dataset.flashSaved = 'true';
        });
    }

    updateSnapshotSlotUI();

    setTimeout(() => {
      if (typeof document !== 'undefined') {
        document.querySelectorAll(`.snapshot-slot[data-slot="${targetSlot}"], .perf-snapshot-slot[data-perf-snapshot-slot="${targetSlot}"]`)
          .forEach(btnEl => {
            delete btnEl.dataset.flashSaved;
          });
      }
      updateSnapshotSlotUI();
    }, 1500);

    setSnapshotCaptureMode(false);
  }

  let snapshotsInitialized = false;

  function setupSnapshots() {
    loadSnapshots();

    if (typeof document === 'undefined') return;
    if (snapshotsInitialized) {
      updateSnapshotSlotUI();
      return;
    }
    snapshotsInitialized = true;

    [
      document.getElementById('btn-snapshot-capture'),
      document.getElementById('btn-perf-snapshot-capture'),
    ].forEach((btn) => {
      if (!btn) return;
      btn.addEventListener('click', () => setSnapshotCaptureMode(!snapshotCaptureMode));
    });

    document.querySelectorAll('.snapshot-slot').forEach((btn) => {
      const slotIdx = Number(btn.dataset.slot) - 1;
      btn.addEventListener('click', () => handleSnapshotSlot(slotIdx, btn));
    });

    document.querySelectorAll('.perf-snapshot-slot').forEach((btn) => {
      const slotIdx = Number(btn.dataset.perfSnapshotSlot) - 1;
      btn.addEventListener('click', () => handleSnapshotSlot(slotIdx, btn));
    });

    wireTransitionTime();
    wireMorphMode();
    wireClearSlots();

    updateSnapshotSlotUI();
  }

  // ── wiring for the controls that used to be decorative ──────────────────
  function syncTimeUI() {
    const label = document.getElementById('morph-time-val');
    if (label) label.textContent = morphTimeLabel();
    const slider = document.getElementById('slider-morph-time');
    if (slider) {
      if (morphTimeSync) {
        slider.min = '0';
        slider.max = String(MORPH_SUBDIVISIONS.length - 1);
        slider.step = '1';
        slider.value = String(morphSubdivIndex);
      } else {
        slider.min = '0.1';
        slider.max = '5.0';
        slider.step = '0.1';
        slider.value = morphDurationSec.toFixed(1);
      }
      const progress = (Number(slider.value) - Number(slider.min)) / (Number(slider.max) - Number(slider.min));
      slider.style?.setProperty('--range-progress', `${progress * 100}%`);
      slider.setAttribute?.('aria-valuetext', morphTimeLabel());
    }
    document.querySelectorAll('[data-morph-sync]').forEach((btn) => {
      const on = (btn.dataset.morphSync === 'sync') === morphTimeSync;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }

  function wireTransitionTime() {
    const slider = document.getElementById('slider-morph-time');
    if (slider) {
      slider.addEventListener('input', () => {
        if (morphMode === 'vector' || slider.disabled) return;
        const raw = Number(slider.value);
        if (!Number.isFinite(raw)) return;
        if (morphTimeSync) {
          morphSubdivIndex = Math.min(
            MORPH_SUBDIVISIONS.length - 1,
            Math.max(0, Math.round(raw)),
          );
        } else {
          morphDurationSec = Math.min(5, Math.max(0.1, raw));
        }
        syncTimeUI();
      });
      slider.addEventListener('keydown', (e) => {
        if (morphMode === 'vector' || slider.disabled) {
          e.preventDefault?.();
        }
      });
    }
    document.querySelectorAll('[data-morph-sync]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (morphMode === 'vector' || btn.disabled) return;
        morphTimeSync = btn.dataset.morphSync === 'sync';
        syncTimeUI();
      });
    });
    syncTimeUI();
  }

  function setMorphMode(mode) {
    morphMode = mode === 'vector' ? 'vector' : 'grid';
    const isVector = morphMode === 'vector';
    const vector = document.getElementById('snp-vector-container');
    const grid = document.getElementById('snp-grid-container');
    // The pad in controls.js sizes itself from its own bounding box, so it has
    // to be visible before it measures — un-hide first, then let it resize.
    if (vector) vector.classList.toggle('hidden', !isVector);
    if (grid) grid.classList.toggle('hidden', isVector);
    document.querySelectorAll('[data-morph-mode]').forEach((btn) => {
      const on = btn.dataset.morphMode === morphMode;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
    });

    // Disable Transition Time controls in Vector mode (F-005)
    const slider = document.getElementById('slider-morph-time');
    if (slider) {
      slider.disabled = isVector;
      if (isVector) {
        slider.setAttribute?.('disabled', '');
      } else {
        slider.removeAttribute?.('disabled');
      }
    }
    document.querySelectorAll('[data-morph-sync]').forEach((btn) => {
      btn.disabled = isVector;
      btn.classList.toggle('disabled', isVector);
      if (isVector) {
        btn.setAttribute?.('disabled', '');
      } else {
        btn.removeAttribute?.('disabled');
      }
    });
    const transGroup = document.getElementById('morph-transition-group');
    if (transGroup) {
      transGroup.classList.toggle('disabled', isVector);
    }
    const timeCtrl = document.querySelector?.('.morph-time-control');
    if (timeCtrl) {
      timeCtrl.classList.toggle('disabled', isVector);
    }

    if (typeof window.dispatchEvent === 'function' && typeof Event !== 'undefined') {
      window.dispatchEvent(new Event('ableton-rc:morph-mode-change'));
      if (isVector) {
        window.dispatchEvent(new Event('resize'));
      }
    }
  }

  function wireMorphMode() {
    document.querySelectorAll('[data-morph-mode]').forEach((btn) => {
      btn.addEventListener('click', () => setMorphMode(btn.dataset.morphMode));
    });
    setMorphMode(morphMode);
  }

  function wireClearSlots() {
    const btn = document.getElementById('btn-snapshot-clear');
    if (!btn) return;
    btn.addEventListener('click', () => {
      clearEpoch += 1;
      cancelMorph();
      snapshots = emptySnapshots();
      saveSnapshots();
      updateSnapshotSlotUI();
    });
  }

  // Public API
  window.RCSurface.snapshots = {
    loadSnapshots,
    saveSnapshots,
    getSnapshots: () => snapshots,
    isHeldPad,
    setSnapshotCaptureMode,
    isCaptureMode: () => snapshotCaptureMode,
    handleSnapshotSlot,
    startLinearMorph,
    cancelMorph,
    setupSnapshots,
    updateSnapshotSlotUI,
    getMorphMode: () => morphMode,
    setMorphMode,
    isTimeSynced: () => morphTimeSync,
    getMorphDurationSec: resolveMorphDurationSec,
    getSubdivisions: () => MORPH_SUBDIVISIONS.slice(),
  };
})();
