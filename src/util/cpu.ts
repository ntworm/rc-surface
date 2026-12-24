// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0
/**
 * CPU usage sampling for the Connect tab server-CPU bar (v0.4.20+).
 *
 * Public API:
 *   sampleCpuUsagePercent(): number   // returns [0, 1]
 *   resetCpuUsageSampleForTest(): void  // resets internal deltas
 *
 * Implementation: capture total + idle CPU ticks across calls via os.cpus()
 * and compute the delta between samples. Normalized by logical core count
 * (clamp at 1.0). On a single-core machine, 100% busy is 1.0.
 *
 * The first call after reset returns 0 because no delta exists; callers
 * should let the loop tick once and read on subsequent calls.
 */
import { cpus } from "node:os";

interface CpuSample {
  idle: number;
  total: number;
  at: number;  // ms timestamp (informational only, not used for math)
}

let lastSample: CpuSample | null = null;

function snapshot(): CpuSample {
  const cpusInfo = cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpusInfo) {
    idle += cpu.times.idle;
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq;
  }
  return { idle, total, at: Date.now() };
}

export function resetCpuUsageSampleForTest(): void {
  lastSample = null;
}

/**
 * Returns fractional CPU usage in [0, 1].
 *
 * First call after reset returns 0 (no delta available).
 * Subsequent calls return the busy fraction of the whole machine since the
 * previous call (every core busy is 1), clamped to [0, 1].
 */
export function sampleCpuUsagePercent(): number {
  const cur = snapshot();
  if (lastSample === null) {
    lastSample = cur;
    return 0;
  }
  const prev = lastSample;
  lastSample = cur;

  const deltaTotal = cur.total - prev.total;
  const deltaIdle = cur.idle - prev.idle;
  if (deltaTotal <= 0) return 0;

  // Both deltas are sums over the cores, so their ratio is already the
  // average of the machine: dividing it by the core count once more made a
  // busy 24-core machine read 2%.
  const perCore = 1 - deltaIdle / deltaTotal;
  // Clamp: a noisy single-tick sample can occasionally exceed 1 due to
  // tick count rounding; the public contract is [0, 1].
  if (!Number.isFinite(perCore)) return 0;
  if (perCore <= 0) return 0;
  if (perCore >= 1) return 1;
  return perCore;
}
