// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";
import { URL } from "node:url";

test("phone manifest requests landscape fullscreen and preserves the installed URL", () => {
  const manifest = JSON.parse(readFileSync(new URL("manifest.webmanifest", import.meta.url), "utf8"));
  for (const key of ["start_url", "scope", "id"]) {
    assert.equal(Object.hasOwn(manifest, key), false, key);
  }
  assert.equal(manifest.name, "RC Surface");
  assert.equal(manifest.short_name, "RC Surface");
  assert.equal(manifest.display, "fullscreen");
  assert.deepEqual(manifest.display_override, ["fullscreen", "standalone"]);
  assert.equal(manifest.orientation, "landscape");
  assert.equal(manifest.background_color, "#0a0a0c");
  assert.equal(manifest.theme_color, "#0a0a0c");
});

test("phone icons match their declared PNG dimensions and purposes", () => {
  const { icons } = JSON.parse(readFileSync(new URL("manifest.webmanifest", import.meta.url), "utf8"));
  assert.deepEqual(icons, [
    { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ]);
  for (const { src, sizes } of icons) {
    const png = readFileSync(new URL(src, import.meta.url));
    assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a", src);
    assert.equal(png.readUInt32BE(8), 13, src);
    assert.equal(png.toString("ascii", 12, 16), "IHDR", src);
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
  }
});

test("phone head links local install assets and enables home screen mode", () => {
  const head = readFileSync(new URL("index.html", import.meta.url), "utf8").split("</head>")[0];
  for (const [rel, href, extra] of [["manifest", "manifest.webmanifest", ' crossorigin="use-credentials"'], ["apple-touch-icon", "icons/apple-touch-icon.png", ""]]) {
    assert.ok(head.includes(`<link rel="${rel}" href="${href}"${extra}>`), rel);
    assert.ok(statSync(new URL(href, import.meta.url)).isFile(), href);
  }
  assert.match(head, /<meta name="viewport" content="[^"]*viewport-fit=cover/);
  for (const [name, content] of [
    ["apple-mobile-web-app-capable", "yes"],
    ["mobile-web-app-capable", "yes"],
    ["apple-mobile-web-app-status-bar-style", "black-translucent"],
    ["apple-mobile-web-app-title", "RC Surface"],
  ]) {
    assert.ok(head.includes(`<meta name="${name}" content="${content}">`), name);
  }
});

test("phone favicon matches the install icon and landing Apple Touch artwork", () => {
  const local = name => readFileSync(new URL(name, import.meta.url));
  const html = local("index.html").toString();
  assert.match(html, /<link rel="icon" type="image\/png" sizes="192x192" href="icons\/icon-192\.png">/);
  const apple = local("icons/apple-touch-icon.png");
  assert.equal(apple.readUInt32BE(16), 180);
  assert.equal(apple.readUInt32BE(20), 180);
  assert.deepEqual(apple, local("../../docs/apple-touch-icon.png"));
});
