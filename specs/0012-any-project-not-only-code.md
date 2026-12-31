---
status: pending
owner: "@gala1234"
date: 2026-12-31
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

- [ ] "Ignored by git" excuses a path only when a rule speaks of it. A rule that ignores everything (`*`, `/*`) does not: if nothing on the disk has that name, it is a question.
- [ ] A path in code marks that has spaces is read when it has an extension or a known first folder, and otherwise counted as not checked. None disappears.
- [ ] When more paths were left out than found, the first sentence says so, with the main reason: "Checked 4 of 25 paths. 21 are left out: …".

### 2. Find what is there

- [ ] A path that is not where it is written, and is the end of exactly one path on the disk, is found, and the output says where. With several, it says how many and asks nothing.
- [ ] A git repository inside another one is one more place to look, with its own rules of what is ignored.
- [ ] `One folder…/plan.md` is found when exactly one path has that beginning and that end.
- [ ] Names with accents are the same however the disk writes them.
- [ ] What installed packages bring (`node_modules`, `.venv`, `site-packages`) never counts as found.
- [ ] `.venv/bin/python run.py` checks that `run.py` is there.

### 3. How much is always loaded

- [ ] The output says how many words Claude Code loads at the start of every session, and from which files. A number, with no opinion.
- [ ] `--max-words <n>` ends with 1 above that number, for a project that wants a limit.

### 4. Read the skills

- [ ] `.claude/skills/*/SKILL.md` is read as instructions. Its paths are looked for from its own folder too.

### Proof

- [ ] `test/any-project.test.js` has an invented project of that shape. It is there already, waiting (`todo`).
- [ ] The 40 repositories of the study that were already open give no new false question. They were fetched again on this date.
- [ ] The real project is read again by its owner, who says if it is of use now.

## Out of scope

Measured with a prototype on those 40 repositories, before deciding:

- **Words such as "replaces" or "overrides" (asked for as A8).** 12 lines have one and none of them is a decision that replaces another. In the real project there are 32, and many are. A word does not settle it ([decisions/0004](../decisions/0004-facts-decide-doubts-are-asked.md)). The better way is that the project writes it down: a number for each decision and `replaces: 12`. Then a program can say that 12 is still among the instructions. That belongs to the basic kit ([spec 0011](0011-one-place-for-each-truth.md)).
- **The same count with two values (A9),** "63 of 72" and "65 of 72". It is right once in the real project and never appears in the 40. In any looser form, words like "for" and "only" appear. It can be a question later, only in the strict form; it is not worth being first.
- **Facts that say where they come from (A10).** The strongest of the three, and it can be done by reading text only. It needs a format that people will write, so it has a spec of its own, with the basic kit. This tool would check it.
- **Names inside a module (A6),** `module.NAME`. Taking any name gives 23 wrong answers in 4 of the 40 repositories (`user.created` is an event, not a name in `user.py`). Only names in capitals may work, and there are too few to know.
- **Which of two decisions is the good one, and what to move out.** It needs a reader.

## Known limits

- One real project is one case. Its shape is invented again in the test, but another one will have another shape.
- On a clean copy, for example in CI, what git ignores is not there. The first part will ask about it. None of the 40 repositories ignores everything, so how much this bothers has not been seen.
- A file with the right name may not be the one that was meant.

## Decisions

- Waiting for the owner.
