---
status: active
owner: "@gala1234"
date: 2027-01-01
approved: "@gala1234 2027-01-01"
version: 0.5.1
---

# `check` looks for a path before it gives a reason not to, and can show everything it saw

An agent that works in a real project, not software, tried 0.5.0 and answered "it is of some use to me". The owner asked for its findings to be a spec: "Sí, las dos" — @gala1234, 2027-01-01.

## Why

That agent checked the answer by hand. What `check` said it had found was right, the paths and the count of words. What it said it had **not** checked was often wrong:

- **The reason was wrong for several paths that exist.** They are names without a folder, in sentences with a "not" about something else, in `a → b → c`, or in "generated from X". The cause is the order: when a path is not where it is written, the words of the sentence are read before looking in the other folders.
- **Some paths leave no trace**: one that starts with `…/`, and an absolute one outside the project. We reproduced both with an invented project.
- **The answer cannot be audited.** `--json` gives three examples for each reason, and does not list the paths found as stated.
- **It was read as a check that never fails.** `--strict` fails on questions since 0.3, and nothing in the answer says so.

## Success criteria

### 1. Look first

- [x] A path in code marks that is in one other folder is `foundElsewhere`, also when the sentence has a "not" (`negated-line`) or a "creates" (`later-path`). Its text says that a file with that name is there, not that it is the one meant. Proof: `test/look-first.test.js`
- [x] One that is in several folders is `partial-path`, also with those words. Proof: `test/look-first.test.js`
- [x] **A link keeps its result.** `[guide](docs/guide.md)` is broken although `old/docs/guide.md` exists. Proof: `test/look-first.test.js`
- [x] What the sentence places in another repository or another folder, or says that is optional, keeps its reason. Proof: `test/look-first.test.js`
- [x] In "generated from X", X is what it is made from: if it is nowhere, it is a question. The same in Spanish, "se genera desde X". Proof: `test/look-first.test.js`
- [x] With `--changed`, a path that the change removed gives the same result as in 0.5.0. Proof: `test/look-first.test.js`
- [x] `.venv/bin/python` is found when it is in a repository inside the project, as it is now when it is at the root. Proof: `test/look-first.test.js`

### 2. Nothing without a trace

- [x] `…/guide.md` is looked for by its end, as `docs…/guide.md` is. Proof: `test/look-first.test.js`
- [x] A path of the computer (`/Users/`, `/home/`, `/Volumes/`, `~/`, `C:\`) has its own reason: it is outside the project. It is never opened. `/api/users` is not one: it may be a route, and nothing is said of it, as now. Proof: `test/look-first.test.js`
- [x] A name with spaces and without `/`, in code marks, is found when a folder has exactly that name. When none has it, nothing is said: code marks also hold the text of a button. Proof: `test/look-first.test.js`

### 3. The whole answer

- [x] `--all`, with `--json`, lists every path found as stated and every result not checked, without the limit of three. Without `--all`, no field of `--json` changes its name or its meaning. Proof: `test/look-first.test.js`
- [x] When there are questions and no problems, the text says that they do not make the command fail, and that `--strict` does. With `--strict`, it does not say it. Proof: `test/look-first.test.js`

### 4. It does not get worse

- [x] On the 40 public repositories: every new question is read by hand, and there are not more wrong than right among them. There are no new ones: the same 8 results. 32 more paths are found in another folder. Proof: `docs/exam.md`
- [x] No problem of 0.5.0 disappears. No question does, unless its path is in some folder. Proof: `docs/exam.md`
- [x] An independent reviewer compares it with 0.5.0 on generated repositories. It broke the first version in nine ways; each one is corrected, and its generated repositories were run again with the final code: no result lost, and no new failure. Proof: `test/look-first.test.js`

## Out of scope

- **Reading "not" clause by clause.** Once it looks first, those words only matter for paths that are nowhere. Spanish and English grammar is a well without a bottom.
- **Leaving out folders called "old" or "superseded".** The answer already says how many places there are. Choosing for the reader by the name of a folder would be a guess.
- **Broken paths as problems.** A path in a sentence may be an example or be made later ([decisions/0004](../decisions/0004-facts-decide-doubts-are-asked.md)). `--strict` is there for who wants a lock.
- Decisions that contradict each other: [spec 0014](0014-the-old-decision-leaves.md).

## Decisions

- **Look first, excuse later** — proposed by an agent, 2027-01-01. Approved with the spec, @gala1234 2027-01-01.
- **Links, other repositories and optional paths stay as they are** — found by an independent reviewer, 2027-01-01: with "look first" for everything, a broken link ended with exit 0 and all the tests passed.
- **`--all` and not a longer `--json`** — proposed by an agent, 2027-01-01: a big repository would fill the context of the agent that asks. Approved with the spec, @gala1234 2027-01-01.
- **Known limit: `/home/settings/profile` is said to be outside the project,** and it may be a route — 2027-01-01. It is only a reason for not checking it.
