// Regression: a socket that opened but never received the `hello` left the phone dead until a reload.
// Opening cancelled the connect watchdog and the heartbeat only runs once a client id exists, so nothing
// ever closed the socket. The LUNA add-on sends application messages on a data channel that does not
// retransmit (src/addon/main.ts createPeer), so one lost packet on a weak Wi-Fi is one lost hello.
// The page now waits a bounded time for the hello after open, then retires the socket and reconnects.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const source = fs.readFileSync(path.join(import.meta.dirname, 'modules/session.js'), 'utf8');

/** session.js with a virtual clock, so ten minutes pass in a loop. */
function loadSession() {
  let now = 1_000_000;
  let seq = 0;
  const timers = new Map();
  const sockets = [];
  const status = { textContent: '', className: '', title: '' };
  class Socket {
    static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
    constructor(url) { this.url = url; this.readyState = Socket.CONNECTING; this.sent = []; sockets.push(this); }
    send(data) { this.sent.push(JSON.parse(data)); }
    close() {
      if (this.readyState === Socket.CLOSED) return;
      this.readyState = Socket.CLOSED;
      this.onclose?.({ code: 1006 });
    }
  }
  const context = {
    fetch: () => Promise.reject(new Error('offline')),
    navigator: { onLine: true },
    location: { protocol: 'https:', host: 'hub.example', search: '?room=abc' },
    document: { getElementById: (id) => (id === 'status' ? status : null), addEventListener() {}, visibilityState: 'visible' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    PhoneIdentity: { load: () => 'phone-1', persist() {} },
    WebSocket: Socket,
    URLSearchParams,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    dispatchEvent() {}, addEventListener() {},
    Date: { now: () => now },
    setTimeout(cb, ms) { seq += 1; timers.set(seq, { cb, at: now + (ms || 0) }); return seq; },
    clearTimeout(id) { timers.delete(id); },
    setInterval(cb, ms) { seq += 1; timers.set(seq, { cb, at: now + ms, every: ms }); return seq; },
    clearInterval(id) { timers.delete(id); },
    console: { error() {}, log() {}, warn() {} },
  };
  context.window = context;
  vm.runInNewContext(source, context, { filename: 'session.js' });
  function advance(ms) {
    const end = now + ms;
    for (;;) {
      let next = null;
      for (const [id, timer] of timers) if (timer.at <= end && (!next || timer.at < next.timer.at)) next = { id, timer };
      if (!next) break;
      now = next.timer.at;
      if (next.timer.every) next.timer.at += next.timer.every; else timers.delete(next.id);
      next.timer.cb();
    }
    now = end;
  }
  return { context, sockets, status, advance };
}

test('control: a session whose hello arrived and then goes silent is closed and reconnected', () => {
  const page = loadSession();
  page.context.RCSurface.initSession();
  const socket = page.sockets[0];
  socket.readyState = 1; socket.onopen();
  socket.onmessage({ data: JSON.stringify({ type: 'hello', client_id: 'phone-1', role: 'controller', controlStreamVersion: 1 }) });
  page.advance(60_000);
  assert.ok(page.sockets.length > 1, 'the heartbeat closed the silent socket and a new one was opened');
});

test('a socket that opens but never receives the hello is retired and the page reconnects', () => {
  const page = loadSession();
  page.context.RCSurface.initSession();
  const socket = page.sockets[0];
  socket.readyState = 1; socket.onopen();
  // The hello is lost. Nothing else ever arrives on this socket.
  page.advance(10 * 60_000);
  assert.equal(page.context.getPhoneClientId(), null, 'no handshake happened');
  assert.ok(
    page.sockets.length > 1 || socket.readyState === 3,
    `after 10 minutes without a hello the page still waits on the first socket: sockets=${page.sockets.length}, `
      + `readyState=${socket.readyState}, pings sent=${socket.sent.filter((m) => m.type === 'ping').length}, `
      + `status=${JSON.stringify(page.status.textContent)}`,
  );
});

test('a hello that arrives in time cancels the deadline: the socket is kept', () => {
  const page = loadSession();
  page.context.RCSurface.initSession();
  const socket = page.sockets[0];
  socket.readyState = 1; socket.onopen();
  page.advance(3000);
  socket.onmessage({ data: JSON.stringify({ type: 'hello', client_id: 'phone-1', role: 'controller', controlStreamVersion: 1 }) });
  // Keep the heartbeat fed so only the handshake deadline could close this socket.
  for (let elapsed = 0; elapsed < 30_000; elapsed += 1000) {
    page.advance(1000);
    socket.onmessage({ data: JSON.stringify({ type: 'pong', ts: 0 }) });
  }
  assert.equal(page.sockets.length, 1, 'no second socket was opened');
  assert.equal(socket.readyState, 1, 'the handshaken socket stays open');
});

test('a socket retired for a missing hello is replaced by exactly one new socket', () => {
  const page = loadSession();
  page.context.RCSurface.initSession();
  const socket = page.sockets[0];
  socket.readyState = 1; socket.onopen();
  page.advance(12_000); // past the deadline, the heartbeat tick that enforces it and the first retry delay
  assert.equal(socket.readyState, 3, 'the silent socket was closed');
  assert.equal(page.sockets.length, 2, 'one reconnect, not two');
  // A socket that closes on its own before the deadline leaves nothing behind to retire its successor.
  const second = page.sockets[1];
  second.readyState = 1; second.onopen();
  second.close();
  // The second wait: only a hello brings the wait back to one second.
  page.advance(2500);
  const third = page.sockets[2];
  assert.ok(third, 'the normal retry opened the next socket');
  third.readyState = 1; third.onopen();
  third.onmessage({ data: JSON.stringify({ type: 'hello', client_id: 'phone-1', role: 'controller', controlStreamVersion: 1 }) });
  page.advance(4000);
  assert.equal(third.readyState, 1, 'the deadline of the closed socket did not fire on the new one');
});

test('heartbeat reconnects even when close hangs in CLOSING', () => {
  const page = loadSession();
  page.context.RCSurface.initSession();
  const socket = page.sockets[0];
  socket.readyState = 1;
  socket.onopen();
  socket.onmessage({ data: JSON.stringify({ type: 'hello', client_id: 'phone-1', role: 'controller' }) });
  socket.close = () => { socket.readyState = 2; };
  page.advance(60_000);
  assert.ok(page.sockets.length > 1);
});
