---
status: active
approved: "@gala1234 2026-12-23"
owner: "@gala1234"
date: 2026-12-23
version: 0.4.0
---

# After a change, an agent gets only what its change broke, from every instruction file it would load, and is told what was not read

The owner, after reading that a clean result does not mean the instructions are right: "nobody would use my package... perhaps if it can be assured that in a repo from scratch it always works, thanks to determinism?". And: it must follow Anthropic's current practice and "really serve agents".

## Why

Five agents answered the same questions about a first draft, separately (a coding agent, a reader of Anthropic's guidance, a maintainer of a monorepo, one starting from an empty folder, a sceptic). All are Claude models: useful to find faults, no proof of demand. All five approved it with changes. What they found, reproduced on 0.3.1:

- **It is silent about files it does not read.** `.claude/CLAUDE.md`, `.claude/rules/` and `CLAUDE.md` or `AGENTS.md` in subfolders are loaded by Claude Code ([memory](https://code.claude.com/docs/en/memory), read 2026-12-23). With a broken link in each and a correct root file, it said "No problems or questions". 9 of the 30 pilot repositories have such files.
- **`--changed` blames the agent for old mistakes.** With a script that was already missing, a change to one dependency in `package.json` gives a problem and exit 1. The hook in `docs/agents.md` then stops the agent for it.
- **It skips commands it could settle.** `npm run build` with no such script, and `make test` with no Makefile, are "not checked".

**Checking paths and scripts does not set us apart.** [ctxlint](https://github.com/YawLabs/ctxlint) and [agents-lint](https://github.com/giacomo/agents-lint), among others, check them and Makefile targets, and ctxlint reads `.claude/rules/`. Claude Code's `/doctor prompt-audit` understands prose. What we did not see in their documentation: an answer about one change, given to the agent that made it, that says what was not read and has been measured on unseen repositories. This version makes that part right.

## Success criteria

### 1. Every instruction file an agent would load

- [x] It reads `.claude/CLAUDE.md`, `.claude/rules/**/*.md`, and `AGENTS.md`, `CLAUDE.md` and `.claude/rules/` in subfolders (and `.claude/AGENTS.md`), and follows imports four levels deep, as Claude Code does. The limit of files goes from 50 to 200: one pilot repository has 140. Proof: `test/everywhere.test.js`
- [x] In a file in a subfolder, a path or command is tried from that folder, from the root and from those between (the nearest seven). If any has it, it is right. Proof: `test/everywhere.test.js`
- [x] Scripts are looked up in the nearest `package.json`, then in the root's. Proof: `test/everywhere.test.js`
- [x] The same false line gives the same result in each of those places. Two exceptions, where a subfolder would give more doubtful questions than real ones: a short name with no extension, such as `login/options`, and a loose name in capitals, such as `SOUL.md`. Proof: `test/everywhere.test.js`
- [x] Instruction files that it finds and does not read (skills, subagents, `CLAUDE.local.md`, those of a template, a fixture or a copied project, over the limit) are named in "not checked", and the one-line answer says how many. Proof: `test/everywhere.test.js`

### 2. `--changed` separates what you broke

- [x] `check --changed -` also accepts the output of `git diff --no-ext-diff --no-renames --relative HEAD`, after that of `git ls-files -ot --exclude-standard` if there are new files. It knows the difference without an option. A list of names keeps working as today. Proof: `test/diff.test.js`
- [x] With a diff, a missing script or target that the diff did not remove, on an instruction line that it did not touch, is listed as "already there" and does not fail the command. Proof: `test/diff.test.js`
- [x] With a diff, only the commands whose script changed are to be read again, not every command because `package.json` changed. Proof: `test/diff.test.js`
- [x] A missing script comes with the closest names that exist, as evidence. Proof: `test/diff.test.js`
- [x] The hook in `docs/agents.md` uses the diff, and its test covers an old mistake: the agent is not stopped. Proof: `test/format.test.js`
- [x] The diff is text from the repository: `test/untrusted.test.js` covers it, and its contents are never printed. Proof: `test/untrusted.test.js`

Two independent reviews changed how this is done. Looking only at whether the line changed called "already there" what the change had caused around it: a sentence above that no longer says "never run", a script that was in another package. So the diff gives the repository as it was, and the same checks run on both. When the diff is not enough to know, nothing is called old. The command names new files because git leaves them out of the diff, and an agent creates them all the time.

Known limits, all on the side of stopping the agent: a wrong line that the change moved or rewrote, a file whose line endings all changed, and files over 512 KB count as new.

### 3. Commands it can settle

- [x] `npm run <name>` and `pnpm run <name>` with no such script are a problem for any name, with today's exceptions. If another package has it, it is a question; since the exam of part 4, in the root instructions it is not checked, with the package that has it, unless the change is about scripts or the line says the folder with a `cd`. Forms that may run a program (`pnpm generate`, `yarn build`) are never a problem unless the name can only be a script, as today. Proof: `test/commands.test.js`
- [x] A line about a project made from this one (a template, a generated app) is not a problem. Today it is. Proof: `test/commands.test.js`
- [x] `make <target>` is looked up in the nearest `GNUmakefile`, `makefile` or `Makefile`, then in the root's, following `include` lines that name a file. No file or no target is a question. Pattern rules, variables, `-C` and `-f` are "not checked". Proof: `test/commands.test.js`

A target that a pattern, a variable, a function or a generated Makefile may make is "not checked" too. Many commands and no file for any of them (no `package.json`, no Makefile) are one question, not one each. A command of another project ("its `npm run sync`", "`npm run dev` there") is "not checked": with any name, that was the one false problem in 300 known repositories.

### 4. It is right often enough

- [x] Tuned on the repositories we know, then frozen, then a new exam on 40 repositories nobody has looked at, with the bar of [spec 0004](0004-check-for-agents.md) and two judges. At least 15 of the 40 have instructions in subfolders or `.claude/`. The first try failed; the second, on 40 new ones, passed. Proof: `docs/exam.md`
- [x] Real commits of the known repositories: no old mistake is blamed on the commit. Proof: `docs/exam.md`
- [x] The two linters above run on the same 40, isolated from the network and from this computer's files, and `docs/exam.md` gives the totals for the three. If they do better, it says so. Proof: `docs/exam.md`

### 5. A repository that starts right

Built in `create-preflightrig`, after the rest is on npm, with its own spec there.

- [ ] It prefers forms that `check` settles (`pnpm run build`, not `pnpm build`), and leaves other useful commands.
- [ ] In every sample repository of its tests, `check --strict` right after it exits 0; and after removing any script, target or file it named, `check --strict` exits 1.
- [ ] It offers, each with its own question, a CI file with `check --strict` and the hook for Claude Code.

### 6. What we may say

- [x] `--strict` is recommended only for repositories that start with us. For others the README keeps plain `check`. Proof: `README.md`
- [x] The READMEs show the command with a whole diff in the release of 0.4.0, not before: 0.3 reads a diff as a list of names and misses what the change removed. Their figure for real commits is measured again. Proof: `README.md`
- [x] No text says that agents work better with it, or that nothing else does this. Proof: `README.md`

## Known limits of 0.4.0

From an independent review before the release, and left as they are:

- A word such as "not", "deleted" or "branch" in a sentence may excuse a mistake that was already there. What the change itself removes is never excused in a `package.json` script, a path or a link, when a whole diff is given.
- "The X repo" is taken for another repository, also when X is this one. So is a link to this repository's own page on GitHub.
- After a block with a `cd`, a missing command in the rest of that section is not reported. `cd` to a folder that does not exist, with one name, is not either.
- `time npm run x` and `sudo npm run x` are not read.
- A target removed from an included Makefile that is not called `*.mk` may be silent.
- When a change makes a folder that an old `cd` line could mean, an old mistake may be blamed on it.

## Out of scope

- Files named without their folder. Three of the five would drop it: such names are often examples, and the questions would be doubtful.
- `cargo` and `go`: a missing manifest is rare and obvious.
- A result for every instruction line, so that an agent reads only what is left. It is the most promising idea of the poll after these. It goes in the roadmap, next to the experiment of [spec 0008](0008-does-naming-the-check-help.md).
- A way to accept a question in the file itself. It is worth having before `--strict` is recommended to everyone.
- Judging the meaning of prose, fixing files, secrets, or MCP settings.

## Decisions

- **Go towards repositories that start checkable, where the answer can be certain** — @gala1234, 2026-12-23.
- **Follow Anthropic's current practice, and serve agents first** — @gala1234, 2026-12-23.
- **Ask several agents, against what exists and what Anthropic recommends** — @gala1234, 2026-12-23.

Proposed by the agent that drafted this, and approved with the plan by @gala1234, 2026-12-23:

- **Reading everything and not blaming come first**, before more kinds of checks: both are faults of the published version.
- **Compete on the moment of the change, not on the number of rules.**
- **Compare ourselves in public with the linters that exist.**
