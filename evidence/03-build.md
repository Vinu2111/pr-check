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
      current = {
        path: '',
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
      if (source === '/dev/null') current.isNew = true;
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

=== FILE: src/rules.js ===
'use strict';

const path = require('node:path');

const RULES = Object.freeze([
  { id: 'SECRET', severity: 'fail' },
  { id: 'ENV_FILE', severity: 'fail' },
  { id: 'ARTIFACT', severity: 'warn' },
  { id: 'DEBUG', severity: 'warn' },
  { id: 'TODO', severity: 'warn' },
  { id: 'CONFLICT', severity: 'fail' },
  { id: 'WHITESPACE', severity: 'fail' },
  { id: 'TESTS', severity: 'warn' }
]);

const SECRET_PATTERNS = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i,
  /\b(?:api[_-]?key|secret|access[_-]?token|auth[_-]?token|password|passwd)\b\s*[:=]\s*["']?([^\s"'`,;]+)/i,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /\bsk-[A-Za-z0-9]{20,}\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/
];

const PLACEHOLDER_RE = /(?:example|changeme|your[_ -]?key|dummy|fake|placeholder|xxx)/i;
const TEST_PATH_RE = /(?:^|\/)(?:test|tests|__tests__|fixtures?|examples?)(?:\/|$)|(?:^|\/)[^/]*(?:\.test|\.spec)\.[^/]+$/i;
const DOC_PATH_RE = /(?:^|\/)(?:docs?|examples?)(?:\/|$)|\.(?:md|mdx|rst|txt)$/i;
const TEST_FILE_RE = /(?:^|\/)(?:test|tests|__tests__|spec)(?:\/|$)|(?:^|\/)[^/]*\.(?:test|spec)\.[^/]+$/i;
const ASSET_PATH_RE = /(?:^|\/)(?:assets?|images?|fonts?|public)(?:\/|$)/i;
const ARTIFACT_NAME_RE = /\.(?:exe|dll|so|dylib|zip|tar|gz|pyc|class|jar)$/i;
const SOURCE_EXT_RE = /\.(?:c|cc|cpp|cs|go|h|hpp|java|js|jsx|mjs|cjs|php|py|rb|rs|sh|swift|ts|tsx|vue)$/i;
const NEVER_SOURCE_RE = /(?:^|\/)(?:docs?|examples?|scripts?)(?:\/|$)/i;
const DEBUG_RE = /\b(?:console\.debug|debugger\s*;?|log\.debug|print\s*\(\s*["']DEBUG\b)/i;
const TODO_RE = /\b(?:TODO|FIXME)\b/i;

function runRules(files) {
  const findings = [];
  const byId = new Map(RULES.map((rule) => [rule.id, rule]));

  function add(ruleId, file, line, message) {
    const rule = byId.get(ruleId);
    findings.push({
      rule: ruleId,
      severity: rule.severity,
      message,
      file: file.path,
      line
    });
  }

  for (const file of files) {
    const normalizedPath = file.path.replace(/\\/g, '/');
    const lowerPath = normalizedPath.toLowerCase();
    const additions = Array.isArray(file.additions) ? file.additions : [];

    if (/(?:^|\/)\.env(?:\.[^/]*)?$/i.test(normalizedPath)) {
      add('ENV_FILE', file, undefined, 'Changed environment file; review it for accidentally committed configuration.');
    }

    if (file.isBinary || ARTIFACT_NAME_RE.test(lowerPath) ||
        /(?:^|\/)(?:dist|build|coverage|target)(?:\/|$)/i.test(lowerPath)) {
      if (!ASSET_PATH_RE.test(lowerPath) && !/\.(?:png|jpe?g|gif|svg|webp|ico|woff2?|ttf|otf|eot)$/i.test(lowerPath)) {
        add('ARTIFACT', file, undefined, 'Binary or generated artifact changed; confirm it belongs in the pull request.');
      }
    }

    const isTestFixture = TEST_PATH_RE.test(normalizedPath);
    const isDocOrExample = DOC_PATH_RE.test(normalizedPath) || isTestFixture;

    for (const addition of additions) {
      const content = addition.content;
      if (!isTestFixture && hasSecret(content) && !PLACEHOLDER_RE.test(content)) {
        add('SECRET', file, addition.line, 'Secret-like value detected; review the added line without sharing sensitive contents.');
      }

      if (!isDocOrExample && DEBUG_RE.test(content)) {
        add('DEBUG', file, addition.line, 'Debug logging or a debugger statement was added.');
      }

      if (!isDocOrExample && TODO_RE.test(content)) {
        add('TODO', file, addition.line, 'TODO or FIXME marker was added to code.');
      }

      if (/^(?:<<<<<<<(?:\s|$)|=======\s*$|>>>>>>>(?:\s|$))/.test(content)) {
        add('CONFLICT', file, addition.line, 'Merge conflict marker was added.');
      }

      if (/[ \t]+$/.test(content)) {
        add('WHITESPACE', file, addition.line, 'Added line has trailing whitespace.');
      }
    }
  }

  const hasSourceChanges = files.some((file) => {
    const p = file.path.replace(/\\/g, '/');
    return SOURCE_EXT_RE.test(p) && !NEVER_SOURCE_RE.test(p) && !TEST_FILE_RE.test(p) &&
      !TEST_PATH_RE.test(p);
  });
  const hasChangedTests = files.some((file) => TEST_FILE_RE.test(file.path.replace(/\\/g, '/')) ||
    TEST_PATH_RE.test(file.path.replace(/\\/g, '/')));

  if (hasSourceChanges && !hasChangedTests) {
    const sourceFile = files.find((file) => {
      const p = file.path.replace(/\\/g, '/');
      return SOURCE_EXT_RE.test(p) && !NEVER_SOURCE_RE.test(p) && !TEST_FILE_RE.test(p) &&
        !TEST_PATH_RE.test(p);
    });
    add('TESTS', sourceFile, undefined, 'Source files changed without changed test files; review test coverage.');
  }

  return findings;
}

function hasSecret(content) {
  return SECRET_PATTERNS.some((pattern) => pattern.test(content));
}

module.exports = { RULES, runRules };
=== END FILE ===

=== FILE: src/analyzer.js ===
'use strict';

const { parseDiff } = require('./diff-parser');
const { runRules, RULES } = require('./rules');

function analyzeDiff(diffText, options = {}) {
  const files = parseDiff(diffText);
  const findings = runRules(files);
  const unique = new Map();

  for (const finding of findings) {
    unique.set(`${finding.rule}\0${finding.file}\0${finding.line ?? ''}`, finding);
  }

  const uniqueFindings = [...unique.values()];
  const failCount = uniqueFindings.filter((finding) => finding.severity === 'fail').length;
  const warnCount = uniqueFindings.filter((finding) => finding.severity === 'warn').length;
  const score = Math.max(0, Math.min(100, 100 - 25 * failCount - 10 * warnCount));
  const passed = options.strict ? failCount === 0 && warnCount === 0 : failCount === 0;

  return {
    version: '1.0',
    score,
    passed,
    findings: uniqueFindings
  };
}

module.exports = { analyzeDiff };
=== END FILE ===

=== FILE: src/formatters.js ===
'use strict';

function formatText(result) {
  const lines = [
    `pr-check ${result.version}`,
    `Score: ${result.score}/100`,
    `Status: ${result.passed ? 'PASS' : 'FAIL'}`
  ];

  if (!result.findings.length) {
    lines.push('No findings.');
  } else {
    lines.push('', 'Findings:');
    for (const finding of result.findings) {
      const location = finding.file
        ? `${finding.file}${Number.isInteger(finding.line) ? `:${finding.line}` : ''}`
        : '';
      lines.push(
        `- [${finding.severity.toUpperCase()}] ${finding.rule}${location ? ` ${location}` : ''}: ${finding.message}`
      );
    }
  }

  return `${lines.join('\n')}\n`;
}

function formatJson(result) {
  return `${JSON.stringify(result, null, 2)}\n`;
}

module.exports = { formatText, formatJson };
=== END FILE ===

=== FILE: bin/pr-check.js ===
#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { analyzeDiff } = require('../src/analyzer');
const { formatText, formatJson } = require('../src/formatters');

const USAGE = `Usage: pr-check [options]

Options:
  --file <path>  Analyze a unified diff file
  --staged       Analyze staged changes
  --base <ref>   Compare the working tree against a Git ref
  --json         Emit JSON
  --strict       Treat warnings as failures
  --help         Show this help
`;

function fail(message) {
  process.stderr.write(`pr-check: ${message}\n`);
  process.stderr.write(USAGE);
  process.exit(1);
}

function parseArgs(args) {
  const options = { strict: false, json: false, source: null };

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--help') options.help = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--strict') options.strict = true;
    else if (arg === '--staged') {
      if (options.source) throw new Error('choose only one diff source');
      options.source = { type: 'staged' };
    } else if (arg === '--file' || arg === '--base') {
      if (options.source) throw new Error('choose only one diff source');
      const value = args[++i];
      if (!value || value.startsWith('--')) throw new Error(`${arg} requires a value`);
      options.source = arg === '--file'
        ? { type: 'file', value }
        : { type: 'base', value };
    } else {
      throw new Error(`unknown option: ${arg}`);
    }
  }

  return options;
}

function gitDiff(args) {
  const result = spawnSync('git', ['diff', ...args], { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.trim() || 'git diff failed');
  return result.stdout;
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    fail(error.message);
  }

  if (options.help) {
    process.stdout.write(USAGE);
    return;
  }

  try {
    let diff;
    if (options.source?.type === 'file') {
      diff = fs.readFileSync(options.source.value, 'utf8');
    } else if (options.source?.type === 'staged') {
      diff = gitDiff(['--cached']);
    } else if (options.source?.type === 'base') {
      diff = gitDiff([options.source.value]);
    } else {
      diff = gitDiff([]);
      diff += gitDiff(['--cached']);
    }

    const result = analyzeDiff(diff, { strict: options.strict });
    process.stdout.write(options.json ? formatJson(result) : formatText(result));
    process.exitCode = result.passed ? 0 : 1;
  } catch (error) {
    process.stderr.write(`pr-check: ${error.message}\n`);
    process.exitCode = 1;
  }
}

main();
=== END FILE===