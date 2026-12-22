// Regression: a finished SNS calibration (neutral orientation) was thrown away every time the page was
// hidden (phone locked, app switched, incoming call). On return the orientation controls were sent
// uncalibrated, so a mapped LUNA parameter jumped by the whole calibrated offset.
// docs/USER-GUIDE.md (CALIBRATE): each page keeps its state for the browser session; only a reload,
// RESET or rotating the screen drop the SNS reference. Hiding the page cancels a calibration that is
// still collecting (modules/calibration.js) and keeps a finished one.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

function loadApp() {
  const here = import.meta.dirname;
  const read = (file) => fs.readFileSync(path.join(here, file), 'utf8');
  const elements = {};
  const element = (id) => {
    if (!elements[id]) {
      elements[id] = {
        textContent: '', style: {}, dataset: {}, checked: false, hidden: false, title: '',
        addEventListener(type, cb) { this[`on${type}`] = cb; },
        setAttribute() {}, getAttribute: () => null, removeAttribute() {},
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      };
    }
    return elements[id];
  };
  const docListeners = {};
  const winListeners = {};
  let clock = 10_000;
  const ctx = {
    document: {
      hidden: false, visibilityState: 'visible',
      body: { dataset: { page: 'sensors' }, classList: { contains: () => false } },
      getElementById: element, querySelector: element, querySelectorAll: () => [],
      addEventListener: (type, cb) => { (docListeners[type] ||= []).push(cb); },
      removeEventListener() {},
    },
    navigator: { vibrate() {} },
    DeviceOrientationEvent: class {}, DeviceMotionEvent: class {},
    performance: { now: () => clock },
    Date: { now: () => clock },
    isSecureContext: true,
    location: { protocol: 'https:', host: 'localhost:8080' },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    WebSocket: class { constructor() { this.readyState = 0; } send() {} close() {} },
    addEventListener: (type, cb) => { (winListeners[type] ||= []).push(cb); },
    setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
    dispatchEvent() {},
    Event: class { constructor(type) { this.type = type; } },
    console,
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.RCSurface = { initSession() {}, setupWakeLock() {}, getMappingModeActive: () => false,
    getTelemetryThrottleUntil: () => 0, _setStatus() {}, _connect() {} };
  ctx.isPhoneMappingModeActive = () => false;
  ctx.setPhoneMappingModeActive = () => {};
  ctx.throttlePhoneTelemetry = () => {};
  ctx.getPhoneClientId = () => null;
  ctx.sendPhoneCommand = () => false;
  vm.createContext(ctx);
  for (const file of ['calibration.js', 'modules/calibration.js', 'sensor-capabilities.js',
    'sensor-permission-controller.js', '../shared/audio-descriptor-catalog.js', 'app.js']) {
    vm.runInContext(read(file), ctx, { filename: file });
  }
  return {
    ctx,
    advance(ms) { clock += ms; },
    orientation(reading) { for (const cb of winListeners.deviceorientation || []) cb({ absolute: false, ...reading }); },
    setHidden(hidden) {
      ctx.document.hidden = hidden;
      ctx.document.visibilityState = hidden ? 'hidden' : 'visible';
      for (const cb of docListeners.visibilitychange || []) cb({ type: 'visibilitychange' });
    },
    hasOrientationListener: () => (winListeners.deviceorientation || []).length > 0,
  };
}

test('a completed SNS calibration survives locking and unlocking the phone', () => {
  const env = loadApp();
  const state = env.ctx.__abletonRc.state;
  assert.ok(env.hasOrientationListener(), 'setup: the real app listens for deviceorientation');
  const posture = { alpha: 40, beta: 30, gamma: -20 };

  env.orientation(posture); // first fresh reading: the tracker becomes ready
  env.ctx.PageCalibration.start('sensors');
  for (let i = 0; i < 40; i += 1) { env.advance(40); env.orientation(posture); } // 1.6 s held still
  assert.equal(state.calibration.active, true, 'setup: the SNS calibration completed');
  const calibratedBeta = state.orient.beta;
  assert.ok(Math.abs(calibratedBeta) < 0.5, `setup: the playing posture reads neutral, got ${calibratedBeta}`);

  env.setHidden(true);   // the phone is locked
  env.advance(5000);
  env.setHidden(false);  // and unlocked, held in the same posture
  env.advance(40);
  env.orientation(posture);

  assert.equal(state.calibration.active, true, 'the SNS calibration must still be active after the page was hidden');
  assert.ok(Math.abs(state.orient.beta - calibratedBeta) < 0.5,
    `same posture must keep reading neutral: beta was ${calibratedBeta.toFixed(1)}, now ${state.orient.beta.toFixed(1)}`);
});
