import assert from 'node:assert/strict';
import test from 'node:test';

import { countLines, lineCount, warnings } from './file-size-warn.mjs';

test('a final newline opens no line, as in ESLint max-lines', () => {
  assert.equal(lineCount(''), 0);
  assert.equal(lineCount('a'), 1);
  assert.equal(lineCount('a\n'), 1);
  assert.equal(lineCount('a\r\nb\r\n'), 2);
  assert.equal(lineCount('a\n\n'), 2);
});

test('only source files of the checked folders are counted', () => {
  const read = () => 'x\n'.repeat(3);
  const counted = countLines(['src/a.ts', 'docs/b.md', 'static/c.js', 'README.md', 'build.ts'], read);
  assert.deepEqual(
    counted.map((entry) => entry.file),
    ['src/a.ts', 'static/c.js', 'build.ts'],
  );
});

test('a file above the limit is a warning; at the limit it is not', () => {
  const lines = warnings(
    [
      { file: 'src/at.ts', lines: 500 },
      { file: 'src/over.ts', lines: 501 },
      { file: 'src/far.ts', lines: 900 },
    ],
    500,
  );
  assert.deepEqual(lines, [
    'file-size: warning: src/far.ts has 900 lines (over 500)',
    'file-size: warning: src/over.ts has 501 lines (over 500)',
  ]);
});
