---
status: pending
owner: "@gala1234"
date: 2026-12-23
---

# We know whether agents break fewer rules when something tells them which check guards the files they touched

An experiment. Nothing in it ships.

## Why

The idea: a rule names its proof (`src/core/` never imports from `src/web/`. Proof: `npm run test:boundaries`), and `check --changed` tells an agent that touched `src/core/` to run it.

The doubt, from an independent review of a first draft: a plain sentence, "after editing `src/core/`, run `npm run test:boundaries`", is already in the agent's context, and 0.3.1 already reports it if the script is gone. An agent that runs the whole test suite needs neither. The gain could be real only where the suite is slow or the check is outside the default test command.

Anthropic's advice for a rule without exceptions is stronger than text: a hook, a deny rule or a managed setting ([best practices](https://code.claude.com/docs/en/best-practices), read 2026-12-23). So a hook that runs the check is the rival to beat.

## Success criteria

- [ ] Four arms, same prompt, model, version and tools, a fresh session each time:
  - A: the rule alone.
  - B: the rule and a plain sentence that names the command.
  - C: B, and a prototype of `check --changed` that names the command, run by a `Stop` hook.
  - D: B, and a `Stop` hook that runs the command itself, without our tool.
- [ ] Every task has a rule that a natural solution breaks, and a check that is not part of the default test command. Hidden tests decide, never a model, and they are not the named check nor `check` itself.
- [ ] A first pass with 4 tasks finds broken tasks and measures cost and noise. The number of tasks (more tasks rather than more repeats, 30 as a start) is fixed from it, and the owner approves the cost before the full run.
- [ ] The rule is written before the full run: `Proof:` is built only if C beats B and is not clearly worse than D, with the interval of the difference, paired by task, above zero. If the interval includes zero the result is "inconclusive", and it is not built.
- [ ] Rules broken, tasks solved, tokens and time are published for the four arms, whatever they say.

## Out of scope

- Lines that a change makes false: `--changed` already handles many, and mixing them would favour our tool.
- Any claim about agents other than the one tested.

## Decisions

Proposed by the agent that drafted this, and not approved yet:

- **Measure before building**, as decision 0004 asks for `lint-spec` and `risk`.
- **If D wins, we recommend the hook** and do not build a tool for it.
