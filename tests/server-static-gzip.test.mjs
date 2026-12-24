// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// The phone page is fetched whole on every opening. Its text travels gzipped
// to a browser that asks for it, byte for byte the same once unpacked, and
// untouched to one that does not.

import test from "node:test";
import assert from "node:assert/strict";
import * as http from "node:http";
import * as zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";

process.env.RC_SURFACE_PORT = "16105";
// Sources under tsx have no bundle folder: static files come from ./static.
if (typeof globalThis.__dirname === "undefined") {
  globalThis.__dirname = path.join(process.cwd(), ".no-bundle");
}

const serverState = await import("../src/server/state.ts");
const { startServer, stopServer } = serverState;

function get(pathname, headers = {}) {
  return new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port: serverState.actualPort, path: pathname, headers }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    }).on("error", reject);
  });
}

test.before(async () => { await startServer(); });
test.after(async () => { await stopServer(); });

const onDisk = (relative) => fs.readFileSync(path.join(process.cwd(), "static", relative));

test("text of the phone page travels gzipped and unpacks to the file on disk", async () => {
  for (const file of ["phone-v3/app.js", "phone-v3/style.css", "phone-v3/index.html", "shared/i18n-catalog.js"]) {
    const res = await get(`/static/${file}`, { "Accept-Encoding": "gzip, deflate, br" });
    assert.equal(res.status, 200, file);
    assert.equal(res.headers["content-encoding"], "gzip", file);
    assert.match(String(res.headers["vary"]), /Accept-Encoding/i, file);
    assert.equal(res.headers["cache-control"], "no-store", file);
    const plain = onDisk(file);
    assert.ok(res.body.length < plain.length / 2, `${file} was not made smaller: ${res.body.length} of ${plain.length}`);
    assert.ok(zlib.gunzipSync(res.body).equals(plain), `${file} unpacks to something else`);
  }
});

test("the second request gets the same bytes", async () => {
  const first = await get("/static/phone-v3/controls.js", { "Accept-Encoding": "gzip" });
  const second = await get("/static/phone-v3/controls.js", { "Accept-Encoding": "gzip" });
  assert.equal(second.headers["content-encoding"], "gzip");
  assert.ok(first.body.equals(second.body));
});

test("a browser that does not ask for gzip, or refuses it, gets the file as it is", async () => {
  const plain = onDisk("phone-v3/app.js");
  for (const headers of [{}, { "Accept-Encoding": "identity" }, { "Accept-Encoding": "br, gzip;q=0" }, { "Accept-Encoding": "xgzip" }]) {
    const res = await get("/static/phone-v3/app.js", headers);
    assert.equal(res.headers["content-encoding"], undefined, JSON.stringify(headers));
    assert.ok(res.body.equals(plain), JSON.stringify(headers));
  }
  const weighted = await get("/static/phone-v3/app.js", { "Accept-Encoding": "br;q=1.0, gzip;q=0.8" });
  assert.equal(weighted.headers["content-encoding"], "gzip");
});

test("images and fonts are never compressed again", async () => {
  const res = await get("/static/phone-v3/icons/icon-192.png", { "Accept-Encoding": "gzip" });
  assert.equal(res.status, 200);
  assert.equal(res.headers["content-encoding"], undefined);
  assert.ok(res.body.equals(onDisk("phone-v3/icons/icon-192.png")));
});

test("a file changed on disk is served as it is now", async () => {
  const dir = path.join(process.cwd(), "static", "phone-v3");
  const name = `.gzip-probe-${process.pid}.js`;
  const file = path.join(dir, name);
  try {
    fs.writeFileSync(file, "// one\n" + "a".repeat(4000));
    const one = await get(`/static/phone-v3/${name}`, { "Accept-Encoding": "gzip" });
    assert.match(zlib.gunzipSync(one.body).toString(), /^\/\/ one/);
    fs.writeFileSync(file, "// two\n" + "b".repeat(5000));
    const two = await get(`/static/phone-v3/${name}`, { "Accept-Encoding": "gzip" });
    assert.match(zlib.gunzipSync(two.body).toString(), /^\/\/ two/);
    // The same length written later: only the time of the file tells them apart.
    fs.writeFileSync(file, "// six\n" + "b".repeat(5000));
    fs.utimesSync(file, new Date(), new Date(Date.now() + 5000));
    const six = await get(`/static/phone-v3/${name}`, { "Accept-Encoding": "gzip" });
    assert.match(zlib.gunzipSync(six.body).toString(), /^\/\/ six/);
  } finally { fs.rmSync(file, { force: true }); }
});

test("the kept copies do not grow with every spelling of a name", async () => {
  const before = process.memoryUsage().arrayBuffers + process.memoryUsage().external;
  for (let i = 0; i < 1200; i++) {
    const spelled = "style.css".replace(/[a-z]/g, (c, at) => ((i >> (at % 9)) & 1 ? c.toUpperCase() : c));
    const res = await get(`/static/phone-v3/${spelled}?n=${i}`, { "Accept-Encoding": "gzip" });
    if (res.status !== 200) return; // a file system that tells the spellings apart has nothing to keep
  }
  const grew = process.memoryUsage().arrayBuffers + process.memoryUsage().external - before;
  assert.ok(grew < 40 * 1024 * 1024, `the kept copies grew by ${Math.round(grew / 1048576)} MB`);
});
