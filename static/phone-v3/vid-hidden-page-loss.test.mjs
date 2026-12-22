// Regression: when the page was hidden (phone locked, app switched, incoming call) while VID tracked a
// hand, the phone never reported the vision signal as lost. The browser stops delivering camera frames
// to a hidden page, so no frame ever said "no hand": the host kept the last hand reading, and a
// vision-held Trigger Note stayed held, for as long as the phone stayed locked.
// Hiding the page now reports the hand as gone once, the same loss set as the hand leaving the frame,
// so each target's Safe loss policy applies. Tracking resumes when the page is visible again.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

function makeHand(folded = []) {
  const down = new Set(folded);
  const lms = new Array(21);
  const put = (i, x, y) => { lms[i] = { x, y, z: 0.0 }; };

  put(0, 0.4, 0.8);        // wrist
  put(1, 0.355, 0.715);    // thumb CMC
  put(2, 0.315, 0.640);    // thumb MCP — the reference the thumb is measured from

  // The thumb is measured by OPPOSITION — tip to the pinky knuckle — because
  // that is the axis it actually moves on. So the fixture has to place it at
  // anatomical proportions on that axis, not merely somewhere plausible:
  // an abducted thumb sits a little further from the far knuckle than the
  // palm is long, and a tucked one about half that.
  //   palmSize here is 0.400 (wrist to middle MCP), pinky MCP at (0.500, 0.400)
  if (down.has('thumb')) {
    put(3, 0.372, 0.560);
    put(4, 0.340, 0.470);  // 0.175 from the pinky knuckle -> ratio 0.44
  } else {
    put(3, 0.205, 0.520);
    put(4, 0.060, 0.550);  // 0.465 from the pinky knuckle -> ratio 1.16
  }

  // The four fingers, knuckles across the same line so palmSize stays 0.4.
  const columns = [
    { name: 'index',  base: 5,  x: 0.300 },
    { name: 'middle', base: 9,  x: 0.400 },
    { name: 'ring',   base: 13, x: 0.467 },
    { name: 'pinky',  base: 17, x: 0.500 },
  ];
  for (const { name, base, x } of columns) {
    put(base, x, 0.40);
    if (down.has(name)) {
      // Curled: the tip arcs over and comes back beside its own knuckle.
      put(base + 1, x + 0.010, 0.310);
      put(base + 2, x + 0.055, 0.290);
      put(base + 3, x + 0.070, 0.360);   // ~0.08 from the MCP
    } else {
      put(base + 1, x, 0.283);
      put(base + 2, x, 0.166);
      put(base + 3, x, 0.050);           // 0.35 from the MCP
    }
  }
  return lms;
}

function makeOpenHand() {
  return makeHand();
}


function loadVisionAndApp({ gestureSlots = false, savedVision = null } = {}) {
  const vpFile = path.join(import.meta.dirname, 'vision-processor.js');
  const vpSource = fs.readFileSync(vpFile, 'utf8');

  const appFile = path.join(import.meta.dirname, 'app.js');
  const appSource = fs.readFileSync(appFile, 'utf8');

  // Stubs for MediaPipe Hands and Camera
  class HandsMock {
    constructor(config) {
      HandsMock.instance = this;
      this.config = config;
    }
    setOptions() {}
    onResults(cb) {
      this.resultsCallback = cb;
    }
    close() {}
  }

  class CameraMock {
    constructor(video, config) {
      CameraMock.instance = this;
      // Keep the options so tests can drive the frame loop by hand; the real
      // camera_utils Camera invokes config.onFrame() per presented frame.
      this.config = config;
    }
    start() {
      CameraMock.startCalls = (CameraMock.startCalls || 0) + 1;
      if (CameraMock.failNext) {
        const error = CameraMock.failNext;
        CameraMock.failNext = null;
        return Promise.reject(error);
      }
      return Promise.resolve();
    }
    stop() {}
  }

  const mockElements = {};
  let cloneSequence = 0;
  const getMockElement = (id) => {
    if (!mockElements[id]) {
      const el = {
        textContent: '',
        checked: false,
        className: '',
        style: {},
        addEventListener: function(evt, cb) {
          this[`on${evt}`] = cb;
        },
        getContext: () => ({
          save: () => {},
          restore: () => {},
          clearRect: () => {},
          drawImage: () => {},
          beginPath: () => {},
          arc: () => {},
          moveTo: () => {},
          lineTo: () => {},
          stroke: () => {},
          fill: () => {},
        }),
      };
      el.classList = {
        add: (c) => { el.className = c; },
        remove: (c) => { el.className = ''; },
        toggle: () => {},
        contains: () => false,
      };
      if (gestureSlots) {
        const classes = new Set();
        el.classList = {
          add: (...names) => { names.forEach(name => classes.add(name)); el.className = [...classes].join(' '); },
          remove: (...names) => { names.forEach(name => classes.delete(name)); el.className = [...classes].join(' '); },
          toggle: (name, enabled) => enabled ? el.classList.add(name) : el.classList.remove(name),
          contains: name => classes.has(name),
        };
        el.dataset = {};
        el.setAttribute = (name, value) => { el[name] = value; };
        el.querySelector = selector => getMockElement(`${id} ${selector}`);
        el.children = [];
        el.appendChild = child => {
          child.remove?.(); el.children.push(child); child.parentNode = el;
        };
        el.remove = () => {
          if (el.parentNode) el.parentNode.children = el.parentNode.children.filter(child => child !== el);
          el.parentNode = null;
        };
        el.cloneNode = () => {
          const clone = getMockElement(`${id} clone-${++cloneSequence}`);
          clone.dataset = {...el.dataset};
          return clone;
        };
        const slot = id.match(/^\[data-gesture-slot="(\d+)"\]$/);
        if (slot) el.dataset.gestureSlot = slot[1];
      }
      mockElements[id] = el;
    }
    return mockElements[id];
  };

  const windowContext = {
    __listeners: {},
    window: null,
    globalThis: {},
    document: {
      body: { dataset: {}, classList: { contains: () => false } },
      getElementById: getMockElement,
      querySelector: getMockElement,
      querySelectorAll: selector => gestureSlots && selector === '[data-gesture-slot]'
        ? [1, 2, 3].map(id => getMockElement(`[data-gesture-slot="${id}"]`)) : [getMockElement('pad-1')],
      hidden: false,
      visibilityState: 'visible',
      addEventListener: (type, cb) => { (windowContext.__listeners[type] ||= []).push(cb); },
      removeEventListener: (type, cb) => {
        windowContext.__listeners[type] = (windowContext.__listeners[type] || []).filter((entry) => entry !== cb);
      },
      createElement: (tag) => {
        return {
          onload: null,
          onerror: null,
          set src(val) {
            setTimeout(() => {
              windowContext.Hands = HandsMock;
              windowContext.Camera = CameraMock;
              if (this.onload) this.onload();
            }, 5);
          }
        };
      },
      head: {
        appendChild: () => {}
      }
    },
    navigator: {
      vibrate: () => {},
    },
    currentTime: Date.now(),
    scheduledTimeouts: [],
    Date: {
      now: () => windowContext.currentTime
    },
    performance: { now: () => windowContext.currentTime },
    isSecureContext: true,
    location: {
      protocol: 'https:',
      host: 'localhost:8080',
    },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    localStorage: {
      getItem: key => key === 'ableton-rc:vision_safety' && savedVision ? JSON.stringify(savedVision) : null,
      setItem: (key, value) => { if (key === 'ableton-rc:vision_safety') windowContext.savedVision = JSON.parse(value); },
      removeItem: () => {},
    },
    WebSocket: class {
      constructor() { this.readyState = 0; }
      send() {}
      close() {}
    },
    addEventListener: () => {},
    setInterval: (cb, delay) => {
      if (delay === 33) {
        windowContext.lastIntervalCallback = cb;
      }
    },
    setTimeout: (cb, delay) => {
      if (!gestureSlots) { cb(); return; }
      windowContext.scheduledTimeouts.push({ cb, delay, active: true });
      return windowContext.scheduledTimeouts.length;
    },
    clearTimeout: id => { if (windowContext.scheduledTimeouts[id - 1]) windowContext.scheduledTimeouts[id - 1].active = false; },
    dispatchEvent: () => {},
    Event: class Event { constructor(type) { this.type = type; } },
    Hands: null,
    Camera: null,
  };
  windowContext.window = windowContext;
  windowContext.globalThis = windowContext;

  // Provide window.RCSurface stub so app.js can call initSession() without crashing.
  windowContext.RCSurface = {
    initSession: (opts = {}) => {},
    getMappingModeActive: () => false,
    getTelemetryThrottleUntil: () => 0,
    _setStatus: () => {},
    _connect: () => {},
  };
  windowContext.isPhoneMappingModeActive = () => false;
  windowContext.setPhoneMappingModeActive = () => {};
  windowContext.throttlePhoneTelemetry = () => {};
  windowContext.getPhoneClientId = () => null;
  windowContext.sendPhoneCommand = () => false;

  const visionStateFile = path.join(import.meta.dirname, 'vision-control-state.js');
  vm.runInNewContext(fs.readFileSync(visionStateFile, 'utf8'), windowContext, { filename: visionStateFile });
  vm.runInNewContext(fs.readFileSync(path.join(import.meta.dirname, 'safe-input-layer.js'), 'utf8'), windowContext);
  vm.runInNewContext(fs.readFileSync(path.join(import.meta.dirname, 'modules/settings.js'), 'utf8'), windowContext);
  vm.runInNewContext(vpSource, windowContext, { filename: vpFile });
  vm.runInNewContext(fs.readFileSync(path.join(import.meta.dirname, '../shared/audio-descriptor-catalog.js'), 'utf8'), windowContext);
  vm.runInNewContext(appSource, windowContext, { filename: appFile });
  return { windowContext, mockElements, HandsMock, CameraMock };
}

test('hiding the page while a hand is tracked reports the vision signal as lost', async () => {
  const { windowContext, mockElements, HandsMock } = loadVisionAndApp();
  const chk = mockElements['chk-vision-enable'];
  chk.checked = true;
  await chk.onchange();
  for (let i = 0; i < 20 && !HandsMock.instance; i += 1) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(HandsMock.instance, 'setup: hand tracking started');

  HandsMock.instance.resultsCallback({
    image: {}, multiHandLandmarks: [makeOpenHand()], multiHandedness: [{ label: 'Right' }],
  });
  assert.equal(windowContext.currentControlStates['sensor.vision.active'], 1, 'setup: the hand is tracked');
  assert.notEqual(windowContext.currentControlLost['sensor.vision.active'], true, 'setup: not lost yet');
  assert.ok(windowContext.__listeners.visibilitychange?.length > 0, 'setup: the page listens for visibility');

  const seen = [];
  const real = windowContext.onControl;
  windowContext.onControl = (ctrl, opts) => { seen.push(ctrl); if (real) real(ctrl, opts); };

  // The phone is locked: the browser hides the page and stops delivering camera frames.
  windowContext.document.hidden = true;
  windowContext.document.visibilityState = 'hidden';
  for (const cb of windowContext.__listeners.visibilitychange) cb({ type: 'visibilitychange' });
  assert.equal(windowContext.currentVisionProcessor.visionStatus.stage, 'paused-hidden',
    'setup: the real processor paused for the hidden page');
  // Two seconds pass with the page hidden; the phone's 33 ms cadence still gets a turn.
  windowContext.currentTime += 2000;
  windowContext.lastIntervalCallback?.();

  const lost = seen.filter((ctrl) => ctrl.lost === true).map((ctrl) => ctrl.name);
  assert.ok(lost.includes('sensor.vision.active') && lost.includes('sensor.vision.x'),
    `hidden page with a tracked hand must flag vision as lost; lost frames emitted: [${lost.join(', ')}]`);
});
