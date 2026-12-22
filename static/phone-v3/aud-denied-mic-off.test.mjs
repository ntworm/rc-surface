// Regression: after the browser refused the microphone (permission denied, or no input) the AUD page
// kept the dead AudioProcessor. The 50 ms watchdog took it for a capture that had stalled: the timeline
// flipped from AUDIO OFF back to WAITING FOR SIGNAL with the toggle off, and sensor.audio.* loss frames
// were published at 20 Hz for ever. A refused or failed start now leaves AUD off, and the next tap asks
// the browser again with a fresh processor.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';


function loadAudioAndApp(configure) {
  const apFile = path.join(import.meta.dirname, 'audio-processor.js');
  const apSource = fs.readFileSync(apFile, 'utf8');
  const descriptorsFile = path.join(import.meta.dirname, 'audio-descriptors.js');
  const descriptorsSource = fs.readFileSync(descriptorsFile, 'utf8');
  const controlsFile = path.join(import.meta.dirname, 'audio-analysis-controls.js');
  const controlsSource = fs.readFileSync(controlsFile, 'utf8');

  const smoothFile = path.join(import.meta.dirname, 'audio-smoothing.js');
  const smoothSource = fs.readFileSync(smoothFile, 'utf8');

  const appFile = path.join(import.meta.dirname, 'app.js');
  const appSource = fs.readFileSync(appFile, 'utf8');

  const mockElements = {};
  const getMockElement = (id) => {
    if (!mockElements[id]) {
      mockElements[id] = {
        textContent: '',
        style: { width: '0%' },
        checked: false,
        addEventListener: function (evt, cb) {
          this[`on${evt}`] = cb;
        },
        classList: {
          add: () => {},
          remove: () => {},
          toggle: () => {},
        },
      };
    }
    return mockElements[id];
  };

  const windowListeners = new Map();
  const intervals = [];
  const windowContext = {
    window: null,
    globalThis: {},
    document: {
      body: { dataset: {} },
      getElementById: getMockElement,
      querySelector: getMockElement,
      querySelectorAll: () => [getMockElement('pad-1')],
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    navigator: {
      vibrate: () => {},
      mediaDevices: {
        getUserMedia: async () => ({
          getTracks: () => [{ stop: () => {} }],
        }),
      },
    },
    AudioContext: class {
      constructor() {
        this.state = 'suspended';
        this.sampleRate = 44100;
      }
      createMediaStreamSource() {
        return { connect: () => {}, disconnect: () => {} };
      }
      createAnalyser() {
        return {
          fftSize: 2048,
          frequencyBinCount: 256,
          smoothingTimeConstant: 0.8,
          connect: () => {},
          disconnect: () => {},
          // Constant 0.1 signal so RMS comes back as 0.1 — nonzero
          // so the bar moves on the very first frame.
          getFloatTimeDomainData: (buf) => {
            buf.fill(0.1);
          },
          getFloatFrequencyData: (buf) => buf.fill(-60),
        };
      }
      resume() {
        this.state = 'running';
        return Promise.resolve();
      }
      close() {
        return Promise.resolve();
      }
    },
    performance: { now: () => Date.now() },
    isSecureContext: true,
    location: {
      protocol: 'https:',
      host: 'localhost:8080',
    },
    requestAnimationFrame: (cb) => setTimeout(cb, 10),
    cancelAnimationFrame: (id) => clearTimeout(id),
    localStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
    WebSocket: class {
      constructor() {
        this.readyState = 0;
      }
      send() {}
      close() {}
    },
    addEventListener: (event, listener) => {
      const listeners = windowListeners.get(event) || [];
      listeners.push(listener);
      windowListeners.set(event, listeners);
    },
    setInterval: (callback, delay) => { intervals.push({ callback, delay }); return intervals.length; },
    clearInterval: () => {},
    setTimeout: (cb, delay) => {
      cb();
    },
    dispatchEvent: () => {},
    __triggerWindowEvent: (event) => {
      for (const listener of windowListeners.get(event) || []) listener();
    },
    __intervals: intervals,
  };
  windowContext.window = windowContext;
  windowContext.globalThis = windowContext;
  windowContext.RCSurface = {
    initSession(options = {}) { windowContext.__sessionOptions = options; },
    setupWakeLock() {},
    getMappingModeActive: () => false,
    getTelemetryThrottleUntil: () => 0,
    _setStatus() {},
    _connect() {},
  };
  windowContext.isPhoneMappingModeActive = () => false;
  windowContext.setPhoneMappingModeActive = () => {};
  windowContext.throttlePhoneTelemetry = () => {};
  windowContext.getPhoneClientId = () => null;
  windowContext.sendPhoneCommand = () => false;
  windowContext.phoneWs = null;
  windowContext.__audioTimelineEvents = [];
  windowContext.AudioSignalTimeline = class {
    constructor() {
      windowContext.__audioTimelineEvents.push({ type: 'construct' });
    }
    setState(state) {
      windowContext.__audioTimelineEvents.push({ type: 'state', state });
    }
    push(sample) {
      windowContext.__audioTimelineEvents.push({ type: 'push', sample });
    }
    pushMidiEvent(event) {
      windowContext.__audioTimelineEvents.push({ type: 'midi', event });
    }
    setMode(mode) {
      windowContext.__audioTimelineEvents.push({ type: 'mode', mode });
    }
    resetDiagnostics() {
      windowContext.__audioTimelineEvents.push({ type: 'reset' });
    }
    destroy() {}
  };

  vm.runInNewContext(controlsSource, windowContext, { filename: controlsFile });
 vm.runInNewContext(descriptorsSource, windowContext, { filename: descriptorsFile });
  vm.runInNewContext(fs.readFileSync(path.join(import.meta.dirname, 'audio-spectral-descriptors.js'), 'utf8'), windowContext);
  vm.runInNewContext(apSource, windowContext, { filename: apFile });

  const OriginalAP = windowContext.AudioProcessor;
  windowContext.AudioProcessor = class extends OriginalAP {
    constructor() {
      super();
      windowContext.__audioProcessorInstance = this;
    }
  };

  // audio-smoothing.js must load before app.js so window.AudioSmoothing
  // is defined when setupAudioUI calls its adaptive smoother.
  vm.runInNewContext(smoothSource, windowContext, { filename: smoothFile });
  vm.runInNewContext(fs.readFileSync(path.join(import.meta.dirname, '../shared/audio-descriptor-catalog.js'), 'utf8'), windowContext);
  // The phone modules a test needs (the control stream, for one) must exist
  // before app.js reads them.
  configure?.(windowContext);
  vm.runInNewContext(appSource, windowContext, { filename: appFile });

  return { windowContext, mockElements };
}

test('a refused microphone leaves AUD off: no WAITING FOR SIGNAL, no endless loss frames', async () => {
  const realError = console.error;
  console.error = () => {};
  try {
    const { windowContext, mockElements } = loadAudioAndApp((context) => {
      context.navigator.mediaDevices.getUserMedia = async () => {
        const error = new Error('Permission denied');
        error.name = 'NotAllowedError';
        throw error;
      };
    });
    const chk = mockElements['chk-audio-enable'];
    chk.checked = true;
    await chk.onchange();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(chk.checked, false, 'setup: the refused capture turned the toggle off');
    const states = () => windowContext.__audioTimelineEvents.filter((event) => event.type === 'state').map((event) => event.state);
    assert.equal(states().at(-1), 'off', 'setup: the failure path set the timeline to AUDIO OFF');

    const watchdog = windowContext.__intervals.find((entry) => entry.delay === 50);
    assert.ok(watchdog, 'setup: the audio watchdog is installed');
    // Let the 180 ms signal timeout elapse, then let the release (150 ms hold + 1200 ms) finish.
    await new Promise((resolve) => setTimeout(resolve, 250));
    watchdog.callback();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    watchdog.callback();

    const emitted = [];
    const real = windowContext.onControl;
    windowContext.onControl = (ctrl, opts) => { emitted.push(ctrl.name); real(ctrl, opts); };
    for (let tick = 0; tick < 20; tick += 1) watchdog.callback(); // one more second of watchdog ticks

    assert.equal(states().at(-1), 'off',
      `the timeline of a refused capture must stay AUDIO OFF, got "${states().at(-1)}" (and ${emitted.length} control frames in 20 idle watchdog ticks)`);
    assert.equal(emitted.length, 0,
      `a refused capture must not keep publishing: ${emitted.length} control frames in 20 watchdog ticks`);
  } finally {
    console.error = realError;
  }
});

test('after a refusal a second tap asks the browser for the microphone again', async () => {
  const realError = console.error;
  console.error = () => {};
  try {
    let asked = 0;
    const { mockElements } = loadAudioAndApp((context) => {
      context.navigator.mediaDevices.getUserMedia = async () => {
        asked += 1;
        const error = new Error('Permission denied');
        error.name = 'NotAllowedError';
        throw error;
      };
    });
    const chk = mockElements['chk-audio-enable'];
    chk.checked = true;
    await chk.onchange();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(asked, 1, 'setup: the first tap asked once');
    chk.checked = true;
    await chk.onchange();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(asked, 2, 'the second tap asked again');
    assert.equal(chk.checked, false, 'and the second refusal turned the toggle off again');
  } finally {
    console.error = realError;
  }
});
