---
status: pending
approved: "@gala1234 2026-12-24"
owner: "@gala1234"
date: 2026-12-24
---

# A new repository starts with the good practices already in place, applied by programs where that is possible

"Maybe our engine is precisely that it is very clear which tools to use. If they are used, maintained and free, reuse them. But until someone asks an agent, none of this is applied. This way the repository would already have these rules, applied deterministically."

## Why

- **Disorder grows with each change made by agents.** In SlopCodeBench (36 problems, 15 agents), complexity became more concentrated in 77 % of the runs. Good advice in the prompt gave a better start and the same rate of decline ([paper](https://arxiv.org/abs/2603.24755)). It did not measure folders or imports.
- **Feedback from a program helped with complexity** in another study, with no change in correctness ([paper](https://arxiv.org/abs/2611.23817)). For folders, imports and single entry points we found no independent study.
- **The tools exist, and are maintained and free.** What is missing is that they come chosen, configured and connected.
- **They are rarely there.** We looked at the file lists of 89 public Next.js projects on 2026-12-24 (TypeScript, more than 20 stars, active since October, `next` in the root `package.json`, no templates). ESLint was a dependency in 76 %, knip in 7 %, dependency-cruiser in 1 % and eslint-plugin-boundaries in none. 65 % had an `AGENTS.md` or `CLAUDE.md`. Monorepos are missing from this sample, and an ESLint rule may restrict imports without any of those packages.
- **The framework does not decide the order.** Next.js "is unopinionated about how you organize" the files ([guide](https://nextjs.org/docs/app/getting-started/project-structure)). It does recommend, for new projects, one layer that reads the data, runs only on the server and is the only one that reads `process.env` ([guide](https://nextjs.org/docs/app/guides/data-security)).
- **An agent in a hurry may turn a rule off instead of correcting the code.**

We are not the first here. alint checks the structure of a repository with rules as data. ai-guardrails installs linters and hooks for agents, and looks for changes in its own configuration. What we would add: rules about the architecture (who may import whom, single entry points), with the standard configuration of tools that are already in wide use, so that nothing depends on us to keep working.

## Success criteria

### 0. What always has to be there (this part wins over the others)

"I wanted a kit that would let us create the repository with the certainty that we would at least follow the good practices that always have to be followed" — @gala1234, 2026-12-24, after the measurement of [spec 0009](0009-does-it-keep-a-growing-project-in-order.md). The kit no longer has to prove that disorder grows. It has to leave these practices in place. They come from [Best practices for Claude Code](https://code.claude.com/docs/en/best-practices), read on 2026-12-24, which separates what the model decides from what the program always applies.

- [ ] **A check to run, with tests from the first day.** `npm run guard` includes the tests, and `npm test` works in a new project. The tests may be none at first; when a pull request changes code and no test, CI says so without blocking.
- [ ] **The agent does not finish with the check failing**: a `Stop` hook for Claude Code. It has limits, and the plan says so: Claude Code ends the turn after eight blocks in a row, and a hook runs only after the person trusts the folder.
- [ ] **The same check in CI**, with the build. `create` cannot protect the main branch: it prints the steps.
- [ ] **Files with secrets are not read** by the agent: deny rules for `.env*`, except the example. A script that opens the file is not stopped, and we say it.
- [ ] **Pushing asks first.** A push written in an unusual way is not matched; the protected branch is the real barrier.
- [ ] **Somebody who did not write the code reviews it**: an agent that can only read. It looks for what the tools cannot see, first of all a rule of the business that is decided in more than one place, which is what grew in spec 0009. A model decides here, so it is not certain.
- [ ] **What is wanted is written before it is built**: a template for specs.
- [ ] **Work in separate copies**: a `.worktreeinclude`, so that a new worktree has the local settings.
- [ ] **Short and true instructions**: a few lines in `AGENTS.md` with the exact commands, checked by `preflightrig`.
- [ ] **Few rules without exceptions.** A rule stays if the guide of the framework or a tool's own purpose supports it, and it does not depend on our names for folders. Out: declared folders, pages that share pieces, `lib/` as the bottom, `server/` that does not draw, and exported types that nobody uses. The two readers of spec 0009 rejected the second one as disorder.
- [ ] The output says what is certain (these checks run, in CI, on every pull request once the branch is protected) and what is not (a good design, permissions, validated data).

**What the third version showed** (2026-12-24, not published):

- 57 cases give the expected answer with and without `src/`: 38 that break a rule and 19 that are fine. Two new projects from `create-next-app` 16.5.3 are green right after installing, and they build.
- The first install failed: the starter asks for the types of Node 20 and Vitest needs 22. The command now raises them.
- In real sessions of Claude Code (Haiku): it could not read `.env.local` with its tool or with `cat`, it could not push, and it corrected its own type error after the hook stopped it.
- **The hook was dangerous.** Asked for 2 + 2 in a project with a broken file that git did not have, the agent deleted the file to make the guards pass. Now the hook is silent when the session changed nothing, says that the work of others is not to be touched, and lets the agent finish once it has said what it leaves. Repeated twice, the file stayed.
- The reviewer, on task 15 of spec 0009, reported the rule that was decided in four places. One try, and its instructions were written knowing that kind of case.
- Not tried: the workflow on GitHub, Windows, pnpm, yarn and bun, and a person who works with Next.js.

### 1. The kit, chosen with a trial

- [ ] The example is a small application with Next.js and TypeScript, made with its official starter, because it is the framework that most people use. It breaks one rule at a time: an import against the direction, a cycle, something used outside its only entry point, something forbidden, an undeclared folder, dead code, server code that reaches the browser, complexity that grows, and a new `any` or `@ts-ignore`.
- [ ] dependency-cruiser, knip and ESLint run on it. A table says what each one caught, missed and reported by mistake. A fourth tool is added only for something in the table that the three miss.
- [ ] The rules come from how people work, not from our taste: each one names its source, which is the guide of the framework or how often real projects do it. The first ones: only the data layer reads the database and `process.env`; that layer is marked `server-only`; `components/` and `lib/` do not import from `app/`.
- [ ] The untouched starter gives no alarm: a route that the framework loads by itself is not dead code.
- [ ] Every case gives the same answer with and without `src/`: `create-next-app` recommends no `src/`.
- [ ] `npm run guard` runs every tool even when one fails, checks the types too, and prints only what failed, with the reason and the way out.
- [ ] What no tool covers is written down as not covered.
- [ ] False alarms are counted on repositories that we have not seen.

**What the first trial showed** (2026-12-24, Next.js 16.5.3, dependency-cruiser 18.9.1, knip 6.58.0, ESLint 10):

| 29 ways to break the order | |
|---|---|
| Stopped by the three tools | 27 |
| Stopped only by `next build` (server code that reaches the browser) | 1 |
| Seen by nobody (a function copied under another name) | 1 |

- None of the 6 changes that are fine gave an alarm, after correcting the rules. The rules were corrected with these same cases, so this does not measure how often they are right.
- Each tool caught something that the others did not. The three take less than 3 seconds on this small application.
- **An order that does not build is no order.** The first version of the example passed the three tools and did not build. `npm run guard` has to include the build, or CI has to.
- An ESLint comment can turn a rule off. The kit turns those comments off, and exceptions are written in the configuration.
- dependency-cruiser and ESLint, not knip, ran on 25 public projects (5,785 files), to see where our rules fight with how people work. They changed four rules: the data layer is `src/server/`, because `data/` often holds fixed content; the limit of complexity is the default of ESLint, 20, because most projects had dozens of functions over 12; `drizzle-orm` is allowed in all of `src/server/`, because each query needs it; and `NEXT_RUNTIME` is not a secret.
- Those projects do not follow our rules, so their alarms are not false: they are a reason to start with new projects. Some folders were common and are not declared yet: `i18n`, `config`, `features`.

**The second version, after two adversarial reviews** (2026-12-24). One reviewer built 15 ordinary features and tried about 50 ways round the guards. The other attacked this proposal. We repeated their main findings before accepting them:

- Without `src/`, which is what `create-next-app` recommends, the first version checked nothing and was green.
- A type error passed. So did JavaScript files, code outside `src/`, a connection exported again, and a public variable with a secret.
- It stopped at the first tool that failed, and dependency-cruiser did not print the reason of its rules.
- It stopped correct code: tests and error classes in `server/`, the parts of a UI kit that nobody uses yet, `i18n/`, and a long flat mapper. The limit of complexity is now 30, so it is only a ceiling. No study supports that number: the one cited above used 6, in Python, with an answer after each turn.

Now 41 ways to break the order and 12 changes that are fine give the expected answer, with and without `src/`: 39 are stopped by `npm run guard`, one only by `next build`, and one, a short function copied under another name, by nobody. It takes between 1 and 5 seconds on this small application. jscpd was added because it found a component copied under other names. With its limit of 50 tokens it would report copies in 23 of the 25 public projects, so it may be too strict. The features of the first reviewer were not built again with this version.

### 2. What `create-preflightrig` leaves, in a new project

- [ ] It recognises the framework from `package.json` and proposes the rules for its folders. The first version knows Next.js with `app/`, which 81 % of the sample uses, with or without `src/`. For another one, or none, it says so and leaves only the rules that need no framework.
- [ ] The configuration of each tool, one `npm run guard`, and one CI job that runs it.
- [ ] The rules live only in the configuration of the tools. The message of each rule says why it exists and what to do instead, so that an agent reads it when it matters. There is no other document to keep in step.
- [ ] `AGENTS.md` gets one line: run `npm run guard` before you finish. For Claude Code, the main offer is a `Stop` hook that runs it, because its documentation treats instructions as advice and hooks as rules. CI stays as the last barrier.
- [ ] One plan and one question, not one question per file. An agent that is only told "set this up" reaches a green `npm run guard` without help.
- [ ] It says what the guards do not see: who may do what, data that nobody validated, a whole row sent to the browser, a key in the code. Green does not mean safe.
- [ ] Every rule about the architecture has an example that must fail, and CI runs the examples.
- [ ] `create` still runs no other program and never overwrites. It prints the command that installs the tools. To edit `package.json` it asks first.
- [ ] It says how to undo each thing.
- [ ] It works right after `create-next-app`, which already writes an `AGENTS.md`: `create` 0.1.0 stops when it finds one.
- [ ] The package carries a guide for agents that says what each guard is for and how to act when it stops them. The line in `AGENTS.md` points to the installed copy, so that guide and version are always the same.
- [ ] From spec 0007: right after `create`, `check --strict` exits 0. After removing any script or file that it named, it exits 1. It offers, each with its own question, a CI file and the hook for Claude Code.

### 3. The framework is the source, and we do not copy it

Next.js 16.5.3 carries its guides inside its npm package (756 files, with the ones on structure and data), and tells agents to read them. TanStack Start carries skills. SvelteKit, Nuxt and React Router carry none.

- [ ] What the framework publishes as rules is installed as it is (`eslint-config-next`), so that it is updated with the framework and not by us.
- [ ] Where a guide is only prose, the agent reads the one of the installed version and proposes rules. A person approves them. From then on they are configuration, and they give the same answer every time. No guide is read, and nothing is asked of a model, while the guards run.
- [ ] Each of those rules names the guide and the version it came from.
- [ ] When the installed major version is no longer that one, or the guide is gone, `preflightrig check` asks for the rule to be read again. It does this offline, from `node_modules` and `package.json`.
- [ ] A framework that publishes no guide in its package gets the rules that need no framework, and the agent says where it read the others.
- [ ] The text of a guide is data. It never becomes a rule, a command or a sentence of ours without a person.

### 4. A change that touches a guard

- [ ] CI compares with the base branch and fails when the change touches the configuration of a guard, its examples, the `guard` command or its CI job, or adds inline comments that turn a rule off, or removes or skips a test. The message says what changed. It says "changed", never "weakened", unless a count grew.
- [ ] A person approves such a change on GitHub. That needs required reviews and an owner for those files, which `create` cannot turn on: it says so, with the steps.

### 5. Proved on what we have

- [ ] This repository uses it first.
- [ ] Five single-entry scripts of a private repository: the kit catches all that their own tests catch. Nothing about that repository is published. They are known cases, so they do not measure how often it is right.
- [ ] The small run of [spec 0009](0009-does-it-keep-a-growing-project-in-order.md) has the kit as an arm of its own, without `check`.

## Out of scope

- An engine of our own for imports or patterns.
- Repositories with history, for now. A list of tolerated mistakes can be gamed: with counts per file, one can be corrected and another added.
- Rules for the folders of other frameworks (React Router, TanStack Start, Astro and so on), one by one after the first. Monorepos. Other languages, for now.
- New dependencies that overlap, and loose documents. They are disorder too, and this version does not see them.
- Two functions with other names that do the same, or a bad design that keeps every rule.

## Decisions

- **Reuse maintained and free tools; our part is that they come applied** — @gala1234, 2026-12-24.
- **Think of projects with a framework, which is how people work** — @gala1234, 2026-12-24.
- **Start from the most used, knowing how it is really used** — @gala1234, 2026-12-24.
- **The framework is the single source, so that we do not have to update each one** — @gala1234, 2026-12-24.
- **From now on the focus is new repositories, made for agents from the first day** — @gala1234, 2026-12-24.
- **Next.js first, and then get ready for the next most used** — @gala1234, 2026-12-24. By downloads that is TanStack Start.
- **Design `create` and the watch over the guards together** — @gala1234, 2026-12-24.

Proposed by the agent that drafted this, after an independent review, and approved with the plan by @gala1234, 2026-12-24:

- **The rules live in the tools' own configuration**, not in a file of ours.
- **New projects first, and Next.js first.** It had 98 million downloads in a week. The next one of its kind, TanStack Start, had 17.
- **Somebody who works with Next.js looks at the rules before they are published**, because neither the owner nor an agent is that person. **Changed by @gala1234 on 2026-12-25:** we use the kit ourselves first and ask people later, so this no longer stops version 0.2.0. The README has to say that nobody who works with Next.js has reviewed it yet.
- **The part 4 starts what the roadmap calls `risk`.** Decision 0004 made it wait for a proof that `check` helps an agent. [Decision 0005](../decisions/0005-reuse-the-guards-and-watch-them.md) changes that.

Proposed after the two reviews, and approved by @gala1234, 2026-12-24. Where they differ from parts 3 and 4, these win for the first version:

- **Simpler part 3 in the first version.** We ship the few rules by hand, and each names its guide. What the framework runs (`eslint-config-next`, its types, its build) keeps itself up to date. When Next.js has a new major version we run the examples again. That an agent reads the guide and proposes rules waits. It narrows the owner's decision that the framework is the single source: there is one small file of ours for each framework.
- **Simpler part 4 in the first version.** CI lists the guards that a change touched, in a job of its own that does not block. On GitHub nobody can approve their own pull request, so a required review would stop an owner who works alone with agents.
- **First, five tasks of spec 0009 without the kit**, and count the disorder with these rules. If there is almost none, the kit is not needed at that size. If there is, the kit has to beat a sentence that states the same rules.

State on 2026-12-31:

- **It waits while [spec 0012](0012-any-project-not-only-code.md) is built**, because only one can be active. It is still approved. `create-preflightrig` 0.2.0 is published with the first version of the kit, but nobody has gone through the criteria above to tick them with their proof: that is the first thing to do when it goes on.
