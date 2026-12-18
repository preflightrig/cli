---
status: ready
owner: "@gala1234"
date: 2026-12-18
version: 0.2.1
---

# 0.2.1: ready for a regulated organisation's security review

A bank, an insurer or any team with a software supply-chain policy asks the same five
questions about an open-source CLI before it is allowed in CI. The code of 0.2.0
already answers most of them (no dependencies, no install scripts, no network, no
subprocesses, read-only). What is missing is one gap in the read-only guarantee and the
process around the package. This spec closes both without changing what the checks
report on an ordinary repository.

## Success criteria

### Reads never leave the repository

- [ ] A **file symlink** inside the repo whose real target is outside the repo is treated
  as absent: it is not opened, not read and not counted. Today `readText` follows it.
- [ ] What counts is the real path after every link in the chain is resolved, so a
  relative link such as `../../etc/passwd` and a link to an absolute path are both caught.
- [ ] A symlink whose real target stays inside the repo keeps working as before.
- [ ] The repo root itself may be reached through a symlink (macOS `/tmp` is one); the
  containment test compares real paths, so this is not mistaken for an escape.
- [ ] Symlinked folders are still not entered (unchanged).
- [ ] `test/guarantees.test.js` enforces this: a repo whose `AGENTS.md`, `package.json`
  and a cited spec are links to files outside produces the same report as a repo
  without them, and the outside files are never opened.

### Runs on the Node versions organisations actually have

- [ ] `engines.node` is `>=20`. The shipped code uses nothing newer than Node 20, and CI
  proves it: the unit tests, the self-check and the packed-tarball smoke test run on
  Node 20, 22 and 24.
- [ ] Development still uses Node 22 or later (`npm test` relies on `--test` globs).

### Provenance and release process

- [ ] Releases are published only from GitHub Actions (`.github/workflows/release.yml`),
  triggered by a published GitHub release, with npm trusted publishing (OIDC). No npm
  token is stored in the repository or its secrets.
- [ ] Every published version carries a signed provenance statement that links the
  tarball to this repository, the workflow and the commit (`publishConfig.provenance`).
- [ ] The release job refuses to publish when the release tag does not match
  `package.json`'s version, or when lint, tests, the self-check or the smoke test fail.
- [ ] Workflows use least-privilege `permissions` and pin third-party actions to a
  commit SHA.

### Documentation a security reviewer looks for

- [ ] `SECURITY.md`: how to report a vulnerability privately, which versions get fixes,
  how fast to expect an answer, and what the tool does and does not do (the guarantees,
  each with the test that enforces it).
- [ ] The README (both languages) explains how to install a pinned version from an
  internal registry and run it with no network access at run time, and how to verify the
  provenance (`npm audit signatures`).

## Out of scope

- Changing what any check reports on a repository without outward symlinks.
- Signing with anything other than npm provenance (Sigstore is what npm uses underneath).
- An SBOM file: with no runtime dependencies the SBOM is the package itself. Teams that
  need one can generate it with `npm sbom` against their own lockfile.

## Decisions

- Outward symlinks are treated as absent rather than reported as an error. **Owner:
  @gala1234.** Reason: the tool must never read them, and "absent" is what an agent
  sandboxed to the repo would see too. A References entry that points through one is
  reported as not existing, which is the honest result for a sandboxed agent.
- Node 20 left upstream support in April 2026. It stays supported here because many
  regulated organisations run vendor-backported Node 20 builds, and supporting it costs
  nothing while the code needs no newer API. **Owner: @gala1234.** Revisit when a check
  needs a Node 22 API.
