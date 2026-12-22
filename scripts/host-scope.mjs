// Copyright © 2026 Gabriel Worm
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Source: https://github.com/ntworm/rc-surface

/**
 * Live loads an extension with vm.createContext + vm.runInContext. In that
 * context every read of a global name (Math, Number, and also each top level
 * function of the bundle) goes through a slow interceptor. The bundle runs
 * inside one function, so its own names and the builtins below are locals.
 *
 * Measured with the node.exe of Live: the waveform of a 40 s stereo clip went
 * from 1.1 s, with every control frozen meanwhile, to under 30 ms.
 *
 * Only names that every host has are listed: the language itself and what the
 * loader has always provided. A name that a module installs on globalThis
 * later (global, crypto, TextEncoder) must stay out.
 */
const NAMES = [
  'module', 'require', '__dirname', '__filename', 'console', 'process', 'Buffer',
  'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
  'Math', 'Array', 'Object', 'Number', 'String', 'Boolean', 'JSON', 'Date', 'Map', 'Set', 'WeakMap',
  'Promise', 'Error', 'RegExp', 'Symbol', 'BigInt', 'ArrayBuffer', 'DataView',
  'Uint8Array', 'Float32Array', 'isNaN', 'isFinite', 'parseInt', 'parseFloat', 'NaN', 'Infinity',
].join(', ');

/** The esbuild options that put the whole bundle inside that function. */
export const hostScope = {
  banner: { js: `(function (${NAMES}) {` },
  footer: { js: `})(${NAMES});` },
};
