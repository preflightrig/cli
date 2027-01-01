---
status: active
owner: "@gala1234"
date: 2027-01-01
approved: "@gala1234 2027-01-01"
---

# A new Astro project starts with the same good practices as a Next.js one, and with guards for what goes wrong in Astro

"Let's do Next well first, and then we go for Astro" — @gala1234, 2026-12-25. "One kit for each framework."

## Why

`npm create preflightrig` in a new Astro project finds no kit today. It leaves a short `AGENTS.md`, or nothing at all, because the official starter of Astro already writes one.

**The Next.js kit cannot be copied.** We looked at 264 public projects with Astro (2027-01-01: active, found by language and topic on GitHub, 30 of them templates):

| | Projects |
|---|---|
| Open a database | 5 % |
| Have `src/server/` | 0 % |
| Run on a server (an adapter) | 17 % |
| Use React or another UI framework | 27 % |
| Use content collections | 61 % |
| Have a script with `astro check`, the only one that looks at types | 49 % |
| Have a test script | 29 % |
| Use ESLint | 13 % |
| Have instructions for agents | 35 % |

Most are sites with content. The main rules of the Next.js kit, about the database and the server, would guard something that is not there.

**And the tools do not read the same.** dependency-cruiser, which says in Next.js who may import whom, does not read `.astro` files. ESLint does, with the plugin that the guide of Astro names.

**What each tool saw** when we broke the official blog starter (Astro 7.5.8) in 18 ways, one at a time:

| Broken | Seen by |
|---|---|
| A wrong type; a component without a prop that it needs | `astro check`. **`astro build` passes** |
| A content file without a field that it needs | `astro check` and `astro build` |
| A link to a page that is not there; an image that is not there | only a link checker on the built site (linkinator) |
| An image without `alt` | ESLint, with the accessibility rules |
| A component that imports from `pages/` | ESLint |
| `set:html`; `@ts-ignore` and `any` | ESLint |
| A component or a function that nobody uses | knip, also in `.astro` |
| A component copied under another name | jscpd, told to read `.astro` |
| Two components that import each other | knip, if it is told to look (`--include cycles`) |
| Two pages with the same address | nobody fails. `astro build` prints a warning |
| `client:load` on an Astro component, which does nothing | nobody |
| A secret read in a browser script | nobody. It arrives empty, so the page is broken, and nothing leaks |
| **A secret written into the HTML of a page** | **none of these tools, and it is published**. A test build sees it: see part 2 |
| A secret with a `PUBLIC_` name | nobody. The Next.js kit has a rule for this |

- The whole round takes about 10 seconds on this starter, with the build. So here the build can be inside the guard.
- **Versions have to be chosen together.** With the newest TypeScript, 7, `astro check` does not work and its package does not install. The usual plugin for accessibility does not install with the ESLint that the Astro plugin needs. We repeated both.
- **A checker that looks at nothing says that all is well.** Called in a wrong way, the link checker ended with "scanned 0 links" and success. The guard has to fail when nothing was looked at.
- jscpd with the limit of the Next.js kit already reports two copies in the official starter.

## Success criteria

### 1. Types and the build, with versions that work together

- [ ] `npm run guard` runs `astro check`, the tests, `preflightrig check` and the build. It prints only what failed, why, and what to do.
- [ ] The command that installs the tools names exact versions, tried together, with TypeScript 6. When Astro leaves `astro check` for what comes next, which it has announced, the kit follows.
- [ ] Two pages with the same address fail. Astro only warns, with two different texts, one of them for dynamic routes.

### 2. What is published

- [ ] **Links and images inside the site** that are not there fail, also on a page that nobody links to. The network is never used: links to other websites are not looked at.
- [ ] If the checker looked at no link, the guard fails.
- [ ] `base`, `trailingSlash` and `build.format` have their own cases. An independent reviewer got 39 false alarms out of 56 links with only `base` in the configuration.
- [ ] In a site with pages made on request, links are "not checked", and so are the secrets in those pages, and the guard says so. It is never silent.
- [ ] **A secret in the published site fails.** The guard builds with an invented value in the place of each variable that the code reads and that is not `PUBLIC_`, and then looks for that value in the result. `.env` is not read, and the message names the variable and the page. We tried it: it found a secret that had passed through a constant.
- [ ] That test build can break a site that needs the real key to fetch its content. Then the guard says that this was not checked, and why. It does not fail, and it does not pass in silence.

### 3. The code

- [ ] knip finds what nobody uses, and cycles. jscpd finds copies, with a limit that leaves the two official starters without alarms.
- [ ] ESLint has few rules, each with its source: shared code does not import from `src/pages/`, and another folder called `pages` is not stopped; `any` and `@ts-ignore` do not pass; an image has `alt`; a `PUBLIC_` name does not look like a secret.
- [ ] A snippet pasted from another service (`is:inline`) and the reference to the types of Astro in `src/env.d.ts` are not stopped.
- [ ] Each rule has a case that must fail and a near one that must pass, and GitHub runs them all.

### 4. What it leaves in a new project

- [ ] It works right after `npm create astro@latest`, with the minimal and the blog starters, with npm and pnpm: the guard is green without touching anything.
- [ ] It adds to the `AGENTS.md` of the starter and keeps every line. It leaves what does not depend on the framework as in the Next.js kit: the hooks and permissions of Claude Code, the reviewer, the template for specs, the workflow and the two lines about decisions.
- [ ] Those parts are written once for both kits. That change goes first, alone, and every case of the Next.js trial gives the same answer before and after.
- [ ] If the project has its own ESLint or tests, those stay.
- [ ] It prints, and does not install, the address of the documentation server that Astro offers to agents. It is a service on the network, and that is the choice of the person.
- [ ] As in Next.js: one plan, one question, nothing overwritten, nothing run.

### 5. Proved outside the starter

- [ ] On 20 projects of the sample, before any rule is added to this list, a reader marks each alarm as right or wrong. A rule that is wrong more often than right is taken out. Only totals are published.
- [ ] On a copy of a real website of the owner, which already has checks of its own: what the kit finds and they do not, and the other way round, is written down. Nothing in that website changes without the owner.
- [ ] One ordinary task (a new page with content) done by an agent ends with the guard green and without a guard changed.
- [ ] A person who works with Astro reviews the rules, or the README says that nobody has.

### What the trial outside the starter showed (2027-01-01)

- **Public projects.** 44 different ones, built with no network and no access to the files of the computer. 39 were looked at; the others did not install, or already had a file with the name of one of ours. Ten kinds of false alarm of the kit came out, and each one has a case now: fonts that a style sheet imports, icons asked for by name, links inside an example of code, a test of a page, a comment that turns off an unknown rule, functions of the host, modules that an integration makes, speculation rules, the type of what a page answers, and programs of `public/`.
- **It also found real ones**: images and icons that are not there, and a link to `24.PNG` when the file is `24.png`, which works on a Mac and not on many servers.
- **What this does not show.** We read the alarms that looked doubtful, and not every one: there is no count of right and wrong for each rule, so that criterion is not met. Several sites ask the network for something when they are built, and there links and secrets were not checked.
- **Still wrong:** an address that only a server program answers is called broken, and a private variable that is published on purpose needs another name.
- **A real website of the owner**, in a copy: one alarm, right and small. Of eight things broken on purpose, the kit saw eight. The checks that the website runs on the computer saw four, and a fifth, the copied component, only because nobody used it. Those checks also look at things that the kit does not: the colours, accessibility in a browser, and speed.
- **An ordinary task.** An agent that did not know the kit added a page with content to the blog starter. It ended with the guard green and no guard changed. It is one task, so it does not show that the kit helps.

## What it will not do

- Say that a page looks right, is fast, or is accessible. Of accessibility it sees only what can be read in the code.
- See links with the full address of the site, the image for social networks, the address of a form, or a place inside a page (`#part`).
- Stop an integration that sends something out when the site is built: the guard builds the site too, so it runs again.
- See a secret that is changed before it is published (encoded, or cut), or one that is written by hand in the code.
- See who may do what, or data that nobody validates, in the sites that run on a server.

## Out of scope

- Left out of the rules, with the reason: folders with fixed names, because Astro only reserves `src/pages/`; a database; `set:html`, which is the normal way to show trusted HTML and structured data, so the reviewer looks at it; the whole set of accessibility rules, which also stopped a silent decorative video; and the rule about numbers with dots, which belongs to applications that ask for data.
- Old ways of writing Astro (`Astro.glob`, `ViewTransitions`): `astro check` or the build already stop them.
- Starlight and other themes. Projects with history. Monorepos: 18 % of the sample has Astro in a subfolder.
- React, Svelte or Vue inside Astro: their files are checked with the same tools, without rules of their own.
- Browser tests (Playwright) and Lighthouse. They are useful, and they are slow and need a browser.
- Formatting.
- The kit for TanStack Start or any other framework.

## Decisions

- **Astro after Next.js, one kit for each framework** — @gala1234, 2026-12-25.
- **Rules from what goes wrong in Astro, and not a copy of the ones of Next.js** — proposed by an agent, 2027-01-01. Approved with the spec, @gala1234 2027-01-01.
- **The build goes inside the guard here, and stays apart in Next.js** — proposed by an agent, 2027-01-01: links can only be checked on the built site, and it takes two or three seconds on the starter. Approved with the spec, @gala1234 2027-01-01.
- **A test build with invented values finds the secrets** — proposed by an independent reviewer and repeated by us, 2027-01-01. The first draft said that nobody saw them. Approved with the spec, @gala1234 2027-01-01.
- **The links are checked by a small program of the kit, and not by linkinator** — by an agent, 2027-01-01, while building it. linkinator gives false alarms as soon as the site has a `base` or makes its pages as files, because it does not know the configuration. Astro itself tells our program where the pages are and how they are made. It is offline, and one package less.
- **The test build happens in a copy outside the project** — found by an independent reviewer, repeated and corrected by us, 2027-01-01. The first version shared the cache of Astro with the real build: an invented value could be published by the next real build, and the next run of the guard did not see the secret. Some hosts also wrote in the project.
- **Smaller than the first draft** — proposed by the same reviewer, 2027-01-01: links only for static sites, and fewer rules. Approved with the spec, @gala1234 2027-01-01.
