// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// What a phone costs while nobody plays it, and how soon a finger reaches the
// host. A phone at rest used to send thirty snapshots a second and rewrite
// the sensor pills ninety times a second; the running position of the REC
// page changed its text on every frame; and a fader waited for the next
// frame of the screen before it sent its value.
process.env.RC_SURFACE_PORT = '16280';
import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { launch, startHost, stopHost, openPhone, live, values } from './harness.mjs';
import { controlMappings } from '../../src/live/mappings.ts';
import { trackedClients } from '../../src/server/ws.ts';

const browser = await launch();
test.before(async () => {
  controlMappings.clear();
  await startHost();
  controlMappings.set('fader-1', [{ type: 'mixer_volume', trackKind: 'track', trackIndex: 0, takeoverMode: 'jump' }]);
});
test.after(async () => { controlMappings.clear(); await stopHost(); await browser.close(); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function listen() {
  const heard = [];
  for (const client of trackedClients.values()) client.ws.on('message', (data) => { try { heard.push(JSON.parse(String(data))); } catch { /* not ours */ } });
  return heard;
}
const client = () => [...trackedClients.values()].find((c) => c.role === 'controller');

for (const model of ['s25', 'iphone']) {
  test(`${model}: a phone at rest sends its keyframe, not thirty snapshots a second`, async () => {
    const phone = await openPhone(browser, model);
    try {
      await sleep(1200);
      const heard = listen();
      await sleep(3000);
      const snapshots = heard.filter((m) => m.type === 'snapshot');
      assert.ok(snapshots.length >= 2, `the keyframe still goes out every second (${snapshots.length} in 3 s)`);
      assert.ok(snapshots.length <= 12, `${snapshots.length} snapshots in 3 s from a phone nobody touches`);
      assert.ok(snapshots.some((m) => Array.isArray(m.data.controls) && m.data.controls.length > 0), 'a keyframe carries the control list');

      // What changes still reaches the computer at once.
      const cdp = await phone.page.context().newCDPSession(phone.page);
      heard.length = 0;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 200, id: 1 }] });
      await sleep(250);
      assert.equal(client().lastData?.touches?.length, 1, 'the computer sees the finger');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(250);
      assert.equal(client().lastData?.touches?.length, 0, 'and sees it leave');
      assert.deepEqual(phone.errors, []);
    } finally { await phone.close(); }
  });
}

test('the sensor pills are written when a status changes, not on every frame', async () => {
  const phone = await openPhone(browser, 's25');
  try {
    await phone.page.locator('.tab[data-page="sensors"]').click();
    await sleep(800);
    const counted = await phone.page.evaluate(async () => {
      let writes = 0;
      const observer = new MutationObserver((list) => { writes += list.length; });
      for (const pill of document.querySelectorAll('[data-sensor-status]')) observer.observe(pill, { childList: true, characterData: true, subtree: true, attributes: true });
      for (const value of document.querySelectorAll('[data-sensor-val]')) observer.observe(value, { childList: true, characterData: true, subtree: true });
      await new Promise((r) => setTimeout(r, 1000));
      const idle = writes;
      const before = document.querySelector('[data-sensor-status="orientation"]').textContent;
      for (let i = 0; i < 12; i += 1) {
        window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 10 + i, beta: 20, gamma: 30 }));
        await new Promise((r) => setTimeout(r, 30));
      }
      const pill = document.querySelector('[data-sensor-status="orientation"]');
      return { idle, before, after: pill.textContent, ok: pill.classList.contains('ok'), yaw: document.querySelector('[data-sensor-val="ori.alpha"]').textContent };
    });
    assert.equal(counted.idle, 0, `${counted.idle} writes in a second to a sensor page where nothing changed`);
    assert.notEqual(counted.before, 'ready');
    assert.equal(counted.after, 'ready', 'the pill follows the sensor when it starts');
    assert.equal(counted.ok, true);
    assert.match(counted.yaw, /^\d+$/, 'the reading is shown');
    assert.deepEqual(phone.errors, []);
  } finally { await phone.close(); }
});

test('REC: the running position is read by the beat, a stopped one keeps its fraction', async () => {
  const phone = await openPhone(browser, 's25');
  let song = null;
  try {
    values.position = 2.5;
    await phone.page.locator('.tab[data-page="recording"]').click();
    await phone.page.waitForFunction(() => document.getElementById('rec-position')?.textContent === '1.3.5', null, { timeout: 6000 });

    values.playing = true;
    let last = performance.now();
    song = setInterval(() => { const now = performance.now(); values.position += ((now - last) / 1000) * 2; last = now; }, 10);
    await phone.page.waitForFunction(() => /^\d+\.\d+$/.test(document.getElementById('rec-position')?.textContent), null, { timeout: 6000 });
    const seen = await phone.page.evaluate(async () => {
      const position = document.getElementById('rec-position'), cursor = document.getElementById('rec-cursor');
      const labels = new Set([position.textContent]);
      let writes = 0;
      const observer = new MutationObserver((list) => { writes += list.length; labels.add(position.textContent); });
      observer.observe(position, { childList: true, characterData: true, subtree: true });
      const from = parseFloat(cursor.style.left);
      await new Promise((r) => setTimeout(r, 2000));
      return { writes, labels: [...labels], moved: parseFloat(cursor.style.left) - from };
    });
    for (const label of seen.labels) assert.match(label, /^\d+\.\d+$/, `a running position reads bar.beat, got ${label}`);
    assert.ok(seen.writes <= 12, `${seen.writes} writes of the position in two seconds at 120 bpm`);
    assert.ok(seen.moved > 0, 'the cursor still moves with every frame');
    assert.deepEqual(phone.errors, []);
  } finally { clearInterval(song); values.playing = false; values.position = 0; await phone.close(); }
});

test('a fader reaches the host before the next frame of the screen', async () => {
  const phone = await openPhone(browser, 's25');
  try {
    const { page } = phone;
    await page.locator('.tab[data-page="mixer"]').click();
    const volume = live.song.tracks[0].mixer.volume;
    const writes = [];
    const write = volume.setValue;
    volume.setValue = async (next) => { writes.push(performance.now()); return write(next); };
    const cdp = await page.context().newCDPSession(page);
    const box = await page.locator('.fader[data-name="fader-1"] .fader-track').boundingBox();
    const x = box.x + box.width / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: box.y + box.height / 2, id: 1 }] });
    await sleep(300);
    const delays = [];
    for (let i = 0; i < 20; i += 1) {
      const mark = writes.length, t0 = performance.now();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: box.y + box.height * (i % 2 ? 0.3 : 0.7), id: 1 }] });
      await sleep(180 + (i % 5) * 9);
      assert.ok(writes.length > mark, 'the move reached the host');
      delays.push(writes[mark] - t0);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(100);
    delays.sort((a, b) => a - b);
    const median = delays[10];
    // With pointermove alone the median here is a frame and a half (about
    // 27 ms on a 60 Hz screen); with the raw update it is under one frame.
    assert.ok(median < 20, `the median delay from the finger to the host was ${median.toFixed(1)} ms`);
    const thumb = await page.evaluate(() => parseFloat(document.querySelector('.fader[data-name="fader-1"] .fader-thumb').style.top));
    const shown = await page.evaluate(() => Number(document.querySelector('.fader[data-name="fader-1"]').getAttribute('aria-valuenow')));
    assert.ok(Math.abs((100 - thumb) / 100 - shown) < 0.001, 'the thumb sits on the value that was sent');
    assert.deepEqual(phone.errors, []);
  } finally { await phone.close(); }
});

test('a control that moves with no finger on the glass is still shown moving on the computer', async () => {
  const phone = await openPhone(browser, 's25');
  try {
    await sleep(1200);
    const heard = listen();
    await phone.page.evaluate(async () => {
      for (let i = 0; i < 45; i += 1) { window.controlSetters['knob-1']((i % 40) / 40); await new Promise((r) => setTimeout(r, 33)); }
    });
    const snapshots = heard.filter((m) => m.type === 'snapshot');
    assert.ok(snapshots.length >= 15, `${snapshots.length} snapshots while a knob moved for a second and a half`);
    assert.deepEqual(phone.errors, []);
  } finally { await phone.close(); }
});
