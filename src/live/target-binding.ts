// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// A mapping names its track and its device by position. Deleting, inserting or
// moving one in Live shifts the positions under the mapping, and the control
// would write the next track. Each target is tied to the host handles of what
// it was mapped to: found at another position it follows them, gone it is not
// written until the track is back or the control is mapped again.
//
// Handles are session-scoped, so the tie lives in memory only. A stored
// profile is linked again by name when it loads.

export interface BindableTarget {
  type: string;
  trackKind?: string;
  trackIndex?: number;
  deviceIndex?: number;
}

interface Tie { id: string; name: string }
interface Binding { track: Tie; device: Tie | null; lost: boolean }

const bindings = new WeakMap<object, Binding>();

function tieOf(item: any): Tie | null {
  const id = item?.handle?.id;
  return id === undefined || id === null ? null : { id: String(id), name: String(item?.name ?? "") };
}

/**
 * The position of a tied item, or -1 when it is gone. The usual case, nothing
 * moved, reads one item. Undo brings an item back under a new handle: a single
 * item with the name is taken as the one that returned.
 */
function positionOf(list: readonly any[], index: number, tie: Tie): number {
  if (tieOf(list[index])?.id === tie.id) return index;
  const ties = Array.from(list, tieOf);
  const moved = ties.findIndex((item) => item?.id === tie.id);
  if (moved >= 0) return moved;
  const named = ties.filter((item) => item?.name === tie.name);
  return named.length === 1 ? ties.indexOf(named[0]!) : -1;
}

function trackList(song: any, target: BindableTarget): readonly any[] {
  return (target.trackKind === "return" ? song?.returnTracks : song?.tracks) ?? [];
}

/** The first look at a target: its position is right by definition. */
function bindTrack(target: BindableTarget, track: any): any | undefined {
  const tie = tieOf(track);
  if (tie) bindings.set(target, { track: tie, device: null, lost: false });
  return track;
}

/** The track a target was mapped to, or undefined when it left the Set. */
export function boundTrack(song: any, target: BindableTarget): any | undefined {
  if (target.trackKind === "main") return song?.mainTrack;
  const list = trackList(song, target);
  const index = target.trackIndex ?? 0;
  const binding = bindings.get(target);
  if (!binding) return bindTrack(target, list[index]);
  const position = positionOf(list, index, binding.track);
  binding.lost = position < 0;
  if (binding.lost) return undefined;
  if (position !== index) target.trackIndex = position;
  binding.track = tieOf(list[position]) ?? binding.track;
  return list[position];
}

/** The device a target was mapped to, or undefined when it left its track. */
export function boundDevice(track: any, target: BindableTarget): any | undefined {
  const list: readonly any[] = track?.devices ?? [];
  const index = target.deviceIndex ?? 0;
  const binding = bindings.get(target);
  if (!binding) return list[index];
  binding.device ??= tieOf(list[index]);
  if (!binding.device) return list[index];
  const position = positionOf(list, index, binding.device);
  if (position < 0) {
    binding.lost = true;
    return undefined;
  }
  if (position !== index) target.deviceIndex = position;
  binding.device = tieOf(list[position]) ?? binding.device;
  return list[position];
}

/** Ties a target now, or moves its indexes to where its track and device are. */
export function followTarget(song: any, target: BindableTarget): void {
  if (!song || target.type === "tempo" || target.type === "clip_launch" || target.type === "cue_jump") return;
  const track = boundTrack(song, target);
  if (track && target.type === "device_param") boundDevice(track, target);
}

/** True while the track or device of this target is not in the Set. */
export function isTargetLost(target: object): boolean {
  return bindings.get(target)?.lost ?? false;
}
