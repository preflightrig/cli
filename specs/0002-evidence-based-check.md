---
status: ready
owner: "@gala1234"
date: 2026-12-17
version: 0.2.0
---

# `preflightrig check` 0.2: verify what the instructions declare, show the evidence

0.1 decided by file names: a folder called `specs/` passed, a `test` script passed. That
fails in both directions. TheFittClub keeps 180+ specs in `_docs/03-tickets/` and runs
`test:unit` and `test:e2e`, and scored 2/4. An empty or abandoned `specs/` folder passed.
A survey of 70 public repos with a root `AGENTS.md` (2026-12-17) showed why guessing
names cannot work: spec folders use a dozen different names and only 17 of 70 have one,
while test layouts follow a few strong conventions. It also showed that half of those
`AGENTS.md` files already name a test command, and that 27% of the paths they cite do not
exist.

So 0.2 asks a different question: **starting from the agent instructions, can an agent
find the specs, run the tests and run the linter, and is what the instructions say true?**
The repository declares; preflightrig verifies the declaration and reports the evidence,
so a person can check every result by hand.

## Success criteria

### Sources

- [ ] **Instruction files** are the root files `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursorrules`, `.windsurfrules`, `.clinerules`, and the files in `.cursor/rules/`, plus files they import with `@path` (Claude's import syntax), up to 3 levels deep.
- [ ] **Linked docs**: a Markdown file inside the repo that an instruction file cites (in backticks or as a Markdown link) is also read for declarations, one hop only. This mirrors an agent that follows "read `AI_PROTOCOL.md` first".
- [ ] A **declaration** is a path or a command written in backticks, in a fenced code block, or as a Markdown link target, with its file and line number.
- [ ] Reading stays bounded: at most 50 files and 512 KB per file. Paths that leave the repo, URLs and absolute paths are never read.

### Statuses

- [ ] Every check returns one of three statuses:
  - `verified` (✓): declared by the instructions or by the ecosystem's standard entry point (`npm test`, `go test`, `cargo test`), and true in the repo.
  - `detected` (~): found by convention, but nothing tells an agent about it. The hint says what line to add to `AGENTS.md`.
  - `missing` (✗): absent, empty, or declared but false (the evidence names the file and line).
- [ ] Every check returns `evidence`: short, checkable facts (paths, line numbers, file counts) that explain the status.

### The five checks

- [ ] **Agent instructions**: `verified` when an instruction file has content. `missing` when there is none, or it is empty, or it cannot be read.
- [ ] **References**: every path the instruction files cite is checked, but only when its first segment exists at the root (so routes like `/api/users`, packages like `@scope/x` and branch names are not mistaken for paths). `verified` when all exist; `missing` when any does not, listing up to 5 as `file:line path`. Globs, placeholders (`<name>`, `$VAR`, `{a,b}`) and `..` paths are skipped. Without instruction files it is `missing` with the same hint as Agent instructions.
- [ ] **Specs**:
  - `verified` when a declared path is a spec location: the line or its nearest heading mentions specs, requirements, RFCs, ADRs, decisions, design docs, proposals, PRDs, tickets or plans, or the folder name does. A declared `.md` file inside such a folder counts as the folder.
  - `detected` when a conventional folder has spec files: `specs`, `spec`, `rfcs`, `adr`, `adrs`, `decisions`, `proposals`, `plans`, `requirements`, `design-docs`, at the root or under `docs/`.
  - A spec location counts only if it holds at least one Markdown file that is not `README.md` or `index.md`, so a folder with only a README, or with only `*.spec.ts` tests, is `missing` with that reason.
- [ ] **Tests**:
  - `verified` when the instructions declare a test command whose script exists (`npm run test:unit` needs `scripts["test:unit"]`), or a runner command (`pytest`, `vitest`, `go test ./...`); or when the standard entry point exists: a non-placeholder `scripts.test`, `go.mod` with `*_test.go` files, `Cargo.toml` with a `tests/` folder, a `Makefile` or `justfile` `test` target, or a `deno.json` `test` task.
  - `missing` when a declared test command names a script that does not exist, or when the only `test` script is npm's placeholder.
  - `detected` when there are `test:*` scripts but no `test`, or test files by convention (`*.test.*`, `*.spec.*` code files, `__tests__/`, `test_*.py`, `*_test.py`, `*_test.go`, `*Test.java`, `*Tests.cs`) with no command.
  - Evidence names the CI file and line when a CI config (`.github/workflows/*`, `.gitlab-ci.yml`, `.circleci/config.yml`, `azure-pipelines.yml`, `bitbucket-pipelines.yml`, `Jenkinsfile`) runs a test command. This is the strongest available sign that the tests are in use; it does not change the status.
- [ ] **Linter**:
  - `verified` when the instructions declare a lint command whose script exists, or `package.json` has a `lint` script.
  - `missing` when a declared lint command names a script that does not exist.
  - `detected` when only a config exists: the 0.1 ESLint, Biome and Oxlint list, `eslintConfig` in `package.json`, `.golangci.yml`/`.yaml`/`.toml`, `ruff.toml`, `.ruff.toml`, `[tool.ruff]` in `pyproject.toml`, `.flake8`, `.pylintrc`, `.rubocop.yml`, `clippy.toml`, `.swiftlint.yml`.

### Output and exit codes

- [ ] Text output: one line per check (`✓`, `~` or `✗`, title, what was found), the evidence on the next line, and a hint for every check that is not `verified`. Then the summary `N verified · N detected · N missing`, and the line "preflightrig checks what the instructions declare and what exists; it cannot tell whether your team follows them."
- [ ] `--json` keeps `version`, `root`, `passed` (checks not `missing`) and `total`, and adds `summary` (`verified`, `detected`, `missing`) and, per check, `status` and `evidence[]`.
- [ ] Exit codes: `0` nothing is `missing`; `1` at least one check is `missing`; `2` usage error; `3` internal error. `--strict` exits `1` unless every check is `verified`.
- [ ] The README explains the contract with a minimal `AGENTS.md` example that scores 5 verified.
- [ ] The tool's own repository scores 5 verified with `--strict`, and CI runs that.

## Out of scope

- Judging whether specs are good (planned as `preflightrig lint-spec`).
- Reading git history to judge whether a folder is still used: it would mean running `git` inside an untrusted repo, whose config can run programs. File counts and declarations are shown instead.
- Following links to other documentation beyond one hop, or nested `AGENTS.md` files in subfolders.
- Configuration in `package.json` or a config file: the instruction files are the configuration.
- Maturity levels.

## Decisions

- **Declare, then verify** — @gala1234, 2026-12-17: the repository states where things are in its agent instructions; the tool verifies those statements instead of guessing names. See [decisions/0002](../decisions/0002-declare-then-verify.md).
- **Three statuses, `detected` still passes** — @gala1234, 2026-12-17: a repo with tests that its instructions do not mention is not broken, but an agent may not find them. It exits 0 with a hint; `--strict` makes it fail for teams that want the full contract.
- **No git, no subprocesses** — @gala1234, 2026-12-17: reading `.git` through `git` could run programs set in an untrusted repo's config. The tool only reads files.
- **References only when the first segment exists** — @gala1234, 2026-12-17: favours no false alarms over catching every stale path; a cited `src/old.ts` is checked when `src/` exists, `/api/users` is not.
- **Version 0.2.0** — @gala1234, 2026-12-17: the output and what passes change, so this is a minor version; `lint-spec` moves to 0.3.0.
