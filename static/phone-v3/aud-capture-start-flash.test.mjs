// Regression: when the microphone capture started, and after every descriptor reset
// (stall watchdog, page back from background, input change), transient, kick and snare
// read about 1.0 on steady room noise with no attack in it, because the first frame was
// measured against an empty energy reference. A control mapped from sensor.audio.kick,
// snare or transient to Trigger Note or Jump to Cue (default threshold 0.5) then fired by
// itself when AUD was switched on in a quiet room. The first frame is now the reference.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function load(rate = 48000) {
  const context = vm.createContext({});
  for (const file of ['audio-descriptors.js', 'audio-spectral-descriptors.js', 'audio-descriptor-stream.js']) {
    vm.runInContext(fs.readFileSync(new URL(file, import.meta.url), 'utf8'), context);
  }
  return context.AudioDescriptorStream.create(rate);
}

// Steady, stationary room noise around -50 dBFS: a real microphone never delivers digital zeros.
function roomNoise(seedStart) {
  let seed = seedStart;
  return () => Float32Array.from({ length: 128 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 4294967296 * 2 - 1) * 0.005;
  });
}

const TRIGGER_THRESHOLD = 0.5; // src/live/mappings.ts: target.threshold ?? 0.5
// On this same noise, once settled, transient peaks at 0.20 and snare at 0.25 (kick is noisier
// in steady state, so it is left out of the assertion although it also starts at 0.999).
const SETTLED_QUIET = ['transient', 'snare'];

function peakOverFirstFrames(stream, next, startSample, frames = 6) {
  const peak = { transient: 0, kick: 0, snare: 0 };
  let sample = startSample;
  let seen = 0;
  while (seen < frames) {
    sample += 128;
    stream.push(next(), sample / 48, (values) => {
      seen += 1;
      for (const name of Object.keys(peak)) peak[name] = Math.max(peak[name], values[name]);
    });
  }
  return { peak, sample };
}

test('steady room noise at capture start does not cross the Trigger Note threshold', () => {
  const stream = load();
  const { peak } = peakOverFirstFrames(stream, roomNoise(7), 0);
  for (const name of SETTLED_QUIET) {
    assert.ok(peak[name] < TRIGGER_THRESHOLD,
      `capture start: sensor.audio.${name} peaked at ${peak[name].toFixed(3)} on steady noise with no attack`);
  }
});

test('steady room noise after a descriptor reset (watchdog / page resume) does not cross the threshold', () => {
  const stream = load();
  const next = roomNoise(11);
  // One second of the same noise first: the detectors have settled.
  let sample = 0;
  for (let block = 0; block < 375; block += 1) { sample += 128; stream.push(next(), sample / 48); }
  stream.reset(); // AudioProcessor.resetDescriptors() -> worklet 'reset'
  const { peak } = peakOverFirstFrames(stream, next, sample);
  for (const name of SETTLED_QUIET) {
    assert.ok(peak[name] < TRIGGER_THRESHOLD,
      `after reset: sensor.audio.${name} peaked at ${peak[name].toFixed(3)} on the same steady noise`);
  }
});
