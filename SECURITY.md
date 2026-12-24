# Security policy

## Reporting a vulnerability

Please report it privately through GitHub:
**[Report a vulnerability](https://github.com/preflightrig/cli/security/advisories/new)**
(the repository's Security tab). Do not open a public issue.

Include the version, the command you ran and, if you can, a small repository that
reproduces it. You will get an acknowledgement within 5 working days and a plan for a fix
within 14. Once a fix is released, the advisory is published with credit to you unless
you prefer otherwise.

## Supported versions

Fixes go into the latest minor release. Upgrade to the latest patch of that line to get
them.

| Version | Supported |
| --- | --- |
| 0.4.x | ✓ |
| 0.3.x | ✗ (no known vulnerability; upgrade for fixes) |
| 0.2.2 | ✗ (no known vulnerability; upgrade for fixes) |
| 0.2.1 | ✗ (text from the analysed repository can alter what the terminal shows, and very long lines can hang the tool) |
| < 0.2.1 | ✗ (both of the above, and 0.2.0 can follow a file symlink out of the repository) |

## What the tool does and does not do

preflightrig reads a repository and prints a report. Each promise below is enforced by a
test that runs in CI on Linux and Windows, on Node 20, 22 and 24.

| Promise | Enforced by |
| --- | --- |
| No runtime dependencies: only `node:` built-ins | `test/guarantees.test.js` · "no runtime dependencies" |
| No network access, no subprocesses (no `http`, `net`, `dns`, `child_process`, `fetch`…) | `test/guarantees.test.js` · "no network access and no subprocesses" |
| Never writes: the analysed folder is byte-for-byte unchanged | `test/guarantees.test.js` · "read-only" |
| Never reads outside the analysed folder, through `..` paths or through symlinks | `test/guarantees.test.js` · "never reads a file through a symlink that leaves the repo"; `test/regressions.test.js` · F3 |
| Bounded reads: at most 200 instruction files, 50 linked documents and 512 KB per file | `src/files.js` (`MAX_FILE_BYTES`), `src/instructions.js` (`MAX_FILES`, `MAX_LINKED`) |
| Repository text cannot act on the terminal or hide: control and invisible characters are written out, and long values are cut | `test/untrusted.test.js` |
| No install scripts (`preinstall`, `postinstall`…) | `package.json` has none; the CI smoke test installs with `--ignore-scripts` |

It reads environment variables only to decide whether to use colour and the animation:
`NO_COLOR`, `TERM`, the ones that Node reads to tell how many colours a terminal has, and those
with which CI and agents name themselves (`CI`, `CLAUDECODE`, `CURSOR_AGENT`, `GEMINI_CLI`,
`CODEX_SANDBOX`, `AI_AGENT`). It never prints them. It sends no telemetry and uses no AI model.

## How releases are built

- Published only by [`.github/workflows/release.yml`](.github/workflows/release.yml),
  when a GitHub release is published, after the full CI matrix passes on that commit.
- npm trusted publishing (OIDC): no long-lived npm token exists for this package.
- Every version from 0.2.1 carries npm provenance, signed through Sigstore, linking the
  tarball to this repository, the workflow run and the commit. Verify it with
  `npm audit signatures`.
- Third-party GitHub Actions are pinned to a commit SHA, and workflows run with
  read-only permissions except the single `id-token: write` the publish step needs.
