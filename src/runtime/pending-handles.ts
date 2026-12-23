// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// The Extension Host of Live 12.4 keeps every asynchronous call in one list
// until its answer comes, and looks at the handle of each entry whenever the
// Set changes. When the object of an entry is deleted before the answer, that
// look throws "Invalid object reference", the entry stays, and no later call
// of any object is answered again: the faders stop until Live restarts.
//
// The entry holds the handle object we passed, so each call gets a handle of
// its own here. A value is sent at the call; the list only waits for the
// answer, so changing the handle later writes nothing. When the host throws, the handles that no longer exist are
// pointed at the volume of the main track, which cannot be deleted, and the
// list moves again.

interface Handle { id: bigint }
type AnyFunction = (...args: any[]) => any;
type DataModel = Record<string, any>;

interface Pending {
  handle: Handle;
  /** Ends the call for whoever waits, when that is possible. */
  fail: ((reason: string) => void) | null;
  /** True for the calls that Live answers at once: a value read or written. */
  quick: boolean;
}

const LOST = "the object left the Set before Live answered";
const GRACE_MS = 1000;

const pending = new Set<Pending>();
let model: DataModel | null = null;

function isHandle(value: any): value is Handle {
  return typeof value === "object" && value !== null && typeof value.id === "bigint";
}

function failWith(name: string, callbacks: AnyFunction[]): Pending["fail"] {
  if (callbacks.length > 1) return (reason) => callbacks[callbacks.length - 1]!(reason);
  // The SDK passes the resolve of its promise: a rejected promise rejects it.
  if (name === "deviceParameterGetInternalValue") return (reason) => callbacks[0]!(Promise.reject(new Error(reason)));
  return null;
}

function guard(name: string, call: AnyFunction): AnyFunction {
  return (...args) => {
    const callbacks = args.filter((arg): arg is AnyFunction => typeof arg === "function");
    if (!isHandle(args[0]) || callbacks.length === 0) return call(...args);
    const entry: Pending = {
      handle: { id: args[0].id }, fail: failWith(name, callbacks), quick: name.startsWith("deviceParameter"),
    };
    const answered = (callback: AnyFunction): AnyFunction => (...answer) => {
      if (pending.delete(entry)) callback(...answer);
    };
    pending.add(entry);
    try {
      return call(entry.handle, ...args.slice(1).map((arg) => (typeof arg === "function" ? answered(arg) : arg)));
    } catch (error) {
      pending.delete(entry);
      throw error;
    }
  };
}

/** The activation of the host, with a data model whose pending calls can be released. */
export function guardActivation<T extends { initializeExtensionHost: AnyFunction }>(activation: T): T {
  const initializeExtensionHost = (...args: any[]) => {
    const host = activation.initializeExtensionHost(...args);
    const target: DataModel = host.dataModel;
    const guarded = new Map<PropertyKey, unknown>();
    // Calls of an earlier activation stay in the list of the host, so they stay here too.
    model = target;
    const dataModel = new Proxy({} as DataModel, {
      get(_, name) {
        if (!guarded.has(name)) {
          const value = target[name as string];
          guarded.set(name, typeof value === "function" ? guard(String(name), value.bind(target)) : value);
        }
        return guarded.get(name);
      },
    });
    return { ...host, dataModel };
  };
  return { ...activation, initializeExtensionHost };
}

function exists(handle: Handle): boolean {
  try {
    model!.getObjectIsOfClass(handle, "DeviceParameter");
    return true;
  } catch {
    return false;
  }
}

function anchorId(): bigint {
  const main = model!.songGetMainTrack(model!.rootGetSong(model!.getRoot()));
  return model!.mixerdeviceGetVolume(model!.trackGetMixerDevice(main)).id;
}

function release(entry: Pending, anchor: bigint): void {
  pending.delete(entry);
  entry.handle.id = anchor;
  entry.fail?.(LOST);
}

/**
 * Releases the calls whose object is gone and says how many. Called when the
 * host throws. The answers of that round are lost for the other calls too, so
 * a value that is still missing after a moment is given up as well.
 */
export function releaseLostCalls(): number {
  if (!model || pending.size === 0) return 0;
  const lost = [...pending].filter((entry) => !exists(entry.handle));
  if (lost.length === 0) return 0;
  const anchor = anchorId();
  for (const entry of lost) release(entry, anchor);
  const waiting = [...pending].filter((entry) => entry.quick);
  if (waiting.length > 0) {
    setTimeout(() => { for (const entry of waiting) if (pending.has(entry)) release(entry, anchor); }, GRACE_MS);
  }
  return lost.length;
}
