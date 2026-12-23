---
status: draft
owner: "@gala1234"
date: 2026-12-23
version: 0.3.0
---

# `preflightrig check` 0.3: an agent can act on the result in one run

[Decision 0003](../decisions/0003-agents-are-the-primary-user.md) makes agents the primary user. This spec applies it to the one tool that exists and sets the result format the next ones will share.

What the checks look for does not change: a repository gets the same statuses and exit code as in 0.2.

## Success criteria

### Result format

- [ ] `--json` adds `schemaVersion: 1` at the top. It is separate from the package version. Adding a field keeps the number; removing, renaming or changing the meaning of one raises it.
- [ ] Every check has `findings[]`. Each finding has `code`, `file`, `line` and `value`, with `null` where one does not apply. `file` is relative to the analysed folder and uses `/` on every system.
- [ ] Every check that is not `verified` has at least one finding.
- [ ] `code` comes from a fixed, documented list and does not change within a schema version:

| Code | Check | `value` |
|---|---|---|
| `instructions-missing` | agent-instructions | `null` |
| `instructions-empty` | agent-instructions | the file |
| `file-unreadable` | any | the file |
| `path-not-found` | references | the cited path |
| `specs-missing` | specs | `null` |
| `specs-empty` | specs | the declared or conventional folder |
| `specs-undeclared` | specs | the folder found |
| `test-command-missing` | tests | `null` |
| `test-script-not-found` | tests | the script name |
| `test-script-placeholder` | tests | `null` |
| `tests-undeclared` | tests | the scripts or files found |
| `lint-command-missing` | linter | `null` |
| `lint-script-not-found` | linter | the script name |
| `lint-undeclared` | linter | the config found |

- [ ] `findings` lists every problem up to 200 per check. Past that, the check has `truncated: true` and `findingsTotal`. The text output still shows five.
- [ ] The 0.2 fields (`version`, `root`, `passed`, `total`, `summary` and, per check, `id`, `title`, `status`, `ok`, `found`, `evidence`, `hint`) keep their names, types and meaning. Only the wording of `hint` changes, as described below.
- [ ] With `--json`, usage and internal errors also print one JSON object on stdout: `schemaVersion`, `error.code` (`unknown-command`, `unknown-option`, `not-a-directory`, `unreadable-directory`, `too-many-directories`, `internal`) and `error.message`. Exit codes stay 2 and 3.
- [ ] The same repository gives byte-for-byte the same JSON on every run and, apart from `root`, on Linux, macOS and Windows.

### Repository text is data

- [ ] `hint` contains only the tool's own words. It never includes a path, command or script taken from the repository; those are in `findings[].value`.
- [ ] Only `root`, `found`, `evidence`, `findings[].file` and `findings[].value` can carry repository text. The documentation says so and says to treat them as untrusted.
- [ ] In the text output, repository text cannot start a new line, move the cursor, change colours or reorder characters: control characters, line breaks and Unicode direction marks are shown as visible escapes.
- [ ] In the JSON those same characters are escaped as `\uXXXX`, so parsing gives back the original value.
- [ ] Each repository value is cut at 300 characters, with `…` at the end, in both outputs. `findings[].value` cut this way has `valueTruncated: true`.
- [ ] `test/guarantees.test.js` covers this with a hostile repository: script text that imitates a result line, terminal escapes, direction marks, very long values and sentences addressed to an agent.

### An agent knows when to use it

- [ ] `--help` opens with when to run it (before starting work in a repo you do not know; after moving, renaming or deleting files; after editing agent instructions) and when not to (it does not run the tests, or judge the quality of code or specs).
- [ ] `--help` names `--json` as the output for agents and stays under 40 lines.
- [ ] `docs/agents.md` holds everything an agent needs on one page of at most 150 lines: when to use it, the command, the format, what to do for each code, exit codes and limits. The README links to it near the top.
- [ ] `docs/agents.md` tells the agent not to invent folders or scripts to get a green result, and to ask a person when something is truly missing.
- [ ] The README offers one line for a repo's own `AGENTS.md`: "After moving, renaming or deleting files, run `npx preflightrig check` and fix what it reports." The tool never writes or suggests that line in its output.

### A skill, for those who want it

- [ ] `skills/preflightrig/SKILL.md` describes when to use the tool and points to the same instructions. It is not in the npm package, and nothing installs it without the person asking.
- [ ] A test fails when a finding code is in the code but not in `docs/agents.md`, or the other way round.

### Evidence that it helps

- [ ] `evals/` holds small sample repos with known problems, the exact task given to the agent, and a script that scores the resulting files without a model.
- [ ] It compares the same task with and without preflightrig: problems fixed, files or scripts invented, tokens and time. At least two agents and ten runs per case, with model names, versions and dates.
- [ ] A second set measures choice: with the skill available, does the agent use it when the task calls for it, and leave it alone when it does not?
- [ ] Results are published with the raw data, also when they show no improvement. No text claims a benefit the results do not show.
- [ ] The evals are run by hand, never in CI, and only after @gala1234 approves the cost.

The evals do not block the 0.3.0 release. They block any claim that it helps agents.

## Out of scope

- New checks, or changes to what is `verified`, `detected` or `missing`.
- Fixing files. `check` stays read-only; writing belongs to the installer, or to the agent that called.
- An MCP server, a hosted service or an importable library.
- Nested `AGENTS.md` files in monorepos. They matter to agents and come next as a spec of their own.
- Applying the format to `lint-spec` and `risk`, which do not exist yet.

## Decisions

- **Agents first** — @gala1234, 2026-12-23: see [decision 0003](../decisions/0003-agents-are-the-primary-user.md).

Proposed by the agent that drafted this spec. Approving the spec approves them:

- **Add fields, do not replace them.** Anything already reading the 0.2 JSON keeps working, at the cost of saying some things twice.
- **Codes instead of a ready-made patch.** The tool knows what is wrong, not what the author meant: a missing path may need a new path or its line removed. The agent has the context to choose.
- **JSON only when asked.** Detecting an agent from its environment would give the same command two outputs, which breaks "same input, same result".
- **200 findings and 300 characters.** Enough for a real repo in one run, small enough that a hostile one cannot flood the agent's context.
