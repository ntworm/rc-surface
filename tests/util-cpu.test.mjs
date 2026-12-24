// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// This file is part of RC Surface, distributed under the
// PolyForm Noncommercial License 1.0.0. You may obtain a copy of
// the License at https://polyformproject.org/licenses/noncommercial/1.0.0
import test from "node:test";
import assert from "node:assert/strict";

// CPU sampling must remain bounded and portable across supported systems.
// Este teste deve falhar ATÉ o módulo existir e exportar `sampleCpuUsagePercent`.

test("src/util/cpu.ts module loads", async () => {
  const mod = await import("../src/util/cpu.ts");
  assert.equal(typeof mod.sampleCpuUsagePercent, "function");
});

test("sampleCpuUsagePercent returns number in [0, 1] after warmup", async () => {
  const { sampleCpuUsagePercent, resetCpuUsageSampleForTest } = await import("../src/util/cpu.ts");
  resetCpuUsageSampleForTest();
  // first call may need a second delta sample to settle — give it a tick.
  await new Promise((r) => setTimeout(r, 50));
  const v = sampleCpuUsagePercent();
  assert.ok(typeof v === "number");
  assert.ok(Number.isFinite(v), "should be finite");
  assert.ok(v >= 0 && v <= 1, "should be in [0,1] after clamp");
});

test("every core busy reads as the whole machine, whatever the core count", async () => {
  const { fileURLToPath } = await import("node:url");
  const { isolatedModule } = await import("./helpers/isolated-module.mjs");
  for (const cores of [1, 4, 24]) {
    const at = (user, idle) => Array.from({ length: cores }, () => ({ times: { user, nice: 0, sys: 0, idle, irq: 0 } }));
    let ticks = at(0, 0);
    const api = isolatedModule(fileURLToPath(new URL("../src/util/cpu.ts", import.meta.url)), { cpus: () => ticks });
    api.resetCpuUsageSampleForTest();
    api.sampleCpuUsagePercent();
    ticks = at(100, 0);
    assert.equal(api.sampleCpuUsagePercent(), 1, `${cores} busy cores`);
    ticks = at(150, 50);
    assert.equal(api.sampleCpuUsagePercent(), 0.5, `${cores} cores half busy`);
  }
});
