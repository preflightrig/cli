# 0004 — Facts decide, doubts are asked

- **Status**: accepted
- **Date**: 2026-12-23
- **Decided by**: @gala1234

## Context

[Decision 0002](0002-declare-then-verify.md) made the tool check what the instructions declare. It also gave every check a grade (`verified`, `detected`, `missing`) and counted them.

A pilot on 30 public repositories (2026-12-23, details in [spec 0004](../specs/0004-check-for-agents.md)) showed two weaknesses:

- **Fixed rules asserted things they could not know.** Five of ten spec results were green because of a word in the sentence, not because there were specs. Two of the three repositories reported for broken paths had none.
- **The grade measured the wrong thing.** 20 of 30 repositories got `missing` for specs. That says little about whether an agent will be misled, while the statements that do mislead went unseen.

Fixed rules will always miss cases. A model inside the tool would catch more, but would lose what makes it dependable: same answer every time, free, and nothing sent out.

## Decision

This replaces decision 0002 and keeps its core: the repository declares, the tool verifies and shows evidence, and it only reads files.

1. **The tool asserts only what files can settle.** The rest is a question with its evidence, for the agent or person who asked. They have the context to judge.
2. **It says what it did not check.** Silence is not approval.
3. **No grade.** What counts is whether the instructions are true, not how many boxes a repository ticks.
4. **Discovery is elastic, the core is fixed.** Outside the tool, agents read varied repositories and look for what it missed. A confirmed miss becomes a rule with a test, or a question. The shipped tool never calls a model.
5. **Accuracy is measured on repositories nobody has looked at,** before each release that changes what the tool asserts.
6. **`lint-spec` and `risk` wait** until `check` has passed that exam and a comparison shows it helps an agent.

## Alternatives

- **Add more rules and keep the grades.** Rejected: every rule that guesses adds false greens.
- **Call a model for the doubtful cases.** Rejected: the agent that runs the tool already is one.
- **Leave the whole job to agents.** Rejected: reading each repository cost about 37,000 tokens, results vary between runs, and nobody would do it on every change.

## Consequences

- Easier: a green result can be trusted, and each repository we study improves the tool.
- Harder: some results that were green become questions. Releases need an exam, which takes agent usage and hand checking.
- The 27% of missing paths quoted in decision 0002 was never checked by hand. It must not be used as a claim about broken instructions.
- The versions given for `lint-spec` in earlier decisions no longer apply.
