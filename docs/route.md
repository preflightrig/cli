# The route

How a change travels in this repository, from idea to merge. For agents first; a person can follow it too. Rules and reasons are in [spec 0005](../specs/0005-the-route.md).

**Start here, always:** `npm run route`. It says which spec is being built, what is open, and what to do now.

## 1. Take a place of your own

```bash
npm run route -- start fix-paths
```

This makes a branch and a worktree in `.worktrees/fix-paths`. Work only there. Never edit in the main folder, on `main`, or in a worktree somebody else is using. One change, one worktree.

## 2. Follow the state of the spec

The state is the `status` line at the top of the spec.

| State | What you do | It ends when | Stop for a person? |
|---|---|---|---|
| `pending` | Copy `specs/TEMPLATE.md`, draft it from what the owner asked, and check the claims in it against the code. | `npm run route -- check` passes and the owner says yes. Then set `status: active` and `approved: "@owner date"`. | **Yes.** Never write that line without a real yes. |
| `active` | Take the first open part. Write a test, see it fail, write the code, see it pass. Tick each criterion and add its proof. | Every criterion is ticked. In a spec with parts, open a pull request when each part is done, and stop. | Only if the owner has to merge a part, or the spec is wrong or something in it must change. |
| `review` | Have the diff read by a reviewer that did not write it. Open the pull request. | The owner merges. | **Yes.** Merging is the owner's. |
| `done` | Nothing. The first change after the merge sets it; `npm run route` says when. A later change needs its own spec. | | |

A large spec can go through several pull requests, one per part. It stays `active` until the last one.

## 3. Let the gate decide

Name the spec in a commit, on a line of its own:

```text
Spec: 0004
```

Commit, then run the gate. It looks at commits, not at unsaved work:

```bash
npm run route -- gate origin/main
```

It takes the tests you changed and runs them on the old code, where at least one must fail, and on the new code, where all must pass. When that makes no sense (a comment, a rename), say why in a commit: `No-test: reason` or `No-spec: reason`. The person who merges will see it.

The gate has limits: a test that only imports something new also fails on the old code, and it cannot see a test that was weakened or skipped. It names deleted tests. Look at the test changes yourself.

If the gate fails, fix the change. Do not weaken the test or add an exception to get past it.

## 4. Leave it tidy

```bash
npm run route -- tidy
```

It lists the worktrees that are merged and clean, with the command to remove each. Remove only your own.
