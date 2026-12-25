---
status: pending
owner: "@gala1234"
date: 2026-12-25
---

# Any work done with agents starts with one place for each truth: direction, identity, decisions and work in progress

"We have the same problems that repositories have: there is no single source of truth for the styles, for the philosophy of the brand, for the direction. The kit for Next.js is fine, but a basic and primary kit for any work that you want to do with an AI and agents would be ideal." — @gala1234, 2026-12-25

## Why

It happened to us. An agent was asked for a page "with our identity" and drew another test tube: wide, without brackets, with text in the liquid. It had read the brand guide. Nothing there said that the mark is not to be redrawn.

Then we looked at how the brand and the facts of this project are written down, in four repositories (2026-12-25):

- **Two places are called the source of the colours.** The brand guide says so of itself, and the instructions of the website say that colours live only in its style files.
- **A rule and the mark disagree.** The guide says that green only means "verified", never decoration. The mark is always green.
- **Half of the meaning is elsewhere.** Purple and amber have a meaning in one repository, and the brand guide does not know them.
- **Facts that were true.** One set of instructions still says that `npm create preflightrig` is planned, and gives a figure that we withdrew. An agent that follows it publishes something false.
- **Old copies on the disk.** Several of the folders where agents work were behind the published version, one of them by 69 commits. A right document does not help if the agent reads the old one.

Two copies that declare their origin still match it. We do not know that a check is the reason: the one that exists says "skipped" when it does not find the origin beside it, which is what happens today, and ends as if all were well.

This is not a new idea. `AGENTS.md`, decision records and the "memory banks" of other tools cover parts of it, and our roadmap had it as "Repo memory". What we have not seen covered is a truth that several repositories share. That is where we failed, so it comes first.

## Success criteria

### 1. Our own brand first, by hand

- [ ] One table says, for each topic (mark, colours, voice, facts, direction, decisions), the only file that owns it, even when it is in another repository. Every other place links to it or is a declared copy.
- [ ] The findings above are resolved, each with the decision of the owner of the brand.
- [ ] The guide says what is not to be changed without asking: the mark, its shape and its colours, with the exact file to use.
- [ ] Facts that go stale, such as versions and figures, have a date and a source, or a link instead of the fact.
- [ ] A check that could not compare says so, and does not end as if all were well.
- [ ] **A small trial, with its rule written before.** One request, a page header, to five new sessions with the files of before and five with the files of after, same model and same tools. A program says whether the official mark was used, by its shapes. Two readers who do not know the version mark the false facts.
- [ ] **What the trial decides.** Part 2 starts if the new files use the mark in at least four of five, and in at least three more than the old ones. If the old ones already do it, the first failure was bad luck; if the new ones do not, writing it down is not enough. In both cases we keep the corrected files and build no kit until we understand why.

### 2. The kit, only with what part 1 needed

- [ ] `npm create preflightrig` offers it in any folder, with code or without it.
- [ ] **It leaves one map**, in the file that the agent of the person really loads. For each topic it names the owner, which may be in another repository, what may not change without asking, and who wins if two places disagree.
- [ ] Another document (direction, identity, facts, decisions) is created only when the person has something to put in it. A document that exists is pointed to, never written again.
- [ ] It asks at most five questions, and any of them can be left empty. What has no answer is not invented.
- [ ] No document for "work in progress": it is the first one to become false. The map says where the work is followed.
- [ ] The person is told, before they accept, which part a program checks and which part is only advice.
- [ ] A second real project that is not software uses it for two weeks: planning a construction work. Each time that the agent used something old, or asked for something already written, is noted with its date.

### 3. What a program can check

- [ ] `preflightrig check` already says when the map cites a file of this folder that does not exist. Nothing new is needed for that.
- [ ] A declared copy says its origin. If the origin can be read, both are compared; if not, the answer is "not checked".
- [ ] A file declared as fixed, such as a logo, is a problem when it changes in the same project.
- [ ] No rule tries to judge meaning, style or taste.

### 4. Layers

- [ ] The kit for Next.js is this base plus its own part, with one command. What today is in the Next.js kit and has nothing to do with it moves to the base: the check before finishing, the deny rules for secrets, asking before a push, the reviewer and the template for specs.
- [ ] In a project that already has the Next.js kit, every guard it had gives the same answer in the cases of its trial, and there is one map.

## What it will not do

- **It would not have stopped the test tube with certainty.** It was a new drawing, not a changed file. The written rule makes it less likely; a reviewer or a person sees it. We say so.
- It does not carry the memory of a conversation. What matters has to be written in its place, by somebody.

## Out of scope

- A server, an account, or synchronisation between folders.
- Reading the private memory of any assistant.
- Templates for each trade. First we see what two different works have in common.
- The kits for Astro and other frameworks, which come after.

## Decisions

- **Next.js is published first; this does not delay it** — proposed by an agent, 2026-12-25. Pending.
- **Our own brand is the first case, and construction work the second** — proposed by an agent, 2026-12-25. Pending.
- **Start by hand, and let the trial decide if there is a kit** — proposed by an agent, 2026-12-25: a kit written before solving one case would be a set of empty templates. Pending.
- **The brand guide of the website stays as the owner of the identity.** One other place already points to it; the brand page of `preflightrig` does not, and would — proposed by an agent, 2026-12-25. Pending.
- **One map and not five documents** — proposed by an agent after an independent review, 2026-12-25: each document that nobody needs is one more to become false. Pending.
