// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// modules/session.js — WebSocket session management for RC Surface phone client.
// Extracted from app.js. Manages WS lifecycle, reconnect, heartbeat, and phone commands.
// Exposes window.RCSurface.initSession(options) and the sendPhoneCommand public API.

(function () {
  'use strict';
  const T = (key, fallback) => window.RcSurfaceI18n?.t(key) ?? fallback;

  window.RCSurface = window.RCSurface || {};

  const PING_MS = 5000;
  const HEARTBEAT_TIMEOUT_MS = 12000;
  // The hello travels once and the LUNA add-on sends it on a channel that does
  // not retransmit. An open socket that stays without it is retired by the
  // heartbeat tick, so the deadline is met within one PING_MS.
  const HELLO_TIMEOUT_MS = 8000;
  // Mirrors SESSION_REPLACED_CODE in src/server/ws.ts.
  const SESSION_REPLACED_CODE = 4009;
  // A session that just dropped is retried often: a Wi-Fi hiccup or a host
  // that restarts is back within seconds, and a phone on a stage must not sit
  // out half a minute after it. Past the window the old slow pace returns, so
  // a phone forgotten on a table does not knock on a closed door all night.
  const FAST_RETRY_WINDOW_MS = 120_000;
  const FAST_RETRY_MAX_MS = 4000;
  const SLOW_RETRY_MAX_MS = 30_000;
  // How long one attempt may stay without opening. A socket to a computer on
  // the same network opens in a fraction of a second; the LUNA page negotiates
  // a peer connection through its shim and keeps the longer deadline.
  const CONNECT_TIMEOUT_MS = window.__RC_SURFACE_PHONE_SHIM__ ? 15_000 : 6000;
  // A finger on a disconnected page asks for the session back, at most this often.
  const TOUCH_RETRY_MS = 1000;

  // ── Private session state ──────────────────────────────────────────────────
  let ws = null;
  let clientId = null;
  let clientRole = 'viewer';
  let reconnectDelay = 1000;
  let reconnectTimer = null;
  // When the session was last known to be wanted and missing: the drop, or
  // the last sign that somebody is looking at the page.
  let downSince = 0;
  let lastTouchRetryAt = 0;
  let connectStarted = 0;
  let wakeTimer = null;
  let replaced = false;
  let lastPongAt = 0;
  let openedAt = 0;
  let mappingModeActive = false;
  let telemetryThrottleUntil = 0;

  const phoneCommandCallbacks = new Map();
  let phoneCommandSeq = 0;

  // Callbacks wired by app.js via initSession()
  let _onOpen = null;
  let _onMessage = null;
  let _onClose = null;

  // ── Internal helpers ───────────────────────────────────────────────────────

  function dispatchPhoneEvent(name, detail = {}) {
    if (typeof CustomEvent !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(name, { detail }));
    } else if (typeof window.dispatchEvent === 'function') {
      try { window.dispatchEvent({ type: name, detail }); } catch {}
    }
  }

  function failPendingPhoneCommands(error) {
    for (const [id, cb] of phoneCommandCallbacks.entries()) {
      const response = { id, ok: false, error };
      try { if (typeof cb === 'function') cb(response); } catch {}
      dispatchPhoneEvent('ableton-rc:phone-command-response', { id, response });
    }
    phoneCommandCallbacks.clear();
  }

  function handlePhoneCommandResponse(msg) {
    if (!msg || typeof msg.id !== 'string') return false;
    if (!msg.id.startsWith('phone-map-')) return false;
    const cb = phoneCommandCallbacks.get(msg.id);
    phoneCommandCallbacks.delete(msg.id);
    if (typeof cb === 'function') cb(msg);
    dispatchPhoneEvent('ableton-rc:phone-command-response', { id: msg.id, response: msg });
    return true;
  }

  function setStatus(text, cls) {
    // The pages show that nothing they hold reaches the host. An attempt in
    // progress (no class) keeps what the last real status said.
    if (cls) document.body?.classList?.toggle('rc-offline', cls !== 'connected');
    const el = document.getElementById('status');
    if (!el) return;
    // Hide placeholder during handshake; show only real status
    if (cls === '' && text === '\u26A1 ...') {
      el.textContent = '';
      el.className = 'status status-empty';
      el.title = '';
      return;
    }
    el.textContent = text;
    el.className = 'status ' + (cls || '');
    el.title = cls === 'connected' ? T('session.rename', 'Tap to rename') : '';
  }

  // A server that refuses an upgrade destroys the socket, so the browser only
  // ever reports "WebSocket connection failed" with code 1006 and no reason.
  // Ask the server directly why, and put the answer on screen — otherwise the
  // user is left with "RETRY 30s" and nothing to act on.
  let failureProbeInFlight = false;
  function probeConnectionFailure() {
    if (failureProbeInFlight || typeof fetch !== 'function') return;
    failureProbeInFlight = true;
    const search = window.location && window.location.search ? window.location.search : '';
    const token = typeof URLSearchParams !== 'undefined' ? new URLSearchParams(search).get('token') : null;
    const url = '/diag/echo' + (token ? '?token=' + encodeURIComponent(token) : '');
    // POST on purpose: browsers omit the Origin header on same-origin GETs, so
    // only a POST reproduces the header set the refused upgrade carried.
    Promise.resolve(fetch(url, {
      method: 'POST',
      cache: 'no-store',
      body: '{}',
      headers: { 'Content-Type': 'text/plain' },
    }))
      .then((res) => res.json())
      .then((info) => {
        const check = info && info.originCheck;
        if (check && check.ok === false) {
          console.error('[RC Surface] server refused this origin:', check);
          setStatus(`⚠ ORIGIN REJECTED: ${check.reason}`, 'stale');
        } else if (info && info.lastUpgradeRejection) {
          console.error('[RC Surface] last upgrade rejection:', info.lastUpgradeRejection);
        }
      })
      .catch((err) => {
        console.error('[RC Surface] connection diagnostic failed:', err);
      })
      .then(() => { failureProbeInFlight = false; });
  }

  // The next attempt is booked and the delay after it doubles, up to the cap
  // of the moment: short while the drop is recent, long after that.
  function scheduleRetry() {
    const now = Date.now();
    if (!downSince || now < downSince) downSince = now;
    const cap = now - downSince < FAST_RETRY_WINDOW_MS ? FAST_RETRY_MAX_MS : SLOW_RETRY_MAX_MS;
    reconnectDelay = Math.min(reconnectDelay, cap);
    setStatus(`\u21bb RETRY ${(reconnectDelay / 1000).toFixed(0)}s`, 'disconnected');
    reconnectTimer = setTimeout(connect, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 2, cap);
  }

  // Somebody is at the page: try now, and keep trying often for a while.
  function retryNow() {
    downSince = Date.now();
    reconnectDelay = 1000;
    connect();
  }

  // Native close may hang. Use the same cleanup even without a close event.
  function retire(socket) {
    socket.close();
    if (ws === socket) socket.onclose({ code: 1006 });
  }

  function wake() {
    if (replaced) return;
    const socket = ws;
    if (socket?.readyState === WebSocket.OPEN) {
      if (wakeTimer !== null) return;
      wakeTimer = setTimeout(() => {
        wakeTimer = null;
        if (ws !== socket) return;
        retire(socket);
        retryNow();
      }, 4000);
      socket.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
      return;
    }
    if (socket?.readyState === WebSocket.CONNECTING) {
      if (Date.now() - connectStarted < CONNECT_TIMEOUT_MS) return;
      retire(socket);
    }
    retryNow();
  }

  function connect() {
    if (replaced) return;
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    // `navigator.onLine` only reports general internet connectivity.  RC
    // Surface intentionally runs on a local LAN, so a Wi-Fi network without
    // internet can still reach the Live server.  Never gate a local WebSocket
    // attempt on this browser hint; let the socket itself determine whether
    // the host/port is reachable and use its normal bounded retry path.
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;

    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const host = window.location.host;
    const stored = window.PhoneIdentity?.load() || null;
    const search = typeof window !== 'undefined' && window.location ? window.location.search : '';
    const token = typeof URLSearchParams !== 'undefined' ? new URLSearchParams(search).get('token') : null;
    let url = `${proto}://${host}/ws` + (stored ? `?client_id=${encodeURIComponent(stored)}` : '');
    if (token) url += (url.includes('?') ? '&' : '?') + `token=${encodeURIComponent(token)}`;

    let socket;
    try {
      socket = new WebSocket(url);
    } catch (err) {
      // Browsers can reject the constructor synchronously (for example when
      // a self-signed certificate has not been accepted yet). Treat that as
      // a normal disconnected state and schedule the same bounded retry used
      // by onclose; never dereference a half-created socket below.
      ws = null;
      window.phoneWs = null;
      console.error('[RC Surface] WebSocket instantiation error:', err);
      scheduleRetry();
      if (typeof _onClose === 'function') _onClose();
      return;
    }
    ws = socket;
    connectStarted = Date.now();
    const watchdog = socket.readyState === WebSocket.CONNECTING ? setTimeout(() => {
      if (ws === socket && socket.readyState === WebSocket.CONNECTING) retire(socket);
    }, CONNECT_TIMEOUT_MS) : null;
    window.phoneWs = socket;
    // Whether this attempt ever opened: an attempt that never did is not a
    // session that was lost, and the pages are told which of the two closed.
    let opened = false;
    setStatus('\u26A1 ...', '');

    socket.onopen = () => {
      // A socket that was already replaced can still deliver its queued
      // events. The current session owns the page: an event of a retired
      // socket is ignored before it can send, persist or notify.
      if (ws !== socket) return;
      clearTimeout(watchdog);
      opened = true;
      openedAt = Date.now();
      const storedId = window.PhoneIdentity?.load() || null;
      const displayName = localStorage.getItem('ableton-rc:display_name') || '';
      socket.send(JSON.stringify({ type: 'resume', client_id: storedId || null, display_name: displayName || undefined, ts: Date.now() }));
      lastPongAt = Date.now();
      dispatchPhoneEvent('ableton-rc:phone-ws-open', { clientId: storedId || null });
      if (typeof _onOpen === 'function') _onOpen({ clientId: storedId });
    };

    socket.onmessage = (e) => {
      // Same rule as onopen: a retired socket never answers a command, never
      // claims the session and never announces a client id.
      if (ws !== socket) return;
      try {
        const msg = JSON.parse(e.data);
        if (handlePhoneCommandResponse(msg)) return;

        if (msg.type === 'pong') {
          clearTimeout(wakeTimer);
          wakeTimer = null;
          const rtt = Date.now() - msg.ts;
          lastPongAt = Date.now();
          if (window.state && window.state.sensors) window.state.sensors.network.rtt = rtt;
          // The connection API owns `rtt` with the browser estimate, so the
          // real round trip gets its own field for the control frames.
          if (window.state?.sensors?.network) window.state.sensors.network.pingRtt = rtt;
          return;
        }

        if (msg.type === 'hello') {
          clientId = msg.client_id;
          // Only a hello ends a drop. A host that opens and closes again
          // before it (a refused session, an expired licence) keeps the
          // growing wait, where an open alone would restart it at a second.
          downSince = 0;
          reconnectDelay = 1000;
          clientRole = msg.role || 'viewer';
          socket.controlStreamVersion = msg.controlStreamVersion === 1 ? 1 : 0;
          if (window.state) window.state.role = msg.role || 'viewer';
          dispatchPhoneEvent('ableton-rc:phone-client-id', { clientId, role: msg.role || 'viewer' });
          window.PhoneIdentity?.persist(clientId);
          const name = localStorage.getItem('ableton-rc:display_name') || clientId.slice(0, 8);
          if (msg.tokenStatus === 'stale') {
            // The socket is open, but the token this page was loaded with no
            // longer exists - it was an admin token from an earlier run, or
            // the stored controller token was deleted.
            // The session works as a viewer, so transport, pads and knobs are
            // all rejected. Say that plainly instead of showing a healthy
            // "connected" badge the user cannot act on.
            setStatus(T('session.expired', '⚠ SESSION EXPIRED — RESCAN QR'), 'stale');
          } else {
            const roleLabel = msg.role === 'viewer' ? ' (' + T('session.viewer', 'Viewer') + ')' : '';
            setStatus(`\u26A1 ${name}${roleLabel}`, 'connected');
          }
          const savedName = localStorage.getItem('ableton-rc:display_name');
          if (savedName && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'set_display_name', client_id: clientId, display_name: savedName }));
          }
        }

        if (typeof _onMessage === 'function') _onMessage(msg, { clientId, ws });
      } catch { /* ignore parse errors */ }
    };

    socket.onclose = (event) => {
      if (ws !== socket) return;
      clearTimeout(watchdog);
      clearTimeout(wakeTimer);
      wakeTimer = null;
      const neverHandshook = clientId === null;
      ws = null;
      window.phoneWs = null;

      // 4009: another connection claimed this client_id. Every tab of the same
      // origin shares it (localStorage + cookie), so reconnecting here would
      // evict whichever tab just took over \u2014 and it would evict us straight
      // back, trading the session once a second for as long as both stay open.
      // Stop, and say so, instead of retrying into a tug of war.
      if (event && event.code === SESSION_REPLACED_CODE) {
        replaced = true;
        clientId = null;
        failPendingPhoneCommands('Session moved to another tab or device');
        if (typeof window.resetTransientControls === 'function') window.resetTransientControls();
        setStatus(T('session.replaced', '⏸ ANOTHER TAB TOOK CONTROL — RELOAD'), 'stale');
        dispatchPhoneEvent('ableton-rc:phone-ws-close', { replaced: true });
        if (typeof _onClose === 'function') _onClose();
        return;
      }

      scheduleRetry();
      // Closing before a single `hello` arrived means the upgrade itself was
      // refused, not that a working session dropped. Find out why.
      if (neverHandshook) probeConnectionFailure();
      clientId = null;
      failPendingPhoneCommands('Connection closed before command response');
      if (typeof window.resetTransientControls === 'function') window.resetTransientControls();
      dispatchPhoneEvent('ableton-rc:phone-ws-close', { opened });
      if (typeof _onClose === 'function') _onClose();
    };

    socket.onerror = () => { /* onclose fires next */ };
  }

  function startHeartbeat() {
    // A tab in the background runs its timers about once a minute. A tick that
    // arrives late proves only that the page was throttled, so it pings and
    // waits for the next tick instead of closing a healthy socket; the server
    // still drops a dead connection with its own protocol ping.
    let lastTickAt = Date.now();
    setInterval(() => {
      const now = Date.now();
      const late = now - lastTickAt > 2 * PING_MS;
      lastTickAt = now;
      // Open is not connected yet: without a hello there is no client id, no
      // ping below, and nothing else would ever close this socket. Retiring
      // it goes through the same close and back-off as any dropped session.
      if (ws && ws.readyState === WebSocket.OPEN && !clientId && now - openedAt > HELLO_TIMEOUT_MS) {
        retire(ws);
        return;
      }
      if (ws && ws.readyState === WebSocket.OPEN && clientId) {
        if (!late && lastPongAt && now - lastPongAt > HEARTBEAT_TIMEOUT_MS) {
          setStatus('\u25cf CONNECTION LOST', 'disconnected');
          retire(ws);
          return;
        }
        ws.send(JSON.stringify({ type: 'ping', ts: now }));
      }
    }, PING_MS);
  }

  // ── Public window APIs (backward-compatible) ───────────────────────────────

  window.isPhoneMappingModeActive = () => mappingModeActive;
  window.setPhoneMappingModeActive = (active) => {
    mappingModeActive = !!active;
    if (!mappingModeActive) telemetryThrottleUntil = 0;
  };
  window.throttlePhoneTelemetry = (durationMs = 1500) => {
    telemetryThrottleUntil = Math.max(telemetryThrottleUntil, Date.now() + durationMs);
  };
  window.getPhoneClientId = () => clientId;
  window.sendPhoneCommand = (cmd, args = {}, cb) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      const response = { ok: false, error: 'Not connected to server' };
      if (typeof cb === 'function') cb(response);
      dispatchPhoneEvent('ableton-rc:phone-command-response', { response });
      return false;
    }
    phoneCommandSeq += 1;
    const id = `phone-map-${phoneCommandSeq}`;
    if (typeof cb === 'function') phoneCommandCallbacks.set(id, cb);
    ws.send(JSON.stringify({ id, cmd, args }));
    return true;
  };

  // Internal getters for app.js sendLoop (replaces IIFE-scoped variable access)
  window.RCSurface.getMappingModeActive = () => mappingModeActive;
  window.RCSurface.getTelemetryThrottleUntil = () => telemetryThrottleUntil;
  // A module that loads after the handshake missed ableton-rc:phone-client-id;
  // it adopts the open session here instead of waiting for a reconnect.
  window.RCSurface.getPhoneSession = () => (clientId && ws && ws.readyState === WebSocket.OPEN
    ? { clientId, role: clientRole } : null);
  // Backward-compat: expose setStatus and connect for attachNetwork / setupClientName
  window.RCSurface._setStatus = setStatus;
  window.RCSurface._connect = connect;

  /**
   * initSession(options) — Start the WebSocket session.
   * @param {object} [options]
   * @param {function} [options.onOpen]    called after WS opens; receives { clientId }
   * @param {function} [options.onMessage] called for each server message after pong/hello handled
   * @param {function} [options.onClose]   called after WS closes
   * @returns {{ getClientId, send, isConnected, setStatus }}
   */
  window.RCSurface.initSession = function initSession(options = {}) {
    _onOpen    = options.onOpen    || null;
    _onMessage = options.onMessage || null;
    _onClose   = options.onClose   || null;

    connect();
    startHeartbeat();

    document.addEventListener?.('visibilitychange', () => {
      if (document.visibilityState === 'visible') wake();
    });
    window.addEventListener('pageshow', wake);
    window.addEventListener('focus', wake);
    // A finger on a page that waits for its next attempt brings the attempt
    // forward: the performer who sees the page disconnected touches it.
    document.addEventListener?.('pointerdown', () => {
      if (replaced || ws) return;
      const now = Date.now();
      if (now >= lastTouchRetryAt && now - lastTouchRetryAt < TOUCH_RETRY_MS) return;
      lastTouchRetryAt = now;
      retryNow();
    }, { capture: true, passive: true });
    window.addEventListener('online', () => {
      if (window.state) window.state.sensors.network.online = true;
      if (replaced || ws?.readyState === WebSocket.OPEN) return;
      setStatus('\u21bb RECONNECTING', 'disconnected');
      // The network is back: the quick pace starts over, the computer may
      // need a few more seconds than the phone to be on it again.
      if (!ws || ws.readyState === WebSocket.CLOSED) retryNow();
    });
    window.addEventListener('offline', () => {
      if (window.state) window.state.sensors.network.online = false;
      if (replaced) return;
      // Keep an already-open LAN socket alive.  If it is not open, retry
      // immediately; the browser's offline event is not authoritative for a
      // peer on the same local network.
      if (!ws || ws.readyState === WebSocket.CLOSED) {
        setStatus('\u21bb RETRY', 'disconnected');
        connect();
      }
    });

    return {
      getClientId:  () => clientId,
      send:         (data) => ws && ws.readyState === WebSocket.OPEN && ws.send(data),
      isConnected:  () => !!(ws && ws.readyState === WebSocket.OPEN),
      setStatus,
    };
  };
})();
