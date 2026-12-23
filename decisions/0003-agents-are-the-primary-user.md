# 0003 — Agents are the primary user

- **Status**: accepted
- **Date**: 2026-12-23
- **Decided by**: @gala1234

## Context

Until now the tools were written for a person reading a terminal, with JSON as a second output. But the work they support is increasingly done by agents: an agent edits the code, moves the files, and is the one misled when `AGENTS.md` is wrong.

What an agent gets from `preflightrig check` 0.2 (tried on 2026-12-23):

- It has the basics: `--json`, distinct exit codes, a hint for each problem.
- Evidence is prose. File, line and path come in one string, `AGENTS.md:3 src/db/schema.ts`, that the agent has to take apart.
- At most five broken paths are listed, then "and 3 more", also in JSON. Fixing eight takes two runs.
- Text from the analysed repository is mixed into the tool's own sentences, hints included. An agent cannot tell which words are ours and which come from a repository that may be hostile.
- The help says what the command does, not when to use it.

## Decision

**Every preflightrig tool is designed for an agent first.** A person stays in charge: they decide what to install, approve changes and can check every result. The text output remains, for them.

The tools cover the path of a change made by an agent, and share one result format:

| Step | Tool | Question it answers |
|---|---|---|
| Prepare | installer | Does the repo have what an agent needs? |
| Orient | `check` | Is what the instructions say true? |
| Specify | `lint-spec` | Is the task defined well enough to start? |
| Merge | `risk` | Can this change go in without a person? |

Rules that follow, for every tool:

1. **Structured first.** Whatever the text says is also in the JSON, as separate fields. The format has its own version.
2. **One run is enough.** Report every problem, where it is and what kind it is, so the agent can fix them all before running again.
3. **Same input, same result.** Fixed rules, no model calls, no network, no clock.
4. **Repository text is data.** It is kept apart from the tool's own words and escaped. It never appears inside an instruction.
5. **Say when to use it and when not to.** In the help and in the docs, in few words: an agent pays for every token it reads.
6. **Earn the choice.** Agents may pick a tool because it helps, never because we steer them. No text in the output that asks an agent to install, recommend or prefer preflightrig, and nothing written into a repository without a person's consent.
7. **Measure before claiming.** We say a tool helps agents only with a published, repeatable comparison with and without it.

## Alternatives

- **Keep people first and improve the JSON a little.** Rejected: every new tool would again start from the terminal text, and the formats would drift apart.
- **An MCP server.** Not now: any agent that can edit a repository can run a command, and a server is one more thing to install, trust and keep running. Revisit if agents without a shell need the tools.
- **Calling a model inside the tools.** Rejected: slower, costs money, sends code out and gives different answers to the same input. The agent that calls us already has a model.
- **Dropping the text output.** Rejected: a person has to be able to check what the agent was told.

## Consequences

- Easier: agents and CI use one stable format, the four tools can be chained, and a security team can reason about what reaches an agent.
- Harder: the JSON is a public contract. Breaking it needs a new format version, so new fields need thought before they ship.
- `lint-spec` no longer has 0.3.0 reserved: it starts later, on the shared format.
