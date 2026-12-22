import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function harness(t, shim = false) {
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
  tick(14999);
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
