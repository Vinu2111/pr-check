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
