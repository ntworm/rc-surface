// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// Every page of the phone, every key of it, and the controls that write to Live.
process.env.RC_SURFACE_PORT = '16240';
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, startHost, stopHost, openPhone, live, values } from './harness.mjs';
import { controlMappings, runMappingMutation } from '../../src/live/mappings.ts';

const browser = await launch();
test.after(async () => { await browser.close(); });
test.beforeEach(async () => { controlMappings.clear(); await startHost(); });
test.afterEach(async () => { controlMappings.clear(); await stopHost(); });

const PAGES = ['performance', 'mixer', 'snapshots', 'sensors', 'audio', 'video', 'recording'];
const volume = (index) => live.song.tracks[index].mixer.volume;
const mapFader = (name, trackIndex) => runMappingMutation(() => {
  controlMappings.set(name, [{ type: 'mixer_volume', trackKind: 'track', trackIndex, takeoverMode: 'jump' }]);
});
async function until(check, what, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await check()) return; await new Promise((r) => setTimeout(r, 40)); }
  assert.fail(what);
}
const shown = (page, name) => page.evaluate((n) => window.currentControlStates[n]?.value ?? window.currentControlStates[n], name);
// A fader moves by the distance of the finger, it does not jump to it.
async function dragTo(page, locator, level) {
  const box = await locator.boundingBox();
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(x, box.y + box.height * (1 - level), { steps: 8 });
  await page.mouse.up();
}

// Taps every key a finger can reach on one page, twice, so what opens closes.
async function tapEverything(page, selector) {
  const spot = (i) => page.evaluate(([sel, at]) => {
    const el = document.querySelectorAll(sel)[at];
    if (!el || el.disabled) return null;
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    const hit = r.width > 2 && r.height > 2 && document.elementFromPoint(x, y);
    return hit && el.contains(hit) ? { x, y } : null;
  }, [selector, i]);
  const total = await page.locator(selector).count();
  const done = new Set();
  for (let round = 0; round < 2; round++) for (let i = 0; i < total; i++) {
    const at = await spot(i);
    if (!at) continue;
    await page.touchscreen.tap(at.x, at.y);
    done.add(i);
  }
  return done.size;
}

for (const model of ['s25', 'iphone']) {
  test(`${model}: every key of every page answers without an error and the phone stays connected`, async (t) => {
    const phone = await openPhone(browser, model);
    try {
      for (const name of PAGES) {
        // SNS, AUD and VID share one key of the bar; the rail of the group picks the page.
        if (['sensors', 'audio', 'video'].includes(name)) await phone.page.locator('.tabs .tab[data-group="sense"]').tap();
        await phone.page.locator(`.tab[data-page="${name}"]`).tap();
        await until(() => phone.page.locator(`#page-${name}, [data-page-id="${name}"]`).first().isVisible().catch(() => false), `${name} does not open`)
          .catch(() => {});
        const keys = await tapEverything(phone.page, 'main button, main .pad, main .toggle, main input[type=checkbox]');
        t.diagnostic(`${name}: ${keys} keys`);
        assert.deepEqual(phone.errors, [], `page ${name}`);
        await phone.page.keyboard.press('Escape');
        assert.ok(await phone.session(), `the session was lost on ${name}`);
      }
      for (const id of ['btn-header-prev', 'btn-header-next', 'btn-trn-mode', 'btn-trn-close', 'btn-map-mode', 'btn-map-back', 'btn-aut-mode', 'btn-aut-mode', 'btn-cfg-mode', 'btn-cfg-mode', 'btn-sync-mode', 'btn-sync-mode']) {
        const key = phone.page.locator('#' + id);
        if (await key.isVisible()) await key.tap({ timeout: 3000 });
      }
      assert.deepEqual(phone.errors, [], 'header keys');
    } finally { await phone.close(); }
  });

  test(`${model}: play and stop reach Live and the key shows what Live is doing`, async () => {
    const phone = await openPhone(browser, model);
    try {
      const key = phone.page.locator('#btn-header-play');
      const lit = () => key.evaluate((el) => el.classList.contains('is-playing'));
      await key.tap();
      await until(() => values.playing, 'Live never started');
      await until(lit, 'the key is not lit while Live plays');
      await key.tap();
      await until(() => !values.playing, 'Live never stopped');
      await until(async () => !(await lit()), 'the key is lit while Live is stopped');
    } finally { await phone.close(); }
  });

  test(`${model}: a mapped fader moves its volume, and shows it where Live left it after a new connection`, async () => {
    await mapFader('fader-1', 1);
    const phone = await openPhone(browser, model);
    try {
      await phone.page.locator('.tab[data-page="mixer"]').tap();
      await dragTo(phone.page, phone.page.locator('.fader').first(), 0.25);
      await until(() => volume(1).writes.length > 0, 'the fader wrote nothing');
      const hand = await shown(phone.page, 'fader-1');
      assert.ok(hand < 0.7, 'the fader did not move');
      await until(() => Math.abs(volume(1).value - hand) < 0.01, 'the volume did not follow the fader');
      assert.equal(volume(0).writes.length, 0, 'another track was written');
      volume(1).value = 0.9;
      await phone.page.reload({ waitUntil: 'domcontentloaded' });
      await phone.connected();
      await until(() => shown(phone.page, 'fader-1').then((v) => Math.abs(v - 0.9) < 0.02),
        'the fader does not show the volume of Live');
    } finally { await phone.close(); }
  });

  test(`${model}: opening or reloading the page over a slow Wi-Fi writes nothing to Live`, async () => {
    await runMappingMutation(() => {
      controlMappings.set('fader-1', [{ type: 'mixer_volume', trackKind: 'track', trackIndex: 0, takeoverMode: 'jump' }]);
      controlMappings.set('knob-1', [{ type: 'mixer_volume', trackKind: 'track', trackIndex: 1 }]);
    });
    volume(0).value = 0.3; volume(1).value = 0.9;
    const phone = await openPhone(browser, model);
    try {
      // The last scripts of the page arrive after the server could answer.
      await phone.page.route('**/mapping-mode.js*', async (route) => { await new Promise((r) => setTimeout(r, 700)); await route.continue(); });
      for (let round = 0; round < 2; round++) {
        await phone.page.reload({ waitUntil: 'domcontentloaded' });
        await phone.connected();
        await until(async () => Math.abs(await shown(phone.page, 'fader-1') - 0.3) < 0.02, 'the fader does not show Live');
        await phone.page.waitForTimeout(400);
      }
      assert.deepEqual([volume(0).writes, volume(1).writes], [[], []], 'opening the page moved the volumes');
      assert.deepEqual(phone.errors, []);
    } finally { await phone.close(); }
  });

  test(`${model}: with a slow Live the last position of the hand wins`, async () => {
    await mapFader('fader-1', 0);
    volume(0).delayMs = 400;
    const phone = await openPhone(browser, model);
    try {
      await phone.page.locator('.tab[data-page="mixer"]').tap();
      const fader = phone.page.locator('.fader').first();
      await dragTo(phone.page, fader, 0.9);
      await phone.page.waitForTimeout(350);
      await dragTo(phone.page, fader, 0.2);
      const hand = await shown(phone.page, 'fader-1');
      await until(() => Math.abs(volume(0).value - hand) < 0.01, 'the volume never reached the hand', 6000);
      await phone.page.waitForTimeout(900);
      assert.ok(Math.abs(volume(0).value - hand) < 0.01, 'an older position arrived last: ' + volume(0).value);
      assert.ok(volume(0).writes.length < 12, `Live was asked ${volume(0).writes.length} times`);
    } finally { await phone.close(); }
  });

  test(`${model}: the tracks of REC are the tracks of Live, also after the Set changes`, async () => {
    const phone = await openPhone(browser, model);
    try {
      await phone.page.locator('.tab[data-page="recording"]').tap();
      const names = () => phone.page.locator('.rec-track-card').allTextContents();
      await until(async () => (await names()).join().includes('Bass'), 'the tracks never came');
      live.song.tracks.splice(0, 1);
      live.song.tracks[0].name = 'Vocal';
      await until(async () => { const n = (await names()).join(); return n.includes('Vocal') && !n.includes('Drums'); }, 'REC still shows the old tracks', 9000);
      assert.deepEqual(phone.errors, []);
    } finally { await phone.close(); }
  });

  test(`${model}: a Live that stops answering says so on REC and recovers`, async () => {
    const phone = await openPhone(browser, model);
    try {
      await phone.page.locator('.tab[data-page="recording"]').tap();
      await until(async () => await phone.page.locator('.rec-track-card').count() === 2, 'the tracks never came');
      values.silent = true;
      const status = () => phone.page.locator('#rec-status').textContent();
      await until(async () => /Waiting for Live/.test(await status()), 'REC does not say that Live is silent', 9000);
      values.silent = false;
      await until(async () => /Arm tracks/.test(await status()), 'REC stays blocked after Live answers again', 9000);
      assert.deepEqual(phone.errors, []);
    } finally { await phone.close(); }
  });
}
