// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0
//
// Regression: the OSC link drops (Live's UI freezes for seconds) and comes
// back. The heartbeat declares the link lost, and the engine forgets every
// track index it had. When the link returns, the engine must build that
// table again, or Live's own reports about the track are dropped forever.
import assert from "node:assert/strict";
import test from "node:test";

import { clearExtensionContext, setExtensionContext } from "../src/context.ts";
import {
  cancelPendingMappingWrites,
  commands,
  controlMappings,
  setMappingsFilePath,
} from "../src/live/mappings.ts";
import { oscTransport } from "../src/live/osc-transport.ts";
import { clipLaunchEngine } from "../src/live/clip-launch.ts";

const G1 = "sensor.vision.gesture.1";

let nextId = 700;
const clip = (name, extra = {}) => ({
  handle: { id: BigInt(nextId++) }, name,
  startMarker: 0, endMarker: 4, loopStart: 0, loopEnd: 4, looping: true, ...extra,
});
const track = (name, clips, extra = {}) => ({
  handle: { id: BigInt(nextId++) }, name, groupTrack: null, devices: [],
  clipSlots: clips.map((c) => ({ clip: c })), ...extra,
});

let song;
let sent;
let namesReply;
const realSend = oscTransport.send;

function setup() {
  const keys = track("Keys", [clip("Chords")]);
  const drums = track("Drums", [clip("Base"), clip("Variacao")]);
  song = {
    tempo: 120, tracks: [keys, drums], returnTracks: [], mainTrack: null, cuePoints: [],
  };
  setExtensionContext({ application: { song } });
  sent = [];
  namesReply = () => song.tracks.map((t) => t.name);
  oscTransport.send = (address, args = []) => {
    sent.push([address, ...args.map((arg) => (arg && typeof arg === "object" && "value" in arg ? arg.value : arg))]);
    oscTransport.expectReply(address);
    if (address === "/live/song/get/track_names") {
      const reply = namesReply();
      queueMicrotask(() => push("/live/song/get/track_names", ...reply));
    }
  };
  Object.assign(oscTransport.state, {
    available: true, connected: true, isPlaying: true, tempo: 120,
    signatureNumerator: 4, signatureDenominator: 4, currentSongTimeBeats: 0, lastSeenAt: Date.now(),
  });
  oscTransport.globalQuantization = 4; // 1 Bar
  oscTransport.lastSongTimeUpdateAt = Date.now();
}

function push(address, ...values) {
  oscTransport.handleIncoming({ oscType: "message", address, args: values.map((value) => ({ value })) });
}
const playing = (t, v) => push("/live/track/get/playing_slot_index", t, v);
const songTime = (beat) => push("/live/song/get/current_song_time", beat);

/** The Drums track of the open Set, as the phone lists it. */
async function drumsTarget() {
  const { tracks } = await commands.getClipTargets.handler({});
  const drums = tracks.find((t) => t.name === "Drums");
  const ref = (name) => {
    const found = drums.clips.find((item) => item.name === name);
    return { slotIndex: found.slotIndex, clipName: found.name, clipSessionId: found.sessionId };
  };
  return {
    type: "clip_launch",
    trackIndex: drums.trackIndex,
    track: { trackIndex: drums.trackIndex, trackName: drums.name, trackSessionId: drums.sessionId },
    ref,
  };
}

async function mapClip(control, name) {
  const base = await drumsTarget();
  const { ref, ...clean } = base;
  await commands.setMapping.handler({
    control, targets: [{ ...clean, launchMode: "clip", clip: ref(name) }],
  });
}

test.afterEach(async () => {
  await cancelPendingMappingWrites();
  controlMappings.clear();
  clipLaunchEngine.refresh();
  clipLaunchEngine.reset();
  setMappingsFilePath(null);
  clearExtensionContext();
  oscTransport.send = realSend;
  oscTransport.setClipLaunchActive(false);
  oscTransport.globalQuantization = null;
});

test('after an OSC outage the Launch Clip engine rebuilds its track routing on the next connection', async () => {
  setup();
  await mapClip(G1, "Base");
  songTime(16); // a push, so the engine has seen the link come up

  // The link goes quiet and the heartbeat declares it lost.
  oscTransport.state.lastSeenAt = Date.now() - 6000;
  oscTransport.heartbeatTick(Date.now());
  assert.equal(oscTransport.state.connected, false, "the outage is noticed");

  // The link comes back.
  push("/live/song/get/is_playing", 1);
  assert.equal(oscTransport.state.connected, true, "the link is back");

  // Live reports the clip that plays on that track.
  playing(1, 0);
  const { statuses } = await commands.getClipLaunchStatus.handler({});
  assert.equal(statuses[0].state, "playing",
    "Live's report about the track must reach the track it belongs to");
});
