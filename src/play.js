// Puts the tube on a terminal, for a person. An agent, a script and CI see nothing.
import process from "node:process";
import { ROWS, frame, stillAt, widthOf } from "./tube.js";

const FRAME = 33; // ms
const HIDE = "\x1b[?25l";
const SHOW = "\x1b[?25h";
/** Variables with which CI and coding agents say that they are running the command. */
const NOBODY_WATCHING = ["CI", "CLAUDECODE", "CURSOR_AGENT", "GEMINI_CLI", "CODEX_SANDBOX", "AI_AGENT"];

/** Is there a person at a terminal that can show it? `out` gets the result; the tube goes to `screen`. */
export function canPlay(view, env, out, screen) {
  if (!out.isTTY || !screen.isTTY) return false;
  if (env.NO_COLOR || env.TERM === "dumb" || NOBODY_WATCHING.some((name) => env[name])) return false;
  return screen.columns >= widthOf(view) && screen.rows > ROWS + 1 && screen.getColorDepth(env) >= 8;
}

/** Plays it once and leaves the last frame. It never throws: the result matters more than the drawing. */
export async function play(view, screen) {
  const depth = screen.getColorDepth();
  const end = stillAt(view);
  const back = `\x1b[${ROWS - 1}A\r`;
  const stop = () => {
    screen.write(`${SHOW}\n`);
    process.exit(130);
  };
  process.once("SIGINT", stop);
  try {
    screen.write(HIDE);
    const from = performance.now();
    for (let t = 0, first = true; ; first = false) {
      const lines = frame(view, t, depth).replaceAll("\n", "\x1b[K\n");
      screen.write(`${first ? "\n" : back}${lines}\x1b[K`);
      if (t >= end) break;
      await new Promise((resolve) => setTimeout(resolve, FRAME));
      t = Math.min(end, performance.now() - from);
    }
    screen.write("\n\n");
  } catch {
    // The terminal went away or refused a write.
  } finally {
    process.removeListener("SIGINT", stop);
    try {
      screen.write(SHOW);
    } catch {
      // Nothing left to restore.
    }
  }
}
