# 0005 — Reuse the guards that exist, and watch them

- **Status**: accepted
- **Date**: 2026-12-24
- **Decided by**: @gala1234

## Context

The owner's problem is a project that starts small, grows with agents, and loses its order. `check` keeps the instructions true, and sees nothing of that. Maintained and free tools already check imports, dead code and complexity. In a sample of 89 public Next.js projects few had them ([spec 0010](../specs/0010-the-guards-come-with-the-repository.md)).

## Decision

1. **We do not write an engine for the order of the code.** `create-preflightrig` proposes tools that exist, with their own standard configuration.
2. **The framework is the source of its own rules.** We do not keep a copy of its good practice.
3. **Rules are fixed when they run.** An agent may propose them from a guide, and a person approves them. No model decides while they run.
4. **A change to a guard waits for a person.** This starts part of what the roadmap calls `risk`. It replaces, for that part only, point 6 of [decision 0004](0004-facts-decide-doubts-are-asked.md). `lint-spec` and the rest of `risk` still wait.

## Alternatives

- **One engine and one file of rules of our own.** Rejected: it repeats what others maintain, and nobody could leave without losing the rules.
- **Read the guide of the framework in each run.** Rejected: it needs a model, and the same code could pass today and fail tomorrow.

## Consequences

- Easier: nothing depends on us to keep working, and the rules follow the framework.
- Harder: each framework needs its own trial, and we depend on what the tools can see.
