// Puts the tube on a terminal, for a person. An agent, a script and CI see nothing.
import process from "node:process";
import { ROWS, frame, stillAt, widthOf } from "./tube.js";

const FRAME = 33; // ms
const HIDE = "\x1b[?25l";
const SHOW = "\x1b[?25h";
/** Variables with which CI and coding agents say that they are running the command. */
export const NOBODY_WATCHING = ["CI", "CLAUDECODE", "CURSOR_AGENT", "GEMINI_CLI", "CODEX_SANDBOX", "AI_AGENT"];

/** Is there a person at a terminal with enough colours? `out` gets the result; the tube goes to `screen`. */
export function watched(env, out, screen) {
  if (!out.isTTY || !screen.isTTY) return false;
  if (env.NO_COLOR || env.TERM === "dumb" || NOBODY_WATCHING.some((name) => env[name])) return false;
  return screen.getColorDepth(env) >= 8;
}

/** Does it fit without wrapping or scrolling? */
export const fits = (view, screen) => screen.columns >= widthOf(view) && screen.rows > ROWS + 1;

/** Plays it once and leaves the last frame. It never throws: the result matters more than the drawing. */
export async function play(view, screen) {
  const depth = screen.getColorDepth();
  const end = stillAt(view);
  const back = `\x1b[${ROWS - 1}A\r`;
  let gone = false; // a real stream says that it failed with an event, not by throwing
  screen.on?.("error", () => (gone = true));
  const stop = (code) => () => {
    screen.write(`${SHOW}\n`);
    process.exit(code);
  };
  const signals = [["SIGINT", stop(130)], ["SIGTERM", stop(143)]];
  for (const [name, listener] of signals) process.once(name, listener);
  try {
    screen.write(HIDE);
    const from = performance.now();
    for (let t = 0, first = true; !gone; first = false) {
      const lines = frame(view, t, depth).replaceAll("\n", "\x1b[K\n");
      screen.write(`${first ? "\n" : back}${lines}\x1b[K`);
      if (t >= end) break;
      await new Promise((resolve) => setTimeout(resolve, FRAME));
      t = Math.min(end, performance.now() - from);
    }
    if (!gone) screen.write(`\n\n${SHOW}`);
  } catch {
    // It went away. Try to leave the cursor visible; the result comes next in any case.
    try {
      screen.write(SHOW);
    } catch {
      // Nothing left to restore.
    }
  } finally {
    for (const [name, listener] of signals) process.removeListener(name, listener);
  }
}
