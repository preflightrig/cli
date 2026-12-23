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

- [ ] When a person runs `check` in a terminal, a test tube of four lines fills and bubbles, takes the colour of the result, and is erased before the result is printed.
- [ ] Each mode moves in its own way: `check` fills the tube; `check --changed -` replaces one liquid with another.
- [ ] The three results differ by level and sign, not only by colour: full and `✓`, low and `✗`, half and `?`.
- [ ] It adds 0.7 seconds at most, in total.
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

Proposed by the agent that drafted this spec, not approved yet:

- **It delays a person by up to 0.7 seconds.** That is the price of seeing it. The other option is to draw it only when the work takes longer than 0.3 seconds, which is almost never.
- **It goes to standard error**, so that a person who saves the output to a file gets clean text.
- **It ships in 0.3.1**, with the new videos and GIF in the README.
