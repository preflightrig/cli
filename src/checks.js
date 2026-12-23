// What `preflightrig check` finds (specs/0004-check-for-agents.md). The
// repository declares where things are in its agent instructions; each check
// compares some of those declarations with the files. It takes a context built
// once and returns items: { code, file, line, value, evidence[] }.
// src/codes.js says what each code means. Everything here only reads.
import path from "node:path";
import { stat, readText, filesIn } from "./files.js";
import { clip } from "./untrusted.js";
import { CODES } from "./codes.js";
import { readInstructions, extractDeclarations, longLines, INSTRUCTION_FILES, RUNNERS } from "./instructions.js";

const LINTER_FILES = [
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
  ".golangci.yml",
  ".golangci.yaml",
  ".golangci.toml",
  "ruff.toml",
  ".ruff.toml",
  ".flake8",
  ".pylintrc",
  ".rubocop.yml",
  "clippy.toml",
  ".swiftlint.yml",
];
const PYPROJECT_LINTERS = /^\[tool\.(ruff|pylint|flake8)\b/m;

const SPEC_CONVENTION_NAMES = [
  "specs",
  "spec",
  "rfcs",
  "rfc",
  "adr",
  "adrs",
  "decisions",
  "proposals",
  "plans",
  "requirements",
  "design-docs",
];
const SPEC_DIRS = SPEC_CONVENTION_NAMES.flatMap((n) => [n, `docs/${n}`]);
const SPEC_WORDS =
  /\b(specs?|specifications?|requirements?|rfcs?|adrs?|decisions?|design[ -]docs?|proposals?|prds?|tickets?|plans?|acceptance criteria)\b/i;
const SPEC_DIR_NAME =
  /(?:^|[-_.\d])(specs?|specifications|requirements|rfcs?|adrs?|decisions|design-docs|proposals|prds?|tickets|plans)$/i;
const NOT_SPECS = new Set(["readme.md", "index.md", ...INSTRUCTION_FILES.map((f) => path.basename(f).toLowerCase())]);

const TEST_WORDS =
  /\b(tests?|vitest|jest|mocha|ava|playwright|cypress|pytest|tox|nox|rspec|phpunit|pest|ctest|nextest|e2e)\b|--test\b/i;
const LINT_WORDS = /\b(lint|eslint|biome|oxlint|xo|ruff|flake8|pylint|golangci-lint|clippy|rubocop|stylelint|ktlint|swiftlint)\b/i;
const OPTIONAL = /\b(if present|if it exists|optional|local[- ]only|not committed|gitignored)\b/i;
const NOT_A_RUN = /\b(install|add|remove|show-report|codegen|init|create)\b/i;

const TEST_FILES = [
  /\.(test|spec)\.[cm]?[jt]sx?$/,
  /(^|\/)__tests__\//,
  /(^|\/)test_[^/]+\.py$/,
  /_test\.(py|go)$/,
  /_spec\.rb$/,
  /\w(Test|Tests)\.(java|kt|cs|swift)$/,
  /(^|\/)tests\/[^/]+\.rs$/,
];

// npm init writes: echo "Error: no test specified" && exit 1 (pnpm and yarn copy it).
const NPM_PLACEHOLDER = /^echo\s+["']?Error: no test specified["']?\s*&&\s*exit 1$/i;
const PKG_MANAGER_BUILTINS = new Set(
  (
    "install i ci add remove rm uninstall update up upgrade exec dlx create init publish why list ls outdated audit " +
    "link unlink store env setup patch deploy pack rebuild prune fetch import config c root bin licenses server " +
    "doctor info view version workspace workspaces plugin set cache constraints explain node npm x"
  ).split(" "),
);
const WORKSPACE_FLAGS = /(^|\s)(-r|--recursive|--filter|-F|-C|--dir|--cwd|-w|--workspace|--workspaces|--prefix|workspace|workspaces)(\s|=|$)/;

/** One result. The values may be repository text, so they are cut to a safe length. */
const item = (code, { file = null, line = null, value = null }, evidence = []) => ({
  code,
  file,
  line,
  value: value === null ? null : clip(value),
  evidence,
});
const seenIn = (file, value = null) => ({ file, line: null, value: value === null ? null : clip(value) });
/** Something named in the instructions and found there. Counted, not listed. */
const found = (what, value) => ({ found: what, value });

function readPackageJson(root) {
  const { text, error } = readText(root, "package.json");
  if (text === null) return { pkg: null, unreadable: error, absent: !error };
  try {
    return { pkg: JSON.parse(text) };
  } catch {
    return { pkg: null, invalid: true };
  }
}

/** Root .gitignore entries, matched simply: exact path, folder prefix or bare name. */
function gitignored(root) {
  const entries = (readText(root, ".gitignore").text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("!") && !/[*?[]/.test(l))
    .map((l) => l.replace(/^\//, "").replace(/\/$/, ""));
  return (rel) =>
    entries.some((e) => rel === e || rel.startsWith(`${e}/`) || (!e.includes("/") && rel.split("/").includes(e)));
}

/** Everything the checks need, read once. `own` leaves out linked documents. */
function context(root) {
  const instructions = readInstructions(root);
  const linked = extractDeclarations(instructions.linked);
  const own = extractDeclarations(instructions.files);
  return {
    root,
    instructions,
    own,
    all: { paths: [...own.paths, ...linked.paths], commands: [...own.commands, ...linked.commands] },
    ignored: gitignored(root),
    package: readPackageJson(root),
  };
}

/** Without repeats of the same `key` on the same line. */
function unique(declarations, key) {
  const seen = new Set();
  return declarations.filter((d) => {
    const id = `${d.file}:${d.line}:${d[key]}`;
    return !seen.has(id) && seen.add(id);
  });
}

// ─── Reading ────────────────────────────────────────────────────────────────

/** What could not be read whole. */
function checkReading({ instructions, package: { unreadable, invalid } }) {
  const items = instructions.unreadable.map(({ file, reason }) => item("unreadable-file", { file }, [seenIn(file, reason)]));
  if (unreadable) items.push(item("unreadable-file", { file: "package.json" }, [seenIn("package.json", unreadable)]));
  if (invalid) items.push(item("invalid-json", { file: "package.json" }));
  for (const { file, line } of longLines(instructions.files)) items.push(item("long-line", { file, line }));
  for (const { rel, from } of instructions.linked) items.push(item("linked-doc", { file: rel }, [from]));
  return items;
}

// ─── Paths ──────────────────────────────────────────────────────────────────

/** Why a cited path is not expected to be here, as a code, or null. */
function excuse(ctx, p) {
  if (p.foreign) return "other-repository";
  if (OPTIONAL.test(p.context)) return "optional-path";
  if (ctx.ignored(p.ref)) return "ignored-by-git";
  return null;
}

function checkPaths(ctx) {
  return unique(ctx.own.paths, "ref").map((p) => {
    const at = { file: p.file, line: p.line, value: p.ref };
    if (stat(ctx.root, p.ref)) return found("paths", p.ref);
    // `src/old.ts` is wrong when src/ exists; `origin/main` or `@scope/pkg` may not be paths at all.
    const code = excuse(ctx, p) ?? (stat(ctx.root, p.ref.split("/")[0]) ? "missing-path" : "unknown-folder");
    return item(code, at);
  });
}

// ─── Specs ──────────────────────────────────────────────────────────────────

const isSpec = (rel) => /\.mdx?$/i.test(rel) && !NOT_SPECS.has(path.posix.basename(rel).toLowerCase());

function holdsSpecs(root, rel) {
  return stat(root, rel)?.isFile() ? isSpec(rel) : filesIn(root, rel, isSpec, 1).length > 0;
}

/** The folder a cited path names as a place for specs, or null. */
function specFolder(ref) {
  const parent = path.posix.dirname(ref);
  if (/\.mdx?$/i.test(ref)) return parent !== "." && SPEC_DIR_NAME.test(path.posix.basename(parent)) ? parent : null;
  return SPEC_DIR_NAME.test(path.posix.basename(ref)) ? ref : null;
}

function checkSpecs(ctx) {
  const { root } = ctx;
  const named = new Map();
  for (const p of ctx.all.paths) {
    const folder = specFolder(p.ref);
    if (folder && !named.has(folder)) named.set(folder, p);
  }
  const items = [];
  for (const [folder, p] of named) {
    const at = { file: p.file, line: p.line, value: p.ref };
    if (holdsSpecs(root, folder)) items.push(found("specs", folder));
    // A linked document may describe another project: it cannot be wrong here.
    else if (!ctx.own.paths.includes(p) || excuse(ctx, p)) continue;
    else if (!stat(root, folder)) {
      // When its first folder exists, checkPaths already reports the path.
      if (!stat(root, folder.split("/")[0])) items.push(item("missing-spec-folder", at));
    } else if (filesIn(root, folder, (f) => !NOT_SPECS.has(path.posix.basename(f).toLowerCase()), 1).length === 0) {
      items.push(item("empty-spec-folder", at));
    }
  }
  if (named.size > 0) return items;

  const byWording = ctx.own.paths.find((p) => SPEC_WORDS.test(p.context) && holdsSpecs(root, p.ref));
  if (byWording) return [item("specs-by-wording", { file: byWording.file, line: byWording.line, value: byWording.ref })];
  const folders = SPEC_DIRS.filter((d) => stat(root, d)?.isDirectory() && holdsSpecs(root, d));
  return [item("specs-not-declared", {}, folders.map((d) => seenIn(`${d}/`)))];
}

// ─── Commands ───────────────────────────────────────────────────────────────

/** The package.json script a command runs, or null when it runs something else. */
function scriptOf(cmd, pkg) {
  const [tool, verb, name] = cmd.split(/\s+/);
  if (WORKSPACE_FLAGS.test(cmd) || !verb) return null;
  if (tool === "npm") {
    if (["test", "t", "tst"].includes(verb)) return "test";
    return ["run", "run-script", "rr"].includes(verb) ? (name ?? null) : null;
  }
  if (!["pnpm", "yarn", "bun"].includes(tool)) return null;
  if (tool === "bun" && verb === "test") return null; // Bun's own test runner
  const script = verb === "run" ? name : !verb.startsWith("-") && !PKG_MANAGER_BUILTINS.has(verb) ? verb : null;
  if (!script) return null;
  // Without a script of that name, these also run a tool installed by a dependency.
  const installed = RUNNERS.has(script) || [pkg?.dependencies, pkg?.devDependencies].some((d) => d && Object.hasOwn(d, script));
  return installed && !hasScript(pkg, script) ? null : script;
}

const hasScript = (pkg, name) => Object.hasOwn(pkg?.scripts ?? {}, name) && typeof pkg.scripts[name] === "string";

function checkCommands(ctx) {
  const { pkg, absent } = ctx.package;
  return unique(ctx.own.commands, "cmd").flatMap((d) => {
    const at = { file: d.file, line: d.line, value: d.cmd };
    if (NOT_A_RUN.test(d.cmd) || !(TEST_WORDS.test(d.cmd) || LINT_WORDS.test(d.cmd))) return item("other-command", at);
    const script = scriptOf(d.cmd, pkg);
    if (!script) return item("tool-command", at);
    if (absent) return item("no-package-json", at);
    if (!pkg) return []; // unreadable or not valid JSON: checkReading says so
    if (!hasScript(pkg, script)) return item("missing-script", at, [seenIn("package.json")]);
    if (NPM_PLACEHOLDER.test(pkg.scripts[script].trim())) {
      return item("placeholder-script", at, [seenIn("package.json", pkg.scripts[script])]);
    }
    return found("scripts", script);
  });
}

function checkDeclared(ctx) {
  const declares = (words) => ctx.all.commands.some((d) => words.test(d.cmd) && !NOT_A_RUN.test(d.cmd));
  const items = [];
  if (!declares(TEST_WORDS)) items.push(item("tests-not-declared", {}, findTests(ctx)));
  if (!declares(LINT_WORDS)) items.push(item("linter-not-declared", {}, findLinter(ctx)));
  return items;
}

/** How this repository seems to run its tests, for whoever writes it down. */
function findTests({ root, package: { pkg } }) {
  const scripts = Object.keys(pkg?.scripts ?? {})
    .filter((n) => (n === "test" || n.startsWith("test:")) && hasScript(pkg, n) && !NPM_PLACEHOLDER.test(pkg.scripts[n].trim()))
    .map((n) => seenIn("package.json", n));
  const targets = ["Makefile", "justfile"]
    .filter((f) => /^test\s*:/m.test(readText(root, f).text ?? ""))
    .map((f) => seenIn(f, "test"));
  if (scripts.length + targets.length > 0) return [...scripts, ...targets].slice(0, 5);
  return filesIn(root, ".", (f) => TEST_FILES.some((re) => re.test(f)), 1).map((f) => seenIn(f));
}

function findLinter({ root, package: { pkg } }) {
  if (hasScript(pkg, "lint")) return [seenIn("package.json", "lint")];
  const file = LINTER_FILES.find((f) => stat(root, f)?.isFile());
  if (file) return [seenIn(file)];
  if (pkg?.eslintConfig) return [seenIn("package.json", "eslintConfig")];
  const tool = readText(root, "pyproject.toml").text?.match(PYPROJECT_LINTERS)?.[1];
  return tool ? [seenIn("pyproject.toml", tool)] : [];
}

// ─── All together ───────────────────────────────────────────────────────────

/** @returns {{verified: {paths, scripts, specs}, problems: object[], questions: object[], notChecked: object[]}} */
export function inspect(root) {
  const ctx = context(root);
  const items = checkReading(ctx);
  if (ctx.instructions.files.some((f) => f.text.trim())) {
    items.push(...checkPaths(ctx), ...checkSpecs(ctx), ...checkCommands(ctx), ...checkDeclared(ctx));
  } else {
    items.push(item("no-instructions", {}));
  }
  const of = (kind) => items.filter((i) => i.code && CODES[i.code].kind === kind);
  const count = (what) => new Set(items.filter((i) => i.found === what).map((i) => i.value)).size;
  const questions = of("question");
  // One fact, one result: a spec folder that is asked about is not also "not checked".
  const asked = new Set(questions.map((q) => `${q.file}:${q.line}:${q.value}`));
  return {
    verified: { paths: count("paths"), scripts: count("scripts"), specs: count("specs") },
    problems: of("problem"),
    questions,
    notChecked: of("not checked").filter((i) => !asked.has(`${i.file}:${i.line}:${i.value}`)),
  };
}
