// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// The keys of the top bar act when the finger lands, once: the page changes
// while the finger is still on the glass and the click of the release does
// not run the key a second time.
process.env.RC_SURFACE_PORT = '16274';
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, startHost, stopHost, openPhone } from './harness.mjs';

const browser = await launch();
test.before(async () => { await startHost(); });
test.after(async () => { await stopHost(); await browser.close(); });

async function finger(page) {
  const cdp = await page.context().newCDPSession(page);
  const centre = async (selector) => {
    const box = await page.locator(selector).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  return {
    down: async (selector) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await centre(selector)] }),
    up: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
  };
}

for (const model of ['s25', 'iphone']) {
  test(`${model}: a page tab changes the page while the finger is still down`, async () => {
    const phone = await openPhone(browser, model);
    try {
      const touch = await finger(phone.page);
      await touch.down('.tab[data-page="mixer"]');
      assert.equal(await phone.page.evaluate(() => document.body.dataset.page), 'mixer');
      await touch.up();
      await phone.page.waitForTimeout(120);
      assert.equal(await phone.page.evaluate(() => document.body.dataset.page), 'mixer');
      assert.deepEqual(phone.errors, []);
    } finally { await phone.close(); }
  });

  test(`${model}: a toggle key of the top bar runs once per tap`, async () => {
    const phone = await openPhone(browser, model);
    try {
      const touch = await finger(phone.page);
      const mode = () => phone.page.evaluate(() => window.syncMode);
      const before = await mode();
      await touch.down('#btn-sync-mode');
      const pressed = await mode();
      assert.notEqual(pressed, before, 'the key did not act on the press');
      await touch.up();
      await phone.page.waitForTimeout(120);
      assert.equal(await mode(), pressed, 'the release ran the key again');
      await phone.page.evaluate(() => document.getElementById('btn-sync-mode').click());
      assert.equal(await mode(), before, 'a click that is not a touch still works');
    } finally { await phone.close(); }
  });

  test(`${model}: the fullscreen key still waits for the release`, async () => {
    const phone = await openPhone(browser, model);
    try {
      const touch = await finger(phone.page);
      const on = () => phone.page.evaluate(() => document.body.classList.contains('stage-mode'));
      await touch.down('#btn-stage-mode');
      assert.equal(await on(), false);
      await touch.up();
    } finally { await phone.close(); }
  });

  test(`${model}: the release of a key that opens a panel does not press the panel`, async () => {
    const phone = await openPhone(browser, model);
    try {
      const touch = await finger(phone.page);
      await touch.down('#btn-trn-mode');
      await touch.up();
      await phone.page.waitForTimeout(150);
      assert.equal(await phone.page.locator('#btn-trn-play').isVisible(), true, 'the transport panel closed at the release');
    } finally { await phone.close(); }
  });

  test(`${model}: a key held for a long time still runs once`, async () => {
    const phone = await openPhone(browser, model);
    try {
      const touch = await finger(phone.page);
      const mode = () => phone.page.evaluate(() => window.syncMode);
      const before = await mode();
      await touch.down('#btn-sync-mode');
      await phone.page.waitForTimeout(1100);
      await touch.up();
      await phone.page.waitForTimeout(150);
      assert.notEqual(await mode(), before, 'the long press ran the key twice');
    } finally { await phone.close(); }
  });

  test(`${model}: a second finger reaches the top bar while a pad is held`, async () => {
    const phone = await openPhone(browser, model);
    try {
      await phone.page.evaluate(() => window.showPhonePage('performance'));
      const cdp = await phone.page.context().newCDPSession(phone.page);
      const centre = async (selector) => {
        const box = await phone.page.locator(selector).boundingBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      const pad = { ...await centre('.pad[data-name="pad-1"]'), id: 1 };
      const key = { ...await centre('#btn-sync-mode'), id: 2 };
      const before = await phone.page.evaluate(() => window.syncMode);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pad] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pad, key] });
      assert.notEqual(await phone.page.evaluate(() => window.syncMode), before, 'the key did not answer the second finger');
      const pressed = await phone.page.evaluate(() => window.syncMode);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [pad] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await phone.page.waitForTimeout(150);
      assert.equal(await phone.page.evaluate(() => window.syncMode), pressed);
    } finally { await phone.close(); }
  });
}
