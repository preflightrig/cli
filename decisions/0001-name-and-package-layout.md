# 0001 — Name and package layout

**Status:** accepted

## Context

The project started as `entorno-ia`: a CLI that checks whether a repository is ready for AI coding agents. Four tools are planned: a readiness check, a spec linter, an environment installer and a change-risk classifier. The name had to be free on GitHub, npm (package and scope) and as a domain, read well in English, and hold all four tools.

## Decision

@gala1234, 2026-12-17:

- **Name: `preflightrig`.** A preflight check is the list run before take-off; a rig is the test bench. Every planned tool acts before an agent's change reaches production.
- **One package, subcommands.** `preflightrig check`, `preflightrig lint-spec`, `preflightrig risk`. The installer is `create-preflightrig`, so `npm create preflightrig` works.
- **Reserved:** GitHub organization `preflightrig` (created 2026-12-17, owner `gala1234`), npm scope `@preflightrig` (pending), domain `preflightrig.com` (pending, bought by Gala).
- **Split into `@preflightrig/*` only when a tool needs its own release cycle.** Not before.
- **Output language: English.** Other languages may come later.

## Alternatives

- `entorno-ia`: taken on GitHub (organization `Entorno-IA`, not ours).
- `right-env`: free everywhere, rejected as flat.
- `env-ai`, `aienv`, `agentenv`, `harnesslab`, `specbench`, `rigzero` and others: taken on GitHub or npm. `env-ai` also reads like a `.env` secrets tool.
- `abort-gate`, `containment-lab`: free, but they describe stopping an agent, which is only the `risk` tool.
- Four separate packages from day one: more to install and version, no user benefit yet.

## Consequences

- Twelve letters, but two known words, so it is easy to spell aloud on video.
- The brand sits apart from galacalero.com; the CLI output and README link back to it.
