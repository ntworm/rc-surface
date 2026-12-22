// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const root = import.meta.dirname;
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

class FakeElement {
  constructor(tag = '') {
    this.tagName = tag;
    this.id = '';
    this.children = [];
    this.parentNode = null;
    this.className = '';
    this.dataset = {};
    this._textContent = '';
    this.value = '';
    this.disabled = false;
    this.style = { setProperty(k, v) { this[k] = v; }, getPropertyValue(k) { return this[k] || ''; } };
    this.listeners = new Map();
    this.classList = {
      add: (name) => { this.className = `${this.className} ${name}`.trim(); },
      remove: (name) => { this.className = this.className.split(/\s+/).filter((x) => x !== name).join(' '); },
      contains: (name) => this.className.split(/\s+/).includes(name),
      toggle: (name, force) => {
        const active = force === undefined ? !this.classList.contains(name) : !!force;
        if (active) this.classList.add(name);
        else this.classList.remove(name);
      },
    };
  }
  get textContent() {
    if (this._textContent) return this._textContent;
    return this.children.map((c) => c.textContent).join(' ');
  }
  set textContent(val) { this._textContent = String(val); this.children = []; }
  get innerHTML() { return ''; }
  set innerHTML(val) { if (val === '') { this.children = []; this._textContent = ''; } }
  appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
  addEventListener(name, fn) { this.listeners.set(name, fn); }
  setAttribute(name, value) { this[name] = value; }
  getAttribute(name) { return this[name] || null; }
  querySelectorAll() { return []; }
  closest(selector) {
    if (selector === '.map-pane-right') {
      if (!this._pane) { this._pane = new FakeElement(); this._pane.className = 'map-pane-right'; }
      return this._pane;
    }
    return null;
  }
}

function walk(node, visit) {
  visit(node);
  for (const child of node.children || []) walk(child, visit);
}
function findAll(scope, predicate) {
  const out = [];
  walk(scope, (node) => { if (predicate(node)) out.push(node); });
  return out;
}
const byText = (scope, text) => findAll(scope, (n) => n._textContent === text);
const byClass = (scope, name) => findAll(scope, (n) => String(n.className).split(/\s+/).includes(name));
async function click(node) {
  assert.ok(node, 'element to click');
  await node.listeners.get('click')();
  await tick();
}

const CUE_TARGETS = {
  cues: [
    { name: 'Intro', time: 0, sessionId: '101' },
    { name: 'Bridge', time: 8.5, sessionId: null },
    { name: 'Chorus', time: 32, sessionId: '102' },
  ],
  osc: { available: true, connected: true },
};

const PHONE_IDS = ['btn-map-mode', 'btn-map-back', 'btn-map-refresh', 'mapping-mode', 'map-armed-strip',
  'map-mobile-status', 'map-mobile-presets', 'map-mobile-search', 'map-mobile-controls', 'map-mobile-detail'];

function makeDocument() {
  const elements = new Map(PHONE_IDS.map((id) => { const el = new FakeElement('div'); el.id = id; return [id, el]; }));
  const body = new FakeElement('body');
  body.dataset.page = 'performance';
  const document = {
    readyState: 'complete', body,
    getElementById: (id) => elements.get(id) || null,
    createElement: (tag) => new FakeElement(tag),
    addEventListener() {},
    querySelector: (selector) => selector === '.map-detail-status'
      ? byClass(elements.get('map-mobile-detail'), 'map-detail-status')[0] || null
      : null,
    querySelectorAll: () => [],
  };
  return { document, elements };
}

function makeBridge({ mappings, cueTargets, saveError, deferCueTargets }) {
  const calls = [];
  const mockMappings = JSON.parse(JSON.stringify(mappings));
  let pendingCueCallback = null;
  const fixtures = {
    getTargets: () => ({ ok: true, result: { targets: [{ type: 'tempo' }] } }),
    getMappings: () => ({ ok: true, result: { mappings: mockMappings } }),
    getClients: () => ({ ok: true, result: { clients: [] } }),
    listPresets: () => ({ ok: true, result: { presets: ['Default'], current: 'Default' } }),
    getProjectConfigStatus: () => ({ ok: true, result: { report: { loaded: 0, relinked: 0, review: 0, ambiguous: 0, missing: 0 } } }),
    getCueTargets: () => ({ ok: true, result: cueTargets }),
    setMapping: (args) => {
      mockMappings[args.control] = args.targets;
      return { ok: true };
    },
    removeMapping: (args) => {
      delete mockMappings[args.control];
      return { ok: true };
    },
    testCueJump: (args) => ({
      ok: true,
      result: { control: args.control, targetIndex: args.targetIndex ?? 0, state: 'ok', cueName: 'Chorus' },
    }),
  };
  const sendPhoneCommand = (cmd, args, cb) => {
    calls.push({ cmd, args: JSON.parse(JSON.stringify(args || {})) });
    if (cmd === 'getCueTargets' && deferCueTargets) { pendingCueCallback = cb; return true; }
    if (cmd === 'setMapping' && saveError) { cb({ ok: false, error: saveError }); return true; }
    const fixture = fixtures[cmd];
    cb(fixture ? fixture(args) : { ok: true });
    return true;
  };
  return {
    calls,
    sendPhoneCommand,
    mappings: () => mockMappings,
    respondCues: () => {
      if (pendingCueCallback) pendingCueCallback({ ok: true, result: cueTargets });
    },
  };
}

function load({ mappings = {}, cueTargets = CUE_TARGETS, saveError = null, deferCueTargets = false } = {}) {
  const { document, elements } = makeDocument();
  const bridge = makeBridge({ mappings, cueTargets, saveError, deferCueTargets });
  const context = vm.createContext({
    window: {
      throttlePhoneTelemetry() {}, setPhoneMappingModeActive() {},
      showPhonePage(page) { document.body.dataset.page = page; },
      addEventListener() {}, dispatchEvent() {},
      sendPhoneCommand: bridge.sendPhoneCommand,
    },
    document,
    CustomEvent: class CustomEvent { constructor(name, init) { this.type = name; this.detail = init?.detail; } },
    Event: class Event { constructor(name) { this.type = name; } },
    console,
    setTimeout, clearTimeout,
  });
  context.window.window = context.window;
  context.window.document = document;
  vm.runInContext(fs.readFileSync(path.join(root, 'mapping-input-contract.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'mapping-mode.js'), 'utf8'), context);
  const detail = elements.get('map-mobile-detail');
  return { context, calls: bridge.calls, detail, mappings: bridge.mappings, respondCues: bridge.respondCues };
}

async function select(context, control) {
  await context.window.openMobileMappingMode();
  context.window.mobileMappingState.selectedControl = control;
  context.window.mobileMappingState.selectedTargetIndex = 0;
  context.window.renderDetail();
  await tick();
}

const CHORUS_TARGET = {
  type: 'cue_jump',
  cue: { name: 'Chorus', time: 32, cueSessionId: '102' },
};

test('a locator a hair before a beat or a bar line is listed on it', async () => {
  // The list is in time order.
  const cues = [15.9999, 16, 16.0001, 14.9999, 15.5].map((time, index) => ({ name: 'L' + index, time, sessionId: String(index) }));
  const { context, detail } = load({ cueTargets: { ...CUE_TARGETS, cues } });
  await select(context, 'sensor.vision.gesture.2');
  await click(byClass(detail, 'map-entry-choice').find((n) => n.dataset.kind === 'cue'));
  await tick();
  assert.deepEqual(byClass(detail, 'map-picker-row').map((n) => n._textContent),
    ['L3 · 4.4', 'L4 · 4.4', 'L0 · 5.1', 'L1 · 5.1', 'L2 · 5.1']);
});

test('an unmapped control offers Bind, Trigger Note, Launch Clip and Jump to Cue', async () => {
  const { context, detail } = load();
  await select(context, 'sensor.vision.gesture.1');
  const entries = byClass(detail, 'map-entry-choice').map((n) => n.dataset.kind);
  assert.deepEqual(entries, ['bind', 'note', 'clip', 'cue']);
  const icons = byClass(detail, 'map-choice-icon').map((n) => n.className);
  assert.ok(icons.some((name) => name.includes('map-icon-cue')), 'the cue card carries its own icon class');
});

test('control → Jump to Cue → locator saves the target with the cue identity', async () => {
  const { context, calls, detail } = load();
  await select(context, 'sensor.vision.gesture.2');
  await click(byClass(detail, 'map-entry-choice').find((n) => n.dataset.kind === 'cue'));
  await tick();
  const rows = byClass(detail, 'map-picker-row');
  assert.deepEqual(rows.map((n) => n._textContent), ['Intro · 1.1', 'Bridge · 3.1', 'Chorus · 9.1']);
  await click(rows[0]);
  const saved = calls.filter((c) => c.cmd === 'setMapping').at(-1).args;
  assert.equal(saved.control, 'sensor.vision.gesture.2');
  assert.deepEqual(saved.targets, [{
    type: 'cue_jump', cue: { name: 'Intro', time: 0, cueSessionId: '101' },
  }]);
});

test('a locator without a session handle is saved without one', async () => {
  const { context, calls, detail } = load();
  await select(context, 'pad-1');
  await click(byClass(detail, 'map-entry-choice').find((n) => n.dataset.kind === 'cue'));
  await tick();
  await click(byClass(detail, 'map-picker-row')[1]);
  const saved = calls.filter((c) => c.cmd === 'setMapping').at(-1).args.targets[0];
  assert.deepEqual(saved, { type: 'cue_jump', cue: { name: 'Bridge', time: 8.5 } });
  assert.equal(saved.cue.cueSessionId, undefined);
});

test('a Set without locators says so instead of showing an empty list', async () => {
  const { context, detail } = load({ cueTargets: { cues: [], osc: { available: true, connected: true } } });
  await select(context, 'pad-1');
  await click(byClass(detail, 'map-entry-choice').find((n) => n.dataset.kind === 'cue'));
  await tick();
  assert.ok(byText(detail, 'This Set has no locators. Add one in Live (Create > Add Locator) and refresh.').length,
    'the empty list explains what to do');
});

test('the picker waits for Live and then lists the locators', async () => {
  const { context, detail, respondCues } = load({ deferCueTargets: true });
  await select(context, 'pad-1');
  await click(byClass(detail, 'map-entry-choice').find((n) => n.dataset.kind === 'cue'));
  await tick();
  assert.ok(byText(detail, 'Loading…').length, 'the picker says it is waiting');
  respondCues();
  await tick();
  assert.deepEqual(byClass(detail, 'map-picker-row').map((n) => n._textContent),
    ['Intro · 1.1', 'Bridge · 3.1', 'Chorus · 9.1']);
});

test('the picker warns when AbletonOSC is not connected', async () => {
  const { context, detail } = load({
    cueTargets: { cues: CUE_TARGETS.cues, osc: { available: true, connected: false } },
  });
  await select(context, 'pad-1');
  await click(byClass(detail, 'map-entry-choice').find((n) => n.dataset.kind === 'cue'));
  await tick();
  assert.ok(byText(detail, 'Jump to Cue needs AbletonOSC connected (see INSTALL).').length,
    'the jump would never reach Live');
});

test('the editor names the locator and repeats what Live says about it', async () => {
  const { context, detail } = load({ mappings: { 'sensor.vision.gesture.3': [CHORUS_TARGET] } });
  await select(context, 'sensor.vision.gesture.3');
  await tick();
  assert.ok(byText(detail, 'Chorus · 9.1').length, 'destination');
  const status = byClass(detail, 'map-clip-status')[0];
  assert.equal(status._textContent, 'Ready');
  context.window.handleCueJumpState({ type: 'cue_jump_state', control: 'sensor.vision.gesture.3', targetIndex: 0, state: 'missing' });
  assert.equal(status._textContent, 'Locator missing — choose it again');
  assert.equal(status.dataset.state, 'missing');
  context.window.handleCueJumpState({ type: 'cue_jump_state', control: 'sensor.vision.gesture.3', targetIndex: 0, state: 'ambiguous' });
  assert.equal(status._textContent, 'Two locators share this name — rename one in Live or choose again');
  context.window.handleCueJumpState({ type: 'cue_jump_state', control: 'sensor.vision.gesture.3', targetIndex: 0, state: 'unavailable', reason: 'no_set' });
  assert.equal(status._textContent, 'No Set open');
  context.window.handleCueJumpState({ type: 'cue_jump_state', control: 'sensor.vision.gesture.3', targetIndex: 0, state: 'unavailable', reason: 'osc_disconnected' });
  assert.equal(status._textContent, 'Jump to Cue needs AbletonOSC connected (see INSTALL).');
  context.window.handleCueJumpState({ type: 'cue_jump_state', control: 'other-control', targetIndex: 0, state: 'missing' });
  assert.notEqual(status._textContent, 'Locator missing — choose it again', 'another control does not change this editor');
});

test('the Test button asks Live for one jump', async () => {
  const { context, calls, detail } = load({ mappings: { 'sensor.vision.gesture.3': [CHORUS_TARGET] } });
  await select(context, 'sensor.vision.gesture.3');
  await click(byClass(detail, 'map-clip-test')[0]);
  const test = calls.filter((c) => c.cmd === 'testCueJump').at(-1);
  assert.deepEqual(test.args, { control: 'sensor.vision.gesture.3', targetIndex: 0 });
  assert.equal(byClass(detail, 'map-clip-status')[0]._textContent, 'Ready');
});

test('the same locator on two controls is not a conflict', async () => {
  const { context, calls, detail } = load({ mappings: { 'pad-1': [CHORUS_TARGET] } });
  await select(context, 'pad-2');
  await click(byClass(detail, 'map-entry-choice').find((n) => n.dataset.kind === 'cue'));
  await tick();
  await click(byClass(detail, 'map-picker-row')[2]);
  const saved = calls.filter((c) => c.cmd === 'setMapping').at(-1).args;
  assert.equal(saved.control, 'pad-2');
  assert.equal(byClass(detail, 'map-conflict').length, 0);
});

test('the bound list names the target Jump to Cue', async () => {
  const { context, detail } = load({ mappings: { 'pad-1': [CHORUS_TARGET] } });
  await select(context, 'pad-1');
  await tick();
  const badges = byClass(detail, 'map-bound-type');
  assert.equal(badges[0]._textContent, 'Jump to Cue');
  const destinations = byClass(detail, 'map-bound-destination');
  assert.equal(destinations[0]._textContent, 'Chorus');
});
