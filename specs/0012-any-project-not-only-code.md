---
status: done
owner: "@gala1234"
date: 2026-12-31
approved: "@gala1234 2026-12-31"
version: 0.5.0
---

# Any project, not only a code repository

## Why

The owner ran 0.4.0 in a real project that is not a code repository: drawings, budgets and Python scripts. It answered "No problems or questions", with 4 paths found and 21 "ignored by git" at the end of the line. They read it as "this is no use to me", and they were right.

What happens there, measured on 2026-12-31:

- **A broken path is hidden.** The root ignores everything (`/*`) and lets a few files back in. A path that exists is found even when git ignores it. One that is not where it is written is excused, because "git ignores it" is true of any name. In an invented project of the same shape, four references to files that do not exist give "No problems or questions".
- **Paths with spaces are not seen at all**, unless they are links. They are not even in "not checked": 22 in the real project.
- **The files were there.** Of 41 paths that a prototype reads in those instructions, 40 are on the disk, 36 of them in one place only: under another folder, inside a second git repository, or written short with `…`. The other one is a place in the cloud.

## Success criteria

### 1. Say what was not looked at, first

- [x] "Ignored by git" excuses a path only when a rule speaks of it. A rule that ignores everything (`*`, `/*`) does not: if nothing on the disk has that name, it is a question. Proof: `test/any-project.test.js`
- [x] A path in code marks that has spaces is read when it has an extension or a known first folder, and otherwise counted as not checked. None disappears. Proof: `test/any-project.test.js`
- [x] When more paths were left out than found, the first sentence says so, with the main reason: "Checked 4 of 25 paths. 21 are left out: …". Proof: `test/any-project.test.js`

### 2. Find what is there

- [x] A path that is not where it is written, and is the end of exactly one path on the disk, is found, and the output says where. With several, it says how many and asks nothing. Proof: `test/any-project.test.js`
- [x] A git repository inside another one is one more place to look, with its own rules of what is ignored. Proof: `test/any-project.test.js`
- [x] `One folder…/plan.md` is found when exactly one path has that beginning and that end. Proof: `test/any-project.test.js`
- [x] Names with accents are the same however the disk writes them. Proof: `test/any-project.test.js`
- [x] What installed packages bring (`node_modules`, `.venv`, `site-packages`) never counts as found. Proof: `test/any-project.test.js`
- [x] `.venv/bin/python run.py` checks that `run.py` is there. Proof: `test/any-project.test.js`

### 3. How much is always loaded

- [x] The output says how many words Claude Code loads at the start of every session, and from which files. A number, with no opinion. Proof: `test/any-project.test.js`
- [x] `--max-words <n>` ends with 1 above that number, for a project that wants a limit. Proof: `test/any-project.test.js`

### 4. Read the skills

- [x] `.claude/skills/*/SKILL.md` is read as instructions. Its paths are looked for from its own folder too. Proof: `test/any-project.test.js`

### Proof

- [x] `test/any-project.test.js` has an invented project of that shape. Proof: `test/any-project.test.js`
- [x] The 40 repositories of the study that were already open give no new false question. They were fetched again on this date. Proof: `docs/exam.md`
- [x] The real project is read again with 0.5.0. The agent that works there says "it is of some use": what it finds is right, and it does not touch what rots there. What follows is in specs 0013 and 0014. The owner closed the spec with that verdict. Proof: @gala1234 2027-01-01

## Out of scope

Measured with a prototype on those 40 repositories, before deciding:

- **Words such as "replaces" or "overrides" (asked for as A8).** 12 lines have one and none of them is a decision that replaces another. In the real project there are 32, and many are. A word does not settle it ([decisions/0004](../decisions/0004-facts-decide-doubts-are-asked.md)). The better way is that the project writes it down: a number for each decision and `replaces: 12`. Then a program can say that 12 is still among the instructions. That belongs to the basic kit ([spec 0011](0011-one-place-for-each-truth.md)).
- **The same count with two values (A9),** such as "7 of 12" and "9 of 12". It is right once in the real project and never appears in the 40. In any looser form, words like "for" and "only" appear. It can be a question later, only in the strict form; it is not worth being first.
- **Facts that say where they come from (A10).** The strongest of the three, and it can be done by reading text only. It needs a format that people will write, so it has a spec of its own, with the basic kit. This tool would check it.
- **Names inside a module (A6),** `module.NAME`. Taking any name gives 23 wrong answers in 4 of the 40 repositories (`user.created` is an event, not a name in `user.py`). Only names in capitals may work, and there are too few to know.
- **Which of two decisions is the good one, and what to move out.** It needs a reader.

## Known limits

- One real project is one case. Its shape is invented again in the test, but another one will have another shape.
- On a clean copy, for example in CI, what git ignores is not there. The first part will ask about it. None of the 40 repositories ignores everything, so how much this bothers has not been seen.
- A file with the right name may not be the one that was meant.

## Decisions

- **Approved as written** — @gala1234, 2026-12-31.

Found while building it, and decided by the agent (2026-12-31):

- **A path found in another folder has its own list, `foundElsewhere`**, and does not count as "found as stated": it is there, but not where the line says.
- **Skills that an installer brought are not read**: links to another folder, and those that `skills-lock.json` lists. In one of the 40 repositories they gave 19 results that its people cannot correct.
- **The skills that a project wrote need more trials.** Only one of the 40 has any. In a private repository with many, 19 questions were new and most were about files of other projects. With the credits, "upstream" and "from the X root" understood, 8 are left, and 4 of them are really out of date.
- **"Upstream" and credits excuse a path only in a skill, and never a command.** The first version did it everywhere, and it turned a real mistake into exit 0. An independent reviewer found it, with 13 more, before anything was published, and seven cases more in a second round.
- **A command in a skill that is not here is not a mistake.** It is counted as `skill-command`: a skill often speaks of any project. A skill that the instructions import is part of them, and there it is a mistake.
- **Known limits, left as they are.** A sentence in one span, such as `api/users returns users.json`, is asked about when `api/` exists: it has the shape of a file name with spaces. A repository that has only skills is told that it has no instructions with text.
- **A build, or an example, is not where a missing file is.** It goes to "not checked", so that a computer with a build and a clean copy do not give opposite answers.
- **`*` with `!*/` and `!*.go` speaks of kinds of file**, so what it leaves out is still excused.
- **A work copy of git inside the repository is not searched**, because it has the same files, maybe older.
- **The real project**: 38 paths are found, against 4 before. Three more have copies in several folders. There is no question.
