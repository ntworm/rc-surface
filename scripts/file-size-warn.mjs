// File length, as in the Hub quality gate since 29/11/2026: a file above 500
// lines is listed as a warning and the check still exits 0; ESLint fails only
// above 1000 (max-lines in eslint.config.js). The hard cap of 500 had bunched
// files just under it, sometimes with two statements on one line.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const WARN_LINES = 500;
const CHECKED = /^((src|static|tests|scripts|docs)\/.*\.(ts|js|mjs)|build\.ts)$/;

/** Lines as ESLint max-lines counts them: a final newline opens no line. */
export function lineCount(text) {
  if (text === '') return 0;
  const parts = text.split(/\r?\n/);
  return parts[parts.length - 1] === '' ? parts.length - 1 : parts.length;
}

/** The tracked files the line rule covers, with their line counts. */
export function countLines(files, read = (file) => readFileSync(file, 'utf8')) {
  return files
    .filter((file) => CHECKED.test(file))
    .map((file) => ({ file, lines: lineCount(read(file)) }));
}

/** One warning line per file above the limit, longest first. */
export function warnings(counts, limit = WARN_LINES) {
  return counts
    .filter((entry) => entry.lines > limit)
    .sort((a, b) => b.lines - a.lines)
    .map((entry) => `file-size: warning: ${entry.file} has ${entry.lines} lines (over ${limit})`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
  for (const line of warnings(countLines(tracked))) console.log(line);
}
