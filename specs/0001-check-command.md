---
status: superseded by 0002
owner: "@gala1234"
date: 2026-12-17
version: 0.1.0
---

# `preflightrig check`: four-point repo diagnosis

Run in the root of any repository, `npx preflightrig check` reports whether the
repo has the four basics an AI coding agent needs to work without guessing:
instructions, specs, tests and a linter. Each missing point comes with a short
hint on how to add it.

## Success criteria

- [ ] `npx preflightrig check` analyses the current directory; `npx preflightrig check <dir>` analyses `<dir>`.
- [ ] **Agent instructions** pass when at least one of these exists and is not empty: `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursorrules`, `.windsurfrules`, `.clinerules`, or a `.cursor/rules/` folder with at least one file.
- [ ] **Specs** pass when `specs/` or `docs/specs/` contains at least one Markdown (`.md`) file. Markdown is required so a folder of `*.spec.ts` test files does not count as specs.
- [ ] **Tests** pass when `package.json` has a non-empty `scripts.test` that is not npm's placeholder (`echo "Error: no test specified" && exit 1`).
- [ ] **Linter** passes when an ESLint, Biome or Oxlint config exists (file list in `src/checks.js`), or `package.json` has an `eslintConfig` key.
- [ ] Every failed check prints what is missing and a one-line hint.
- [ ] Without a `package.json`, the Tests hint says this version only detects JavaScript/TypeScript tests and that other languages come next, instead of asking for a `package.json`.
- [ ] When `package.json` has `test:*` scripts but no `test`, the Tests check still fails and the hint names them (at most three, then "and N more") and asks for a `test` script that runs them.
- [ ] The output ends with the summary `N/4 checks passed` and the link `https://galacalero.com`.
- [ ] `--json` prints one JSON object: `version`, `root`, `passed`, `total`, `checks[]` (`id`, `title`, `ok`, `found`, `hint`).
- [ ] Colour is used only when stdout is a TTY and `NO_COLOR` is unset or empty. Without colour, the output carries the same information.
- [ ] Exit codes: `0` all four pass, `1` at least one is missing, `2` usage error (unknown command or option, path is not a directory or cannot be read), `3` internal error (the tool failed; message on stderr, never `1`).
- [ ] The tool's own repository scores 4/4, and CI runs that self-check.

## Out of scope (next versions)

- Maturity levels and weighted scores.
- A config file, options to skip checks, plugins.
- Test detection for languages other than JavaScript/TypeScript (`pytest`, `go test`, `cargo test`).
- Checking the *content* of specs (planned as `preflightrig lint-spec`, v0.2.0).
- Writing or fixing anything in the analysed repo (planned as `npm create preflightrig`).
- Output languages other than English.

## Decisions

- **Zero runtime dependencies** — @gala1234, 2026-12-17: `npx` starts instantly and there is no supply chain to audit. Dev dependencies (ESLint) are allowed.
- **Read-only, no network** — @gala1234, 2026-12-17: the tool only reads files under the target directory and never imports a network module. A test enforces both.
- **Exit 1 when something is missing** — @gala1234, 2026-12-17: makes `check` usable as a CI gate without extra flags, the same convention as linters. Teams that want it informational can use `npx preflightrig check || true`.
- **Name: `preflightrig`** — @gala1234, 2026-12-17: see [decisions/0001](../decisions/0001-name-and-package-layout.md).
- **Agent-agnostic** — @gala1234, 2026-12-17: any of the known instruction files counts; none is preferred.
