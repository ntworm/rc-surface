// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
//
// The status card of the panel says which phone is connected and how long a
// command takes to reach this computer. It showed the browser signature of
// the phone, and for the latency the guess the browser makes about the
// internet connection instead of the round trip the phone measures.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const source = fs.readFileSync(path.join(import.meta.dirname, 'app.js'), 'utf8');
const pick = (name) => {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} is gone`);
  const end = source.indexOf('\n}\n', start);
  return source.slice(start, end + 2);
};
const context = {};
vm.runInNewContext(`${pick('phoneDeviceName')}\n${pick('phoneRoundTripMs')}\nthis.phoneDeviceName = phoneDeviceName; this.phoneRoundTripMs = phoneRoundTripMs;`, context);

test('the card names the phone, never its browser signature', () => {
  const android = 'Mozilla/5.0 (Linux; Android 15; SM-S931B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  assert.equal(context.phoneDeviceName({ user_agent: android }), 'Android');
  assert.equal(context.phoneDeviceName({ user_agent: iphone }), 'iPhone');
  assert.equal(context.phoneDeviceName({ user_agent: android, display_name: 'Gabriel' }), 'Gabriel');
  assert.equal(context.phoneDeviceName({ user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15' }), 'iPad / Mac');
  assert.equal(context.phoneDeviceName({ user_agent: 'curl/8' }), 'Connected Phone');
  assert.equal(context.phoneDeviceName({}), 'Connected Phone');
});

test('the latency is the round trip the phone measured, not the guess of its browser', () => {
  assert.equal(context.phoneRoundTripMs({ rtt: 100, pingRtt: 3 }), 3);
  assert.equal(context.phoneRoundTripMs({ rtt: 100, pingRtt: 0 }), 0);
  assert.equal(context.phoneRoundTripMs({ rtt: 100, pingRtt: null }), 100);
  assert.equal(context.phoneRoundTripMs({ rtt: null, pingRtt: null }), null);
  assert.equal(context.phoneRoundTripMs({}), null);
  assert.match(source, /phoneRoundTripMs\(network\)/);
  assert.match(source, /phoneDeviceName\(c\.client\)/);
});
