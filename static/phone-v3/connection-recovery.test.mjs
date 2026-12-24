import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function harness(t, shim = false, lunaPage = false) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const sockets = [], peers = [], events = {};
  const status = {};
  class Socket {
    static CONNECTING = 0; static OPEN = 1; static CLOSED = 3;
    readyState = 0;
    sent = [];
    constructor() { sockets.push(this); }
    send(data) { this.sent.push(JSON.parse(data)); }
    open() { this.readyState = 1; this.onopen(); }
    close(code = 1006) { this.readyState = 3; this.onclose?.({ code }); }
  }
  class Peer {
    constructor() { peers.push(this); }
    setRemoteDescription() { return new Promise(() => {}); }
    state(state) { this.connectionState = state; this.onconnectionstatechange(); }
    close() { this.closed = true; }
  }
  const listen = (name, fn) => { events[name] = fn; };
  const env = {
    WebSocket: Socket, RTCPeerConnection: Peer, Date, URLSearchParams,
    setTimeout, clearTimeout, setInterval, clearInterval,
    location: { protocol: 'https:', host: 'localhost', search: '' },
    document: { querySelector: () => null, getElementById: () => status,
      visibilityState: 'visible', addEventListener: listen },
    localStorage: { getItem: () => null }, navigator: {}, addEventListener: listen,
    dispatchEvent() {}, CustomEvent: class {}, fetch: async () => ({ ok: true }),
  };
  env.window = env;
  // The LUNA page loads its shim before the session, and the shim leaves this mark.
  if (lunaPage) env.__RC_SURFACE_PHONE_SHIM__ = true;
  const file = shim ? '../../src/addon/phone-shim.js' : 'modules/session.js';
  vm.runInNewContext(readFileSync(new URL(file, import.meta.url), 'utf8'), env);
  const phone = shim ? new env.WebSocket('/ws') : env.RCSurface.initSession();
  return { sockets, peers, events, status, phone, tick: ms => t.mock.timers.tick(ms) };
}

test('online preserves status, wake probes pong and replaces an unresponsive socket', t => {
  const { sockets, events, status, tick } = harness(t);
  sockets[0].open();
  status.textContent = 'healthy';
  events.online();
  assert.equal(status.textContent, 'healthy');
  events.focus();
  assert.equal(sockets[0].sent.at(-1).type, 'ping');
  sockets[0].onmessage({ data: '{"type":"pong","ts":0}' });
  tick(4000);
  assert.equal(sockets.length, 1);
  events.visibilitychange();
  tick(4000);
  assert.equal(sockets.length, 2);
  sockets[1].close(4009);
  events.pageshow();
  events.online();
  tick(60000);
  assert.equal(sockets.length, 2);
});

test('watchdog retires a hung connect even without close event and pageshow skips backoff', t => {
  const { sockets, events, tick } = harness(t);
  sockets[0].close = () => {};
  tick(5999);
  events.focus();
  assert.equal(sockets.length, 1);
  tick(1);
  tick(1000);
  assert.equal(sockets.length, 2);
  sockets[1].close();
  events.pageshow();
  assert.equal(sockets.length, 3);
  tick(3000);
  assert.equal(sockets.length, 3);
});

// What the status says of the wait before the next attempt, in seconds.
const waits = status => Number(/RETRY (\d+)s/.exec(status.textContent)?.[1]);

test('a session that just dropped is retried every few seconds, and slowly only after two minutes', t => {
  const { sockets, status, tick } = harness(t);
  const seen = [];
  let elapsed = 0;
  // The host is away: every attempt is refused at once.
  for (let attempt = 0; elapsed < 200_000; attempt++) {
    sockets.at(-1).close();
    const wait = waits(status);
    seen.push([elapsed, wait]);
    tick(wait * 1000);
    elapsed += wait * 1000;
    assert.equal(sockets.length, attempt + 2, 'one new attempt after each wait');
  }
  const early = seen.filter(([at]) => at < 110_000).map(([, wait]) => wait);
  assert.deepEqual(early.slice(0, 4), [1, 2, 4, 4]);
  assert.ok(early.every(wait => wait <= 4), 'a recent drop never waits more than four seconds: ' + early);
  assert.equal(seen.at(-1)[1], 30, 'an old drop goes back to the slow pace: ' + seen.map(([, wait]) => wait));
});

test('a hello ends the drop: the next one is retried often again', t => {
  const { sockets, status, tick } = harness(t);
  for (let elapsed = 0; elapsed < 200_000;) { sockets.at(-1).close(); const wait = waits(status); tick(wait * 1000); elapsed += wait * 1000; }
  const socket = sockets.at(-1);
  socket.open();
  socket.onmessage({ data: '{"type":"hello","client_id":"abcdefgh-1","role":"controller"}' });
  socket.close();
  assert.equal(waits(status), 1);
  tick(1000);
  sockets.at(-1).close();
  tick(2000);
  sockets.at(-1).close();
  assert.equal(waits(status), 4);
});

test('a finger on a disconnected page tries now, once a second at most, and never on a live or replaced session', t => {
  const { sockets, events, status, tick } = harness(t);
  for (let elapsed = 0; elapsed < 200_000;) { sockets.at(-1).close(); const wait = waits(status); tick(wait * 1000); elapsed += wait * 1000; }
  sockets.at(-1).close();
  assert.equal(waits(status), 30);
  const before = sockets.length;
  events.pointerdown();
  assert.equal(sockets.length, before + 1, 'the touch did not bring the attempt forward');
  events.pointerdown();
  assert.equal(sockets.length, before + 1, 'a touch while the attempt runs opens nothing');
  sockets.at(-1).close();
  assert.equal(waits(status), 1, 'the touch restarts the quick pace');
  events.pointerdown();
  assert.equal(sockets.length, before + 1, 'two attempts inside one second');
  tick(1000);
  assert.equal(sockets.length, before + 2);
  const live = sockets.at(-1);
  live.open();
  live.onmessage({ data: '{"type":"hello","client_id":"abcdefgh-1","role":"controller"}' });
  tick(5000);
  events.pointerdown();
  assert.equal(sockets.length, before + 2, 'a touch on a connected page opens nothing');
  live.close(4009);
  tick(5000);
  events.pointerdown();
  assert.equal(sockets.length, before + 2, 'a replaced session stays replaced');
});

test('on the LUNA page an attempt keeps the fifteen seconds its peer connection may need', t => {
  const { sockets, tick } = harness(t, false, true);
  sockets[0].close = () => {};
  tick(14999);
  assert.equal(sockets.length, 1, 'the attempt was given up before the shim could finish');
  tick(1);
  tick(1000);
  assert.equal(sockets.length, 2);
});

test('a host that opens and closes before its hello does not restart the wait at one second', t => {
  const { sockets, status, tick } = harness(t);
  const seen = [];
  for (let elapsed = 0; elapsed < 400_000;) {
    const socket = sockets.at(-1);
    socket.open();
    socket.close();
    const wait = waits(status);
    seen.push(wait);
    tick(wait * 1000);
    elapsed += wait * 1000;
  }
  assert.deepEqual(seen.slice(0, 4), [1, 2, 4, 4]);
  assert.equal(seen.at(-1), 30, 'a refused session is retried slowly in the end: ' + seen.slice(-6));
});

test('the network coming back restarts the quick pace', t => {
  const { sockets, events, status, tick } = harness(t);
  for (let elapsed = 0; elapsed < 200_000;) { sockets.at(-1).close(); const wait = waits(status); tick(wait * 1000); elapsed += wait * 1000; }
  sockets.at(-1).close();
  assert.equal(waits(status), 30);
  const before = sockets.length;
  events.online();
  assert.equal(sockets.length, before + 1);
  sockets.at(-1).close();
  assert.equal(waits(status), 1);
});

test('the pages are told whether the socket that closed had ever opened', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const sockets = [], closes = [];
  class Socket {
    static CONNECTING = 0; static OPEN = 1; static CLOSED = 3;
    readyState = 0;
    constructor() { sockets.push(this); }
    send() {}
    open() { this.readyState = 1; this.onopen(); }
    close(code = 1006) { this.readyState = 3; this.onclose?.({ code }); }
  }
  class Custom { constructor(type, init) { this.type = type; this.detail = init?.detail; } }
  const env = {
    WebSocket: Socket, Date, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval,
    location: { protocol: 'https:', host: 'localhost', search: '' },
    document: { querySelector: () => null, getElementById: () => ({}), visibilityState: 'visible', addEventListener() {} },
    localStorage: { getItem: () => null }, navigator: {}, addEventListener() {},
    dispatchEvent(event) { if (event.type === 'ableton-rc:phone-ws-close') closes.push(event.detail); },
    CustomEvent: Custom, fetch: async () => ({ ok: true, json: async () => ({}) }),
  };
  env.window = env;
  vm.runInNewContext(readFileSync(new URL('modules/session.js', import.meta.url), 'utf8'), env);
  env.RCSurface.initSession();
  sockets[0].close();
  assert.equal(closes.at(-1).opened, false, 'an attempt that never opened');
  t.mock.timers.tick(1000);
  sockets[1].open();
  sockets[1].close();
  assert.equal(closes.at(-1).opened, true, 'a socket that had opened');
  const map = readFileSync(new URL('mapping-mode.js', import.meta.url), 'utf8');
  assert.match(map, /phone-ws-close', onPhoneSocketClosed\);/);
  assert.match(map, /function onPhoneSocketClosed\(event\) \{[\s\S]{0,220}event\?\.detail\?\.opened === false\) return;/,
    'MAP keeps its instruction when an attempt that never opened fails');
});
