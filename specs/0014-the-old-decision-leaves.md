---
status: pending
owner: "@gala1234"
date: 2027-01-01
---

# When a decision changes, the old one leaves the file that agents always read

The aim, as an agent wrote it down for the owner on 2026-12-31: a context that rots less, with instructions that are still true, decisions without old versions around them, and an always-loaded file that does not grow without control. The owner asked for this spec: "Sí, las dos" — @gala1234, 2027-01-01.

Approved by @gala1234 on 2027-01-01. The rule is published in `create-preflightrig` 0.2.1. What is open needs time in a real project, so the spec waits here while another one is built.

## Why

In a real project that is not software, the file that Claude Code always loads has many thousands of words. Dozens of sentences in it say that they replace or overrule something, and the old text stays beside the new. The agent that works there told us that it once applied an old rule, and the owner had to correct it. That is one case, told by the agent, not a measure.

`preflightrig check` finds nothing wrong there, and it is right: no path is broken.

Anthropic says the same of any project: keep each file short, and when two instructions contradict each other, Claude may pick one arbitrarily ([documentation](https://code.claude.com/docs/en/memory)). Claude Code also has `/doctor prompt-audit`, where Claude looks for outdated and conflicting instructions and proposes changes. We do not repeat that: it cleans a file now and then. This spec is about not piling up between one cleaning and the next.

Tools that number decisions and link them exist already, for example [adrs](https://docs.rs/crate/adrs-core/0.7.4) and [decision-cli](https://github.com/kurdin/decision-cli). So we try the simplest thing first.

## What the trial showed (2027-01-01)

The same 15 messages, each in a new session with Claude Sonnet 5.6. What is counted is the old decisions that are still in the instructions after the last one, of 11 that changed.

| The file at the start | Runs of each form | Without the rule | With it |
|---|---|---|---|
| Tidy, 947 words | 1 | 0 left | 0 left |
| A pile of dated entries, 10 of them already replaced, 1,453 words | 3 | 11, 11 and 11 left; 2,018, 1,985 and 1,947 words | 0, 0 and 0 left; 1,433, 1,430 and 1,518 words |

**An agent copies the form that it finds.** In a tidy file it corrects the line alone. In a pile it adds one more entry that says "this replaces", and touches no old one.

- **We did not follow the plan written below.** After the first pair, which by its rule pointed to publishing nothing, we changed the starting file instead of repeating it. How the second one would be read was written before running it, and it was then repeated twice. Form C was never run.
- **The rule had a flaw**, the same in the three runs: a sentence that still held went to the history with its entry. It now says to keep what still holds.
- **The two lines that the kit writes are that rule, shortened and corrected.** Tried once with the same pile, with the name `HISTORY.md`: 0 old decisions left, 1,430 words, and the sentence stayed in its place.
- **The rule does not clean.** Of the 10 decisions that were already replaced at the start, 6 stayed, because no message touched them. A pile has to be tidied once.
- **A real project was tidied once** with these instructions, on a copy, by the agent that works there. It lost no word and asked about what it was not sure of. It also showed what the invented one could not: git ignored the new file, and a script copied only the old one.
- **Not measured:** whether the old decisions make an agent do something wrong. One invented project, one model.

## How it would work

**One rule, in the instructions of the project:**

> When a decision changes, correct its line here. Keep what still holds of it, and move the rest to OLD-DECISIONS.md, with the date, what replaces it and why. Never leave both. Say in one sentence what you changed.

With these around it:

- **The owner talks; the agent writes**, and says back in one sentence what changed: "The lamp now turns every 12 seconds, not 15. I moved the old one to the history. Is that right?"
- **If only a part changes**, the line keeps the rest and only that part goes to the history.
- **If a decision is withdrawn and nothing takes its place**, its line goes, and the history says so.
- **Before proposing something**, the agent looks for it in the history: it may have been left out for a reason. The history is never loaded by itself, nor imported with `@`.
- **Only what every session needs** stays in the instructions. A figure that lives in a data file is not copied: they say where it is.

## Success criteria

### 1. The rule, and a trial

- [ ] The rule fits in two lines of the `AGENTS.md` that `npm create preflightrig` writes, and a page for projects that already have a pile is in `preflightrig/create`, in English and Spanish.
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
- A new kind of project in `npm create preflightrig`. The two lines go in the `AGENTS.md` that it already writes; the basic kit is [spec 0011](0011-one-place-for-each-truth.md).

## Decisions

- **The simplest rule first, without numbers** — proposed by an independent reviewer, 2027-01-01. The first draft numbered each decision and checked the links with a program. Its trial could hardly fail, because it compared a file with the old text and one without it. Approved with the spec, @gala1234 2027-01-01.
- **The owner never numbers or moves anything** — proposed by an agent, 2027-01-01. Approved with the spec, @gala1234 2027-01-01.
- **A trial before publishing, which may say that nothing is needed** — proposed by an agent, 2027-01-01. Approved with the spec, @gala1234 2027-01-01.
- **Two lines in the kit and a page for piles, without the rest of the trial** — proposed by an agent after the results, 2027-01-01. In a new project the lines may add nothing, because agents already correct a tidy file; they are there so that the first pile does not start. Preparing it was approved by @gala1234, 2027-01-01; publishing it is not yet.
- **The file is called OLD-DECISIONS.md and not HISTORY.md** — proposed by an agent, 2027-01-01. Many projects use `HISTORY.md` for the changes of each version. It is created when the first decision changes, so the kit adds no empty file.
