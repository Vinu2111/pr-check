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
