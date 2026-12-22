// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild';
import { hostScope } from './host-scope.mjs';

// The context the Extension Host of Live 12.4 gives to an extension.
function hostContext(file) {
  return vm.createContext({
    require: createRequire(file), module: { exports: {} }, __dirname: path.dirname(file), __filename: file, console,
    setInterval, clearInterval, setTimeout, clearTimeout, process, fetch, performance, AbortController, AbortSignal,
    Buffer, FormData, Headers, Request, Response,
  });
}

test('the extension loads as in Live and leaves none of its names in the slow global scope', async () => {
  const file = path.resolve('dist/extension.js');
  const { outputFiles } = await esbuild.build({
    entryPoints: ['src/extension.ts'], bundle: true, write: false, format: 'cjs', platform: 'node', logLevel: 'silent', ...hostScope,
  });
  const context = hostContext(file);
  const before = new Set(Object.getOwnPropertyNames(context));
  vm.runInContext(outputFiles[0].text, context, { filename: file });
  assert.equal(typeof context.module.exports.activate, 'function');
  const added = Object.getOwnPropertyNames(context).filter((name) => !before.has(name));
  const allowed = new Set(['global', 'crypto', 'TextEncoder', 'TextDecoder']);
  assert.deepEqual(added.filter((name) => !allowed.has(name)), []);
});

test('a host without one of the names still loads the bundle', () => {
  const context = vm.createContext({ module: { exports: {} } });
  vm.runInContext(`${hostScope.banner.js}\nmodule.exports = [typeof Buffer, typeof process, typeof Math];\n${hostScope.footer.js}`, context);
  assert.deepEqual([...context.module.exports], ['undefined', 'undefined', 'object']);
});

test('both builds of the extension use the function scope', () => {
  const source = fs.readFileSync('build.ts', 'utf8');
  assert.equal(source.split('...hostScope').length - 1, source.split('entryPoints: ["src/extension.ts"]').length - 1);
});
