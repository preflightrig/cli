---
status: review
owner: "@gala1234"
date: 2026-12-23
approved: "@gala1234 2026-12-23"
---

# A small route for changes in this repository

@gala1234 asked for the system the project started from: specs an agent drafts and a script checks, a process with clear steps, and checks that decide. This is its smallest form, used here first. See "The route" in `ROADMAP.md`.

## Why

- Specs here are written by hand, each in its own way. Nothing checks that one is complete or approved before code is written.
- A new agent session cannot tell which spec is being built, or which part comes next, without reading everything.
- "Failing test first" is a rule in `AGENTS.md` that nothing enforces.

## Success criteria

### 1. Specs a script can check

- [x] `specs/TEMPLATE.md` is the starting point for every spec. Proof: `specs/TEMPLATE.md`
- [x] `npm run route -- check` fails, naming the file and the reason, when a numbered spec lacks a valid status, owner, date, or any of the four sections; has no criteria; or still has placeholder text. Proof: `test/route.test.js`
- [x] A ticked criterion must name its proof: a file that exists in the repository, or a person and a date. Proof: `test/route.test.js`
- [x] Specs 0001 to 0003 came before the route: only their status is checked. Proof: `test/route.test.js`

### 2. Four states

- [x] The state is the `status` line of the spec: `pending`, `active`, `review` or `done`. `superseded by NNNN` is also valid. Proof: `test/route.test.js`
- [x] `active` and later need an `approved` line with a person and a date. `review` and `done` need every criterion ticked. Proof: `test/route.test.js`
- [x] At most one spec is `active`. Proof: `test/route.test.js`
- [x] `npm run route` prints the active spec, the first part with open criteria, those criteria, and what to do in that state. Proof: `test/route.test.js`
- [x] `docs/route.md` says, for each state, what the agent does, when the step ends, and when to stop for a person. One page. Proof: `docs/route.md`

### 3. A gate on the result

- [x] `npm run route -- gate <base>` applies when a change touches `src/` or `bin/`. A commit must name an approved spec with a `Spec: NNNN` line. Proof: `test/route.test.js`
- [x] At least one changed test must fail on the old code, and all must pass on the new code. Deleted tests are named. The gate runs both; it does not trust the order of commits or what the author says. Proof: `test/route.test.js`
- [x] An exception needs a `No-spec:` or `No-test:` line with a reason in a commit. The gate prints it, so the person who merges sees it. Proof: `test/route.test.js`
- [x] CI runs `check` on every change and `gate` on every pull request. Proof: `.github/workflows/ci.yml`
- [x] Nothing of this ships in the npm package. Proof: `test/route.test.js`

### 4. A place for each change

- [x] `npm run route -- start <name>` creates a branch with that name and its own worktree in `.worktrees/<name>`, from the latest `origin/main` this computer knows, and prints where to go. It refuses a name that is taken or that could leave that folder. Proof: `test/route.test.js`
- [x] `npm run route` warns when it runs on `main` or with no branch, and says how to start. Proof: `test/route.test.js`
- [x] `npm run route -- tidy` lists the worktrees whose branch is already in `origin/main` and have nothing uncommitted, with the command to remove each. It removes nothing. Proof: `test/route.test.js`
- [x] `.worktrees/` is ignored by git and by the linter. Proof: `.gitignore`

## Out of scope

- Publishing the route for other repositories. First it has to work here.
- Merging without a person, risk levels, and separate agents that review.
- Seeing that a test was weakened or skipped, or that it fails on the old code only because of an import. That takes a reviewer.
- Judging whether a spec is good. The script sees that a reason is written, not that it is right.
- Proving who approved. An agent can write the `approved` line; the pull request, which only @gala1234 merges, is the real approval.

## Decisions

- **The smallest version, in this repository first** — @gala1234, 2026-12-23.
- **Agents always work on a branch, in their own worktree** — @gala1234, 2026-12-23: not in any folder, and leaving things clean and tidy.

Proposed by the agent that drafted this spec, for review in the pull request:

- **The state is a line, not a folder.** Moving files breaks links between specs and decisions, and two branches moving the same file conflict.
- **`tidy` only lists.** Removing a worktree can lose work, so a person or the agent that owns it runs the command.
- **One active spec.** Work in progress is what an agent loses track of first.
- **The gate checks the result, not the commit order.** Order is easy to rewrite and says little; a test that fails on the old code shows that it tests something.
