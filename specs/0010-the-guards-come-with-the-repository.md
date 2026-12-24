---
status: pending
owner: "@gala1234"
date: 2026-12-24
---

# A new repository starts with its guards against disorder in place, and a change that touches a guard waits for a person

"Maybe our engine is precisely that it is very clear which tools to use. If they are used, maintained and free, reuse them. But until someone asks an agent, none of this is applied. This way the repository would already have these rules, applied deterministically."

## Why

- **Disorder grows with each change made by agents.** In SlopCodeBench (36 problems, 15 agents), complexity became more concentrated in 77 % of the runs. Good advice in the prompt gave a better start and the same rate of decline ([paper](https://arxiv.org/abs/2603.24755)). It did not measure folders or imports.
- **Feedback from a program helped with complexity** in another study, with no change in correctness ([paper](https://arxiv.org/abs/2611.23817)). For folders, imports and single entry points we found no independent study.
- **The tools exist, and are maintained and free.** What is missing is that they come chosen, configured and connected.
- **An agent in a hurry may turn a rule off instead of correcting the code.**

We are not the first here. alint checks the structure of a repository with rules as data. ai-guardrails installs linters and hooks for agents, and looks for changes in its own configuration. What we would add: rules about the architecture (who may import whom, single entry points), with the standard configuration of tools that are already in wide use, so that nothing depends on us to keep working.

## Success criteria

### 1. The kit, chosen with a trial

- [ ] The example is a small application with React Router and TypeScript, made with its official starter, because almost nobody starts without a framework. It breaks one rule at a time: an import against the direction, a cycle, something used outside its only entry point, something forbidden, an undeclared folder, dead code, server code that reaches the browser, complexity that grows, and a new `any` or `@ts-ignore`.
- [ ] dependency-cruiser, knip and ESLint run on it. A table says what each one caught, missed and reported by mistake. A fourth tool is added only for something in the table that the three miss.
- [ ] The untouched starter gives no alarm: a route that the framework loads by itself is not dead code.
- [ ] What no tool covers is written down as not covered.
- [ ] False alarms are counted on repositories that we have not seen.

### 2. What `create-preflightrig` leaves, in a new project

- [ ] It recognises the framework from `package.json` and proposes the rules for its folders. The first version knows React Router. For another one, or none, it says so and leaves only the rules that need no framework.
- [ ] The configuration of each tool, one `npm run guard`, and one CI job that runs it.
- [ ] The rules live only in the configuration of the tools. The message of each rule says why it exists and what to do instead, so that an agent reads it when it matters. There is no other document to keep in step.
- [ ] `AGENTS.md` gets one line: run `npm run guard` before you finish.
- [ ] Every rule about the architecture has an example that must fail, and CI runs the examples.
- [ ] `create` still runs no other program and never overwrites. It prints the command that installs the tools. To edit `package.json` it asks first.
- [ ] It says how to undo each thing.

### 3. A change that touches a guard

- [ ] CI compares with the base branch and fails when the change touches the configuration of a guard, its examples, the `guard` command or its CI job, or adds inline comments that turn a rule off, or removes or skips a test. The message says what changed. It says "changed", never "weakened", unless a count grew.
- [ ] A person approves such a change on GitHub. That needs required reviews and an owner for those files, which `create` cannot turn on: it says so, with the steps.

### 4. Proved on what we have

- [ ] This repository uses it first.
- [ ] Five single-entry scripts of a private repository: the kit catches all that their own tests catch. Nothing about that repository is published. They are known cases, so they do not measure how often it is right.
- [ ] The small run of [spec 0009](0009-does-it-keep-a-growing-project-in-order.md) has the kit as an arm of its own, without `check`.

## Out of scope

- An engine of our own for imports or patterns.
- Repositories with history, for now. A list of tolerated mistakes can be gamed: with counts per file, one can be corrected and another added.
- Rules for the folders of other frameworks (Next.js, Astro and so on), one by one after the first. Other languages, for now.
- Copies of code, files too large, new dependencies that overlap, and loose documents. They are disorder too, and this version does not see them.
- Two functions with other names that do the same, or a bad design that keeps every rule.

## Decisions

- **Reuse maintained and free tools; our part is that they come applied** — @gala1234, 2026-12-24.
- **Think of projects with a framework, which is how people work** — @gala1234, 2026-12-24.
- **Design `create` and the watch over the guards together** — @gala1234, 2026-12-24.

Proposed by the agent that drafted this, after an independent review, and not approved yet:

- **The rules live in the tools' own configuration**, not in a file of ours.
- **New projects first, and React Router first**, because the owner knows it well enough to judge the rules.
- **The part 3 starts what the roadmap calls `risk`.** Decision 0004 made it wait for a proof that `check` helps an agent. Approving this needs a new decision that changes that.
