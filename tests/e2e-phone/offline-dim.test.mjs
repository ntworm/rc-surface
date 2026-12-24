// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// Without a session the pages dim, so a performer sees that nothing reaches
// the host. They come back with the session, and the controls still work.
process.env.RC_SURFACE_PORT = '16260';
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, startHost, stopHost, openPhone, live } from './harness.mjs';
import { controlMappings, runMappingMutation } from '../../src/live/mappings.ts';

const browser = await launch();
test.after(async () => { await browser.close(); });
test.beforeEach(async () => { controlMappings.clear(); await startHost(); });
test.afterEach(async () => { controlMappings.clear(); await stopHost().catch(() => {}); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(check, what, ms = 6000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await check()) return; await sleep(40); }
  assert.fail(what);
}
const look = (page) => page.evaluate(() => {
  const shownPage = [...document.querySelectorAll('.page')].find((el) => el.getBoundingClientRect().width > 0);
  return { offline: document.body.classList.contains('rc-offline'), opacity: shownPage ? +getComputedStyle(shownPage).opacity : null };
});
async function dragTo(page, locator, level) {
  const box = await locator.boundingBox();
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(x, box.y + box.height * (1 - level), { steps: 8 });
  await page.mouse.up();
}

for (const model of ['s25', 'iphone']) {
  test(`${model}: the pages dim while the host is gone, come back with it, and the fader still writes`, async () => {
    await runMappingMutation(() => {
      controlMappings.set('fader-1', [{ type: 'mixer_volume', trackKind: 'track', trackIndex: 1, takeoverMode: 'jump' }]);
    });
    // startHost makes a new Set: the volume is read where it is now.
    const volume = () => live.song.tracks[1].mixer.volume;
    const phone = await openPhone(browser, model);
    try {
      await phone.page.locator('.tab[data-page="mixer"]').tap();
      await sleep(400);
      const connected = await look(phone.page);
      assert.equal(connected.offline, false, 'a connected page is marked offline');
      assert.equal(connected.opacity, 1, 'a connected page is dimmed');

      await stopHost();
      await until(async () => (await look(phone.page)).offline, 'the page was never marked offline after the host stopped');
      await until(async () => (await look(phone.page)).opacity < 0.5, 'the page never dimmed after the host stopped', 5000);
      // A control touched while dimmed is not left held.
      await dragTo(phone.page, phone.page.locator('.fader').first(), 0.8);

      await startHost();
      await phone.page.waitForFunction(() => window.RCSurface.getPhoneSession()?.role === 'controller', null, { timeout: 40000 });
      await until(async () => !(await look(phone.page)).offline, 'the page stayed marked offline after the session came back');
      await until(async () => (await look(phone.page)).opacity === 1, 'the page stayed dimmed after the session came back', 4000);

      const before = volume().writes.length;
      await dragTo(phone.page, phone.page.locator('.fader').first(), 0.25);
      await until(() => volume().writes.length > before, 'the fader wrote nothing after the session came back');
      const settled = volume().writes.length;
      await sleep(600);
      assert.equal(volume().writes.length, settled, 'the fader kept writing with no finger on it');
    } finally { await phone.close(); }
  });

  test(`${model}: after a short outage the page ends connected and undimmed`, async () => {
    const phone = await openPhone(browser, model);
    try {
      let lowest = 1;
      const watch = setInterval(async () => { try { lowest = Math.min(lowest, (await look(phone.page)).opacity ?? 1); } catch {} }, 60);
      await stopHost();
      await sleep(300);
      await startHost();
      await phone.page.waitForFunction(() => window.RCSurface.getPhoneSession()?.role === 'controller', null, { timeout: 40000 });
      await sleep(1500);
      clearInterval(watch);
      const end = await look(phone.page);
      assert.equal(end.offline, false);
      assert.equal(end.opacity, 1);
      console.log(model, 'lowest opacity through the hiccup', lowest);
    } finally { await phone.close(); }
  });
}
