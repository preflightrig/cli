# How `check` was tested on repositories it had not seen

Totals only: no repository is named. The newest test is first.

## Version 0.4.0

Date: 2026-12-24. Two exams. The first one failed.

### Method

- 40 public repositories for each exam, taken at random from the same GitHub code search as before, none used or looked at before. In 15 of the second 40 there are instructions in subfolders or in `.claude/`.
- The code was frozen before the repositories were drawn: commit `42123b4` for the first exam, `177c1b1` for the second.
- The bar was set before: at least 1 in 3 questions points at a real mistake.
- Two linters for the same files, ctxlint 0.31.3 and agents-lint 0.7.0, ran on the same repositories, with no network and no access to the rest of the computer. Only what they say about paths and commands is counted here. They also check other things.
- Two judges from two model families, Claude and GPT-6.3 Astra, judged the claims in one shuffled list, without being told which tool made each one: all of ours, and 60 at random from each linter. Claude could open the repositories. GPT had only the lines and a list of files.
- Apart from that, three Claude readers read the instructions of the 40 repositories, without seeing any result, and listed the false statements.

### Results

| | First exam | Second exam |
|---|---|---|
| Problems reported | 6, all real for both judges | 0 |
| Questions asked | 16 | 33 |
| Real mistakes, by Claude | 2 | 13 |
| Real mistakes, by GPT | 3 | 16 |
| Passed | no | yes |

Both ran on a Mac. Afterwards one thing was corrected: on Linux, a path whose first folder is written in another letter case was not asked about. With that, the problems and questions of the 80 repositories are the same as in the exams, on a disk that ignores letter case and on one that does not.

After the first exam its 40 repositories were used to correct the tool, so they no longer count as unseen. The second exam used 40 new ones.

### Next to the two linters

Claims about paths and commands, and how many of those judged were real for both judges:

| | First exam | | Second exam | |
|---|---|---|---|---|
| | Claims | Real | Claims | Real |
| preflightrig | 22 | 8 of 22 | 33 | 13 of 33 |
| ctxlint | 517 | 2 of 60 | 624 | 0 of 60 |
| agents-lint | 132 | 5 of 60 | 238 | 3 of 60 |

False statements that the readers found, and how many each tool pointed at:

| | Found | preflightrig | ctxlint | agents-lint |
|---|---|---|---|---|
| First exam, paths | 16 | 2 | 12 | 7 |
| First exam, commands | 8 | 1 | 1 | 3 |
| First exam, the rest | 60 | 0 | 5 | 1 |
| Second exam, paths | 12 | 9 | 9 | 4 |
| Second exam, commands | 9 | 1 | 2 | 0 |
| Second exam, the rest | 56 | 0 | 2 | 3 |

So ctxlint found many more of the false paths in the first exam, and as many in the second. It also says much more that is not a mistake. In commands and in the rest, both linters found as many as `preflightrig` or more, except agents-lint in the commands of the second exam.

### What it misses

- Most false statements are not about a path or a command, but about how the project works or which version it uses. It pointed at none of those: 0 of 60 and 0 of 56.
- Most of the false commands exist and fail for another reason, which only shows when they run. It runs nothing.
- A clean result does not mean that the instructions are right.

### With a change

On 163 real commits of repositories we already knew, `check --changed` with the whole diff blamed no old mistake on the commit.

### Limits of this test

- The second result depends on few repositories. The 33 questions come from 4 of the 40, and one of them has 9 of the 13 mistakes that both judges call real. Another sample can give another figure.
- The two judges agreed on 141 of 142 claims and on 150 of 153. Most of the claims are easy to judge, so this says little about the hard ones.
- The judges and the readers are models. Nobody asked the owners of the repositories.
- It says nothing about whether agents work better with the tool. That has not been measured.

## Version 0.3.0

Date: 2026-12-23. Code: commit `73272ba`, frozen before any of these repositories was read.

### Method

- 40 public repositories with an `AGENTS.md` at the root, taken at random from a GitHub code search. No forks, no archived ones, active in the last six months, under 60 MB, one for each owner, none used before.
- Two judges from two model families, GPT-6.3 Astra and Claude, worked separately. First they read every repository without knowing what the tool said, and listed the false statements. Then they judged each result of the tool.
- The bar was set before: at least 1 in 3 questions points at a real mistake.
- 80 more repositories, chosen the same way, were judged by Claude alone.

### Results

| | First exam | Second exam | 80 more |
|---|---|---|---|
| Repositories | 40 | 40 | 80 |
| Problems reported | 0 | 0 | 1, and it was real |
| Questions asked | 18 | 16 | 32 |
| Real mistakes, by GPT | 1 | 9 | not judged |
| Real mistakes, by Claude | 1 | 8 | 14 |
| Passed | no | yes | - |

The first exam used the version before, and its 40 repositories were then used to correct the tool. The second used 40 new ones.

### What it misses

- In the second exam both judges were sure about 65 false lines, in 8 repositories. The tool pointed at 12 of them, in 4 of the 8. 44 of the 53 it missed are in two repositories whose instructions describe an older version of the project.
- The commonest misses are commands such as `make test` where there is no Makefile, and files named without their folder.
- So a clean result does not mean that the instructions are right. It means that nothing the tool can check is wrong.

### Speed

The slowest of the 30 pilot repositories took 0.21 seconds, start included, on the maintainer's machine.

### Limits of this test

- The sample is small, and the real mistakes come from few repositories: another sample can give another figure.
- The judges are models. Nobody asked the owners of the repositories.
- It says nothing about whether agents work better with the tool. That has not been measured.

## Version 0.5.0: not an exam

On 2026-12-31 we ran 0.4.0 and 0.5.0 on 40 public repositories that we had already used while building the tool. It shows that the change adds no noise there. It says nothing about repositories that we have not seen.

- Problems and questions: 8 with each version, the same ones.
- 141 paths that were "not checked" now say in which folder they are.
- Only one of the 40 has skills of its own, so reading skills is hardly tested.

### Version 0.5.1

On 2027-01-01 we compared 0.5.0 and 0.5.1 on the same 40 repositories. The problems and questions are the same 8. 32 more paths are found in another folder: 0.5.0 left them out because of a word in the sentence. 37 paths of somebody's computer, such as `~/.claude/settings.json`, are now counted as not checked; before, nothing was said of them.
