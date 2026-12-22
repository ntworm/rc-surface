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
 * The list holds the language itself and what the loader provides. A name that a module installs on globalThis
 * later (global, crypto, TextEncoder) must stay out.
 */
const HOST = [
  'module', 'require', '__dirname', '__filename', 'console', 'process', 'Buffer',
  'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
];
const LANGUAGE = [
  'Math', 'Array', 'Object', 'Number', 'String', 'Boolean', 'JSON', 'Date', 'Map', 'Set', 'WeakMap',
  'Promise', 'Error', 'RegExp', 'Symbol', 'BigInt', 'ArrayBuffer', 'DataView',
  'Uint8Array', 'Float32Array', 'isNaN', 'isFinite', 'parseInt', 'parseFloat', 'NaN', 'Infinity',
];
// A host that lacks one of its names must not stop the load: as before, only
// the code that uses the name finds out.
const values = [...HOST.map((name) => `typeof ${name} === "undefined" ? undefined : ${name}`), ...LANGUAGE];

/** The esbuild options that put the whole bundle inside that function. */
export const hostScope = {
  banner: { js: `(function (${[...HOST, ...LANGUAGE].join(', ')}) {` },
  footer: { js: `})(${values.join(', ')});` },
};
