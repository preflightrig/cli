---
status: done
owner: "@gala1234"
date: 2026-12-23
version: 0.3.2
approved: "@gala1234 2026-12-23"
---

# A person at a terminal sees the test tube work; an agent sees nothing new

The owner asked for the bubbling, colour-changing test tube, "several kinds by mode", and in the terminal too.

## Why

The mark is now a test tube, and people meet the tool in a terminal first. There, 0.3.0 shows text only.

Two facts limit it. The tool is fast: 0.21 seconds at most on the 30 pilot repositories, so an animation that only fills waiting time would never be seen. And its main reader is an agent (decision 0003), for whom an animation is noise.

## Success criteria

- [x] When a person runs `check` in a terminal, they see two columns: a slender test tube on the left, and on the right the three groups it checks (paths, scripts, specs), marked one by one. It takes 9 lines. Proof: `test/tube.test.js`
- [x] The tube has the proportions of the mark, and the brackets and the text are centred on it. Proof: `test/tube.test.js`
- [x] Purple liquid fills the tube and bubbles all the time. Purple means: not known yet. A bubble is always a tint of the liquid around it. Proof: `test/tube.test.js`
- [x] The three groups go one after another in the same tube, without a cut. Each one that passes turns its share of the liquid green. Proof: `test/tube.test.js`
- [x] In the terminal the sign and its colour are only in the text beside the tube: `✓` green, `✗` red, `?` amber. The tube has no sign of its own. On the web and in video, where there is no text beside it, the sign is outside the tube, always in the same place. Proof: `docs/brand/tube/logo.js`, `test/tube.test.js`
- [x] A problem: the liquid turns red, the tube cracks and breaks in a small burst. The broken tube stays in view, with red liquid. Proof: `test/tube.test.js`
- [x] A question: all the liquid turns amber. Proof: `test/tube.test.js`
- [x] A group with nothing to check is shown in grey with `–`, and the liquid is shared among the groups that do have something. No colour and no `✓` for what was not checked. With `--changed`, a group where something is wrong that the change did not touch is shown the same way. Proof: `test/tube.test.js`
- [x] With `--changed` it moves the same way, and a line to read again is shown as `?`. Proof: `test/tube.test.js`
- [x] It never says more than the result: a colour or sign appears only for what the check has already found. Proof: `test/tube.test.js`
- [x] Solid shapes are whole cells of background colour, never block characters: some terminals leave a gap above and below each character, and the drawing breaks into bands. Proof: `test/tube.test.js`
- [x] Colour is never the only signal, and no cell flashes more than three times in a second. Proof: `test/tube.test.js`
- [x] With fewer than 256 colours it is not drawn. Proof: `test/tube.test.js`
- [x] It reads on a dark background in a terminal on macOS. Proof: @gala1234 2026-12-23
- [x] It is over in 1.6 seconds, and the last frame stays on screen above the result. Proof: `test/tube.test.js`
- [x] Nothing is drawn, and nothing is delayed, when standard output or standard error is not a terminal, with `--json`, in CI, with `NO_COLOR`, with `TERM=dumb`, in a window too small for it, or when an agent that names itself in the environment runs the command. The output is then the same, byte for byte, as without this change. Proof: `test/tube.test.js`
- [x] `--no-animation` turns it off, and the help says so. Proof: `test/tube.test.js`
- [x] The cursor is visible again at the end, also after Ctrl+C or when the process is told to end. Proof: `test/tube.test.js`
- [x] The result on standard output and the exit codes do not change. Proof: `test/tube.test.js`
- [x] No text of the analysed repository is drawn in it. Proof: `test/tube.test.js`
- [x] It works on Node 20, on Linux, macOS and Windows, with no dependencies. Proof: `test/tube.test.js`, `.github/workflows/ci.yml` (Linux and Windows; macOS by hand)

## Out of scope

- Seeing it on a light background and in Windows Terminal. It was a criterion and has not been done: only an imitation of a light terminal was seen. It is pending in the [roadmap](../ROADMAP.md).
- An animation for agents, in CI or in the JSON.
- A loop for long tasks. `check` has none; the route and the installer can reuse the drawing in a later spec.

## Decisions

- **The test tube is the mark everywhere, animated, with kinds by mode, also in the terminal** — @gala1234, 2026-12-23.
- **Purple bubbles and turns green step by step, with a check at the end; a failure ends in a small explosion that breaks the tube, with a cross** — @gala1234, 2026-12-23. The three checks follow each other in one tube.
- **Two columns and a longer tube; the sign outside it; all the liquid amber for a question; the broken tube stays next to the cross; clearer, not longer** — @gala1234, 2026-12-23, after seeing the first drawing.
- **No large sign in the terminal, because the line of text already has it; red liquid when something fails** — @gala1234, 2026-12-23, after seeing it in a real terminal.

- **The design is approved, once a bubble has the colour of the liquid around it** — @gala1234, 2026-12-23.

- **A smaller, more slender tube with the brackets centred on it; the colours stay, and no blue tile behind it, because it looks overloaded** — @gala1234, 2026-12-23, after using 0.3.1. For 0.3.2.

- **Close this spec with the light background and Windows Terminal still to be seen, and keep that in the roadmap** — @gala1234, 2026-12-23.

Proposed by the agent that drafted this spec, and shown to the owner before the approval:

- **It delays a person by up to 1.6 seconds.** The check itself takes about 0.1; the animation tells its result step by step. That is the price of seeing it.
- **It goes to standard error**, so that a person who saves the output to a file gets clean text.
- **It ships in 0.3.1**, with the new videos and GIF in the README. The proportions change in 0.3.2.
