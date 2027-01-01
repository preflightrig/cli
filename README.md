<img src="https://raw.githubusercontent.com/preflightrig/cli/main/docs/brand/logo.png" width="96" height="96" alt="preflightrig logo: a test tube between code brackets">

# preflightrig

**Is what your `AGENTS.md` says true? Check it with one command.**

[![npm](https://img.shields.io/npm/v/preflightrig?color=2563EB&label=npm)](https://www.npmjs.com/package/preflightrig)
[![CI](https://github.com/preflightrig/cli/actions/workflows/ci.yml/badge.svg)](https://github.com/preflightrig/cli/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-111317)](https://github.com/preflightrig/cli/blob/main/LICENSE)

> **Language:** English | [Español](https://github.com/preflightrig/cli/blob/main/README.es.md)

Claude Code, Cursor, Copilot and other coding agents rely on your `AGENTS.md`, `CLAUDE.md` or rules files. When those name a file that was moved or a test script that no longer exists, the agent works from wrong information.

`preflightrig check` compares what those files say with your repo and shows the file and line of what is wrong. Run it at the root of your repo. There is nothing to configure, and it changes nothing:

```bash
npx preflightrig check
```

![preflightrig check output: a problem, a link in AGENTS.md to a file that is not there; and a question, a path that is not there, with the place where a file of that name is now](https://raw.githubusercontent.com/preflightrig/cli/main/docs/check-output.png)

When all is well it prints one line.

## Made for coding agents

An agent that moves or deletes a file rarely notices that `AGENTS.md` still names it. `--changed` tells it, before it finishes:

```bash
{ git ls-files -ot --exclude-standard; git diff --no-ext-diff --no-renames --relative HEAD; } |
  npx preflightrig check --changed -
```

![An AI agent moves a file. Before it finishes, it runs preflightrig check --changed, which marks line 4 of AGENTS.md with a red cross, and the agent corrects that line](https://raw.githubusercontent.com/preflightrig/cli/main/docs/check-changed.gif)

The first line gives it the whole change, new files included. It answers with what the change made false, which fails the command, and with the lines about the files that changed, to read again. What was already wrong does not fail. In 280 real commits, 3 in 10 had something to read again: three lines, as a median.

To have your agent run it, add this to your `AGENTS.md`:

```markdown
- After moving, renaming, deleting or changing files, run this, and correct the
  instructions that your change made false:
  `{ git ls-files -ot --exclude-standard; git diff --no-ext-diff --no-renames --relative HEAD; } | npx preflightrig check --changed -`
```

[`docs/agents.md`](https://github.com/preflightrig/cli/blob/main/docs/agents.md) has the JSON format, every code, and a hook for Claude Code. It is written for agents and is included in the package.

## What it answers

| | When | Example |
| --- | --- | --- |
| **✗ Problem** | The files contradict the instructions | A link to a file that is not there; `npm run lint` with no such script; a file this change removed |
| **? Question** | Something is not where it is named, and the files cannot say why | A path that is not there: it may have moved, or be an example |
| **Read again** | Only with `--changed`: a line is about a file that changed | Only a reader can tell if it is still true |
| **Already there** | Only with a whole diff: it was wrong before this change | It does not fail the command |
| **Found in another folder** | It is not where the line says, and only one place ends like that | `--json` says where |
| **Not checked** | It saw something and did not check it | Counted by reason in `--json` |

Only problems fail the command. There is no score: a repo without specs or a linter is not wrong, so it gets one line saying that none is declared.

It reads `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursorrules`, `.windsurfrules`, `.clinerules` and `.cursor/rules/`, and the files they import with `@`. In any folder, it also reads `AGENTS.md`, `CLAUDE.md` and `.claude/rules/`. Of the skills in `.claude/skills/`, it reads those that the project wrote, not the ones that an installer brought. When it finds instructions that it does not read, it says how many. It looks at links, and at paths and commands in backticks, also with spaces or cut short with `…`.

It works in a folder that is not a code project too: one with a git repository inside another, or a `.gitignore` that ignores everything but a few files. When it leaves out more paths than it checks, it says so first.

It also counts the words that Claude Code loads at the start of every session. It gives the number, and no opinion.

## How far to trust it

**It checks what your files can prove:** links, paths, `package.json` scripts and `make` targets, also after a `cd`. It never runs them. The same files always give the same answer, with the file and line, so you can see for yourself whether it is right.

**It does not judge what a sentence means.** "Business rules live in the core" needs a reader. So a clean result means that it found nothing wrong in what it can check, not that every line is right.

We tried it on 40 public repositories it had never seen, with two AI models from different companies as judges. Of its 33 questions, one judge found 13 that pointed at a real mistake and the other 16. It missed most of the false lines, because most are about how the project works, not about a path or a command. The figures, a first exam that it failed, and two other linters on the same repositories are in [`docs/exam.md`](https://github.com/preflightrig/cli/blob/main/docs/exam.md).

## What it does not do

- **It does not write.** It only reads files in the folder you point it at, and never follows a symlink out of it. A test checks that the folder is byte-for-byte unchanged after a run.
- **It does not send anything or run anything.** No telemetry, no network calls, no subprocesses (not even `git`). A test enforces it.
- **It has no runtime dependencies.** Only Node built-ins, so `npx` starts in well under a second and there is nothing else to audit.

## Usage

```bash
npx preflightrig check              # current directory
npx preflightrig check ../other     # another directory
npx preflightrig check --changed -  # only what a change concerns
npx preflightrig check --json       # for programs and agents
npx preflightrig check --strict     # fail on questions too
npx preflightrig check --json --all   # every path found, and every one not checked
npx preflightrig check --max-words 2000  # fail when more words than that are always loaded
npx preflightrig check --no-animation
```

Requires Node 20 or later. Colour is used only on a terminal, and never when `NO_COLOR` is set.

A person at a terminal sees a test tube tell the result, for 1.6 seconds at most: it turns green, amber if there is a question, or red and breaks if there is a problem. Agents, scripts and CI get the text alone, at once. `--no-animation` turns it off.

### Exit codes and CI

| Code | Meaning |
| --- | --- |
| `0` | No problems (with `--strict`: no questions either) |
| `1` | At least one problem (with `--strict`: or a question; with `--max-words`: or more words) |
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
      # Fails the job if there is a problem. Add --strict to fail on questions too.
      - run: npx --yes preflightrig@0.4 check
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
npm install --save-dev --save-exact --ignore-scripts preflightrig@0.5.1
npx --no-install preflightrig check   # never reaches the network
```

The package has no runtime dependencies and no install scripts, so that one tarball is everything to review.

## Fix it with your agent

Paste this into Claude Code, Codex, Cursor or Copilot:

```text
Run `npx preflightrig check`. Fix the problems in our agent instructions. For each
question, look in the repo and decide: correct the line if it is wrong, and leave it
if it is an example or a file created later. Do not create files or scripts to get a
clean result: if something is missing and you cannot tell what it should be, ask me.
Then show me the diff.
```

The goal is instructions that are true, not a clean result.

## Coming from 0.4

- It can ask where 0.4 kept silent: a path with spaces that is gone, one that a `.gitignore` for everything was hiding, a file run by the Python of a virtual environment, and what your own skills name. So `--strict` can fail where it passed, and a broken link in a skill is a problem.
- `--json` has `foundElsewhere`, `paths` and `loaded`. A path cited in part that is in one place is there now, and not in `notChecked`. Nothing else was removed.

## Coming from 0.3

- It reads more: `AGENTS.md`, `CLAUDE.md` and `.claude/rules/` in every folder. It checks scripts of any name, `make` targets, and commands after a `cd`. So it can find a problem where 0.3 found none, and fail a CI that passed.
- `--changed -` also takes a whole diff, and then does not fail for what was already wrong. A list of names works as before.
- `--json` has new codes and `alreadyThere`. Nothing was removed.

## Coming from 0.2

- The five checks and their statuses (verified, detected, missing) are gone. There are problems and questions instead.
- A missing linter, spec folder or test command no longer fails. If your CI relied on that, it needs its own check.
- `--strict` now fails on questions.
- `--json` has a new format, with a `schemaVersion`.

## What comes next

An installer whose instructions can all be checked from the first day. Then, a comparison of agents working with and without it: we have not measured yet whether it helps them. The plan is in the [roadmap](https://github.com/preflightrig/cli/blob/main/ROADMAP.md).

No `AGENTS.md` yet? [`npm create preflightrig`](https://www.npmjs.com/package/create-preflightrig) offers a short one with commands that exist in your repo, and asks before writing it.

## How this repo is built

With the method it checks for: [`AGENTS.md`](https://github.com/preflightrig/cli/blob/main/AGENTS.md), a spec per change in [`specs/`](https://github.com/preflightrig/cli/tree/main/specs), decisions in [`decisions/`](https://github.com/preflightrig/cli/tree/main/decisions), tests written before the code, ESLint, and CI that runs `preflightrig check --strict` on this repo.

---

Built by [Gala Calero](https://galacalero.com) · [YouTube](https://www.youtube.com/@galacalero) · MIT licence
