// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
import { test, expect } from '@playwright/test';

// A clip without warp ends wherever its audio ends: Live gave this very number
// for a 40 s file at 135 BPM (22/12/2026).
const END = 89.99943025724276;
const CLIP = { index: 0, id: 'clip-0', name: 'Verse Audio', startTime: 0.5, endTime: END };
const TAKE = { index: 0, id: 'take-0', name: 'Take 1', startTime: 1 / 3, endTime: END, mark: null, reference: 'ref-0' };
const field = (value) => ({ value, fresh: true, observedAt: Date.now() });

const ANSWERS = {
  getMappings: () => ({ mappings: {} }),
  getRecordingState: () => ({
    scope: 'song-scope-1', trackTreeValid: true,
    transport: { connected: true, isPlaying: field(false), recordMode: field(false), songTimeBeats: field(0), metronome: field(false) },
    tracks: [{ index: 0, id: 't-0', name: 'Drums', arm: false, canArm: true, solo: false, mute: false, volume: 0.5, groupId: null, isGroup: false }],
    locators: [{ name: 'Intro', time: 0 }, { name: 'End', time: 96 }],
    meter: { numerator: 4, denominator: 4 }, pending: null, range: null, safety: {}, attemptActive: false,
    session: { songId: 'song-1', scenes: [], rows: [], owned: [] },
  }),
  getRecordingArrangement: (args) => ({ scope: args.scope, track: args.track, clips: [CLIP], page: { offset: 0, next: null } }),
  getRecordingWaveform: (args) => ({ ...args, peaks: [0.25, 0.5, 1] }),
  getRecordingTakes: (args) => ({
    scope: args.scope, track: args.track, lanes: [{ index: 0, id: 'lane-0', name: 'Lane 1', clips: [TAKE] }],
    page: { laneOffset: 0, clipOffset: 0, next: null },
  }),
};

/** The page against a host that answers with the raw numbers of Live. */
async function openPage(page, tab, commands = []) {
  await page.routeWebSocket('**/ws*', (socket) => socket.onMessage((raw) => {
    const message = JSON.parse(raw);
    if (message.type === 'resume') socket.send(JSON.stringify({ type: 'hello', client_id: 'raw', role: 'controller', tempo: 123.45678901234567, signature: '4/4' }));
    if (message.type === 'ping') socket.send(JSON.stringify({ type: 'pong', ts: message.ts }));
    if (!message.cmd) return;
    commands.push(message);
    socket.send(JSON.stringify({ id: message.id, ok: true, result: ANSWERS[message.cmd]?.(message.args || {}) ?? {} }));
  }));
  await page.setViewportSize({ width: 851, height: 393 });
  await page.goto('/?lang=en');
  await page.evaluate((p) => window.showPhonePage(p), tab);
}

test('REC writes the beats of a clip with two decimals at most, and still asks Live for the exact ones', async ({ page }) => {
  const commands = [];
  await openPage(page, 'recording', commands);
  await page.locator('#rec-arrangement-mode').click();
  await page.locator('.rec-arrangement-clip-wave').first().click();
  await expect(page.locator('.rec-arrangement-status').first()).toContainText('Preview 0.5–90 beats');
  const asked = commands.find((message) => message.cmd === 'getRecordingWaveform').args;
  expect([asked.startTime, asked.endTime]).toEqual([CLIP.startTime, END]);

  await page.locator('.rec-arrangement-clip-name').first().click();
  await expect(page.locator('#rec-focus-interval')).toHaveText('0.5–90 beats');
  const take = page.locator('#rec-takes-list .rec-takes-clip').first();
  await expect(take.locator('.rec-takes-clip-pos')).toHaveText('0.33–90 beats');
  await expect(take).toHaveAttribute('title', 'Take 1 · 0.33–90 beats');
});

test('AUD writes the tempo of Live with one decimal, as the top bar does', async ({ page }) => {
  await openPage(page, 'audio');
  await page.locator('[data-audio-view="all"]').click();
  await expect(page.locator('.audio-controls-clock')).toHaveText('SYNC · 123.5 BPM');
});
