// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0
(function () {
  'use strict';
  const T = (k, fallback, params) => (typeof window !== 'undefined' && window.RcSurfaceI18n)
    ? window.RcSurfaceI18n.t(k, params)
    : String(fallback ?? k).replace(/\{(\w+)\}/g, (whole, key) =>
      (params && Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : whole));

  const state = {
    open: false,
    previousPage: 'performance',
    loaded: false,
    allTargets: [],
    currentMappings: {},
    clients: [],
    presets: [],
    currentPreset: 'Default',
    selectedControl: null,
    selectedTargetIndex: 0,
    busy: false,
    error: '',
    pickerMode: null,
    pickerRefreshing: false,
    midiTargetMode: 'trigger_note',
    pickerFilter: '',
    pendingConflict: null,
    changeTargetIndex: null,
    clipTargets: null,
    clipPickerTrack: null,
    clipPickerPurpose: null,
    cueTargets: null,
    cueTargetsError: '',
    cuePickerPurpose: null,
  };

  let triggerFeedbackState = {
    control: null,
    targetIndex: null,
    state: 'ready',
    targetBeat: null,
    reason: null,
  };

  window.handleTriggerNoteState = function (msg) {
    if (!msg || msg.type !== 'trigger_note_state') return;
    const currentKey = mappingKey(state.selectedControl);
    const msgControl = msg.control;
    const msgTarget = Number(msg.target);
    if (msgControl === currentKey && (Number.isNaN(msgTarget) || msgTarget === state.selectedTargetIndex)) {
      triggerFeedbackState = {
        control: msgControl,
        targetIndex: state.selectedTargetIndex,
        state: msg.state || 'ready',
        targetBeat: msg.targetBeat,
        reason: msg.reason,
      };
      updateTriggerFeedbackUI();
    }
  };

  function updateLiveLine(liveLine, syncWarning) {
    if (!liveLine) return;
    const bpm = typeof window.lastSessionBpm === 'number' ? window.lastSessionBpm : (window.currentBpm || 120);
    const num = (window.currentNumerator && window.currentNumerator > 0) ? window.currentNumerator : 4;
    const den = (window.currentDenominator && window.currentDenominator > 0) ? window.currentDenominator : 4;
    const wsConnected = window.phoneWs?.readyState === 1;
    const clockSnap = window.triggerNoteClockSnapshot;
    const clockValid = clockSnap?.valid === true;
    const clockReason = clockSnap?.reason;

    let syncText = '';
    if (clockValid) {
      syncText = T('mm.clockOscOk', 'CLOCK OSC OK');
      liveLine.dataset.syncState = 'ok';
    } else if (clockReason) {
      syncText = T('mm.clockOscInvalid', 'NO OSC CLOCK ({reason})', { reason: clockReason });
      liveLine.dataset.syncState = 'invalid';
    } else if (!window.oscConnected) {
      syncText = T('mm.clockOscDisconnected', 'OSC DISCONNECTED');
      liveLine.dataset.syncState = 'disconnected';
    } else {
      syncText = T('mm.clockOscWaiting', 'WAITING OSC');
      liveLine.dataset.syncState = 'waiting';
    }

    liveLine.textContent = `LIVE ${bpm.toFixed(1)}BPM · ${num}/${den} · WS ${wsConnected ? 'OK' : 'OFFLINE'} · ${syncText}`;

    if (syncWarning) {
      if (clockValid) {
        syncWarning.style.display = 'none';
      } else {
        syncWarning.style.display = '';
        syncWarning.textContent = clockReason === 'stopped'
          ? T('mm.syncStartPlayback', 'Start Live playback to use Beat or Bar.')
          : T('mm.syncConnectClock', 'Beat and Bar need a connected OSC clock and Live playback.');
      }
    }
  }

  window.updateTriggerNoteClockUI = function updateTriggerNoteClockUI() {
    // The receiver owns the observation and its timestamp. Rendering must not
    // replace it with the raw host payload or renew the age of a stale clock.
    const liveLine = document.querySelector('.map-timing-live-status');
    const syncWarning = document.querySelector('.map-timing-sync-warning');
    updateLiveLine(liveLine, syncWarning);
  };

  function updateTriggerFeedbackUI(el = document.getElementById('map-trigger-feedback')) {
    if (!el) return;
    const sameTarget = triggerFeedbackState.control === mappingKey(state.selectedControl)
      && triggerFeedbackState.targetIndex === state.selectedTargetIndex;
    const { state: fbState, targetBeat, reason } = sameTarget ? triggerFeedbackState : { state: 'ready' };
    el.hidden = ['ready', 'released'].includes(fbState);
    el.dataset.state = fbState;
    if (fbState === 'pending') {
      const beatStr = typeof targetBeat === 'number' ? ` ${targetBeat.toFixed(1)}` : '';
      el.textContent = `${T('mm.statePending', 'SCHEDULED {beat}', { beat: beatStr })}`.trim();
    } else if (fbState === 'held') {
      el.textContent = T('mm.stateHeld', 'HELD');
    } else if (fbState === 'sent') {
      el.textContent = T('mm.stateSent', 'SENT');
    } else if (fbState === 'unavailable') {
      const reasonStr = reason ? ` (${reason})` : '';
      el.textContent = reason === 'duration_clock'
        ? T('mm.durationNoClock', 'Musical duration needs Live BPM and meter.')
        : `${T('mm.stateUnavailable', 'NO SYNC')}${reasonStr}`;
    } else if (fbState === 'missed') {
      el.textContent = T('mm.stateMissed', 'MISSED (>20ms)');
    } else if (fbState === 'cancelled') {
      const reasonStr = reason ? ` (${reason})` : '';
      el.textContent = `${T('mm.stateCancelled', 'CANCELLED')}${reasonStr}`;
    } else if (fbState === 'error') {
      const reasonStr = reason ? ` (${reason})` : '';
      el.textContent = `${T('mm.stateError', 'ERROR')}${reasonStr}`;
    } else {
      el.textContent = T('mm.stateReady', 'READY');
    }
  }

  function $(id) {
    return document.getElementById(id);
  }

  function setStatus(text, kind = '') {
    const el = $('map-mobile-status');
    if (el) {
      el.textContent = text;
      el.dataset.kind = kind;
    }
    const inlineEl = document.querySelector('.map-detail-status');
    if (inlineEl) {
      inlineEl.textContent = text;
      inlineEl.dataset.kind = kind;
    }
  }

  function receiverFailure(install) {
    const reason = install.result?.reason;
    if (reason === 'receiver_upgrade_required') return T('map.receiverUpgrade', 'Replace the old Receiver on this track with RC-Midi-Receiver v2 (SDK / LOCAL MAX — NO UDP), then retry.');
    if (reason === 'receiver_ambiguous') return T('map.receiverAmbiguous', 'More than one Receiver was found on this track. Keep only one Receiver v2 and retry.');
    if (reason === 'receiver_missing') return T('map.receiverMissing', 'RC-Midi-Receiver.amxd is missing on this track. Add it in Live and retry.');
    return T('map.receiverVerifyFailed', 'Could not verify RC-Midi-Receiver.amxd on this track.');
  }

  const CONTROL_GROUPS = window.MappingInputContract.getControlGroups();

  function rawControlName(name) {
    return String(name || '').split('::').pop();
  }

  function controlLabel(name) {
    const raw = rawControlName(name);
    if (raw === 'xy-1.x') return 'XY 1 - X Axis (Horizontal)';
    if (raw === 'xy-1.y') return 'XY 1 - Y Axis (Vertical)';
    if (raw === 'xy-2.x') return 'XY 2 - X Axis (Horizontal)';
    if (raw === 'xy-2.y') return 'XY 2 - Y Axis (Vertical)';
    const pad = raw.match(/^pad-(\d+)$/);
    if (pad) return `Pad ${pad[1]}`;
    const knob = raw.match(/^knob-(\d+)$/);
    if (knob) return `Knob ${knob[1]}`;
    const fader = raw.match(/^fader-(\d+)$/);
    if (fader) return `Fader ${fader[1]}`;
    const toggle = raw.match(/^toggle-(\d+)$/);
    if (toggle) return `T${toggle[1]} (Toggle)`;
    return raw.replace(/^sensor\./, '').replace(/\./g, ' ');
  }

  function mappingKey(control) {
    return control;
  }

  function legacyMappingKey(control) {
    return state.selectedClient ? `${state.selectedClient}::${control}` : null;
  }

  function targetsForControl(control) {
    const clientKey = state.selectedClient ? `${state.selectedClient}::${control}` : null;
    if (state.currentMappings[control]) return state.currentMappings[control];
    if (clientKey && state.currentMappings[clientKey]) return state.currentMappings[clientKey];
    return [];
  }

  function targetLabel(target, includeMode = true) {
    if (!target) return '';
    if (target.type === 'tempo') return 'Song Tempo';
    if (target.type === 'clip_launch') {
      return includeMode ? `${clipLaunchSummary(target)} · ${T('mm.launchClip', 'Launch Clip')}` : clipLaunchSummary(target);
    }
    if (target.type === 'cue_jump') {
      const cueName = target.cue?.name || '';
      return includeMode ? `${cueName} · ${T('mm.jumpCue', 'Jump to Cue')}` : cueName;
    }
    const targetKind = target.trackKind || 'track';
    const track = state.allTargets.find((item) => item.trackIndex === target.trackIndex && (item.trackKind || 'track') === targetKind);
    const trackName = track ? track.name : `Track ${(target.trackIndex ?? 0) + 1}`;
    if (target.mode === 'trigger_note') return includeMode ? `${trackName} · ${T('mm.triggerNote', 'Trigger Note')}` : trackName;
    if (target.type === 'mixer_volume') return `${trackName} -> Volume`;
    if (target.type === 'mixer_pan') return `${trackName} -> Pan`;
    if (target.type === 'mixer_send') return `${trackName} -> Send ${(target.sendIndex ?? 0) + 1}`;
    if (target.type === 'track_mute') return `${trackName} -> Mute`;
    if (target.type === 'track_solo') return `${trackName} -> Solo`;
    if (target.type === 'track_arm') return `${trackName} -> Arm`;
    if (target.type === 'device_param') {
      const device = track && track.devices ? track.devices.find((d) => d.index === target.deviceIndex) : null;
      const param = device && device.params ? device.params[target.paramIndex] : null;
      return `${trackName} -> ${device ? device.name : `Device ${target.deviceIndex}`} -> ${param ? param.label : `P${target.paramIndex}`}`;
    }
    return target.type;
  }

  function isSameTarget(a, b) {
    if (!a || !b || a.type !== b.type) return false;
    if (a.type === 'clip_launch') {
      const slots = (t) => JSON.stringify([t.launchMode, t.track?.trackName, t.clip?.slotIndex, (t.clips || []).map((c) => c.slotIndex)]);
      return slots(a) === slots(b);
    }
    if (a.type === 'cue_jump') {
      // The jump travels by name, so the name is what identifies it.
      return (a.cue?.name || '') === (b.cue?.name || '');
    }
    const aKind = a.trackKind || 'track';
    const bKind = b.trackKind || 'track';
    if (aKind !== bKind) return false;
    const aTrigger = a.mode === 'trigger_note';
    const bTrigger = b.mode === 'trigger_note';
    if (aTrigger !== bTrigger) return false;
    if (aTrigger && bTrigger) {
      return (a.trackIndex ?? 0) === (b.trackIndex ?? 0)
        && (a.midiNote ?? 'C3') === (b.midiNote ?? 'C3');
    }
    return (a.trackIndex ?? 0) === (b.trackIndex ?? 0)
      && (a.deviceIndex ?? 0) === (b.deviceIndex ?? 0)
      && (a.paramIndex ?? 0) === (b.paramIndex ?? 0)
      && (a.sendIndex ?? 0) === (b.sendIndex ?? 0);
  }

  // Targets two controls may share without either replacing the other.
  const SHARED_TARGET_TYPES = new Set(['clip_launch', 'cue_jump']);

  function findConflict(target) {
    // Two controls may well ask for the same clip (a pad and a pose), or for
    // the same locator: the jump is not exclusive.
    if (SHARED_TARGET_TYPES.has(target?.type)) return null;
    const selectedKey = mappingKey(state.selectedControl);
    const legacySelectedKey = state.selectedClient ? `${state.selectedClient}::${state.selectedControl}` : null;
    for (const [control, targets] of Object.entries(state.currentMappings)) {
      if (control === state.selectedControl || control === selectedKey || control === legacySelectedKey) continue;
      if (!Array.isArray(targets)) continue;
      if (targets.some((candidate) => isSameTarget(candidate, target))) return control;
    }
    return null;
  }

  async function saveTargetsForSelected(targets, refresh = true) {
    if (!state.selectedControl) return { ok: false, error: 'No selected control' };
    const key = mappingKey(state.selectedControl);
    const prevTargets = state.currentMappings[key] ? [...state.currentMappings[key]] : undefined;
    const finalTargets = Array.isArray(targets) ? targets : [];
    state.currentMappings[key] = finalTargets;
    const response = await command('setMapping', { control: key, targets: finalTargets });
    if (response && response.ok !== false) {
      const legacyKey = state.selectedClient ? `${state.selectedClient}::${state.selectedControl}` : null;
      if (legacyKey && legacyKey !== key && state.currentMappings[legacyKey]) {
        delete state.currentMappings[legacyKey];
        await command('removeMapping', { control: legacyKey });
      }
      if (refresh) await loadMobileMappingData();
    } else {
      if (prevTargets === undefined) {
        delete state.currentMappings[key];
      } else {
        state.currentMappings[key] = prevTargets;
      }
      if (state.pickerMode === 'clip' || state.pickerMode === 'clipTrack') {
        setStatus(T('lc.saveFailed', 'Could not save Launch Clip: {reason}', {
          reason: response?.error || 'Failed to save mapping target.',
        }), 'error');
      } else if (state.pickerMode === 'cue') {
        setStatus(T('cj.saveFailed', 'Could not save Jump to Cue: {reason}', {
          reason: response?.error || 'Failed to save mapping target.',
        }), 'error');
      } else {
        setStatus(response?.error || T('map.saveFailed', 'Failed to save mapping target.'), 'error');
      }
    }
    return response;
  }

  // The host decides: a refused removal keeps the mapping on the phone, so the
  // screen never shows a control as free while the host still drives it.
  async function removeMappingKeys(key, legacyKey, forget) {
    const first = await command('removeMapping', { control: key });
    const second = legacyKey && legacyKey !== key
      ? await command('removeMapping', { control: legacyKey }) : null;
    const refused = [first, second].find((response) => response && response.ok === false);
    if (refused) {
      setStatus(refused.error || T('map.removeFailed', 'Could not remove the mapping'), 'error');
      return false;
    }
    forget();
    return true;
  }

  async function removeMobileMappingTarget(index) {
    if (!state.selectedControl) return;
    const key = mappingKey(state.selectedControl);
    const targets = targetsForControl(state.selectedControl).slice();
    targets.splice(index, 1);
    if (targets.length === 0) {
      const legacyKey = legacyMappingKey(state.selectedControl);
      const control = state.selectedControl;
      await removeMappingKeys(key, legacyKey, () => {
        delete state.currentMappings[key];
        delete state.currentMappings[control];
        if (legacyKey) delete state.currentMappings[legacyKey];
      });
      renderAll();
      return;
    }
    await saveTargetsForSelected(targets);
  }

  async function clearSelectedMobileControl() {
    if (!state.selectedControl) return;
    const key = mappingKey(state.selectedControl);
    const legacyKey = legacyMappingKey(state.selectedControl);
    const control = state.selectedControl;
    await removeMappingKeys(key, legacyKey, () => {
      delete state.currentMappings[key];
      delete state.currentMappings[control];
      if (legacyKey) delete state.currentMappings[legacyKey];
    });
    renderAll();
  }

  /**
   * Wipe every mapping in one shot. Clearing a whole set used to mean walking
   * each control group by hand; `clearMappings` already existed on the server
   * and in the desktop panel, it was just never reachable from the phone.
   */
  async function clearAllMobileMappings() {
    if (window.confirm && !window.confirm(T('map.confirmClearAll', 'Clear ALL mappings? This cannot be undone.'))) return;
    const response = await command('clearMappings', {});
    if (response && response.ok === false) {
      setStatus(response.error || T('map.clearFailed', 'Could not clear mappings'), 'error');
      return response;
    }
    state.currentMappings = {};
    state.selectedTargetIndex = 0;
    setStatus(T('map.cleared', 'All mappings cleared.'), 'ok');
    renderAll();
    return response;
  }

  async function clearMobileMappingCategory(groupName) {
    const group = CONTROL_GROUPS.find((candidate) => candidate.group === groupName);
    if (!group) return;
    for (const control of group.items) {
      const key = mappingKey(control);
      const legacyKey = legacyMappingKey(control);
      if (state.currentMappings[key] || state.currentMappings[control] || (legacyKey && state.currentMappings[legacyKey])) {
        const removed = await removeMappingKeys(key, legacyKey, () => {
          delete state.currentMappings[key];
          delete state.currentMappings[control];
          if (legacyKey) delete state.currentMappings[legacyKey];
        });
        if (!removed) break;
      }
    }
    renderAll();
  }

  async function replaceMobileMappingConflict(oldControl, target) {
    const oldTargets = (state.currentMappings[oldControl] || []).filter((candidate) => !isSameTarget(candidate, target));
    let response;
    if (oldTargets.length === 0) {
      delete state.currentMappings[oldControl];
      response = await command('removeMapping', { control: oldControl });
    } else {
      state.currentMappings[oldControl] = oldTargets;
      response = await command('setMapping', { control: oldControl, targets: oldTargets });
    }
    if (response && response.ok === false) {
      setStatus(response.error || T('map.replaceFailed', 'Failed to replace existing mapping.'), 'error');
      return response;
    }
    const current = targetsForControl(state.selectedControl).slice();
    current.push(target);
    return saveTargetsForSelected(current, false);
  }

  const PITCHES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  function parseMidiNoteToNumber(value) {
    const text = String(value || '').trim().toUpperCase();
    if (!text) return null;
    const match = text.match(/^([A-G]#?)(-?\d+)$/);
    if (match) {
      const pitch = match[1];
      const oct = parseInt(match[2], 10);
      const pIdx = PITCHES.indexOf(pitch);
      if (pIdx === -1 || oct < -2 || oct > 8) return null;
      const num = (oct + 2) * 12 + pIdx;
      if (num < 0 || num > 127) return null; // Reject G#8+ and < C-2
      return num;
    }
    const rawNum = parseInt(text, 10);
    if (Number.isFinite(rawNum) && rawNum >= 0 && rawNum <= 127) {
      return rawNum;
    }
    return null;
  }

  function midiNumberToNoteName(num) {
    if (!Number.isFinite(num) || num < 0 || num > 127) return 'C3';
    const oct = Math.floor(num / 12) - 2;
    const pitch = PITCHES[num % 12];
    return `${pitch}${oct}`;
  }

  function normalizeMidiNote(value) {
    const num = parseMidiNoteToNumber(value);
    if (num === null) return null;
    const text = String(value || '').trim().toUpperCase();
    if (/^[A-G]#?-?\d+$/.test(text)) return text;
    return midiNumberToNoteName(num);
  }

  const NUMERIC_TARGET_FIELDS = ['inMin', 'inMax', 'outMin', 'outMax', 'threshold',
    'drive', 'compressor', 'smooth', 'idleValue', 'neutralValue', 'noteDurationMs'];

  async function updateMobileTargetField(field, value, opts = {}) {
    if (!state.selectedControl) return;
    const targets = targetsForControl(state.selectedControl).slice();
    const target = { ...(targets[state.selectedTargetIndex] || {}) };
    if (field === 'midiNote') {
      const note = normalizeMidiNote(value);
      if (!note) return;
      target[field] = note;
    } else if (field === 'midiVelocity') {
      target[field] = Math.max(1, Math.min(127, Math.round(Number(value) || 1)));
    } else if (field === 'noteTiming') {
      if (!['immediate', 'beat', 'bar'].includes(value)) return;
      if (value !== 'immediate' && !['beat', 'bar'].includes(target.noteTiming)) {
        target.noteDurationMode = 'grid';
        target.noteDurationBars = 0.25;
      }
      target[field] = value;
      if (['beat', 'bar'].includes(value) && target.noteGate === 'hold') {
        target.noteGate = 'pulse';
      }
    } else if (field === 'noteGate') {
      if (!['pulse', 'hold'].includes(value)) return;
      if (value === 'hold') {
        target.noteTiming = 'immediate';
        target.noteDurationMode = 'ms';
      }
      target[field] = value;
    } else if (field === 'noteDurationMs') {
      const ms = Math.max(20, Math.min(2000, Math.round(Number(value) || 80)));
      target[field] = ms;
    } else if (field === 'noteDurationMode') {
      if (!['ms', 'grid'].includes(value) || (value === 'grid' && target.noteGate !== 'pulse')) return;
      target[field] = value;
      if (value === 'grid' && !target.noteDurationBars) target.noteDurationBars = 0.25;
    } else if (field === 'noteDurationBars') {
      const bars = Number(value);
      if (![1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2, 4].includes(bars)) return;
      target[field] = bars;
    } else if (NUMERIC_TARGET_FIELDS.includes(field)) {
      // Editor sliders hand over input.value, which is a string. A target that
      // keeps the string reaches Live as "0.35": the mapping is rejected and
      // the editor it was opened from disappears with it.
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) return;
      target[field] = numeric;
    } else if (field === 'mode') {
      if (!['continuous', 'toggle', 'trigger_note'].includes(value)) return;
      target[field] = value;
      if (value === 'trigger_note' && !target.midiNote) {
        target.midiNote = 'C3';
      }
    } else {
      target[field] = value;
    }
    if (field === 'neutralPolicy' && state.selectedControl.startsWith('sensor.vision.')) {
      target.visionSafeLossVersion = 2;
    }
    targets[state.selectedTargetIndex] = target;
    if (window.currentControlMappings && state.selectedControl) {
      window.currentControlMappings[state.selectedControl] = targets;
    }
    await saveTargetsForSelected(targets, opts.refresh !== false);
  }

  function openTargetPicker() {
    state.pickerMode = 'target';
    renderDetail();
  }

  function closePicker() {
    state.pickerMode = null;
    state.clipPickerTrack = null;
    state.clipPickerPurpose = null;
    state.cuePickerPurpose = null;
    state.midiTargetMode = 'trigger_note';
    state.pendingConflict = null;
    state.changeTargetIndex = null;
    state.pickerFilter = '';
    renderDetail();
  }

  async function bindMobileTarget(target) {
    if (!state.selectedControl) return false;
    const normalized = { ...target };
    delete normalized.label;
    const conflict = findConflict(normalized);
    if (conflict) {
      state.pendingConflict = { owner: conflict, target: normalized };
      state.pickerMode = null;
      renderDetail();
      return false;
    }
    const targets = targetsForControl(state.selectedControl).slice();
    if (targets.some((candidate) => isSameTarget(candidate, normalized))) {
      setStatus(T('map.duplicateParameter', 'This parameter is already mapped to this control.'), 'error');
      return false;
    }
    const vision = state.selectedControl.startsWith('sensor.vision.');
    targets.push({ curve: 'linear', inMin: 0, inMax: 1, outMin: 0, outMax: 1,
      neutralPolicy: vision ? 'hold' : 'release', ...(vision ? { visionSafeLossVersion: 2 } : {}), ...normalized });
    const response = await saveTargetsForSelected(targets);
    if (response && response.ok !== false) {
      return true;
    }
    return false;
  }

  window.clearAllMobileMappings = clearAllMobileMappings;
  window.updateMobileTargetField = updateMobileTargetField;
  window.bindMobileTarget = bindMobileTarget;
  window.removeMobileMappingTarget = removeMobileMappingTarget;
  window.clearSelectedMobileControl = clearSelectedMobileControl;
  window.clearMobileMappingCategory = clearMobileMappingCategory;
  window.replaceMobileMappingConflict = replaceMobileMappingConflict;

  async function saveMobileMappingPreset(name) {
    const clean = String(name || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    if (!clean) return;
    const response = await command('savePreset', { name: clean, performance: window.PerformanceSettings?.capture() });
    if (response.ok) await loadMobileMappingData();
    else setStatus(response.error || T('map.presetSaveFailed', 'Could not save preset'), 'error');
  }

  async function loadMobileMappingPreset(name) {
    if (!name) return;
    const response = await command('loadPreset', { name });
    if (response.ok) await loadMobileMappingData();
    else setStatus(response.error || T('map.presetLoadFailed', 'Could not load preset'), 'error');
  }

  async function deleteMobileMappingPreset(name) {
    if (!name || name === 'Default') return;
    const response = await command('deletePreset', { name });
    if (response.ok) await loadMobileMappingData();
    else setStatus(response.error || T('map.presetDeleteFailed', 'Could not delete preset'), 'error');
  }

  async function createMobileMidiTarget(track) {
    if (!state.selectedControl || !track || typeof track.trackIndex !== 'number') return false;
    const targetMode = 'trigger_note';
    state.busy = true;
    renderDetail();
    const install = await command('addUdpReceiverToTrack', { trackIndex: track.trackIndex });
    state.busy = false;
    if (!install.ok || !install.result || !install.result.success) {
      setStatus(receiverFailure(install), 'error');
      renderDetail();
      return false;
    }
    const targets = targetsForControl(state.selectedControl).slice();
    const existingIndex = targets.findIndex((t) => t.mode === targetMode && t.trackIndex === track.trackIndex && (t.midiNote ?? 'C3') === 'C3');
    const target = {
      type: 'device_param',
      trackIndex: track.trackIndex,
      mode: targetMode,
      midiVelocity: 100,
      noteTiming: 'immediate',
      noteGate: 'hold',
      noteDurationMs: 80,
    };
    if (targetMode === 'trigger_note') target.midiNote = 'C3';
    if (existingIndex >= 0) {
      targets[existingIndex] = target;
    } else {
      targets.push(target);
    }
    return saveTargetsForSelected(targets);
  }

  async function createMobileTriggerNoteTarget(track) {
    return createMobileMidiTarget(track, 'trigger_note');
  }

  function openMidiTrackPicker() {
    state.pickerMode = 'midi';
    state.midiTargetMode = 'trigger_note';
    renderDetail();
  }

  window.createMobileTriggerNoteTarget = createMobileTriggerNoteTarget;
  window.saveMobileMappingPreset = saveMobileMappingPreset;
  window.loadMobileMappingPreset = loadMobileMappingPreset;
  window.deleteMobileMappingPreset = deleteMobileMappingPreset;

  function command(cmd, args = {}) {
    return new Promise((resolve) => {
      if (typeof window.sendPhoneCommand !== 'function') {
        resolve({ ok: false, error: 'Phone command bridge is not ready' });
        return;
      }
      window.sendPhoneCommand(cmd, args, resolve);
    });
  }

  function normalizeMappings(raw) {
    const out = {};
    for (const [key, value] of Object.entries(raw || {})) {
      out[key] = Array.isArray(value) ? value : [value];
    }
    return out;
  }

  async function loadMobileMappingData() {
    state.busy = true;
    state.error = '';
    setStatus(T('map.loading', 'Loading...'), 'loading');
    if (typeof window.throttlePhoneTelemetry === 'function') {
      window.throttlePhoneTelemetry(2000);
    }

    const [targets, mappings, clients, presets, projectStatus] = await Promise.all([
      command('getTargets'),
      command('getMappings'),
      command('getClients'),
      command('listPresets'),
      command('getProjectConfigStatus'),
    ]);

    // Report which command failed and why. Collapsing all five into a single
    // "Could not load mapping data" hid the actual cause in the field — an
    // expired session and a dead server port both produced the same opaque
    // string, leaving no way to tell the user what to do about it.
    const required = [
      ['getTargets', targets],
      ['getMappings', mappings],
      ['getClients', clients],
      ['listPresets', presets],
    ];
    const failures = required.filter(([, response]) => !response || !response.ok);
    if (failures.length > 0) {
      state.busy = false;
      state.error = failures
        .map(([name, response]) => `${name}: ${(response && response.error) || 'no response'}`)
        .join(' | ');
      setStatus(state.error, 'error');
      renderAll();
      return;
    }

    state.allTargets = targets.result.targets || [];
    state.currentMappings = normalizeMappings(mappings.result.mappings || {});
    state.clients = clients.result.clients || [];
    state.presets = presets.result.presets || [];
    state.currentPreset = presets.result.current || 'Default';
    state.loaded = true;
    state.busy = false;
    const report = projectStatus.result?.report;
    setStatus(report
      ? T('map.loadedReport', 'Loaded {loaded}; relinked {relinked}; review {review}; missing {missing}',
        {...report, review: report.review + report.ambiguous})
      : T('map.loaded', 'Loaded'), (report?.missing || report?.review || report?.ambiguous) ? 'warning' : 'ok');
    renderAll();
  }

  function openMappingMode() {
    if (state.open) return;
    state.previousPage = document.body.dataset.page || 'performance';
    state.open = true;
    // Initialise selectedClient eagerly so getActiveMappingKey() is correct from the first load.
    if (!state.selectedClient && typeof window.getPhoneClientId === 'function') {
      state.selectedClient = window.getPhoneClientId() || null;
    }
    document.body.classList.add('mapping-mode');
    const btn = $('btn-map-mode');
    if (btn) {
      btn.classList.add('on');
      btn.setAttribute('aria-pressed', 'true');
    }
    if (typeof window.setPhoneMappingModeActive === 'function') {
      window.setPhoneMappingModeActive(true);
    }
    window.RcAutomationMode?.off();
    // CFG mode is exclusive with MAP: opening MAP must close CFG.
    if (window.RcConfigModeInstance && typeof window.RcConfigModeInstance.off === 'function') {
      window.RcConfigModeInstance.off();
    }
    // MAP is an overlay, not a page. Routing it through showPhonePage() made
    // the layout persist "mapping" as the active page; restoring that on the
    // next load hid every real page and opened the app on a black screen.
    // Mark the body directly and leave the page router out of it.
    document.body.dataset.page = 'mapping';
    // Restore the visibility of the previous page so user sees real interface
    const prevPageEl = document.querySelector(`.page[data-page="${state.previousPage}"]`);
    if (prevPageEl) prevPageEl.classList.remove('hidden');

    const overlay = $('mapping-mode');
    if (overlay) overlay.classList.remove('hidden');
    syncOverlayPresentation();
    setStatus(T('map.loading', 'Loading...'), 'loading');
    if (typeof setTimeout === 'function' && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      setTimeout(() => window.dispatchEvent(new Event('resize')), 150);
    }
    return loadMobileMappingData();
  }

  function updatePageControlHighlights() {
    document.querySelectorAll('[data-name].selected-control').forEach((el) => {
      el.classList.remove('selected-control');
    });
    if (state.selectedControl) {
      const base = state.selectedControl.split('.')[0];
      const el = document.querySelector(`[data-name="${base}"]`);
      if (el) {
        el.classList.add('selected-control');
      }
    }
  }

  function renderAll() {
    renderPresets();
    renderControls();
    renderDetail();
    syncOverlayPresentation();
    updatePageControlHighlights();
  }

  function syncOverlayPresentation() {
    const editing = Boolean(state.selectedControl);
    const overlay = $('mapping-mode');
    const armedStrip = $('map-armed-strip');
    const detail = $('map-mobile-detail');
    const detailPane = detail?.closest('.map-pane-right');
    if (overlay) overlay.dataset.state = editing ? 'editing' : 'armed';
    if (armedStrip) armedStrip.classList.toggle('hidden', editing);
    if (detailPane) detailPane.classList.toggle('hidden', !editing);
  }

  function closeMappingMode() {
    if (!state.open) return;
    curveHold?.detach();
    curveHold = null;
    state.open = false;
    state.selectedControl = null;
    state.pickerMode = null;
    state.pendingConflict = null;
    document.body.classList.remove('mapping-mode');
    const btn = $('btn-map-mode');
    if (btn) {
      btn.classList.remove('on');
      btn.setAttribute('aria-pressed', 'false');
    }
    if (typeof window.setPhoneMappingModeActive === 'function') {
      window.setPhoneMappingModeActive(false);
    }
    const overlay = $('mapping-mode');
    if (overlay) overlay.classList.add('hidden');
    syncOverlayPresentation();
    const previousPage = state.previousPage || 'performance';
    if (typeof window.showPhonePage === 'function') {
      window.showPhonePage(previousPage);
    }
    document.querySelectorAll('[data-name].selected-control').forEach((el) => {
      el.classList.remove('selected-control');
    });
    if (typeof setTimeout === 'function' && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      setTimeout(() => window.dispatchEvent(new Event('resize')), 150);
    }
  }
  function renderPresets() {
    const el = $('map-mobile-presets');
    if (!el) return;
    el.innerHTML = '';
    const select = document.createElement('select');
    select.className = 'map-preset-select';
    for (const preset of state.presets) {
      const option = document.createElement('option');
      option.value = preset;
      option.textContent = preset;
      option.selected = preset === state.currentPreset;
      select.appendChild(option);
    }
    select.addEventListener('change', () => loadMobileMappingPreset(select.value));
    el.appendChild(select);

    const name = document.createElement('input');
    name.className = 'map-preset-name';
    name.type = 'text';
    name.setAttribute('aria-label', 'Preset name');
    name.autocapitalize = 'none';
    el.appendChild(name);

    const save = document.createElement('button');
    save.type = 'button';
    save.textContent = T('mm.save', 'Save');
    save.addEventListener('click', () => saveMobileMappingPreset(name.value));
    el.appendChild(save);

    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = T('mm.delete', 'Delete');
    del.addEventListener('click', () => {
      if (window.confirm && !window.confirm(T('map.confirmDeletePreset', 'Delete preset "{name}"?', {name: select.value}))) return;
      deleteMobileMappingPreset(select.value);
    });
    el.appendChild(del);

    const clearAll = document.createElement('button');
    clearAll.type = 'button';
    clearAll.className = 'map-action-danger';
    clearAll.textContent = T('mm.clearAll', 'Clear All');
    clearAll.addEventListener('click', () => { void clearAllMobileMappings(); });
    el.appendChild(clearAll);
  }

  function renderControls() {
    const el = $('map-mobile-controls');
    if (!el) return;
    el.innerHTML = '';
    const filter = (($('map-mobile-search') && $('map-mobile-search').value) || '').trim().toLowerCase();

    for (const group of CONTROL_GROUPS) {
      const matches = group.items.filter((name) => !filter || name.toLowerCase().includes(filter) || controlLabel(name).toLowerCase().includes(filter));
      if (matches.length === 0) continue;
      const groupEl = document.createElement('section');
      groupEl.className = 'map-control-group';
      const head = document.createElement('h3');
      head.textContent = group.group;
      groupEl.appendChild(head);
      for (const name of matches) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'map-control-row';
        row.dataset.control = name;
        row.classList.toggle('selected', state.selectedControl === name);
        const targets = targetsForControl(name);
        row.textContent = `${controlLabel(name)} ${targets.length ? `(${targets.length})` : ''}`;
        row.addEventListener('click', () => {
          state.selectedControl = name;
          state.selectedTargetIndex = 0;
          renderAll();
        });
        groupEl.appendChild(row);
      }
      el.appendChild(groupEl);
    }
  }

  function renderPresetsInline(container) {
    container.innerHTML = '';
    const select = document.createElement('select');
    select.className = 'map-preset-select';
    for (const preset of state.presets) {
      const option = document.createElement('option');
      option.value = preset;
      option.textContent = preset;
      option.selected = preset === state.currentPreset;
      select.appendChild(option);
    }
    select.addEventListener('change', () => loadMobileMappingPreset(select.value));
    container.appendChild(select);

    const name = document.createElement('input');
    name.className = 'map-preset-name';
    name.type = 'text';
    name.placeholder = 'New Preset...';
    name.setAttribute('aria-label', 'Preset name');
    name.autocapitalize = 'none';
    container.appendChild(name);

    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'map-mini-btn';
    save.textContent = T('mm.save', 'Save');
    save.addEventListener('click', () => {
      saveMobileMappingPreset(name.value);
      name.value = '';
    });
    container.appendChild(save);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'map-mini-btn';
    del.textContent = T('mm.delete', 'Delete');
    del.addEventListener('click', () => {
      if (window.confirm && !window.confirm(T('map.confirmDeletePreset', 'Delete preset "{name}"?', {name: select.value}))) return;
      deleteMobileMappingPreset(select.value);
    });
    container.appendChild(del);


  }

  function renderDetail() {
    const el = $('map-mobile-detail');
    if (!el) return;
    el.innerHTML = '';
    
    // Toggle details pane visibility based on selectedControl
    const pane = el.closest('.map-pane-right');
    if (pane) {
      if (state.selectedControl) {
        pane.classList.remove('hidden');
      } else {
        pane.classList.add('hidden');
      }
    }

    if (state.pickerMode === 'target') {
      renderTargetPicker(el);
      return;
    }
    if (state.pickerMode === 'midi') {
      renderMidiPicker(el);
      return;
    }
    if (state.pickerMode === 'clipTrack') {
      renderClipTrackPicker(el);
      return;
    }
    if (state.pickerMode === 'clip') {
      renderClipPicker(el);
      return;
    }
    if (state.pickerMode === 'cue') {
      renderCuePicker(el);
      return;
    }
    if (!state.selectedControl) {
      el.textContent = T('mm.selectControl', 'Select a control');
      return;
    }

    const targets = targetsForControl(state.selectedControl);
    const isNoteEditor = targets[state.selectedTargetIndex]?.mode === 'trigger_note';
    if (pane) pane.classList.add('map-note-pane');
    const management = document.createElement('details');
    management.className = 'map-note-management';
    const summary = document.createElement('summary');
    summary.textContent = T('mm.presets', 'Presets');
    management.appendChild(summary);

    // Status and refresh row
    const statusRow = document.createElement('div');
    statusRow.className = 'map-detail-header-row';
    const statusEl = document.createElement('div');
    statusEl.className = 'map-detail-status';
    const originalStatus = $('map-mobile-status');
    statusEl.textContent = originalStatus ? originalStatus.textContent : 'Ready';
    statusEl.dataset.kind = originalStatus ? originalStatus.dataset.kind : '';
    statusRow.appendChild(statusEl);

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'map-mini-btn';
    refreshBtn.textContent = T('mm.refresh', 'Refresh');
    refreshBtn.addEventListener('click', loadMobileMappingData);
    statusRow.appendChild(refreshBtn);
    management.appendChild(statusRow);

    // Presets inline
    const presetsRow = document.createElement('div');
    presetsRow.className = 'map-detail-presets-row';
    renderPresetsInline(presetsRow);
    management.appendChild(presetsRow);

    const title = document.createElement('h2');
    title.className = 'map-detail-title';
    title.textContent = controlLabel(state.selectedControl);

    const deselectBtn = document.createElement('button');
    deselectBtn.type = 'button';
    deselectBtn.className = 'map-mini-btn';
    deselectBtn.textContent = T('mm.close', 'Close');
    deselectBtn.style.float = 'right';
    deselectBtn.addEventListener('click', () => {
      state.selectedControl = null;
      renderAll();
    });
    title.appendChild(deselectBtn);
    el.appendChild(title);
    const actions = document.createElement('div');
    actions.className = 'map-detail-actions';
    el.appendChild(actions);

    if (state.selectedControl && (state.selectedControl.startsWith('xy-1.') || state.selectedControl.startsWith('xy-2.'))) {
      const base = state.selectedControl.split('.')[0];
      const activeAxis = state.selectedControl.split('.')[1] || 'x';

      const axisSelector = document.createElement('div');
      axisSelector.className = 'map-xy-axis-selector';

      const btnX = document.createElement('button');
      btnX.type = 'button';
      btnX.className = `map-axis-tab${activeAxis === 'x' ? ' active' : ''}`;
      btnX.textContent = T('mm.xAxis', 'X Axis (Horizontal)');
      btnX.addEventListener('click', () => {
        state.selectedControl = `${base}.x`;
        state.selectedTargetIndex = 0;
        renderAll();
      });

      const btnY = document.createElement('button');
      btnY.type = 'button';
      btnY.className = `map-axis-tab${activeAxis === 'y' ? ' active' : ''}`;
      btnY.textContent = T('mm.yAxis', 'Y Axis (Vertical)');
      btnY.addEventListener('click', () => {
        state.selectedControl = `${base}.y`;
        state.selectedTargetIndex = 0;
        renderAll();
      });

      axisSelector.appendChild(btnX);
      axisSelector.appendChild(btnY);
      el.appendChild(axisSelector);
    }

    if (state.selectedControl && ['sensor.vision.x', 'sensor.vision.y', 'sensor.vision.z'].includes(state.selectedControl)) {
      const filterConfig = document.createElement('div');
      filterConfig.className = 'map-vision-filter-panel';

      const filterTitle = document.createElement('div');
      filterTitle.className = 'map-vision-filter-title';
      filterTitle.textContent = T('mm.visionFilter', 'VISION SENSOR FILTER (1€)');
      filterConfig.appendChild(filterTitle);

      const isDepth = state.selectedControl === 'sensor.vision.z';
      const getAxisFilters = () => window.currentVisionProcessor?.positionFilters;

      const createSliderRow = (label, prop, min, max, step) => {
        const row = document.createElement('div');
        row.className = 'map-vision-filter-row';
        const lbl = document.createElement('span');
        lbl.className = 'map-vision-filter-label';
        lbl.textContent = label;
        const input = document.createElement('input');
        input.type = 'range';
        input.className = 'morph-slider map-vision-slider';
        input.min = min;
        input.max = max;
        input.step = step;
        const valSpan = document.createElement('span');
        valSpan.className = 'map-vision-filter-value';

        function paintProgress(el) {
          const mn = Number(el.min) || 0;
          const mx = Number(el.max) || 1;
          const vl = Number(el.value) || 0;
          const pct = (mx - mn) === 0 ? 0 : ((vl - mn) / (mx - mn)) * 100;
          if (typeof el.style.setProperty === 'function') {
            el.style.setProperty('--range-progress', `${Number.isFinite(pct) ? pct : 0}%`);
          }
        }

        const updateUI = () => {
          const filters = getAxisFilters();
          if (!filters) {
            valSpan.textContent = '-';
            return;
          }
          const f = isDepth ? filters.z : filters.x;
          input.value = f[prop];
          paintProgress(input);
          valSpan.textContent = Number(f[prop]).toFixed(1);
        };
        updateUI();

        input.addEventListener('input', () => {
          paintProgress(input);
          const filters = getAxisFilters();
          if (filters) {
            const v = Number(input.value);
            if (isDepth) {
               filters.z[prop] = v;
            } else {
               filters.x[prop] = v;
               filters.y[prop] = v;
            }
            valSpan.textContent = v.toFixed(1);
          }
        });
        row.appendChild(lbl);
        row.appendChild(input);
        row.appendChild(valSpan);
        return row;
      };

      filterConfig.appendChild(createSliderRow('minCutoff', 'minCutoff', '0.1', '5.0', '0.1'));
      filterConfig.appendChild(createSliderRow('beta', 'beta', '0.0', '10.0', '0.1'));
      el.appendChild(filterConfig);
    }

    if (state.pendingConflict) {
      const banner = document.createElement('div');
      banner.className = 'map-conflict';
      banner.textContent = `Already mapped to ${controlLabel(state.pendingConflict.owner)}`;
      const replace = document.createElement('button');
      replace.type = 'button';
      replace.textContent = T('mm.replace', 'Replace');
      replace.addEventListener('click', async () => {
        const conflict = state.pendingConflict;
        if (!conflict) return;
        replace.disabled = true;
        setStatus(T('map.replacing', 'Replacing {control}...', {control: controlLabel(conflict.owner)}), 'loading');
        const response = await replaceMobileMappingConflict(conflict.owner, conflict.target);
        if (response && response.ok === false) {
          replace.disabled = false;
          renderDetail();
          return;
        }
        state.pendingConflict = null;
        state.selectedTargetIndex = Math.max(0, targetsForControl(state.selectedControl).length - 1);
        setStatus(T('map.replaced', 'Replaced mapping from {control}.', {control: controlLabel(conflict.owner)}), 'ok');
        renderAll();
      });
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.textContent = T('mm.cancel', 'Cancel');
      cancel.addEventListener('click', () => { state.pendingConflict = null; renderDetail(); });
      banner.appendChild(replace);
      banner.appendChild(cancel);
      el.appendChild(banner);
    }

    const list = document.createElement('div');
    list.className = 'map-bound-list';
    for (let i = 0; i < targets.length; i += 1) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'map-bound-target';
      row.dataset.targetIndex = String(i);
      row.classList.toggle('selected', i === state.selectedTargetIndex);
      row.setAttribute('aria-pressed', String(i === state.selectedTargetIndex));
      const type = document.createElement('span');
      type.className = 'map-bound-type';
      type.textContent = targets[i].type === 'clip_launch'
        ? T('mm.launchClip', 'Launch Clip')
        : targets[i].type === 'cue_jump'
          ? T('mm.jumpCue', 'Jump to Cue')
          : targets[i].mode === 'trigger_note' ? T('mm.triggerNote', 'Trigger Note') : T('mm.bind', 'Bind');
      const destination = document.createElement('span');
      destination.className = 'map-bound-destination';
      destination.textContent = targetLabel(targets[i], false);
      row.appendChild(type);
      row.appendChild(destination);
      row.addEventListener('click', () => {
        state.selectedTargetIndex = i;
        renderDetail();
      });
      list.appendChild(row);
    }
    if (targets.length && (!isNoteEditor || targets.length > 1)) {
      const group = document.createElement('section');
      group.className = 'map-control-mappings';
      group.setAttribute('aria-label', `${controlLabel(state.selectedControl)} · ${T('mm.controlMappings', 'Mappings')}`);
      const heading = document.createElement('h3');
      heading.className = 'map-control-mappings-title';
      heading.textContent = T('mm.controlMappings', 'Mappings');
      const count = document.createElement('span');
      count.className = 'map-control-mappings-count';
      count.textContent = String(targets.length);
      heading.appendChild(count);
      group.appendChild(heading);
      group.appendChild(list);
      el.appendChild(group);
    }

    if (targets[state.selectedTargetIndex]) {
      renderTargetEditor(el, targets[state.selectedTargetIndex]);
    }

    if (targets.length) {
      const bind = document.createElement('button');
      bind.type = 'button';
      bind.textContent = T('mm.bind', 'Bind');
      bind.addEventListener('click', openTargetPicker);
      actions.appendChild(bind);

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.textContent = T('mm.triggerNote', 'Trigger Note');
      trigger.addEventListener('click', () => openMidiTrackPicker('trigger_note'));
      actions.appendChild(trigger);

      const launch = document.createElement('button');
      launch.type = 'button';
      launch.textContent = T('mm.launchClip', 'Launch Clip');
      launch.addEventListener('click', () => openClipTrackPicker('new'));
      actions.appendChild(launch);
      const jump = document.createElement('button');
      jump.type = 'button';
      jump.textContent = T('mm.jumpCue', 'Jump to Cue');
      jump.addEventListener('click', () => openCuePicker('new'));
      actions.appendChild(jump);
      const isClipEditor = targets[state.selectedTargetIndex]?.type === 'clip_launch';
      const isCueEditor = targets[state.selectedTargetIndex]?.type === 'cue_jump';
      bind.classList.toggle('active', !isNoteEditor && !isClipEditor && !isCueEditor);
      trigger.classList.toggle('active', isNoteEditor);
      launch.classList.toggle('active', isClipEditor);
      jump.classList.toggle('active', isCueEditor);
    }

    const unbind = document.createElement('button');
    unbind.type = 'button';
    unbind.className = 'map-action-danger';
    unbind.disabled = !targets.length;
    unbind.textContent = T('mm.unbindTarget', 'Unbind Target');
    unbind.addEventListener('click', async () => {
      if (window.confirm && !window.confirm(T('map.confirmRemove', 'Remove this mapping?'))) return;
      await removeMobileMappingTarget(state.selectedTargetIndex);
      state.selectedTargetIndex = 0;
      renderDetail();
    });
    actions.appendChild(unbind);

    const clearControl = document.createElement('button');
    clearControl.type = 'button';
    clearControl.className = 'map-action-danger';
    clearControl.disabled = !targets.length;
    clearControl.textContent = T('mm.clearControl', 'Clear Control');
    clearControl.addEventListener('click', async () => {
      if (window.confirm && !window.confirm(T('map.confirmClearControl', 'Clear all mappings for this control?'))) return;
      await clearSelectedMobileControl();
      state.selectedTargetIndex = 0;
      renderDetail();
    });
    actions.appendChild(clearControl);

    const clearAll = document.createElement('button');
    clearAll.type = 'button';
    clearAll.className = 'map-action-danger map-action-clear-all';
    clearAll.textContent = T('mm.clearAllMappings', 'Clear All Mappings');
    clearAll.addEventListener('click', () => { void clearAllMobileMappings(); });
    actions.appendChild(clearAll);
    if (!targets.length) {
      const entry = document.createElement('div');
      entry.className = 'map-entry';
      const heading = document.createElement('h3');
      heading.textContent = T('mm.chooseMapping', 'What should this control do?');
      entry.appendChild(heading);
      for (const [kind, label, description, action] of [
        ['bind', T('mm.bind', 'Bind'), T('mm.bindDescription', 'Control a Live parameter, continuously or as a toggle.'), openTargetPicker],
        ['note', T('mm.triggerNote', 'Trigger Note'), T('mm.noteDescription', 'Play a MIDI note when this control activates.'), () => openMidiTrackPicker('trigger_note')],
        ['clip', T('mm.launchClip', 'Launch Clip'), T('mm.launchClipDescription', 'Ask Live for a Session clip when this control activates.'), () => openClipTrackPicker('new')],
        ['cue', T('mm.jumpCue', 'Jump to Cue'), T('mm.jumpCueDescription', 'Move the playhead to a locator when this control activates.'), () => openCuePicker('new')],
      ]) {
        const choice = document.createElement('button');
        choice.type = 'button';
        choice.className = 'map-entry-choice';
        choice.dataset.kind = kind;
        const icon = document.createElement('span');
        icon.className = `map-choice-icon map-icon-${kind}`;
        icon.setAttribute('aria-hidden', 'true');
        const name = document.createElement('strong');
        name.textContent = label;
        const explanation = document.createElement('span');
        explanation.className = 'map-entry-description';
        explanation.textContent = description;
        choice.appendChild(icon);
        choice.appendChild(name);
        choice.appendChild(explanation);
        choice.addEventListener('click', action);
        entry.appendChild(choice);
      }
      el.appendChild(entry);
    }
    el.appendChild(management);

  }

  function renderMidiPicker(container) {
    container.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'map-picker-head';
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = T('mm.back', 'Back');
    back.addEventListener('click', closePicker);
    head.appendChild(back);
    const title = document.createElement('strong');
    title.textContent = T('mm.triggerNote', 'Trigger Note');
    head.appendChild(title);
    appendPickerRefresh(head);
    container.appendChild(head);

    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'map-picker-search';
    search.placeholder = 'Search MIDI tracks…';
    search.value = state.pickerFilter || '';
    search.addEventListener('input', () => {
      state.pickerFilter = search.value;
      populateMidiList();
    });
    container.appendChild(search);

    const statusRow = document.createElement('div');
    statusRow.className = 'map-detail-header-row';
    const statusEl = document.createElement('div');
    statusEl.className = 'map-detail-status';
    const originalStatus = $('map-mobile-status');
    statusEl.textContent = originalStatus ? originalStatus.textContent : 'Ready';
    statusEl.dataset.kind = originalStatus ? originalStatus.dataset.kind : '';
    statusRow.appendChild(statusEl);
    container.appendChild(statusRow);

    const list = document.createElement('div');
    list.className = 'map-picker-list';
    container.appendChild(list);

    function populateMidiList() {
      list.innerHTML = '';
      const filter = (state.pickerFilter || '').toLowerCase().trim();
      const tracks = state.allTargets.filter((item) => {
        if (!item.isMidi) return false;
        if (item.trackKind && item.trackKind !== 'track') return false;
        if (!filter) return true;
        const name = (item.name || `Track ${item.trackIndex + 1}`).toLowerCase();
        return name.includes(filter);
      });
      for (const track of tracks) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'map-picker-row';
        row.disabled = state.busy;
        row.textContent = state.busy ? 'Installing...' : (track.name || `Track ${track.trackIndex + 1}`);
        row.addEventListener('click', async () => {
          if (state.changeTargetIndex !== null && state.changeTargetIndex !== undefined) {
            const targets = targetsForControl(state.selectedControl).slice();
            const target = targets[state.changeTargetIndex];
            if (target) {
              state.busy = true;
              renderDetail();
              const install = await command('addUdpReceiverToTrack', { trackIndex: track.trackIndex });
              state.busy = false;
              if (!install.ok || !install.result || !install.result.success) {
                setStatus(receiverFailure(install), 'error');
                renderDetail();
                return;
              }
              target.trackIndex = track.trackIndex;
              target.trackKind = 'track';
              await saveTargetsForSelected(targets);
              state.changeTargetIndex = null;
              closePicker();
              return;
            }
          }
          const result = await createMobileMidiTarget(track, state.midiTargetMode);
          if (result === false || result?.ok === false) return;
          closePicker();
        });
        list.appendChild(row);
      }
    }

    populateMidiList();
  }

  function addEditorSelect(container, label, field, value, options) {
    const wrap = document.createElement('label');
    wrap.className = 'map-editor-field';
    const span = document.createElement('span');
    span.textContent = label;
    const select = document.createElement('select');
    for (const option of options) {
      const optionValue = typeof option === 'string' ? option : option.value;
      const optionLabel = typeof option === 'string' ? option : option.label;
      const item = document.createElement('option');
      item.value = optionValue;
      item.textContent = optionLabel;
      item.selected = optionValue === value;
      select.appendChild(item);
    }
    select.addEventListener('change', () => updateMobileTargetField(field, select.value));
    wrap.appendChild(span);
    wrap.appendChild(select);
    container.appendChild(wrap);
  }

  function addEditorNumber(container, label, field, value, min, max, step) {
    const wrap = document.createElement('label');
    wrap.className = 'map-editor-field';
    const span = document.createElement('span');
    span.textContent = label;
    const input = document.createElement('input');
    input.type = 'number';
    input.inputMode = 'decimal';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.addEventListener('input', () => updateMobileTargetField(field, input.value, { refresh: false }));
    input.addEventListener('change', () => updateMobileTargetField(field, input.value));
    wrap.appendChild(span);
    wrap.appendChild(input);
    container.appendChild(wrap);
  }

  let activeAnimationId = null;
  let curveHold = null;

  function getActiveTarget() {
    if (!state.selectedControl) return null;
    const targets = targetsForControl(state.selectedControl);
    return targets[state.selectedTargetIndex] || null;
  }

  function startCanvasAnimation(canvas, readoutEl) {
    if (activeAnimationId) {
      cancelAnimationFrame(activeAnimationId);
      activeAnimationId = null;
    }

    if (typeof canvas.getContext !== 'function') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const run = () => {
      if (!state.open || !state.selectedControl || state.pickerMode) {
        activeAnimationId = null;
        return;
      }

      const activeTarget = getActiveTarget();
      if (!activeTarget) {
        activeAnimationId = null;
        return;
      }

      const rawVal = window.currentControlStates ? (window.currentControlStates[state.selectedControl] ?? 0.5) : 0.5;
      
      let hostVal = null;
      if (activeTarget.takeoverMode === 'pickup') {
        const feedback = window.currentSafeFeedback ? window.currentSafeFeedback[state.selectedControl] : null;
        if (feedback && feedback.hostValue !== undefined) {
          hostVal = Number(feedback.hostValue);
        }
      }
      
      // Keep the drawing and pointer geometry in CSS pixels at every drawer size.
      const width = Math.round(canvas.clientWidth || canvas.width);
      if (canvas.width !== width) canvas.width = width;
      drawCurve(canvas, ctx, activeTarget, rawVal, readoutEl, hostVal);
      activeAnimationId = requestAnimationFrame(run);
    };

    activeAnimationId = requestAnimationFrame(run);
  }

  function curvePlotGeometry(canvas) {
    // Reserve room for the complete handles, strokes and live marker at 0/1.
    // Rendering and pointer interaction must use the same inset transform.
    const padding = 14;
    const width = Math.max(1, canvas.width - padding * 2);
    const height = Math.max(1, canvas.height - padding * 2);
    const clamp = (value) => Math.max(0, Math.min(1, value));
    return {
      x: (value) => padding + clamp(value) * width,
      y: (value) => padding + (1 - clamp(value)) * height,
      valueAtY: (pixel) => clamp(1 - (pixel - padding) / height),
    };
  }

  function curveBaseValue(value, curve) {
    if (curve === 'exponential') return value * value;
    if (curve === 'logarithmic') return Math.sqrt(Math.max(0, value));
    if (curve === 's-curve') return 0.5 * (1 - Math.cos(value * Math.PI));
    return value;
  }

  function curvePreviewInput(input, target) {
    const inMin = target.inMin ?? 0;
    const inMax = target.inMax ?? 1;
    return inMax > inMin
      ? Math.max(0, Math.min(1, (input - inMin) / (inMax - inMin)))
      : input >= inMin ? 1 : 0;
  }

  function curvePreviewShape(value, target) {
    if (!Number.isFinite(value)) return 0;
    let result = curveBaseValue(value, target.curve);
    const drive = target.drive ?? 0;
    if (drive !== 0) result = Math.max(0, Math.min(1, result + drive));
    // Match src/live/curves.ts, including the safe compander bounds.
    const compressor = Math.max(-0.99, Math.min(0.99, target.compressor ?? 0));
    if (compressor < 0) return result * (1 + compressor) - 0.5 * compressor;
    if (compressor > 0) {
      const diff = result - 0.5;
      return 0.5 + Math.sign(diff) * 0.5 * Math.pow(Math.abs(diff) * 2, 1 - compressor * 0.8);
    }
    return result;
  }

  function curvePreviewOutput(input, target) {
    const outMin = target.outMin ?? 0;
    const outMax = target.outMax ?? 1;
    return outMin + curvePreviewShape(curvePreviewInput(input, target), target) * (outMax - outMin);
  }

  function inverseCurveCompression(value, target) {
    const compressor = Math.max(-0.99, Math.min(0.99, target.compressor ?? 0));
    let result = value;
    if (compressor < 0) result = (value + 0.5 * compressor) / (1 + compressor);
    else if (compressor > 0) {
      const diff = Math.max(0, Math.min(1, value)) - 0.5;
      result = 0.5 + Math.sign(diff) * 0.5 * Math.pow(Math.abs(diff) * 2, 1 / (1 - compressor * 0.8));
    }
    return Math.max(0, Math.min(1, result));
  }

  function curveHandlePositions(canvas, target, plot = curvePlotGeometry(canvas)) {
    const inMin = target.inMin ?? 0;
    const inMax = target.inMax ?? 1;
    return [['outMin', inMin], ['outMax', inMax], ['drive', (inMin + inMax) / 2]].map(([name, input]) => ({
      name,
      x: plot.x(input),
      y: plot.y(curvePreviewOutput(input, target)),
    }));
  }

  function drawCurve(canvas, ctx, target, currentInput, readoutEl, hostVal) {
    const w = canvas.width;
    const h = canvas.height;
    const plot = curvePlotGeometry(canvas);

    ctx.fillStyle = '#141414';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1;
    for (let i = 0.25; i < 1; i += 0.25) {
      ctx.beginPath();
      ctx.moveTo(plot.x(i), plot.y(0));
      ctx.lineTo(plot.x(i), plot.y(1));
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(plot.x(0), plot.y(i));
      ctx.lineTo(plot.x(1), plot.y(i));
      ctx.stroke();
    }

    const inMin = target.inMin ?? 0;
    const inMax = target.inMax ?? 1;

    ctx.strokeStyle = '#ffa133';
    ctx.lineWidth = 2.5;
    ctx.beginPath();

    // Sample the handle inputs explicitly so the polyline passes through them.
    const samples = Array.from({ length: 61 }, (_, i) => i / 60);
    samples.push(inMin, inMax, (inMin + inMax) / 2);
    samples.sort((a, b) => a - b);
    for (const [i, pct] of samples.entries()) {
      const yVal = curvePreviewOutput(pct, target);
      const cx = plot.x(pct);
      const cy = plot.y(yVal);
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    }
    ctx.stroke();

    const scaledOutput = curvePreviewOutput(currentInput, target);

    const dotX = plot.x(currentInput);
    const dotY = plot.y(scaledOutput);

    ctx.fillStyle = 'rgba(255, 149, 0, 0.35)';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff9500';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 4, 0, Math.PI * 2);
    ctx.fill();

    if (hostVal !== null && hostVal !== undefined) {
      const hostY = plot.y(hostVal);
      // Draw horizontal dashed line
      ctx.strokeStyle = 'rgba(255, 100, 100, 0.4)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(plot.x(0), hostY);
      ctx.lineTo(plot.x(1), hostY);
      ctx.stroke();
      ctx.setLineDash([]);
      
      // Draw ghost dot at the current sensor X but host Y
      ctx.fillStyle = 'rgba(255, 100, 100, 0.7)';
      ctx.beginPath();
      ctx.arc(dotX, hostY, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw 3 curve editing handles: left (outMin), right (outMax), middle (drive / transition)
    const handleRadius = 8;
    const [leftHandle, rightHandle, midHandle] = curveHandlePositions(canvas, target, plot);
    // A held handle (touch hold-to-edit or mouse drag) gets a selection ring.
    const selectedHandle = canvas.dataset?.holdEdit;
    const held = [leftHandle, rightHandle, midHandle].find((handle) => handle.name === selectedHandle);
    if (held) {
      ctx.strokeStyle = '#ffa133';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(held.x, held.y, handleRadius + 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw left handle (outMin)
    ctx.fillStyle = '#ffa133';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(leftHandle.x, leftHandle.y, handleRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Draw right handle (outMax)
    ctx.fillStyle = '#ffa133';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rightHandle.x, rightHandle.y, handleRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Draw middle handle (shape / transition drive)
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffa133';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(midHandle.x, midHandle.y, handleRadius + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (readoutEl) {
      // Say when the number is the last known reading rather than a live one,
      // so a held parameter never looks like it dropped to zero.
      const lost = window.currentControlLost && state.selectedControl
        ? window.currentControlLost[state.selectedControl] === true
        : false;
      const values = { in: currentInput.toFixed(2), out: scaledOutput.toFixed(2) };
      readoutEl.textContent = lost
        ? T('mm.inOutLost', 'NO SIGNAL — last In: {in} | Out: {out}', values)
        : T('mm.inOutLive', 'In: {in} | Out: {out}', values);
    }
  }

  function formatSliderValue(val, step, unit) {
    const num = Number(val) || 0;
    const isInt = step >= 1 && Number.isInteger(step);
    const formatted = isInt ? Math.round(num).toString() : num.toFixed(2);
    return unit ? `${formatted}${unit}` : formatted;
  }

  function paintProgress(el) {
    const mn = Number(el.min) || 0;
    const mx = Number(el.max) || 1;
    const vl = Number(el.value) || 0;
    const pct = (mx - mn) === 0 ? 0 : ((vl - mn) / (mx - mn)) * 100;
    if (typeof el.style?.setProperty === 'function') {
      el.style.setProperty('--range-progress', `${Number.isFinite(pct) ? pct : 0}%`);
    }
  }

  const EDITOR_SLIDER_DEFAULTS = Object.freeze({
    inMin: 0,
    inMax: 1,
    outMin: 0,
    outMax: 1,
    idleValue: 0,
    neutralValue: 0,
    drive: 0,
    compressor: 0,
    smooth: 0,
    threshold: 0.5,
    midiVelocity: 100,
    noteDurationMs: 80,
  });

  function syncSliderDOM(field, value) {
    const input = document.querySelector(`.map-editor-slider-input[data-field="${field}"]`);
    if (!input) return;
    input.value = String(value);
    paintProgress(input);
    const wrap = input.closest?.('.map-editor-slider-wrap');
    const valEl = wrap?.querySelector?.('.map-editor-slider-value');
    if (valEl) {
      const step = Number(input.step) || 0.01;
      const unit = field === 'noteDurationMs' ? 'ms' : '';
      valEl.textContent = formatSliderValue(value, step, unit);
    }
  }

  function addEditorSlider(container, labelText, field, value, min, max, step, unit = '') {
    const wrap = document.createElement('div');
    wrap.className = 'map-editor-slider-wrap';
    wrap.dataset.field = field;

    const labelRow = document.createElement('div');
    labelRow.className = 'map-editor-slider-label-row';

    const label = document.createElement('span');
    label.className = 'map-editor-slider-label';
    label.textContent = labelText;

    const valEl = document.createElement('span');
    valEl.className = 'map-editor-slider-value';
    valEl.textContent = formatSliderValue(value, step, unit);

    labelRow.appendChild(label);
    labelRow.appendChild(valEl);
    wrap.appendChild(labelRow);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.className = 'morph-slider map-editor-slider-input';
    input.dataset.field = field;
    input.setAttribute('aria-label', labelText);

    paintProgress(input);

    input.addEventListener('input', () => {
      paintProgress(input);
      valEl.textContent = formatSliderValue(input.value, step, unit);
      updateMobileTargetField(field, input.value, { refresh: false });
    });
    input.addEventListener('change', () => {
      paintProgress(input);
      updateMobileTargetField(field, input.value);
    });

    const resetToDefault = () => {
      const defaultVal = EDITOR_SLIDER_DEFAULTS[field];
      if (defaultVal === undefined) return;
      input.value = String(defaultVal);
      paintProgress(input);
      valEl.textContent = formatSliderValue(defaultVal, step, unit);
      updateMobileTargetField(field, defaultVal);
      setStatus(T('map.resetDefault', '{label} restored to default ({value})', {label: labelText, value: formatSliderValue(defaultVal, step, unit)}), 'ok');
    };

    // Double-click reset (mouse / pointer)
    input.addEventListener('dblclick', (e) => {
      e.preventDefault();
      resetToDefault();
    });
    wrap.addEventListener('dblclick', (e) => {
      if (e.target === input) return;
      e.preventDefault();
      resetToDefault();
    });

    // Touch: track taps with strict timing (60-320ms) and distance (<12px) to prevent accidental double-tap resets
    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;
    wrap.addEventListener('touchend', (e) => {
      if (!e.changedTouches || e.changedTouches.length !== 1) return;
      const touch = e.changedTouches[0];
      const now = Date.now();
      const dt = now - lastTapTime;
      const dx = Math.abs(touch.clientX - lastTapX);
      const dy = Math.abs(touch.clientY - lastTapY);
      if (dt > 60 && dt < 320 && dx < 12 && dy < 12) {
        lastTapTime = 0;
        resetToDefault();
      } else {
        lastTapTime = now;
        lastTapX = touch.clientX;
        lastTapY = touch.clientY;
      }
    }, { passive: true });

    wrap.appendChild(input);
    container.appendChild(wrap);
  }

  function renderTriggerNoteEditor(container, target) {
    const wrap = document.createElement('div');
    wrap.className = 'map-trigger-editor';
    const section = (key, title) => {
      const block = document.createElement('section');
      block.className = 'map-note-section';
      block.dataset.section = key;
      const heading = document.createElement('h3');
      heading.className = 'map-note-section-title';
      heading.textContent = title;
      block.appendChild(heading);
      wrap.appendChild(block);
      return block;
    };
    const destinationSection = section('destination', T('mm.destination', 'Destination'));
    const noteSection = section('note', T('mm.noteLabel', 'Note'));
    const triggerSection = section('trigger', T('mm.triggerSection', 'Trigger'));

    // 1. Header with Destination Track and [TROCAR] button
    const header = document.createElement('div');
    header.className = 'map-trigger-header';
    const targetKind = target.trackKind || 'track';
    const track = state.allTargets.find((item) => item.trackIndex === target.trackIndex && (item.trackKind || 'track') === targetKind);
    const trackName = track ? (track.name || `Track ${(target.trackIndex ?? 0) + 1}`) : `Track ${(target.trackIndex ?? 0) + 1}`;

    const trackLabel = document.createElement('div');
    trackLabel.className = 'map-trigger-track-label';
    trackLabel.textContent = trackName;
    header.appendChild(trackLabel);

    const changeBtn = document.createElement('button');
    changeBtn.type = 'button';
    changeBtn.className = 'map-btn-change-target';
    changeBtn.textContent = T('mm.changeTarget', 'Change');
    changeBtn.addEventListener('click', () => {
      state.changeTargetIndex = state.selectedTargetIndex;
      openMidiTrackPicker();
    });
    header.appendChild(changeBtn);
    destinationSection.appendChild(header);

    // 2. Receiver v2 Status Badge
    const receiverBadge = document.createElement('div');
    receiverBadge.className = 'map-receiver-badge';
    receiverBadge.textContent = T('mm.receiverReady', 'RECEIVER v2: READY');
    destinationSection.appendChild(receiverBadge);

    command('addUdpReceiverToTrack', { trackIndex: target.trackIndex ?? 0 }).then((res) => {
      if (res && res.ok && res.result && res.result.success) {
        receiverBadge.className = 'map-receiver-badge ready';
        receiverBadge.textContent = T('mm.receiverReady', 'RECEIVER v2: READY');
      } else {
        const reason = res?.result?.reason;
        if (reason === 'receiver_upgrade_required') {
          receiverBadge.className = 'map-receiver-badge upgrade';
          receiverBadge.textContent = T('mm.receiverUpgrade', 'RECEIVER v2: UPGRADE REQUIRED');
        } else if (reason === 'receiver_ambiguous') {
          receiverBadge.className = 'map-receiver-badge ambiguous';
          receiverBadge.textContent = T('mm.receiverAmbiguous', 'RECEIVER v2: AMBIGUOUS');
        } else {
          receiverBadge.className = 'map-receiver-badge missing';
          receiverBadge.textContent = T('mm.receiverMissing', 'RECEIVER v2: MISSING');
        }
      }
    }).catch(() => {
      receiverBadge.className = 'map-receiver-badge missing';
      receiverBadge.textContent = T('mm.receiverMissing', 'RECEIVER v2: MISSING');
    });

    // 3. Note & Octave & MIDI number row
    const noteRow = document.createElement('div');
    noteRow.className = 'map-trigger-note-row';

    const currentNote = target.midiNote || 'C2';
    const match = currentNote.trim().toUpperCase().match(/^([A-G]#?)(-?\d+)$/);
    const currentPitch = match ? match[1] : 'C';
    const currentOctave = match ? match[2] : '2';

    // Pitch Select
    const pitchWrap = document.createElement('div');
    pitchWrap.className = 'map-trigger-note-field';
    const pitchTitle = document.createElement('span');
    pitchTitle.className = 'map-trigger-field-title';
    pitchTitle.textContent = T('mm.noteLabel', 'Note');
    pitchWrap.appendChild(pitchTitle);

    const pitchSelect = document.createElement('select');
    pitchSelect.className = 'map-midi-pitch-select';

    // Octave Select
    const octWrap = document.createElement('div');
    octWrap.className = 'map-trigger-note-field';
    const octTitle = document.createElement('span');
    octTitle.className = 'map-trigger-field-title';
    octTitle.textContent = T('mm.octaveLabel', 'Octave');
    octWrap.appendChild(octTitle);

    const octaveSelect = document.createElement('select');
    octaveSelect.className = 'map-midi-octave-select';

    // MIDI badge
    const midiBadge = document.createElement('div');
    midiBadge.className = 'map-midi-number-badge';

    const refreshPitchOptions = () => {
      const selectedOct = parseInt(octaveSelect.value || currentOctave, 10);
      const prevPitch = pitchSelect.value || currentPitch;
      pitchSelect.innerHTML = '';
      const validPitches = [];
      for (const p of PITCHES) {
        // If octave is 8, only C through G are valid (<= 127). Reject G#8+!
        const midi = (selectedOct + 2) * 12 + PITCHES.indexOf(p);
        if (midi > 127) continue;
        validPitches.push(p);
        const opt = document.createElement('option');
        opt.value = p;
        opt.textContent = p;
        if (p === prevPitch) opt.selected = true;
        pitchSelect.appendChild(opt);
      }
      // A pitch the octave cannot hold (G#8 and up) falls to the highest one it can, never to an empty value.
      pitchSelect.value = validPitches.includes(prevPitch) ? prevPitch : validPitches[validPitches.length - 1];
    };

    const octaves = ['-2', '-1', '0', '1', '2', '3', '4', '5', '6', '7', '8'];
    octaveSelect.value = currentOctave;
    for (const o of octaves) {
      const opt = document.createElement('option');
      opt.value = o;
      opt.textContent = o;
      opt.selected = o === currentOctave;
      octaveSelect.appendChild(opt);
    }

    refreshPitchOptions();

    const updateNoteFromSelects = () => {
      const newPitch = pitchSelect.value;
      const newOct = octaveSelect.value;
      const noteStr = `${newPitch}${newOct}`;
      const midiNum = parseMidiNoteToNumber(noteStr);
      if (midiNum === null) {
        setStatus(T('map.noteRange', 'Invalid MIDI note range (C-2 to G8 allowed)'), 'error');
        return;
      }
      midiBadge.textContent = `MIDI ${midiNum}`;
      updateMobileTargetField('midiNote', noteStr);
    };

    const initialMidiNum = parseMidiNoteToNumber(currentNote) ?? 48;
    midiBadge.textContent = `MIDI ${initialMidiNum}`;

    pitchSelect.addEventListener('change', () => {
      updateNoteFromSelects();
    });
    octaveSelect.addEventListener('change', () => {
      refreshPitchOptions();
      updateNoteFromSelects();
    });

    pitchWrap.appendChild(pitchSelect);
    octWrap.appendChild(octaveSelect);
    noteRow.appendChild(pitchWrap);
    noteRow.appendChild(octWrap);
    noteRow.appendChild(midiBadge);
    noteSection.appendChild(noteRow);

    // 4. Velocity Slider (1..127)
    addEditorSlider(noteSection, T('mm.velocityLabel', 'Velocity'), 'midiVelocity', target.midiVelocity ?? 100, 1, 127, 1);

    // 5. Timing Segmented Control (AGORA, PRÓX. TEMPO, COMPASSO)
    const timingWrap = document.createElement('div');
    timingWrap.className = 'map-trigger-note-field';
    const timingTitle = document.createElement('span');
    timingTitle.className = 'map-trigger-field-title';
    timingTitle.textContent = T('mm.whenLabel', 'When');
    timingWrap.appendChild(timingTitle);

    const currentTiming = target.noteTiming || 'immediate';
    const timingGroup = document.createElement('div');
    timingGroup.className = 'map-segmented-control';

    const timingOptions = [
      { id: 'immediate', label: T('mm.timingImmediate', 'Now') },
      { id: 'beat', label: T('mm.timingBeat', 'Next Beat') },
      { id: 'bar', label: T('mm.timingBar', 'Bar') },
    ];

    for (const opt of timingOptions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `map-segmented-btn${currentTiming === opt.id ? ' active' : ''}`;
      btn.textContent = opt.label;
      btn.dataset.value = opt.id;
      btn.addEventListener('click', async () => {
        for (const b of timingGroup.children) b.classList.toggle('active', b === btn);
        await updateMobileTargetField('noteTiming', opt.id);
        renderDetail();
      });
      timingGroup.appendChild(btn);
    }
    timingWrap.appendChild(timingGroup);

    // Live transport line under timing
    const liveLine = document.createElement('div');
    liveLine.className = 'map-timing-live-status';
    liveLine.hidden = !['beat', 'bar'].includes(target.noteTiming);
    timingWrap.appendChild(liveLine);

    let syncWarning = null;
    if (['beat', 'bar'].includes(target.noteTiming)) {
      syncWarning = document.createElement('div');
      syncWarning.className = 'map-timing-sync-warning';
      timingWrap.appendChild(syncWarning);
    }
    triggerSection.appendChild(timingWrap);

    updateLiveLine(liveLine, syncWarning);

    // 6. Gate Segmented Control (CURTA, ENQUANTO PRESSIONADO)
    const gateWrap = document.createElement('div');
    gateWrap.className = 'map-trigger-note-field';
    const gateTitle = document.createElement('span');
    gateTitle.className = 'map-trigger-field-title';
    gateTitle.textContent = T('mm.durationLabel', 'Duration');
    gateWrap.appendChild(gateTitle);

    const isSync = ['beat', 'bar'].includes(target.noteTiming);
    const currentGate = isSync ? 'pulse' : (target.noteGate || 'hold');
    const gateGroup = document.createElement('div');
    gateGroup.className = 'map-segmented-control';

    const gateOptions = [
      { id: 'pulse', label: T('mm.gatePulse', 'Short') },
      { id: 'hold', label: T('mm.gateHold', 'While Held') },
    ];

    for (const opt of gateOptions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `map-segmented-btn${currentGate === opt.id ? ' active' : ''}`;
      btn.textContent = opt.label;
      btn.dataset.value = opt.id;
      if (opt.id === 'hold' && isSync) {
        btn.disabled = true;
        btn.title = T('mm.syncRequiresPulse', 'Quantized trigger requires short pulse gate');
      }
      btn.addEventListener('click', async () => {
        if (opt.id === 'hold' && ['beat', 'bar'].includes(target.noteTiming)) {
          setStatus(T('mm.syncRequiresPulse', 'Quantized trigger requires short pulse gate'), 'error');
          return;
        }
        for (const b of gateGroup.children) b.classList.toggle('active', b === btn);
        target.noteGate = opt.id;
        await updateMobileTargetField('noteGate', opt.id);
        renderDetail();
      });
      gateGroup.appendChild(btn);
    }
    gateWrap.appendChild(gateGroup);
    triggerSection.appendChild(gateWrap);

    // 7. Duration: musical bar fraction or legacy free milliseconds.
    if (currentGate === 'pulse') {
      const durationWrap = document.createElement('div');
      durationWrap.className = 'map-trigger-duration';
      const mode = document.createElement('div');
      mode.className = 'map-duration-mode map-segmented-control';
      mode.setAttribute('aria-label', T('mm.durationLabel', 'Duration'));
      for (const [value, label] of [['grid', T('mm.durationMusical', 'Musical')], ['ms', 'ms']]) {
        const button = document.createElement('button');
        button.type = 'button';
        const selected = (target.noteDurationMode || 'ms') === value;
        button.className = `map-segmented-btn map-duration-mode-btn${selected ? ' active' : ''}`;
        button.dataset.durationMode = value;
        button.setAttribute('aria-pressed', String(selected));
        button.textContent = label;
        button.addEventListener('click', async () => {
          await updateMobileTargetField('noteDurationMode', value);
          renderDetail();
        });
        mode.appendChild(button);
      }
      durationWrap.appendChild(mode);
      if (target.noteDurationMode === 'grid') {
        const unit = document.createElement('span');
        unit.className = 'map-trigger-field-title';
        unit.textContent = T('mm.durationGrid', 'Bars');
        durationWrap.appendChild(unit);
        const bars = document.createElement('div');
        bars.className = 'map-duration-bars';
        bars.setAttribute('aria-label', T('mm.durationGrid', 'Bars'));
        for (const value of [1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2, 4]) {
          const button = document.createElement('button');
          button.type = 'button';
          const selected = (target.noteDurationBars ?? 0.25) === value;
          button.className = `map-segmented-btn${selected ? ' active' : ''}`;
          button.dataset.durationBars = String(value);
          button.setAttribute('aria-pressed', String(selected));
          button.textContent = value < 1 ? `1/${Math.round(1 / value)}` : String(value);
          button.addEventListener('click', async () => {
            await updateMobileTargetField('noteDurationBars', value);
            renderDetail();
          });
          bars.appendChild(button);
        }
        durationWrap.appendChild(bars);
      } else {
        addEditorSlider(durationWrap, T('mm.durationLabel', 'Duration'), 'noteDurationMs', target.noteDurationMs ?? 80, 20, 2000, 10, 'ms');
      }
      triggerSection.appendChild(durationWrap);
    }

    // 9. Feedback Status readout
    const feedbackBox = document.createElement('div');
    feedbackBox.id = 'map-trigger-feedback';
    feedbackBox.className = 'map-trigger-feedback';
    feedbackBox.dataset.state = triggerFeedbackState.state || 'ready';
    triggerSection.appendChild(feedbackBox);
    updateTriggerFeedbackUI(feedbackBox);

    // 10. Collapsible Advanced section
    const advanced = document.createElement('details');
    advanced.className = 'map-editor-advanced';
    const summary = document.createElement('summary');
    summary.textContent = T('mm.advanced', 'Advanced');
    advanced.appendChild(summary);

    const advBody = document.createElement('div');
    advBody.className = 'map-advanced-body';

    // Threshold slider
    addEditorSlider(advBody, T('mm.triggerThreshold', 'Trigger threshold'), 'threshold', target.threshold ?? 0.5, 0, 1, 0.01);

    // Safe loss notice
    const safeLossNotice = document.createElement('div');
    safeLossNotice.className = 'map-safe-loss-note';
    safeLossNotice.textContent = state.selectedControl && /^sensor\.vision\.gesture\.(?:[1-9]|1[0-5])$/.test(state.selectedControl)
      ? T('settings.ceiling', 'Applies to learned-pose note gates. Safe loss per target can release earlier.')
      : T('mm.safeLossNote', 'Signal loss releases active notes and cancels pending triggers.');
    advBody.appendChild(safeLossNotice);

    advanced.appendChild(advBody);
    wrap.appendChild(advanced);

    container.appendChild(wrap);
  }

  // ── Launch Clip ─────────────────────────────────────────────────────────
  //
  // Flow: control → Launch Clip → track → clip → editor. The editor keeps the
  // choice of clip apart from what happens after it starts, shows the
  // destination, the quantization Live will use and the state Live reports.
  // Nothing here claims "playing" or "waiting" on its own: those words only
  // come from clip_launch_state messages, which the host derives from Live.

  const clipLaunchStatus = new Map();
  // Elements of the editor on screen, so a state message can update them
  // without redrawing (and without stealing focus from an open select).
  let clipEditorRefs = null;
  let clipGlobalQuantization = null;
  let clipQuantizationBusy = false;
  let clipQuantizationError = '';
  const LC_GLOBAL_QUANT_LABELS = ['None', '8 Bars', '4 Bars', '2 Bars', '1 Bar', '1/2', '1/2T', '1/4', '1/4T', '1/8', '1/8T', '1/16', '1/16T', '1/32'];
  function globalQuantizationLabel(value) {
    if (value === 0) return T('lc.quantNone', 'None');
    if (value === 4) return T('lc.quantOneBar', '1 Bar');
    if (value >= 1 && value <= 3) return T('lc.quantBars', '{n} Bars', { n: [0, 8, 4, 2][value] });
    return LC_GLOBAL_QUANT_LABELS[value] || T('lc.quantUnknown', 'Waiting for Live');
  }
  // English text for keys built at run time; the catalog supplies pt-BR.
  const LC_STATE_TEXT = {
    idle: 'Ready', requested: 'Sent — waiting for Live', queued: 'Waiting in Live (next boundary)',
    playing: 'Playing', stopping: 'Stop waiting in Live', stopped: 'Track stopped',
    no_confirmation: 'No confirmation from Live', unavailable: 'AbletonOSC disconnected',
    missing: 'Destination missing — choose it again', ambiguous: 'More than one match — choose it again',
    index_mismatch: 'Live and AbletonOSC list tracks differently — launch blocked',
  };
  const LC_RULE_TEXT = {
    ready: 'Rule ready', waiting: 'Rule waits for the clip to start', armed: 'Rule counting passes',
    sent: 'Next request sent to Live', late: 'Late return', done: 'Rule done', refused: 'Rule unavailable',
  };
  const LC_REFUSAL_TEXT = {
    quantization_pending: 'Wait for the global quantization request to finish, then activate again.',
    quantization_unknown: 'Waiting for the Set global quantization from Live.',
    quantization_none: 'Needs a Live quantization other than None.',
    window_too_short: 'Quantization too short at this tempo for a safe hand-off. Use a native Follow Action.',
    legato: 'This clip has Legato on in Live; its start cannot be counted.',
    launch_mode: 'This clip is not in Trigger launch mode in Live.',
    non_loop_passes: 'A clip without loop plays once: use 1 pass.',
    unwarped_audio: 'Unwarped audio cannot be counted in beats.',
  };
  const LC_REASON_TEXT = {
    global_quantization_changed: 'global quantization changed; start a new launch to arm a new rule',
    quantization_unconfirmed: 'global quantization was not confirmed; start a new launch to arm a new rule',
    new_choice: 'new choice', new_choice_live: 'clip launched in Live', track_stop: 'track stopped',
    transport_stopped: 'transport stopped', stopped: 'clip stopped', osc_lost: 'AbletonOSC lost',
    mapping_changed: 'mapping changed', insufficient_pushes: 'too few position updates to count',
    inconsistent_position: 'inconsistent position', transport_jump: 'playhead jumped',
    follow_missing: 'next clip missing', track_missing: 'track missing',
  };
  const LC_WARNING_TEXT = {
    launch_mode: 'Clip launch mode in Live is not Trigger; RC Surface only presses launch.',
    legato: 'Clip has Legato on in Live.',
  };
  const has = (table, key) => Object.prototype.hasOwnProperty.call(table, key);

  function clipStatusKey(control, targetIndex) {
    return `${control}::${targetIndex}`;
  }

  window.handleClipLaunchState = function (msg) {
    if (!msg || msg.type !== 'clip_launch_state' || typeof msg.control !== 'string') return;
    const { type: _type, ...status } = msg;
    if (status.globalQuantization) clipGlobalQuantization = status.globalQuantization;
    clipLaunchStatus.set(clipStatusKey(status.control, Number(status.targetIndex) || 0), status);
    if (status.control === mappingKey(state.selectedControl) && Number(status.targetIndex) === state.selectedTargetIndex) {
      renderClipLaunchStatus();
    }
    renderGlobalQuantization();
  };

  async function ensureClipTargets(force = false) {
    if (state.clipTargets && !force) return state.clipTargets;
    const response = await command('getClipTargets');
    if (!response || !response.ok) {
      setStatus(response?.error || T('map.clipTargetsFailed', 'getClipTargets failed'), 'error');
      state.clipTargets = null;
      return null;
    }
    state.clipTargets = response.result || { tracks: [], osc: {} };
    if (state.clipTargets.globalQuantization) clipGlobalQuantization = state.clipTargets.globalQuantization;
    return state.clipTargets;
  }

  async function refreshClipLaunchStatus() {
    const response = await command('getClipLaunchStatus');
    if (!response || !response.ok) return;
    if (response.result?.globalQuantization) clipGlobalQuantization = response.result.globalQuantization;
    for (const status of response.result?.statuses || []) {
      clipLaunchStatus.set(clipStatusKey(status.control, status.targetIndex), status);
    }
    renderClipLaunchStatus();
  }

  function clipTrackRef(track) {
    return { trackIndex: track.trackIndex, trackName: track.name, ...(track.sessionId ? { trackSessionId: track.sessionId } : {}) };
  }

  function clipSlotRef(clip) {
    return { slotIndex: clip.slotIndex, clipName: clip.name, ...(clip.sessionId ? { clipSessionId: clip.sessionId } : {}) };
  }

  function clipTrackFor(target) {
    const tracks = state.clipTargets?.tracks || [];
    return tracks.find((track) => target?.track?.trackSessionId && track.sessionId === target.track.trackSessionId)
      || tracks.find((track) => track.name === target?.track?.trackName)
      || null;
  }

  function slotLabel(ref) {
    return ref ? `${ref.clipName} · ${T('lc.slot', 'Slot {n}', { n: ref.slotIndex + 1 })}` : '';
  }

  function clipLaunchSummary(target) {
    const trackName = target?.track?.trackName || `Track ${(target?.trackIndex ?? 0) + 1}`;
    if (target.launchMode === 'stop') return `${trackName} · ${T('lc.modeStop', 'Stop track')}`;
    if (target.launchMode === 'list') return `${trackName} · ${(target.clips || []).map((clip) => clip.clipName).join(' → ')}`;
    return `${trackName} · ${target.clip?.clipName || ''}`;
  }

  function openClipTrackPicker(purpose = 'new') {
    state.pickerMode = 'clipTrack';
    state.clipPickerPurpose = purpose;
    state.clipPickerTrack = null;
    renderDetail();
    void ensureClipTargets(true).then(() => { if (state.pickerMode === 'clipTrack') renderDetail(); });
  }

  function openClipPicker(track, purpose) {
    state.pickerMode = 'clip';
    state.clipPickerPurpose = purpose;
    state.clipPickerTrack = track;
    renderDetail();
  }

  function appendPickerRefresh(head) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'map-picker-refresh';
    button.textContent = T('mm.refresh', 'Refresh');
    button.disabled = state.pickerRefreshing || state.busy;
    button.addEventListener('click', async () => {
      if (state.pickerRefreshing) return;
      const mode = state.pickerMode;
      const control = state.selectedControl;
      const chosenTrack = state.clipPickerTrack;
      const needsClips = mode === 'clipTrack' || mode === 'clip';
      state.pickerRefreshing = true;
      button.disabled = true;
      setStatus(T('mm.refreshing', 'Refreshing…'), 'loading');
      const [targets, clips] = await Promise.all([
        command('getTargets'),
        needsClips ? command('getClipTargets') : Promise.resolve(null),
      ]);
      state.pickerRefreshing = false;
      button.disabled = false;
      if (!state.open || state.pickerMode !== mode || state.selectedControl !== control
          || (mode === 'clip' && state.clipPickerTrack !== chosenTrack)) return;
      const failed = !targets?.ok ? targets : needsClips && !clips?.ok ? clips : null;
      if (!targets?.ok || (needsClips && !clips?.ok)) {
        setStatus(T('mm.refreshFailed', 'Could not refresh: {reason}', { reason: failed?.error || 'no response' }), 'error');
        return;
      }
      state.allTargets = targets.result?.targets || [];
      if (needsClips) {
        state.clipTargets = clips.result || { tracks: [], osc: {} };
        if (mode === 'clip') {
          state.clipPickerTrack = (state.clipTargets.tracks || []).find((track) => chosenTrack?.sessionId
            ? track.sessionId === chosenTrack.sessionId
            : track.name === chosenTrack?.name) || null;
        }
      }
      setStatus(mode === 'clip' && !state.clipPickerTrack
        ? T('lc.trackUnavailable', 'Track no longer available — choose another track.')
        : T('mm.refreshed', 'Updated from Live.'), mode === 'clip' && !state.clipPickerTrack ? 'error' : 'ok');
      renderDetail();
    });
    head.appendChild(button);
  }

  function pickerHead(container, title, onBack, withRefresh = appendPickerRefresh) {
    const head = document.createElement('div');
    head.className = 'map-picker-head';
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = T('mm.back', 'Back');
    back.addEventListener('click', onBack);
    head.appendChild(back);
    const strong = document.createElement('strong');
    strong.textContent = title;
    head.appendChild(strong);
    withRefresh(head);
    container.appendChild(head);
  }

  // The same warning everywhere a picker needs AbletonOSC: without it the
  // request would leave the phone and never reach Live.
  function appendOscWarning(container, list, text) {
    const warning = document.createElement('div');
    warning.className = 'map-clip-warning';
    warning.textContent = text;
    if (typeof container.insertBefore === 'function') container.insertBefore(warning, list);
    else container.appendChild(warning);
    return warning;
  }

  function appendClipPickerStatus(container) {
    const status = document.createElement('div');
    status.className = 'map-detail-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    const current = $('map-mobile-status');
    status.textContent = current?.textContent || '';
    status.dataset.kind = current?.dataset.kind || '';
    container.appendChild(status);
  }

  function renderClipTrackPicker(container) {
    container.innerHTML = '';
    pickerHead(container, `${T('mm.launchClip', 'Launch Clip')} · ${T('lc.pickTrack', 'Choose a track')}`, closePicker);
    appendClipPickerStatus(container);
    const list = document.createElement('div');
    list.className = 'map-picker-list';
    container.appendChild(list);
    const data = state.clipTargets;
    if (!data) {
      list.textContent = T('lc.loading', 'Loading…');
      return;
    }
    if (data.osc && data.osc.connected === false) {
      appendOscWarning(container, list, T('lc.oscMissing', 'Launch Clip needs AbletonOSC connected (see INSTALL).'));
    }
    const tracks = data.tracks || [];
    if (!tracks.length) {
      list.textContent = T('lc.noTracks', 'No track with Session clips. Create clips in Live, then refresh.');
      return;
    }
    for (const track of tracks) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'map-picker-row';
      row.dataset.clipTrack = String(track.trackIndex);
      row.textContent = track.name || `Track ${track.trackIndex + 1}`;
      row.addEventListener('click', () => {
        if (state.clipPickerPurpose === 'stop') {
          void createClipLaunchTarget(track, null);
          return;
        }
        openClipPicker(track, state.clipPickerPurpose);
      });
      list.appendChild(row);
    }
  }

  function renderClipPicker(container) {
    container.innerHTML = '';
    const track = state.clipPickerTrack;
    const purpose = state.clipPickerPurpose;
    const back = purpose === 'new' || purpose === 'change' ? () => openClipTrackPicker(purpose) : closePicker;
    pickerHead(container, `${track?.name || ''} · ${T('lc.pickClip', 'Choose a clip')}`, back);
    appendClipPickerStatus(container);
    const list = document.createElement('div');
    list.className = 'map-picker-list';
    container.appendChild(list);
    const target = targetsForControl(state.selectedControl)[state.selectedTargetIndex];
    const exclude = new Set();
    if (purpose === 'listAdd') for (const clip of target?.clips || []) exclude.add(clip.slotIndex);
    if (purpose === 'then' && target?.clip) exclude.add(target.clip.slotIndex);
    for (const clip of track?.clips || []) {
      if (exclude.has(clip.slotIndex)) continue;
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'map-picker-row';
      row.dataset.clipSlot = String(clip.slotIndex);
      row.textContent = `${T('lc.slot', 'Slot {n}', { n: clip.slotIndex + 1 })} · ${clip.name}`;
      row.addEventListener('click', async () => {
        if (purpose === 'new' || purpose === 'change') {
          await createClipLaunchTarget(track, clip);
          return;
        }
        const ok = await saveClipLaunchTarget((next) => {
          if (purpose === 'listAdd') next.clips = [...(next.clips || []), clipSlotRef(clip)];
          if (purpose === 'then') next.then = { ...(next.then || {}), action: 'clip', passes: next.then?.passes || 1, clip: clipSlotRef(clip) };
        });
        if (ok) closePicker();
      });
      list.appendChild(row);
    }
  }

  async function createClipLaunchTarget(track, clip) {
    if (!state.selectedControl || !track) return false;
    const target = clip
      ? { type: 'clip_launch', trackIndex: track.trackIndex, track: clipTrackRef(track), launchMode: 'clip', clip: clipSlotRef(clip) }
      : { type: 'clip_launch', trackIndex: track.trackIndex, track: clipTrackRef(track), launchMode: 'stop' };
    const targets = targetsForControl(state.selectedControl).slice();
    if (state.clipPickerPurpose === 'change' && targets[state.selectedTargetIndex]?.type === 'clip_launch') {
      targets[state.selectedTargetIndex] = target;
    } else {
      targets.push(target);
      state.selectedTargetIndex = targets.length - 1;
    }
    const response = await saveTargetsForSelected(targets);
    if (response && response.ok !== false) {
      closePicker();
      void refreshClipLaunchStatus();
      return true;
    }
    return false;
  }

  async function saveClipLaunchTarget(mutate) {
    if (!state.selectedControl) return false;
    const targets = targetsForControl(state.selectedControl).slice();
    const current = targets[state.selectedTargetIndex];
    if (!current || current.type !== 'clip_launch') return false;
    const next = JSON.parse(JSON.stringify(current));
    delete next.relinkStatus;
    delete next.relinkConfidence;
    mutate(next);
    targets[state.selectedTargetIndex] = next;
    const response = await saveTargetsForSelected(targets);
    void refreshClipLaunchStatus();
    return !!response && response.ok !== false;
  }

  function setClipLaunchMode(mode, track) {
    return saveClipLaunchTarget((next) => {
      const first = next.clip || (next.clips || [])[0] || null;
      if (mode === 'clip') {
        next.launchMode = 'clip';
        next.clip = first || (track?.clips?.[0] ? clipSlotRef(track.clips[0]) : undefined);
        delete next.clips;
      } else if (mode === 'list') {
        const seed = first ? [first] : [];
        for (const clip of track?.clips || []) {
          if (seed.length >= 2) break;
          if (!seed.some((ref) => ref.slotIndex === clip.slotIndex)) seed.push(clipSlotRef(clip));
        }
        next.launchMode = 'list';
        next.clips = seed;
        delete next.clip;
        delete next.then;
      } else {
        next.launchMode = 'stop';
        delete next.clip;
        delete next.clips;
        delete next.then;
      }
    });
  }

  // The section heading already names the choice; the group keeps it as its
  // accessible name only.
  function segmented(container, label, items, selected, dataKey, onPick, disabled = new Set()) {
    const row = document.createElement('div');
    row.className = 'map-bind-choice-row';
    const group = document.createElement('div');
    group.className = 'map-segmented-control';
    group.setAttribute('aria-label', label);
    for (const [value, text] of items) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `map-segmented-btn${selected === value ? ' active' : ''}`;
      button.dataset[dataKey] = value;
      button.setAttribute('aria-pressed', String(selected === value));
      button.textContent = text;
      if (disabled.has(value)) {
        button.disabled = true;
        button.setAttribute('aria-disabled', 'true');
      }
      button.addEventListener('click', () => { if (!disabled.has(value) && selected !== value) void onPick(value); });
      group.appendChild(button);
    }
    row.appendChild(group);
    container.appendChild(row);
    return group;
  }

  function note(container, text, className = 'map-clip-note') {
    const el = document.createElement('p');
    el.className = className;
    el.textContent = text;
    container.appendChild(el);
    return el;
  }

  function lcStateText(status) {
    const key = status && has(LC_STATE_TEXT, status.state) ? status.state : 'idle';
    return T(`lc.state.${key}`, LC_STATE_TEXT[key]);
  }

  function lcReasonText(reason) {
    return has(LC_REASON_TEXT, reason) ? T(`lc.reason.${reason}`, LC_REASON_TEXT[reason]) : String(reason || '');
  }

  function lcRuleText(rule, target) {
    if (!rule) return '';
    const stateKey = rule.state === 'cancelled' || has(LC_RULE_TEXT, rule.state) ? rule.state : 'ready';
    if (stateKey === 'refused') {
      const refusal = rule.refusal || rule.reason || '';
      return has(LC_REFUSAL_TEXT, refusal)
        ? T(`lc.refuse.${refusal}`, LC_REFUSAL_TEXT[refusal])
        : T('lc.refuse.other', 'This rule cannot be counted: {reason}.', { reason: refusal });
    }
    const parts = [stateKey === 'cancelled'
      ? T('lc.rule.cancelled', 'Rule cancelled ({reason})', { reason: lcReasonText(rule.reason) })
      : T(`lc.rule.${stateKey}`, LC_RULE_TEXT[stateKey])];
    const prediction = rule.prediction;
    if (prediction && (stateKey === 'ready' || stateKey === 'waiting' || stateKey === 'armed')) {
      const follow = target.then?.action === 'stop' ? T('lc.afterStop', 'Stop track') : (target.then?.clip?.clipName || '');
      const beats = Math.round(prediction.extraBeats * 100) / 100;
      if (prediction.kind === 'exact') parts.push(T('lc.predictExact', 'Expected: {target} at the end of pass {n}. Not yet validated in Live.', { target: follow, n: target.then?.passes || 1 }));
      else if (prediction.kind === 'silence') parts.push(T('lc.predictSilence', 'Expected: {beats} beats of silence before {target}.', { beats, target: follow }));
      else parts.push(T('lc.predictRepeat', 'Expected: the clip plays {beats} beats more before {target}.', { beats, target: follow }));
    }
    return parts.join(' · ');
  }

  function renderClipLaunchStatus() {
    const refs = clipEditorRefs;
    const line = refs?.status;
    if (!line) return;
    const target = targetsForControl(state.selectedControl)[state.selectedTargetIndex];
    if (!target || target.type !== 'clip_launch') return;
    const status = clipLaunchStatus.get(clipStatusKey(mappingKey(state.selectedControl), state.selectedTargetIndex));
    line.textContent = lcStateText(status) + (status?.reason && has(LC_REASON_TEXT, status.reason) ? ` (${lcReasonText(status.reason)})` : '');
    line.dataset.state = status?.state || 'idle';
    const quant = refs.quantization;
    if (quant) {
      const q = status?.quantization;
      quant.textContent = !q || !q.label
        ? T('lc.quantUnknown', 'Waiting for Live')
        : q.source === 'clip'
          ? T('lc.quantClip', 'Clip setting: {label}', { label: q.label })
          : T('lc.quantGlobal', 'Live global: {label}', { label: q.label });
    }
    const rule = refs.rule;
    if (rule) rule.textContent = lcRuleText(status?.rule, target);
    const warnings = refs.warnings;
    if (warnings) {
      warnings.textContent = (status?.warnings || []).filter((w) => has(LC_WARNING_TEXT, w))
        .map((w) => T(`lc.warn.${w}`, LC_WARNING_TEXT[w])).join(' ');
    }
    renderGlobalQuantization();
  }

  function renderGlobalQuantization() {
    const refs = clipEditorRefs;
    if (!refs?.globalSelect) return;
    const global = clipGlobalQuantization;
    const pending = clipQuantizationBusy || global?.pending;
    const connected = Boolean(global?.available && global?.connected);
    const confirmed = Number.isInteger(global?.value) && global.value >= 0 && global.value <= 13;
    if (!refs.globalDirty) refs.globalSelect.value = confirmed ? String(global.value) : '';
    refs.globalSelect.disabled = !connected || pending;
    refs.globalApply.disabled = !connected || pending || refs.globalSelect.value === '';
    const label = confirmed ? globalQuantizationLabel(global.value) : T('lc.quantUnknown', 'Waiting for Live');
    refs.globalFeedback.dataset.state = !connected || clipQuantizationError ? 'error' : pending ? 'pending' : confirmed ? 'confirmed' : 'waiting';
    refs.globalFeedback.textContent = !connected
      ? T('lc.quantOffline', 'Connect AbletonOSC to change the Set global quantization.')
      : clipQuantizationError
        ? T('lc.quantError', 'Could not change global quantization: {error}', { error: clipQuantizationError })
        : pending
          ? T('lc.quantPending', 'Waiting for Live… Current: {label}', { label })
          : confirmed
            ? T('lc.quantConfirmed', 'Confirmed in Live: {label}', { label })
            : label;
  }

  // One titled block of an editor. The heading names the section and the
  // data-section key keeps the block addressable.
  function editorSection(wrap, key, title) {
    const block = document.createElement('section');
    block.className = 'map-note-section';
    block.dataset.section = key;
    const heading = document.createElement('h3');
    heading.className = 'map-note-section-title';
    heading.textContent = title;
    block.appendChild(heading);
    wrap.appendChild(block);
    return block;
  }

  function renderClipLaunchEditor(container, target) {
    const wrap = document.createElement('div');
    wrap.className = 'map-trigger-editor map-clip-editor';
    clipEditorRefs = { status: null, quantization: null, rule: null, warnings: null };
    const section = (key, title) => editorSection(wrap, key, title);
    const track = clipTrackFor(target);

    // 1. Destination
    const destination = section('destination', T('mm.destination', 'Destination'));
    const header = document.createElement('div');
    header.className = 'map-trigger-header';
    const label = document.createElement('div');
    label.className = 'map-trigger-track-label';
    label.textContent = target.launchMode === 'clip'
      ? `${target.track?.trackName || ''} · ${slotLabel(target.clip)}`
      : target.track?.trackName || '';
    header.appendChild(label);
    const change = document.createElement('button');
    change.type = 'button';
    change.className = 'map-btn-change-target';
    change.textContent = T('mm.changeTarget', 'Change');
    change.addEventListener('click', () => openClipTrackPicker('change'));
    header.appendChild(change);
    destination.appendChild(header);
    const statusRow = document.createElement('div');
    statusRow.className = 'map-clip-status-row';
    const statusLine = document.createElement('div');
    statusLine.id = 'map-clip-status';
    statusLine.className = 'map-clip-status';
    statusLine.setAttribute('role', 'status');
    statusRow.appendChild(statusLine);
    clipEditorRefs.status = statusLine;
    const testBtn = document.createElement('button');
    testBtn.type = 'button';
    testBtn.className = 'map-mini-btn map-clip-test';
    testBtn.textContent = T('lc.test', 'Test');
    testBtn.addEventListener('click', async () => {
      const response = await command('testClipLaunch', { control: mappingKey(state.selectedControl), targetIndex: state.selectedTargetIndex });
      if (!response || !response.ok) setStatus(response?.error || T('map.clipTestFailed', 'testClipLaunch failed'), 'error');
      else if (response.result) window.handleClipLaunchState({ type: 'clip_launch_state', ...response.result });
    });
    statusRow.appendChild(testBtn);
    destination.appendChild(statusRow);
    const warnings = document.createElement('div');
    warnings.id = 'map-clip-warnings';
    warnings.className = 'map-clip-warning';
    destination.appendChild(warnings);
    clipEditorRefs.warnings = warnings;

    // 2. Choice
    const choice = section('choice', T('lc.choice', 'Choice'));
    const twoClips = (track?.clips || []).length >= 2;
    segmented(choice, T('lc.choice', 'Choice'), [
      ['clip', T('lc.modeClip', 'Launch clip')],
      ['list', T('lc.modeList', 'Advance list')],
      ['stop', T('lc.modeStop', 'Stop track')],
    ], target.launchMode, 'clipMode', (mode) => setClipLaunchMode(mode, track), twoClips ? new Set() : new Set(['list']));
    note(choice, target.launchMode === 'list'
      ? T('lc.modeListHelp', 'Each new activation asks for the clip after the one playing. One step per entry; wraps at the end.')
      : target.launchMode === 'stop'
        ? T('lc.modeStopHelp', 'Stops this track at the quantization set in Live.')
        : T('lc.modeClipHelp', 'Each activation asks for this clip. Holding does not repeat; releasing lets it play.'));
    if (target.launchMode === 'list') {
      const items = document.createElement('ol');
      items.className = 'map-clip-list';
      (target.clips || []).forEach((ref, index) => {
        const item = document.createElement('li');
        item.className = 'map-clip-list-item';
        const name = document.createElement('span');
        name.textContent = slotLabel(ref);
        item.appendChild(name);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'map-mini-btn';
        remove.textContent = T('lc.remove', 'Remove');
        const tooFew = (target.clips || []).length <= 2;
        remove.disabled = tooFew;
        if (tooFew) remove.setAttribute('aria-disabled', 'true');
        remove.addEventListener('click', () => {
          if (tooFew) return;
          void saveClipLaunchTarget((next) => { next.clips = next.clips.filter((_, i) => i !== index); });
        });
        item.appendChild(remove);
        items.appendChild(item);
      });
      choice.appendChild(items);
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'map-mini-btn map-clip-add';
      add.textContent = T('lc.addClip', 'Add clip');
      const full = (target.clips || []).length >= 8 || (track?.clips || []).length <= (target.clips || []).length;
      add.disabled = full || !track;
      add.addEventListener('click', () => { if (!add.disabled) openClipPicker(track, 'listAdd'); });
      choice.appendChild(add);
    }

    // 3. Quantization — always Live's.
    const quantization = section('quantization', T('lc.quantization', 'Quantization'));
    const quantLine = document.createElement('div');
    quantLine.id = 'map-clip-quantization';
    quantLine.className = 'map-clip-quantization';
    quantization.appendChild(quantLine);
    clipEditorRefs.quantization = quantLine;
    const globalTitle = document.createElement('label');
    globalTitle.htmlFor = 'map-clip-global-quantization';
    globalTitle.className = 'map-trigger-field-title';
    globalTitle.textContent = T('lc.quantSetGlobal', 'Set global quantization');
    quantization.appendChild(globalTitle);
    const globalRow = document.createElement('div');
    globalRow.className = 'map-clip-global-row';
    const globalSelect = document.createElement('select');
    globalSelect.id = 'map-clip-global-quantization';
    globalSelect.className = 'map-note-mode-select';
    const unknownOption = document.createElement('option');
    unknownOption.value = '';
    unknownOption.textContent = T('lc.quantUnknown', 'Waiting for Live');
    unknownOption.disabled = true;
    globalSelect.appendChild(unknownOption);
    LC_GLOBAL_QUANT_LABELS.forEach((_, value) => {
      const option = document.createElement('option');
      option.value = String(value);
      option.textContent = globalQuantizationLabel(value);
      globalSelect.appendChild(option);
    });
    globalSelect.addEventListener('change', () => {
      clipEditorRefs.globalDirty = true;
      clipQuantizationError = '';
      renderGlobalQuantization();
    });
    const globalApply = document.createElement('button');
    globalApply.type = 'button';
    globalApply.id = 'map-clip-global-apply';
    globalApply.className = 'map-mini-btn';
    globalApply.textContent = T('lc.quantApply', 'Apply');
    globalApply.addEventListener('click', async () => {
      if (clipQuantizationBusy || globalApply.disabled) return;
      clipQuantizationBusy = true;
      clipQuantizationError = '';
      renderGlobalQuantization();
      try {
        const response = await command('setGlobalClipQuantization', { quantization: Number(globalSelect.value) });
        if (!response?.ok) clipQuantizationError = response?.error || 'No Live confirmation';
        await refreshClipLaunchStatus();
      } catch (error) { clipQuantizationError = error.message || String(error); }
      finally {
        clipQuantizationBusy = false;
        if (clipEditorRefs) clipEditorRefs.globalDirty = false;
        renderGlobalQuantization();
      }
    });
    globalRow.appendChild(globalSelect);
    globalRow.appendChild(globalApply);
    quantization.appendChild(globalRow);
    const globalFeedback = document.createElement('div');
    globalFeedback.id = 'map-clip-global-feedback';
    globalFeedback.className = 'map-clip-global-feedback';
    globalFeedback.setAttribute('role', 'status');
    globalFeedback.setAttribute('aria-live', 'polite');
    quantization.appendChild(globalFeedback);
    Object.assign(clipEditorRefs, { globalSelect, globalApply, globalFeedback, globalDirty: false });
    note(quantization, T('lc.quantNote', 'Changes the global setting for the whole Set. A clip with its own quantization keeps that setting.'));

    // 4. After it starts — only for a single clip.
    if (target.launchMode === 'clip') {
      const after = section('after', T('lc.after', 'After it starts'));
      const action = target.then?.action || 'none';
      segmented(after, T('lc.after', 'After it starts'), [
        ['none', T('lc.afterLive', 'Let Live decide')],
        ['clip', T('lc.afterClip', 'Go to clip')],
        ['stop', T('lc.afterStop', 'Stop track')],
      ], action, 'clipThen', async (value) => {
        if (value === 'clip') {
          if (track) openClipPicker(track, 'then');
          return;
        }
        await saveClipLaunchTarget((next) => {
          if (value === 'none') delete next.then;
          else next.then = { action: 'stop', passes: next.then?.passes || 1 };
        });
      });
      if (action === 'none') {
        note(after, T('lc.afterLiveHelp', 'The clip loops, or its native Follow Action in Live takes over.'));
      } else {
        if (action === 'clip') {
          const follow = document.createElement('div');
          follow.className = 'map-trigger-header';
          const followLabel = document.createElement('div');
          followLabel.className = 'map-trigger-track-label';
          followLabel.textContent = slotLabel(target.then?.clip);
          follow.appendChild(followLabel);
          const changeFollow = document.createElement('button');
          changeFollow.type = 'button';
          changeFollow.className = 'map-btn-change-target';
          changeFollow.textContent = T('mm.changeTarget', 'Change');
          changeFollow.addEventListener('click', () => { if (track) openClipPicker(track, 'then'); });
          follow.appendChild(changeFollow);
          after.appendChild(follow);
        }
        const passesWrap = document.createElement('label');
        passesWrap.className = 'map-editor-field';
        const passesTitle = document.createElement('span');
        passesTitle.textContent = T('lc.passes', 'After passes');
        passesWrap.appendChild(passesTitle);
        const passes = document.createElement('select');
        passes.className = 'map-clip-passes';
        for (let n = 1; n <= 8; n += 1) {
          const option = document.createElement('option');
          option.value = String(n);
          option.textContent = String(n);
          option.selected = n === (target.then?.passes || 1);
          passes.appendChild(option);
        }
        passes.value = String(target.then?.passes || 1);
        passes.addEventListener('change', () => {
          const n = Math.max(1, Math.min(8, Math.round(Number(passes.value) || 1)));
          void saveClipLaunchTarget((next) => { next.then = { ...next.then, passes: n }; });
        });
        passesWrap.appendChild(passes);
        after.appendChild(passesWrap);
        note(after, T('lc.ruleLabel', 'RC Surface rule. It does not read or change the Follow Actions in Live.'), 'map-clip-rule-label');
        note(after, T('lc.ruleWarning', 'If this clip has a Follow Action in Live, both will act. Use one or the other.'), 'map-clip-warning');
        const ruleState = document.createElement('div');
        ruleState.id = 'map-clip-rule-state';
        ruleState.className = 'map-clip-rule-state';
        after.appendChild(ruleState);
        clipEditorRefs.rule = ruleState;
      }
    }

    container.appendChild(wrap);
    renderClipLaunchStatus();
    if (!state.clipTargets) {
      // Names and clip lists are needed for list editing and the follow-up
      // picker; draw once more when they first arrive, never in a loop.
      void ensureClipTargets().then((data) => { if (data && state.selectedControl) renderDetail(); });
    }
    void refreshClipLaunchStatus();
  }

  window.openClipTrackPicker = openClipTrackPicker;
  window.mobileClipLaunchStatus = clipLaunchStatus;

  // ── Jump Cue ────────────────────────────────────────────────────────────
  //
  // Flow: control → Jump to Cue → locator → editor. The editor names the
  // locator the control asks for and repeats what Live says about it. The
  // jump itself travels through AbletonOSC by name, like Launch Clip.

  const cueJumpStatus = new Map();
  // Elements of the editor on screen, so a state message can update them
  // without redrawing the whole picker.
  let cueEditorRefs = null;

  window.handleCueJumpState = function (msg) {
    if (!msg || msg.type !== 'cue_jump_state' || typeof msg.control !== 'string') return;
    const { type: _type, ...status } = msg;
    // The same key shape the Launch Clip states use: control and index.
    cueJumpStatus.set(clipStatusKey(status.control, Number(status.targetIndex) || 0), status);
    if (status.control === mappingKey(state.selectedControl) && Number(status.targetIndex) === state.selectedTargetIndex) {
      renderCueJumpStatus();
    }
  };

  // A locator sits at a beat in the Set; 4/4 turns it into bar and beat.
  function cueBarBeat(time) {
    // A locator a hair before a beat is on that beat: 15.9999 is 5.1, not 4.4.
    const beats = Number.isFinite(time) ? Math.round(time * 1000) / 1000 : 0;
    return `${Math.floor(beats / 4) + 1}.${Math.floor(beats % 4) + 1}`;
  }

  async function ensureCueTargets(force = false) {
    if (state.cueTargets && !force) return state.cueTargets;
    const response = await command('getCueTargets');
    if (!response || !response.ok) {
      state.cueTargetsError = response?.error || T('map.cueTargetsFailed', 'getCueTargets failed');
      setStatus(state.cueTargetsError, 'error');
      state.cueTargets = null;
      return null;
    }
    state.cueTargetsError = '';
    state.cueTargets = response.result || { cues: [], osc: {} };
    return state.cueTargets;
  }

  function openCuePicker(purpose = 'new') {
    state.pickerMode = 'cue';
    state.cuePickerPurpose = purpose;
    state.cueTargets = null;
    state.cueTargetsError = '';
    renderDetail();
    void ensureCueTargets(true).then(() => { if (state.pickerMode === 'cue') renderDetail(); });
  }

  function appendCuePickerRefresh(head) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'map-picker-refresh';
    button.textContent = T('mm.refresh', 'Refresh');
    button.addEventListener('click', async () => {
      state.cueTargets = null;
      state.cueTargetsError = '';
      renderDetail();
      await ensureCueTargets(true);
      if (state.pickerMode === 'cue') renderDetail();
    });
    head.appendChild(button);
  }

  function renderCuePicker(container) {
    container.innerHTML = '';
    pickerHead(container, `${T('mm.jumpCue', 'Jump to Cue')} · ${T('cj.pickCue', 'Choose a locator')}`, closePicker, appendCuePickerRefresh);
    appendClipPickerStatus(container);
    const list = document.createElement('div');
    list.className = 'map-picker-list';
    container.appendChild(list);
    const data = state.cueTargets;
    if (!data) {
      list.textContent = state.cueTargetsError || T('cj.loading', 'Loading…');
      return;
    }
    if (data.osc && data.osc.connected === false) {
      appendOscWarning(container, list, T('cj.oscMissing', 'Jump to Cue needs AbletonOSC connected (see INSTALL).'));
    }
    const cues = [...(data.cues || [])].sort((a, b) => (a.time || 0) - (b.time || 0));
    if (!cues.length) {
      list.textContent = T('cj.noCues', 'This Set has no locators. Add one in Live (Create > Add Locator) and refresh.');
      return;
    }
    for (const cue of cues) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'map-picker-row';
      row.dataset.cueName = cue.name || '';
      row.textContent = `${cue.name || ''} · ${cueBarBeat(cue.time)}`;
      row.addEventListener('click', () => { void createCueJumpTarget(cue); });
      list.appendChild(row);
    }
  }

  async function createCueJumpTarget(cue) {
    if (!state.selectedControl || !cue) return false;
    const target = {
      type: 'cue_jump',
      cue: {
        name: cue.name,
        time: cue.time,
        ...(cue.sessionId ? { cueSessionId: cue.sessionId } : {}),
      },
    };
    const targets = targetsForControl(state.selectedControl).slice();
    if (state.cuePickerPurpose === 'change' && targets[state.selectedTargetIndex]?.type === 'cue_jump') {
      targets[state.selectedTargetIndex] = target;
    } else {
      targets.push(target);
      state.selectedTargetIndex = targets.length - 1;
    }
    const response = await saveTargetsForSelected(targets);
    if (response && response.ok !== false) {
      closePicker();
      return true;
    }
    return false;
  }

  function cueJumpStateText(status) {
    const kind = status?.state || 'idle';
    if (kind === 'missing') return T('cj.state.missing', 'Locator missing — choose it again');
    if (kind === 'ambiguous') return T('cj.state.ambiguous', 'Two locators share this name — rename one in Live or choose again');
    if (kind === 'unavailable') {
      return status?.reason === 'no_set'
        ? T('cj.state.noSet', 'No Set open')
        : T('cj.oscMissing', 'Jump to Cue needs AbletonOSC connected (see INSTALL).');
    }
    return T('cj.state.ok', 'Ready');
  }

  function renderCueJumpStatus() {
    const line = cueEditorRefs?.status;
    if (!line) return;
    const target = targetsForControl(state.selectedControl)[state.selectedTargetIndex];
    if (!target || target.type !== 'cue_jump') return;
    const status = cueJumpStatus.get(clipStatusKey(mappingKey(state.selectedControl), state.selectedTargetIndex));
    line.textContent = cueJumpStateText(status);
    line.dataset.state = status?.state || 'idle';
  }

  function renderCueJumpEditor(container, target) {
    const wrap = document.createElement('div');
    wrap.className = 'map-trigger-editor map-clip-editor';
    cueEditorRefs = { status: null };
    const destination = editorSection(wrap, 'destination', T('cj.destination', 'Destination'));
    const header = document.createElement('div');
    header.className = 'map-trigger-header';
    const label = document.createElement('div');
    label.className = 'map-trigger-track-label';
    label.textContent = `${target.cue?.name || ''} · ${cueBarBeat(target.cue?.time)}`;
    header.appendChild(label);
    const change = document.createElement('button');
    change.type = 'button';
    change.className = 'map-btn-change-target';
    change.textContent = T('cj.choose', 'Choose another');
    change.addEventListener('click', () => openCuePicker('change'));
    header.appendChild(change);
    destination.appendChild(header);
    const statusRow = document.createElement('div');
    statusRow.className = 'map-clip-status-row';
    const statusLine = document.createElement('div');
    statusLine.id = 'map-cue-status';
    statusLine.className = 'map-clip-status';
    statusLine.setAttribute('role', 'status');
    statusRow.appendChild(statusLine);
    cueEditorRefs.status = statusLine;
    const testBtn = document.createElement('button');
    testBtn.type = 'button';
    testBtn.className = 'map-mini-btn map-clip-test';
    testBtn.textContent = T('cj.test', 'Test');
    testBtn.addEventListener('click', async () => {
      const response = await command('testCueJump', { control: mappingKey(state.selectedControl), targetIndex: state.selectedTargetIndex });
      if (!response || !response.ok) setStatus(response?.error || T('map.cueTestFailed', 'testCueJump failed'), 'error');
      else if (response.result) window.handleCueJumpState({ type: 'cue_jump_state', ...response.result });
    });
    statusRow.appendChild(testBtn);
    destination.appendChild(statusRow);
    container.appendChild(wrap);
    renderCueJumpStatus();
  }

  window.openCuePicker = openCuePicker;
  window.mobileCueJumpStatus = cueJumpStatus;

  function renderTargetEditor(container, target) {
    if (!target) return;

    const editor = document.createElement('div');
    editor.className = 'map-target-editor-rich';

    if (target.type === 'clip_launch') {
      renderClipLaunchEditor(editor, target);
      container.appendChild(editor);
      return;
    }

    if (target.type === 'cue_jump') {
      renderCueJumpEditor(editor, target);
      container.appendChild(editor);
      return;
    }

    if (target.relinkStatus && target.relinkStatus !== 'loaded') {
      const relink = document.createElement('div');
      relink.className = `map-relink-status map-relink-${target.relinkStatus}`;
      relink.textContent = `${target.relinkStatus} ${Math.round((target.relinkConfidence || 0) * 100)}%`;
      editor.appendChild(relink);
      for (const [candidateIndex, candidate] of (target.relinkCandidates || []).entries()) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'map-mini-btn map-relink-candidate';
        const signature = candidate.target?.signature || {};
        button.textContent = `${Math.round(candidate.confidence * 100)}% ${signature.trackName || ''} › ${signature.deviceName || ''} › ${signature.parameterName || candidate.target?.type}`;
        button.addEventListener('click', async () => {
          const result = await command('confirmProjectRelink', {
            control: mappingKey(state.selectedControl),
            targetIndex: state.selectedTargetIndex,
            candidateIndex,
          });
          if (!result.ok) return setStatus(result.error || T('map.relinkFailed', 'Relink failed'), 'error');
          await loadMobileMappingData();
        });
        editor.appendChild(button);
      }
    }

    const mode = target.mode || 'continuous';

    if (mode === 'trigger_note') {
      renderTriggerNoteEditor(editor, target);
      container.appendChild(editor);
      return;
    }

    editor.classList.add('map-bind-editor');
    function choices(label, field, items, selected, dataKey) {
      const row = document.createElement('div');
      row.className = 'map-bind-choice-row';
      const title = document.createElement('span');
      title.className = 'map-trigger-field-title';
      title.textContent = label;
      row.appendChild(title);
      const group = document.createElement('div');
      group.className = `map-segmented-control map-bind-${field}`;
      group.setAttribute('aria-label', label);
      for (const [value, text] of items) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `map-segmented-btn${selected === value ? ' active' : ''}`;
        button.dataset[dataKey] = value;
        button.setAttribute('aria-pressed', String(selected === value));
        const icon = document.createElement('span');
        icon.className = `map-choice-icon map-icon-${value}`;
        icon.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span');
        name.textContent = text;
        button.appendChild(icon);
        button.appendChild(name);
        button.addEventListener('click', async () => {
          await updateMobileTargetField(field, value);
          renderDetail();
        });
        group.appendChild(button);
      }
      row.appendChild(group);
      editor.appendChild(row);
    }
    choices(T('mm.bindMode', 'Mode'), 'mode', [
      ['continuous', T('mm.modeContinuous', 'Continuous')], ['toggle', T('mm.modeToggle', 'Toggle')],
    ], mode, 'bindMode');
    choices(T('mm.curve', 'Curve'), 'curve', [
      ['linear', T('mm.curveLinear', 'Linear')], ['exponential', T('mm.curveExp', 'Exp')],
      ['logarithmic', T('mm.curveLog', 'Log')], ['s-curve', T('mm.curveS', 'S')],
    ], target.curve || 'linear', 'bindCurve');
    const canvasWrap = document.createElement('div');
    canvasWrap.className = 'map-curve-canvas-wrap';
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    // Short plot: the phone panel keeps room for the sliders under it.
    canvas.height = 120;
    canvas.className = 'map-curve-canvas';
    canvasWrap.appendChild(canvas);
    
    const readout = document.createElement('div');
    readout.className = 'map-curve-readout';
    readout.textContent = T('mm.inOut', 'In: 0.00 | Out: 0.00');
    canvasWrap.appendChild(readout);
    editor.appendChild(canvasWrap);

    // 3 draggable handles on the curve graph:
    // Left handle: outMin (0..1)
    // Right handle: outMax (0..1)
    // Middle handle: transition form / drive (-1..1)
    let activeDragHandle = null;

    function getCanvasCoords(e) {
      if (typeof canvas.getBoundingClientRect !== 'function') {
        return { x: e.offsetX ?? 0, y: e.offsetY ?? 0 };
      }
      const rect = canvas.getBoundingClientRect();
      const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
      const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
      const clientX = e.clientX ?? (rect.left + (e.offsetX ?? 0));
      const clientY = e.clientY ?? (rect.top + (e.offsetY ?? 0));
      return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY,
      };
    }

    function findHandleAt(pos) {
      const target = getActiveTarget();
      if (!target) return null;
      const handles = curveHandlePositions(canvas, target);
      const nearest = handles.map((handle) => ({
        name: handle.name,
        distance: Math.hypot(pos.x - handle.x, pos.y - handle.y),
      })).sort((a, b) => a.distance - b.distance || (a.name === 'drive' ? -1 : b.name === 'drive' ? 1 : 0))[0];
      return nearest && nearest.distance <= 24 ? nearest.name : null;
    }

    // Shared by the touch hold-to-edit path and the mouse path: the same
    // inverse math turns a pointer position into outMin, outMax or drive.
    function moveHandle(name, e) {
      const target = getActiveTarget();
      if (!target) return;
      const pos = getCanvasCoords(e);
      const normY = curvePlotGeometry(canvas).valueAtY(pos.y);

      if (name === 'outMin') {
        const shaped = curvePreviewShape(curvePreviewInput(target.inMin ?? 0, target), target);
        const influence = 1 - shaped;
        if (Math.abs(influence) < 1e-8) return;
        const value = (normY - shaped * (target.outMax ?? 1)) / influence;
        const rounded = Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
        target.outMin = rounded;
        updateMobileTargetField('outMin', rounded, { refresh: false });
        syncSliderDOM('outMin', rounded);
      } else if (name === 'outMax') {
        const shaped = curvePreviewShape(curvePreviewInput(target.inMax ?? 1, target), target);
        if (Math.abs(shaped) < 1e-8) return;
        const value = (normY - (1 - shaped) * (target.outMin ?? 0)) / shaped;
        const rounded = Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
        target.outMax = rounded;
        updateMobileTargetField('outMax', rounded, { refresh: false });
        syncSliderDOM('outMax', rounded);
      } else if (name === 'drive') {
        const outMin = target.outMin ?? 0;
        const outMax = target.outMax ?? 1;
        const range = outMax - outMin;
        if (Math.abs(range) < 1e-8) return;
        const desiredNorm = inverseCurveCompression((normY - outMin) / range, target);
        const midInput = ((target.inMin ?? 0) + (target.inMax ?? 1)) / 2;
        const baseMid = curveBaseValue(curvePreviewInput(midInput, target), target.curve);
        const desiredDrive = Math.max(-1, Math.min(1, desiredNorm - baseMid));
        const rounded = Math.round(desiredDrive * 100) / 100;
        target.drive = rounded;
        updateMobileTargetField('drive', rounded, { refresh: false });
        syncSliderDOM('drive', rounded);
      }
    }
    function commitHandle(name) {
      const target = getActiveTarget();
      if (!target) return;
      if (name === 'outMin') updateMobileTargetField('outMin', target.outMin);
      else if (name === 'outMax') updateMobileTargetField('outMax', target.outMax);
      else if (name === 'drive') updateMobileTargetField('drive', target.drive);
    }
    function restoreHandle(name, snapshot) {
      const target = getActiveTarget();
      if (!target || !snapshot || !(name in snapshot)) return;
      target[name] = snapshot[name];
      updateMobileTargetField(name, snapshot[name]);
      syncSliderDOM(name, snapshot[name]);
    }
    const holdToEdit = window.RcHoldToEdit;
    if (holdToEdit) {
      curveHold?.detach();
      curveHold = holdToEdit.attach(canvas, {
        hitTest: (e) => findHandleAt(getCanvasCoords(e)),
        begin: (name) => {
          const target = getActiveTarget();
          return target ? { [name]: target[name] ?? (name === 'outMax' ? 1 : 0) } : null;
        },
        move: moveHandle,
        end: commitHandle,
        cancel: restoreHandle,
        panel: () => canvas.closest?.('#mapping-mode') || canvasWrap,
      });
      canvas.addEventListener('pointermove', (e) => {
        if (curveHold?.active() || e.pointerType === 'touch' || e.pointerType === 'pen') return;
        canvas.style.cursor = findHandleAt(getCanvasCoords(e)) ? 'pointer' : 'default';
      });
    } else {
      canvas.addEventListener('pointerdown', (e) => {
        const handle = findHandleAt(getCanvasCoords(e));
        if (handle) {
          activeDragHandle = handle;
          try { canvas.setPointerCapture?.(e.pointerId); } catch {}
          e.preventDefault?.();
        }
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!activeDragHandle) {
          const handle = findHandleAt(getCanvasCoords(e));
          canvas.style.cursor = handle ? 'pointer' : 'default';
          return;
        }
        moveHandle(activeDragHandle, e);
      });
      const finishDrag = () => {
        if (!activeDragHandle) return;
        commitHandle(activeDragHandle);
        activeDragHandle = null;
      };
      canvas.addEventListener('pointerup', finishDrag);
      canvas.addEventListener('pointercancel', finishDrag);
    }
    let lastPointerType = 'mouse';
    canvas.addEventListener('pointerdown', (e) => { lastPointerType = e.pointerType || 'mouse'; });

    canvas.addEventListener('dblclick', (e) => {
      e.preventDefault?.();
      // A double tap on a phone is not a reset request; only the mouse resets.
      if (lastPointerType === 'touch' || lastPointerType === 'pen') return;
      const target = getActiveTarget();
      if (!target) return;
      const pos = getCanvasCoords(e);
      const handle = findHandleAt(pos);
      if (handle === 'outMin') {
        target.outMin = 0;
        updateMobileTargetField('outMin', 0);
        syncSliderDOM('outMin', 0);
        setStatus(T('mm.handleResetOutMin', 'Out Min restored to default (0.00)'), 'ok');
      } else if (handle === 'outMax') {
        target.outMax = 1;
        updateMobileTargetField('outMax', 1);
        syncSliderDOM('outMax', 1);
        setStatus(T('mm.handleResetOutMax', 'Out Max restored to default (1.00)'), 'ok');
      } else if (handle === 'drive') {
        target.drive = 0;
        updateMobileTargetField('drive', 0);
        syncSliderDOM('drive', 0);
        setStatus(T('mm.handleResetDrive', 'Drive restored to default (0.00)'), 'ok');
      } else {
        target.outMin = 0;
        target.outMax = 1;
        target.drive = 0;
        updateMobileTargetField('outMin', 0, { refresh: false });
        updateMobileTargetField('outMax', 1, { refresh: false });
        updateMobileTargetField('drive', 0);
        syncSliderDOM('outMin', 0);
        syncSliderDOM('outMax', 1);
        syncSliderDOM('drive', 0);
        setStatus(T('mm.handleResetAll', 'Curve restored to defaults (Out Min: 0.00, Out Max: 1.00, Drive: 0.00)'), 'ok');
      }
    });

    const slidersGrid = document.createElement('div');
    slidersGrid.className = 'map-editor-sliders-grid';

    addEditorSlider(slidersGrid, T('mm.outMin', 'Output min'), 'outMin', target.outMin ?? 0, 0, 1, 0.01);
    addEditorSlider(slidersGrid, T('mm.outMax', 'Output max'), 'outMax', target.outMax ?? 1, 0, 1, 0.01);
    addEditorSlider(slidersGrid, 'Drive', 'drive', target.drive ?? 0, -1, 1, 0.01);
    addEditorSlider(slidersGrid, T('mm.compression', 'Compression'), 'compressor', target.compressor ?? 0, -1, 1, 0.01);
    addEditorSlider(slidersGrid, T('mm.smoothing', 'Smoothing'), 'smooth', target.smooth ?? 0, 0, 1, 0.01);

    if (mode !== 'continuous') {
      addEditorSlider(slidersGrid, 'Threshold', 'threshold', target.threshold ?? 0.5, 0, 1, 0.01);
    }

    editor.appendChild(slidersGrid);
    const advanced = document.createElement('details');
    advanced.className = 'map-editor-advanced';
    const summary = document.createElement('summary');
    summary.textContent = T('mm.advanced', 'Advanced');
    advanced.appendChild(summary);
    const advancedBody = document.createElement('div');
    advancedBody.className = 'map-advanced-body';
    const selects = document.createElement('div');
    selects.className = 'map-editor-row-selects';
    addEditorSelect(selects, T('mm.targetScale', 'Target scale'), 'targetScale', target.targetScale || 'auto', ['auto', 'linear', 'geometric']);
    addEditorSelect(selects, T('mm.takeover', 'Takeover'), 'takeoverMode', target.takeoverMode || 'scale', ['scale', 'pickup', 'jump']);
    addEditorSelect(selects, T('mm.safeLoss', 'Safe loss'), 'neutralPolicy', target.neutralPolicy ||
      (state.selectedControl?.startsWith('sensor.vision.') ? 'hold' : 'release'), ['release', 'hold', 'zero', 'center', 'custom']);
    advancedBody.appendChild(selects);
    const extra = document.createElement('div');
    extra.className = 'map-editor-sliders-grid';
    addEditorSlider(extra, T('mm.inMin', 'Input min'), 'inMin', target.inMin ?? 0, 0, 1, 0.01);
    addEditorSlider(extra, T('mm.inMax', 'Input max'), 'inMax', target.inMax ?? 1, 0, 1, 0.01);
    addEditorSlider(extra, T('mm.idleValue', 'Idle value'), 'idleValue', target.idleValue ?? 0, 0, 1, 0.01);
    addEditorSlider(extra, T('mm.neutralValue', 'Neutral'), 'neutralValue', target.neutralValue ?? 0, 0, 1, 0.01);
    advancedBody.appendChild(extra);
    advanced.appendChild(advancedBody);
    editor.appendChild(advanced);
    container.appendChild(editor);
    startCanvasAnimation(canvas, readout);
  }

  function renderTargetPicker(container) {
    container.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'map-picker-head';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'map-mini-btn';
    back.textContent = T('mm.back', 'Back');
    back.addEventListener('click', closePicker);
    head.appendChild(back);
    const title = document.createElement('strong');
    title.textContent = T('mm.pickTarget', 'Pick Target');
    head.appendChild(title);
    appendPickerRefresh(head);
    container.appendChild(head);

    const statusRow = document.createElement('div');
    statusRow.className = 'map-detail-header-row';
    const statusEl = document.createElement('div');
    statusEl.className = 'map-detail-status';
    const originalStatus = $('map-mobile-status');
    statusEl.textContent = originalStatus ? originalStatus.textContent : 'Ready';
    statusEl.dataset.kind = originalStatus ? originalStatus.dataset.kind : '';
    statusRow.appendChild(statusEl);
    container.appendChild(statusRow);

    const searchWrap = document.createElement('div');
    searchWrap.className = 'map-picker-search-wrap';
    searchWrap.style.display = 'flex';
    searchWrap.style.gap = '6px';
    searchWrap.style.alignItems = 'center';

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.placeholder = 'Filter targets...';
    searchInput.className = 'map-picker-search';
    searchInput.style.flex = '1';
    searchInput.value = state.pickerFilter || '';
    searchWrap.appendChild(searchInput);

    const btnUseSelected = document.createElement('button');
    btnUseSelected.type = 'button';
    btnUseSelected.className = 'map-mini-btn';
    btnUseSelected.textContent = T('mm.selectedInLive', 'Selected in Live');
    btnUseSelected.style.whiteSpace = 'nowrap';
    btnUseSelected.style.height = '28px';
    btnUseSelected.style.fontSize = '10px';
    btnUseSelected.style.padding = '0 6px';
    btnUseSelected.style.margin = '0';

    btnUseSelected.addEventListener('click', async () => {
      const res = await command('getTransportLiteState');
      if (res && res.ok !== false) {
        const trnState = res.result || res;
        if (trnState.connected && trnState.selectedTrackIndex !== undefined) {
          const trackIdx = trnState.selectedTrackIndex;
          const deviceIdx = trnState.selectedDeviceIndex;
          
          const track = state.allTargets.find(t => t.trackIndex === trackIdx);
          if (track) {
            const trackName = track.name || `Track ${trackIdx + 1}`;
            let filterText = trackName;
            
            if (deviceIdx !== undefined && track.devices) {
              const device = track.devices.find(d => d.index === deviceIdx);
              if (device) {
                filterText = `${trackName} > ${device.name}`;
              }
            }
            
            searchInput.value = filterText;
            state.pickerFilter = filterText;
            doRenderTree();
          } else {
            setStatus(T('map.trackMissing', 'Track index {index} not found in options', {index: trackIdx}), 'error');
          }
        } else {
          setStatus(T('map.selectionUnavailable', 'AbletonOSC is not connected or selection info unavailable'), 'error');
        }
      } else {
        setStatus(T('map.selectionFailed', 'Failed to fetch host selection state'), 'error');
      }
    });

    searchWrap.appendChild(btnUseSelected);
    container.appendChild(searchWrap);

    const treeContainer = document.createElement('div');
    treeContainer.className = 'map-picker-tree';
    container.appendChild(treeContainer);

    const doRenderTree = () => {
      treeContainer.innerHTML = '';
      const filter = searchInput.value.trim().toLowerCase();

      // Group: Song / Main / Master
      const tempoTarget = { type: 'tempo', label: 'Song Tempo' };
      const showTempo = !filter || 'song tempo'.includes(filter) || 'tempo'.includes(filter);
      const mainTrackData = state.allTargets.find(t => t.trackKind === 'main');
      
      renderTrackGroup(T('mm.songMain', 'Song / Main / Master'),
        mainTrackData ? [mainTrackData] : [], filter, treeContainer,
        showTempo ? [{ label: 'Tempo', target: tempoTarget }] : []);

      // Normal Tracks
      const normalTracks = state.allTargets.filter(t => t.trackKind === 'track');
      renderTrackGroup('Tracks', normalTracks, filter, treeContainer);

      // Return Tracks
      const returnTracks = state.allTargets.filter(t => t.trackKind === 'return');
      renderTrackGroup('Return Tracks', returnTracks, filter, treeContainer);
    };

    searchInput.addEventListener('input', () => {
      state.pickerFilter = searchInput.value;
      doRenderTree();
    });

    doRenderTree();
  }

  function createPickerRow(labelText, target) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'map-picker-row';
    row.textContent = labelText;
    row.addEventListener('click', async () => {
      const success = await bindMobileTarget(target);
      if (success) {
        closePicker();
      }
    });
    return row;
  }

  function renderTrackGroup(groupTitleText, tracks, filter, parentContainer, leadingItems = []) {
    const trackBlocks = [];
    
    let filterTrack = null;
    let filterDevice = null;
    const cleanFilter = filter.trim().toLowerCase();
    if (cleanFilter.includes(' > ')) {
      const parts = cleanFilter.split(' > ');
      filterTrack = parts[0].trim();
      filterDevice = parts[1].trim();
    }
    
    const isFiltered = cleanFilter.length > 0;

    for (const track of tracks) {
      const trackName = track.name || `Track ${track.trackIndex + 1}`;
      const trackMatchedMixer = [];
      const trackMatchedDevices = [];

      for (const mixer of track.mixer || []) {
        let matches = false;
        if (filterTrack) {
          matches = trackName.toLowerCase() === filterTrack;
        } else {
          matches = !filter || mixer.label.toLowerCase().includes(cleanFilter) || trackName.toLowerCase().includes(cleanFilter);
        }
        if (matches) {
          trackMatchedMixer.push(mixer);
        }
      }

      for (const device of track.devices || []) {
        const matchedParams = [];
        for (const param of device.params || []) {
          let matches = false;
          if (filterTrack && filterDevice) {
            matches = trackName.toLowerCase() === filterTrack && device.name.toLowerCase() === filterDevice;
          } else if (filterTrack) {
            matches = trackName.toLowerCase() === filterTrack;
          } else {
            matches = !filter || param.label.toLowerCase().includes(cleanFilter) || device.name.toLowerCase().includes(cleanFilter) || trackName.toLowerCase().includes(cleanFilter);
          }
          if (matches) {
            matchedParams.push(param);
          }
        }
        if (matchedParams.length > 0 || (!filter && device.params?.length === 0)) {
          trackMatchedDevices.push({ name: device.name, params: matchedParams });
        }
      }

      if (trackMatchedMixer.length > 0 || trackMatchedDevices.length > 0) {
        const trackBlock = document.createElement('div');
        trackBlock.className = 'map-picker-track-block';
        
        const trackHeader = document.createElement('div');
        trackHeader.className = 'map-picker-track-header';
        trackHeader.style.cursor = 'pointer';
        
        const trackContent = document.createElement('div');
        trackContent.className = 'map-picker-track-content';
        
        const trackExpanded = isFiltered;
        trackContent.classList.toggle('hidden', !trackExpanded);
        
        const trackIndicator = document.createElement('span');
        trackIndicator.className = 'map-picker-indicator';
        trackIndicator.textContent = trackExpanded ? '▼ ' : '▶ ';
        trackHeader.appendChild(trackIndicator);
        
        const trackTitleSpan = document.createElement('span');
        trackTitleSpan.textContent = trackName;
        trackHeader.appendChild(trackTitleSpan);
        
        trackHeader.addEventListener('click', () => {
          const isHidden = trackContent.classList.contains('hidden');
          trackContent.classList.toggle('hidden', !isHidden);
          trackIndicator.textContent = isHidden ? '▼ ' : '▶ ';
        });
        
        trackBlock.appendChild(trackHeader);

        if (trackMatchedMixer.length > 0) {
          const mixerSection = document.createElement('div');
          mixerSection.className = 'map-picker-track-section';
          for (const mixer of trackMatchedMixer) {
            mixerSection.appendChild(createPickerRow(`Mixer > ${mixer.label}`, mixer));
          }
          trackContent.appendChild(mixerSection);
        }

        if (trackMatchedDevices.length > 0) {
          for (const dev of trackMatchedDevices) {
            const devBlock = document.createElement('div');
            devBlock.className = 'map-picker-device-block';
            
            const devHeader = document.createElement('div');
            devHeader.className = 'map-picker-device-header';
            devHeader.style.cursor = 'pointer';
            
            const devContent = document.createElement('div');
            devContent.className = 'map-picker-device-content';
            
            const devExpanded = isFiltered;
            devContent.classList.toggle('hidden', !devExpanded);
            
            const devIndicator = document.createElement('span');
            devIndicator.className = 'map-picker-indicator';
            devIndicator.textContent = devExpanded ? '▼ ' : '▶ ';
            devHeader.appendChild(devIndicator);
            
            const devTitleSpan = document.createElement('span');
            devTitleSpan.textContent = dev.name;
            devHeader.appendChild(devTitleSpan);
            
            devHeader.addEventListener('click', (e) => {
              e.stopPropagation();
              const isHidden = devContent.classList.contains('hidden');
              devContent.classList.toggle('hidden', !isHidden);
              devIndicator.textContent = isHidden ? '▼ ' : '▶ ';
            });
            
            devBlock.appendChild(devHeader);

            const paramsSection = document.createElement('div');
            paramsSection.className = 'map-picker-device-section';
            for (const param of dev.params) {
              paramsSection.appendChild(createPickerRow(param.label, param));
            }
            devContent.appendChild(paramsSection);
            devBlock.appendChild(devContent);
            trackContent.appendChild(devBlock);
          }
        }
        trackBlock.appendChild(trackContent);
        trackBlocks.push(trackBlock);
      }
    }

    if (trackBlocks.length > 0 || leadingItems.length > 0) {
      const groupEl = document.createElement('div');
      groupEl.className = 'map-picker-group';
      const title = document.createElement('h4');
      title.textContent = groupTitleText;
      groupEl.appendChild(title);
      for (const item of leadingItems) groupEl.appendChild(createPickerRow(item.label, item.target));
      for (const block of trackBlocks) {
        groupEl.appendChild(block);
      }
      parentContainer.appendChild(groupEl);
    }
  }

  window.mobileMappingState = state;
  window.openMobileMappingMode = openMappingMode;
  window.closeMobileMappingMode = closeMappingMode;
  window.loadMobileMappingData = loadMobileMappingData;
  window.renderDetail = renderDetail;
  window.renderMobileDetail = renderDetail;

  function init() {
    const btn = $('btn-map-mode');
    const back = $('btn-map-back');
    const refresh = $('btn-map-refresh');
    if (btn) btn.addEventListener('click', () => state.open ? closeMappingMode() : openMappingMode());
    if (back) back.addEventListener('click', closeMappingMode);
    if (refresh) refresh.addEventListener('click', loadMobileMappingData);

    const search = $('map-mobile-search');
    if (search) search.addEventListener('input', renderControls);

    // Event interception for mapping selection
    const handleIntercept = (e) => {
      if (!state.open) return;
      if (e.target.closest('#mapping-mode')) return;
      if (e.target.closest('.tabs')) return;

      const target = e.target.closest('[data-name]');
      if (target) {
        e.preventDefault();
        e.stopPropagation();

        let controlName = target.getAttribute('data-name');
        if (controlName) {
          if (controlName === 'xy-1' || controlName === 'xy-2') {
            controlName = controlName + '.x';
          }
          state.selectedControl = controlName;
          state.selectedTargetIndex = 0;
          renderAll();
        }
      }
    };

    window.addEventListener('touchstart', handleIntercept, { capture: true, passive: false });
    window.addEventListener('mousedown', handleIntercept, { capture: true });
    window.addEventListener('click', handleIntercept, { capture: true });

    window.addEventListener('ableton-rc:phone-ws-open', () => {
      if (state.open) loadMobileMappingData();
    });
    // REC hides the MAP button, so an open overlay there could not be closed
    // from the header. Leave MAP on the REC page itself; mappings are untouched.
    window.addEventListener('ableton-rc:page-change', (event) => {
      if (!state.open || event?.detail?.page !== 'recording') return;
      state.previousPage = 'recording';
      closeMappingMode();
    });
    window.addEventListener('ableton-rc:phone-client-id', (event) => {
      state.selectedClient = event.detail && event.detail.clientId ? event.detail.clientId : state.selectedClient;
    });
    window.addEventListener('ableton-rc:phone-ws-close', () => {
      // A bare "Disconnected" told the user nothing. The panel reloads itself
      // on 'phone-ws-open', so say that the retry is automatic and what to do
      // if it never succeeds (the server port moves when Ableton restarts).
      if (state.open) {
        setStatus(T('map.connectionLost', 'Connection lost — reconnecting automatically. If this persists, rescan the QR code.'), 'error');
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
