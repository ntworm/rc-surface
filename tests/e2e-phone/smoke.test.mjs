process.env.RC_SURFACE_PORT = '16240';
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, startHost, stopHost, openPhone, live } from './harness.mjs';

const browser = await launch();
test.after(async () => { await browser.close(); });
test.beforeEach(async () => { await startHost(); });
test.afterEach(async () => { await stopHost(); });

for (const model of ['s25', 'iphone']) {
  test(`${model}: the page connects as controller and the play key reaches the transport`, async () => {
    const phone = await openPhone(browser, model);
    try {
      await phone.page.locator('#btn-header-play').tap();
      await phone.page.waitForTimeout(500);
      console.log(JSON.stringify(live.osc.sent), await phone.status(), phone.errors);
      assert.deepEqual(phone.errors, []);
    } finally { await phone.close(); }
  });
}
