# Roadmap

How each tool is meant to grow. This is a plan, not a promise: each step starts as a spec in `specs/`, and anything that changes direction is recorded in `decisions/`.

## `preflightrig check` — readiness check

- **0.1.0 (now):** four checks — agent instructions, specs, tests (JS/TS), linter. Exit 0/1/2. `--json`.
- **Next:** test detection for Python, Go and Rust. Check that CI runs the tests, not only that they exist.
- **Later:** maturity levels instead of a flat count, once there are enough checks to tell levels apart. Reuse `lint-spec` to report specs that exist but are empty.

## `preflightrig lint-spec` — spec linter (0.2.0)

- Deterministic rules, no LLM calls: success criteria present, out of scope present, decisions with an owner, no open questions or placeholders.
- `status: draft` reports without failing; `status: ready` (or no status) fails on errors. `--strict` turns warnings into errors.
- Starting point: the rule catalogue drafted on 2026-12-17, rewritten in English, one test per rule.

## `npm create preflightrig` — environment installer

- Writes what `check` reports as missing: `AGENTS.md`, a first spec, a CI workflow. Asks before writing each file; never overwrites.
- Published as `create-preflightrig` once it does something useful (no placeholder package).

## `preflightrig risk` — change-risk classifier

- Reads a diff and classifies it (low / review / block) from deterministic signals: files touched, migrations, auth, dependency changes.

## Ideas, not yet scheduled

- **Repo memory.** A persistent, agent-agnostic memory that lives in the repo: decisions, conventions and lessons that any agent reads at the start of a session and updates at the end. Candidates: `check` verifies a decision log exists; `create` scaffolds `decisions/` and a memory file; a `memory` subcommand appends and compacts entries. This repo's `decisions/` folder is the first prototype.
