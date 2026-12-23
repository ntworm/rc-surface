// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0

import { TriggerNoteClock, nextTriggerBeat, resolveGridDurationMs } from "./trigger-note-clock.js";
import type { HeldMidiNote } from "./midi-receiver.js";

export type PendingTrigger = {
  lane: object;
  key: string;
  timing: "beat" | "bar";
  durationMs: number;
  durationBars?: number;
  send: () => HeldMidiNote;
  isCurrent: () => boolean;
  feedback: (state: string, targetBeat?: number, reason?: string) => void;
};

export interface SchedulerTimers {
  set: (fn: () => void, ms: number) => unknown;
  clear: (id: unknown) => void;
}

interface ScheduledEntry {
  request: PendingTrigger;
  targetBeat: number;
  epoch: number;
  bpm: number;
  expectedFireTime: number;
  timerId: unknown;
}

/** How far from its beat a note may sit and still count as due. */
/** How often a waiting note looks at the tempo again. */
const RECHECK_MS = 25;
const DUE_TOLERANCE_BEATS = 0.05;

const defaultTimers: SchedulerTimers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id as any),
};
const defaultNow = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

export class TriggerNoteScheduler {
  private clock: TriggerNoteClock;
  private now: () => number;
  private timers: SchedulerTimers;
  private pendingByLane = new Map<object, ScheduledEntry>();
  private activeHeldNotes = new Map<HeldMidiNote, { lane: object; request: PendingTrigger }>();
  private releaseTimers = new Map<HeldMidiNote, unknown>();

  constructor(
    clock: TriggerNoteClock,
    now: () => number = defaultNow,
    timers: SchedulerTimers = defaultTimers,
  ) {
    this.clock = clock;
    this.now = now;
    this.timers = timers;
  }

  private getActiveLaneCount(): number {
    const lanes = new Set<object>();
    for (const lane of this.pendingByLane.keys()) {
      lanes.add(lane);
    }
    for (const { lane } of this.activeHeldNotes.values()) {
      lanes.add(lane);
    }
    return lanes.size;
  }

  private isLaneActive(lane: object): boolean {
    if (this.pendingByLane.has(lane)) return true;
    for (const entry of this.activeHeldNotes.values()) {
      if (entry.lane === lane) return true;
    }
    return false;
  }

  enqueue(request: PendingTrigger): void {
    if (!this.isLaneActive(request.lane) && this.getActiveLaneCount() >= 64) {
      request.feedback("error", undefined, "lane_cap_exceeded");
      return;
    }

    if (this.pendingByLane.has(request.lane)) {
      const previous = this.pendingByLane.get(request.lane)!;
      this.timers.clear(previous.timerId);
      this.pendingByLane.delete(request.lane);
      previous.request.feedback("cancelled", previous.targetBeat, "superseded");
    }

    const snap = this.clock.snapshot();
    if (!snap.valid) {
      request.feedback("unavailable", undefined, snap.reason ?? "clock_unavailable");
      return;
    }

    const targetBeat = nextTriggerBeat(snap.beat, request.timing, snap.beatsPerBar);
    const beatsDelta = targetBeat - snap.beat;
    if (beatsDelta <= 0 || !Number.isFinite(beatsDelta)) {
      request.feedback("unavailable", undefined, "invalid_beat_delta");
      return;
    }

    const delayMs = beatsDelta * (60000 / snap.bpm);
    const currentTime = this.now();
    const expectedFireTime = currentTime + delayMs;

    request.feedback("pending", targetBeat);

    const entry: ScheduledEntry = {
      request,
      targetBeat,
      epoch: snap.epoch,
      bpm: snap.bpm,
      expectedFireTime,
      timerId: null,
    };

    entry.timerId = this.timers.set(() => this.onTimerFired(request.lane, entry), Math.min(Math.max(0, delayMs), RECHECK_MS));
    this.pendingByLane.set(request.lane, entry);
  }

  /**
   * The wait is walked in short steps so a tempo that changes while the note
   * waits is seen before its beat, not after: a faster tempo brings the beat
   * closer than the time the note was first given.
   */
  private retimeWhileWaiting(entry: ScheduledEntry, nowMs: number): void {
    const snap = this.clock.snapshot();
    if (!snap.valid || snap.epoch !== entry.epoch || snap.bpm === entry.bpm) return;
    entry.bpm = snap.bpm;
    entry.expectedFireTime = nowMs + (entry.targetBeat - snap.beat) * (60000 / snap.bpm);
  }

  private async onTimerFired(lane: object, entry: ScheduledEntry): Promise<void> {
    if (this.pendingByLane.get(lane) !== entry) {
      return;
    }

    const actualTime = this.now();
    this.retimeWhileWaiting(entry, actualTime);
    const earlyDelta = entry.expectedFireTime - actualTime;
    if (earlyDelta > 1) {
      entry.timerId = this.timers.set(() => this.onTimerFired(lane, entry), Math.min(earlyDelta, RECHECK_MS));
      return;
    }

    const lateDelta = actualTime - entry.expectedFireTime;
    if (lateDelta > 20) {
      this.pendingByLane.delete(lane);
      entry.request.feedback("missed", entry.targetBeat, "callback_late");
      return;
    }

    const snap = this.clock.snapshot();
    if (!snap.valid) {
      this.pendingByLane.delete(lane);
      entry.request.feedback("unavailable", entry.targetBeat, snap.reason ?? "clock_unavailable");
      return;
    }
    if (snap.epoch !== entry.epoch) {
      this.pendingByLane.delete(lane);
      entry.request.feedback("cancelled", entry.targetBeat, "epoch_changed");
      return;
    }

    // A tempo change moves the beat the note was given: the wall-clock time
    // it was planned for belongs to the old tempo. Re-time the note on the
    // tempo that plays now, so it still lands on its beat.
    if (snap.bpm !== entry.bpm) {
      const remainingBeats = entry.targetBeat - snap.beat;
      entry.bpm = snap.bpm;
      if (remainingBeats > DUE_TOLERANCE_BEATS) {
        const delayMs = remainingBeats * (60000 / snap.bpm);
        entry.expectedFireTime = this.now() + delayMs;
        entry.timerId = this.timers.set(() => this.onTimerFired(lane, entry), delayMs);
        return;
      }
    }

    if (!entry.request.isCurrent()) {
      this.pendingByLane.delete(lane);
      entry.request.feedback("cancelled", entry.targetBeat, "superseded");
      return;
    }

    // MIDI OFF must reach the Receiver before the replacement ON. Retire the
    // former timer as well: its late callback must never cut this new note.
    for (const [oldNote, active] of this.activeHeldNotes) {
      if (active.lane !== lane) continue;
      this.activeHeldNotes.delete(oldNote);
      const timer = this.releaseTimers.get(oldNote);
      if (timer !== undefined) this.timers.clear(timer);
      this.releaseTimers.delete(oldNote);
      await oldNote.release();
    }
    if (this.pendingByLane.get(lane) !== entry || !entry.request.isCurrent()) return;
    const fireSnap = this.clock.snapshot();
    if (!fireSnap.valid || fireSnap.epoch !== entry.epoch) {
      this.pendingByLane.delete(lane);
      entry.request.feedback('unavailable', entry.targetBeat, fireSnap.reason ?? 'clock_changed');
      return;
    }
    const durationMs = entry.request.durationBars === undefined
      ? entry.request.durationMs
      : resolveGridDurationMs(entry.request.durationBars, fireSnap);
    if (durationMs === null) {
      this.pendingByLane.delete(lane);
      entry.request.feedback('unavailable', entry.targetBeat, 'invalid_grid_duration');
      return;
    }
    this.pendingByLane.delete(lane);

    let heldNote: HeldMidiNote;
    try {
      heldNote = entry.request.send();
    } catch (err: any) {
      entry.request.feedback("error", entry.targetBeat, err?.message ?? "send_failed");
      return;
    }

    entry.request.feedback("sent", entry.targetBeat);
    this.activeHeldNotes.set(heldNote, { lane, request: entry.request });

    heldNote.started.then((didSend) => {
      if (!didSend) {
        this.activeHeldNotes.delete(heldNote);
        return;
      }
      if (!this.activeHeldNotes.has(heldNote)) return;
      const releaseTimer = this.timers.set(async () => {
        if (!this.activeHeldNotes.has(heldNote)) return;
        this.releaseTimers.delete(heldNote);
        try {
          await heldNote.release();
        } finally {
          this.activeHeldNotes.delete(heldNote);
        }
      }, durationMs);
      this.releaseTimers.set(heldNote, releaseTimer);
    }).catch(() => {
      this.activeHeldNotes.delete(heldNote);
    });
  }

  refresh(): void {
    const snap = this.clock.snapshot();
    if (!snap.valid) {
      for (const [lane, entry] of [...this.pendingByLane.entries()]) {
        this.timers.clear(entry.timerId);
        this.pendingByLane.delete(lane);
        entry.request.feedback("unavailable", entry.targetBeat, snap.reason ?? "clock_unavailable");
      }
      for (const [note] of [...this.activeHeldNotes.entries()]) {
        this.activeHeldNotes.delete(note);
        const timer = this.releaseTimers.get(note);
        if (timer !== undefined) this.timers.clear(timer);
        this.releaseTimers.delete(note);
        void note.release();
      }
      return;
    }

    for (const [lane, entry] of [...this.pendingByLane.entries()]) {
      if (entry.epoch !== snap.epoch) {
        this.timers.clear(entry.timerId);
        this.pendingByLane.delete(lane);
        entry.request.feedback("cancelled", entry.targetBeat, "epoch_changed");
      }
    }
  }

  async cancelWhere(predicate: (request: PendingTrigger) => boolean, reason: string): Promise<void> {
    const releases: Promise<void>[] = [];
    for (const [lane, entry] of [...this.pendingByLane.entries()]) {
      if (predicate(entry.request)) {
        this.timers.clear(entry.timerId);
        this.pendingByLane.delete(lane);
        entry.request.feedback("cancelled", entry.targetBeat, reason);
      }
    }
    for (const [note, { request }] of [...this.activeHeldNotes.entries()]) {
      if (predicate(request)) {
        this.activeHeldNotes.delete(note);
        const timer = this.releaseTimers.get(note);
        if (timer !== undefined) this.timers.clear(timer);
        this.releaseTimers.delete(note);
        releases.push(note.release());
      }
    }
    await Promise.all(releases);
  }

  async dispose(): Promise<void> {
    const releases: Promise<void>[] = [];
    for (const [lane, entry] of [...this.pendingByLane.entries()]) {
      this.timers.clear(entry.timerId);
      this.pendingByLane.delete(lane);
      entry.request.feedback("cancelled", entry.targetBeat, "disposed");
    }
    for (const [note] of [...this.activeHeldNotes.entries()]) {
      this.activeHeldNotes.delete(note);
      const timer = this.releaseTimers.get(note);
      if (timer !== undefined) this.timers.clear(timer);
      this.releaseTimers.delete(note);
      releases.push(note.release());
    }
    await Promise.all(releases);
  }
}
