// Argument parsing and dispatch. `run` returns the exit code instead of
// calling process.exit, so it can be tested in-process.
import fs from "node:fs";
import path from "node:path";
import { inspect } from "./checks.js";
import { readChanged } from "./changed.js";
import { formatJson, formatText } from "./report.js";
import { visible } from "./untrusted.js";

export const EXIT = { OK: 0, PROBLEMS: 1, USAGE: 2, INTERNAL: 3 };

export const VERSION = JSON.parse(
  fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
).version;

const HELP = `preflightrig v${VERSION}
Checks that what a repository tells its AI coding agents is true.

Usage:
  npx preflightrig check [dir]    Check dir (default: current directory)
  npx preflightrig check --json   Print the result as JSON
  npx preflightrig check --strict Fail on questions too
  git diff --name-only --no-renames --relative HEAD | npx preflightrig check --changed -
                                  Only what that change may have made false
  npx preflightrig --version
  npx preflightrig --help

Problem:     the instructions state something the files contradict.
Question:    there are signs of a problem and the files cannot settle it.
Not checked: it saw something and did not check it; --json gives each one.

Exit codes: 0 no problems · 1 problems (or questions, with --strict)
            2 usage error · 3 internal error.
Read-only: never writes to the repo, never uses the network.
More: https://galacalero.com/preflightrig/
`;

/**
 * @param {string[]} args argv without node and script
 * @param {{cwd: string, env: Record<string,string|undefined>, isTTY: boolean,
 *          stdin?: () => string | null,
 *          stdout: (s: string) => void, stderr: (s: string) => void}} io
 */
export function run(args, io) {
  try {
    return dispatch(args, io);
  } catch (err) {
    // Exit 1 means "there are problems"; a crash must not look like that in CI.
    io.stderr(`preflightrig: internal error: ${visible(err?.message ?? err)}\nPlease report it: https://github.com/preflightrig/cli/issues\n`);
    return EXIT.INTERNAL;
  }
}

function dispatch(args, io) {
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    io.stdout(HELP);
    return EXIT.OK;
  }
  if (args.includes("-v") || args.includes("--version")) {
    io.stdout(`${VERSION}\n`);
    return EXIT.OK;
  }

  const [command, ...rest] = args;
  if (command !== "check") {
    io.stderr(`Unknown command "${visible(command)}". Run: npx preflightrig check\n`);
    return EXIT.USAGE;
  }

  const at = rest.indexOf("--changed");
  if (at >= 0 && rest[at + 1] !== "-") {
    io.stderr("--changed reads the list of changed paths from standard input: --changed -\n");
    return EXIT.USAGE;
  }
  if (at >= 0) rest.splice(at, 2);
  const options = rest.filter((a) => a.startsWith("-"));
  const unknown = options.find((o) => o !== "--json" && o !== "--strict");
  if (unknown) {
    io.stderr(`Unknown option "${visible(unknown)}". Run: npx preflightrig --help\n`);
    return EXIT.USAGE;
  }
  const dirs = rest.filter((a) => !a.startsWith("-"));
  if (dirs.length > 1) {
    io.stderr("Pass one directory at most.\n");
    return EXIT.USAGE;
  }

  const root = path.resolve(io.cwd, dirs[0] ?? ".");
  if (!fs.statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
    io.stderr(`Not a directory: ${visible(root)}\n`);
    return EXIT.USAGE;
  }
  try {
    fs.readdirSync(root);
  } catch (err) {
    io.stderr(`Cannot read directory: ${visible(root)} (${visible(err.code ?? err.message)})\n`);
    return EXIT.USAGE;
  }

  const list = at >= 0 ? io.stdin() : null;
  if (at >= 0 && list === null) {
    io.stderr("--changed - needs a list on standard input. Run: npx preflightrig --help\n");
    return EXIT.USAGE;
  }
  const changed = list === null ? null : readChanged(list);
  const report = {
    version: VERSION,
    root,
    ...inspect(root, changed),
    ...(changed && { changed: { paths: changed.files.size, outside: changed.outside } }),
  };
  if (options.includes("--json")) {
    io.stdout(formatJson(report));
  } else {
    const color = io.isTTY && !io.env.NO_COLOR;
    io.stdout(formatText(report, { color }));
  }
  const strict = options.includes("--strict");
  const failing = report.problems.length + (strict ? report.questions.length : 0);
  return failing === 0 ? EXIT.OK : EXIT.PROBLEMS;
}
