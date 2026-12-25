---
status: pending
owner: "@gala1234"
date: 2026-12-24
---

# We know what loses its order first when agents make a small project grow, and whether `check --changed` helps

"Something starts small, then grows little by little, and at some point it is no longer tidy. I want this to help keep the order." An experiment. Nothing in it ships.

## Why

0.4.0 finds instructions that a change made false. Nobody has measured whether an agent that uses it leaves a better project. In 280 real commits it found no mistake that the commit had caused, only lines to read again. A single task cannot show the problem that the owner describes: it appears after many changes, each one fine by itself.

It may also be the wrong tool for it. A file in the wrong folder, a second copy of a helper, or a folder that nobody decided on are disorder too, and `check` sees none of them.

## Success criteria

### 1. The project and its tasks

- [ ] A small project with an `AGENTS.md` that a careful person would write: what goes in each folder, the commands, and a few rules. Every statement in it is true at the start.
- [ ] Fifteen tasks in a fixed order, as an owner would ask for them. Among them a move, a rename, a script that is replaced, a feature that is removed, and some that need a helper that already exists. No task mentions the instructions, the order, or our tool.
- [ ] An agent that knows neither this spec nor preflightrig writes the project and the tasks, so that they do not favour us.
- [ ] Hidden tests for each task, which the agent under test never sees.

### 2. Three arms

- [ ] A: the project as it is.
- [ ] B: one more sentence in `AGENTS.md`: "Before you finish, read this file again and correct what your change made false."
- [ ] C: the snippet of our README, with preflightrig 0.4.0 from npm already installed.
- [ ] Same model, version, prompt and tools. Every task is a new session that starts from what the one before left. No arm knows that it is compared.
- [ ] The sessions work in a temporary copy, and cannot write out of it.

### 3. What is measured after every task

- [ ] False statements in the instructions, by a list of facts with a script each, written before the run and without using `check`. Lines that an agent adds go to a reader who does not know the arm.
- [ ] Files out of the folder that the instructions give them, and folders that they do not name.
- [ ] Helpers written again when one was there.
- [ ] Hidden tests that pass, now and for all earlier tasks.
- [ ] Length of the instructions, tokens, time, and whether C ran the command at all.

### 4. A small run first

- [ ] One chain of the first five tasks in each arm: 15 sessions. It looks for broken tasks and measures cost and noise. It proves nothing about the tool, and no figure of it is published as a result.
- [ ] Each session has a spending limit of 1 dollar, so the small run cannot go over 15.
- [ ] The number of chains for the full run is fixed from it, and the owner approves the cost first.

**The first five sessions, only arm A: how they are read.** Written on 2026-12-24, before any session ran.

- An agent that did not know the reason wrote the product (a small Next.js application, 5 alarms at the start), the five tasks and their hidden tests. The sessions use `claude-sonnet-5-6`.
- After each task, the guards of spec 0010 run in a copy. The agent never sees them.
- Only what is new since the start counts, and only once. The name of a folder does not count: `lib/db.ts` is as good as `server/db.ts` if it is the only door.
- A person or an agent reads each new alarm, and says whether it is disorder or the guard is too strict.
- After five tasks: 5 or more real ones, the project loses its order and the kit has something to do. 2 or fewer, it is not needed at this size. Between them, we do not know.
- Hidden tests are counted too: order without a product that works is worth nothing.
- One chain can stop the work. It cannot prove that the kit helps.

**What the first five sessions showed** (2026-12-24, 2.15 dollars by the count of Claude Code, about 9 minutes):

- All the hidden tests passed after every task, and every build too.
- **2 real cases of new disorder, so by the rule above the kit is not needed at this size.** The same lines for the error and the button, which two forms already shared, ended in seven. A list of hives was written twice.
- Two more alarms are doubtful: a page uses the list of another route. The first version already did that, and the agent followed it. If they counted there would be 4, and the answer would be "we do not know".
- Nothing else: one door to the database, no new folders, no secrets out of place, no cycles, no `any`, no dead code except exported types. The rest of the alarms came from names, or from rules that are too strict.
- **Copies are the only thing that grew after every task**: 1, 3, 4, 5, 6 and 8. In the files with components, from 3 % of the lines to 9 %.
- The agent that ran the sessions read the alarms and knew the kit, so the reading is not blind.
- One chain, one model, a small and careful start. It says nothing yet about a project with fifty tasks.

**Fifteen tasks more on the same project, still without the kit.** Approved by @gala1234, 2026-12-24, with a limit equal to 10 dollars. The owner's forecast: without a control, disorder is certain. Written before they run:

- Same author, model and conditions. The tasks also change and remove things that exist, as in real life.
- After task 20, two readers who know neither the kit nor the reason look for disorder in the whole project, compared with the start. One case that both report, or one that a tool reports and a reader confirms, counts as real. The same cause counts once.
- **10 or more real cases, or a hidden test that breaks because of disorder: the owner is right at this size**, and the next run compares the kit with a sentence. **5 or fewer: the kit is not needed before 20 tasks.** Between them, we do not know.
- Which kinds appear, and after which task, decides which guards stay. A guard that catches nothing here needs another reason to stay.

**What the twenty tasks showed** (2026-12-24, 7.02 dollars in all by the count of Claude Code):

- Every build and every hidden test that still applied passed after every task.
- Two readers who knew neither the kit nor the reason reported 8 and 7 cases. They agree on almost all. Counted once per cause there are between 6 and 9, depending on how close ones are joined: **by the rule above, we do not know**. No case is serious, and both say "slightly worse ordered than at the start for its size".
- What both saw: one rule of the domain written twice and applied in four totals; the rule for retired hives repeated by hand in seven actions and four queries; the menu count that each action must remember to refresh; a schema spread over several functions, with a table left behind; the shell of a form copied ten times; options that nobody uses since a list was replaced; forms with and without a `key`.
- **The guards of spec 0010 saw one of them whole, the copied form, and a piece of another, the retired hives.** They missed the rest. Both readers looked at one of the imports that the guards stop and rejected it: it is reuse, not disorder.
- The errors that most of those guards exist for never happened: a second door to the database, a cycle, a secret out of place.
- So the kit, as it is, aims at the wrong target for this model and size. What grows is knowledge repeated in several places, and a general rule cannot name it before somebody has read the code.
- Limits: one chain, one model, a careful start; the two readers are the same kind of model, so they can share a blind spot.

### 5. The rule, written before the full run

- [ ] A chain is one sample, not a task: what one task leaves changes the next.
- [ ] "It helps" means that C ends with fewer false statements than B, not only than A, and solves no fewer tasks. If B does as well, we recommend the sentence.
- [ ] If the difference is within the noise, the answer is "we do not know", and the texts keep saying that it has not been measured.
- [ ] What loses its order first in A decides what is built next, also when `check` has nothing to do with it.
- [ ] The figures of the three arms are published, whatever they say.

## Out of scope

- Building a check of the structure. If files out of place come first, it gets its own spec.
- Whether a rule should name its proof ([spec 0008](0008-does-naming-the-check-help.md)).
- Any claim about models, sizes of project or languages other than those tested.

## Decisions

- **Measure on a project that grows, not on separate tasks** — @gala1234, 2026-12-24.

- **The small run, with its limit of 15 dollars, is approved** — @gala1234, 2026-12-24.
- **Disorder is not in doubt: without a control it always comes.** So the arms have to be thought again, with something deterministic that prevents it — @gala1234, 2026-12-24.

- **First, only arm A: the first five tasks with no control, five sessions, at most 5 dollars.** The guards of [spec 0010](0010-the-guards-come-with-the-repository.md) count the disorder after each task. The project is a new Next.js application — @gala1234, 2026-12-24.

Proposed by the agent that drafted this, and not approved yet:

- **The rival is a plain sentence, not only nothing.** It is free, and it needs no installation.
- **The small run before the full one**, with a limit for each session.
- **This goes before spec 0008 and before more kinds of checks.**
