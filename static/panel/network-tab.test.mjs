// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function load(document, extra = {}) {
  const context = Object.assign({}, extra, document ? { document } : {});
  vm.runInNewContext(fs.readFileSync(new URL('./network-address.js', import.meta.url), 'utf8'), context);
  vm.runInNewContext(fs.readFileSync(new URL('./network-tab.js', import.meta.url), 'utf8'), context);
  return context.RcSurfaceNetworkTab;
}

function rig(reply = {}) {
  const state = { sent: [], timers: [], infos: [], reply: { search: null, ...reply } };
  const poller = load().createPoller({
    send: (cmd, args, callback) => { state.sent.push(cmd); callback({ ok: true, result: state.reply }); },
    onInfo: info => state.infos.push(info),
    setTimer: (fn, ms) => { const timer = { fn, ms }; state.timers.push(timer); return timer; },
    clearTimer: timer => { timer.cleared = true; },
  });
  const armed = () => state.timers.filter(timer => !timer.cleared && !timer.fired);
  const fire = () => { const [timer] = armed(); timer.fired = true; timer.fn(); };
  return { poller, state, armed, fire };
}

const count = (state, cmd) => state.sent.filter(name => name === cmd).length;
const running = { search: { state: 'running' } };

test('a hidden tab sends nothing', () => {
  const { poller, state, armed } = rig();
  poller.setRunning(true);
  assert.deepEqual(state.sent, []);
  assert.equal(armed().length, 0);
  assert.ok(poller);
});

test('a stopped server gets no command, even with the tab open', () => {
  const { poller, state, armed } = rig();
  poller.setVisible(true);
  poller.setRunning(false);
  assert.deepEqual(state.sent, []);
  assert.equal(armed().length, 0);
});

test('the tab reads every 3 s and every 1 s during a search', () => {
  const { poller, state, armed, fire } = rig();
  poller.setRunning(true);
  poller.setVisible(true);
  assert.equal(count(state, 'getNetworkInfo'), 1);
  assert.equal(armed()[0].ms, 3000);
  state.reply = running;
  fire();
  assert.equal(count(state, 'getNetworkInfo'), 2);
  assert.equal(armed()[0].ms, 1000);
  state.reply = { search: { state: 'exhausted' } };
  fire();
  assert.equal(armed()[0].ms, 3000);
  assert.equal(armed().length, 1);
});

test('hiding the tab stops the reading at once', () => {
  const { poller, state, armed } = rig();
  poller.setRunning(true);
  poller.setVisible(true);
  const sent = state.sent.length;
  poller.setVisible(false);
  assert.equal(armed().length, 0);
  assert.equal(state.sent.length, sent);
});

test('opening the tab runs one check, and only a new opening runs another', () => {
  const { poller, state, fire } = rig();
  poller.setRunning(true);
  poller.setVisible(true);
  fire();
  fire();
  assert.equal(count(state, 'runNetworkCheck'), 1);
  poller.setVisible(false);
  poller.setVisible(true);
  assert.equal(count(state, 'runNetworkCheck'), 2);
});

test('a search that ends empty runs one more check', () => {
  const { poller, state, fire } = rig();
  poller.setRunning(true);
  poller.setVisible(true);
  state.reply = running;
  fire();
  state.reply = { search: { state: 'exhausted' } };
  fire();
  fire();
  assert.equal(count(state, 'runNetworkCheck'), 2);
});

test('a command refreshes the tab right away', () => {
  const { poller, state, armed } = rig();
  poller.setRunning(true);
  poller.setVisible(true);
  state.reply = running;
  poller.run('startNetworkSearch');
  assert.equal(count(state, 'startNetworkSearch'), 1);
  assert.equal(state.infos.at(-1).search.state, 'running');
  assert.equal(armed().length, 1);
  assert.equal(armed()[0].ms, 1000);
});

test('a reading that gets no answer keeps the clock running', () => {
  const state = { sent: [], timers: [] };
  const poller = load().createPoller({
    send: cmd => { state.sent.push(cmd); },
    onInfo: () => {},
    setTimer: (fn, ms) => { const timer = { fn, ms }; state.timers.push(timer); return timer; },
    clearTimer: timer => { timer.cleared = true; },
  });
  poller.setRunning(true);
  poller.setVisible(true);
  const armed = () => state.timers.filter(timer => !timer.cleared && !timer.fired);
  assert.equal(armed().length, 1);
  const [first] = armed();
  first.fired = true;
  first.fn();
  assert.equal(armed().length, 1);
  assert.equal(state.sent.filter(cmd => cmd === 'getNetworkInfo').length, 2);
});

test('a failed reading keeps the last info and keeps polling', () => {
  const { poller, state, armed } = rig();
  poller.setRunning(true);
  const failing = load().createPoller({
    send: (cmd, args, callback) => { state.sent.push(cmd); callback({ ok: false }); },
    onInfo: info => state.infos.push(info),
    setTimer: (fn, ms) => { const timer = { fn, ms }; state.timers.push(timer); return timer; },
    clearTimer: timer => { timer.cleared = true; },
  });
  failing.setRunning(true);
  failing.setVisible(true);
  assert.equal(state.infos.length, 0);
  assert.equal(armed().length, 1);
});

// The certificate of this computer: the section shows the page where the
// phone gets it, and goes away when there is no such page.
function elementStub(id) {
  const classes = new Set();
  return {
    id, textContent: '', dataset: {}, classes,
    classList: {
      toggle: (name, on) => { if (on) classes.add(name); else classes.delete(name); },
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name),
    },
  };
}

function domRig() {
  const elements = new Map();
  for (const id of ['net-cert', 'net-cert-qr', 'net-cert-url', 'net-cert-fp']) elements.set(id, elementStub(id));
  const document = {
    getElementById: id => elements.get(id) ?? null,
    createElement: tag => elementStub(tag),
  };
  return { document, elements };
}

test('the certificate section is there with a page to open, and gone without one', () => {
  const { document, elements } = domRig();
  const drawn = [];
  const tab = load(document);
  tab.init({
    send: () => {},
    translate: key => key,
    ensureQr: (frame, url) => drawn.push(url),
    clearQr: () => drawn.push(null),
    bindCopy: () => {},
    startServer: () => {},
    refreshServer: () => {},
  });

  const page = 'http://192.168.1.5:8732/ca';
  tab.setServerInfo({ isRunning: true, httpsPort: 8731, certUrl: page });
  assert.equal(elements.get('net-cert').classes.has('hidden'), false, 'the section is there');
  assert.equal(elements.get('net-cert-url').textContent, page, 'the page is written down');
  assert.deepEqual(drawn, [page], 'and it is in the code');

  drawn.length = 0;
  tab.setServerInfo({ isRunning: true, httpsPort: 8731, certUrl: null });
  assert.equal(elements.get('net-cert').classes.has('hidden'), true, 'the section is gone');
  assert.equal(elements.get('net-cert-url').textContent, '', 'and it leaves no address behind');
  assert.deepEqual(drawn, [null], 'and the code is taken away');
});

test('the fingerprint of the authority is written under the address', () => {
  const { document, elements } = domRig();
  const tab = load(document);
  tab.init({
    send: () => {},
    translate: key => key,
    ensureQr: () => {},
    clearQr: () => {},
    bindCopy: () => {},
    startServer: () => {},
    refreshServer: () => {},
  });

  const page = 'http://192.168.1.5:8732/ca';
  const fingerprint = 'AA:BB:CC:DD';
  const line = elements.get('net-cert-fp');

  tab.setServerInfo({ isRunning: true, httpsPort: 8731, certUrl: page, caFingerprint: fingerprint });
  assert.equal(line.textContent, `SHA-256 ${fingerprint}`, 'the fingerprint is written down');
  assert.equal(line.classes.has('hidden'), false, 'and it is there');

  tab.setServerInfo({ isRunning: true, httpsPort: 8731, certUrl: page, caFingerprint: null });
  assert.equal(line.textContent, '', 'without a fingerprint there is nothing to write');
  assert.equal(line.classes.has('hidden'), true, 'and the line is taken away');

  tab.setServerInfo({ isRunning: true, httpsPort: 8731, certUrl: null, caFingerprint: fingerprint });
  assert.equal(line.textContent, '', 'without a page there is nothing to write either');
  assert.equal(line.classes.has('hidden'), true, 'and the line stays away');
});

// The diagnosis of the network: the button that installs the firewall rule
// the check asked for.
function diagNode(tag) {
  const listeners = new Map();
  const classes = new Set();
  return {
    tagName: tag, textContent: '', className: '', dataset: {}, children: [], disabled: false,
    classList: {
      toggle: (name, on) => { if (on) classes.add(name); else classes.delete(name); },
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name),
    },
    addEventListener: (name, fn) => { listeners.set(name, fn); },
    dispatch: name => { const fn = listeners.get(name); if (fn) fn(); },
    replaceChildren(...nodes) { this.children = nodes; },
  };
}

function diagRig(check) {
  const diag = diagNode('div');
  const document = {
    getElementById: id => (id === 'net-diag' ? diag : null),
    createElement: tag => diagNode(tag),
  };
  const sent = [];
  const tab = load(document, { setTimeout: () => 1, clearTimeout: () => {} });
  tab.init({
    send: (cmd, args, callback) => { sent.push(cmd); callback({ ok: true, result: { check } }); },
    translate: key => key,
    ensureQr: () => {},
    clearQr: () => {},
    bindCopy: () => {},
    startServer: () => {},
    refreshServer: () => {},
  });
  tab.setServerInfo({ isRunning: true, httpsPort: 8731 });
  tab.setVisible(true);
  return { diag, sent };
}

const firewallItem = (overrides = {}) => ({
  id: 'firewall', status: 'warn', reason: 'no-rule', profile: 'Private',
  command: 'New-NetFirewallRule -DisplayName "RC Surface"', ...overrides,
});
const buttons = diag => diag.children.filter(child => child.className === 'btn sm');
const labels = diag => buttons(diag).map(child => child.textContent);
const texts = diag => diag.children.map(child => child.textContent);

test('the install button appears only for a firewall without a rule', () => {
  const noRule = diagRig({ items: [firewallItem()] });
  assert.ok(labels(noRule.diag).includes('panel.net.installRule'), 'the button is there');
  const blocked = diagRig({ items: [firewallItem({ reason: 'blocked' })] });
  assert.equal(labels(blocked.diag).includes('panel.net.installRule'), false, 'a blocked firewall is not ours to fix');
  const ok = diagRig({ items: [firewallItem({ status: 'ok', reason: undefined, command: undefined })] });
  assert.equal(labels(ok.diag).includes('panel.net.installRule'), false, 'a firewall that lets Live in needs nothing');
});

test('the install button asks the server to install the rule', () => {
  const { diag, sent } = diagRig({ items: [firewallItem()] });
  const install = buttons(diag).find(child => child.textContent === 'panel.net.installRule');
  install.dispatch('click');
  assert.equal(sent.filter(cmd => cmd === 'installFirewallRule').length, 1);
  assert.equal(install.disabled, false, 'the button is usable again once the server answered');
});

test('a refused prompt is shown under the button', () => {
  const { diag } = diagRig({ items: [firewallItem()], install: 'cancelled' });
  assert.ok(texts(diag).includes('panel.net.installRule.cancelled'), 'the panel says the prompt was refused');
  const fresh = diagRig({ items: [firewallItem()], install: 'installed' });
  assert.equal(texts(fresh.diag).includes('panel.net.installRule.cancelled'), false, 'nothing to say after a rule that works');
});
