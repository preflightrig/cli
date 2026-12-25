# Decisions

One file per decision that outlives a single change: naming, package layout, licence, what each tool may and may not do. Decisions that only concern one change stay in that change's spec in `specs/`.

## Format

File name: `NNNN-short-title.md`, numbered in order. Sections:

- **Status**: `accepted`, or `superseded by NNNN`.
- **Context**: the problem and the constraints at the time.
- **Decision**: what was chosen, who chose it (`@user`) and the date.
- **Alternatives**: what was rejected, and why.
- **Consequences**: what this makes easier and what it makes harder.

## Rules

- A decision file is never rewritten. To change a decision, add a new file and mark the old one `superseded by NNNN`.
- Agents read this folder before proposing a change that touches naming, layout or scope (see `AGENTS.md`).

## Index

- [0001 — Name and package layout](0001-name-and-package-layout.md)
- [0002 — Declare, then verify](0002-declare-then-verify.md) (superseded by 0004)
- [0003 — Agents are the primary user](0003-agents-are-the-primary-user.md)
- [0004 — Facts decide, doubts are asked](0004-facts-decide-doubts-are-asked.md) (point 6 replaced in part by 0005)
- [0005 — Reuse the guards that exist, and watch them](0005-reuse-the-guards-and-watch-them.md)
- [0006 — The kits grow from what went wrong](0006-the-kits-grow-from-what-went-wrong.md)
