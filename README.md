# preflightrig

**AI already writes code on its own. It just needs the right environment.**

[![npm](https://img.shields.io/npm/v/preflightrig?color=2563EB&label=npm)](https://www.npmjs.com/package/preflightrig)
[![CI](https://github.com/preflightrig/cli/actions/workflows/ci.yml/badge.svg)](https://github.com/preflightrig/cli/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-111317)](https://github.com/preflightrig/cli/blob/main/LICENSE)

> **Language:** English | [Español](https://github.com/preflightrig/cli/blob/main/README.es.md)

An agent works without guessing when the repo gives it four things: written instructions, a spec to aim at, tests to prove the change works, and a linter to catch the rest. `preflightrig check` tells you which of those four your repo has, and how to add the ones it lacks.

```bash
npx preflightrig check
```

![preflightrig check on a repo with instructions, tests and a linter but no specs: 3/4 checks passed, with a hint to add specs/<change>.md](https://raw.githubusercontent.com/preflightrig/cli/main/docs/check-output.png)

## What it checks

| Check | Passes when |
| --- | --- |
| Agent instructions | A non-empty `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursorrules`, `.windsurfrules` or `.clinerules`, or a `.cursor/rules/` folder with files. Any agent counts; none is preferred. |
| Specs | `specs/` or `docs/specs/` holds at least one Markdown file. `*.spec.ts` test files do not count. |
| Tests | `package.json` has a `test` script that is not npm's placeholder (`echo "Error: no test specified" && exit 1`). |
| Linter | An ESLint, Biome or Oxlint config file, or `eslintConfig` in `package.json`. |

## What it does not do

- **It does not write.** It only reads files in the folder you point it at. A test checks that the folder is byte-for-byte unchanged after a run.
- **It does not send anything.** No telemetry, no network calls. The shipped code imports no network module, and a test and a lint rule enforce it.
- **It has no runtime dependencies.** Only Node built-ins, so `npx` starts in well under a second and there is nothing else to audit.

## Usage

```bash
npx preflightrig check            # current directory
npx preflightrig check ../other   # another directory
npx preflightrig check --json     # machine-readable result
```

Requires Node 22 or later. Colour is used only on a terminal, and never when `NO_COLOR` is set.

### Exit codes and CI

| Code | Meaning |
| --- | --- |
| `0` | All four checks pass |
| `1` | At least one is missing |
| `2` | Usage error: unknown command or option, or the path is not a directory or cannot be read |
| `3` | Internal error: preflightrig itself failed. Please report it |

So it works as a CI gate as is:

```yaml
- run: npx preflightrig@0.1 check
```

To report without failing the build: `npx preflightrig check || true`.

## What comes next

v0.1 checks that the pieces exist, not how good they are. Planned, in the same package ([roadmap](https://github.com/preflightrig/cli/blob/main/ROADMAP.md)):

- `preflightrig lint-spec`: checks that a spec has testable success criteria, an out-of-scope section and owned decisions.
- Maturity levels instead of a flat count.
- Test detection beyond JavaScript/TypeScript (`pytest`, `go test`, `cargo test`).
- `npm create preflightrig`: writes the missing pieces, with your confirmation.
- `preflightrig risk`: a go / no-go on a change before it merges.

## How this repo is built

With the method it checks for: [`AGENTS.md`](https://github.com/preflightrig/cli/blob/main/AGENTS.md), a spec per change in [`specs/`](https://github.com/preflightrig/cli/tree/main/specs), decisions in [`decisions/`](https://github.com/preflightrig/cli/tree/main/decisions), tests written before the code, ESLint, and CI that runs `preflightrig check` on this repo. It scores 4/4.

---

Built by [Gala Calero](https://galacalero.com) · [YouTube](https://www.youtube.com/@galacalero) · MIT licence
