# Roadmap

Agents are the primary user of every tool ([decisions/0003](decisions/0003-agents-are-the-primary-user.md)). This is how each one is meant to grow. This is a plan, not a promise: each step starts as a spec in `specs/`, and anything that changes direction is recorded in `decisions/`.

## `preflightrig check` — readiness check

- **0.1:** four checks by file name — agent instructions, specs, tests (JS/TS), linter.
- **0.2 (now):** declare, then verify ([decisions/0002](decisions/0002-declare-then-verify.md)). Five checks with three statuses (verified, detected, missing) and evidence; stale references in the instructions; tests and linters beyond JavaScript; CI evidence; `--strict`.
- **0.3.0 (next):** right first, and useful at the moment of a change ([specs/0004](specs/0004-check-for-agents.md), [decisions/0004](decisions/0004-facts-decide-doubts-are-asked.md)): problems, questions and what was not checked instead of grades; more facts; `--changed`; an accuracy exam before release.
- **After that:** a comparison of agents with and without the tool; an optional skill; nested `AGENTS.md` files in monorepo packages; recognise more ways of declaring (tables, prose without backticks) as real repos show them.
- **Later:** reuse `lint-spec` to report declared specs that are empty or vague.

## `preflightrig lint-spec` — spec linter (waiting)

- Starts when `check` has passed its exam and a comparison shows it helps an agent (decisions/0004). The same goes for `risk`.
- Deterministic rules, no LLM calls: success criteria present, out of scope present, decisions with an owner, no open questions or placeholders.
- `status: draft` reports without failing; `status: ready` (or no status) fails on errors. `--strict` turns warnings into errors.
- Starting point: the rule catalogue drafted on 2026-12-17, rewritten in English, one test per rule.

## `npm create preflightrig` — environment installer

- Writes what `check` reports as missing: `AGENTS.md`, a first spec, a CI workflow. Asks before writing each file; never overwrites.
- Published as `create-preflightrig` once it does something useful (no placeholder package).

## `preflightrig risk` — change-risk classifier (waiting)

- Reads a diff and classifies it (low / review / block) from deterministic signals: files touched, migrations, auth, dependency changes.

## Ideas, not yet scheduled

- **Repo memory.** A persistent, agent-agnostic memory that lives in the repo: decisions, conventions and lessons that any agent reads at the start of a session and updates at the end. Candidates: `check` verifies a decision log exists; `create` scaffolds `decisions/` and a memory file; a `memory` subcommand appends and compacts entries. This repo's `decisions/` folder is the first prototype.
