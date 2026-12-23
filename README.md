# preflightrig

**Is what your `AGENTS.md` says true? Check it with one command.**

[![npm](https://img.shields.io/npm/v/preflightrig?color=2563EB&label=npm)](https://www.npmjs.com/package/preflightrig)
[![CI](https://github.com/preflightrig/cli/actions/workflows/ci.yml/badge.svg)](https://github.com/preflightrig/cli/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-111317)](https://github.com/preflightrig/cli/blob/main/LICENSE)

> **Language:** English | [Español](https://github.com/preflightrig/cli/blob/main/README.es.md)

Claude Code, Cursor, Copilot and other coding agents rely on your `AGENTS.md`, `CLAUDE.md` or rules files. When those name a file that was moved or a test script that no longer exists, the agent works from wrong information. In the `AGENTS.md` files of 70 popular repositories, 253 of the 926 paths cited (27%) [were not in the repository](https://github.com/preflightrig/cli/blob/main/decisions/0002-declare-then-verify.md). Some are examples or generated files; others are mistakes that an agent will follow.

`preflightrig check` reads those files, checks the paths, specs, and test and lint commands they name against your repo, and shows the file and line of what is wrong. Run it at the root of your repo. There is nothing to configure, and it changes nothing:

```bash
npx preflightrig check
```

![preflightrig check output: each check marked verified, detected or missing, with the file and line it is based on](https://raw.githubusercontent.com/preflightrig/cli/main/docs/check-output.png)

## The contract

Folder names are not a standard: specs live in `specs/`, `docs/rfcs/`, `decisions/` or `_docs/03-tickets/`, depending on the team. So preflightrig does not guess. **Your agent instructions say where things are; preflightrig checks that it is true.** That is the same thing every agent needs: if your `AGENTS.md` does not say how to run the tests, the agent does not know either.

A minimal `AGENTS.md` that scores 5 verified:

```markdown
# AGENTS.md

## Specs
Write a spec in `specs/` before coding: success criteria and what is out of scope.

## Commands
- `npm test` — run the tests before every commit
- `npm run lint` — fix what it reports
```

Write paths and commands in backticks. Any folder name works if the line says what it is, for example: Specs live in `_docs/03-tickets/`. A Markdown file your `AGENTS.md` points to (for example: Read `AI_PROTOCOL.md` first) is read too.

## What it checks

Each check is **✓ verified** (declared and true), **~ detected** (found by convention, but nothing tells an agent about it) or **✗ missing** (absent, empty, or declared but false).

| Check | ✓ verified | ~ detected | ✗ missing |
| --- | --- | --- | --- |
| Agent instructions | `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursorrules`, `.windsurfrules`, `.clinerules` or `.cursor/rules/` has content | — | none, or empty |
| References | every path the instructions cite exists | — | a cited path does not exist (file and line shown) |
| Specs | a folder the instructions name holds Markdown specs | `specs/`, `docs/adr/`, `rfcs/`, `decisions/`… holds specs | nothing, or a folder with only a README |
| Tests | a declared test command that exists, or `npm test`, `go test`, `cargo test`, `make test` | `test:*` scripts, or test files with no command | nothing, a declared script that does not exist, or npm's placeholder |
| Linter | a declared lint command that exists, or a `lint` script | a config only (ESLint, Biome, Oxlint, Ruff, golangci-lint, RuboCop…) | nothing, or a declared script that does not exist |

Every result comes with its evidence (`declared in AGENTS.md:12 · 14 Markdown files · runs in CI: .github/workflows/ci.yml:31`). preflightrig checks what is declared and what exists; it cannot tell whether your team follows it.

## What it does not do

- **It does not write.** It only reads files in the folder you point it at, and never follows a symlink out of it. A test checks that the folder is byte-for-byte unchanged after a run.
- **It does not send anything or run anything.** No telemetry, no network calls, no subprocesses (not even `git`). A test enforces it.
- **It has no runtime dependencies.** Only Node built-ins, so `npx` starts in well under a second and there is nothing else to audit.

## Usage

```bash
npx preflightrig check            # current directory
npx preflightrig check ../other   # another directory
npx preflightrig check --json     # machine-readable result, with status and evidence
npx preflightrig check --strict   # fail unless every check is verified
```

Requires Node 20 or later. Colour is used only on a terminal, and never when `NO_COLOR` is set.

### Exit codes and CI

| Code | Meaning |
| --- | --- |
| `0` | Nothing is missing (with `--strict`: everything is verified) |
| `1` | At least one check is missing (with `--strict`: or only detected) |
| `2` | Usage error: unknown command or option, or the path is not a directory or cannot be read |
| `3` | Internal error: preflightrig itself failed. Please report it |

So it works as a CI gate as is. Copy this file to `.github/workflows/preflightrig.yml`:

```yaml
name: preflightrig

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      # Fails the job if a check is missing. Add --strict to require every check verified.
      - run: npx --yes preflightrig@0.2 check
```

It needs no token and no secrets: preflightrig only reads the checked-out files. To report without failing the build, end the line with `|| true`.

## In a locked-down environment

For banks, insurers and any team with a supply-chain policy. [`SECURITY.md`](SECURITY.md) lists what the tool does and does not do, each promise with the test that enforces it, and how to report a vulnerability.

**Every release since 0.2.1 has signed provenance.** It is published only by [`release.yml`](.github/workflows/release.yml) in this repository, never from a laptop, and npm records which commit and workflow built it. Check it after installing:

```bash
npm audit signatures
```

**`npx preflightrig` downloads from the public registry on each run.** Where that is blocked, mirror the package in your internal registry (Artifactory, Nexus, Verdaccio…) and install an exact version as a dev dependency, so your lockfile pins its integrity hash:

```bash
npm install --save-dev --save-exact --ignore-scripts preflightrig@0.2.2
npx --no-install preflightrig check   # never reaches the network
```

The package has no runtime dependencies and no install scripts, so that one tarball is everything to review.

## Fix it with your agent

preflightrig tells your agent exactly what is missing, with the file and line. Paste this into Claude Code, Codex, Cursor or Copilot:

```text
Run `npx preflightrig check` and fix what it reports. For each check that is not
verified, edit AGENTS.md (or create it) so it names our real spec folder, test
command and lint command, in backticks. Fix or remove paths it says do not exist.
Do not invent folders or scripts: if something is missing, tell me instead of
creating it. Run the check again until nothing is missing, then show me the diff.
```

The last two rules matter: the goal is instructions that are true, not a green result.

## What comes next

v0.2 checks that the pieces exist and are declared, not how good they are. Planned, in the same package unless noted ([roadmap](https://github.com/preflightrig/cli/blob/main/ROADMAP.md)):

- `preflightrig lint-spec`: checks that a spec has testable success criteria, an out-of-scope section and owned decisions.
- Maturity levels instead of a flat count.
- `preflightrig risk`: a go / no-go on a change before it merges.

No `AGENTS.md` yet? [`npm create preflightrig`](https://www.npmjs.com/package/create-preflightrig) offers a short one with commands that exist in your repo, and asks before writing it.

## How this repo is built

With the method it checks for: [`AGENTS.md`](https://github.com/preflightrig/cli/blob/main/AGENTS.md), a spec per change in [`specs/`](https://github.com/preflightrig/cli/tree/main/specs), decisions in [`decisions/`](https://github.com/preflightrig/cli/tree/main/decisions), tests written before the code, ESLint, and CI that runs `preflightrig check --strict` on this repo. It scores 5 verified.

---

Built by [Gala Calero](https://galacalero.com) · [YouTube](https://www.youtube.com/@galacalero) · MIT licence
