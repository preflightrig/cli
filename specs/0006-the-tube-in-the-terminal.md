---
status: pending
owner: "@gala1234"
date: 2026-12-23
version: 0.3.1
---

# A person at a terminal sees the test tube work; an agent sees nothing new

The owner asked for the bubbling, colour-changing test tube, "several kinds by mode", and in the terminal too.

## Why

The mark is now a test tube, and people meet the tool in a terminal first. There, 0.3.0 shows text only.

Two facts limit it. The tool is fast: 0.21 seconds at most on the 30 pilot repositories, so an animation that only fills waiting time would never be seen. And its main reader is an agent (decision 0003), for whom an animation is noise.

## Success criteria

- [ ] When a person runs `check` in a terminal, one test tube of four lines fills with purple liquid that bubbles. Purple means: not known yet.
- [ ] The three groups it checks (paths, scripts, specs) go one after another in the same tube, without a cut. Each one that passes turns its third of the liquid green.
- [ ] All three pass: the tube is green and shows `✓`.
- [ ] One has a problem: the tube shakes and breaks in a small burst, and `✗` is left. It stops there; the result below lists everything.
- [ ] One has a question: its third turns amber, the others go on, and the tube shows `?`.
- [ ] With `--changed` it moves the same way, and a line to read again is shown as `?`.
- [ ] It never says more than the result: a colour or sign appears only for what the check has already found.
- [ ] The sign and the word are always there: colour alone does not tell the result. Nothing flashes more than three times in a second.
- [ ] It adds 1.8 seconds at most, in total, and is erased before the result is printed.
- [ ] Nothing is drawn, and nothing is delayed, when standard output or standard error is not a terminal, with `--json`, in CI, with `NO_COLOR`, with `TERM=dumb`, or in a window too narrow for it. The output is then the same, byte for byte, as without this change.
- [ ] `--no-animation` turns it off, and the help says so.
- [ ] The cursor is visible again at the end, also after Ctrl+C.
- [ ] The result on standard output and the exit codes do not change.
- [ ] No text of the analysed repository is drawn in it.
- [ ] It works on Node 20, on Linux, macOS and Windows, with no dependencies.

## Out of scope

- An animation for agents, in CI or in the JSON.
- A loop for long tasks. `check` has none; the route and the installer can reuse the drawing in a later spec.

## Decisions

- **The test tube is the mark everywhere, animated, with kinds by mode, also in the terminal** — @gala1234, 2026-12-23.
- **Purple bubbles and turns green step by step, with a check at the end; a failure ends in a small explosion that breaks the tube, with a cross** — @gala1234, 2026-12-23. The three checks follow each other in one tube.

Proposed by the agent that drafted this spec, not approved yet:

- **It delays a person by up to 1.8 seconds.** The check itself takes about 0.1; the animation tells its result step by step. That is the price of seeing it.
- **Amber for a question.** The owner described success and failure; this is the third result the tool has.
- **It goes to standard error**, so that a person who saves the output to a file gets clean text.
- **It ships in 0.3.1**, with the new videos and GIF in the README.
