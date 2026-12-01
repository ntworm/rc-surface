import { test, expect } from '@playwright/test';

const CUE_TARGETS = {
  cues: [
    { name: 'Intro', time: 0, sessionId: '101' },
    { name: 'Bridge', time: 8.5, sessionId: null },
    { name: 'Chorus', time: 32, sessionId: '102' },
  ],
  osc: { available: true, connected: true },
};

async function setup(page, lang) {
  await page.goto(`/?lang=${lang}`);
  await page.addStyleTag({ content: 'body > :not(#orientation-warning) { filter: none !important; pointer-events: auto !important; }' });
  await page.waitForFunction(() => window.openMobileMappingMode && window.phoneWs?.readyState === 1);
  await page.evaluate((cueTargets) => {
    const mappings = {};
    window.__cueCalls = [];
    window.__cueTargets = cueTargets;
    const fixtures = {
      getTargets: () => ({ ok: true, result: { targets: [] } }),
      getMappings: () => ({ ok: true, result: { mappings } }),
      setMapping: (args) => {
        mappings[args.control] = args.targets;
        return { ok: true };
      },
      getCueTargets: () => ({ ok: true, result: window.__cueTargets }),
      testCueJump: (args) => ({
        ok: true,
        result: { control: args.control, targetIndex: args.targetIndex ?? 0, state: 'ok', cueName: 'Intro' },
      }),
    };
    window.sendPhoneCommand = (cmd, args, cb) => {
      window.__cueCalls.push({ cmd, args });
      const fixture = fixtures[cmd];
      if (fixture) {
        cb(fixture(args));
        return true;
      }
      cb({ ok: true, result: { mappings: {}, clients: [], presets: ['Default'], current: 'Default' } });
      return true;
    };
  }, CUE_TARGETS);
  await page.evaluate(async () => {
    document.getElementById('orientation-warning')?.remove();
    await window.openMobileMappingMode();
    window.mobileMappingState.selectedControl = 'sensor.vision.gesture.2';
    window.mobileMappingState.selectedTargetIndex = 0;
    window.renderDetail();
  });
}

for (const lang of ['en', 'pt-BR']) {
  test(`${lang}: pose → Jump to Cue → locator, then the editor shows what was saved`, async ({ page }) => {
    await setup(page, lang);
    const detail = page.locator('#map-mobile-detail');
    const card = detail.locator('.map-entry-choice[data-kind="cue"]');
    await expect(card.locator('strong')).toHaveText(lang === 'en' ? 'Jump to Cue' : 'Ir para marcador');

    await card.click();
    await expect(detail.locator('.map-picker-row')).toHaveText(['Intro · 1.1', 'Bridge · 3.1', 'Chorus · 9.1']);
    await detail.locator('.map-picker-row', { hasText: 'Chorus' }).click();

    const saved = await page.evaluate(() => window.__cueCalls.filter((c) => c.cmd === 'setMapping').at(-1).args.targets[0]);
    expect(saved).toEqual({
      type: 'cue_jump',
      cue: { name: 'Chorus', time: 32, cueSessionId: '102' },
    });

    const editor = detail.locator('.map-clip-editor');
    await expect(editor).toBeVisible();
    await expect(editor.locator('.map-trigger-track-label').first()).toHaveText('Chorus · 9.1');
    await expect(editor.locator('.map-clip-status')).toHaveText(lang === 'en' ? 'Ready' : 'Pronto');

    await page.evaluate(() => window.handleCueJumpState({
      type: 'cue_jump_state', control: 'sensor.vision.gesture.2', targetIndex: 0, state: 'missing',
    }));
    await expect(editor.locator('.map-clip-status')).toHaveText(lang === 'en'
      ? 'Locator missing — choose it again'
      : 'Marcador sumiu — escolha de novo');
  });

  test(`${lang}: a Set without locators explains what to do`, async ({ page }) => {
    await setup(page, lang);
    await page.evaluate(() => { window.__cueTargets = { cues: [], osc: { available: true, connected: true } }; });
    const detail = page.locator('#map-mobile-detail');
    await detail.locator('.map-entry-choice[data-kind="cue"]').click();
    await expect(detail.locator('.map-picker-list')).toHaveText(lang === 'en'
      ? 'This Set has no locators. Add one in Live (Create > Add Locator) and refresh.'
      : 'Este Set não tem marcadores. Crie um no Live (Criar > Adicionar marcador) e atualize.');
  });

  test(`${lang}: the Test button asks Live for one jump`, async ({ page }) => {
    await setup(page, lang);
    const detail = page.locator('#map-mobile-detail');
    await detail.locator('.map-entry-choice[data-kind="cue"]').click();
    await detail.locator('.map-picker-row', { hasText: 'Intro' }).click();
    await detail.locator('.map-clip-test').click();
    const test = await page.evaluate(() => window.__cueCalls.filter((c) => c.cmd === 'testCueJump').at(-1));
    expect(test.args).toEqual({ control: 'sensor.vision.gesture.2', targetIndex: 0 });
  });
}
