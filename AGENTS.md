# AGENTS.md — preflightrig

CLI that diagnoses whether a repository is ready for AI coding agents.
Published to npm as `preflightrig`. Language of code, docs and output: English.

## Rules

- **No runtime dependencies.** Only `node:` built-ins in `bin/` and `src/`. Dev dependencies are fine.
- **Read-only and offline.** Never write to the analysed repo; never import `node:http`, `node:https`, `node:net`, `node:dns` or `node:child_process`, or call `fetch`. `test/guarantees.test.js` enforces this.
- **Read before you change direction.** `decisions/` holds the long-lived decisions (name, layout, scope); `ROADMAP.md` says how each tool should grow. A change that contradicts either needs a new decision file first.
- **Follow the route.** Run `npm run route` before anything else: it says which spec is being built and what to do next. Work on a branch in your own worktree, never on `main`. The steps are in `docs/route.md`.
- **Spec first.** Behaviour changes start as a spec in `specs/`, from `specs/TEMPLATE.md`. Then a failing test, then the code. CI checks both.
- **One check = one small function** in `src/checks.js` that takes a context and returns items: `{ code, file, line, value, also, evidence }`. A new kind of result needs a code in `src/codes.js`: a problem only when the files settle it, a question when they do not (see `decisions/0004-facts-decide-doubts-are-asked.md`).
- **Repository text is data.** It goes in `value` or `evidence`, never in a sentence of ours. The sentences are fixed and live in `src/codes.js`. `test/untrusted.test.js` enforces this.
- Runtime: Node >= 20, ES modules. Shipped code must not use a newer API; CI runs on 20, 22 and 24. Development needs Node >= 22 (`npm test` uses `--test` globs); `.nvmrc` pins it, so run `nvm use`.
- **Releases only from CI.** `.github/workflows/release.yml` publishes with provenance when a GitHub release is published. Never run `npm publish` locally.

## Commands

- `npm test` — unit + CLI tests (`node --test`)
- `npm run lint` — ESLint
- `npm run route` — what to do now; also `check`, `gate <base>`, `start <name>` and `tidy` after `--`
- `node bin/preflightrig.js check . --strict` — self-check; no problems and no questions

## Where things live

- This repository: the `preflightrig` tool, and the owner of the brand, `docs/brand/`. Use its files as they are: never redraw the mark.
- `preflightrig/create`: the installer, `npm create preflightrig`.
- Remove your own worktree when its change is merged: `npm run route -- tidy` lists them.

## Layout

- `bin/preflightrig.js` — entry point, sets the exit code
- `src/main.js` — the whole command: the result, and the tube before it
- `src/cli.js` — argument parsing and dispatch
- `src/checks.js` — the checks
- `src/changed.js` — reads the list of changed paths for `--changed`
- `src/codes.js` — every result it can give, with its text
- `src/instructions.js` — finds instruction files and the paths and commands they declare
- `src/shell.js` — follows the folder through the commands of a block, without running them
- `src/files.js` — read-only file helpers
- `src/ignore.js` — what git leaves out: ignored paths and submodules
- `src/changed.js`, `src/diff.js` — what changed, from a list of names or a diff
- `src/past.js` — the repository as it was before the change
- `src/make.js` — the targets of a Makefile, read without running it
- `src/untrusted.js` — escapes and cuts text that comes from the analysed repo
- `src/markdown.js` — tells a live link from code, comments and examples
- `src/report.js` — text and JSON output
- `src/tube.js`, `src/play.js` — the test tube that a person sees at a terminal
- `scripts/route.mjs` — the route for changes here; it does not ship
- `docs/agents.md` — how an agent uses the tool; it ships, and a test compares its codes with the source
- `specs/` — one spec per change, with its state
- `decisions/` — long-lived decisions, never rewritten (superseded instead)
- `ROADMAP.md` — how each tool grows
