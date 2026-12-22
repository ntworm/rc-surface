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
  const SWALLOW_MS = 800;

  function setupFastTap(doc) {
    // The click that the release of a fast press produces. It is dropped
    // wherever it lands: the press may have opened a panel under the finger,
    // and that click would otherwise press what the panel shows there.
    let dropClickUntil = 0;
    doc.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'touch' || !event.isPrimary) return;
      dropClickUntil = 0;
      const key = event.target?.closest?.(FAST);
      if (!key || key.disabled) return;
      dropClickUntil = event.timeStamp + SWALLOW_MS;
      key.click();
    }, true);
    doc.addEventListener('click', (event) => {
      if (!event.isTrusted || !dropClickUntil) return;
      const live = event.timeStamp <= dropClickUntil;
      dropClickUntil = 0;
      if (!live) return;
      event.stopImmediatePropagation();
      event.preventDefault();
    }, true);
  }

  window.RCSurface = window.RCSurface || {};
  window.RCSurface.setupFastTap = setupFastTap;
  setupFastTap(document);
})();
