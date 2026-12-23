// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0

// Jump Cue: a control asks Live for one cue point.
//
// The SDK lists the Set's cue points but cannot seek to them, so the jump
// goes out through the existing AbletonOSC link by cue name. The jump is
// immediate: no quantization, and it works with the transport stopped.
//
// A cue is named and, when Live offers one, identified by its session
// handle. A renamed cue is followed through that handle; a cue that cannot be
// found, or one whose name is ambiguous, is refused rather than guessed.

import { getExtensionContext } from "../context.js";
import { oscTransport } from "./osc-transport.js";
import {
  CLIP_NAME_MAX,
  CONTINUOUS_REARM_BAND,
  boundedName,
  isBinaryControl,
  isRecord,
  onlyKeys,
  sessionId,
} from "./clip-launch.js";

/** One cue point, as a mapping target refers to it. */
export interface CueRef {
  name: string;
  time: number;
  cueSessionId?: string | undefined;
}

/** The Jump Cue fields of a mapping target. */
export interface CueJumpTarget {
  type: "cue_jump";
  cue: CueRef;
  threshold?: number | undefined;
  label?: string | undefined;
  relinkStatus?: "loaded" | "relinked" | "review" | "ambiguous" | "missing" | undefined;
  relinkConfidence?: number | undefined;
}

/** One cue point as the Set currently holds it. */
export interface CueTargetSummary {
  name: string;
  time: number;
  sessionId: string | null;
}

export type CueResolveStatus = "loaded" | "relinked" | "ambiguous" | "missing";

const TARGET_KEYS = new Set([
  "type", "cue", "threshold", "label", "relinkStatus", "relinkConfidence", "signature",
]);
/**
 * Generic mapping fields an editor may attach to any target. They mean
 * nothing for a jump and are dropped instead of rejected.
 */
const IGNORED_KEYS = new Set([
  "curve", "inMin", "inMax", "outMin", "outMax", "smooth", "smoothBpmSync", "smoothBpmSubdivision",
  "drive", "compressor", "targetScale", "neutralPolicy", "neutralValue", "visionSafeLossVersion",
  "takeoverMode", "idleValue", "relinkCandidates",
]);
const CUE_KEYS = new Set(["name", "time", "cueSessionId"]);
const RELINK_STATUSES = ["loaded", "relinked", "review", "ambiguous", "missing"];

function cueName(value: unknown, where: string): string {
  if (typeof value !== "string") throw new Error(`${where} must be a string`);
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`${where} must not be empty`);
  if (trimmed.length > CLIP_NAME_MAX) throw new Error(`${where} must be at most ${CLIP_NAME_MAX} characters`);
  return trimmed;
}

function cueTime(value: unknown, where: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(`${where} must be a finite number of at least 0`);
  }
  return value;
}

function validateCueRef(raw: unknown): CueRef {
  if (!isRecord(raw)) throw new Error("cue_jump.cue must be an object");
  onlyKeys(raw, CUE_KEYS, "cue_jump.cue");
  const cue: CueRef = {
    name: cueName(raw.name, "cue_jump.cue.name"),
    time: cueTime(raw.time, "cue_jump.cue.time"),
  };
  const id = sessionId(raw.cueSessionId, "cue_jump.cue.cueSessionId");
  if (id !== undefined) cue.cueSessionId = id;
  return cue;
}

function validateThreshold(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0.05 || value > 0.95) {
    throw new Error("cue_jump.threshold must be between 0.05 and 0.95");
  }
  return value;
}

function optionalFields(raw: Record<string, any>): { threshold?: number; label?: string } {
  const out: { threshold?: number; label?: string } = {};
  if (raw.threshold !== undefined) out.threshold = validateThreshold(raw.threshold);
  if (raw.label !== undefined) out.label = boundedName(raw.label, "cue_jump.label");
  return out;
}

function relinkFields(raw: Record<string, any>): {
  relinkStatus?: CueJumpTarget["relinkStatus"];
  relinkConfidence?: number;
} {
  const out: { relinkStatus?: CueJumpTarget["relinkStatus"]; relinkConfidence?: number } = {};
  if (raw.relinkStatus !== undefined) {
    if (!RELINK_STATUSES.includes(raw.relinkStatus)) throw new Error("cue_jump.relinkStatus is invalid");
    out.relinkStatus = raw.relinkStatus;
  }
  if (raw.relinkConfidence !== undefined && typeof raw.relinkConfidence === "number"
      && Number.isFinite(raw.relinkConfidence)) {
    out.relinkConfidence = Math.max(0, Math.min(1, raw.relinkConfidence));
  }
  return out;
}

/**
 * Normalize a Jump Cue target from a client or a file. Unknown fields,
 * out-of-range values and empty cue names are rejected rather than repaired:
 * a malformed jump target must never reach Live.
 */
export function validateCueJumpTarget(raw: unknown): CueJumpTarget {
  if (!isRecord(raw) || raw.type !== "cue_jump") throw new Error("cue_jump target must be an object");
  for (const key of Object.keys(raw)) {
    if (!TARGET_KEYS.has(key) && !IGNORED_KEYS.has(key)) throw new Error(`cue_jump: unexpected field ${key}`);
  }
  const optional = optionalFields(raw);
  const relink = relinkFields(raw);
  const target: CueJumpTarget = { type: "cue_jump", cue: validateCueRef(raw.cue) };
  if (optional.threshold !== undefined) target.threshold = optional.threshold;
  if (optional.label !== undefined) target.label = optional.label;
  if (relink.relinkStatus !== undefined) target.relinkStatus = relink.relinkStatus;
  if (relink.relinkConfidence !== undefined) target.relinkConfidence = relink.relinkConfidence;
  return target;
}

export function isCueJumpTarget(target: unknown): target is CueJumpTarget {
  return isRecord(target) && target.type === "cue_jump";
}

// ── resolution against the SDK ─────────────────────────────────────────────

function cueHandleId(cue: any): string | undefined {
  const id = cue ? cue.handle : null;
  const value = id ? id.id : null;
  return value === undefined || value === null ? undefined : String(value);
}

function cueSummary(cue: any): CueTargetSummary | null {
  const time = cue ? cue.time : undefined;
  if (typeof time !== "number" || !Number.isFinite(time) || time < 0) return null;
  const rawName = cue ? cue.name : undefined;
  const name = rawName === undefined || rawName === null ? "" : String(rawName);
  const id = cueHandleId(cue);
  return { name, time, sessionId: id === undefined ? null : id };
}

/** The Set's cue points, in play order, keeping only times Live can trust. */
export function listCueTargets(song: any): CueTargetSummary[] {
  const points = song ? song.cuePoints : undefined;
  const cues: any[] = Array.isArray(points) ? points : [];
  const result: CueTargetSummary[] = [];
  for (const cue of cues) {
    const summary = cueSummary(cue);
    if (summary) result.push(summary);
  }
  return result.sort((a, b) => a.time - b.time);
}

function toRef(cue: CueTargetSummary): CueRef {
  const ref: CueRef = { name: cue.name, time: cue.time };
  if (cue.sessionId !== null) ref.cueSessionId = cue.sessionId;
  return ref;
}

/**
 * Find the cue a stored reference points at.
 *
 * The session handle identifies one object across renames and moves; the
 * name is the fallback when the set was reopened and every handle is new.
 * Several cues sharing the name are ambiguous until the user reassociates.
 */
export function resolveCue(song: any, ref: CueRef): { status: CueResolveStatus; cue: CueRef | null } {
  const cues = listCueTargets(song);
  if (ref.cueSessionId !== undefined) {
    const found = cues.find((cue) => cue.sessionId === ref.cueSessionId);
    if (found) {
      const unchanged = found.name === ref.name && found.time === ref.time;
      return { status: unchanged ? "loaded" : "relinked", cue: toRef(found) };
    }
  }
  const byName = cues.filter((cue) => cue.name === ref.name);
  if (byName.length === 0) return { status: "missing", cue: null };
  if (byName.length > 1) return { status: "ambiguous", cue: null };
  const only = byName[0] as CueTargetSummary;
  return { status: only.time === ref.time ? "loaded" : "relinked", cue: toRef(only) };
}

/**
 * Re-point a stored target at the current Set (load, import, preset). The
 * stored reference is kept when the cue is gone or ambiguous: the user still
 * has to say which cue was meant.
 */
export function relinkCueJumpTarget(song: any, original: CueJumpTarget): CueJumpTarget {
  const target: CueJumpTarget = JSON.parse(JSON.stringify(original));
  delete target.relinkStatus;
  delete target.relinkConfidence;
  const result = resolveCue(song, target.cue);
  if (result.cue) target.cue = result.cue;
  target.relinkStatus = result.status;
  target.relinkConfidence = result.status === "missing" ? 0 : result.status === "ambiguous" ? 0.5 : 1;
  return target;
}

// ── engine ────────────────────────────────────────────────────────────────

export interface CueJumpOwner {
  control: string;
  targetIndex: number;
}

export interface CueJumpStatus {
  control: string;
  targetIndex: number;
  state: string;
  reason?: string | undefined;
  relinkStatus?: string | undefined;
  cueName?: string | undefined;
  cueTime?: number | undefined;
}

export interface CueJumpDeps {
  /** The live mapping table: control name → targets. */
  mappings: () => ReadonlyMap<string, readonly any[]>;
  broadcast: (status: CueJumpStatus) => void;
  log?: (message: string) => void;
}

export interface CueJumpInput {
  clientId: string;
  control: string;
  targetIndex: number;
  target: CueJumpTarget;
  value: number;
  isDeactivated: boolean;
}

export class CueJumpEngine {
  private deps: CueJumpDeps | null = null;
  private readonly edges = new Map<string, boolean>();
  private chain: Promise<void> = Promise.resolve();

  configure(deps: CueJumpDeps): void {
    this.deps = deps;
  }

  /**
   * Re-read the mapping table after any change: drop the edges of targets
   * that are gone or replaced, and tell every open surface where it stands.
   */
  refresh(): void {
    const live = new Set(this.ownersOf().map(({ owner }) => `${owner.control}::${owner.targetIndex}`));
    for (const key of [...this.edges.keys()]) {
      const ownerKey = key.split("::").slice(1, 3).join("::");
      if (!live.has(ownerKey)) this.edges.delete(key);
    }
    this.broadcastAll();
  }

  /** Tests and deactivate. */
  reset(): void {
    this.edges.clear();
    this.chain = Promise.resolve();
  }

  private ownersOf(): Array<{ owner: CueJumpOwner; target: CueJumpTarget }> {
    const out: Array<{ owner: CueJumpOwner; target: CueJumpTarget }> = [];
    const table = this.deps ? this.deps.mappings() : null;
    for (const [control, targets] of table ? table : []) {
      const list = targets ? targets : [];
      list.forEach((target, targetIndex) => {
        if (isCueJumpTarget(target)) out.push({ owner: { control, targetIndex }, target });
      });
    }
    return out;
  }

  private isCurrent(owner: CueJumpOwner, target: CueJumpTarget): boolean {
    const table = this.deps ? this.deps.mappings() : null;
    const targets = table ? table.get(owner.control) : undefined;
    return !!targets && targets[owner.targetIndex] === target;
  }

  private song(): any {
    const context = getExtensionContext();
    const application = context ? context.application : null;
    return application ? application.song : null;
  }

  private linkUp(): boolean {
    return oscTransport.state.available && oscTransport.state.connected;
  }

  /** A stored target that the Set can no longer be trusted with. */
  private blockedState(status: string | undefined): { state: string; reason: string } | null {
    if (status === "missing") return { state: "missing", reason: "reassociate" };
    if (status === "ambiguous" || status === "review") return { state: "ambiguous", reason: "reassociate" };
    return null;
  }

  /**
   * One value for one Jump Cue target. A crossing fires once; holding does
   * not repeat it, and detection loss is a no-op.
   */
  handleInput(input: CueJumpInput): Promise<void> {
    if (input.isDeactivated || !Number.isFinite(input.value)) return Promise.resolve();
    const threshold = input.target.threshold ?? 0.5;
    const key = `${input.clientId}::${input.control}::${input.targetIndex}`;
    const active = this.edges.get(key) === true;
    if (input.value >= threshold) {
      if (active) return Promise.resolve();
      this.edges.set(key, true);
      const owner = { control: input.control, targetIndex: input.targetIndex };
      return this.enqueue(() => this.activate(owner, input.target)).then(() => undefined);
    }
    // The release point has to stay reachable: a band wider than half the
    // threshold would put it below zero, and the control could never re-arm.
    const band = isBinaryControl(input.control) ? 0 : Math.min(CONTINUOUS_REARM_BAND, threshold / 2);
    if (active && input.value < threshold - band + 1e-9) this.edges.set(key, false);
    return Promise.resolve();
  }

  /** The Test button: one jump, with the same rules as a gesture. */
  test(owner: CueJumpOwner, target: CueJumpTarget): Promise<CueJumpStatus> {
    return this.enqueue(() => this.activate(owner, target));
  }

  private enqueue(job: () => Promise<CueJumpStatus>): Promise<CueJumpStatus> {
    const run = this.chain.then(job, job);
    this.chain = run.then(() => undefined, () => undefined);
    return run;
  }

  private report(owner: CueJumpOwner, partial: Partial<CueJumpStatus>): CueJumpStatus {
    const status: CueJumpStatus = {
      control: owner.control, targetIndex: owner.targetIndex, state: "idle", ...partial,
    };
    const deps = this.deps;
    if (deps) deps.broadcast(status);
    return status;
  }

  private log(message: string): void {
    const deps = this.deps;
    if (deps && deps.log) deps.log(message);
  }

  /**
   * Ask Live for the cue this target points at. A cue that is gone or
   * ambiguous is refused without a single OSC write.
   */
  private async activate(owner: CueJumpOwner, target: CueJumpTarget): Promise<CueJumpStatus> {
    if (!this.isCurrent(owner, target)) return this.report(owner, { state: "idle", reason: "replaced" });
    const blocked = this.blockedState(target.relinkStatus);
    if (blocked) {
      return this.report(owner, { state: blocked.state, reason: blocked.reason, relinkStatus: target.relinkStatus });
    }
    const song = this.song();
    if (!song) return this.report(owner, { state: "unavailable", reason: "no_set" });
    if (!this.linkUp()) return this.report(owner, { state: "unavailable", reason: "osc_disconnected" });
    const result = resolveCue(song, target.cue);
    const cue = result.cue;
    if (!cue || result.status === "missing" || result.status === "ambiguous") {
      return this.report(owner, { state: result.status, reason: "cue", relinkStatus: result.status });
    }
    // The jump travels by name: a cue followed through its handle whose
    // name another cue also carries would land on the first of them.
    if (listCueTargets(song).filter((other) => other.name === cue.name).length > 1) {
      return this.report(owner, { state: "ambiguous", reason: "cue", relinkStatus: "ambiguous" });
    }
    target.cue = cue;
    oscTransport.jumpToLocator(cue.name);
    this.log(`[cue-jump] jump to cue "${cue.name}" for ${owner.control}`);
    return this.report(owner, { state: "ok", relinkStatus: result.status, cueName: cue.name, cueTime: cue.time });
  }

  /** Where a target stands right now, as far as the Set can say. */
  statusFor(owner: CueJumpOwner, target: CueJumpTarget): CueJumpStatus {
    const status: CueJumpStatus = { control: owner.control, targetIndex: owner.targetIndex, state: "idle" };
    if (!this.linkUp()) {
      status.state = "unavailable";
      status.reason = "osc_disconnected";
      return status;
    }
    const blocked = this.blockedState(target.relinkStatus);
    if (blocked) {
      status.state = blocked.state;
      status.reason = blocked.reason;
      status.relinkStatus = target.relinkStatus;
      return status;
    }
    const song = this.song();
    if (!song) {
      status.state = "unavailable";
      status.reason = "no_set";
      return status;
    }
    const result = resolveCue(song, target.cue);
    status.relinkStatus = result.status;
    if (result.status === "missing" || result.status === "ambiguous") {
      status.state = result.status;
      status.reason = "cue";
      return status;
    }
    const cue = result.cue;
    if (cue) {
      // The jump travels by name: a cue whose name another cue also carries
      // is refused by the jump, so the status must refuse it too.
      if (listCueTargets(song).filter((other) => other.name === cue.name).length > 1) {
        status.state = "ambiguous";
        status.reason = "cue";
        status.relinkStatus = "ambiguous";
        return status;
      }
      status.cueName = cue.name;
      status.cueTime = cue.time;
    }
    return status;
  }

  private broadcastAll(): void {
    for (const { owner, target } of this.ownersOf()) this.report(owner, this.statusFor(owner, target));
  }

  /** Every Jump Cue target with its current state. */
  snapshot(): { statuses: CueJumpStatus[] } {
    return { statuses: this.ownersOf().map(({ owner, target }) => this.statusFor(owner, target)) };
  }
}

export const cueJumpEngine = new CueJumpEngine();
