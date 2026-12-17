# Stress test: preflightrig 0.1.1 on real repositories

Date: 2026-12-17. Package under test: `preflightrig@0.1.1` from npm (shasum `241051e7…`), byte-identical to `src/` at `5f8862f`. Fixes live on the local branch `fix/stress-test-findings` (not pushed, not published).

## Setup and limits

- Ran in a Linux cloud container (Node 22.23.5), not on Gala's Mac. `/Users/gala/*` was not reachable, so:
  - **galaCalero** was run from the session checkout and from a fresh GitHub clone (`git status` identical before and after both runs).
  - **jobscan** and **TheFittClub**: not run (no access). See "TheFittClub 0/4" below.
- Every repository was cloned with `--depth 1` into a scratch folder; no install, no scripts. `git status --porcelain` was hashed before and after each run: **no run changed any repository**.
- Permission cases were run as the unprivileged user `nobody`, because root ignores `chmod 000`. The new tests skip under root for the same reason (`skipAsRoot` in `test/helpers.js`).
- Windows and macOS: not available. Windows was reviewed in the code only (see "Platforms").

## Repositories

Expected was decided by inspecting the files first (`ls`, `package.json`, `find specs`), against the spec, not against what a user might wish. I = instructions, S = specs, T = tests, L = linter. Runtime is wall time of `npx --yes preflightrig@0.1.1 check <dir> --json` with a warm npx cache; the tool itself takes 35–45 ms (measured with `node bin/preflightrig.js` on the largest repo, oven-sh/bun, 983 MB).

| Repository | Kind | Expected I S T L | Actual I S T L | Exit | Runtime | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| empty folder (fixture) | empty | ✗ ✗ ✗ ✗ | ✗ ✗ ✗ ✗ | 1 | 34 ms* | ok |
| not a git repo (fixture) | no git | ✗ ✗ ✗ ✗ | ✗ ✗ ✗ ✗ | 1 | 34 ms* | ok |
| README only (fixture) | readme | ✗ ✗ ✗ ✗ | ✗ ✗ ✗ ✗ | 1 | 34 ms* | ok |
| sindresorhus/ky | JS library | ✓ ✗ ✓ ✗ | ✓ ✗ ✓ ✗ | 1 | 711 ms | ok per spec; uses xo (D5) |
| expressjs/express | JS library | ✗ ✗ ✓ ✓ | ✗ ✗ ✓ ✓ | 1 | 627 ms | ok |
| vitejs/vite | pnpm monorepo | ✓ ✗ ✓ ✓ | ✓ ✗ ✓ **✗** | 1 | 651 ms | **F6** `oxlint.config.ts` |
| facebook/react | yarn workspaces | ✓ ✗ ✓ ✓ | ✓ ✗ ✓ ✓ | 1 | 666 ms | ok |
| livestorejs/livestore | pnpm, no root test | ✓ ✗ ✗ ✓ | ✓ ✗ ✗ ✓ | 1 | 681 ms | ok per spec (D2); `.cursor/rules/` present |
| vercel/turborepo | pnpm + Rust, no root test | ✓ ✗ ✗ ✓ | ✓ ✗ ✗ ✓ | 1 | 806 ms | ok per spec (D2, D10) |
| openai/codex | pnpm + Rust, no root test | ✗ ✗ ✗ ✗ | ✗ ✗ ✗ ✗ | 1 | 705 ms | ok per spec (D1, D2) |
| withastro/astro | pnpm, AGENTS.md | ✓ ✗ ✓ ✓ | ✓ ✗ ✓ ✓ | 1 | 682 ms | ok |
| microsoft/TypeScript | TS-heavy | ✓ ✗ ✓ ✓ | ✓ ✗ ✓ ✓ | 1 | 753 ms | ok |
| un-pany/v3-admin-vite | AGENTS + CLAUDE + `.cursor/rules/` | ✓ ✗ ✓ ✓ | ✓ ✗ ✓ ✓ | 1 | 693 ms | ok |
| anthropics/claude-code-action | CLAUDE.md, Bun | ✓ ✗ ✓ ✗ | ✓ ✗ ✓ ✗ | 1 | 641 ms | ok (Prettier only) |
| oven-sh/bun | Bun | ✓ ✗ ✓ ✗ | ✓ ✗ ✓ ✗ | 1 | 696 ms | ok; see D6 |
| denoland/std | Deno | ✓ ✗ ✗ ✗ | ✓ ✗ ✗ ✗ | 1 | 665 ms | ok per spec (D1) |
| psf/requests | Python | ✗ ✗ ✗ ✗ | ✗ ✗ ✗ ✗ | 1 | 667 ms | ok per spec (D1) |
| astral-sh/ruff | Rust + Python | ✓ ✗ ✗ ✗ | ✓ ✗ ✗ ✗ | 1 | 614 ms | ok per spec (D1) |
| golang/example | Go | ✗ ✗ ✗ ✗ | ✗ ✗ ✗ ✗ | 1 | 682 ms | ok per spec (D1) |
| spf13/cobra | Go, `.golangci.yml` | ✗ ✗ ✗ ✗ | ✗ ✗ ✗ ✗ | 1 | 773 ms | ok per spec (D1, D5) |
| gala1234/galacalero | Astro site | ✓ ✗ ✓ ✓ | ✓ ✗ ✓ ✓ | 1 | 721 ms | ok; `decisions/` is not specs (D10) |
| preflightrig/cli | itself | ✓ ✓ ✓ ✓ | ✓ ✓ ✓ ✓ | 0 | 680 ms | ok |
| vite `packages/vite` (subfolder) | subfolder | ✗ ✗ ✗ ✗ | ✗ ✗ ✗ ✗ | 1 | — | ok per spec (D3) |

\* direct `node` run, no npx.

## Fixtures

Built by hand in a scratch folder; the ones behind a finding are now tests in `test/regressions.test.js`.

| Fixture | Expected | 0.1.1 | Branch |
| --- | --- | --- | --- |
| `AGENTS.md` whitespace only | I ✗ | ✗ | ✗ |
| `AGENTS.md` BOM only / BOM + spaces | I ✗ | ✗ | ✗ |
| `AGENTS.md` = 100 NUL bytes | debatable | ✓ | ✓ (D6) |
| `CLAUDE.md` symlink to a real file | I ✓ | ✓ | ✓ |
| `CLAUDE.md` broken symlink | I ✗ | ✗ | ✗ |
| `AGENTS.md` is a folder | I ✗ | ✗ | ✗ |
| `agents.md` lowercase | I ✗ on Linux | ✗ | ✗ (D7) |
| `AGENTS.md` mode 000 (non-root) | no crash | **crash, exit 1** | ✗ + hint "AGENTS.md cannot be read" (F2) |
| `.cursor/rules/` empty / file nested one level | ✗ / ✓ | ✗ / ✓ | ✗ / ✓ |
| `specs/` only `*.spec.ts` | S ✗ | ✗ | ✗ |
| `specs/README.MD` | S ✓ | **✗** | ✓ (F7) |
| `specs/a/b/c/x.md` | S ✓ | ✓ | ✓ |
| `specs/` empty; `specs` is a file; `specs/x.md/` is a folder; `specs/a.mdx` | S ✗ | ✗ | ✗ |
| `docs/specs/a.md` | S ✓ | ✓ | ✓ |
| `specs` is a symlink to a folder in the repo | S ✓ | ✓ | ✓ |
| `specs/linked -> ../elsewhere` (outside specs, inside repo) | S ✗ by the "under specs/" rule | ✓ | ✗ (F3, D11) |
| `specs/sys -> /` | S ✗, no crash | **crash** (`EACCES /proc/1/fdinfo`) | ✗ in 40 ms (F3) |
| `specs/big -> 1.5 GB of clones` + `specs/a.md` | S ✓ | ✓ after walking 1.5 GB (3.3 s) | ✓ in 40 ms (F3) |
| `specs/up -> ..` (loop) | S ✗, ends | ✗ (Node stops at ELOOP) | ✗ |
| `specs/locked/` mode 000 + `specs/ok.md` (non-root) | S ✓ | **crash** | ✓ (F1) |
| `specs/` itself mode 000 (non-root) | S ✗ with a clear message | crash | ✗, generic "Add specs/" hint (R1) |
| 10,000 `.md` files / 10,000 `.spec.ts` files in `specs/` | ✓ / ✗ | 136 ms / 137 ms | early exit on first match |
| `package.json` invalid / empty file | T ✗ "not valid JSON" | ✓ | ✓ |
| `package.json` with BOM | T ✓, L ✓ via `eslintConfig` | **T ✗ "not valid JSON", L ✗** | ✓ ✓ (F4) |
| `package.json` mode 000 (non-root) | T ✗ "cannot be read" | ✗ **"not valid JSON"** | ✗ "cannot be read (EACCES)" (F5) |
| `package.json` is a folder / `null` / `[]` / `"scripts": "x"` / no `scripts` | T ✗ | ✗ | ✗ |
| `test`: `"exit 0"`, `"echo ok"` | T ✓ per spec | ✓ | ✓ (D4) |
| `test`: `""`, `"   "`, `null`, `42`, `["a"]` | T ✗ | ✗ | ✗ |
| `test`: npm placeholder | T ✗ | ✗ | ✗ |
| `test`: `"vitest # no test specified yet"` | T ✓ | **✗ "placeholder"** | ✓ (F8) |
| `eslint.config.ts`, `.eslintrc`, `biome.jsonc` | L ✓ | ✓ | ✓ |
| `oxlint.config.ts` | L ✓ | **✗** | ✓ (F6) |
| `eslintConfig: {}` | L ✓ per spec | ✓ | ✓ (D5) |
| `eslintConfig: null`; `eslint.config.js` is a folder; Prettier only | L ✗ | ✗ | ✗ |
| target folder mode 000 (non-root) | exit 2 | **0/4, exit 1** | exit 2, "Cannot read directory" (F9) |
| paths with spaces, accents, emoji | works | ✓ | ✓ |

### CLI and output

| Case | Result | Verdict |
| --- | --- | --- |
| piped (`\| cat`), `--json \| jq` | no ANSI codes; valid JSON | ok |
| TTY (`script`) / `NO_COLOR=1` / `NO_COLOR=0` / `NO_COLOR=` | 11 coloured lines / 0 / 0 / coloured | ok per spec and no-color.org |
| no args, `--help` | help, exit 0 | ok |
| `--version`, `check --version` | `0.1.1`, exit 0 | ok |
| `check --bogus`, `check --json --bogus`, `check --json=true`, `check -`, `check -- .` | stderr, exit 2 | ok (D9 for `--json`) |
| `check a b` | "Pass one directory at most.", exit 2 | ok |
| `check ./nope`, `check AGENTS.md` | "Not a directory: …", exit 2 | ok |
| `lint`, `--json` alone | "Unknown command", exit 2 | ok |
| `check -v --bogus` | prints version, exit 0 | R3 |
| `check '~'` / `check ~` / `check ..` | "Not a directory: <cwd>/~" / `$HOME` / parent | ok (the shell expands `~`) |
| `npx preflightrig@0.1.1 check` inside the preflightrig repo | `sh: preflightrig: not found`, exit 127 | R4 |
| Node 24.24.0, Node 20.20.2 (and 18) | identical output, self-check 4/4 | ok; engines says >=22 (D8) |

## Findings, ranked

Severity order: crash > false positive > false negative > wrong exit code > confusing output. All nine are fixed on `fix/stress-test-findings`, one commit each, with a failing test first.

### F1 · crash · unreadable folder under `specs/`
- Repro (non-root): `mkdir -p r/specs/locked && echo '# a' > r/specs/ok.md && chmod 000 r/specs/locked && npx preflightrig@0.1.1 check r`
- Result: uncaught `EACCES: scandir`, Node stack trace, **exit 1**, which CI reads as "something is missing". A readable spec exists, so the check should pass.
- Breaks: "Specs pass when `specs/` … contains at least one Markdown file"; "Exit codes: … `1` at least one is missing".
- Fix: walk the folder by hand and skip folders that cannot be read (`someFileIn`, also stops at the first match).

### F2 · crash · unreadable instruction file
- Repro (non-root): `mkdir r && echo '# r' > r/AGENTS.md && chmod 000 r/AGENTS.md && npx preflightrig@0.1.1 check r`
- Result: uncaught `EACCES: open`, exit 1.
- Breaks: same exit-code line.
- Fix: `readText()` returns the error; other instruction files are still tried; if none passes, the hint says `AGENTS.md cannot be read (EACCES)`.

### F3 · crash and false positive · symlinked folders under `specs/` are followed outside the repo
- Repro (crash): `mkdir -p r/specs && ln -s / r/specs/sys && npx preflightrig@0.1.1 check r` → `EACCES … /proc/1/fdinfo`, stack trace, exit 1.
- Repro (false positive): `mkdir -p r/specs o && echo '# x' > o/a.md && ln -s "$PWD/o" r/specs/o && npx preflightrig@0.1.1 check r --json | jq .checks[1].ok` → `true` with no spec in `r`.
- Also: a symlink to a large tree is walked in full (1.5 GB in 3.3 s).
- Breaks: Decisions, "Read-only, no network — the tool only reads files under the target directory".
- Cause: `readdirSync({ recursive: true })` follows symlinked folders.
- Fix: the walk does not enter symlinked folders; a symlinked *file* still counts. `specs` itself may still be a symlink.

### F6 · false negative · `oxlint.config.ts` is not a linter config (real repo: vitejs/vite)
- Repro: `git clone --depth 1 https://github.com/vitejs/vite && npx preflightrig@0.1.1 check vite --json | jq .checks[3]` → `ok: false`, while vite's `lint` script is `oxlint .` with `oxlint.config.ts` at the root.
- Breaks: "Linter passes when an ESLint, Biome or Oxlint config exists".
- Evidence: oxlint 1.98's package references both `.oxlintrc.json` and `oxlint.config.ts`.
- Fix: add `oxlint.config.ts` to `LINTER_FILES`.

### F4 · false negative · `package.json` with a BOM
- Repro: `mkdir r && printf '\xef\xbb\xbf{"scripts":{"test":"node --test"}}' > r/package.json && npx preflightrig@0.1.1 check r`
- Result: Tests ✗ "package.json is not valid JSON"; `eslintConfig` also ignored. npm reads this file without complaint.
- Breaks: "Tests pass when `package.json` has a non-empty `scripts.test`…".
- Fix: strip a leading `\uFEFF` before `JSON.parse`.

### F7 · false negative · `specs/README.MD`
- Repro: `mkdir -p r/specs && echo '# x' > r/specs/README.MD && npx preflightrig@0.1.1 check r`
- Breaks: "Specs pass when … at least one Markdown (`.md`) file".
- Fix: compare the extension case-insensitively. `*.spec.ts` still does not count.

### F8 · false negative · placeholder pattern matches any script containing "no test specified"
- Repro: `mkdir r && echo '{"scripts":{"test":"vitest # no test specified yet"}}' > r/package.json && npx preflightrig@0.1.1 check r`
- Result: "The test script is the npm init placeholder".
- Breaks: the spec defines the placeholder as exactly `echo "Error: no test specified" && exit 1`.
- Fix: anchor the regex to that command (quotes optional). Low real-world impact.

### F9 · wrong exit code · target folder that cannot be read
- Repro (non-root): `mkdir r && chmod 000 r && npx preflightrig@0.1.1 check r`
- Result: `0/4 checks passed`, exit 1. The tool reports a repo with nothing in it, which is false: it could not look.
- Spec: silent on this case. Treated as a usage error (exit 2, `Cannot read directory: … (EACCES)` on stderr). Spec line and both READMEs updated in the same commit.

### F5 · confusing output · unreadable `package.json` reported as invalid JSON
- Repro (non-root): `mkdir r && echo '{}' > r/package.json && chmod 000 r/package.json && npx preflightrig@0.1.1 check r`
- Result: "package.json is not valid JSON. Fix it so the test script can be read." The file is valid.
- Fix: "package.json cannot be read (EACCES)."

### Residual, not fixed

- **R1** `specs/` itself unreadable → "Add specs/<change>.md" although the folder exists. Low; same pattern as F2 if wanted.
- **R2** Any other uncaught exception still exits 1 with a stack trace, indistinguishable from "missing" in CI. Needs a decision on an exit code (D12).
- **R3** `-v`/`--help` win over errors: `check -v --bogus` exits 0.
- **R4** `npx preflightrig@0.1.1 check` inside the preflightrig repo fails with `preflightrig: not found` (npx resolves the local package of the same name). CI uses `node bin/…`, so only manual runs there are affected.

## Decisions for Gala (fine as designed)

- **D1 Non-JS repos.** requests, cobra, golang/example: 0/4; ruff and deno std: 1/4. A Python or Go developer reads: `Add a "test" script to package.json so an agent can run the tests with npm test` and `Add a linter config (ESLint, Biome or Oxlint)`, in repos that have pytest, `go test`, ruff, golangci-lint or `deno lint`. The first impression is "not for me", and two of four red lines are wrong for their stack. Cheapest change: when there is no `package.json`, say "v0.1 detects JavaScript/TypeScript tests only" instead of telling them to add one.
- **D2 Monorepo with no root `test` script** (livestore, turborepo, codex): tests ✗ even though packages have tests. Per spec; turborepo runs tests through `turbo` tasks.
- **D3 Running from a subfolder** checks that subfolder only (`vite/packages/vite`: 0/4). Agents read instructions from parent folders. Options: walk up to the folder with `.git`, or print "this is not the repository root".
- **D4 Trivial test scripts** (`exit 0`, `echo ok`) pass.
- **D5 Linters not recognised:** xo (ky), golangci-lint (cobra; TypeScript also has one), ruff, clippy, `deno lint`. `eslintConfig: {}` passes.
- **D6 Content is not judged:** 100 NUL bytes pass as AGENTS.md. oven-sh/bun's `CLAUDE.md` is literally `symlink-\n` (9 bytes); it passes on its own. A minimum length or a text check?
- **D7 Case-insensitive file systems:** `agents.md` passes on default macOS and Windows file systems and fails on Linux CI, for the same repo.
- **D8 Engines:** `>=22`, but Node 20 and 18 give identical results. Loosen, or keep as a support statement.
- **D9 `--json` with a usage error** prints nothing on stdout (error on stderr, exit 2). `… --json | jq` then fails on empty input. Option: a JSON error object.
- **D10 Specs elsewhere** are not counted: `decisions/` (galacalero), `contributor-docs/rfcs/` (livestore), `crates/*/specs/` (turborepo).
- **D11 After F3**, a symlinked folder under `specs/` does not count even if it points inside the repo. Safer; can be relaxed to "follow if the target stays under the root".
- **D12 Exit code for internal errors** (R2): a distinct code (e.g. 3) would let CI tell "the tool broke" from "the repo is missing something".

## TheFittClub

The earlier 0/4 came from running the tool on `/Users/gala/TheFittClub`, a notes folder, not the repo. On the real repo (`/Users/gala/code/thefittclub`, run by Gala on macOS, `git status` unchanged) it scores 2/4: instructions ✓ (`AGENTS.md`), linter ✓ (`eslint.config.mjs`), specs ✗ (no `specs/`, correct), tests ✗. The tests result is correct per spec: there are 13 `test:*` scripts (`test:unit`, `test:e2e`, `test:components`…) and no `test`, so an agent cannot run `npm test`. The hint, "Add a test script", read as if the repo had no tests. Fixed as F11.

## Follow-up for 0.1.2 (hint text and exit codes only, what passes is unchanged)

Decided by Gala after the first pass. Each has a failing test first, then the change, and a line in the spec.

- **F10 · D1** Without `package.json`, the Tests hint says this version only detects JavaScript/TypeScript tests and that pytest, go test and cargo test come next.
- **F11** With `test:*` scripts and no `test`, the hint names up to three of them ("and N more") and asks for a `test` script that runs them.
- **F12 · D12/R2** Internal errors exit 3 with a one-line message and the issues link on stderr, instead of exit 1 and a stack trace. Documented in `--help`, the spec and both READMEs.

Left for 0.2 because they change what passes: D2 monorepos, D3 subfolders, D4 trivial test scripts, D1 detection for other languages, D7 lowercase `agents.md`.

## Platforms

- **Windows** (code review only): paths are built with `path.join`; the `/` in `.github/copilot-instructions.md` and `.cursor/rules` is normalised by `path.join`; the `/` in `found` (`specs/`) is display text. No `/` vs `\` assumption found. D7 applies. The bin works through npm's cmd shim; not run.
- **macOS**: not run. Expect D7.
