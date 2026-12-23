// Plays the tube with invented results, to look at the drawing: node docs/brand/tube/play.mjs [--slow]
import { play } from "../../../src/play.js";

const view = (sign, text, ...signs) => ({
  title: "preflightrig check",
  groups: ["paths", "scripts", "specs"].map((name, i) => ({ name, sign: signs[i] })),
  verdict: { sign, text },
});
if (process.argv.includes("--slow")) {
  const now = performance.now.bind(performance);
  performance.now = () => now() / 4;
}
for (const v of [
  view("pass", "No problems or questions", "pass", "pass", "pass"),
  view("problem", "1 problem", "pass", "problem", "pass"),
  view("question", "1 question", "pass", "question", "pass"),
  view("pass", "No problems or questions", "pass", "pass", null),
]) await play(v, process.stdout);
