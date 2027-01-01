---
status: pending
owner: "@gala1234"
date: 2027-01-01
---

# When a decision changes, the old one leaves the file that agents always read

The aim, as an agent wrote it down for the owner on 2026-12-31: a context that rots less, with instructions that are still true, decisions without old versions around them, and an always-loaded file that does not grow without control. The owner asked for this spec: "Sí, las dos" — @gala1234, 2027-01-01.

## Why

In a real project that is not software, the file that Claude Code always loads has almost 16,000 words. In it, 30 sentences say that they replace or overrule something, and the old text stays beside the new. Measures appear with two or three values, and only the order of reading says which one holds. The agent that works there told us that in one session it applied an old rule, and the owner had to correct it. That is one case, told by the agent, not a measure.

`preflightrig check` finds nothing wrong there, and it is right: no path is broken. What goes bad is another thing.

We do by hand what we propose here. [`decisions/`](../decisions/README.md) has one file per decision, never rewritten, and says which one is replaced, also in part. No program checks it.

Decision records are not our idea, and there are tools for them. What we add is small: the link between the record and the file that agents always load.

## How it would work

One record, and in the instructions only what holds today:

```markdown
## D-031 · The lamp of the lighthouse turns every 12 seconds
- Date: 2026-03-02, @owner
- Replaces: D-014 in part: the speed
- Why: ships took it for the one on the next cape.
```

- **The owner talks; the agent writes.** It gives the number, writes the entry, and says back in one sentence what it replaces: "I note D-031. It replaces the speed of D-014; the rest of D-014 holds. Is that right?"
- **The instructions have one line for each decision that holds**, with its number. The reasons and the history stay in the record, which is read when needed: for example, before proposing again something that was left out.
- **A figure that lives in a data file is not repeated** in the instructions. They say where it is.

## Success criteria

### 1. By hand, and a trial

- [ ] The format is written in one page, in English and Spanish. An agent that has only that page writes three dictated decisions well: a new one, one that replaces another, and one that replaces part of another.
- [ ] An invented project has 40 decisions, 12 of them replaced, four in part. It exists in two forms with the same facts: piled up, as they are dictated, and with this format.
- [ ] **The rule is written before the trial.** The same 20 questions, 10 of them about something that was replaced, to five new sessions with each form, same model and tools. A program compares the answers with the right ones.
- [ ] **What the trial decides.** Part 2 starts if the sessions with the format give at most half as many old answers as the others. If the piled form gives fewer than three old answers in all, the trial says nothing: we make the project larger once, and if it happens again we say that the gain is only fewer words.
- [ ] The words that are always loaded are counted in both forms.

### 2. What a program can check

In `preflightrig check`, only in a project that has such a record.

- [ ] A decision that replaces one that does not exist is a problem. So are two decisions with the same number, and two that replace each other.
- [ ] A decision replaced as a whole whose number is still in a file that is always loaded is a problem, with both lines. Not when the same line also has the number of the one that replaces it.
- [ ] One replaced in part may stay. Its line has to name the newer one; if not, it is a question.
- [ ] Two decisions that replace the same one as a whole are a question: one of them may be forgotten.
- [ ] In a project without the record, it only counts the lines that say they replace something without a number, in English and Spanish, and lists them in `--json`. They never make the command fail.
- [ ] Each of these has a case that must fail and one that must pass.

### 3. Moving a project that already has a pile

- [ ] One page tells an agent how: it only moves text, deletes nothing, and asks the owner about the pairs it is not sure of, in groups of ten at most.
- [ ] It is tried with the invented project: every sentence of the pile is in the record or in the instructions.
- [ ] The real project does it on a copy, when its owner says so. After two weeks, its agent and its owner say how many times something old was used, and what got in the way.

## What it will not do

- **It does not know if the agent linked the wrong decision**, or forgot to say that one replaces another. The sentence said back to the owner is the only defence.
- It does not find two decisions that contradict each other without saying so.
- It does not say that the instructions are good, or short enough.

## Out of scope

- **Finding one thing with two values by program.** "12 seconds" and "15 seconds" may be of two lamps. It would ask too much and be wrong often.
- **Declaring the source of every figure.** The agent that tried 0.5.0 warned of it: the file would grow instead of shrinking.
- Installing it with `npm create preflightrig`. It enters the basic kit ([spec 0011](0011-one-place-for-each-truth.md), part 2) if this trial and that one go well.
- Rewriting our own `decisions/` in this format.

## Decisions

- **The owner never numbers anything** — proposed by an agent, 2027-01-01, from the answer of the one that works in the real project. Waiting for @gala1234.
- **One record in one file, not a file for each decision** — proposed by an agent, 2027-01-01: a person who dictates makes dozens of small ones. Waiting for @gala1234.
- **First by hand, then the program** — as [spec 0011](0011-one-place-for-each-truth.md) says of the kit. Waiting for @gala1234.
