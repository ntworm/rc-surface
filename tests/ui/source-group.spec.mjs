// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
//
// The three pages that turn the phone into a source (motion sensors, audio
// analysis, camera) share one tab of the top bar, SNS. Inside the group a rail
// on the left edge switches between them. The bar shows five pages instead of
// seven, so each tab is wider, and no page is lost.
import { test, expect } from '@playwright/test';

const SOURCES = ['sensors', 'audio', 'video'];
const page0 = { width: 780, height: 360 };
const current = (page) => page.evaluate(() => document.body.dataset.page);
const group = '.topbar .tabs .tab[data-group="sense"]';
const rail = '.source-rail';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(page0);
  await page.goto('/?lang=en');
  await page.evaluate(() => document.fonts.ready);
});

test('the bar shows one tab for the three source pages', async ({ page }) => {
  const tabs = await page.locator('.topbar .tabs .tab:visible').evaluateAll((list) => list.map((el) => el.dataset.page || el.dataset.group));
  expect(tabs).toEqual(['performance', 'mixer', 'snapshots', 'sense', 'recording']);
  await expect(page.locator(group)).toHaveText('SNS');
  for (const box of await page.locator('.topbar .tabs .tab:visible').evaluateAll((list) => list.map((el) => el.getBoundingClientRect().width))) {
    expect(box, 'a tab is at least 44 px wide').toBeGreaterThanOrEqual(44);
  }
  await expect(page.locator(rail)).toBeHidden();
});

test('the group opens the motion page first and the rail switches the source', async ({ page }) => {
  await page.locator(group).click();
  expect(await current(page)).toBe('sensors');
  await expect(page.locator(group)).toHaveClass(/\bon\b/);
  await expect(page.locator(group)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator(rail)).toBeVisible();
  const labels = await page.locator(`${rail} .tab`).evaluateAll((list) => list.map((el) => [el.dataset.page, el.textContent.trim()]));
  expect(labels).toEqual([['sensors', 'MOT'], ['audio', 'AUD'], ['video', 'VID']]);
  for (const name of SOURCES) {
    await page.locator(`${rail} .tab[data-page="${name}"]`).click();
    expect(await current(page)).toBe(name);
    await expect(page.locator(`${rail} .tab[data-page="${name}"]`)).toHaveClass(/\bon\b/);
    await expect(page.locator(group)).toHaveClass(/\bon\b/);
    const key = await page.locator(`${rail} .tab[data-page="${name}"]`).boundingBox();
    expect(key.width, `${name}: rail key width`).toBeGreaterThanOrEqual(44);
    expect(key.height, `${name}: rail key height`).toBeGreaterThanOrEqual(44);
    const strip = await page.locator(rail).boundingBox();
    const main = await page.locator(`main.page[data-page="${name}"]`).boundingBox();
    expect(main.x, `${name}: the page starts after the rail`).toBeGreaterThanOrEqual(strip.x + strip.width - 0.5);
    expect(main.x + main.width, `${name}: the page ends inside the screen`).toBeLessThanOrEqual(page0.width + 0.5);
    expect(strip.y + strip.height, `${name}: the rail ends inside the screen`).toBeLessThanOrEqual(page0.height + 0.5);
  }
});

test('the group remembers the last source and other pages hide the rail', async ({ page }) => {
  await page.locator(group).click();
  await page.locator(`${rail} .tab[data-page="audio"]`).click();
  await page.locator('.topbar .tab[data-page="performance"]').click();
  await expect(page.locator(rail)).toBeHidden();
  await expect(page.locator(group)).not.toHaveClass(/\bon\b/);
  await page.locator(group).click();
  expect(await current(page)).toBe('audio');
});

test('a page asked by name still opens, with the group lit', async ({ page }) => {
  await page.evaluate(() => window.showPhonePage('video'));
  expect(await current(page)).toBe('video');
  await expect(page.locator(group)).toHaveClass(/\bon\b/);
  await expect(page.locator(`${rail} .tab[data-page="video"]`)).toHaveClass(/\bon\b/);
  await expect(page.locator('main.page[data-page="video"]')).toBeVisible();
});

test('the rail stays in stage mode and in Portuguese', async ({ page }) => {
  await page.goto('/?lang=pt-BR');
  await page.locator(group).click();
  await page.locator('#btn-stage-mode').click();
  await expect(page.locator(rail)).toBeVisible();
  for (const name of SOURCES) await expect(page.locator(`${rail} .tab[data-page="${name}"]`)).toBeVisible();
});
