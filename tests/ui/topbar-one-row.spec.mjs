// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
//
// The top bar of the phone page is one row on every page, and every key of it
// answers a touch over the whole height of the bar. A landscape phone has 360
// to 390 px of height: two rows of 22 px keys took a fifth of it and were hard
// to hit. Under 700 px of width the bar may fold in two rows, with tall keys.
import { test, expect } from '@playwright/test';

const PAGES = ['performance', 'mixer', 'snapshots', 'sensors', 'audio', 'video', 'recording'];
const KEYS = '.topbar .tab, .topbar .ablt-map-btn, .topbar .sync-mode-btn';

async function open(page, viewport, locale) {
  await page.setViewportSize(viewport);
  await page.goto('/?lang=' + locale);
  await page.evaluate(() => document.fonts.ready);
  // Worst case of the LUNA edition: the plug-in tab is on the bar too.
  await page.evaluate(() => document.getElementById('plg-tab')?.removeAttribute('hidden'));
}

// Every visible key of the bar, with its box and the height over which a touch reaches it.
const measure = (page) => page.evaluate((selector) => {
  const bar = document.querySelector('.topbar').getBoundingClientRect();
  const keys = [...document.querySelectorAll(selector)].filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  const reach = (el, x, from, step) => {
    let y = from, n = 0;
    while (y > bar.top - 1 && y < bar.bottom + 1 && document.elementFromPoint(x, y)?.closest('button') === el) { y += step; n += 1; }
    return n;
  };
  return {
    bar: { top: bar.top, bottom: bar.bottom, height: bar.height, right: bar.right },
    keys: keys.map((el) => {
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      return { id: el.id || el.dataset.page || el.textContent.trim(), left: r.left, right: r.right, width: r.width, middle: y,
        touch: reach(el, x, y, -1) + reach(el, x, y + 1, 1) };
    }),
  };
}, KEYS);

for (const locale of ['en', 'pt-BR']) for (const viewport of [{ width: 780, height: 360 }, { width: 844, height: 390 }, { width: 1280, height: 800 }]) {
  test(`one row, full height touch, nothing clipped (${locale} ${viewport.width}x${viewport.height})`, async ({ page }) => {
    await open(page, viewport, locale);
    for (const stage of [false, true]) {
      if (stage) await page.locator('#btn-stage-mode').click();
      for (const name of PAGES) {
        await page.evaluate((p) => window.showPhonePage(p), name);
        const { bar, keys } = await measure(page);
        const where = `${name}${stage ? ' stage' : ''}`;
        expect(bar.height, `${where}: bar height`).toBeLessThanOrEqual(46);
        expect(bar.height, `${where}: bar height`).toBeGreaterThanOrEqual(40);
        expect(keys.length, `${where}: keys`).toBeGreaterThanOrEqual(12);
        const row = keys[0].middle;
        const sorted = [...keys].sort((a, b) => a.left - b.left);
        for (const [i, key] of sorted.entries()) {
          expect(Math.abs(key.middle - row), `${where} ${key.id}: same row`).toBeLessThanOrEqual(2);
          expect(key.touch, `${where} ${key.id}: touch height`).toBeGreaterThanOrEqual(40);
          expect(key.width, `${where} ${key.id}: width`).toBeGreaterThanOrEqual(28);
          expect(key.right, `${where} ${key.id}: inside the screen`).toBeLessThanOrEqual(viewport.width + 0.5);
          if (i) expect(key.left, `${where} ${key.id}: over ${sorted[i - 1].id}`).toBeGreaterThanOrEqual(sorted[i - 1].right - 0.5);
        }
        const status = await page.locator('#status').boundingBox();
        expect(status.x + status.width, `${where}: status inside the screen`).toBeLessThanOrEqual(viewport.width + 0.5);
        expect(Math.abs(status.y + status.height / 2 - row), `${where}: status on the row`).toBeLessThanOrEqual(3);
      }
      if (stage) await page.locator('#btn-stage-mode').click();
    }
  });
}

test('a small phone keeps the two rows it had, and no key answers to less than before', async ({ page }) => {
  await open(page, { width: 568, height: 320 }, 'en');
  for (const name of PAGES) {
    await page.evaluate((p) => window.showPhonePage(p), name);
    const { bar, keys } = await measure(page);
    expect(bar.height, `${name}: bar height`).toBeLessThanOrEqual(58.5);
    for (const key of keys) {
      expect(key.touch, `${name} ${key.id}: touch height`).toBeGreaterThanOrEqual(24);
      expect(key.right, `${name} ${key.id}: inside the screen`).toBeLessThanOrEqual(568.5);
    }
  }
});

test('the page gets the height the second row used to take', async ({ page }) => {
  await open(page, { width: 780, height: 360 }, 'en');
  await page.locator('.tab[data-page="mixer"]').click();
  const main = await page.locator('main.page[data-page="mixer"]').boundingBox();
  expect(main.y).toBeLessThanOrEqual(47);
  expect(main.y + main.height).toBeGreaterThanOrEqual(356);
});

// The row is shortest on a narrow phone with the OSC indicator showing, and in
// stage mode on a phone with a notch, where the insets take about 100 px.
for (const width of [700, 740]) test(`nothing leaves the screen at ${width} px with the OSC indicator showing`, async ({ page }) => {
  await open(page, { width, height: 360 }, 'pt-BR');
  for (const name of PAGES) {
    await page.evaluate((p) => window.showPhonePage(p), name);
    await page.evaluate(() => { const el = document.getElementById('osc-indicator'); el.hidden = false; el.textContent = 'OSC: FREE'; });
    const { bar, keys } = await measure(page);
    expect(bar.height, `${name}: bar height`).toBeLessThanOrEqual(46);
    const sorted = [...keys].sort((a, b) => a.left - b.left);
    for (const [i, key] of sorted.entries()) {
      expect(key.width, `${name} ${key.id}: width`).toBeGreaterThanOrEqual(27.5);
      expect(key.right, `${name} ${key.id}: inside the screen`).toBeLessThanOrEqual(width + 0.5);
      if (i) expect(key.left, `${name} ${key.id}: over ${sorted[i - 1].id}`).toBeGreaterThanOrEqual(sorted[i - 1].right - 0.5);
    }
    const status = await page.locator('#status').boundingBox();
    expect(status.x + status.width, `${name}: status inside the screen`).toBeLessThanOrEqual(width + 0.5);
    const indicator = await page.locator('#osc-indicator').boundingBox();
    expect(indicator.x, `${name}: the indicator does not cover a key`).toBeGreaterThanOrEqual(sorted.at(-1).right - 0.5);
  }
});
