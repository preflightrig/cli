---
status: pending
owner: "@gala1234"
date: 2027-01-01
---

# When a decision changes, the old one leaves the file that agents always read

The aim, as an agent wrote it down for the owner on 2026-12-31: a context that rots less, with instructions that are still true, decisions without old versions around them, and an always-loaded file that does not grow without control. The owner asked for this spec: "Sí, las dos" — @gala1234, 2027-01-01.

Approved by @gala1234 on 2027-01-01. It waits here because only one spec is active at a time; its trial is prepared meanwhile.

## Why

In a real project that is not software, the file that Claude Code always loads has many thousands of words. Dozens of sentences in it say that they replace or overrule something, and the old text stays beside the new. The agent that works there told us that it once applied an old rule, and the owner had to correct it. That is one case, told by the agent, not a measure.

`preflightrig check` finds nothing wrong there, and it is right: no path is broken.

Anthropic says the same of any project: keep each file short, and when two instructions contradict each other, Claude may pick one arbitrarily ([documentation](https://code.claude.com/docs/en/memory)). Claude Code also has `/doctor prompt-audit`, where Claude looks for outdated and conflicting instructions and proposes changes. We do not repeat that: it cleans a file now and then. This spec is about not piling up between one cleaning and the next.

Tools that number decisions and link them exist already, for example [adrs](https://docs.rs/crate/adrs-core/0.7.4) and [decision-cli](https://github.com/kurdin/decision-cli). So we try the simplest thing first.

## How it would work

**One rule, in the instructions of the project:**

> When a decision changes, correct its line here. Move the old text to `HISTORY.md`, with the date, what replaces it and why. Never leave both.

With these around it:

- **The owner talks; the agent writes**, and says back in one sentence what changed: "The lamp now turns every 12 seconds, not 15. I moved the old one to the history. Is that right?"
- **If only a part changes**, the line keeps the rest and only that part goes to the history.
- **If a decision is withdrawn and nothing takes its place**, its line goes, and the history says so.
- **Before proposing something**, the agent looks for it in the history: it may have been left out for a reason. The history is never loaded by itself, nor imported with `@`.
- **Only what every session needs** stays in the instructions. A figure that lives in a data file is not copied: they say where it is.

## Success criteria

### 1. The rule, and a trial

- [ ] The rule and its four cases fit in one page, in English and Spanish.
- [ ] **The trial is about keeping the order, not about reading it.** An invented project starts with 20 decisions. Each run dictates 15 messages, one by one, each to a new session: ten change a decision, whole or in part, one withdraws one, and four are new or are not decisions.
- [ ] Three forms, five runs each, same model and same tools: **A**, without a rule; **B**, with the rule above; **C**, with numbers and "replaces D-014".
- [ ] A program, written before, counts after the last message: old values still in the instructions, decisions lost, and words always loaded. A reader who does not know the form checks the cases that the program is not sure of.
- [ ] **What the trial decides**, written before:
  - If A leaves no more than one old value per run, agents already do it alone. We publish nothing, and look for the problem elsewhere.
  - B is offered if it leaves at most half as many old values as A in at least four of the five pairs of runs, and loses no more decisions.
  - C is only considered if it beats B by the same measure.
- [ ] One pair of runs is done first, to see what it costs, and the owner says if the rest goes ahead.

### 2. Moving a project that already has a pile

- [ ] First, `/doctor prompt-audit` on a copy, and what it finds is written down. If it is enough to move the pile, there is no page of ours.
- [ ] If it is not, one page tells an agent how: it works on a copy, moves text and deletes nothing, and asks the owner about the pairs it is not sure of, ten at most each time.
- [ ] Tried with an invented pile: every sentence is afterwards in the instructions or in the history.
- [ ] The real project does it when its owner says so. After two weeks, they say how many times something old was used, and what got in the way.

### 3. A program, only if the rule is not enough

- [ ] Nothing is built in `preflightrig check` until a failure that the rule did not stop is written in [docs/failures.md](../docs/failures.md) ([decisions/0006](../decisions/0006-the-kits-grow-from-what-went-wrong.md)). Then it has its own spec.

## What it will not do

- **Nothing stops an agent that forgets the rule.** It is advice, not a lock. `--max-words` only shows that the file grows.
- It does not know if the agent changed the wrong line. The sentence said back to the owner is the only defence.
- It does not find two decisions that contradict each other without anybody noticing.

## Out of scope

- Finding one thing with two values by program. "12 seconds" and "15 seconds" may be of two lamps.
- Declaring the source of every figure: the file would grow instead of shrinking.
- Counting words such as "replaces". In 40 public repositories, none of the 12 lines that had one was a decision that replaces another ([spec 0012](0012-any-project-not-only-code.md)).
- Installing it with `npm create preflightrig`. It enters the basic kit ([spec 0011](0011-one-place-for-each-truth.md), part 2) if both trials go well.

## Decisions

- **The simplest rule first, without numbers** — proposed by an independent reviewer, 2027-01-01. The first draft numbered each decision and checked the links with a program. Its trial could hardly fail, because it compared a file with the old text and one without it. Approved with the spec, @gala1234 2027-01-01.
- **The owner never numbers or moves anything** — proposed by an agent, 2027-01-01. Approved with the spec, @gala1234 2027-01-01.
- **A trial before publishing, which may say that nothing is needed** — proposed by an agent, 2027-01-01. Approved with the spec, @gala1234 2027-01-01.
