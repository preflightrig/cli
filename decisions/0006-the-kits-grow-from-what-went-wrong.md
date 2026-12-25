# 0006 — The kits grow from what went wrong, first of all to us

- **Date:** 2026-12-25
- **Status:** accepted
- **Decided by:** @gala1234: "What we must do is to improve the kits with our own experience. With our own mistakes, because other people will find the same ones, and probably new ones too." The way to do it, below, was proposed by an agent.

## Decision

A kit changes when something went wrong in real work, ours or of others, and not because a practice sounds good. Each failure travels the same way:

1. **Write what happened**, with its cause and not only its symptom.
2. **Reproduce it** as a case that fails.
3. **Put the defence as high as it can go** in this list, and say where it stays:
   1. It cannot happen: there is one place, or a program does it.
   2. A program stops it, without being asked.
   3. A reviewer who did not do the work looks for it.
   4. A written rule asks for it.
   5. Only a person can see it.
4. **See the case pass**, and all the old ones too.
5. **Take out what does not earn its place**: a guard that stops right work, or a rule that nobody needs.

A defence that somebody has to remember to run is a written rule, even if it is a program.

The list, with its cause and its state, is in [docs/failures.md](../docs/failures.md), which changes; this file does not.

## Why

- It is what Anthropic recommends for evaluations of agents: begin with 20 to 50 simple tasks taken from real failures ([guide](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)). And to add complexity only when it demonstrably improves the result ([guide](https://www.anthropic.com/engineering/building-effective-agents)).
- What an agent reads is a finite resource ([guide](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)). A program that stops a mistake takes no room in the instructions; a rule does, in every session.

## Alternatives

- **Start from a list of good practices.** It is how the first version of the kit began, and half of its rules only bothered.
- **Wait for the failures of many people.** They would say how often each one happens, but there are no users yet.

## Consequences

- Spec 0011 is the first one that follows this from the start.
- Our failures are few and all from the same people. They say what can happen, not how often. Cases from others weigh more, and `CONTRIBUTING.md` in `preflightrig/create` asks for them.
