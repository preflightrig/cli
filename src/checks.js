// The five checks of `preflightrig check` (specs/0002-evidence-based-check.md).
// The repository declares where things are in its agent instructions; each
// check verifies those declarations against the files and returns
//   { status: "verified" | "detected" | "missing", found, evidence[], hint }
// Every check is pure and read-only. Each takes a context built once by
// context(root), or a root path.
import path from "node:path";
import { stat, readText, filesIn } from "./files.js";
import { clip } from "./untrusted.js";
import { readInstructions, extractDeclarations, INSTRUCTION_FILES } from "./instructions.js";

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
export const SPEC_DIRS = SPEC_CONVENTION_NAMES.flatMap((n) => [n, `docs/${n}`]);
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

const TEST_FILE_PATTERNS = [
  ["*.test.* / *.spec.*", /\.(test|spec)\.[cm]?[jt]sx?$/],
  ["__tests__/", /(^|\/)__tests__\//],
  ["test_*.py", /(^|\/)test_[^/]+\.py$/],
  ["*_test.py", /_test\.py$/],
  ["*_test.go", /_test\.go$/],
  ["*_spec.rb", /_spec\.rb$/],
  ["*Test.java / *Tests.cs", /\w(Test|Tests)\.(java|kt|cs|swift)$/],
  ["tests/*.rs", /(^|\/)tests\/[^/]+\.rs$/],
];

const CI_FILES = [".gitlab-ci.yml", ".circleci/config.yml", "azure-pipelines.yml", "bitbucket-pipelines.yml", "Jenkinsfile"];
const CI_TEST_RUN =
  /\b(npm (run )?test|npm t\b|pnpm (run )?test|yarn (run )?test|bun (run )?test|vitest|jest|playwright test|pytest|tox|nox|go test|cargo (test|nextest)|deno test|dotnet test|mvnw? \S*\s*(test|verify)|gradlew? \S*\s*(test|check)|make test|just test|rspec|phpunit)\b/;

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

// `ok` is false only for "missing": a detected item is there, just not declared.
// `found` and `evidence` may carry repository text, cut to a safe length here.
// `hint` is the tool speaking: it must never include a path, command or script
// taken from the repository, which could be an order aimed at an agent.
const result = (status, found, evidence, hint) => ({
  status,
  ok: status !== "missing",
  found: found === null ? null : clip(found),
  evidence: evidence.map(clip),
  hint,
});
const verified = (found, evidence, hint = null) => result("verified", found, evidence, hint);
const detected = (found, evidence, hint) => result("detected", found, evidence, hint);
const missing = (hint, evidence = [], found = null) => result("missing", found, evidence, hint);

function readPackageJson(root) {
  const { text, error } = readText(root, "package.json");
  if (text === null) return { pkg: null, error, missing: !error };
  try {
    return { pkg: JSON.parse(text), error: null };
  } catch {
    return { pkg: null, error: "package.json is not valid JSON." };
  }
}

function readCi(root) {
  const workflows = filesIn(root, ".github/workflows", (f) => /\.ya?ml$/i.test(f), 50);
  return [...workflows, ...CI_FILES]
    .map((rel) => ({ rel, text: readText(root, rel).text }))
    .filter((f) => f.text !== null);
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

/** Everything the checks need, read once. */
export function context(root) {
  const instructions = readInstructions(root);
  return {
    root,
    ignored: gitignored(root),
    ownFiles: new Set(instructions.files.map((f) => f.rel)),
    instructions,
    own: extractDeclarations(instructions.files),
    all: extractDeclarations([...instructions.files, ...instructions.linked]),
    package: readPackageJson(root),
    ci: readCi(root),
  };
}

const ctxOf = (x) => (typeof x === "string" ? context(x) : x);
const where = (d) => `${d.file}:${d.line}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * What a command runs: a package.json script (and whether it exists), or a
 * runner preflightrig cannot verify further.
 */
function resolveCommand(cmd, pkg) {
  const t = cmd.split(/\s+/);
  const scripts = pkg?.scripts ?? {};
  const script = (name) => ({ script: name, exists: typeof scripts[name] === "string" });
  if (WORKSPACE_FLAGS.test(cmd)) return { runner: true };
  if (t[0] === "npm") {
    if (["test", "t", "tst"].includes(t[1])) return script("test");
    if (["run", "run-script", "rr"].includes(t[1]) && t[2]) return script(t[2]);
    return { runner: true };
  }
  if (["pnpm", "yarn", "bun"].includes(t[0])) {
    if (t[1] === "run" && t[2]) return script(t[2]);
    if (t[0] === "bun" && t[1] === "test") return { runner: true };
    if (t[1] && !t[1].startsWith("-") && !PKG_MANAGER_BUILTINS.has(t[1])) return script(t[1]);
    return { runner: true };
  }
  return { runner: true };
}

/** Declared commands matching `words`, split into the ones that hold and the ones that do not. */
function declaredCommands(ctx, words) {
  const ok = [];
  const broken = [];
  const seen = new Set();
  for (const d of ctx.all.commands) {
    if (!words.test(d.cmd) || NOT_A_RUN.test(d.cmd)) continue;
    const key = `${d.file}:${d.line}:${d.cmd}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const r = resolveCommand(d.cmd, ctx.package.pkg);
    const own = ctx.ownFiles.has(d.file);
    if (r.runner || r.exists) ok.push({ ...d, ...r, own });
    // A linked doc may describe another project; only the instructions themselves can be wrong here.
    else if (own) broken.push({ ...d, ...r, own });
  }
  // Prefer what the instructions say over linked docs, and scripts over raw commands.
  ok.sort((a, b) => Number(b.own) - Number(a.own) || Number(Boolean(b.script)) - Number(Boolean(a.script)));
  return { ok, broken };
}

function ciEvidence(ctx, command) {
  for (const { rel, text } of ctx.ci) {
    const lines = text.split("\n");
    const i = lines.findIndex((l) => (command && l.includes(command)) || CI_TEST_RUN.test(l));
    if (i >= 0) return [`runs in CI: ${rel}:${i + 1}`];
  }
  return [];
}

function brokenEvidence(broken) {
  return broken.slice(0, 5).map((b) => `${where(b)} \`${b.cmd}\`: no "${b.script}" script in package.json`);
}

// ─── Agent instructions ────────────────────────────────────────────────────

export function checkAgentInstructions(x) {
  const ctx = ctxOf(x);
  const withText = ctx.instructions.files.filter((f) => f.text.trim());
  if (withText.length > 0) {
    const first = withText[0].rel;
    const found = first.startsWith(".cursor/rules/") ? ".cursor/rules/" : first;
    const evidence = withText
      .slice(0, 3)
      .map((f) => `${f.rel}: ${plural(f.text.replace(/\n+$/, "").split("\n").length, "line")}`);
    if (withText.length > 3) evidence.push(`and ${withText.length - 3} more`);
    if (ctx.instructions.linked.length > 0) evidence.push(`links ${plural(ctx.instructions.linked.length, "doc")}`);
    return verified(found, evidence);
  }
  if (ctx.instructions.unreadable.length > 0) {
    return missing("Fix the permissions of this file so an agent can read it.", [ctx.instructions.unreadable[0]]);
  }
  return missing(
    "Add an AGENTS.md at the root: what the project is, where the specs live, and the commands to test and lint.",
  );
}

// ─── References ─────────────────────────────────────────────────────────────

export function checkReferences(x) {
  const ctx = ctxOf(x);
  if (!ctx.instructions.files.some((f) => f.text.trim())) {
    return missing("Add an AGENTS.md first; then every path it cites is checked here.");
  }
  const seen = new Set();
  const checked = [];
  for (const p of ctx.own.paths) {
    const key = `${p.file}:${p.line}:${p.ref}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // Only paths whose first segment is in the repo: `src/old.ts` is checked
    // when src/ exists; `origin/main` or `@scope/pkg` are not paths here.
    if (!stat(ctx.root, p.ref.split("/")[0])) continue;
    // Not expected to be here: someone else's path, an optional file, or one git ignores.
    if (p.foreign || OPTIONAL.test(p.context) || ctx.ignored(p.ref)) continue;
    checked.push({ ...p, exists: Boolean(stat(ctx.root, p.ref)) });
  }
  const broken = checked.filter((p) => !p.exists);
  const files = [...new Set(checked.map((p) => p.file))].join(", ");
  if (checked.length === 0) return verified("no paths to check", []);
  if (broken.length === 0) {
    return verified(`${plural(checked.length, "path")} cited, all exist`, [`in ${files}`]);
  }
  const evidence = broken.slice(0, 5).map((p) => `${where(p)} ${p.ref}`);
  if (broken.length > 5) evidence.push(`and ${broken.length - 5} more`);
  return missing(
    "Fix or remove these references: an agent that follows them will not find the file.",
    evidence,
    `${broken.length} of ${plural(checked.length, "cited path")} ${checked.length === 1 ? "does" : "do"} not exist`,
  );
}

// ─── Specs ──────────────────────────────────────────────────────────────────

function specFiles(root, rel) {
  if (stat(root, rel)?.isFile()) return /\.mdx?$/i.test(rel) ? [rel] : [];
  return filesIn(root, rel, (f) => /\.mdx?$/i.test(f) && !NOT_SPECS.has(path.posix.basename(f).toLowerCase()), 10000);
}

function specFolderState(root, rel) {
  if (!stat(root, rel)) return "does not exist";
  if (specFiles(root, rel).length > 0) return null;
  const any = filesIn(root, rel, (f) => /\.mdx?$/i.test(f), 1).length > 0;
  return any ? "only README.md, no specs" : "no Markdown files";
}

export function checkSpecs(x) {
  const ctx = ctxOf(x);
  const root = ctx.root;
  const strong = [];
  const candidates = [];
  for (const p of ctx.all.paths) {
    const isFile = /\.mdx?$/i.test(p.ref);
    const parent = path.posix.dirname(p.ref);
    let location = null;
    if (isFile && parent !== "." && SPEC_DIR_NAME.test(path.posix.basename(parent))) location = parent;
    else if (!isFile && SPEC_DIR_NAME.test(path.posix.basename(p.ref))) location = p.ref;
    else if (SPEC_WORDS.test(p.context) && (isFile || stat(root, p.ref)?.isDirectory())) location = p.ref;
    if (!location || INSTRUCTION_FILES.includes(location)) continue;
    const named = SPEC_DIR_NAME.test(path.posix.basename(location));
    candidates.push({ ...p, location, named });
  }

  // Folders named like specs first, then the ones only the wording points to.
  candidates.sort((a, b) => Number(b.named) - Number(a.named));
  for (const c of candidates) {
    const n = specFiles(root, c.location).length;
    if (n > 0) {
      const isDir = stat(root, c.location)?.isDirectory();
      return verified(`${c.location}${isDir ? "/" : ""}`, [`declared in ${where(c)}`, plural(n, "Markdown file")]);
    }
    if (c.named) strong.push(c);
  }
  if (strong.length > 0) {
    const c = strong[0];
    return missing(
      "The instructions point to a place that has no specs. Add one before coding, or fix the path.",
      [`declared in ${where(c)}`, `${c.location}/: ${specFolderState(root, c.location)}`],
    );
  }

  const states = [];
  for (const dir of SPEC_DIRS) {
    if (!stat(root, dir)?.isDirectory()) continue;
    const n = specFiles(root, dir).length;
    if (n > 0) {
      return detected(
        `${dir}/`,
        [plural(n, "Markdown file"), "not named in the agent instructions"],
        `Name it in AGENTS.md so agents find it, e.g. "Specs live in \`${dir}/\`; write one before coding."`,
      );
    }
    states.push(`${dir}/: ${specFolderState(root, dir)}`);
  }
  return missing(
    'Add a spec before coding (success criteria and what is out of scope) and name its folder in AGENTS.md, e.g. "Specs live in `specs/`."',
    states,
  );
}

// ─── Tests ──────────────────────────────────────────────────────────────────

function makeTarget(root, rel, target) {
  const { text } = readText(root, rel);
  return text !== null && new RegExp(`^${target}\\s*:`, "m").test(text);
}

function testFilesByConvention(root) {
  const examples = new Map();
  filesIn(
    root,
    ".",
    (f) => {
      const hit = TEST_FILE_PATTERNS.find(([, re]) => re.test(f));
      if (hit && !examples.has(hit[0])) examples.set(hit[0], f);
      return Boolean(hit);
    },
    200,
  );
  return [...examples].map(([label, example]) => `${label}, e.g. ${example}`);
}

export function checkTests(x) {
  const ctx = ctxOf(x);
  const root = ctx.root;
  const { pkg, error } = ctx.package;
  const { ok, broken } = declaredCommands(ctx, TEST_WORDS);

  if (broken.length > 0) {
    return missing(
      "The instructions name a test command that does not exist. Fix the command or add the script it runs.",
      brokenEvidence(broken),
    );
  }
  if (ok.length > 0) {
    const d = ok[0];
    const evidence = [`declared in ${where(d)}`];
    if (d.script) evidence.push(`script: ${pkg.scripts[d.script]}`);
    return verified(d.cmd, [...evidence, ...ciEvidence(ctx, d.cmd)]);
  }

  const script = pkg?.scripts?.test;
  const placeholder = typeof script === "string" && NPM_PLACEHOLDER.test(script.trim());
  const notDeclared = "not named in the agent instructions; agents try it by default";
  if (typeof script === "string" && script.trim() && !placeholder) {
    return verified("npm test", [`package.json "test": ${script}`, notDeclared, ...ciEvidence(ctx, "test")]);
  }
  const goTests = stat(root, "go.mod") && filesIn(root, ".", (f) => f.endsWith("_test.go"), 1).length > 0;
  if (goTests) return verified("go test ./...", ["go.mod and *_test.go files", notDeclared, ...ciEvidence(ctx, "go test")]);
  if (stat(root, "Cargo.toml") && filesIn(root, "tests", (f) => f.endsWith(".rs"), 1).length > 0) {
    return verified("cargo test", ["Cargo.toml and tests/*.rs", notDeclared, ...ciEvidence(ctx, "cargo test")]);
  }
  for (const [file, cmd] of [
    ["Makefile", "make test"],
    ["justfile", "just test"],
  ]) {
    if (makeTarget(root, file, "test")) return verified(cmd, [`${file} has a "test" target`, notDeclared]);
  }
  const deno = readText(root, "deno.json").text;
  if (deno && /"test"\s*:/.test(deno)) return verified("deno task test", ['deno.json has a "test" task', notDeclared]);

  if (error) return missing(`${error} Fix it so the test script can be read.`);
  if (placeholder) {
    return missing('The "test" script is the npm init placeholder. Replace it with a real test runner, e.g. "node --test".', [
      `package.json "test": ${script}`,
    ]);
  }
  const partial = Object.keys(pkg?.scripts ?? {}).filter((n) => n.startsWith("test:"));
  if (partial.length > 0) {
    const shown = partial.slice(0, 3).join(", ") + (partial.length > 3 ? ` and ${partial.length - 3} more` : "");
    return detected(
      shown,
      [`package.json has ${plural(partial.length, "test:* script")} and no "test"`, ...ciEvidence(ctx, partial[0])],
      'Name the test commands in AGENTS.md, e.g. "Run `npm run test:unit` before every commit", or add a "test" script that runs them.',
    );
  }
  const files = testFilesByConvention(root);
  if (files.length > 0) {
    return detected(
      "test files",
      [...files.slice(0, 3), "no test command found", ...ciEvidence(ctx)],
      'Name the command that runs them in AGENTS.md, e.g. "Run tests with `pytest`" or "`go test ./...`".',
    );
  }
  return missing(
    'Add tests and name the command in AGENTS.md, e.g. "Run tests with `npm test`" (or `pytest`, `go test ./...`, `cargo test`).',
  );
}

// ─── Linter ─────────────────────────────────────────────────────────────────

function linterConfig(ctx) {
  const file = LINTER_FILES.find((f) => stat(ctx.root, f)?.isFile());
  if (file) return file;
  if (ctx.package.pkg?.eslintConfig) return 'package.json "eslintConfig"';
  const pyproject = readText(ctx.root, "pyproject.toml").text;
  if (pyproject && PYPROJECT_LINTERS.test(pyproject)) return `pyproject.toml [tool.${pyproject.match(PYPROJECT_LINTERS)[1]}]`;
  return null;
}

export function checkLinter(x) {
  const ctx = ctxOf(x);
  const config = linterConfig(ctx);
  const configEvidence = config ? [`config: ${config}`] : [];
  const { ok, broken } = declaredCommands(ctx, LINT_WORDS);

  if (broken.length > 0) {
    return missing(
      "The instructions name a lint command that does not exist. Fix the command or add the script it runs.",
      brokenEvidence(broken),
    );
  }
  if (ok.length > 0) return verified(ok[0].cmd, [`declared in ${where(ok[0])}`, ...configEvidence]);
  const lint = ctx.package.pkg?.scripts?.lint;
  if (typeof lint === "string" && lint.trim()) {
    return verified("npm run lint", [`package.json "lint": ${lint}`, ...configEvidence]);
  }
  if (config) {
    return detected(
      config,
      ["no lint command found"],
      'Name the lint command in AGENTS.md, e.g. "Run `npm run lint` before every commit", so the agent gets the same feedback you do.',
    );
  }
  return missing(
    'Add a linter (ESLint, Biome, Ruff, golangci-lint…) and name its command in AGENTS.md, e.g. "Run `npm run lint`."',
  );
}

export const CHECKS = [
  { id: "agent-instructions", title: "Agent instructions", run: checkAgentInstructions },
  { id: "references", title: "References", run: checkReferences },
  { id: "specs", title: "Specs", run: checkSpecs },
  { id: "tests", title: "Tests", run: checkTests },
  { id: "linter", title: "Linter", run: checkLinter },
];

export function runChecks(root) {
  const ctx = context(root);
  return CHECKS.map(({ id, title, run }) => {
    const r = run(ctx);
    return { id, title, status: r.status, ok: r.ok, found: r.found, evidence: r.evidence, hint: r.hint };
  });
}
