#!/usr/bin/env node
// The route for changes in this repository (specs/0005-the-route.md, docs/route.md).
// It does not ship: unlike src/, it may run git and the tests.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const STATES = ["pending", "active", "review", "done"];
const SECTIONS = ["Why", "Success criteria", "Out of scope", "Decisions"];
const FIRST_ON_ROUTE = 4; // specs 0001 to 0003 came before it
const APPROVAL = /^@[\w-]+ \d{4}-\d{2}-\d{2}$/;
const DO = {
  pending: "Finish the draft, show it to the owner and stop. Write no code until the owner approves it.",
  active: "Build this part: failing test first, then the code. Tick each criterion with its proof. When the part is done, open its pull request and stop.",
  review: "Open the pull request and stop. The owner reviews and merges it.",
};

// ─── Specs ──────────────────────────────────────────────────────────────────

/** One spec file: its front matter, sections and criteria. */
function parseSpec(root, name) {
  const text = fs.readFileSync(path.join(root, "specs", name), "utf8").replaceAll("\r\n", "\n");
  const [, head = "", body = text] = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
  const meta = Object.fromEntries(
    [...head.matchAll(/^(\w+):\s*(.*?)\s*$/gm)].map(([, k, v]) => [k, v.replace(/^"(.*)"$/, "$1")]),
  );
  const sections = Object.fromEntries(
    body.split(/^## /m).slice(1).map((s) => [s.split("\n", 1)[0].trim(), s.slice(s.indexOf("\n") + 1).trim()]),
  );
  return { name, file: `specs/${name}`, number: name.slice(0, 4), meta, body, sections, criteria: criteriaOf(sections["Success criteria"] ?? "") };
}

/** Checklist items, each with the part (### heading) it belongs to; wrapped lines are joined. */
function criteriaOf(section) {
  const items = [];
  let part = "";
  let open = false;
  for (const line of section.split("\n")) {
    const item = line.match(/^- \[([ x])\] (.*)/);
    if (line.startsWith("### ")) part = line.slice(4).trim();
    if (item) items.push({ part, done: item[1] === "x", text: item[2] });
    else if (open && /^\s+\S/.test(line)) items.at(-1).text += ` ${line.trim()}`;
    open = Boolean(item) || (open && /^\s+\S/.test(line));
  }
  return items;
}

function readSpecs(root) {
  const dir = path.join(root, "specs");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /^\d{4}-.*\.md$/.test(f)).sort().map((f) => parseSpec(root, f));
}

function proofProblem(root, text) {
  const proof = text.match(/Proof: (?:`([^`]+)`|(@[\w-]+ \d{4}-\d{2}-\d{2}))/);
  if (!proof) return "is ticked without a proof";
  if (proof[2]) return null;
  const full = path.resolve(root, proof[1]);
  if (path.relative(root, full).startsWith("..")) return `has a proof outside the repository: ${proof[1]}`;
  return fs.statSync(full, { throwIfNoEntry: false })?.isFile() ? null : `has a proof that does not exist: ${proof[1]}`;
}

function specProblems(root, spec) {
  const { meta, sections, criteria, body } = spec;
  const out = [];
  const superseded = /^superseded by \d{4}$/.test(meta.status ?? "");
  if (!STATES.includes(meta.status) && !superseded) out.push(`status must be ${STATES.join(", ")} or "superseded by NNNN"`);
  if (superseded || Number(spec.number) < FIRST_ON_ROUTE) return out;

  if (!/^@[\w-]+$/.test(meta.owner ?? "")) out.push("owner must be a @user");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date ?? "")) out.push("date must be YYYY-MM-DD");
  for (const s of SECTIONS) if (!sections[s]) out.push(`section "${s}" is missing or empty`);
  if (sections["Success criteria"] && criteria.length === 0) out.push("there are no criteria (- [ ] …)");
  for (const line of (sections["Success criteria"] ?? "").split("\n")) {
    if (/^\s*(?:[-*+]|\d+[.)])\s+\[.?\]/.test(line) && !/^- \[[ x]\] /.test(line)) {
      out.push(`write each checkbox as "- [ ] " or "- [x] " at the start of the line: ${line.trim().slice(0, 60)}`);
    }
  }
  const prose = body.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
  const placeholder = prose.match(/\b(TODO|TBD|FIXME)\b|\?\?\?|YYYY-MM-DD/);
  if (placeholder) out.push(`placeholder text: ${placeholder[0]}`);
  if (["active", "review", "done"].includes(meta.status) && !APPROVAL.test(meta.approved ?? "")) {
    out.push(`${meta.status} needs approved: "@user YYYY-MM-DD"`);
  }
  const open = criteria.filter((c) => !c.done).length;
  if (["review", "done"].includes(meta.status) && open > 0) out.push(`${meta.status} with ${open} open criteria`);
  for (const c of criteria.filter((c) => c.done)) {
    const problem = proofProblem(root, c.text);
    if (problem) out.push(`"${c.text.slice(0, 60)}" ${problem}`);
  }
  return out;
}

/** @returns {{file: string, message: string}[]} */
export function lintSpecs(root) {
  const specs = readSpecs(root);
  const problems = specs.flatMap((s) => specProblems(root, s).map((message) => ({ file: s.file, message })));
  const active = specs.filter((s) => s.meta.status === "active");
  for (const s of active.slice(1)) problems.push({ file: s.file, message: `only one active spec at a time: ${active[0].file} is active` });
  return problems;
}

// ─── Next step ──────────────────────────────────────────────────────────────

const tryGit = (root, ...args) => {
  const r = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
};

/** The status a spec had in another commit, or undefined. */
const statusAt = (root, ref, file) => tryGit(root, "show", `${ref}:${file}`)?.match(/^status:\s*(.*?)\s*$/m)?.[1];

function placeWarning(root) {
  // Empty only at the top of a repository: a folder inside another one is not this one.
  // Comparing paths instead fails on Windows, where a folder can have two names.
  if (tryGit(root, "rev-parse", "--show-cdup") !== "") return [];
  const branch = tryGit(root, "branch", "--show-current");
  if (branch && branch !== "main") return [];
  return [`You are ${branch ? "on main" : "on no branch"}. Work in a place of your own: npm run route -- start <name>`, ""];
}

/** What an agent should do now, as text. */
export function nextStep(root) {
  const specs = readSpecs(root);
  const lines = placeWarning(root);
  const merged = specs.filter((s) => s.meta.status === "review" && statusAt(root, "origin/main", s.file) === "review");
  for (const s of merged) lines.push(`${s.file} is merged: set its status to done in your next commit.`, "");
  const spec = ["active", "review", "pending"].map((st) => specs.find((s) => s.meta.status === st && !merged.includes(s))).find(Boolean);
  if (!spec) return [...lines, "No spec in progress. Copy specs/TEMPLATE.md to the next number and draft it with the owner."].join("\n");

  const { status, approved } = spec.meta;
  lines.push(`${spec.file} is ${status}${approved ? `, approved by ${approved}` : ""}.`);
  if (status === "active") {
    const part = spec.criteria.find((c) => !c.done)?.part;
    const open = spec.criteria.filter((c) => !c.done && c.part === part);
    if (open.length === 0) return [...lines, "Every criterion is ticked. Set its status to review."].join("\n");
    lines.push("", part ? `Next, ${part}` : "Next:", ...open.map((c) => `  - ${c.text}`), "");
  }
  return [...lines, DO[status], "How each step works: docs/route.md"].join("\n");
}

// ─── A place for each change ────────────────────────────────────────────────

const WORKTREES = ".worktrees";

/** The main checkout, also when called from one of its worktrees. */
function mainCheckout(root) {
  return path.dirname(tryGit(root, "rev-parse", "--path-format=absolute", "--git-common-dir"));
}

export function start(root, name) {
  const fail = (line) => ({ ok: false, lines: [line] });
  if (!/^[a-z0-9][a-z0-9.-]*$/i.test(name ?? "") || name === "main") return fail("Give a name with letters, numbers, dots or dashes, e.g. fix-paths.");
  const dir = path.join(mainCheckout(root), WORKTREES, name);
  const taken = ["heads", "remotes/origin"].some((r) => tryGit(root, "rev-parse", "--verify", "-q", `refs/${r}/${name}`));
  if (fs.existsSync(dir) || taken) return fail(`"${name}" is already taken.`);
  const asked = tryGit(root, "fetch", "-q", "origin") !== null;
  const r = spawnSync("git", ["worktree", "add", "-q", "--no-track", "-b", name, dir, "origin/main"], { cwd: root, encoding: "utf8" });
  if (r.status !== 0) return fail(r.stderr.trim());
  const lines = [`Branch ${name}, from origin/main.`, `Work in ${WORKTREES}/${name}, and only there:`, `  cd "${dir}"`, "  npm ci"];
  if (!asked) lines.push("", "It could not ask the server for changes, so this start may be old.");
  const waiting = finished(root).filter((copy) => copy.branch !== name).length;
  if (waiting > 0) lines.push("", `${waiting} finished work ${waiting === 1 ? "copy is" : "copies are"} waiting to be removed: npm run route -- tidy`);
  return { ok: true, lines };
}

/** The work copies that are merged, or empty, with nothing uncommitted. */
function finished(root) {
  const blocks = (tryGit(root, "worktree", "list", "--porcelain") ?? "").split(/\n\n+/).slice(1);
  return blocks
    .map((block) => ({ dir: block.match(/^worktree (.*)$/m)?.[1], branch: block.match(/^branch refs\/heads\/(.*)$/m)?.[1] }))
    .filter(({ dir, branch }) => dir && branch && fs.existsSync(dir) && tryGit(root, "merge-base", "--is-ancestor", branch, "origin/main") !== null && tryGit(dir, "status", "--porcelain") === "");
}

export function tidy(root) {
  // -D, because -d compares with the local main, which may be behind.
  const lines = finished(root).map(({ dir, branch }) => `git worktree remove "${dir}" && git branch -D "${branch}"`);
  return { ok: true, lines: lines.length > 0 ? ["Merged or empty, with nothing uncommitted. Check nobody is using them, then run:", ...lines] : ["Nothing to tidy."] };
}

// ─── Gate ───────────────────────────────────────────────────────────────────

/** Runs one test file in `cwd`; true when it passes. */
function passes(cwd, file) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // set when the gate itself runs under node --test
  return spawnSync(process.execPath, ["--test", file], { cwd, env, stdio: "ignore", timeout: 120_000 }).status === 0;
}

/** Checks the committed changes since `base`. Works on copies, never on this folder. */
export function gate(root, base) {
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const lines = [];
  const done = (ok, line) => ({ ok, lines: [...lines, line] });
  const from = git("merge-base", base, "HEAD");
  const changed = (...args) => git("diff", "--name-only", "--no-renames", "-z", ...args, from, "HEAD").split("\0").filter(Boolean);

  if (!changed().some((f) => /^(src|bin)\//.test(f))) return done(true, "Nothing in src/ or bin/ changed.");
  const messages = git("log", "--format=%B", `${from}..HEAD`);
  const exception = (key) => messages.match(new RegExp(`^${key}:[ \\t]*(\\S.*)$`, "m"))?.[1];

  const noSpec = exception("No-spec");
  const numbers = [...new Set([...messages.matchAll(/^Spec: *(\d{4})[ \t]*$/gm)].map((m) => m[1]))];
  if (numbers.length > 0) {
    const specs = readSpecs(root);
    for (const n of numbers) {
      const spec = specs.find((s) => s.number === n);
      if (!spec) return done(false, `Spec ${n} does not exist.`);
      if (!["active", "review", "done"].includes(spec.meta.status) || !APPROVAL.test(spec.meta.approved ?? "")) {
        return done(false, `${spec.file} is ${spec.meta.status}: it needs approval before code.`);
      }
      if (statusAt(root, from, spec.file) === "done") return done(false, `${spec.file} was already done: a new change needs its own spec.`);
      lines.push(`Spec: ${spec.file}`);
    }
  } else if (noSpec) lines.push(`Exception, no spec: ${noSpec}`);
  else return done(false, 'Code changed and no commit names its spec. Add a line "Spec: NNNN", or "No-spec: reason".');

  const TEST = /^test\/[^/]+\.test\.js$/; // the ones npm test runs
  const tests = changed("--diff-filter=d").filter((f) => TEST.test(f));
  const deleted = changed("--diff-filter=D").filter((f) => TEST.test(f));
  if (deleted.length > 0) lines.push(`Deleted tests, for whoever merges to look at: ${deleted.join(", ")}`);
  const noTest = exception("No-test");
  if (noTest) return done(true, `Exception, no failing test: ${noTest}`);
  if (tests.length === 0) return done(false, 'Code changed and no test did. Add a test that fails on the old code, or a line "No-test: reason".');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "route-gate-"));
  try {
    const copy = (name, commit) => {
      const dir = path.join(tmp, name);
      git("clone", "-q", "--shared", "--no-checkout", root, dir);
      execFileSync("git", ["checkout", "-q", "--detach", commit], { cwd: dir, stdio: "ignore" });
      return dir;
    };
    const head = git("rev-parse", "HEAD");
    const after = copy("new", head);
    const before = copy("old", head);
    // The old code with the new tests: everything as it is now, except what ships.
    for (const dir of ["src", "bin"]) {
      fs.rmSync(path.join(before, dir), { recursive: true, force: true });
      if (git("ls-tree", from, dir)) execFileSync("git", ["checkout", "-q", from, "--", dir], { cwd: before, stdio: "ignore" });
    }
    const broken = tests.filter((t) => !passes(after, t));
    if (broken.length > 0) return done(false, `Fails on the new code: ${broken.join(", ")}`);
    const red = tests.filter((t) => !passes(before, t));
    if (red.length === 0) return done(false, `The changed tests already passed on the old code, so they do not test this change: ${tests.join(", ")}`);
    return done(true, `Fails on the old code and passes on the new: ${red.join(", ")}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
  }
}

// ─── Command line ───────────────────────────────────────────────────────────

function main([command, arg]) {
  const root = process.cwd();
  if (!command) return { ok: true, lines: [nextStep(root)] };
  if (command === "check") {
    const problems = lintSpecs(root);
    return { ok: problems.length === 0, lines: problems.length > 0 ? problems.map((p) => `${p.file}: ${p.message}`) : ["Every spec is in order."] };
  }
  if (command === "gate" && arg) return gate(root, arg);
  if (command === "start") return start(root, arg);
  if (command === "tidy") return tidy(root);
  return { ok: false, lines: ["Usage: npm run route [-- check | gate <base> | start <name> | tidy]"] };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { ok, lines } = main(process.argv.slice(2));
  console.log(lines.join("\n"));
  process.exitCode = ok ? 0 : 1;
}
