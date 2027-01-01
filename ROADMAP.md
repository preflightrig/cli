# Roadmap

Agents are the primary user of every tool ([decisions/0003](decisions/0003-agents-are-the-primary-user.md)). This is how each one is meant to grow. This is a plan, not a promise: each step starts as a spec in `specs/`, and anything that changes direction is recorded in `decisions/`.

## `preflightrig check` — readiness check

- **0.1:** four checks by file name — agent instructions, specs, tests (JS/TS), linter.
- **0.2:** declare, then verify ([decisions/0002](decisions/0002-declare-then-verify.md)). Five checks with three statuses and evidence.
- **0.3:** right first, and useful at the moment of a change ([specs/0004](specs/0004-check-for-agents.md), [decisions/0004](decisions/0004-facts-decide-doubts-are-asked.md)): problems, questions and what was not checked instead of grades; `--changed`; an exam on repositories nobody had looked at ([docs/exam.md](docs/exam.md)).
- **0.4:** an answer the agent can trust ([specs/0007](specs/0007-the-agent-can-trust-the-answer.md)): it reads every instruction file an agent would load, `--changed` separates what the change broke from what was already wrong, and scripts of any name and `make` targets are checked. With another exam on new repositories, next to other linters.
- **0.5 (now):** any project, not only code ([specs/0012](specs/0012-any-project-not-only-code.md)): it says first what it left out, finds what is in another folder, and counts the words that are always loaded. In 0.5.1 it looks for a path before it gives a reason not to ([specs/0013](specs/0013-look-first-and-say-it-all.md)).
- **After that:** a result for every instruction line, so that an agent reads only what is left; a comparison of agents with and without the tool, starting with [specs/0008](specs/0008-does-naming-the-check-help.md); a way to accept a question; an optional skill; `just`; line references, names tied to a file, environment variables and versions; more ways of declaring (tables, prose without backticks) as real repos show them.
- **To be seen:** the test tube on a light background and in Windows Terminal. Nobody has looked at it there.
- **Later:** reuse `lint-spec` to report declared specs that are empty or vague.

## `preflightrig lint-spec` — spec linter (waiting)

- Starts when `check` has passed its exam and a comparison shows it helps an agent (decisions/0004). The same goes for `risk`.
- Deterministic rules, no LLM calls: success criteria present, out of scope present, decisions with an owner, no open questions or placeholders.
- `status: draft` reports without failing; `status: ready` (or no status) fails on errors. `--strict` turns warnings into errors.
- Starting point: the rule catalogue drafted on 2026-12-17, rewritten in English, one test per rule.

## `npm create preflightrig` — environment installer

- **Next:** a new project starts with its guards against disorder in place ([specs/0010](specs/0010-the-guards-come-with-the-repository.md), [decisions/0005](decisions/0005-reuse-the-guards-and-watch-them.md)). Next.js first.
- Writes what `check` reports as missing: `AGENTS.md`, a first spec, a CI workflow. Asks before writing each file; never overwrites.
- Published as [`create-preflightrig`](https://github.com/preflightrig/create) since 2026-12-23: a short `AGENTS.md` with commands that exist, and a spec template.

## The route — how a change travels from idea to merge

The first idea behind this project, and the reason for the other tools: install, in any repository, a way of working where agents build and checks decide. It is not specified yet. It has three layers:

1. **Specs an agent can draft and a script can check.** The person says what they want and decides; the agent writes the spec; fixed rules say whether it is ready.
2. **A routed process.** Each change is in one state (pending, active, in review, done). Each step has its own instructions, a clear exit condition, and stops for a person only where it must.
3. **Checks on the result, not on the story.** A test that fails before and passes after, the spec's own verification run in CI, and `risk` to say what can merge without a person.

How it grows: this repository uses it first, in its smallest form. A piece is published only after it has worked here, and each one can be used alone. `lint-spec` is layer 1, `risk` is part of layer 3, and the installer puts the pieces in place. `check` comes first, because every step relies on instructions that are true.

## `preflightrig risk` — change-risk classifier (waiting, except for changes to a guard: [spec 0010](specs/0010-the-guards-come-with-the-repository.md))

- Reads a diff and classifies it (low / review / block) from deterministic signals: files touched, migrations, auth, dependency changes.

## Ideas, not yet scheduled

- **Repo memory** (a first part is proposed in [specs/0011](specs/0011-one-place-for-each-truth.md)). A persistent, agent-agnostic memory that lives in the repo: decisions, conventions and lessons that any agent reads at the start of a session and updates at the end. Candidates: `check` verifies a decision log exists; `create` scaffolds `decisions/` and a memory file; a `memory` subcommand appends and compacts entries. This repo's `decisions/` folder is the first prototype.
