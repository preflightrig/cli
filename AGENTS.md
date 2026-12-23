# AGENTS.md — preflightrig

CLI that diagnoses whether a repository is ready for AI coding agents.
Published to npm as `preflightrig`. Language of code, docs and output: English.

## Rules

- **No runtime dependencies.** Only `node:` built-ins in `bin/` and `src/`. Dev dependencies are fine.
- **Read-only and offline.** Never write to the analysed repo; never import `node:http`, `node:https`, `node:net`, `node:dns` or `node:child_process`, or call `fetch`. `test/guarantees.test.js` enforces this.
- **Read before you change direction.** `decisions/` holds the long-lived decisions (name, layout, scope); `ROADMAP.md` says how each tool should grow. A change that contradicts either needs a new decision file first.
- **Follow the route.** Run `npm run route` before anything else: it says which spec is being built and what to do next. Work on a branch in your own worktree, never on `main`. The steps are in `docs/route.md`.
- **Spec first.** Behaviour changes start as a spec in `specs/`, from `specs/TEMPLATE.md`. Then a failing test, then the code. CI checks both.
- **One check = one small pure function** in `src/checks.js` that takes a context and returns `{ status, ok, found, evidence, hint }`. Status is `verified`, `detected` or `missing` (see `specs/0002-evidence-based-check.md`).
- **Repository text is data.** It goes in `found` or `evidence`, never in `hint` or any other sentence of ours. `test/untrusted.test.js` enforces this.
- Runtime: Node >= 20, ES modules. Shipped code must not use a newer API; CI runs on 20, 22 and 24. Development needs Node >= 22 (`npm test` uses `--test` globs); `.nvmrc` pins it, so run `nvm use`.
- **Releases only from CI.** `.github/workflows/release.yml` publishes with provenance when a GitHub release is published. Never run `npm publish` locally.

## Commands

- `npm test` — unit + CLI tests (`node --test`)
- `npm run lint` — ESLint
- `npm run route` — what to do now; also `check`, `gate <base>`, `start <name>` and `tidy` after `--`
- `node bin/preflightrig.js check . --strict` — self-check; every check must be verified

## Layout

- `bin/preflightrig.js` — entry point, sets the exit code
- `src/cli.js` — argument parsing and dispatch
- `src/checks.js` — the five checks
- `src/instructions.js` — finds instruction files and the paths and commands they declare
- `src/files.js` — read-only file helpers
- `src/untrusted.js` — escapes and cuts text that comes from the analysed repo
- `src/report.js` — text and JSON output
- `scripts/route.mjs` — the route for changes here; it does not ship
- `specs/` — one spec per change, with its state
- `decisions/` — long-lived decisions, never rewritten (superseded instead)
- `ROADMAP.md` — how each tool grows
