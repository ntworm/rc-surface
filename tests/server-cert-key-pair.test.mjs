// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// The server key and its certificate are two files. A good certificate
// beside a damaged or foreign key used to be kept, and the HTTPS listener
// then refused to start on every try.
import assert from "node:assert/strict";
import test from "node:test";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import * as tls from "node:tls";
import { generateKeyPairSync } from "node:crypto";

import { setExtensionContext } from "../src/context.ts";
import { buildSnapshot, setNetworkSnapshot } from "../src/server/lan-candidates.ts";
import { httpsOptions, loadCerts } from "../src/server/cert.ts";

const nic = (address) => ({ address, netmask: "255.255.255.0", mac: "08:bf:b8:13:fa:7d", family: "IPv4", internal: false });
const signals = { defaultRouteIp: null, gateways: [], routeChecked: false };

async function startedOnce(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "rc-surface-keypair-"));
  setExtensionContext({ environment: { storageDirectory: dir } });
  setNetworkSnapshot(buildSnapshot({ Ethernet: [nic("192.168.100.16")] }, signals));
  t.after(async () => {
    setExtensionContext(null);
    setNetworkSnapshot(null);
    await fs.rm(dir, { recursive: true, force: true });
  });
  await loadCerts();
  return {
    keyPath: path.join(dir, "certs", "ableton-rc-server.key"),
    certPath: path.join(dir, "certs", "ableton-rc-server.crt"),
  };
}

const pairWorks = () => tls.createSecureContext({ key: httpsOptions.key, cert: httpsOptions.cert });

for (const [name, damage] of [
  ["half-written", (key) => key.subarray(0, 120)],
  ["empty", () => Buffer.alloc(0)],
  ["foreign", () => Buffer.from(generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }))],
]) {
  test(`a ${name} key beside a good certificate is replaced at the next start`, async (t) => {
    const { keyPath } = await startedOnce(t);
    await fs.writeFile(keyPath, damage(await fs.readFile(keyPath)));
    await loadCerts();
    assert.ok(httpsOptions, "the server has a certificate");
    assert.doesNotThrow(pairWorks);
    // What was saved is the pair in use.
    assert.deepEqual(await fs.readFile(keyPath), Buffer.from(httpsOptions.key));
  });
}

test("a good pair is kept as it is", async (t) => {
  const { keyPath, certPath } = await startedOnce(t);
  const before = [await fs.readFile(keyPath), await fs.readFile(certPath)];
  await loadCerts();
  assert.deepEqual([await fs.readFile(keyPath), await fs.readFile(certPath)], before);
  assert.doesNotThrow(pairWorks);
});
