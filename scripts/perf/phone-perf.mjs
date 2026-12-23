// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// What the phone page costs, tab by tab, on a phone-class CPU: main-thread
// time, frames, WebSocket traffic and the delay from the finger to the write
// in the host. Headless Chromium with the CPU slowed down (CDP), against the
// REAL server with the simulated Live of tests/e2e-phone/harness.mjs. No
// window opens and no packet reaches a Live that is open on the machine.
//
//   node --import tsx scripts/perf/phone-perf.mjs [--throttle 4] [--seconds 5]
//        [--only name,name] [--label text] [--json out.json]
//
// Numbers move with the load of the machine: compare two trees side by side,
// in the same minute, never against a number from another day.
/* global window, requestAnimationFrame, DeviceMotionEvent, DeviceOrientationEvent */
process.env.RC_SURFACE_PORT = process.env.RC_SURFACE_PORT || '16291';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { startHost, stopHost, openPhone, live, values } from '../../tests/e2e-phone/harness.mjs';
import { controlMappings } from '../../src/live/mappings.ts';
import { trackedClients } from '../../src/server/ws.ts';

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : fallback;
};
const THROTTLE = Number(arg('throttle', 4));
const SECONDS = Number(arg('seconds', 5));
const ONLY = arg('only', '') ? arg('only', '').split(',') : null;
const LABEL = arg('label', '');
const JSON_OUT = arg('json', '');
const MODEL = arg('model', 's25');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  const { chromium } = await import('@playwright/test');
  return chromium.launch({ headless: true, args: [
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run',
    '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required',
  ] });
}

// The simulated Live plays: the song position advances with the tempo.
let songTimer = null;
function play(on) {
  values.playing = on;
  clearInterval(songTimer);
  if (!on) return;
  let last = performance.now();
  songTimer = setInterval(() => {
    const now = performance.now();
    values.position += ((now - last) / 1000) * (values.tempo / 60);
    last = now;
  }, 10);
}

// Every control frame the server receives, with the clock of this process.
const serverFrames = [];
function watchServer() {
  for (const client of trackedClients.values()) {
    if (client.ws.__perfWatched) continue;
    client.ws.__perfWatched = true;
    client.ws.on('message', (data) => { if (String(data).startsWith('{"type":"control_frame"')) serverFrames.push(performance.now()); });
  }
}

// Every write the host receives, with the clock of this process.
const hostWrites = [];
function watchHost() {
  for (const track of live.song.tracks) {
    const volume = track.mixer.volume;
    const original = volume.setValue;
    volume.setValue = async (next) => { hostWrites.push({ at: performance.now(), track: track.index, value: next }); return original(next); };
  }
}

async function meter(page, cdp) {
  await cdp.send('Performance.enable');
  await cdp.send('Network.enable');
  const net = { sent: 0, sentBytes: 0, received: 0, receivedBytes: 0 };
  cdp.on('Network.webSocketFrameSent', (e) => { net.sent += 1; net.sentBytes += e.response.payloadData.length; });
  cdp.on('Network.webSocketFrameReceived', (e) => { net.received += 1; net.receivedBytes += e.response.payloadData.length; });
  await page.evaluate(() => {
    const probe = { frames: 0, gaps: [], last: 0, on: false };
    window.__perfProbe = probe;
    const tick = (t) => {
      if (probe.on) { probe.frames += 1; if (probe.last) probe.gaps.push(t - probe.last); probe.last = t; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const cpu = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  return {
    async run(seconds, during) {
      await page.evaluate(() => { const p = window.__perfProbe; p.frames = 0; p.gaps = []; p.last = 0; p.on = true; });
      const net0 = { ...net };
      const cpu0 = await cpu();
      const t0 = performance.now();
      if (during) await during(seconds * 1000); else await sleep(seconds * 1000);
      const elapsed = (performance.now() - t0) / 1000;
      const cpu1 = await cpu();
      const frames = await page.evaluate(() => { const p = window.__perfProbe; p.on = false; return { frames: p.frames, gaps: p.gaps }; });
      const gaps = frames.gaps.slice().sort((a, b) => a - b);
      const pct = (q) => (gaps.length ? gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * q))] : 0);
      const share = (key) => +(((cpu1[key] - cpu0[key]) / elapsed) * 100).toFixed(1);
      return {
        cpuPct: share('TaskDuration'), scriptPct: share('ScriptDuration'), layoutPct: share('LayoutDuration'), stylePct: share('RecalcStyleDuration'),
        layouts: Math.round((cpu1.LayoutCount - cpu0.LayoutCount) / elapsed), styles: Math.round((cpu1.RecalcStyleCount - cpu0.RecalcStyleCount) / elapsed),
        fps: +(frames.frames / elapsed).toFixed(1), frameP95: +pct(0.95).toFixed(1), frameMax: +(gaps[gaps.length - 1] || 0).toFixed(1),
        slowFrames: gaps.filter((g) => g > 34).length,
        upKBs: +((net.sentBytes - net0.sentBytes) / elapsed / 1000).toFixed(2), upMsgs: Math.round((net.sent - net0.sent) / elapsed),
        downKBs: +((net.receivedBytes - net0.receivedBytes) / elapsed / 1000).toFixed(2), downMsgs: Math.round((net.received - net0.received) / elapsed),
        heapMB: +(cpu1.JSHeapUsedSize / 1e6).toFixed(1), nodes: cpu1.Nodes,
      };
    },
  };
}

function fingerOn(page, cdp) {
  const box = async (selector) => page.locator(selector).boundingBox();
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  return {
    box,
    down: (x, y) => send('touchStart', [{ x, y, id: 1 }]),
    move: (x, y) => send('touchMove', [{ x, y, id: 1 }]),
    up: () => send('touchEnd', []),
    // A continuous gesture at the rate of a touch screen: 60 positions a second.
    async sweep(ms, at) {
      const t0 = performance.now();
      let n = 0;
      for (;;) {
        const t = performance.now() - t0;
        if (t >= ms) break;
        const [x, y] = at(t / 1000);
        await send('touchMove', [{ x, y, id: 1 }]);
        n += 1;
        const next = t0 + n * (1000 / 60);
        const wait = next - performance.now();
        if (wait > 0) await sleep(wait);
      }
    },
  };
}

// The finger jumps to a new height; the delay is the time until the host
// receives the first write that follows the jump, and the write that settles.
async function tapLatency(finger, box, rounds = 24) {
  const first = [], settled = [], wire = [];
  watchServer();
  const x = box.x + box.width / 2;
  await finger.down(x, box.y + box.height * 0.5);
  await sleep(300);
  for (let i = 0; i < rounds; i += 1) {
    const to = box.y + box.height * (i % 2 ? 0.25 : 0.75);
    const mark = hostWrites.length;
    const frameMark = serverFrames.length;
    const t0 = performance.now();
    await finger.move(x, to);
    await sleep(260 + (i % 5) * 7);
    const writes = hostWrites.slice(mark);
    if (!writes.length) continue;
    first.push(writes[0].at - t0);
    if (serverFrames.length > frameMark) wire.push(serverFrames[frameMark] - t0);
    const last = writes[writes.length - 1].value;
    const settle = writes.find((w) => Math.abs(w.value - last) < 0.004);
    settled.push(settle.at - t0);
  }
  await finger.up();
  const stat = (list) => {
    const s = list.slice().sort((a, b) => a - b);
    return s.length ? { n: s.length, p50: +s[Math.floor(s.length / 2)].toFixed(1), p95: +s[Math.min(s.length - 1, Math.floor(s.length * 0.95))].toFixed(1), max: +s[s.length - 1].toFixed(1) } : { n: 0 };
  };
  return { toServer: stat(wire), first: stat(first), settled: stat(settled) };
}

const scenarios = [];
const scenario = (name, tab, run) => scenarios.push({ name, tab, run });

for (const tab of ['performance', 'mixer', 'snapshots', 'sensors', 'audio', 'video', 'recording']) {
  scenario(`${tab}: parado`, tab, async ({ m }) => m.run(SECONDS));
  scenario(`${tab}: tocando`, tab, async ({ m }) => { play(true); await sleep(600); const r = await m.run(SECONDS); play(false); return r; });
}
scenario('mixer: arrastando fader', 'mixer', async ({ m, finger }) => {
  const box = await finger.box('.fader[data-name="fader-1"] .fader-track');
  const x = box.x + box.width / 2;
  await finger.down(x, box.y + box.height / 2);
  const mark = hostWrites.length;
  const r = await m.run(SECONDS, (ms) => finger.sweep(ms, (t) => [x, box.y + box.height * (0.5 + 0.4 * Math.sin(t * 4))]));
  await finger.up();
  r.hostWritesPerS = Math.round((hostWrites.length - mark) / SECONDS);
  return r;
});
scenario('mixer: atraso do fader', 'mixer', async ({ finger }) => {
  const box = await finger.box('.fader[data-name="fader-1"] .fader-track');
  return { latency: await tapLatency(finger, box) };
});
scenario('performance: arrastando xy', 'performance', async ({ m, finger }) => {
  const box = await finger.box('.xy-pad[data-name="xy-1"]');
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await finger.down(cx, cy);
  const mark = hostWrites.length;
  const r = await m.run(SECONDS, (ms) => finger.sweep(ms, (t) => [cx + box.width * 0.4 * Math.cos(t * 5), cy + box.height * 0.4 * Math.sin(t * 5)]));
  await finger.up();
  r.hostWritesPerS = Math.round((hostWrites.length - mark) / SECONDS);
  return r;
});
scenario('performance: atraso do xy', 'performance', async ({ finger }) => {
  const box = await finger.box('.xy-pad[data-name="xy-1"]');
  return { latency: await tapLatency(finger, box) };
});
scenario('sensors: sensores a 60 Hz', 'sensors', async ({ m, page }) => {
  await page.evaluate(() => {
    let n = 0;
    window.__sensorFeed = setInterval(() => {
      n += 1;
      const a = n / 20;
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', {
        accelerationIncludingGravity: { x: 3 * Math.sin(a), y: 9.3 * Math.cos(a / 3), z: 3 * Math.cos(a) },
        acceleration: { x: 0.1, y: 0.1, z: 0.1 }, rotationRate: { alpha: 40 * Math.sin(a), beta: 30 * Math.cos(a), gamma: 20 * Math.sin(a / 2) }, interval: 16,
      }));
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: (n * 2) % 360, beta: 40 * Math.sin(a), gamma: 60 * Math.cos(a), absolute: false }));
    }, 16);
  });
  await sleep(800);
  const mark = hostWrites.length;
  const r = await m.run(SECONDS);
  r.hostWritesPerS = Math.round((hostWrites.length - mark) / SECONDS);
  await page.evaluate(() => clearInterval(window.__sensorFeed));
  return r;
});

const browser = await launch();
const results = [];
try {
  controlMappings.clear();
  await startHost();
  const jump = { trackKind: 'track', takeoverMode: 'jump' };
  controlMappings.set('fader-1', [{ type: 'mixer_volume', trackIndex: 0, ...jump }]);
  controlMappings.set('xy-1.y', [{ type: 'mixer_volume', trackIndex: 1, ...jump }]);
  controlMappings.set('sensor.orient.beta', [{ type: 'mixer_volume', trackIndex: 0, ...jump }]);
  watchHost();
  for (const item of scenarios) {
    if (ONLY && !ONLY.some((part) => item.name.includes(part))) continue;
    const phone = await openPhone(browser, MODEL);
    const { page } = phone;
    try {
      await phone.ctx.grantPermissions(['camera', 'microphone']).catch(() => {});
      const cdp = await page.context().newCDPSession(page);
      await page.locator(`.tab[data-page="${item.tab}"]`).click();
      await sleep(700);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
      const m = await meter(page, cdp);
      await sleep(500);
      const result = await item.run({ m, page, cdp, finger: fingerOn(page, cdp) });
      results.push({ name: item.name, ...result, errors: phone.errors.length ? phone.errors : undefined });
      console.log(JSON.stringify({ name: item.name, ...result, errors: phone.errors.length ? phone.errors : undefined }));
    } catch (error) {
      console.log(JSON.stringify({ name: item.name, failed: String(error.message).slice(0, 300) }));
    } finally { play(false); await phone.close(); }
  }
} finally {
  clearInterval(songTimer);
  await stopHost().catch(() => {});
  await browser.close();
}
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ label: LABEL, throttle: THROTTLE, seconds: SECONDS, model: MODEL, at: new Date().toISOString(), results }, null, 1));
process.exit(0);
