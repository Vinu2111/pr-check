# pr-check v1.0 Specification

## Scope

A zero-dependency Node.js 22+ CommonJS CLI, static browser demo, and GitHub Action. Analyze diffs for PR hygiene; do not claim to verify correctness, test adequacy, secret validity, or security. Checks requiring external services, repository-wide context, language-specific parsers, or project-specific policy are out of scope.

## File layout

- `src/diff-parser.js` — parse unified diffs
- `src/rules.js` — define checks and guardrails
- `src/analyzer.js` — run checks and calculate score
- `src/formatters.js` — text and JSON output
- `bin/pr-check.js` — CLI entry point
- `docs/index.html` — static browser demo
- `test/*.test.js` — built-in `node:test` tests

## Rules

| ID | Severity | Check and false-positive guardrail |
|---|---|---|
| `SECRET` | fail | Secret-like values in added lines; ignore clear placeholders and test fixtures. Never claim a value is live. |
| `ENV_FILE` | fail | Changed `.env` files; do not inspect or expose file contents. |
| `ARTIFACT` | warn | Accidental binary or generated files; allow intentional project assets and generated files. |
| `DEBUG` | warn | Added debug logging or debugger statements; avoid flagging documentation or examples. |
| `TODO` | warn | Added TODO/FIXME markers in code; ignore documentation and examples. |
| `CONFLICT` | fail | Added merge-conflict markers in changed lines. |
| `WHITESPACE` | fail | Added lines with trailing whitespace or other diff-reported whitespace errors. |
| `TESTS` | warn | Source files added or modified without changed test files; flag for review only because diffs cannot prove coverage. |

## Score and exit codes

Start at 100. Subtract 25 per unique `fail` finding and 10 per unique `warn` finding; clamp the result to 0–100. Exit `0` when no failures are present, otherwise `1`. With `--strict`, warnings also cause exit `1`.

## CLI

- `--file <path>` — analyze a unified diff file
- `--staged` — analyze staged changes
- `--base <ref>` — compare the working tree against a Git ref
- `--json` — emit JSON
- `--strict` — treat warnings as failures
- `--help` — print usage

## JSON output schema

```json
{
  "version": "1.0",
  "score": 0,
  "passed": false,
  "findings": [
    {
      "rule": "RULE_ID",
      "severity": "fail",
      "message": "Description",
      "file": "path",
      "line": 1
    }
  ]
}
```