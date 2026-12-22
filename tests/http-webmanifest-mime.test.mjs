import assert from "node:assert/strict";
import test from "node:test";
import * as server from "../src/server/http.ts";

test("LAN server maps .webmanifest to the manifest JSON content type", () => {
  assert.equal(server.MIME_TYPES?.[".webmanifest"], "application/manifest+json");
});
