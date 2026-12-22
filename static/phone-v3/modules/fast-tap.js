// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// modules/fast-tap.js — the keys of the top bar answer when the finger lands.
//
// A button acts on `click`, and a touch only produces a click when the finger
// leaves the glass: the length of the tap (80 to 120 ms on a phone) is added
// to every page change and every transport key. The pads already act on the
// press. Here the same happens to the page tabs, the transport and the mode
// keys: the press of a finger runs the click at once and the click that the
// browser sends at the release is dropped. Mouse and keyboard are untouched.
//
// Left out on purpose: the keys whose action needs the user activation that
// only a release grants (fullscreen, sensor calibration, microphone, camera).
(function () {
  'use strict';

  const FAST = [
    '.topbar .tab[data-page="performance"]', '.topbar .tab[data-page="mixer"]',
    '.topbar .tab[data-page="plugin"]', '.topbar .tab[data-page="snapshots"]',
    '.topbar .tab[data-page="recording"]',
    '#btn-header-prev', '#btn-header-play', '#btn-header-next',
    '#btn-trn-mode', '#btn-map-mode', '#btn-aut-mode', '#btn-cfg-mode', '#btn-sync-mode',
  ].join(',');
  const AFTER_RELEASE_MS = 400;

  function setupFastTap(doc) {
    // One entry per finger that ran a key on its press. The click that the
    // release of that finger produces is dropped wherever it lands: the press
    // may have opened a panel under the finger, and that click would otherwise
    // press what the panel shows there. The entry lives while the finger is
    // down, however long, and a short moment after it leaves. A browser that
    // does not say which finger a click belongs to (Safari) is answered by
    // the place: a click is the release of the finger that pressed there.
    const armed = new Map();
    const expire = (now) => { for (const [id, press] of armed) if (press.until < now) armed.delete(id); };
    const NEAR = 48;
    const pressedAt = (event) => {
      for (const [id, press] of armed) {
        if (Math.hypot(event.clientX - press.x, event.clientY - press.y) <= NEAR) return id;
      }
      return undefined;
    };

    doc.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'touch') return;
      expire(event.timeStamp);
      const key = event.target?.closest?.(FAST);
      if (!key || key.disabled) return;
      armed.set(event.pointerId, { until: Infinity, x: event.clientX, y: event.clientY });
      key.click();
    }, true);
    doc.addEventListener('pointerup', (event) => {
      const press = armed.get(event.pointerId);
      if (press) press.until = event.timeStamp + AFTER_RELEASE_MS;
    }, true);
    doc.addEventListener('pointercancel', (event) => { armed.delete(event.pointerId); }, true);
    doc.addEventListener('click', (event) => {
      if (!event.isTrusted || !armed.size) return;
      // A key of the keyboard and a mouse are never the release of a finger.
      if (event.detail === 0 || (event.pointerType && event.pointerType !== 'touch')) return;
      expire(event.timeStamp);
      const known = typeof event.pointerId === 'number' && event.pointerId > 0;
      const id = known ? event.pointerId : pressedAt(event);
      if (id === undefined || !armed.has(id)) return;
      armed.delete(id);
      event.stopImmediatePropagation();
      event.preventDefault();
    }, true);
  }

  window.RCSurface = window.RCSurface || {};
  window.RCSurface.setupFastTap = setupFastTap;
  setupFastTap(document);
})();
