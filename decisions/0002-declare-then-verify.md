# 0002 — Declare, then verify

- **Status**: superseded by 0004
- **Date**: 2026-12-17
- **Decided by**: @gala1234

## Context

`preflightrig check` 0.1 recognised specs, tests and linters by file name. On real repositories this failed both ways:

- **False negatives.** TheFittClub, the best-prepared repository available, scored 2/4: its specs live in `_docs/03-tickets/` and its tests run through `test:unit` and `test:e2e`, not a `test` script.
- **False positives.** An empty or abandoned `specs/` folder passed.

A survey of the 70 most-starred public repositories with a root `AGENTS.md` (2026-12-17, file lists only, nothing executed) showed:

- Spec folders have no convention: 17 of 70 have one, under a dozen names (`plans/`, `docs/features/`, `decisions/`, `specs/`, `docs/proposals/`, `design/`, `tickets/`…).
- Test layouts do: `tests/` or `test/` (60), `*.test.ts`/`*.spec.ts` (31), `test_*.py` (18), `*_test.go` (10).
- 34 of the 70 `AGENTS.md` files already name a test command; 2 name a spec folder.
- 253 of 926 paths cited in backticks in those files (27%) do not exist.

Guessing every name is impossible, and so is knowing from the outside whether a folder is used.

## Decision

The repository declares where things are, in the agent instructions it already maintains for its agents; `preflightrig` verifies those declarations and shows the evidence. The question becomes: starting from `AGENTS.md`, can an agent find the specs and run the tests and the linter, and is what the instructions say true?

- Each check is `verified` (declared and true), `detected` (found by convention, not declared) or `missing` (absent, empty, or declared but false).
- Every result carries evidence a person can check: file, line, counts.
- A fifth check, **References**, reports cited paths that do not exist.
- Conventions stay as a fallback (`detected`), so a repo is never penalised only for not knowing about this tool.
- The tool never runs `git` or any other program: it only reads files.

## Alternatives

- **Longer lists of folder names.** Rejected: the survey shows the long tail is endless, and a name says nothing about use.
- **A config block in `package.json` or a `.preflightrig` file.** Rejected: it is a second place to keep in sync, invisible to agents, and JS-only. The instruction files are read by every agent already.
- **Judging use from git history.** Rejected: running `git` in an untrusted repository can execute programs from its config, and recency thresholds are arbitrary.

## Consequences

- Easier: results are checkable, the README can teach one pattern, the same pattern serves every agent, and stale instructions become visible.
- Harder: the tool now parses Markdown loosely; declarations written in prose without backticks are not seen. The hints show the form that is recognised.
- `lint-spec` moves from 0.2.0 to 0.3.0.
