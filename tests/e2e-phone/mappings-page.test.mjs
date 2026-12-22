// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// The mappings page on the computer, against the real server: it opens with
// mappings already made, shows them, makes a new one and removes it.
process.env.RC_SURFACE_PORT = '16260';
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, startHost, stopHost } from './harness.mjs';
import { controlMappings } from '../../src/live/mappings.ts';
import { getAdminToken } from '../../src/server/session-auth.ts';

const browser = await launch();
test.after(async () => { await browser.close(); });
let port;
test.beforeEach(async () => {
  controlMappings.clear();
  port = await startHost();
  controlMappings.set('fader-1', [{ type: 'mixer_volume', trackKind: 'track', trackIndex: 1, takeoverMode: 'jump' }]);
});
test.afterEach(async () => { controlMappings.clear(); await stopHost(); });

async function openPage(viewport = { width: 920, height: 640 }) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/static/admin/mappings.html?token=${getAdminToken()}`);
  await page.locator('[data-ctrl="fader-1"].mapped').waitFor();
  return { page, errors };
}
async function until(check, what) {
  const end = Date.now() + 4000;
  while (Date.now() < end) { if (await check()) return; await new Promise((r) => setTimeout(r, 40)); }
  assert.fail(what);
}

test('a mapping is shown, made and removed on the page', async () => {
  const { page, errors } = await openPage();
  try {
    assert.match(await page.locator('[data-ctrl="fader-1"] .ctrl-target').textContent(), /Bass → Vol/);
    await page.locator('[data-ctrl="fader-1"]').click();
    assert.match(await page.locator('.macro-target-card strong').textContent(), /Bass → Vol/);

    await page.locator('[data-ctrl="fader-2"]').click();
    await page.locator('[data-toggle="trk-0"]').click();
    await page.locator('#trk-0 .target-item').first().click();
    await until(() => [...controlMappings.keys()].some((key) => key.endsWith('fader-2')), 'the new mapping never reached the server');
    await page.locator('[data-ctrl="fader-2"].mapped').waitFor();

    await page.locator('[data-ctrl="fader-2"] .unmap-btn').click();
    await until(() => ![...controlMappings.keys()].some((key) => key.endsWith('fader-2')), 'the mapping was not removed');
    assert.ok(controlMappings.has('fader-1'), 'the other mapping stays');
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});

for (const viewport of [{ width: 920, height: 640 }, { width: 480, height: 760 }]) {
  test(`the footer is at the bottom of the page and nothing of it is cut at ${viewport.width}px`, async () => {
    const { page } = await openPage(viewport);
    try {
      const place = await page.evaluate(() => {
        const footer = document.querySelector('.footer').getBoundingClientRect();
        const done = document.getElementById('btn-done').getBoundingClientRect();
        return { left: footer.left, width: footer.width, bottom: footer.bottom, done: done.right,
          panels: document.querySelectorAll('.main > .panel').length };
      });
      assert.deepEqual({ ...place, done: place.done <= viewport.width },
        { left: 0, width: viewport.width, bottom: viewport.height, done: true, panels: 3 });
    } finally { await page.close(); }
  });
}
