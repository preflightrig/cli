---
status: pending
owner: "@gala1234"
date: 2027-01-01
version: 0.5.1
---

# `check` looks for a path before it gives a reason not to, and can show everything it saw

An agent that works in a real project, not software, tried 0.5.0 and answered "it is of some use to me". The owner asked for its findings to be a spec: "Sí, las dos" — @gala1234, 2027-01-01.

## Why

That agent checked the answer by hand. What `check` said it had found was right, all 33 paths and the count of words. What it said it had **not** checked was often wrong:

- **The reason was wrong for at least seven paths that exist.** They are names without a folder, in sentences with a "not" about something else, in `a → b → c`, or in "generated from X". The cause is the order: when a path is not where it is written, the words of the sentence are read before looking in the other folders.
- **Some paths leave no trace**: one that starts with `…/`, and an absolute one outside the project. We reproduced both with an invented project.
- **The answer cannot be audited.** `--json` gives three examples for each reason, and does not list the paths found as stated.
- **It was read as a check that never fails.** `--strict` fails on questions since 0.3, and nothing in the answer says so.

## Success criteria

### 1. Look first

- [ ] A path that is in one other folder is `foundElsewhere`, whatever the sentence says. The words of the sentence only matter for a path that is nowhere.
- [ ] One that is in several folders is `partial-path`, also with those words.
- [ ] In "generated from X", X is what it is made from: if it is nowhere, it is a question. The same in Spanish, "se genera desde X".
- [ ] With `--changed`, a path that the change removed gives the same result as in 0.5.0.
- [ ] `.venv/bin/python` is found when it is in a repository inside the project, as it is now when it is at the root.

### 2. Nothing without a trace

- [ ] `…/guide.md` is looked for by its end, as `docs…/guide.md` is.
- [ ] An absolute path outside the project, and one in a synchronised disk, have their own reason: it is outside. It is never opened.
- [ ] A name with spaces and without `/`, in code marks, is found when a folder has exactly that name. When none has it, nothing is said: code marks also hold the text of a button.

### 3. The whole answer

- [ ] `--all`, with `--json`, lists every path found as stated and every result not checked, without the limit of three. Without `--all`, nothing that is in `--json` today changes its name or its place.
- [ ] When there are questions and no problems, the text says that they do not make the command fail, and that `--strict` does.

### 4. It does not get worse

- [ ] On the 40 public repositories: every new question is read by hand, and there are not more wrong than right among them.
- [ ] No problem or question of 0.5.0 disappears without its path being in some folder.
- [ ] An independent reviewer compares it with 0.5.0 on generated repositories.

## Out of scope

- **Reading "not" clause by clause.** Once it looks first, those words only matter for paths that are nowhere. Spanish and English grammar is a well without a bottom.
- **Leaving out folders called "old" or "superseded".** The answer already says how many places there are. Choosing for the reader by the name of a folder would be a guess.
- **Broken paths as problems.** A path in a sentence may be an example or be made later ([decisions/0004](../decisions/0004-facts-decide-doubts-are-asked.md)). `--strict` is there for who wants a lock.
- Decisions that contradict each other: [spec 0014](0014-a-decision-replaces-another-in-one-place.md).

## Decisions

- **Look first, excuse later** — proposed by an agent, 2027-01-01. Waiting for @gala1234.
- **`--all` and not a longer `--json`** — proposed by an agent, 2027-01-01: a big repository would fill the context of the agent that asks. Waiting for @gala1234.
