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

interface Tie {
  id: string;
  name: string;
  /** Every handle that was in the list with it, or without it since it is gone. */
  others: Set<string | undefined>;
  /** Length of the list when `others` was read. */
  size: number;
}
interface Binding {
  /** Null on the main track, which cannot move. */
  track: Tie | null;
  device: Tie | null;
  lost: boolean;
}

const bindings = new WeakMap<object, Binding>();

function idOf(item: any): string | undefined {
  const id = item?.handle?.id;
  return id === undefined || id === null ? undefined : String(id);
}

function nameOf(item: any): string {
  return String(item?.name ?? "");
}

/** The tie of the item at a position, with what is needed to know it again. */
function tieAt(list: readonly any[], index: number): Tie | null {
  const id = idOf(list[index]);
  if (id === undefined) return null;
  return { id, name: nameOf(list[index]), others: new Set(Array.from(list, idOf)), size: list.length };
}

/**
 * The position of a tied item, or -1 when it is gone. The usual case, nothing
 * moved, reads one item. Undo brings an item back under a new handle: the only
 * item with the name is taken as the one that returned, but never one that was
 * already there beside it. Live renumbers the names it gives ("3-Audio"
 * becomes "2-Audio"), so a name alone may be that of the neighbour.
 */
function positionOf(list: readonly any[], index: number, tie: Tie): number {
  if (idOf(list[index]) === tie.id) return index;
  const ids = Array.from(list, idOf);
  const moved = ids.indexOf(tie.id);
  if (moved >= 0) return moved;
  const back = ids.flatMap((id, position) => !tie.others.has(id) && nameOf(list[position]) === tie.name ? [position] : []);
  if (back.length === 1) return back[0]!;
  for (const id of ids) tie.others.add(id);
  return -1;
}

/** The tie after an item was found: its name and neighbours may be new. */
function retie(list: readonly any[], position: number, index: number, tie: Tie): Tie {
  if (position !== index || idOf(list[position]) !== tie.id || list.length !== tie.size) return tieAt(list, position) ?? tie;
  tie.name = nameOf(list[position]);
  return tie;
}

function trackList(song: any, target: BindableTarget): readonly any[] {
  return (target.trackKind === "return" ? song?.returnTracks : song?.tracks) ?? [];
}

/** The first look at a target: its position is right by definition. */
function bindTrack(target: BindableTarget, list: readonly any[], index: number): any | undefined {
  const tie = tieAt(list, index);
  if (tie) bindings.set(target, { track: tie, device: null, lost: false });
  return list[index];
}

/** The track a target was mapped to, or undefined when it left the Set. */
export function boundTrack(song: any, target: BindableTarget): any | undefined {
  if (target.trackKind === "main") {
    const binding = bindings.get(target);
    if (binding) binding.lost = false;
    else bindings.set(target, { track: null, device: null, lost: false });
    return song?.mainTrack;
  }
  const list = trackList(song, target);
  const index = target.trackIndex ?? 0;
  const binding = bindings.get(target);
  if (!binding?.track) return bindTrack(target, list, index);
  const position = positionOf(list, index, binding.track);
  binding.lost = position < 0;
  if (binding.lost) return undefined;
  if (position !== index) target.trackIndex = position;
  binding.track = retie(list, position, index, binding.track);
  return list[position];
}

/** The device a target was mapped to, or undefined when it left its track. */
export function boundDevice(track: any, target: BindableTarget): any | undefined {
  const list: readonly any[] = track?.devices ?? [];
  const index = target.deviceIndex ?? 0;
  const binding = bindings.get(target);
  if (!binding) return list[index];
  binding.device ??= tieAt(list, index);
  if (!binding.device) return list[index];
  const position = positionOf(list, index, binding.device);
  if (position < 0) {
    binding.lost = true;
    return undefined;
  }
  if (position !== index) target.deviceIndex = position;
  binding.device = retie(list, position, index, binding.device);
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
