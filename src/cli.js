// Argument parsing and dispatch. `run` returns the exit code instead of
// calling process.exit, so it can be tested in-process.
import fs from "node:fs";
import path from "node:path";
import { runChecks } from "./checks.js";
import { toReport, formatJson, formatText } from "./report.js";
import { visible } from "./untrusted.js";

export const EXIT = { OK: 0, MISSING: 1, USAGE: 2, INTERNAL: 3 };

export const VERSION = JSON.parse(
  fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
).version;

const HELP = `preflightrig v${VERSION}
Checks whether a repository is ready for AI coding agents.

Usage:
  npx preflightrig check [dir]    Check dir (default: current directory)
  npx preflightrig check --json   Print the result as JSON
  npx preflightrig check --strict Fail unless every check is verified
  npx preflightrig --version
  npx preflightrig --help

Statuses: ✓ verified (declared and true) · ~ detected (found, not declared) · ✗ missing.
Exit codes: 0 nothing missing · 1 something missing (or not verified, with --strict)
            2 usage error · 3 internal error.
Read-only: never writes to the repo, never uses the network.
`;

/**
 * @param {string[]} args argv without node and script
 * @param {{cwd: string, env: Record<string,string|undefined>, isTTY: boolean,
 *          stdout: (s: string) => void, stderr: (s: string) => void}} io
 */
export function run(args, io) {
  try {
    return dispatch(args, io);
  } catch (err) {
    // Exit 1 means "something is missing"; a crash must not look like that in CI.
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

  const report = toReport({ version: VERSION, root, checks: runChecks(root) });
  if (options.includes("--json")) {
    io.stdout(formatJson(report));
  } else {
    const color = io.isTTY && !io.env.NO_COLOR;
    io.stdout(formatText(report, { color }));
  }
  const strict = options.includes("--strict");
  const ok = strict ? report.summary.verified === report.total : report.summary.missing === 0;
  return ok ? EXIT.OK : EXIT.MISSING;
}
