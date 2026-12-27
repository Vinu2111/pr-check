'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { parseDiff } = require('../src/diff-parser');
const { runRules, RULES } = require('../src/rules');
const { analyzeDiff } = require('../src/analyzer');

function file(pathname, additions = [], options = {}) {
  return {
    path: pathname,
    isNew: Boolean(options.isNew),
    isBinary: Boolean(options.isBinary),
    additions: additions.map((content, index) => ({
      line: index + 1,
      content
    }))
  };
}

function unifiedDiff(pathname, additions, options = {}) {
  const oldPath = options.newFile ? '/dev/null' : `a/${pathname}`;
  const newPath = options.deleted ? '/dev/null' : `b/${pathname}`;
  const oldCount = options.newFile ? 0 : (options.oldCount ?? 0);
  const newCount = options.deleted ? 0 : additions.length;
  const oldStart = options.oldStart ?? (options.newFile ? 0 : 1);
  const newStart = options.newStart ?? (options.newFile ? 1 : 1);
  const oldHeader = `--- ${oldPath}`;
  const newHeader = `+++ ${newPath}`;

  return [
    `diff --git a/${pathname} b/${pathname}`,
    oldHeader,
    newHeader,
    `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`,
    ...additions.map((line) => `+${line}`)
  ].join('\n');
}

function findingsFor(ruleId, files) {
  return runRules(files).filter((finding) => finding.rule === ruleId);
}

test('parseDiff recognizes a new file and records its added line', () => {
  const parsed = parseDiff(unifiedDiff('src/new.js', ['const value = 1;'], {
    newFile: true
  }));

  assert.equal(parsed.length, 1);
  assert.deepEqual(parsed[0], {
    path: 'src/new.js',
    isNew: true,
    isBinary: false,
    additions: [{ line: 1, content: 'const value = 1;' }]
  });
});

test('parseDiff handles deleted files whose target is /dev/null', () => {
  const parsed = parseDiff([
    'diff --git a/src/old.js b/src/old.js',
    '--- a/src/old.js',
    '+++ /dev/null',
    '@@ -7,1 +0,0 @@',
    '-const oldValue = true;'
  ].join('\n'));

  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].path, 'src/old.js');
  assert.equal(parsed[0].isNew, false);
  assert.deepEqual(parsed[0].additions, []);
});

test('parseDiff tracks new line numbers across context, deletions, and multiple hunks', () => {
  const parsed = parseDiff([
    'diff --git a/src/multi.js b/src/multi.js',
    '--- a/src/multi.js',
    '+++ b/src/multi.js',
    '@@ -10,3 +10,4 @@',
    ' context line',
    '-removed line',
    '+first addition',
    '+second addition',
    ' tail context',
    '@@ -30,2 +31,3 @@',
    '+third addition',
    ' another context',
    '+fourth addition'
  ].join('\n'));

  assert.deepEqual(parsed[0].additions, [
    { line: 11, content: 'first addition' },
    { line: 12, content: 'second addition' },
    { line: 31, content: 'third addition' },
    { line: 33, content: 'fourth addition' }
  ]);
});

test('parseDiff marks binary files from both binary marker forms', () => {
  const parsed = parseDiff([
    'diff --git a/assets/logo.png b/assets/logo.png',
    'Binary files a/assets/logo.png and b/assets/logo.png differ',
    'diff --git a/archive/data.bin b/archive/data.bin',
    'GIT binary patch',
    'literal 4',
    'abcd'
  ].join('\n'));

  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].path, 'assets/logo.png');
  assert.equal(parsed[0].isBinary, true);
  assert.equal(parsed[1].path, 'archive/data.bin');
  assert.equal(parsed[1].isBinary, true);
});

test('parseDiff rejects non-string input', () => {
  assert.throws(() => parseDiff(null), {
    name: 'TypeError',
    message: 'parseDiff expects a string'
  });
});

test('RULES contains all eight expected rule IDs and severities', () => {
  assert.deepEqual(RULES, [
    { id: 'SECRET', severity: 'fail' },
    { id: 'ENV_FILE', severity: 'fail' },
    { id: 'ARTIFACT', severity: 'warn' },
    { id: 'DEBUG', severity: 'warn' },
    { id: 'TODO', severity: 'warn' },
    { id: 'CONFLICT', severity: 'fail' },
    { id: 'WHITESPACE', severity: 'fail' },
    { id: 'TESTS', severity: 'warn' }
  ]);
});

test('SECRET flags secret-like additions, skips placeholders and test fixtures', () => {
  const hits = findingsFor('SECRET', [
    file('src/config.js', ['const apiKey = "live-secret-value";']),
    file('src/token.js', ['const token = "ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456";']),
    file('src/example.js', ['const api_key = "your_key_goes_here";']),
    file('tests/config.test.js', ['const password = "live-secret-value";'])
  ]);

  assert.equal(hits.length, 2);
  assert.deepEqual(hits.map((finding) => finding.file), [
    'src/config.js',
    'src/token.js'
  ]);
});

test('SECRET finding messages never expose the matched secret literal', () => {
  const secret = 'live-secret-value';
  const hits = findingsFor('SECRET', [
    file('src/config.js', [`const apiKey = "${secret}";`])
  ]);

  assert.equal(hits.length, 1);
  assert.equal(hits[0].message.includes(secret), false);
  assert.equal(hits[0].message,
    'Secret-like value detected; review the added line without sharing sensitive contents.');
});

test('ENV_FILE flags .env files, including named variants, but not similarly named files', () => {
  const hits = findingsFor('ENV_FILE', [
    file('.env', []),
    file('config/.env.production', []),
    file('src/env.js', []),
    file('.environment', [])
  ]);

  assert.deepEqual(hits.map((finding) => finding.file), [
    '.env',
    'config/.env.production'
  ]);
});

test('ARTIFACT flags binaries, generated directories, and artifact extensions with asset guards', () => {
  const hits = findingsFor('ARTIFACT', [
    file('release/app.zip', [], { isBinary: true }),
    file('build/output.js'),
    file('src/compiled.class'),
    file('assets/archive.zip'),
    file('public/image.png', [], { isBinary: true }),
    file('src/icon.svg', [], { isBinary: true })
  ]);

  assert.deepEqual(hits.map((finding) => finding.file), [
    'release/app.zip',
    'build/output.js',
    'src/compiled.class'
  ]);
});

test('DEBUG flags debug statements in code but ignores docs, examples, and test fixtures', () => {
  const hits = findingsFor('DEBUG', [
    file('src/app.js', ['console.debug("state");']),
    file('src/worker.ts', ['debugger;']),
    file('docs/guide.md', ['console.debug("example");']),
    file('examples/demo.js', ['debugger;']),
    file('test/app.test.js', ['console.debug("test");'])
  ]);

  assert.deepEqual(hits.map((finding) => finding.file), [
    'src/app.js',
    'src/worker.ts'
  ]);
});

test('TODO flags TODO and FIXME in code but ignores docs and test fixtures', () => {
  const hits = findingsFor('TODO', [
    file('src/app.js', ['// TODO finish this']),
    file('src/worker.ts', ['// FIXME handle retry']),
    file('README.md', ['TODO: documentation example']),
    file('fixtures/sample.js', ['// FIXME example fixture'])
  ]);

  assert.deepEqual(hits.map((finding) => finding.file), [
    'src/app.js',
    'src/worker.ts'
  ]);
});

test('CONFLICT flags conflict marker lines and ignores ordinary similar text', () => {
  const hits = findingsFor('CONFLICT', [
    file('src/merge.js', [
      '<<<<<<< HEAD',
      '=======',
      '>>>>>>> feature'
    ]),
    file('src/ordinary.js', [
      'const text = ">>>>>>> not a marker";',
      'const text = "======= trailing text";',
      '<<<<<< not enough arrows'
    ])
  ]);

  assert.equal(hits.length, 3);
  assert.deepEqual(hits.map((finding) => finding.line), [1, 2, 3]);
});

test('WHITESPACE flags trailing spaces or tabs but allows internal whitespace', () => {
  const hits = findingsFor('WHITESPACE', [
    file('src/space.js', [
      'const value = 1; ',
      'const other = 2;\t',
      'const clean = "has internal spacing";'
    ])
  ]);

  assert.deepEqual(hits.map((finding) => finding.line), [1, 2]);
});

test('TESTS warns for source changes without tests and is guarded by tests, docs, and scripts', () => {
  const withoutTests = findingsFor('TESTS', [
    file('src/only-source.ts', ['export const value = 2;']),
    file('docs/example.js', ['const documented = true;']),
    file('scripts/build.js', ['const built = true;'])
  ]);
  assert.equal(withoutTests.length, 1);
  assert.equal(withoutTests[0].file, 'src/only-source.ts');

  const withTests = findingsFor('TESTS', [
    file('src/app.js', ['const value = 1;']),
    file('test/app.test.js', ['assert.equal(1, 1);'])
  ]);
  assert.equal(withTests.length, 0);
});

test('analyzeDiff deduplicates findings and applies the score formula', () => {
  const diff = [
    unifiedDiff('src/app.js', [
      'const apiKey = "live-secret-value"; ',
      'console.debug("debug");',
      'TODO finish this'
    ]),
    unifiedDiff('src/other.js', [
      'const password = "another-live-value"; '
    ])
  ].join('\n');

  const result = analyzeDiff(diff);

  // Unique findings: SECRET x2, WHITESPACE x2, DEBUG x1, TODO x1, TESTS x1.
  // Four fail findings and three warnings produce 100 - 25*4 - 10*3 = 0.
  assert.equal(result.findings.length, 7);
  assert.equal(result.score, 0);
  assert.equal(result.passed, false);
});

test('analyzeDiff clamps the score to zero when many unique failures exist', () => {
  const diff = [
    unifiedDiff('src/a.js', ['const apiKey = "first-live-value";']),
    unifiedDiff('src/b.js', ['const password = "second-live-value";']),
    unifiedDiff('src/c.js', ['const apiKey = "third-live-value";']),
    unifiedDiff('src/d.js', ['const secret = "fourth-live-value";'])
  ].join('\n');

  const result = analyzeDiff(diff);
  assert.equal(result.score, 0);
});

test('analyzeDiff gives a clean diff 100 and strict mode fails warnings', () => {
  const clean = analyzeDiff(unifiedDiff('README.md', ['A clean documentation line.']));
  assert.equal(clean.score, 100);
  assert.equal(clean.passed, true);
  assert.deepEqual(clean.findings, []);

  // DEBUG (-10) + TESTS (-10) = 80
  const warningDiff = unifiedDiff('src/app.js', ['console.debug("temporary");']);
  const normal = analyzeDiff(warningDiff);
  const strict = analyzeDiff(warningDiff, { strict: true });

  assert.equal(normal.score, 80);
  assert.equal(normal.passed, true);
  assert.equal(strict.score, 80);
  assert.equal(strict.passed, false);
});

test('analyzeDiff counts unique rule, file, and line findings for its score', () => {
  const diff = unifiedDiff('src/app.js', [
    'const apiKey = "same-live-value";',
    'const apiKey = "same-live-value";'
  ]);
  const result = analyzeDiff(diff);

  // SECRET x2 (-50) + TESTS (-10) = 40
  assert.equal(result.findings.filter((finding) => finding.rule === 'SECRET').length, 2);
  assert.equal(result.score, 40);
});

test('CLI --help prints usage and exits successfully', (t) => {
  const result = spawnSync(process.execPath, [
    path.join(__dirname, '..', 'bin', 'pr-check.js'),
    '--help'
  ], { encoding: 'utf8' });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Usage: pr-check \[options\]/);
  assert.match(result.stdout, /--strict/);
});

test('CLI --file prints text results and exits 1 for a failing diff', (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-check-test-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const diffPath = path.join(directory, 'sample.diff');
  fs.writeFileSync(diffPath, unifiedDiff('src/app.js', [
    'const apiKey = "live-secret-value";'
  ]));

  const result = spawnSync(process.execPath, [
    path.join(__dirname, '..', 'bin', 'pr-check.js'),
    '--file',
    diffPath
  ], { encoding: 'utf8' });

  assert.equal(result.status, 1);
  // SECRET (-25) + TESTS (-10) = 65
  assert.match(result.stdout, /Score: 65\/100/);
  assert.match(result.stdout, /\[FAIL\] SECRET src\/app\.js:1/);
});

test('CLI --json emits parseable JSON with expected fields', (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-check-test-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const diffPath = path.join(directory, 'sample.diff');
  fs.writeFileSync(diffPath, unifiedDiff('README.md', ['A clean line.']));

  const result = spawnSync(process.execPath, [
    path.join(__dirname, '..', 'bin', 'pr-check.js'),
    '--file',
    diffPath,
    '--json'
  ], { encoding: 'utf8' });

  assert.equal(result.status, 0, result.stderr);
  const parsed = JSON.parse(result.stdout);
  assert.equal(parsed.version, '1.0');
  assert.equal(parsed.score, 100);
  assert.equal(parsed.passed, true);
  assert.deepEqual(parsed.findings, []);
});

test('CLI --strict turns warning-only results into a failing exit code', (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-check-test-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const diffPath = path.join(directory, 'warning.diff');
  fs.writeFileSync(diffPath, unifiedDiff('src/app.js', ['console.debug("temporary");']));

  const normal = spawnSync(process.execPath, [
    path.join(__dirname, '..', 'bin', 'pr-check.js'),
    '--file',
    diffPath
  ], { encoding: 'utf8' });
  const strict = spawnSync(process.execPath, [
    path.join(__dirname, '..', 'bin', 'pr-check.js'),
    '--file',
    diffPath,
    '--strict'
  ], { encoding: 'utf8' });

  assert.equal(normal.status, 0, normal.stderr);
  assert.equal(strict.status, 1);
  assert.match(strict.stdout, /Status: FAIL/);
});

test('CLI rejects an invalid flag with exit code 1 and usage on stderr', () => {
  const result = spawnSync(process.execPath, [
    path.join(__dirname, '..', 'bin', 'pr-check.js'),
    '--not-a-real-option'
  ], { encoding: 'utf8' });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /unknown option: --not-a-real-option/);
  assert.match(result.stderr, /Usage: pr-check \[options\]/);
});

