// Regression: in PT-BR the AUD timeline status was always English ("AUDIO OFF",
// "WAITING FOR SIGNAL", "LIVE"). The element is marked data-i18n="aud.off" and the catalog
// has the Portuguese wording, but AudioSignalTimeline wrote hard-coded English over it as
// soon as the page booted. The status now reads the catalog for the current language.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

test('the AUD timeline status follows the interface language', () => {
  const html = fs.readFileSync(new URL('index.html', import.meta.url), 'utf8');
  assert.match(html, /id="audio-timeline-status" data-i18n="aud\.off"/, 'setup: the page marks the status as translatable');

  const status = { textContent: 'AUDIO OFF', getAttribute: (name) => (name === 'data-i18n' ? 'aud.off' : null) };
  const context = {
    location: { search: '?lang=pt-BR' },
    URLSearchParams,
    document: {
      documentElement: { getAttribute: () => null, lang: '' },
      querySelectorAll: (selector) => (selector === '[data-i18n]' ? [status] : []),
      dispatchEvent() {},
    },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
  };
  context.globalThis = context;
  context.window = context;
  vm.createContext(context);
  for (const file of ['../shared/i18n.js', '../shared/i18n-catalog.js', 'audio-timeline.js']) {
    vm.runInContext(fs.readFileSync(new URL(file, import.meta.url), 'utf8'), context, { filename: file });
  }
  assert.equal(context.RcSurfaceI18n.getLocale(), 'pt-BR', 'setup: the page is in Portuguese');
  const translated = context.RcSurfaceI18n.t('aud.off');
  assert.equal(status.textContent, translated, 'setup: the catalog painted the PT-BR wording at boot');

  // app.js setupAudioUI: the timeline is built with the status element.
  const timeline = new context.AudioSignalTimeline({ status });
  assert.equal(status.textContent, translated,
    `PT-BR status must stay "${translated}", the timeline wrote "${status.textContent}"`);
  timeline.destroy();
});
