// Shared by the host tests that drive the phone page: the real phone controls (control-config.js, mode-engine.js, xy-engine.js,
// controls.js) with eight toggles and twelve pads, wired to the real modulator sender of app.js
// (isImmediateModulatorState + sendImmediateModulatorState, cut out of app.js by their markers) and to the
// real header SYNC/FREE key (modules/sync.js).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const phoneDir = path.join(import.meta.dirname, '../static/phone-v3');

function makeElement(dataset = {}) {
  const listeners = {};
  const classes = new Set();
  return {
    dataset, listeners,
    style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
    classList: {
      add(...names) { names.forEach((name) => classes.add(name)); },
      remove(...names) { names.forEach((name) => classes.delete(name)); },
      toggle(name, force) { const on = typeof force === 'boolean' ? force : !classes.has(name); if (on) classes.add(name); else classes.delete(name); return on; },
      contains: (name) => classes.has(name),
    },
    addEventListener(type, cb) { listeners[type] = cb; },
    removeEventListener() {},
    setPointerCapture() {}, setAttribute() {},
    querySelector: () => null,
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 100, height: 100 }),
    clientHeight: 100,
  };
}

export function loadPhone() {
  const toggles = Array.from({ length: 8 }, (_, i) => makeElement({ name: `toggle-${i + 1}` }));
  const pads = Array.from({ length: 12 }, (_, i) => makeElement({ name: `pad-${i + 1}` }));
  const wire = [];
  let now = 0;
  let rafCallbacks = [];
  const storage = new Map();
  const windowListeners = new Map();
  // The header SYNC/FREE key: modules/sync.js wires its click handler to this element.
  const syncButton = makeElement();
  const context = {
    document: {
      body: { dataset: {} },
      getElementById: (id) => (id === 'btn-sync-mode' ? syncButton : null),
      querySelector: () => null,
      querySelectorAll: (selector) => (selector === '.toggle' ? toggles : selector === '.pad' ? pads : []),
      addEventListener() {},
    },
    navigator: { vibrate() {} },
    performance: { now: () => now },
    Date: { now: () => 100000 + now },
    requestAnimationFrame(cb) { rafCallbacks.push(cb); return rafCallbacks.length; },
    cancelAnimationFrame() {},
    addEventListener(type, cb) { if (!windowListeners.has(type)) windowListeners.set(type, []); windowListeners.get(type).push(cb); },
    dispatchEvent(event) { for (const cb of windowListeners.get(event.type) || []) cb(event); return true; },
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    setTimeout() {}, clearTimeout() {}, setInterval() {},
    localStorage: { getItem: (key) => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
    WebSocket: { OPEN: 1 },
    // An open, handshaken session: what the page sends is collected as parsed wire messages.
    phoneWs: { readyState: 1, send(data) { wire.push(JSON.parse(data)); } },
    getPhoneClientId: () => 'phone-1',
    onControl() {},
  };
  context.window = context;
  const app = fs.readFileSync(path.join(phoneDir, 'app.js'), 'utf8');
  const start = app.indexOf('  function isImmediateModulatorState(');
  const end = app.indexOf('  // ---- Client name editor', start);
  if (start < 0 || end < 0) throw new Error('app.js markers of the modulator sender moved');
  vm.runInNewContext(`${app.slice(start, end)}\nwindow.onModulatorState = (modulator) => { sendImmediateModulatorState(modulator); };`,
    context, { filename: 'app.js (modulator sender)' });
  // The real applyRemoteControlValues of app.js (what the hello's `values` and control_sync go through),
  // with the two closure variables it reads.
  const remoteStart = app.indexOf('  function applyRemoteControlValues(');
  const remoteEnd = app.indexOf('  // Snapshot throttle state', remoteStart);
  if (remoteStart < 0 || remoteEnd < 0) throw new Error('app.js markers of applyRemoteControlValues moved');
  vm.runInNewContext(`(function () { let applyingRemoteControls = false; const controlStream = null;\n${app.slice(remoteStart, remoteEnd)}\n})();`,
    context, { filename: 'app.js (applyRemoteControlValues)' });
  for (const file of ['modules/sync.js', 'control-config.js', 'mode-engine.js', 'xy-engine.js', 'controls.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(phoneDir, file), 'utf8'), context, { filename: file });
  }
  return {
    context, toggles, pads, wire, syncButton,
    emit(type, detail = {}) { context.dispatchEvent({ type, detail }); },
    modulatorMessages: () => wire.filter((message) => message.type === 'modulator').map((message) => message.modulator),
    tick(at) { now = at; const callbacks = rafCallbacks; rafCallbacks = []; callbacks.forEach((cb) => cb()); },
  };
}

export const pointer = (pointerId = 1, clientY = 100) => ({ pointerId, clientX: 50, clientY, button: 0, preventDefault() {} });
