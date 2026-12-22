// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// modules/layout.js — Tab navigation and page-switching logic
// Extracted from controls.js bootstrapControls → setupTabs().
// Exposes window.RCSurface.setupLayout() called by controls.js.

(function () {
  'use strict';
  window.RCSurface = window.RCSurface || {};

  // The three source pages (motion sensors, audio analysis and camera) live
  // behind one key of the bar (SNS). The rail on the left edge of those pages
  // switches between them, and the group key returns to the source page used
  // last in this session.
  var SOURCE_PAGES = ['sensors', 'audio', 'video'];
  var LAST_SOURCE_KEY = 'ableton-rc:last_source_page';

  // The source page used last in this session. The first time the group key
  // is used, that is the motion page.
  var lastSourcePage = 'sensors';

  function readLastSourcePage() {
    try {
      var store = window.sessionStorage;
      var stored = store && store.getItem(LAST_SOURCE_KEY);
      if (stored && SOURCE_PAGES.indexOf(stored) !== -1) return stored;
    } catch {
      // A browser that keeps no session store still has the memory below.
    }
    return null;
  }

  function rememberSourcePage(page) {
    try {
      var store = window.sessionStorage;
      if (store) store.setItem(LAST_SOURCE_KEY, page);
    } catch {
      // The memory below is enough when the session store is unavailable.
    }
    lastSourcePage = page;
  }

  /**
   * setupLayout — Wire up the top tab bar so clicking a tab switches
   * the visible page. Exposes window.showPhonePage(page) for external callers.
   */
  window.RCSurface.setupLayout = function setupLayout() {
    const DEFAULT_PAGE = 'performance';

    function show(requested) {
      const pages = Array.from(document.querySelectorAll('.page'));
      // "mapping" is a pseudo-page: the MAP overlay sets it and then re-shows
      // the page underneath. It has no .page element of its own, so restoring
      // it on a later load — where that compensation never runs — used to hide
      // every real page and leave a black screen. Only ever switch to a page
      // that actually exists.
      const isRealPage = pages.some((p) => p.dataset.page === requested);
      const page = isRealPage || pages.length === 0 ? requested : DEFAULT_PAGE;
      document.body.dataset.page = page;
      // The MAP overlay rewrites data-page to "mapping"; the header keeps the
      // real tab here so AUT/CFG/MAP visibility follows the page underneath.
      document.body.dataset.headerPage = page;
      pages.forEach((p) => { p.classList.toggle('hidden', p.dataset.page !== page); });
      // Every key that names a page answers, wherever it lives: in the top
      // bar or in the rail of the source group.
      document.querySelectorAll('.tab[data-page]').forEach((t) => {
        const active = t.dataset.page === page;
        t.classList.toggle('on', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      // The group key of the bar is lit while one of its three source pages
      // is the one on the screen.
      const inSource = SOURCE_PAGES.indexOf(page) !== -1;
      document.querySelectorAll('.tab[data-group]').forEach((t) => {
        t.classList.toggle('on', inSource);
        t.setAttribute('aria-selected', inSource ? 'true' : 'false');
      });
      if (inSource) rememberSourcePage(page);
      // Never persist a pseudo-page: that is what poisoned the next session.
      if (isRealPage && typeof window.sendPhoneCommand === 'function') {
        window.sendPhoneCommand('saveProjectClientState', { pages: { activePage: page } });
      }
      window.dispatchEvent(new CustomEvent('ableton-rc:page-change', { detail: { page } }));
      setTimeout(() => window.dispatchEvent(new Event('resize')), 100);
    }

    window.showPhonePage = show;

    document.querySelectorAll('.tab[data-page]').forEach((t) => {
      t.addEventListener('click', () => show(t.dataset.page));
    });
    // The group key opens the source page used last in this session.
    document.querySelectorAll('.tab[data-group]').forEach((t) => {
      t.addEventListener('click', () => { show(readLastSourcePage() || lastSourcePage); });
    });

    const stored = readLastSourcePage();
    if (stored) lastSourcePage = stored;

    show('performance');
  };
})();
