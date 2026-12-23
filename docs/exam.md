# How `check` was tested on repositories it had not seen

Totals only: no repository is named. Date: 2026-12-23. Code: commit `73272ba`, frozen before any of these repositories was read.

## Method

- 40 public repositories with an `AGENTS.md` at the root, taken at random from a GitHub code search. No forks, no archived ones, active in the last six months, under 60 MB, one for each owner, none used before.
- Two judges from two model families, GPT-6.3 Astra and Claude, worked separately. First they read every repository without knowing what the tool said, and listed the false statements. Then they judged each result of the tool.
- The bar was set before: at least 1 in 3 questions points at a real mistake.
- 80 more repositories, chosen the same way, were judged by Claude alone.

## Results

| | First exam | Second exam | 80 more |
|---|---|---|---|
| Repositories | 40 | 40 | 80 |
| Problems reported | 0 | 0 | 1, and it was real |
| Questions asked | 18 | 16 | 32 |
| Real mistakes, by GPT | 1 | 9 | not judged |
| Real mistakes, by Claude | 1 | 8 | 14 |
| Passed | no | yes | - |

The first exam used the version before, and its 40 repositories were then used to correct the tool. The second used 40 new ones.

## What it misses

- In the second exam both judges were sure about 65 false lines, in 8 repositories. The tool pointed at 12 of them, in 4 of the 8. 44 of the 53 it missed are in two repositories whose instructions describe an older version of the project.
- The commonest misses are commands such as `make test` where there is no Makefile, and files named without their folder.
- So a clean result does not mean that the instructions are right. It means that nothing the tool can check is wrong.

## Speed

The slowest of the 30 pilot repositories took 0.21 seconds, start included, on the maintainer's machine.

## Limits of this test

- The sample is small, and the real mistakes come from few repositories: another sample can give another figure.
- The judges are models. Nobody asked the owners of the repositories.
- It says nothing about whether agents work better with the tool. That has not been measured.
