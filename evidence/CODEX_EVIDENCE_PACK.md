# Codex Evidence Pack — pr-check v1.0

- **Repository:** https://github.com/Vinu2111/pr-check
- **Live Demo:** https://vinu2111.github.io/pr-check/
- **Challenge Window:** Workshop date 2026-12-26 (submission within 1 month)
- **CLI Version:** codex-cli 0.180.0 (OpenAI Codex, ChatGPT Free plan)
- **Transparency note:** Understand, Plan, Build, Test, Review, and Document outputs were generated via real `codex exec` sessions with raw JSONL logs saved under `evidence/`. File extraction, running `node --test`, git commits, GitHub Actions YAML, and the static demo page were orchestrated in Antigravity.

## Stage-by-Stage Codex Run Log (from raw JSONL)

| Stage | Effort | Thread ID | Input Tokens | Cached Input | Output Tokens | Reasoning Tokens | Rationale |
|---|---|---|---:|---:|---:|---:|---|
| 1. Understand | `low` | `01a2b589-bb41-7342-a93e-c5f4265b3dd9` | 13950 | 9856 | 186 | 0 | Short scope & risk checklist — low effort saves quota. |
| 2. Plan | `high` | `01a2b589-f8d6-7942-881e-c0cd3f3f830d` | 13754 | 9856 | 783 | 162 | Architecture, rule severities, and false-positive tradeoffs justify high effort. |
| 3. Build | `medium` | `01a2b58a-d33c-7dc2-b386-a17042e2e57f` | 14507 | 9856 | 3497 | 0 | Focused v1.0 implementation across 5 small CommonJS files. |
| 4. Test | `medium` | `01a2b58c-3d27-7650-9f9e-428ac1587bc1` | 17051 | 9856 | 3709 | 0 | 24 unit + CLI integration tests covering rules and guardrails. |
| 5. Review | `high` | `01a2b58d-79a8-7541-9b80-28d751a3343c` | 17579 | 9856 | 1615 | 649 | Diagnosing real parser bugs vs test fixture mismatches. |
| 6. Document | `low` | `01a2b58e-aa9b-7130-884a-24fb41f3dae3` | 14109 | 9856 | 405 | 0 | Concise README drafting from existing SPEC.md. |
| **Total** | — | — | **90950** | **59136** | **10195** | **811** | — |

## All 8 Lifecycle Stages

1. **Understand** — `evidence/01-understand.md` & `.jsonl` (`--effort low`). Identified 8 reliable diff-only checks, 3 false positives, and v1.0 non-goals.
2. **Plan** — `SPEC.md`, `evidence/02-plan.md` & `.jsonl` (`--effort high`). Defined architecture, 8 rules, severities, scoring formula, exit codes, CLI flags, and JSON schema.
3. **Build** — `src/diff-parser.js`, `src/rules.js`, `src/analyzer.js`, `src/formatters.js`, `bin/pr-check.js` (`--effort medium`, `evidence/03-build.*`).
4. **Test** — `test/pr-check.test.js` (`--effort medium`, `evidence/04-test.*`). 24 built-in `node:test` tests; initial run caught 2 real parser bugs + test expectation mismatches.
5. **Review** — `evidence/05-review.md` & `.jsonl` (`--effort high`). Fixed deleted-file (`+++ /dev/null`) and `GIT binary patch` handling in `src/diff-parser.js`. Re-ran `node --test`: **24/24 passed**.
6. **Document** — `README.md` (`--effort low`, `evidence/06-document.*`) and `AGENTS.md`.
7. **Ship** — Public GitHub repository + zero-dependency browser demo in `docs/index.html` (GitHub Pages ready).
8. **Automate** — `.github/workflows/ci.yml` (CI tests + PR diff check), `.github/workflows/weekly-hygiene.yml` (weekly Monday schedule), and `.codex/skills/pr-check/SKILL.md`.

## Codex Capabilities Used

- `AGENTS.md` repository instructions and model/effort policy
- `codex exec` with `--sandbox read-only`, `--effort low|medium|high`, `--json`, and `-o`
- Reusable Codex skill: `.codex/skills/pr-check/SKILL.md`
- Raw JSONL audit trail in `evidence/*.jsonl`

## Honest Engineering Notes

- On native Windows (without WSL2), `codex exec --sandbox workspace-write` blocked `powershell.exe` subprocesses by policy. Rather than bypassing the sandbox, Stages 3–5 used `--sandbox read-only` with structured file blocks.
- Initial `node --test` run returned **17 pass / 7 fail**; Codex high-effort review separated 2 real bugs in `src/diff-parser.js` from test fixture mismatches. Final run: **24 pass / 0 fail**.

## Commit History

```text
a6a08cb docs: add Codex Evidence Pack with real JSONL token metrics
1bc0817 docs: add live browser demo, README, GitHub Actions CI/schedule, and Codex skill
51b775e test: add node:test suite and fix diff-parser deleted/binary handling from Codex review
a93d7de feat: implement pr-check v1.0 rule engine, analyzer, formatters, and CLI
477e415 docs: add SPEC.md and Understand/Plan Codex evidence
a72f4bb chore: initialize pr-check repo with AGENTS.md and package.json
```
