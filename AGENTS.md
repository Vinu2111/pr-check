# AGENTS.md — pr-check

Instructions for Codex and contributors working in this repository.

## Project goal
`pr-check` is a zero-dependency Node.js CLI, static web scorecard (`docs/index.html`), and GitHub Action that checks a `git diff` (and optionally commit history / branch status) for common open-source pre-PR hygiene issues before opening a pull request.

## Conventions
- Runtime: Node.js 22+ (CommonJS, no runtime dependencies, no bundler).
- Testing: Built-in `node:test` and `node:assert/strict`. Run with `node --test`.
- Keep changes minimal, readable, and well-scoped. No unrelated refactoring.
- Never commit secrets, tokens, `.env` files, or real personal/customer data.
- Never weaken or delete tests to make a check pass.

## Expected commands
- Run tests: `node --test`
- Run CLI on staged/working diff: `node bin/pr-check.js`
- Run CLI on a diff file: `node bin/pr-check.js --file path/to.diff`
- Run CLI with JSON output: `node bin/pr-check.js --json`

## Model & reasoning-effort policy
Match reasoning effort to task complexity to stay disciplined with usage:
- `low`: repo inspection, short summaries, docs, README edits, formatting.
- `medium`: feature implementation, unit tests, small bug fixes, CI YAML.
- `high`: architecture specs (`SPEC.md`), rule false-positive tradeoffs, code reviews (`codex exec review`).

## Evidence logging
Every Codex session should save its JSONL log and final output under `evidence/` so the lifecycle stages, models, effort levels, and token usage are verifiable.
