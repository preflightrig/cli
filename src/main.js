// The whole command: what `run` answers, and before it, for a person at a terminal, the test tube.
import { run } from "./cli.js";
import { fits, play, watched } from "./play.js";

/**
 * @param {string[]} args argv without node and script
 * @param {{cwd: string, env: object, stdin: () => string | null, out: object, screen: object}} io
 *        `out` is standard output and `screen` standard error
 * @returns {Promise<number>} the exit code
 */
export async function main(args, { cwd, env, stdin, out, screen }) {
  let view = null;
  const result = [];
  const code = run(args, {
    cwd,
    env,
    isTTY: Boolean(out.isTTY),
    stdin,
    show: watched(env, out, screen) ? (v) => (view = v) : undefined,
    stdout: (s) => result.push(s),
    stderr: (s) => screen.write(s),
  });
  if (view && fits(view, screen)) await play(view, screen);
  if (result.length > 0) out.write(result.join(""));
  return code;
}
