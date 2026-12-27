# pr-check v1.0

Catch common PR hygiene issues in a Git diff before opening a pull request. `pr-check` is a Node.js CLI, a browser demo, and a GitHub Action. It flags potential issues for review; it does not verify code correctness, test coverage, or whether a secret is live.

## Quick start

Requires Node.js 22+. Zero runtime dependencies.

```sh
node bin/pr-check.js
node bin/pr-check.js --staged
node bin/pr-check.js --file changes.diff
```

## CLI flags

| Flag | Purpose |
|---|---|
| `--file <path>` | Check a unified diff file |
| `--staged` | Check staged changes |
| `--base <ref>` | Compare the working tree with a Git ref |
| `--json` | Output JSON |
| `--strict` | Treat warnings as failures |
| `--help` | Show usage |

## Rules

- **SECRET** (fail): Secret-like values in added lines; skips clear placeholders and test fixtures.
- **ENV_FILE** (fail): Changed `.env` files; contents are not inspected or exposed.
- **ARTIFACT** (warn): Accidental binary or generated files.
- **DEBUG** (warn): Added debug logging or debugger statements.
- **TODO** (warn): Added TODO/FIXME markers in code.
- **CONFLICT** (fail): Added merge-conflict markers.
- **WHITESPACE** (fail): Trailing whitespace and other diff-reported whitespace errors.
- **TESTS** (warn): Changed source without changed tests; review hint only.

## Tests

Run the built-in test suite:

```sh
node --test
```

Expected result: 24 passing tests.

## Demo and automation

Open [`docs/index.html`](docs/index.html) for the live browser demo. GitHub Actions automation can run `pr-check` on pull requests.