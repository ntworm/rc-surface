// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0

/**
 * What the mapping table makes of each control, for the surface that draws it.
 *
 * The host owns the mapping table; a phone only loads it when its MAP page is
 * open. Two things about a control cannot wait for that:
 *
 *   - a fader bound to pan is centred, not half open (`bipolarControls`);
 *   - a pad that only asks for actions has to fire on a touch
 *     (`actionControls`). A pad in mode A starts at zero and rises with the
 *     drag, so a tap sends nothing and the threshold of a Jump to Cue or a
 *     Trigger Note is never crossed.
 *
 * `shot`: every target is a one-shot request (Jump to Cue, Launch Clip). A
 * press is the whole gesture, whatever the pad mode.
 * `note`: every target is an action and at least one is a Trigger Note. The
 * pad keeps its mode (a latched or burst note is a musical choice); only the
 * touch level of mode A defaults to full.
 */
export type ActionKind = "shot" | "note";

export interface ControlRoles {
  bipolarControls: string[];
  actionControls: Record<string, ActionKind>;
}

function isShot(target: any): boolean {
  return target?.type === "cue_jump" || target?.type === "clip_launch";
}

function isNote(target: any): boolean {
  return target?.mode === "trigger_note";
}

export function controlRolesOf(mappings: ReadonlyMap<string, readonly any[]>): ControlRoles {
  const bipolarControls: string[] = [];
  const actionControls: Record<string, ActionKind> = {};
  for (const [control, targets] of mappings) {
    if (!targets || targets.length === 0) continue;
    if (targets.some((target) => target?.type === "mixer_pan")) bipolarControls.push(control);
    if (targets.every(isShot)) actionControls[control] = "shot";
    else if (targets.every((target) => isShot(target) || isNote(target))) actionControls[control] = "note";
  }
  return { bipolarControls, actionControls };
}
