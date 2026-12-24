// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// What the 24/12 hunt found in the desktop panel, each pinned by the test
// that failed before its fix. The panel is loaded whole, the way index.html
// loads it, over a small DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const staticRoot = path.resolve(import.meta.dirname, '..');
const read = (...parts) => fs.readFileSync(path.join(staticRoot, ...parts), 'utf8');

// ── a small DOM, enough for the panel ──────────────────────────
class ClassList {
  constructor(owner, initial = '') {
    this.owner = owner;
    this.values = new Set(String(initial).split(/\s+/).filter(Boolean));
  }
  sync() { this.owner._className = [...this.values].join(' '); }
  add(name) { this.values.add(name); this.sync(); }
  remove(name) { this.values.delete(name); this.sync(); }
  contains(name) { return this.values.has(name); }
  toggle(name, force) {
    const next = force === undefined ? !this.values.has(name) : Boolean(force);
    if (next) this.values.add(name); else this.values.delete(name);
    this.sync();
    return next;
  }
}

const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const dropData = s => (s.startsWith('data-') ? s.slice(5) : s);

function attrMatches(el, name, value) {
  const keys = new Set([name, dropData(name), camel(dropData(name)), camel(name)]);
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(el.dataset, key)) {
      return value === undefined || el.dataset[key] === value;
    }
  }
  return false;
}

function matchOne(el, part) {
  if (part.startsWith('#')) return el.id === part.slice(1);
  if (part.startsWith('.')) {
    const m = part.slice(1).match(/^([\w-]+)(?:\[([\w-]+)(?:="([^"]*)")?\])?$/);
    if (!m) return false;
    if (!el.classList.contains(m[1])) return false;
    return !m[2] || attrMatches(el, m[2], m[3]);
  }
  if (part.startsWith('[')) {
    const m = part.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
    return m ? attrMatches(el, m[1], m[2]) : false;
  }
  if (part.includes('.')) {
    const [tag, cls] = part.split('.');
    return el.tagName === tag.toUpperCase() && el.classList.contains(cls);
  }
  return el.tagName === part.toUpperCase();
}

function descendants(el, out = []) {
  if (!el) return out;
  out.push(el);
  for (const child of el.children) descendants(child, out);
  return out;
}

function queryAll(root, selector) {
  const parts = String(selector).trim().split(/\s+/);
  let current = [root];
  for (const part of parts) {
    const next = [];
    for (const scope of current) {
      for (const el of descendants(scope)) {
        if (matchOne(el, part) && !next.includes(el)) next.push(el);
      }
    }
    current = next;
  }
  return current;
}

class El {
  constructor(document, tagName = 'div', id = '') {
    this.document = document;
    this.tagName = String(tagName).toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.dataset = {};
    this.attributes = new Map();
    this.listeners = new Map();
    this.textContent = '';
    this._value = '';
    this._innerHTML = '';
    this._className = '';
    this.classList = new ClassList(this);
    this.style = { setProperty() {}, removeProperty() {} };
    this.onclick = null;
    this.oninput = null;
    this.onchange = null;
    if (id) this.id = id;
  }
  set id(value) { this._id = value; if (value) this.document.register(this); }
  get id() { return this._id || ''; }
  set className(value) { this._className = value; this.classList = new ClassList(this, value); }
  get className() { return this._className; }
  set innerHTML(value) { this._innerHTML = value; this.children = []; }
  get innerHTML() { return this._innerHTML; }
  get value() {
    if (this.tagName === 'SELECT') {
      const chosen = this.children.find(c => c && c.selected);
      if (chosen) return chosen.value;
      return this.children.length ? this.children[0].value : '';
    }
    return this._value;
  }
  set value(v) { this._value = v; }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    if (child.id) this.document.register(child);
    return child;
  }
  replaceChildren(...nodes) {
    this.children = [];
    for (const node of nodes) { node.parentNode = this; this.children.push(node); }
  }
  setAttribute(name, value) { this.attributes.set(name, value); if (name === 'id') this.id = value; }
  getAttribute(name) { return this.attributes.get(name); }
  addEventListener(name, fn) {
    if (!this.listeners.has(name)) this.listeners.set(name, []);
    this.listeners.get(name).push(fn);
  }
  removeEventListener(name, fn) {
    if (!fn) { this.listeners.delete(name); return; }
    const list = this.listeners.get(name) || [];
    const at = list.indexOf(fn);
    if (at >= 0) list.splice(at, 1);
  }
  dispatch(name, event = {}) {
    for (const fn of [...(this.listeners.get(name) || [])]) fn(event);
  }
  focus() {}
  closest(selector) {
    let cur = this;
    while (cur) {
      if (queryAll(cur, selector).includes(cur)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelector(selector) { return queryAll(this, selector)[0] || null; }
  querySelectorAll(selector) { return queryAll(this, selector); }
}

class Doc {
  constructor(ids = []) {
    this.elements = new Map();
    this.body = new El(this, 'body', 'body');
    for (const id of ids) this.register(new El(this, 'div', id));
  }
  register(el) { if (el && el.id) this.elements.set(el.id, el); }
  getElementById(id) { return this.elements.get(id) || null; }
  createElement(tagName) { return new El(this, tagName); }
  addEventListener() {}
  removeEventListener() {}
  querySelector(selector) { return queryAll(this.body, selector)[0] || null; }
  querySelectorAll(selector) { return queryAll(this.body, selector); }
  execCommand() { return false; }
}

// The ids the panel markup carries. The panel is one page: the Main tab,
// the Mappings tab and the Network tab live together.
const PANEL_IDS = [
  'ctrl-groups', 'footer-dot', 'footer-status', 'btn-start', 'btn-stop', 'btn-restart',
  'btn-refresh', 'btn-close', 'iface-primary-ip', 'iface-primary-url', 'mode-proto',
  'mode-port', 'mode-cert', 'vu-fill', 'qr-perf', 'url-perf', 'qr-row', 'qr-placeholder',
  'open-perf', 'copy-primary', 'link-admin', 'conn-count', 'conn-pulse',
  'perf-status-card', 'perf-device', 'perf-fps', 'perf-rtt', 'perf-mediapipe',
  'btn-autostart', 'network-address', 'network-address-field', 'network-reason',
  'net-ip', 'net-why', 'net-actions', 'net-note', 'net-qr', 'net-rows', 'net-diag',
  'net-cert', 'net-cert-qr', 'net-cert-url', 'net-cert-fp', 'net-port',
  'map-search', 'map-list', 'map-empty', 'map-detail', 'map-detail-name',
  'map-detail-val', 'map-detail-spark', 'map-detail-targets', 'btn-bind', 'btn-trigger',
  'map-picker', 'map-picker-search', 'map-picker-list', 'map-picker-cancel',
  'map-conflict-banner', 'map-conflict-msg', 'map-conflict-replace', 'map-conflict-cancel',
  'map-clear-category', 'btn-clear', 'btn-project-import', 'btn-project-export',
  'btn-project-rollback', 'badge-mappings',
];

/** The whole panel, loaded the way index.html loads it. */
function loadPanel(options = {}) {
  const document = new Doc(PANEL_IDS);
  const spark = document.getElementById('map-detail-spark');
  spark.setAttribute('d', 'M0,10');
  const sent = [];
  const timers = [];
  const context = {
    console,
    document,
    navigator: { clipboard: null },
    localStorage: { getItem: () => null, setItem() {} },
    liveControls: new Map(),
    currentMappings: {},
    allTargetsRaw: [],
    selectedControl: null,
    setInterval: () => 1,
    addEventListener: () => {},
    removeEventListener: () => {},
    // Timers are recorded, never fired: the panel's decay timers must not
    // run away inside a test.
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    QRCode: function QRCode() {},
    sendWS: (cmd, args, cb) => { sent.push({ cmd, args, cb }); if (options.answer) options.answer(cmd, args, cb); },
  };
  vm.createContext(context);
  // In a browser `window` IS the global object. The panel relies on that
  // (a bare `selectedControl` and `window.selectedControl` are one thing).
  vm.runInContext('globalThis.window = globalThis;', context);
  context.window.document = document;
  context.window.navigator = context.navigator;
  context.window.localStorage = context.localStorage;
  context.window.liveControls = context.liveControls;
  context.window.currentMappings = context.currentMappings;
  context.window.allTargetsRaw = context.allTargetsRaw;
  context.window.selectedControl = context.selectedControl;
  context.window.sendWS = context.sendWS;

  vm.runInContext(read('shared', 'audio-descriptor-catalog.js'), context, { filename: 'audio-descriptor-catalog.js' });
  vm.runInContext(read('panel', 'network-address.js'), context, { filename: 'network-address.js' });
  vm.runInContext(read('panel', 'network-tab.js'), context, { filename: 'network-tab.js' });
  vm.runInContext(read('panel', 'mappings.js'), context, { filename: 'mappings.js' });
  vm.runInContext(read('panel', 'app.js'), context, { filename: 'app.js' });

  return { context, document, sent, timers };
}

/** Every row of the mappings list, as the user reads them. */
function mappingRows(document) {
  const list = document.getElementById('map-list');
  const rows = [];
  for (const group of list.children) {
    const items = group.children.find(child => child.classList.contains('map-group-items'));
    if (!items) continue;
    for (const item of items.children) {
      const name = item.querySelector('.name');
      rows.push({ item, label: name ? name.textContent : '' });
    }
  }
  return rows;
}

// ── F1 ─────────────────────────────────────────────────────────
test('F1 the mapping detail draws the live curve of the selected control', () => {
  const { context, document } = loadPanel();

  context.buildCtrlGroups();
  context.switchTab('mappings');
  context.selectedControl = 'pad-1';
  context.window.selectedControl = 'pad-1';

  // A phone streams pad-1: three different values, as they arrive.
  for (const value of [0.2, 0.5, 0.8]) {
    context.processClientSensors({
      latest: { sensors: {}, controls: [{ name: 'pad-1', value }] },
    });
  }

  const path = document.getElementById('map-detail-spark');
  const drawn = path.getAttribute('d');
  assert.equal(document.getElementById('map-detail-val').textContent, '0.800',
    'the live value reaches the detail panel');
  assert.match(drawn, /L/, `the sparkline must draw the curve, not stay at "${drawn}"`);
});

// ── F2 ─────────────────────────────────────────────────────────
test('F2 a group counts the controls that are active, not the values that arrive', () => {
  const { context, document } = loadPanel();

  context.buildCtrlGroups();
  const pads = document.getElementById('ctrl-groups').children
    .find(group => group.dataset.group === 'PADS');
  const badge = pads.querySelector('.ctrl-group-active');

  // One pad, streaming the way a phone streams it: many values, one control.
  for (let i = 1; i <= 12; i += 1) {
    context.processClientSensors({
      latest: { sensors: {}, controls: [{ name: 'pad-1', value: i / 20 }] },
    });
  }

  assert.equal(badge.textContent, '1/12',
    'one active pad out of twelve must read 1/12, not the number of values received');
});

// ── F3 ─────────────────────────────────────────────────────────
test('F3 the mappings search finds a control by the name the list shows', () => {
  const { context, document } = loadPanel();

  context.buildCtrlGroups();
  context.window.renderMappingsTab();

  const shown = mappingRows(document).find(row => row.label === 'Pad 1');
  assert.ok(shown, 'the list shows the control as "Pad 1"');

  // The user types the name they read in the list.
  document.getElementById('map-search').value = 'Pad 1';
  context.window.renderMappingsTab();

  const rows = mappingRows(document);
  assert.ok(rows.some(row => row.label === 'Pad 1'),
    'the control the user typed must still be there');
});

// ── F5 ─────────────────────────────────────────────────────────
test('F5 the panel does not drop a target the phone added while the panel was open', () => {
  const { context, document } = loadPanel();

  const targetA = {
    type: 'device_param', trackIndex: 0, deviceIndex: 1, paramIndex: 2,
    label: 'Track 1 > Device > Volume', curve: 'linear',
    inMin: 0, inMax: 1, outMin: 0, outMax: 1, mode: 'continuous',
  };
  const targetB = {
    type: 'device_param', trackIndex: 0, deviceIndex: 1, paramIndex: 7,
    label: 'Track 1 > Device > Pan', curve: 'linear',
    inMin: 0, inMax: 1, outMin: 0, outMax: 1, mode: 'continuous',
  };

  // What the machine holds, and what the panel has read of it.
  const machine = { 'pad-1': [targetA] };
  context.sendWS = (cmd, args, cb) => {
    if (cmd === 'getMappings') {
      cb({ ok: true, result: { mappings: JSON.parse(JSON.stringify(machine)), total: 1 } });
      return;
    }
    if (cmd === 'setMapping') {
      machine[args.control] = args.targets;
      cb({ ok: true, result: {} });
      return;
    }
    cb({ ok: true, result: {} });
  };

  // The panel opens and reads the mappings.
  context.fetchMappings();
  context.switchTab('mappings');
  context.selectedControl = 'pad-1';
  context.window.selectedControl = 'pad-1';
  context.window.renderMappingsTab();

  // The phone adds a second target to the same control, on the machine, and
  // the server tells the open panels.
  machine['pad-1'].push(JSON.parse(JSON.stringify(targetB)));
  assert.equal(machine['pad-1'].length, 2, 'the phone bound a second target');
  context.handlePanelPush({ type: 'mappings_changed' });
  assert.equal(document.getElementById('map-detail-targets').children.length, 2,
    'the panel shows the target the phone added');

  // The user moves one knob of the first target in the panel.
  const chip = document.getElementById('map-detail-targets').children[0];
  const knob = chip.querySelector('.target-in-min');
  assert.ok(knob, 'the chip carries the lowest-value knob');
  knob.value = '50';
  knob.dispatch('input');

  assert.equal(machine['pad-1'].length, 2,
    'the target the phone added must survive the edit made in the panel');
});

test('a burst of phone changes is read once at first and once more at the end', () => {
  const { context, sent, timers } = loadPanel();
  const reads = () => sent.filter(item => item.cmd === 'getMappings').length;
  const before = reads();
  for (let i = 0; i < 20; i += 1) context.handlePanelPush({ type: 'mappings_changed' });
  assert.equal(reads() - before, 1, 'the first notice is read at once');
  const pending = timers.filter(timer => timer.ms > 0 && timer.ms <= 150);
  assert.equal(pending.length, 1, 'the rest of the burst waits on one timer');
  pending[0].fn();
  assert.equal(reads() - before, 2, 'and is read once when it fires');
});
