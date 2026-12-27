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
