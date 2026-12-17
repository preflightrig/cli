// The four checks of `preflightrig check`. Each one is a pure function:
// it reads files under `root`, never writes, and returns { ok, found, hint }.
// `found` says what made it pass; `hint` says how to fix it when it fails.
import fs from "node:fs";
import path from "node:path";

export const AGENT_INSTRUCTION_FILES = [
  "AGENTS.md",
  "CLAUDE.md",
  "GEMINI.md",
  ".github/copilot-instructions.md",
  ".cursorrules",
  ".windsurfrules",
  ".clinerules",
];
export const AGENT_INSTRUCTION_DIRS = [".cursor/rules"];
export const SPEC_DIRS = ["specs", "docs/specs"];
export const LINTER_FILES = [
  "eslint.config.js",
  "eslint.config.mjs",
  "eslint.config.cjs",
  "eslint.config.ts",
  "eslint.config.mts",
  "eslint.config.cts",
  ".eslintrc",
  ".eslintrc.js",
  ".eslintrc.cjs",
  ".eslintrc.json",
  ".eslintrc.yaml",
  ".eslintrc.yml",
  "biome.json",
  "biome.jsonc",
  ".oxlintrc.json",
  "oxlint.config.ts",
];
// npm init writes: echo "Error: no test specified" && exit 1 (pnpm and yarn copy it).
const NPM_PLACEHOLDER = /^echo\s+["']?Error: no test specified["']?\s*&&\s*exit 1$/i;

function stat(root, rel) {
  try {
    return fs.statSync(path.join(root, rel));
  } catch {
    return null;
  }
}

/** { text } of a file, { text: null } if absent, or { error } if it cannot be read. */
function readText(root, rel) {
  if (!stat(root, rel)?.isFile()) return { text: null, error: null };
  try {
    return { text: fs.readFileSync(path.join(root, rel), "utf8"), error: null };
  } catch (err) {
    return { text: null, error: `${rel} cannot be read (${err.code ?? err.message}).` };
  }
}

/**
 * True if some file under a folder (recursively) has a name that `accept`
 * returns true for. Folders that cannot be read are skipped, not fatal.
 * Symlinked folders are not entered, so the walk never leaves the repo and
 * cannot loop; a symlinked file still counts.
 */
function someFileIn(root, rel, accept = () => true) {
  if (!stat(root, rel)?.isDirectory()) return false;
  const pending = [path.join(root, rel)];
  while (pending.length > 0) {
    const dir = pending.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) pending.push(path.join(dir, entry.name));
      else if (accept(entry.name) && (entry.isFile() || stat(dir, entry.name)?.isFile())) return true;
    }
  }
  return false;
}

function readPackageJson(root) {
  const { text, error } = readText(root, "package.json");
  if (text === null) return { pkg: null, error, missing: !error };
  try {
    // npm accepts a leading byte order mark, so this check does too.
    return { pkg: JSON.parse(text.replace(/^\uFEFF/, "")), error: null };
  } catch {
    return { pkg: null, error: "package.json is not valid JSON." };
  }
}

const pass = (found) => ({ ok: true, found, hint: null });
const fail = (hint) => ({ ok: false, found: null, hint });

export function checkAgentInstructions(root) {
  const reads = AGENT_INSTRUCTION_FILES.map((f) => ({ file: f, ...readText(root, f) }));
  const file = reads.find((r) => r.text?.trim())?.file;
  if (file) return pass(file);
  const dir = AGENT_INSTRUCTION_DIRS.find((d) => someFileIn(root, d));
  if (dir) return pass(`${dir}/`);
  const unreadable = reads.find((r) => r.error);
  if (unreadable) return fail(`${unreadable.error} Fix its permissions so an agent can read it.`);
  return fail(
    "Add an AGENTS.md at the root: what the project is, the commands to build and test, and what not to touch.",
  );
}

export function checkSpecs(root) {
  const dir = SPEC_DIRS.find((d) => someFileIn(root, d, (f) => f.toLowerCase().endsWith(".md")));
  if (dir) return pass(`${dir}/`);
  return fail(
    "Add specs/<change>.md before coding: success criteria the agent can test, and what is out of scope.",
  );
}

export function checkTests(root) {
  const { pkg, error, missing } = readPackageJson(root);
  if (error) return fail(`${error} Fix it so the test script can be read.`);
  if (missing) {
    return fail(
      "No package.json. This version only detects JavaScript/TypeScript tests (npm test); pytest, go test and cargo test come next.",
    );
  }
  const script = pkg?.scripts?.test;
  if (typeof script !== "string" || script.trim() === "") {
    const partial = Object.keys(pkg?.scripts ?? {}).filter((name) => name.startsWith("test:"));
    if (partial.length > 0) {
      const shown = partial.slice(0, 3).join(", ");
      const more = partial.length > 3 ? ` and ${partial.length - 3} more` : "";
      return fail(
        `You have ${shown}${more}, but no "test" script. Add a "test" script that runs them, so an agent can run \`npm test\`.`,
      );
    }
    return fail('Add a "test" script to package.json so an agent can run the tests with `npm test`.');
  }
  if (NPM_PLACEHOLDER.test(script.trim())) {
    return fail('The "test" script is the npm init placeholder. Replace it with a real test runner, e.g. "node --test".');
  }
  return pass(`package.json "test": ${script}`);
}

export function checkLinter(root) {
  const file = LINTER_FILES.find((f) => stat(root, f)?.isFile());
  if (file) return pass(file);
  if (readPackageJson(root).pkg?.eslintConfig) return pass('package.json "eslintConfig"');
  return fail("Add a linter config (ESLint, Biome or Oxlint) so the agent gets the same feedback you do.");
}

export const CHECKS = [
  { id: "agent-instructions", title: "Agent instructions", run: checkAgentInstructions },
  { id: "specs", title: "Specs", run: checkSpecs },
  { id: "tests", title: "Tests", run: checkTests },
  { id: "linter", title: "Linter", run: checkLinter },
];

export function runChecks(root) {
  return CHECKS.map(({ id, title, run }) => ({ id, title, ...run(root) }));
}
