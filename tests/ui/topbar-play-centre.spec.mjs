// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
//
// From 760 px of width the top bar is built around PLAY: the key stands on the
// middle of the screen on every page, whatever the tempo reads, and the
// transport panel never covers the tabs on its left nor the sync group on its
// right.
import { test, expect } from '@playwright/test';

const PAGES = ['performance', 'mixer', 'snapshots', 'sensors', 'audio', 'video', 'recording'];

for (const viewport of [{ width: 760, height: 360 }, { width: 780, height: 360 }, { width: 844, height: 390 }, { width: 932, height: 430 }]) {
  test(`PLAY stands on the middle of the bar at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/?lang=pt-BR');
    await page.evaluate(() => document.fonts.ready);
    // Worst case of the LUNA edition: the plug-in tab is on the bar too.
    await page.evaluate(() => document.getElementById('plg-tab')?.removeAttribute('hidden'));
    for (const name of PAGES) {
      await page.locator(`.tab[data-page="${name}"]`).click();
      for (const tempo of ['120.0 BPM', '60.0 BPM', '999.0 BPM']) {
        const g = await page.evaluate((text) => {
          document.getElementById('live-bpm').textContent = text;
          const box = (el) => el.getBoundingClientRect();
          const shown = (el) => el.getClientRects().length > 0;
          const play = box(document.getElementById('btn-header-play'));
          const sync = [...document.querySelectorAll('.topbar .sync-mode-block > *')].filter(shown).map(box);
          return { centre: play.left + play.width / 2, middle: innerWidth / 2,
            tabsRight: box(document.querySelector('.topbar .tabs')).right,
            panel: box(document.querySelector('.topbar .ableton-panel')),
            syncLeft: Math.min(...sync.map((r) => r.left)),
            tempoClipped: document.getElementById('live-bpm').scrollWidth > document.getElementById('live-bpm').clientWidth + 1 };
        }, tempo);
        expect(Math.abs(g.centre - g.middle), `${name} ${tempo}: PLAY on the middle`).toBeLessThanOrEqual(0.5);
        expect(g.panel.left, `${name}: the panel clears the tabs`).toBeGreaterThanOrEqual(g.tabsRight);
        expect(g.panel.right, `${name}: the panel clears the sync group`).toBeLessThanOrEqual(g.syncLeft);
        expect(g.tempoClipped, `${name} ${tempo}: the tempo is whole`).toBe(false);
      }
    }
  });
}
