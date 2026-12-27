---
name: pr-check
description: Run pr-check against the current git diff before opening a pull request and fix any reported hygiene issues.
---

# pr-check skill

Use this skill before opening or updating a pull request:

1. Run `node bin/pr-check.js --json` in the repo root (or `--base origin/main` to inspect branch changes).
2. Summarize the score, pass/fail status, and each finding (`rule`, `severity`, `file`, `line`, `message`).
3. Do not print or echo any potential secret value.
4. For each `fail` finding, propose or apply the smallest fix (never weaken rules or tests to hide an issue).
5. Re-run `node --test` and `node bin/pr-check.js --json` to confirm the fix passes.
