- `diff-parser.js` loses deleted-file paths because `+++ /dev/null` provides no target path, and the parser never falls back to the `---` source path.
- `diff-parser.js` drops `GIT binary patch` files because it never gets their path from the `diff --git` header.
- The `TESTS` test expectation is mismatched: its fixture includes a changed test file, so the rule correctly does not warn.
- The `analyzeDiff` expectations need to account for the `TESTS` warning on source-only fixtures; this is not a parser bug.

=== FILE: src/diff-parser.js ===
'use strict';

function parseDiff(text) {
  if (typeof text !== 'string') {
    throw new TypeError('parseDiff expects a string');
  }

  const files = [];
  let current = null;
  let inHunk = false;
  let oldRemaining = 0;
  let newLine = 0;

  function finishFile() {
    if (current) files.push(current);
    current = null;
    inHunk = false;
  }

  for (const rawLine of text.split(/\r?\n/)) {
    if (rawLine.startsWith('diff --git ')) {
      finishFile();
      const header = rawLine.match(/^diff --git a\/(.+) b\/(.+)$/);
      current = {
        path: header ? stripPrefix(`b/${header[2]}`) : '',
        isNew: false,
        isBinary: false,
        additions: []
      };
      continue;
    }

    if (rawLine.startsWith('Binary files ') && rawLine.endsWith(' differ')) {
      if (!current) {
        current = { path: '', isNew: false, isBinary: false, additions: [] };
      }
      current.isBinary = true;
      const match = rawLine.match(/^Binary files (.+) and (.+) differ$/);
      if (!current.path && match) current.path = stripPrefix(match[2]);
      continue;
    }

    if (rawLine === 'GIT binary patch') {
      if (!current) {
        current = { path: '', isNew: false, isBinary: false, additions: [] };
      }
      current.isBinary = true;
      continue;
    }

    if (!current) continue;

    if (rawLine.startsWith('+++ ')) {
      const target = rawLine.slice(4).split('\t')[0];
      current.isNew = target === '/dev/null' ? false : current.isNew;
      if (target !== '/dev/null') {
        current.path = stripPrefix(target);
      }
      continue;
    }

    if (rawLine.startsWith('--- ')) {
      const source = rawLine.slice(4).split('\t')[0];
      if (source === '/dev/null') {
        current.isNew = true;
      } else if (!current.path) {
        current.path = stripPrefix(source);
      }
      continue;
    }

    const hunk = rawLine.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
    if (hunk) {
      inHunk = true;
      oldRemaining = Number(hunk[2] ?? 1);
      newLine = Number(hunk[3]);
      continue;
    }

    if (!inHunk) continue;

    if (rawLine.startsWith('+') && !rawLine.startsWith('+++')) {
      current.additions.push({ line: newLine, content: rawLine.slice(1) });
      newLine += 1;
    } else if (rawLine.startsWith('-') && !rawLine.startsWith('---')) {
      oldRemaining = Math.max(0, oldRemaining - 1);
    } else if (rawLine.startsWith(' ')) {
      newLine += 1;
      oldRemaining = Math.max(0, oldRemaining - 1);
    } else if (rawLine.startsWith('\\')) {
      continue;
    } else {
      inHunk = false;
    }

    if (oldRemaining === 0 && !rawLine.startsWith('+')) {
      // Continue reading additions until the hunk ends; a following header resets it.
    }
  }

  finishFile();
  return files.filter((file) => file.path);
}

function stripPrefix(path) {
  return path.startsWith('a/') || path.startsWith('b/') ? path.slice(2) : path;
}

module.exports = { parseDiff };
=== END FILE ===