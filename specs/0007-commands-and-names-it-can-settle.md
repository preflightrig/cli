---
status: pending
owner: "@gala1234"
date: 2026-12-23
version: 0.4.0
---

# `check` settles the commands and file names it skips today, and `create` writes only what `check` can settle

The owner, after reading that a clean result does not mean the instructions are right: "nobody would use my package... perhaps if it can be assured that in a repo from scratch it always works, thanks to determinism?". And: it must follow Anthropic's current practice and "really serve agents".

## Why

**It skips what it could settle.** Checked on 0.3.1:

- Only scripts that run tests or linters are looked up. `npm run build` with no such script is "not checked".
- `make test`, `cargo test` and `go test ./...` are not checked, and `create-preflightrig` writes exactly those.
- In [the exam](../docs/exam.md), `make` commands without a Makefile and files named without their folder were the commonest misses.

**It also has a false problem.** "In a new project made from the template, run `npm run lint`" is reported as a missing script of this repository. Looking up more scripts would make that worse.

**This is the part where we add something.** Claude Code has `/doctor prompt-audit`, in which the model looks for references to files and commands that do not exist ([memory](https://code.claude.com/docs/en/memory#audit-your-instruction-files), read 2026-12-23). It understands prose; a person starts it, in one agent. We give the same answer every time, in CI and for any agent. That is worth more the more we can settle.

**It fits the current advice** ([best practices](https://code.claude.com/docs/en/best-practices), read 2026-12-23): give the agent something to run that answers pass or fail, and the most useful line in the file is the command that runs it. So that line has to be true.

## Success criteria

### 1. Scripts, whatever their name

- [ ] `npm run <name>` and `pnpm run <name>` with no such script are a problem for any name, with today's exceptions: another folder, a workspace flag, a negated line, something planned, `--if-present`.
- [ ] Forms that may run a program instead of a script (`pnpm generate`, `yarn build`, `bun run x`) are never a problem unless the name can only be a script, as today. They are a question or "not checked", and `docs/agents.md` says which.
- [ ] A line about a project made from this one (a template, a generated app) is not a problem.
- [ ] Built-in commands (`pnpm install`, `yarn dlx`, `pnpm approve-builds`) give nothing.

### 2. `make`, `cargo` and `go`

- [ ] `make <target>` is looked up in `GNUmakefile`, `makefile` or `Makefile` at the root. No such file, or no such target, is a question. With `include`, pattern rules, a target made from a variable, `-C` or `-f`, it is "not checked".
- [ ] `cargo build|test|run|check|clippy|fmt` with no `Cargo.toml`, and `go build|test|vet|run|generate` with no `go.mod` or `go.work`, are a question. Other subcommands (`cargo install`, `go install`, `go version`) give nothing.
- [ ] If the manifest is in another folder, the question says where.

### 3. Files named without their folder

- [ ] A file name in backticks with an extension and no folder is a question when no file of that name is in the repository and the whole repository could be read. The evidence shows a file with the same name and another extension, if there is one.
- [ ] Names that a tool creates, that Git ignores or that are common examples are "not checked".

### 4. It is right often enough

- [ ] Rules are tuned on the repositories we already know. Then the code is frozen and there is a new exam on 40 repositories nobody has looked at, with the bar of [spec 0004](0004-check-for-agents.md) and two judges. Totals in `docs/exam.md`, passed or not.
- [ ] If one of the three groups fails the bar on its own, it does not ship, and the rest can.

### 5. A repository that starts right

Built in `create-preflightrig`, with its own spec there.

- [ ] It writes only forms that `check` settles: `pnpm run build`, not `pnpm build`. For Yarn, whose `run` also runs programs, its spec decides.
- [ ] In every sample repository of its tests, `check --strict` right after it exits 0; and after removing any script, manifest, target or file that `AGENTS.md` names, `check --strict` exits 1.
- [ ] It offers a CI file that runs `check --strict`, with its own question.

### 6. What we may say

- [ ] The README says: "With `check --strict` in CI, a missing script, link or file that `AGENTS.md` names fails the build. `--json` lists what was not checked." It is only said of what the tests of part 5 cover, and next to it, that the meaning of a sentence needs a reader.
- [ ] No text says that agents work better with it.

## Out of scope

- A mark such as `Proof:` that joins a rule and its test: [spec 0008](0008-does-naming-the-check-help.md) measures first whether it helps.
- Judging the meaning of prose. An agent's own audit does that better.
- `just`, line references, names tied to a file, environment variables and versions: they stay in the roadmap.

## Decisions

- **Go towards repositories that start checkable, where the answer can be certain** — @gala1234, 2026-12-23.
- **Follow Anthropic's current practice, and serve agents first** — @gala1234, 2026-12-23.

Proposed by the agent that drafted this, and not approved yet:

- **`make`, `cargo` and `go` give questions, not problems**: the file may be made later or be elsewhere. `--strict` turns them into a failure, and a repository that starts with us uses `--strict`.
- **`Proof:` leaves 0.4.0.** An independent review showed that a plain sentence that names the command is already checked today, so the mark has to earn its place.
