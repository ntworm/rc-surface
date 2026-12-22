// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
//
// The page as an app on the home screen: what the phone reads when it installs
// it, and that the app, which on the iPhone starts with no cookie at all,
// still opens as a controller.
process.env.RC_SURFACE_PORT = '16270';
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, startHost, stopHost, openPhone } from './harness.mjs';
import { getAdminToken, getControllerToken } from '../../src/server/session-auth.ts';

const browser = await launch();
let port;
test.before(async () => { port = await startHost(); });
test.after(async () => { await stopHost(); await browser.close(); });
const manifestOf = (headers) => fetch(`http://127.0.0.1:${port}/static/phone-v3/manifest.webmanifest`, { headers });

for (const model of ['s25', 'iphone']) {
  test(`${model}: the installed app opens in full screen as a controller, without the cookies of the browser`, async () => {
    const phone = await openPhone(browser, model);
    try {
      const manifest = await phone.page.evaluate(async () => {
        const link = document.querySelector('link[rel=manifest]');
        return (await fetch(link.href, { credentials: 'include' })).json();
      });
      assert.equal(manifest.display, 'fullscreen');
      assert.equal(manifest.orientation, 'landscape');
      assert.ok(!phone.page.url().includes('token'), 'the address of the page shows the token');
      const app = await openPhone(browser, model, { url: new URL(manifest.start_url, phone.page.url()).href });
      try {
        assert.equal((await app.session()).role, 'controller');
        assert.ok(!app.page.url().includes('token'));
      } finally { await app.close(); }
    } finally { await phone.close(); }
  });
}

test('only a phone that already is a controller gets the address with the session', async () => {
  for (const headers of [{}, { Cookie: 'rc_session=wrong' }, { Authorization: `Bearer ${getAdminToken()}` }]) {
    const answer = await manifestOf(headers);
    assert.equal(answer.headers.get('access-control-allow-origin'), null);
    const text = await answer.text();
    assert.equal(JSON.parse(text).start_url, undefined);
    assert.ok(!text.includes(getControllerToken()) && !text.includes(getAdminToken()));
  }
  assert.match((await manifestOf({ Authorization: `Bearer ${getControllerToken()}` })).headers.get('content-type'), /manifest\+json/);
});
