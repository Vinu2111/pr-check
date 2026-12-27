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
