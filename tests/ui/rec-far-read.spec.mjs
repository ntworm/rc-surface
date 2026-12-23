// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
//
// The REC page read from across the room, on a landscape phone: REC and
// STOP are two normal keys of one size, side by side; a running take moves
// no key and grows no key, STOP wears red; the Record mode
// lists the tracks in two columns; a page that lost Live says so.
//
// The page is the real one of this repository and the host is a WebSocket
// mock: neither Ableton nor a Live server are involved.

import { test, expect } from '@playwright/test';

const field = value => ({ value, fresh: true, observedAt: Date.now() });

async function openRec(page, world, viewport = { width: 780, height: 360 }) {
  const tracks = ['Voz', 'Violao', 'Baixo', 'Guitarra', 'Teclado', 'Bateria'].map((name, index) => (
    { index, id: 't' + index, name, arm: index === 0, canArm: true, solo: false, mute: false, volume: .5, groupId: null, isGroup: false }));
  const snapshot = () => ({
    scope: 'scope', trackTreeValid: true, pending: null, range: null, safety: {}, capture: world.capture || null,
    transport: { connected: true, isPlaying: field(Boolean(world.record)), recordMode: field(Boolean(world.record)), songTimeBeats: field(world.beats ?? 8), metronome: field(false) },
    tracks, locators: [{ name: 'Intro', time: 0 }, { name: 'Verse', time: 16 }], meter: { numerator: 4, denominator: 4 },
    session: { songId: 's', scenes: [], rows: [], owned: [] },
  });
  await page.routeWebSocket('**/ws*', socket => {
    if (world.dead) { socket.close(); return; }
    world.socket = socket;
    socket.onMessage(raw => {
      const message = JSON.parse(raw);
      if (message.type === 'resume') socket.send(JSON.stringify({ type: 'hello', client_id: 'far-read', role: 'controller' }));
      if (message.type === 'ping') socket.send(JSON.stringify({ type: 'pong' }));
      if (!message.cmd) return;
      (world.commands ||= []).push(message.cmd);
      if (message.cmd === 'recordingRecord') { world.startedAt = Date.now(); if (world.instant) Object.assign(world, { record: true, capture: { phase: 'recording', pass: 1, total: null } }); }
      const result = message.cmd === 'getMappings' ? { mappings: {} } : snapshot();
      socket.send(JSON.stringify({ id: message.id, ok: true, result }));
    });
  });
  await page.setViewportSize(viewport);
  await page.goto('/?lang=en');
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.tab[data-page="recording"]').click();
  await expect(page.locator('#rec-track-grid .rec-track-row')).toHaveCount(6);
}

const box = (page, selector) => page.locator(selector).evaluate(node => node.getBoundingClientRect().toJSON());

test('REC and STOP are two normal keys of one size, side by side', async ({ page }) => {
  await openRec(page, {});
  await expect(page.locator('#page-recording')).toHaveAttribute('data-rec-live', 'false');
  const start = await box(page, '#rec-start'), stop = await box(page, '#rec-stop');
  const band = await box(page, '#rec-capture-band'), arm = await box(page, '#rec-combined-controls');
  for (const key of [start, stop]) { expect(key.width).toBeCloseTo(120, 0); expect(key.height).toBeCloseTo(44, 0); }
  expect(band.height).toBeCloseTo(44, 0);
  expect(stop.top).toBeCloseTo(start.top, 0);
  expect(stop.left).toBeGreaterThanOrEqual(start.right);
  // The two keys sit over the two arming keys.
  expect(start.left).toBeCloseTo(arm.left, 0);
  expect(stop.right).toBeCloseTo(arm.right, 0);
  expect(start.bottom).toBeLessThanOrEqual(arm.top);
  // STOP wears no red ground until a take runs.
  const ground = await page.evaluate(() => getComputedStyle(document.getElementById('rec-stop')).backgroundColor);
  expect(ground).not.toBe('rgb(255, 85, 85)');
  // The line of the state shares the row of the destinations.
  const line = await box(page, '#rec-header-modes'), state = await box(page, '#rec-status');
  expect(state.top).toBeGreaterThanOrEqual(line.top - 1);
  expect(state.bottom).toBeLessThanOrEqual(line.bottom + 1);
  expect(state.left).toBeGreaterThan((await box(page, '#rec-clip-mode')).right);
  // No cell is kept for a way back the host does not offer.
  await expect(page.locator('.rec-bta-slot')).toBeHidden();
});

test('a running take moves no key and grows no key: STOP wears red', async ({ page }) => {
  const world = {};
  await openRec(page, world);
  const ids = ['#rec-start', '#rec-stop', '#rec-pre-roll-inline', '#rec-passages', '#rec-arm-all', '#rec-combined-editor', '#rec-track-grid'];
  const shot = async () => Object.fromEntries(await Promise.all(ids.map(async id => [id, await box(page, id)])));
  const ready = await shot();
  Object.assign(world, { record: true, beats: 22, capture: { phase: 'recording', pass: 2, total: 3 } });
  await expect(page.locator('#page-recording')).toHaveAttribute('data-rec-live', 'true');
  const live = await shot();
  for (const id of ids) for (const edge of ['left', 'top', 'width', 'height']) {
    expect(live[id][edge], id + ' ' + edge).toBeCloseTo(ready[id][edge], 0);
  }
  await expect(page.locator('#rec-start')).toBeDisabled();
  await expect(page.locator('#rec-stop')).toHaveText('STOP');
  await expect.poll(() => page.locator('#rec-stop').evaluate(node => getComputedStyle(node).backgroundColor)).toBe('rgb(255, 85, 85)');
  expect(await page.locator('#rec-stop').evaluate(node => getComputedStyle(node, '::after').content)).toBe('none');
  // The position and the pass are in the line of the state.
  await expect(page.locator('#rec-combined-footer')).toContainText('2/3');
  Object.assign(world, { record: false, capture: null });
  await expect(page.locator('#page-recording')).toHaveAttribute('data-rec-live', 'false');
  const after = await shot();
  for (const id of ids) expect(after[id].width, id).toBeCloseTo(ready[id].width, 0);
});

test('the Record mode shows six tracks at once, each key a finger wide', async ({ page }) => {
  await openRec(page, {});
  const rows = await page.locator('#rec-track-grid .rec-track-row').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
  const list = await box(page, '#rec-track-grid');
  expect(rows[0].top).toBeCloseTo(rows[1].top, 0);
  expect(rows[1].left).toBeGreaterThan(rows[0].right);
  expect(rows[2].top).toBeGreaterThan(rows[0].bottom);
  expect(rows[5].bottom, 'the third row is whole inside the list').toBeLessThanOrEqual(list.bottom + 1);
  const keys = await page.locator('#rec-track-grid .rec-track-row').first().locator('button:visible').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
  for (const key of keys) { expect(key.width).toBeGreaterThanOrEqual(44); expect(key.height).toBeGreaterThanOrEqual(44); }
  // A narrow phone keeps one column.
  await page.setViewportSize({ width: 568, height: 320 });
  const narrow = await page.locator('#rec-track-grid .rec-track-row').evaluateAll(nodes => nodes.slice(0, 2).map(node => node.getBoundingClientRect().toJSON()));
  expect(narrow[1].top).toBeGreaterThan(narrow[0].top);
});

test('a page that lost Live says so in the line of the state', async ({ page }) => {
  const world = {};
  await openRec(page, world);
  await expect(page.locator('#page-recording')).toHaveAttribute('data-rec-link', 'on');
  world.dead = true;
  world.socket.close();
  await expect(page.locator('#page-recording')).toHaveAttribute('data-rec-link', 'off');
  await expect(page.locator('#rec-start')).toBeDisabled();
  expect(await page.locator('#rec-status').evaluate(node => parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThanOrEqual(14);
});

test('a second tap of the finger that started the take is never a stop', async ({ page }) => {
  // The host records at once: STOP is where REC was before the finger left.
  const world = { commands: [], instant: true };
  await openRec(page, world);
  const stops = () => world.commands.filter(name => name === 'recordingStop').length;
  await page.locator('#rec-start').click();
  await expect(page.locator('#page-recording')).toHaveAttribute('data-rec-live', 'true');
  // The same finger again, 350 ms or less after the tap that started it.
  if (Date.now() - world.startedAt < 250) {
    await page.locator('#rec-stop').click();
    await page.waitForTimeout(150);
    expect(stops(), 'the second tap of a double tap stops nothing').toBe(0);
  }
  await page.waitForTimeout(400);
  await page.locator('#rec-stop').click();
  await expect.poll(stops).toBe(1);
});
