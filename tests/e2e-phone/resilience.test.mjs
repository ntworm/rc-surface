process.env.RC_SURFACE_PORT = '16250';
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, startHost, stopHost, openPhone, startRelay, live } from './harness.mjs';

const browser = await launch();
test.after(async () => { await browser.close(); });
let relay;
test.beforeEach(async () => { const port = await startHost(); relay = await startRelay(port); });
test.afterEach(async () => { await relay.close(); await stopHost(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wake(page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pageshow'));
  });
}

for (const model of ['s25', 'iphone']) {
  test(`${model}: a link that went silent while the phone slept is replaced soon after waking`, async () => {
    const phone = await openPhone(browser, model, { port: relay.port });
    try {
      relay.killExisting();             // the phone sleeps and the Wi-Fi changes: the old connection carries nothing and is never closed
      await sleep(1500);
      const t0 = Date.now();
      await wake(phone.page);
      while (relay.live() === 0 && Date.now() - t0 < 40000) await sleep(50);
      const took = Date.now() - t0;
      console.log(model, 'reconnected after', took, 'ms');
      assert.ok(took < 6000, `reconnect took ${took} ms after waking`);
    } finally { await phone.close(); }
  });
}

const playing = (page) => page.locator('#btn-header-play').evaluate((el) => el.classList.contains('is-playing'));
async function liveSays(isPlaying) {
  const { oscTransport } = await import('../../src/live/osc-transport.ts');
  oscTransport.state.isPlaying = isPlaying;
  oscTransport.emit('update', oscTransport.state);
}

for (const model of ['s25', 'iphone']) {
  test(`${model}: the play key follows Live, also for what happened while the link was down`, async () => {
    const phone = await openPhone(browser, model, { port: relay.port });
    try {
      await liveSays(true);
      await phone.page.waitForFunction(() => document.querySelector('#btn-header-play').classList.contains('is-playing'), null, { timeout: 3000 });
      relay.cut();                       // link drops
      await phone.page.waitForFunction(() => !window.RCSurface.getPhoneSession(), null, { timeout: 3000 });
      await liveSays(false);             // Live stops meanwhile
      await phone.page.waitForFunction(() => window.RCSurface.getPhoneSession()?.role === 'controller', null, { timeout: 12000 });
      await sleep(600);
      assert.equal(await playing(phone.page), false, 'the play key still says playing after Live stopped while the link was down');
    } finally { await phone.close(); }
  });

  test(`${model}: after the extension restarts the phone is a controller again`, async () => {
    const phone = await openPhone(browser, model, { port: relay.port });
    try {
      await stopHost();
      await sleep(1200);
      await startHost();
      const t0 = Date.now();
      await phone.page.waitForFunction(() => window.RCSurface.getPhoneSession()?.role === 'controller', null, { timeout: 40000 });
      console.log(model, 'back after restart in', Date.now() - t0, 'ms');
      const status = await phone.status();
      assert.ok(!/EXPIRED|RETRY|LOST/.test(status), 'status after restart: ' + status);
    } finally { await phone.close(); }
  });

  test(`${model}: a second tab that took the session is not evicted by the first tab's network event`, async () => {
    const a = await openPhone(browser, model, { port: relay.port });
    try {
      const b = await a.ctx.newPage();
      await b.goto(a.page.url(), { waitUntil: 'domcontentloaded' });
      await b.waitForFunction(() => window.RCSurface?.getPhoneSession()?.role === 'controller');
      await a.page.waitForFunction(() => /RELOAD/.test(document.querySelector('#status').textContent), null, { timeout: 5000 });
      await a.page.evaluate(() => window.dispatchEvent(new Event('online')));
      await sleep(2500);
      const bAlive = await b.evaluate(() => Boolean(window.RCSurface.getPhoneSession()));
      const aStatus = await a.status();
      assert.ok(bAlive, 'tab B lost the session; tab A says: ' + aStatus);
    } finally { await a.close(); }
  });
}
