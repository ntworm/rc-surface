// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// Phone page end to end: real Chromium with touch emulation (Galaxy S25 and
// iPhone class) against the REAL RC Surface server (src/server) on a loopback
// test port, with a simulated Live behind it. Nothing here touches a Live that
// is open on the machine: the OSC transport is never started (the server never
// starts it) and its send() is replaced by a recorder, so no UDP packet leaves.
globalThis.__dirname = process.cwd() + '/.e2e-no-bundle';
import { setExtensionContext, clearExtensionContext } from '../../src/context.ts';
import { startServer, stopServer, actualPort } from '../../src/server/state.ts';
import { trackedClients } from '../../src/server/ws.ts';
import { getControllerToken } from '../../src/server/session-auth.ts';
import { oscTransport } from '../../src/live/osc-transport.ts';

export const PHONES = {
  s25: {
    userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-S931B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
    viewport: { width: 780, height: 360 }, screen: { width: 780, height: 360 },
    deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  },
  iphone: {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    viewport: { width: 844, height: 390 }, screen: { width: 844, height: 390 },
    deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  },
};

export async function launch() {
  const { chromium } = await import('@playwright/test');
  const args = ['--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run'];
  try { return await chromium.launch({ channel: 'chrome', headless: true, args }); }
  catch { return await chromium.launch({ headless: true, args }); }
}

function track(name, index) {
  const volume = { value: 0.8, min: 0, max: 1, delayMs: 0, writes: [],
    async getValue() { return volume.value; }, async getDefaultValue() { return 0.73; },
    async setValue(next) { if (volume.delayMs) await new Promise((r) => setTimeout(r, volume.delayMs)); volume.writes.push(next); volume.value = next; } };
  return {
    name, handle: { id: String(11 * (index + 1)) }, arm: false, solo: false, mute: false, canArm: true,
    constructor: { name: 'MidiTrack' }, devices: [], index,
    clipSlots: [{ handle: { id: `slot-${index}` }, clip: null }], arrangementClips: [], takeLanes: [],
    mixer: { volume, panning: { min: -1, max: 1, getValue: async () => 0 }, sends: [] },
  };
}

// The simulated Live: what the server reads is `song`; what the transport is
// asked to do is `osc.sent`. Both are reset by startHost().
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const storageDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'rcs-e2e-'));
process.on('exit', () => { try { fs.rmSync(storageDirectory, { recursive: true, force: true }); } catch { /* temp */ } });
export const live = { osc: { sent: [] }, song: null };

import * as oscCodec from 'osc-min';
import { CMD, GET, REC, REC_LOOP, REC_PREFLIGHT, CLIP } from '../../src/osc-tokens.ts';
// What the simulated Live knows (the part of AbletonOSC that the page reads).
export const values = {};
function resetValues() {
  Object.assign(values, { playing: false, record: false, position: 0, click: false, loop: false, loopStart: 0, loopLength: 4,
    punchIn: false, punchOut: false, overdub: false, backToArranger: false, sessionRecord: false, numerator: 4, denominator: 4, tempo: 120,
    silent: false, delayMs: 0 });
}
const push = (address, list) => oscTransport.handleIncoming(oscCodec.fromBuffer(oscCodec.toBuffer({ address,
  args: list.map((value) => ({ type: typeof value === 'boolean' ? (value ? 'true' : 'false') : typeof value === 'string' ? 'string'
    : Number.isInteger(value) ? 'integer' : 'float', value })) })));
// What a write does, and what each question is answered with.
const writes = {
  [REC.setRecordMode]: (v) => { values.record = v === 1; },
  [REC.setMetronome]: (v) => { values.click = v === 1; },
  [CMD.startPlaying]: () => { values.playing = true; },
  [CMD.stopPlaying]: () => { values.playing = false; },
};
const answers = {
  [GET.isPlaying]: () => values.playing, [REC.getRecordMode]: () => values.record,
  [GET.currentSongTime]: () => values.position, [GET.metronome]: () => values.click,
  [REC_LOOP.getStart]: () => values.loopStart, [REC_LOOP.getLength]: () => values.loopLength,
  [REC_PREFLIGHT.signatureNumerator]: () => values.numerator, [REC_PREFLIGHT.signatureDenominator]: () => values.denominator,
  [GET.tempo]: () => values.tempo,
};
for (const key of ['loop', 'punchIn', 'punchOut', 'overdub', 'backToArranger', 'sessionRecord']) answers[REC_PREFLIGHT[key]] = () => values[key];
const trackAnswers = {
  [REC_PREFLIGHT.trackArm]: (t) => t.arm, [REC_PREFLIGHT.trackSolo]: (t) => t.solo, [REC_PREFLIGHT.trackMute]: (t) => t.mute,
  [REC_PREFLIGHT.trackCanArm]: (t) => t.canArm, [REC_PREFLIGHT.trackMonitor]: () => 1,
};
function answerOf(address, index) {
  if (address === CLIP.getTrackNames) return live.song.tracks.map((t) => t.name);
  if (answers[address]) return [answers[address]()];
  const asked = live.song.tracks[index];
  return asked && trackAnswers[address] ? [index, trackAnswers[address](asked)] : null;
}
function respond(address, args) {
  if (values.silent) return;                    // Live too busy to answer anything
  const value = args[0]?.value;
  writes[address]?.(value);
  const answer = answerOf(address, value);
  if (answer) setTimeout(() => push(address, answer), values.delayMs);
}

export async function startHost() {
  resetValues();
  live.osc.sent = [];
  live.song = {
    tempo: 120, rootNote: 0, scaleName: 'Major',
    tracks: [track('Drums', 0), track('Bass', 1)],
    handle: { id: 'song-a' },
    scenes: [{ handle: { id: 'scene-1' }, name: 'A', signatureNumerator: 4, signatureDenominator: 4 }], cuePoints: [{ handle: { id: 'cue-1' }, name: 'Verse', time: 8 }, { handle: { id: 'cue-2' }, name: 'Chorus', time: 24 }],
  };
  setExtensionContext({ application: { song: live.song }, song: live.song, environment: { storageDirectory } });
  // Never a packet to a real AbletonOSC: the recorder replaces the socket write.
  oscTransport.targetPort = 1;
  oscTransport.listenPortCandidates = [];
  oscTransport.send = (address, args = []) => { live.osc.sent.push([address, args]); respond(address, args); };
  Object.assign(oscTransport.state, { available: true, connected: true, isPlaying: false });
  await startServer();
  return actualPort;
}

export async function stopHost() {
  await stopServer();
  clearExtensionContext();
}

// The server drops every phone socket, as a Wi-Fi hiccup or a Live restart would.
export function dropAllSockets() {
  for (const client of trackedClients.values()) { try { client.ws?.terminate?.(); } catch { /* gone */ } }
}

export async function openPhone(browser, model, { path = '/', waitConnected = true, port = actualPort } = {}) {
  const ctx = await browser.newContext({ ...PHONES[model], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  await page.goto(`http://127.0.0.1:${port}${path}?token=${getControllerToken()}`, { waitUntil: 'domcontentloaded' });
  const phone = {
    page, ctx, errors, port,
    session: () => page.evaluate(() => window.RCSurface?.getPhoneSession?.() ?? null),
    connected: (timeout = 9000) => page.waitForFunction(() => window.RCSurface?.getPhoneSession?.()?.role === 'controller', null, { timeout }),
    status: () => page.locator('#status').textContent(),
    close: () => ctx.close(),
  };
  if (waitConnected) await phone.connected();
  return phone;
}

// A loopback TCP relay between the phone and the server, so a test can do to
// the link what a phone does to it: stop carrying bytes without closing (a
// sleeping phone, a Wi-Fi that vanished) or cut it for good.
import net from 'node:net';
export async function startRelay(targetPort) {
  const pairs = new Set();
  let blackhole = false;
  const relay = net.createServer((a) => {
    const b = net.connect(targetPort, '127.0.0.1');
    const pair = { a, b, queue: [] };
    pairs.add(pair);
    const pump = (from, to) => from.on('data', (d) => { if (blackhole || pair.dead) return; to.write(d); });
    pump(a, b); pump(b, a);
    const end = () => { pairs.delete(pair); a.destroy(); b.destroy(); };
    a.on('close', end); b.on('close', end); a.on('error', () => {}); b.on('error', () => {});
  });
  await new Promise((r) => relay.listen(0, '127.0.0.1', r));
  return {
    port: relay.address().port,
    blackhole(on = true) { blackhole = on; },
    // The connections open now carry nothing from here on; new ones are fine.
    killExisting() { for (const p of pairs) p.dead = true; },
    cut() { for (const p of [...pairs]) { p.a.destroy(); p.b.destroy(); } },
    open: () => pairs.size,
    live: () => [...pairs].filter((p) => !p.dead).length,
    close: () => new Promise((r) => { relay.close(r); for (const p of [...pairs]) { p.a.destroy(); p.b.destroy(); } }),
  };
}
