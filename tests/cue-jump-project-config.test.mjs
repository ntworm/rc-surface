// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0
import assert from "node:assert/strict";
import test from "node:test";

import { clearExtensionContext, setExtensionContext } from "../src/context.ts";
import {
  buildProjectConfig,
  relinkProjectConfig,
  validateProjectConfig,
} from "../src/live/project-config.ts";
import {
  cancelPendingMappingWrites,
  commands,
  controlMappings,
  setMappingsFilePath,
  setPresetsDirPath,
} from "../src/live/mappings.ts";
import { cueJumpEngine } from "../src/live/cue-jump.ts";
import { oscTransport } from "../src/live/osc-transport.ts";

let nextId = 700;
const cue = (name, time) => ({ name, time, handle: { id: BigInt(nextId++) } });

function makeSong() {
  return {
    tempo: 120,
    tracks: [],
    returnTracks: [],
    mainTrack: null,
    cuePoints: [cue("Intro", 0), cue("Chorus", 32)],
  };
}

function cueTarget(song, extra = {}) {
  const point = song.cuePoints[0];
  return {
    type: "cue_jump",
    cue: { name: point.name, time: point.time, cueSessionId: String(point.handle.id) },
    ...extra,
  };
}

const realSend = oscTransport.send;
test.beforeEach(() => { oscTransport.send = () => {}; });
test.afterEach(async () => {
  await cancelPendingMappingWrites();
  controlMappings.clear();
  cueJumpEngine.reset();
  setMappingsFilePath(null);
  setPresetsDirPath(null);
  clearExtensionContext();
  oscTransport.send = realSend;
});

/** Same set, reopened: the handles are new, the names and times are the same. */
function reopen(song) {
  const copy = makeSong();
  copy.cuePoints = song.cuePoints.map((point) => cue(point.name, point.time));
  return copy;
}

test("a profile round trip keeps Jump Cue targets and relinks them by name", () => {
  const song = makeSong();
  const config = buildProjectConfig(song, new Map([["sensor.vision.gesture.3", [cueTarget(song)]]]));
  const validated = validateProjectConfig(JSON.parse(JSON.stringify(config)));
  const { mappings, report } = relinkProjectConfig(validated, reopen(song));
  const [target] = mappings.get("sensor.vision.gesture.3");
  assert.equal(target.type, "cue_jump");
  assert.equal(target.relinkStatus, "loaded");
  assert.equal(target.cue.name, "Intro");
  assert.equal(target.cue.time, 0);
  assert.ok(/^\d+$/.test(target.cue.cueSessionId));
  assert.equal(report.loaded, 1);
});

test("a cue that moved relinks and a cue that is gone is missing", () => {
  const song = makeSong();
  const config = buildProjectConfig(song, new Map([["pad-1", [cueTarget(song)]]]));
  const moved = reopen(song);
  moved.cuePoints[0].time = 16;
  const relinked = relinkProjectConfig(validateProjectConfig(config), moved);
  assert.equal(relinked.mappings.get("pad-1")[0].relinkStatus, "relinked");
  assert.equal(relinked.mappings.get("pad-1")[0].cue.time, 16);
  assert.equal(relinked.report.relinked, 1);
  const gone = reopen(song);
  gone.cuePoints = [];
  const missing = relinkProjectConfig(validateProjectConfig(config), gone);
  assert.equal(missing.mappings.get("pad-1")[0].relinkStatus, "missing");
  assert.equal(missing.report.missing, 1);
});

test("two cues with the same name are ambiguous until reassociated", () => {
  const song = makeSong();
  const config = buildProjectConfig(song, new Map([["pad-1", [cueTarget(song)]]]));
  const twice = reopen(song);
  twice.cuePoints.push(cue("Intro", 16));
  const relinked = relinkProjectConfig(validateProjectConfig(config), twice);
  assert.equal(relinked.mappings.get("pad-1")[0].relinkStatus, "ambiguous");
  assert.equal(relinked.report.ambiguous, 1);
});

test("a malformed Jump Cue mapping makes the profile invalid", () => {
  const song = makeSong();
  const config = buildProjectConfig(song, new Map([["pad-1", [cueTarget(song, { threshold: 2 })]]]));
  assert.throws(() => validateProjectConfig(JSON.parse(JSON.stringify(config))), /Jump Cue/);
});

test("export and import keep Jump Cue targets; import relinks them", async () => {
  const song = makeSong();
  setExtensionContext({ application: { song } });
  await commands.setMapping.handler({ control: "sensor.vision.gesture.3", targets: [cueTarget(song)] });
  const exported = await commands.exportProjectConfig.handler({});
  const reopened = reopen(song);
  reopened.cuePoints[0].time = 16;
  setExtensionContext({ application: { song: reopened } });
  await commands.importProjectConfig.handler({ content: exported.content });
  const [target] = controlMappings.get("sensor.vision.gesture.3");
  assert.equal(target.type, "cue_jump");
  assert.equal(target.cue.time, 16);
});
