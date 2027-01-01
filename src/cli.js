// Argument parsing and dispatch. `run` returns the exit code instead of
// calling process.exit, so it can be tested in-process.
import fs from "node:fs";
import path from "node:path";
import { inspect } from "./checks.js";
import { readChanged } from "./changed.js";
import { formatError, formatJson, formatText } from "./report.js";
import { viewOf } from "./tube.js";
import { visible } from "./untrusted.js";

export const EXIT = { OK: 0, PROBLEMS: 1, USAGE: 2, INTERNAL: 3 };

export const VERSION = JSON.parse(
  fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
).version;

const HELP = `preflightrig v${VERSION}
Checks that what a repository tells its AI coding agents is true.

When to run it: after moving, renaming, deleting or changing files; after
editing AGENTS.md, CLAUDE.md or similar; when you start in a repository.
It does not run your commands, use git or the network, change any file, or
judge what only a reader can ("business rules live in the core").

Usage:
  npx preflightrig check [dir]      Check dir (default: current directory)
  { git ls-files -ot --exclude-standard; git diff --no-ext-diff --no-renames --relative HEAD; } |
    npx preflightrig check --changed -
                                    Only what your change may have made false.
                                    From a list of paths (--name-only) it cannot
                                    tell old mistakes from new ones
Options:
  --json      Print the result as JSON
  --all       With --json: every path found and every one not checked
  --strict    Fail on questions too
  --max-words <n>  Fail when Claude Code always loads more words than that
  --no-animation  No test tube (only a person at a terminal sees it)
  --version   --help

Problem:     the instructions state something the files contradict.
Question:    something named is not there and the files cannot say why.
Read again:  a line about a file that changed; only you can tell if it is true.
Already there: wrong before this change. It does not fail.
Not checked: it saw something and did not check it.

Exit codes: 0 no problems · 1 problems (or questions, with --strict; or more
            words than --max-words)
            2 usage error · 3 internal error.
For agents: https://github.com/preflightrig/cli/blob/main/docs/agents.md
More:       https://galacalero.com/preflightrig/
`;

/**
 * @param {string[]} args argv without node and script
 * @param {{cwd: string, env: Record<string,string|undefined>, isTTY: boolean,
 *          stdin?: () => string | null,
 *          show?: (view: object) => void,
 *          stdout: (s: string) => void, stderr: (s: string) => void}} io
 */
export function run(args, io) {
  try {
    return dispatch(args, io);
  } catch (err) {
    // Exit 1 means "there are problems"; a crash must not look like that in CI.
    const message = visible(err?.message ?? err);
    if (args.includes("--json")) io.stdout(formatError(VERSION, "internal", message));
    else io.stderr(`preflightrig: internal error: ${message}\nPlease report it: https://github.com/preflightrig/cli/issues\n`);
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

  const misused = (message) => {
    if (args.includes("--json")) io.stdout(formatError(VERSION, "usage", message));
    else io.stderr(`${message}\n`);
    return EXIT.USAGE;
  };
  const [command, ...rest] = args;
  if (command !== "check") {
    return misused(`Unknown command "${visible(command)}". Run: npx preflightrig check`);
  }

  const at = rest.indexOf("--changed");
  if (at >= 0 && rest[at + 1] !== "-") {
    return misused("--changed reads a diff or a list of paths from standard input: --changed -");
  }
  if (at >= 0) rest.splice(at, 2);
  const limitAt = rest.indexOf("--max-words");
  const maxWords = limitAt >= 0 ? rest[limitAt + 1] : null;
  if (limitAt >= 0 && !/^\d{1,9}$/.test(maxWords ?? "")) return misused("--max-words needs a whole number, for example --max-words 2000");
  if (limitAt >= 0 && at >= 0) return misused("--max-words is about all the instructions: use it without --changed");
  if (limitAt >= 0) rest.splice(limitAt, 2);
  const options = rest.filter((a) => a.startsWith("-"));
  const unknown = options.find((o) => !["--json", "--all", "--strict", "--no-animation"].includes(o));
  if (unknown) {
    return misused(`Unknown option "${visible(unknown)}". Run: npx preflightrig --help`);
  }
  if (options.includes("--all") && !options.includes("--json")) return misused("--all goes with --json");
  const dirs = rest.filter((a) => !a.startsWith("-"));
  if (dirs.length > 1) {
    return misused("Pass one directory at most.");
  }

  const root = path.resolve(io.cwd, dirs[0] ?? ".");
  if (!fs.statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
    return misused(`Not a directory: ${visible(root)}`);
  }
  try {
    fs.readdirSync(root);
  } catch (err) {
    return misused(`Cannot read directory: ${visible(root)} (${visible(err.code ?? err.message)})`);
  }

  const list = at >= 0 ? io.stdin() : null;
  if (at >= 0 && list === null) {
    return misused("--changed - needs a diff or a list on standard input. Run: npx preflightrig --help");
  }
  const changed = list === null ? null : readChanged(list);
  if (changed?.diff?.isUnreadable) {
    return misused("This diff names files in a way that cannot be read. Use: git diff --no-ext-diff --no-renames --relative HEAD");
  }
  const report = {
    maxWords: maxWords === null ? null : Number(maxWords),
    isAll: options.includes("--all"),
    isStrict: options.includes("--strict"),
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
    if (io.show && !options.includes("--no-animation")) io.show(viewOf(report));
  }
  const strict = options.includes("--strict");
  const isOver = report.maxWords !== null && report.loaded.words > report.maxWords;
  const failing = Number(isOver) + report.problems.length + (strict ? report.questions.length : 0);
  return failing === 0 ? EXIT.OK : EXIT.PROBLEMS;
}
