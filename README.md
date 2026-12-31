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

Try the live browser demo at [vinu2111.github.io/pr-check](https://vinu2111.github.io/pr-check/) or open [`docs/index.html`](docs/index.html) locally.

Use `pr-check` as a composite GitHub Action (defined in [`action.yml`](action.yml)):

```yaml
- uses: actions/checkout@v4
  with:
    fetch-depth: 0

- uses: Vinu2111/pr-check@main
  with:
    strict: 'false'
    json: 'true'
```

Or run the CLI directly in a workflow (see [`.github/workflows/ci.yml`](.github/workflows/ci.yml)):

```yaml
- uses: actions/checkout@v4
  with:
    fetch-depth: 0

- uses: actions/setup-node@v4
  with:
    node-version: 22

- name: Run pr-check on PR diff
  if: github.event_name == 'pull_request'
  run: node bin/pr-check.js --base origin/${{ github.base_ref }} --json
```

## License

MIT — see [`LICENSE`](LICENSE).
