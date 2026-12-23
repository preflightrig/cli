---
status: active
owner: "@gala1234"
date: 2026-12-23
approved: "@gala1234 2026-12-23"
version: 0.3.0
---

# `preflightrig check` 0.3: right first, and useful at the moment of a change

[Decision 0003](../decisions/0003-agents-are-the-primary-user.md) makes agents the primary user. [Decision 0004](../decisions/0004-facts-decide-doubts-are-asked.md) says what the tool may assert. This spec applies both to `check`.

## Why

On 2026-12-23 we ran 0.2.2, before its security fixes, on 30 public repositories with a root `AGENTS.md`, and had agents read the same repositories without seeing our result.

| | 0.2.2 |
|---|---|
| Repositories with paths that are really broken | saw 1 of 4 |
| Repositories where it reported broken paths | right in 1 of 3 |
| Specs reported as `verified` | 5 of 10 were not specs |

The readers recorded 52 other false statements, 28 of them of high or medium impact, in 9 repositories. We checked 23 of those 28 by hand and all held. 0.2.2 looks for almost none of them. In one repository the instructions say a failing `npm test` is expected; the tests are real, and 0.2.2 reported them as `verified`.

A blind reading cost about 37,000 tokens per repository. The tool costs none. So the tool should settle what files can settle, and hand the agent a short list of what needs judgement.

What an agent needs from it, in order: be warned when its own change makes the instructions false, which it would not notice alone; be able to trust the answer without checking again; get what it needs to fix the problem; and read very little when all is well.

Limits of that pilot: one reader per repository, all from one model family, and a sample taken from code search, which is not a random draw.

## Success criteria

Build in this order. Each part is its own pull request, with failing tests first.

### 1. Repository text is data

- [x] In the text output, repository text cannot start a new line, move the cursor, change colours or reorder characters: control characters, line breaks and Unicode direction marks are shown as visible escapes. In the JSON they are escaped as `\uXXXX`. Proof: `test/untrusted.test.js`
- [x] The tool's advice (`hint`) never contains a path, command or script taken from the repository. Proof: `test/untrusted.test.js`
- [x] Each repository value is cut at 300 characters, and the result says so. Proof: `test/untrusted.test.js`
- [x] A hostile repository covers this: script text that imitates a result line, terminal escapes, direction marks, very long values and sentences addressed to an agent. Proof: `test/untrusted.test.js`

### 2. Three kinds of answer

- [x] Every result is one of (proof below):
  - **problem**: the instructions state something the files contradict;
  - **question**: there are signs of a problem and the files cannot settle it;
  - **not checked**: the tool saw it and did not check it, with the reason. Proof: `test/answers.test.js`
- [x] Nothing is reported as verified on wording alone. "Verified" means a named thing was found where the instructions say it is. Proof: `test/answers.test.js`
- [x] Exit code `1` only when there is at least one problem. `--strict` also fails on questions. `2` and `3` keep their meaning. Proof: `test/answers.test.js`
- [x] There is no score. A repository without specs or a linter gets one line saying none is declared, and exits `0`. Proof: `test/answers.test.js`

### 3. Right about what it already checks

Measured on 110 public repositories chosen at random: of 40 cited paths reported as problems, about 8 were real mistakes. The rest were files created later, removed on purpose, in another repository or in a submodule. A missing file does not show whether the writer says it exists.

Paths:

- [x] A Markdown link to a file of the repository that is not there is a problem. So is a link to `file:///home/…` or another folder of one computer. Proof: `test/answers.test.js`
- [x] A path that is only named, and is not there, is a question when its first folder exists. The evidence lists up to three files with the same name, so a moved file is found without searching. Proof: `test/answers.test.js`
- [x] A path cited in part (`x11/dri3.rs` for `src/x11/dri3.rs`) is listed as not checked, not asked about. Proof: `test/answers.test.js`
- [x] It is not checked, with the reason, when git ignores it (patterns and nested `.gitignore` files included, as git itself reads them), when it is inside a submodule, or when the line says it is optional, absent, created later, an example or in another repository. Proof: `test/answers.test.js`
- [x] When its first folder is not there and nothing ends like it, it is not checked: most are branches, packages, protocols or other repositories. A document in capitals at the root (`PLAN.md`) is the exception, and is asked about. Proof: `test/answers.test.js`
- [x] It is also not checked when the sentence says that the file is in another repository, is one of several places, must not be created or comes later, in English and with the usual words in Chinese, Japanese, Korean, German, Spanish, French and Portuguese; and when git ignores everything inside the folder. Added after the first exam. Proof: `test/wording.test.js`

Commands:

- [x] All declared test and lint commands are listed and checked. The tool no longer picks one as "the" command. Proof: `test/answers.test.js`
- [x] A linter's name alone (`biome`) is not a command. Comments after a command are not part of it. Proof: `test/answers.test.js`
- [x] Commands run from a dependency folder (`vendor/bin/phpunit`, `node_modules/.bin/…`) are recognised, and so are `go vet`, `gofmt`, `dotnet format` and type checks. Proof: `test/answers.test.js`

Results:

- [x] The same fact on several lines is one result, with the other places in `also`. Proof: `test/answers.test.js`

Specs:

- [x] A location is verified only when its own name says what it is (`decisions/`, `DECISIONS.md`, `docs/adr/`). When only the wording suggests it, it is shown as a place to look, with no question. Proof: `test/answers.test.js`

### 4. More facts

- [ ] **Line references.** For `src/a.js:120`, a problem when the file has fewer lines.
- [ ] **Names tied to a file.** For `config.py:load_env()`, or a link whose text names a function and whose target is a file: a question when the name does not appear in that file, with the other files where it does, up to three.
- [ ] **Environment variables.** A question when a variable the instructions present is found in no other file.
- [ ] **Versions.** A question when the instructions give a major version for a declared dependency and the manifest has another (`package.json`, `Cargo.toml`, `pyproject.toml`, `go.mod`).

### 5. What did my change make false?

- [x] `check --changed -` reads a list of changed paths from standard input, separated by line breaks or NUL, and reports only what concerns them, as follows. Proof: `test/changed.test.js`
  - problems and questions on lines that cite a changed path, or a folder that contains it;
  - under `review`, every other instruction line that cites a changed file, with its text, so the agent can judge whether it is still true. It never fails, not even with `--strict`.
- [x] Something the change removed and the instructions still name is a problem (`removed-path`), with where a file of that name is now. Proof: `test/changed.test.js`
- [x] When the words of the line would excuse it ("or", "creates", "the site repo"), it is a line to read again instead of a problem, never silence. Proof: `test/wording.test.js`
- [x] When `package.json`, a Makefile or a justfile changes, the lines that run its commands are one result. The list does not say which script changed. Proof: `test/changed.test.js`
- [x] Changelogs and the instruction files themselves are not something to read again. Proof: `test/changed.test.js`
- [x] The tool does not run git. Proof: `test/guarantees.test.js`

  The documentation gives the command, with `--no-renames`, because without it git leaves out the old path of a moved file, and `--relative`, for a folder inside a repository:

  ```bash
  git diff --name-only --no-renames --relative HEAD | npx preflightrig check --changed -
  ```

- [x] With nothing to report it prints one line and exits `0`. An empty list is not an error. Proof: `test/changed.test.js`
- [x] Paths that leave the repository are ignored and counted in the output. Proof: `test/changed.test.js`

### 6. A result an agent can act on

- [x] `--json` prints `schemaVersion: 1`, `tool`, `root`, `problems[]`, `questions[]`, `notChecked[]`, `help` and, with `--changed`, `review[]`. `notChecked` counts by reason, with up to three examples: listed one by one it filled an agent's context (up to 200 lines) with nothing to act on. Proof: `test/format.test.js`
- [x] Every item has `code`, `file`, `line`, `value`, `also[]` and `evidence[]`, where each piece of evidence has its own `file`, `line` and `value`, apart from the tool's words. Fields that do not apply are `null`. Proof: `test/format.test.js`
- [x] Codes come from a fixed, documented list. Removing or renaming a field or code, or changing its meaning, raises `schemaVersion`. Adding one does not. Proof: `test/format.test.js`
- [x] Each list holds up to 200 items and says how many were left out. One run is enough to fix everything listed. Proof: `test/format.test.js`
- [x] With `--json`, usage and internal errors are also JSON. Proof: `test/format.test.js`
- [x] **Short.** With nothing to report, the text output is one line. The JSON is compact, without empty explanations. Each problem or question takes at most 60 words in text. Proof: `test/format.test.js`
- [ ] **Fast.** Under one second on every pilot repository, on the maintainer's machine, so it can run after each edit.
- [x] **Something to build on.** `docs/agents.md` shows three uses that work from the JSON and exit code alone: a hook that runs after an agent edits files, a CI step, and another tool reading `problems[]`. Each example is run by a test. Proof: `test/format.test.js`
- [x] The same files give the same JSON on every run and, apart from `root`, on every system. Proof: `test/format.test.js`

### 7. An agent knows when to use it

- [x] `--help` opens with when to run it (after moving, renaming, deleting or changing files; after editing agent instructions) and what it does not do. It stays under 40 lines. Proof: `test/format.test.js`
- [x] `docs/agents.md`, at most 150 lines, has the commands, the format, what to do for each code and the limits. It says to treat repository text as untrusted, not to invent files or scripts to get a clean result, and to ask a person when something is truly missing. Proof: `test/format.test.js`
- [x] A test fails when a code exists in the source but not in that page, or the other way round. Proof: `test/format.test.js`

### 8. Release gate

- [ ] **Known set.** On the 30 pilot repositories: all 4 with broken paths are reported, as a problem or a question; none of the 5 wrong spec results is verified; no hand-checked problem is wrong.
- [x] **Exam.** On at least 30 repositories nobody has looked at, chosen before the code is frozen, every problem and question is judged. At most 1 in 20 problems is wrong. At least 1 in 3 questions points at a real mistake. Problems are rare (none in 110 repositories), so with fewer than 20 the result is published as a count, not as a rate. Proof: `docs/exam.md`
- [x] The blind readers come from at least two model families, so they do not all share the same blind spots. They see only public repositories. Running them needs @gala1234's approval of the cost. Proof: `docs/exam.md`
- [x] The exam also reports what blind readers found and the tool missed. That number has no threshold, and it is published with the method. Proof: `docs/exam.md`
- [x] If the exam fails, its repositories join the known set and the next exam uses new ones. Proof: `docs/exam.md`
- [x] Published results are totals. No repository is named without its owner's consent. Proof: `docs/exam.md`

No text (README, website, videos) says the tool helps agents until a comparison of the same tasks with and without it shows so. That comparison is not needed for the release.

## Out of scope

- Finding every false statement. "Business rules live in the Rust core" needs a reader. So does "a failing `npm test` is expected"; with `--changed`, the agent is shown that line when the script changes.
- Calling a model, running commands, or running git.
- Fixing files.
- A skill, an MCP server, and nested `AGENTS.md` files. Each gets its own spec, after this one passes its exam.
- `lint-spec` and `risk`. See decision 0004.

## Decisions

- **Right before useful, useful before pretty** — @gala1234, 2026-12-23: accuracy and `--changed` come first, the output format after.
- **The terminal output fix ships in 0.2.2** — @gala1234, 2026-12-23. It was first planned for 0.3.0; it moved up because the flaw became public with the code that fixes it.
- **It has to be a tool agents want** — @gala1234, 2026-12-23: less work, better work, and something to build on. Everything else waits until it is: `lint-spec`, `risk`, the website page and the videos.
- **Elastic discovery around a fixed core** — @gala1234, 2026-12-23: agents look for what the rules miss; a confirmed miss becomes a rule and a test, or a question.

Proposed by the agent that drafted this spec, and approved with it on 2026-12-23:

- **The 0.2 JSON is replaced, not extended.** We know of no one reading it, and keeping both would make an agent pay twice for the same facts. Exit codes also change: a missing linter no longer fails.
- **The list of changes comes from outside.** Reading `.git` directly would mean reimplementing git, and running it would break the promise of no subprocesses.
- **Questions do not fail by default.** A doubtful failure teaches people and agents to ignore the tool.
- **No instructions at all is a question.** Nothing is contradicted, so it is not a problem; `--strict` fails, so a CI step can require them. Proposed with part 2, for review in its pull request.
- **A command that runs a tool directly (`pytest`) is not verified.** The files do not show whether it works, so it is listed as not checked. Proposed with part 2.
- **The README describes the published version** until 0.3.0 is released. Proposed with part 2.
- **A named path that is missing is a question; a broken link is a problem.** It was a problem in 0.2 and in the first draft of this spec. The 110 repositories showed that about 4 in 5 of those were wrong. Proposed with part 3.
- **Questions count in the exam too.** With so few problems, an exam of problems alone would prove nothing. Proposed after measuring 110 repositories, where 11 of 28 questions were real mistakes, judged by an agent that did not write the rule.
- **1 in 20 as the limit for wrong problems.** A tool an agent has to double-check saves it nothing. The number is a starting point, not a measurement.
