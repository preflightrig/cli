// What `preflightrig check` finds (specs/0004-check-for-agents.md). The
// repository declares where things are in its agent instructions; each check
// compares some of those declarations with the files. It takes a context built
// once and returns items: { code, file, line, value, also[], evidence[] }.
// src/codes.js says what each code means. Everything here only reads.
import path from "node:path";
import { startReading, insideRepo, stat, readText, filesIn, namesIn, indexNames, whyMissing, exists, isFolderInAnyCase, onDisk, realPlace, sameName, stem } from "./files.js";
import { gitignored, inSubmodule } from "./ignore.js";
import { lineBefore, textBefore } from "./diff.js";
import { isWritten, makefileIn, mayBe, readMakefile, targetsOf } from "./make.js";
import { alwaysLoaded } from "./loaded.js";
import { Past } from "./past.js";
import { clip } from "./untrusted.js";
import { CODES, GROUP_OF, PATHS_NOT_READ } from "./codes.js";
import { readInstructions, extractDeclarations, longLines, placesOf, INSTRUCTION_FILES } from "./instructions.js";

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
const LINT_WORDS = /\b(lint|eslint|biome|oxlint|xo|ruff|flake8|pylint|golangci-lint|clippy|rubocop|stylelint|ktlint|swiftlint|go vet|gofmt|(dotnet|cargo) (format|fmt)|tsc|mypy|pyright)\b/i;
const OPTIONAL = /\b(if present|if it exists|optional|local[- ]only|not committed|gitignored)\b/i;
const NOT_A_RUN = new Set(["install", "add", "remove", "show-report", "codegen", "init", "create"]);
const isRun = (cmd, words) => words.test(cmd) && !cmd.split(/\s+/).some((t) => NOT_A_RUN.has(t));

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
const WORKSPACE_FLAGS = /(^|\s)(-r|--recursive|--filter|-F|-C|--dir|--cwd|-ws?|--workspace|--workspaces|--prefix|workspace|workspaces)(\s|=|$)/;

/** One result. The values may be repository text, so they are cut to a safe length. */
const item = (code, { file = null, line = null, value = null }, evidence = []) => ({
  code,
  file,
  line,
  value: value === null ? null : clip(value),
  also: [],
  evidence,
});
const seenIn = (file, value = null) => ({ file, line: null, value: value === null ? null : clip(value) });
/** Something named in the instructions and found there. Counted, not listed. */
const found = (what, value) => ({ found: what, value });

function readPackageJson(root, rel = "package.json") {
  const { text, error, isCut } = readText(root, rel);
  if (text === null) return { pkg: null, unreadable: error, absent: !error };
  if (isCut) return { pkg: null, isCut };
  const pkg = parsePackage(text);
  return pkg ? { pkg } : { pkg: null, invalid: true };
}

function parsePackage(text) {
  try {
    const pkg = JSON.parse(text);
    return pkg && typeof pkg === "object" && !Array.isArray(pkg) ? pkg : null;
  } catch {
    return null;
  }
}

/** Everything the checks need, read once. `own` leaves out linked documents. */
function context(root, isAboutScripts = false) {
  const instructions = readInstructions(root);
  const linked = extractDeclarations(instructions.linked);
  const own = extractDeclarations(instructions.files);
  const ignored = gitignored(root, true);
  const isLeftOut = gitignored(root);
  const isInSubmodule = inSubmodule(root);
  const real = new Map();
  const inside = new Map();
  /** False when the folder has nothing with the first name of the path. It saves most of the work. */
  const mayHave = (folder, to) => {
    if (!inside.has(folder)) inside.set(folder, new Set(namesIn(root, folder).map((name) => name.normalize("NFC"))));
    const first = to.split("/", 1)[0];
    return first.startsWith(".") || inside.get(folder).has(first);
  };
  /** The folder with its real name, or null when it is not one of the repository. */
  const realFolder = (folder, to) => {
    if (!mayHave(folder, to)) return null;
    const rel = path.posix.join(folder, to);
    if (!real.has(rel)) {
      const isFolder = insideRepo(rel) && exists(root, rel) && Boolean(stat(root, rel)?.isDirectory()) && !ignored(rel, true) && !isInSubmodule(rel);
      real.set(rel, rel === "." ? rel : isFolder ? realPlace(root, rel) : null);
    }
    return real.get(rel);
  };
  for (const d of [...own.paths, ...own.commands, ...linked.paths, ...linked.commands]) {
    if (d.cd) settleFolder(d, instructions.from(d.file).folders, realFolder);
  }

  return {
    root,
    isAboutScripts,
    instructions,
    own,
    others: own.others,
    all: { paths: [...own.paths, ...linked.paths], commands: [...own.commands, ...linked.commands] },
    saidIn: new Map(), // the declaration of a result, when it follows a `cd`
    ignored,
    isLeftOut,
    inSubmodule: isInSubmodule,
    package: readPackageJson(root),
    packagesRead: new Map(),
    makefilesRead: new Map(),
  };
}

/** Gives a line after a `cd` the folders it may run in, or `elsewhere` when they are not known. */
function settleFolder(d, folders, realFolder) {
  const ways = (d.cd.to ?? []).flatMap((to) => folders.map((folder) => realFolder(folder, to)));
  const to = [...new Set(ways)].filter((rel) => rel !== null);
  if (to.length === 0) d.elsewhere = true;
  else d.folders = d.cd.mayRestart ? [...new Set([...to, ...folders])] : to;
}

/** Where a path of a line can be, and the folders whose package.json it may mean. */
const placesFor = (ctx, p) =>
  p.folders ? p.folders.map((folder) => path.posix.join(folder, p.ref)) : placesOf(p, ctx.instructions.from(p.file));
const foldersOf = (ctx, d) => d.folders ?? ctx.instructions.from(d.file).folders;

/** A folder and those above it, up to the root. */
const andAbove = (folder) => (folder === "." ? ["."] : [folder, ...andAbove(path.posix.dirname(folder))]);
const packageIn = (folder) => path.posix.join(folder, "package.json");

/** The package.json files a declaration may speak of, nearest first: { rel, pkg, unreadable, invalid, isCut }. */
function packagesOf(ctx, d) {
  const readIn = (folder) => {
    const rel = packageIn(folder);
    if (!ctx.packagesRead.has(rel)) ctx.packagesRead.set(rel, { rel, ...(folder === "." ? ctx.package : readPackageJson(ctx.root, rel)) });
    const read = ctx.packagesRead.get(rel);
    return read.absent ? [] : [read];
  };
  if (!d.folders) return foldersOf(ctx, d).flatMap(readIn);
  // After a `cd`, npm takes the first one from there up.
  const first = d.folders.flatMap((folder) => {
    for (const above of andAbove(folder)) {
      const read = readIn(above);
      if (read.length > 0) return read;
    }
    return [];
  });
  return [...new Set(first)];
}

/** What to call a command in a result: with its folder, from the root. */
const commandOf = (d) => (d.folders && d.folders[0] !== "." ? `cd ${d.folders[0]} && ${d.cmd}` : d.cmd);

/** Keeps where each result comes from, to know later which files it is about. */
const keepPlace = (ctx, d, results) => {
  if (d.folders) for (const i of [results].flat()) ctx.saidIn.set(i, d);
  return results;
};

/** Without repeats on the same line. `nameOf` says what to compare. */
function unique(declarations, nameOf) {
  const seen = new Set();
  return declarations.filter((d) => {
    const id = `${d.file}:${d.line}:${nameOf(d)}`;
    return !seen.has(id) && seen.add(id);
  });
}

// ─── Reading ────────────────────────────────────────────────────────────────

/** What was not read, or not understood. */
function checkReading(ctx) {
  const { unreadable: noAccess, cut, unread, skippedDocs, files, linked } = ctx.instructions;
  const items = noAccess.map(({ file, reason }) => item("unreadable-file", { file }, [seenIn(file, reason)]));
  for (const d of [{ file: "AGENTS.md" }, ...ctx.own.commands]) packagesOf(ctx, d);
  for (const { rel: file, unreadable, invalid, isCut } of ctx.packagesRead.values()) {
    if (unreadable) items.push(item("unreadable-file", { file }, [seenIn(file, unreadable)]));
    if (invalid) items.push(item("invalid-json", { file }));
    if (isCut) items.push(item("large-file", { file }));
  }
  for (const file of cut) items.push(item("large-file", { file }));
  for (const file of unread) items.push(item("unread-instructions", { file }));
  if (skippedDocs > 0) items.push(item("too-many-files", { value: String(skippedDocs) }));
  for (const { file, line } of longLines(files)) items.push(item("long-line", { file, line }));
  for (const { code, file, line, value } of ctx.others) items.push(item(code, { file, line, value }));
  for (const { rel, from } of linked) items.push(item("linked-doc", { file: rel }, [from]));
  return items;
}

// ─── Paths ──────────────────────────────────────────────────────────────────

// A name that no rule of a .gitignore is written for.
const ANY_NAME = "preflightrig any name";
const MOUNT = /\(bind\)|\bbind[- ]mount|\b(docker|named) volume/i;
// Documents that many folders have, cited as a kind of file.
const KINDS = new Set(["SKILL.md"]);

// Reasons that come from the wording of the line, not from the files.
/** Reasons that only count for a path that is nowhere. */
const LOOK_FIRST = new Set(["ignored-by-git", "negated-line", "later-path"]);
const WORDS_ONLY = new Set(["negated-line", "optional-path", "later-path", "other-repository", "other-folder"]);

/** Why a cited path is not expected to be here, as a code, or null. */
function excuse(ctx, p) {
  if (p.elsewhere) return "other-folder";
  if (p.foreign) return "other-repository";
  const places = placesFor(ctx, p);
  if (places.some(ctx.inSubmodule)) return "submodule-path";
  // "in `other-repo`", when nothing here has that name.
  if (p.within && !exists(ctx.root, p.within) && byName(ctx, p.within).length === 0) return "other-repository";
  if (OPTIONAL.test(p.context)) return "optional-path";
  const isFolder = p.isDir || !hasExtension(p.ref);
  // `data/*` ignores all that is in data/, so git cannot have the folder.
  if (places.some((ref) => ctx.ignored(ref, isFolder) || (isFolder && ctx.ignored(`${ref}/${ANY_NAME}`)))) return "ignored-by-git";
  if (places.some((ref) => whyMissing(ctx.root, ref) === "unreadable")) return "unreadable-path";
  if (p.negated) return "negated-line";
  if (p.optional || /\.local(\.|$)/.test(p.ref)) return "optional-path";
  if (p.later || p.planned || (isFolder && (p.newOnesGo || MOUNT.test(p.context)))) return "later-path";
  if (p.moved) return "other-folder";
  return null;
}

/** Everything in the repository with that name, read the first time something is not where it should be. */
function byName(ctx, name) {
  return (indexOf(ctx).get(stem(name)) ?? []).filter((rel) => sameName(path.posix.basename(rel), name));
}
const indexOf = (ctx) => (ctx.index ??= indexNames(ctx.root));

const MAX_SPLIT = 1000; // paths with spaces: each word may be where another path starts
const MAX_SHORT = 5; // pieces
const MAX_LOOKS = 300; // short paths: each one is compared with every name

/** The places that end like a path that is not where it is written. `docs…/plan.md` says how it begins and ends. */
function endingLike(ctx, p) {
  const ref = p.ref.normalize("NFC");
  if (!p.isShort) {
    ctx.endings ??= new Map();
    if (!ctx.endings.has(ref)) {
      const end = (p.tail ?? p.ref).normalize("NFC");
      const isIt = (rel) => rel.endsWith(`/${end}`) || (p.isEnd && rel === end);
      ctx.endings.set(ref, byName(ctx, path.posix.basename(end)).filter((rel) => isIt(rel.normalize("NFC"))));
    }
    return ctx.endings.get(ref);
  }
  ctx.shortSeen ??= new Map();
  if (!ctx.shortSeen.has(ref)) ctx.shortSeen.set(ref, ctx.shortSeen.size < MAX_LOOKS ? matching(ctx, ref) : []);
  return ctx.shortSeen.get(ref);
}

function matching(ctx, ref) {
  const pieces = ref.split("…");
  if (pieces.length > MAX_SHORT || pieces[0].length < 2) return [];
  const last = pieces.pop();
  const fits = (rel) => {
    let at = rel.startsWith(pieces[0]) ? 0 : rel.indexOf(`/${pieces[0]}`);
    if (at < 0 || !rel.endsWith(last)) return false;
    for (const piece of pieces) {
      at = rel.indexOf(piece, at);
      if (at < 0) return false;
      at += piece.length;
    }
    return at <= rel.length - last.length;
  };
  ctx.everything ??= [...indexOf(ctx).values()].flat().map((rel) => ({ rel, name: rel.normalize("NFC") }));
  const all = ctx.everything.filter(({ name }) => fits(name)).map(({ rel }) => rel);
  if (last) return all;
  // `Plan…` is the folder "Plan of 2026", not also all that is in it.
  const has = new Set(all);
  return all.filter((rel) => !andAbove(path.posix.dirname(rel)).some((above) => has.has(above)));
}

/** The repository inside this one that has a path, or undefined. */
const nestedOf = (ctx, rel) => indexOf(ctx).nested.findLast((folder) => rel.startsWith(`${folder}/`));

/** The rules of a repository inside this one. What this one says of its folder does not count. */
function rulesIn(ctx, folder) {
  ctx.nestedRules ??= new Map();
  if (!ctx.nestedRules.has(folder)) ctx.nestedRules.set(folder, gitignored(ctx.root, true, folder));
  return ctx.nestedRules.get(folder);
}

/** True for a build or an example: a file there is not the one that a line is about. */
function isNotTheOne(ctx, rel) {
  const inside = nestedOf(ctx, rel);
  const isFolder = Boolean(stat(ctx.root, rel)?.isDirectory());
  if (EXAMPLE.test(rel)) return true;
  if (inside) return rulesIn(ctx, inside)(rel.slice(inside.length + 1), isFolder);
  // Where the root ignores everything, git leaves out what people wrote too.
  const isAllLeftOut = ctx.isLeftOut(ANY_NAME) && !ctx.ignored(ANY_NAME);
  return !isAllLeftOut && ctx.ignored(rel, isFolder);
}

/** What to say of a path that is not where it is written, when something here ends like it; else null. */
function lookElsewhere(ctx, p, at) {
  const python = /(^|\/)bin\/python[\d.]*$/.test(p.ref) && indexOf(ctx).nested.map((folder) => path.posix.join(folder, p.ref)).filter((rel) => namesIn(ctx.root, path.posix.dirname(rel)).includes(path.posix.basename(rel)));
  if (python?.length === 1) return item("found-elsewhere", at, [seenIn(python[0])]);
  const one = numbered(ctx, p.ref);
  const alike = one ? [one] : endingLike(ctx, p);
  if (alike.length === 0) return null;
  // With too many files to look at them all, there may be another.
  if (alike.length === 1 && !indexOf(ctx).isCut && !isNotTheOne(ctx, alike[0])) return item("found-elsewhere", at, [seenIn(alike[0])]);
  return { ...item("partial-path", at, alike.slice(0, MAX_NEAR).map((rel) => seenIn(rel))), ...(alike.length > 1 && { places: alike.length }) };
}

/** True when a repository inside this one has a rule for a path whose first folder is not here. */
const isIgnoredInNested = (ctx, p) => indexOf(ctx).nested.some((folder) => rulesIn(ctx, folder)(p.ref, p.isDir));

/** True when the only reason to leave it out would be that the root ignores everything. */
const isOnlyCovered = (ctx, p) => placesFor(ctx, p).some((rel) => ctx.isLeftOut(rel, p.isDir) && !ctx.ignored(rel, p.isDir));

const MAX_NEAR = 3;

/** Where a missing path may be now: the same name first, then another extension or case. */
function nearest(ctx, ref) {
  const name = path.posix.basename(ref);
  const same = byName(ctx, name);
  const alike = same.length > 0 ? same : (ctx.index.get(stem(name)) ?? []);
  // Many alike (index.ts, utils) say nothing about this one.
  return alike.length <= 5 ? alike.slice(0, MAX_NEAR).map((rel) => seenIn(rel)) : [];
}

const hasExtension = (ref) => path.posix.extname(ref) !== "";

/** The path as it is in the repository: from the root, from a folder of its file, or without its extension. */
function locate(ctx, p) {
  const { root } = ctx;
  for (const rel of placesFor(ctx, p)) {
    if (exists(root, rel)) return rel;
    if (p.isLink || hasExtension(rel)) continue;
    // `src/lib/db`, as an import writes it, is src/lib/db.ts.
    const folder = path.posix.dirname(rel);
    const name = `${path.posix.basename(rel)}.`;
    const file = namesIn(root, folder).find((n) => n.startsWith(name));
    if (file) return path.posix.join(folder, file);
  }
  return null;
}

/**
 * True when the first folder of the path is there, so that the rest should be too.
 * Seen from a folder of its file there are many more folders to match by chance:
 * `login/options` may be the route of an API, so it has to look more like a path.
 */
function startsHere(ctx, p) {
  const first = p.ref.split("/")[0];
  const isFolder = (rel) => isFolderInAnyCase(ctx.root, rel);
  if (isFolder(first)) return true;
  const isClear = p.isDir || hasExtension(p.ref) || p.ref.split("/").length > 2;
  return isClear && [...placesFor(ctx, { ...p, ref: first }), ...(isOnlyCovered(ctx, p) && p.ref.includes("/") ? indexOf(ctx).nested.map((folder) => path.posix.join(folder, first)) : [])].some(isFolder);
}

/** True when text with spaces starts in a folder of here, and it is not two things, as in "bin/tool docs/a.md" or "src/a and src/b.js". */
function isSpacedHere(ctx, p) {
  if (!p.ref.includes("/") || !startsHere(ctx, p)) return false;
  ctx.spacedSeen = (ctx.spacedSeen ?? 0) + 1;
  if (ctx.spacedSeen > MAX_SPLIT) return false;
  const words = p.ref.split(" ");
  const isThere = (ref) => ref.includes("/") && locate(ctx, { ...p, ref }) !== null;
  const mayStart = (ref) => /^[^/]+\/./.test(ref) && startsHere(ctx, { ...p, ref });
  return !words.some((_, i) => i > 0 && (isThere(words.slice(0, i).join(" ")) || mayStart(words.slice(i).join(" "))));
}

/** True when a folder here begins as `docs…/plan.md` does. */
function isShortHere(ctx, p) {
  const [first] = p.ref.split("/");
  if (!p.ref.includes("/")) return false;
  if (!first.includes("…")) return placesFor(ctx, { ...p, ref: first }).some((rel) => isFolderInAnyCase(ctx.root, rel));
  return endingLike(ctx, { ref: first, isShort: true }).some((rel) => stat(ctx.root, rel)?.isDirectory());
}

function checkPaths(ctx) {
  return unique(ctx.own.paths, (p) => p.ref).map((p) => keepPlace(ctx, p, checkPath(ctx, p))).filter(Boolean);
}

function checkPath(ctx, p) {
  const at = { file: p.file, line: p.line, value: p.ref };
  const here = p.elsewhere ? null : locate(ctx, p);
  const places = placesFor(ctx, p);
  const gone = ctx.changed ? places.findIndex((rel) => (ctx.changed.files.has(rel) || ctx.changed.folders.has(rel)) && !exists(ctx.root, rel)) : -1;
  const isGone = gone >= 0;
  // The file of the package is gone, and another folder has one with that name.
  if (here && isGone && gone < places.indexOf(here)) return item("names-removed-file", at, [seenIn(here)]);
  if (here) return { ...found("paths", here), file: p.file, line: p.line, named: p.ref };
  if (p.isEnd) return lookElsewhere(ctx, p, at) ?? item("path-pattern", at);
  if (p.isName) return isGone ? null : lookElsewhere(ctx, p, at);
  const given = excuse(ctx, p);
  // What something is made from is not made later; but when a change removes it, a reader has to look.
  const reason = given === "later-path" && p.isSource && !isGone ? null : given;
  // It was here until this change, so the words around it do not excuse it: a reader has to look.
  if (isGone && WORDS_ONLY.has(reason)) return item("names-removed-file", at, [{ ...at, value: clip(p.text) }]);
  // What is in some other folder is found, whatever git does with the place where it is written, or the sentence says.
  const isThere = LOOK_FIRST.has(reason) && !p.isLink && !isGone ? lookElsewhere(ctx, p, at) : null;
  if (reason) return isThere ?? item(reason, at);
  if (p.isLink) return missingLink(ctx, p, at);
  const removed = () => item("removed-path", at, nearest(ctx, p.ref));
  if (isGone) {
    // `src/old.ts` in packages/web, which has its own src/: the one removed from the root may be another.
    const isNearer = placesFor(ctx, { ...p, ref: p.ref.split("/")[0] }).slice(0, gone).some((rel) => isFolderInAnyCase(ctx.root, rel));
    return isNearer && p.ref.includes("/") ? item("missing-path", at, [seenIn(places[gone])]) : removed();
  }
  // `x11/dri3.rs` names src/x11/dri3.rs; people cite the end of a path.
  const elsewhere = lookElsewhere(ctx, p, at);
  if (elsewhere) return elsewhere;
  const [first] = p.ref.split("/");
  const hasFolder = placesFor(ctx, { ...p, ref: first }).some((rel) => isFolderInAnyCase(ctx.root, rel));
  if (!hasFolder && isOnlyCovered(ctx, p) && isIgnoredInNested(ctx, p)) return item("ignored-by-git", at);
  if (p.isShort && !(p.isClear && isShortHere(ctx, p))) return item("path-pattern", at);
  if (p.hasSpaces && !p.isShort && !(p.isClear && isSpacedHere(ctx, p))) return item("path-with-spaces", at);
  // Only the end of a removed path is cited: `config.json` may be another one.
  const cited = ctx.changed?.endings.get(p.ref);
  if (cited && !exists(ctx.root, cited)) return item("missing-path", at, [seenIn(cited)]);
  // `src/old.ts` is worth asking about when src/ exists; `origin/main` or `@scope/pkg` may not be paths at all.
  // A document in capitals at the root (PLAN.md) is one the writer expects to be read.
  // In the instructions of a subfolder, SOUL.md is more often a kind of file.
  if (KINDS.has(p.ref)) return item("unknown-folder", at);
  // Nothing has that name, and the root ignores everything: git cannot be why.
  const isGoneForSure = (hasExtension(p.ref) && !indexOf(ctx).isCut && isOnlyCovered(ctx, p)) || p.isRun;
  // In a skill, as in the instructions of a subfolder, SOUL.md is more often something else.
  const isOfRoot = ctx.instructions.from(p.file).isRoot && !ctx.instructions.isSkill(p.file);
  if (!p.isShort && !startsHere(ctx, p) && !isGoneForSure && !AGENTS_READ.test(p.ref) && !(isOfRoot && /^[A-Z][A-Z0-9_-]*\.md$/.test(p.ref))) return item("unknown-folder", at);
  return item("missing-path", at, evidenceFor(ctx, p.ref));
}

/** These have one place, so the folder need not be there to know what the path means. */
const AGENTS_READ = /^(\.claude\/(rules|agents|commands|skills)|\.cursor\/rules|\.github\/(workflows|instructions))\/[^*<{]+\.\w+$/;

/** `docs/02` is docs/02-use-cases.md, when there is only one. */
function numbered({ root }, ref) {
  const name = path.posix.basename(ref);
  if (!/^\d+$/.test(name)) return undefined;
  const folder = path.posix.dirname(ref);
  const alike = namesIn(root, folder).filter((n) => n.startsWith(`${name}-`) || n.startsWith(`${name}_`));
  return alike.length === 1 ? path.posix.join(folder, alike[0]) : undefined;
}

/** The same path in another case, or what is alike elsewhere. */
function evidenceFor(ctx, ref) {
  const real = onDisk(ctx.root, ref);
  return real ? [seenIn(real)] : nearest(ctx, ref);
}

/** A link to nothing is a problem, unless it may be a page of a site or be written from the root. */
function missingLink(ctx, p, at) {
  const elsewhere = p.fromRoot && placesFor(ctx, { ref: p.fromRoot, file: p.file }).find((rel) => exists(ctx.root, rel));
  if (elsewhere) return item("missing-path", at, [seenIn(elsewhere)]);
  if (p.isSure && isOnlyCovered(ctx, p)) return item("missing-path", at, evidenceFor(ctx, p.ref)); // a person may have it
  if (p.isSure) return item("broken-link", at, evidenceFor(ctx, p.ref));
  const isHere = p.ref.includes("/") && isFolderInAnyCase(ctx.root, p.ref.split("/")[0]);
  return isHere ? item("missing-path", at, evidenceFor(ctx, p.ref)) : item("unclear-link", at);
}

// ─── Specs ──────────────────────────────────────────────────────────────────

const isSpec = (rel) => /\.mdx?$/i.test(rel) && !NOT_SPECS.has(path.posix.basename(rel).toLowerCase());

function holdsSpecs(root, rel) {
  return stat(root, rel)?.isFile() ? isSpec(rel) : filesIn(root, rel, isSpec, 1).length > 0;
}

/** The folder or file a cited path names as a place for specs, or null. */
function specFolder(ref) {
  const parent = path.posix.dirname(ref);
  if (/\.mdx?$/i.test(ref)) {
    if (parent !== "." && SPEC_DIR_NAME.test(path.posix.basename(parent))) return parent;
    return SPEC_DIR_NAME.test(path.posix.basename(ref).replace(/\.mdx?$/i, "")) ? ref : null; // DECISIONS.md
  }
  return SPEC_DIR_NAME.test(path.posix.basename(ref)) ? ref : null;
}

function checkSpecs(ctx) {
  const { root } = ctx;
  const named = new Map();
  for (const p of ctx.all.paths) {
    const here = p.elsewhere ? null : placesFor(ctx, p).find((rel) => exists(root, rel));
    if (p.isEnd || (!here && (p.hasSpaces || p.isShort || p.isName))) continue;
    const folder = specFolder(here ?? p.ref);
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
      const isSomewhere = byName(ctx, path.posix.basename(folder)).length > 0;
      if (!startsHere(ctx, p) && !p.isLink && !isSomewhere) items.push(item("missing-spec-folder", at));
    } else if (stat(root, folder).isDirectory() && filesIn(root, folder, (f) => !NOT_SPECS.has(path.posix.basename(f).toLowerCase()), 1).length === 0) {
      items.push(item("empty-spec-folder", at));
    }
  }
  if (items.length > 0) return items;

  const byWording = ctx.own.paths.find((p) => SPEC_WORDS.test(p.context) && holdsSpecs(root, p.ref));
  if (byWording) return [item("specs-not-declared", {}, [seenIn(byWording.ref)])];
  const folders = SPEC_DIRS.filter((d) => stat(root, d)?.isDirectory() && holdsSpecs(root, d));
  return [item("specs-not-declared", {}, folders.map((d) => seenIn(`${d}/`)))];
}

// ─── Commands ───────────────────────────────────────────────────────────────

/**
 * The package.json script a command runs, or null when it runs something else.
 * `sure` is false when the name may also be a tool installed by a dependency.
 */
function scriptOf(cmd) {
  const [tool, ...rest] = cmd.split(/\s+/);
  // "npm run dev: starts it"
  const [verb, name] = rest.filter((t) => !t.startsWith("-")).map((t) => t.replace(/(?<![:.,])[:.,]$/, ""));
  // What follows a "\" may say which package, but not after " -- ".
  if (WORKSPACE_FLAGS.test(cmd) || !verb || (cmd.endsWith("\\") && !cmd.includes(" -- "))) return null;
  if (tool === "npm") {
    if (["test", "t", "tst"].includes(verb)) return { name: "test", sure: true };
    return ["run", "run-script", "rr"].includes(verb) && name ? { name, sure: true } : null;
  }
  if (!["pnpm", "yarn", "bun"].includes(tool)) return null;
  if (tool === "bun" && verb === "test") return null; // Bun's own test runner
  if (verb === "run") return name ? { name, sure: tool === "pnpm" || isScriptName(name) } : null;
  return PKG_MANAGER_BUILTINS.has(verb) ? null : { name: verb, sure: isScriptName(verb) };
}

// A place for a name, or a sentence: "npm run scripts live in package.json".
const NOT_A_NAME = /^((the|a|your|my|some|any)?[-_]?(scripts?|commands?|tasks?|names?|something|whatever)([-_]?names?)?|foo|bar|baz|[A-Z]|X+|NAME|(your|my|some)[-_](app|name)|the|a)$/;
const isScriptName = (name) => name.includes(":") || name === "test" || name === "lint";
const scriptIn = (pkg, name) => {
  const scripts = pkg?.scripts;
  return scripts && typeof scripts === "object" && Object.hasOwn(scripts, name) && typeof scripts[name] === "string" ? scripts[name] : null;
};
// The project of an example is often not complete.
const EXAMPLE = /(^|\/)(examples?|samples?|demos?|playgrounds?)\//i;
const runsNothing = (script) => !script.trim() || NPM_PLACEHOLDER.test(script.trim());

const MAX_NAME = 50;
const MAX_COMPARED = 200; // missing scripts; a report shows no more

/** True when one name turns into the other with one change, or two in a long one. */
function isTypo(a, b) {
  const most = a.length >= 8 ? 2 : 1;
  if (a.length < 4 || Math.abs(a.length - b.length) > most) return false;
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row.at(-1) <= most;
}

/** How alike two script names are: 0 is the most, null is not alike. */
function likeness(name, other) {
  const [a, b] = [name, other].map((n) => n.split(/[:_.-]/));
  const letters = (s) => [...s].sort().join("");
  if (a.slice().sort().join() === b.slice().sort().join() || letters(name) === letters(other)) return 0;
  if (b.includes(name) || a.includes(other)) return 1;
  return (name.length >= 4 && other.includes(name)) || isTypo(name, other) ? 2 : null;
}

const scriptsIn = ({ rel, pkg }) => ({ rel, names: Object.keys(pkg?.scripts ?? {}) });

/** The names closest to one that is missing. The nearest file comes first, also when it has none. */
function closest(files, name) {
  const isShort = (n) => n.length <= MAX_NAME;
  const alike = files.flatMap(({ rel, names }) =>
    (isShort(name) ? names : []).slice(0, 500).filter(isShort).map((other) => ({ rel, other, score: likeness(name, other) })),
  );
  const best = alike.filter((o) => o.score !== null).sort((x, y) => x.score - y.score).slice(0, 3).map(({ rel, other }) => seenIn(rel, other));
  const nearest = files[0].rel;
  const own = best.filter((e) => e.file === nearest);
  return own.length > 0 ? [...own, ...best.filter((e) => e.file !== nearest)] : [seenIn(nearest), ...best];
}

/** True when the line, or what is around it, may mean the folder of one of `others`. */
const saysWhere = (d, others) => {
  const text = d.folders ? d.text.split(/\b(?:cd|pushd)\s+\S+/).join(" ") : d.text;
  return others.some(({ file }) => {
    const folder = path.posix.dirname(file);
    // `cd e2e`, when the one that has it is web/e2e.
    return (folder !== "." && names(text, folder)) || d.cd?.to?.some((to) => folder.endsWith(`/${to}`));
  });
};

/** True when the text names that folder, not as a part of another word. */
const names = (text, folder) => ` ${text} `.split(folder).some((_, i, parts) => i > 0 && !/[\w-]$/.test(parts[i - 1]) && !/^[\w-]/.test(parts[i]));

/** Other package.json files of the repository that have this script, up to three. */
function packagesWith(ctx, d, name) {
  ctx.packages ??= filesIn(ctx.root, ".", (f) => f.endsWith("/package.json"), 300).map((rel) => ({ rel, ...readPackageJson(ctx.root, rel) }));
  // `cd web && npm run x`, where x is at the root.
  const above = d.folders ? packagesOf(ctx, { file: d.file }).filter(({ rel }) => !ctx.packages.some((p) => p.rel === rel)) : [];
  return [...above, ...ctx.packages].filter(({ pkg }) => scriptIn(pkg, name) !== null).slice(0, 3).map(({ rel }) => seenIn(rel, name));
}

function checkCommands(ctx) {
  const compared = { count: 0 };
  return uniqueCommands(ctx).flatMap((d) => keepPlace(ctx, d, checkCommand(ctx, d, () => compared.count++ < MAX_COMPARED)));
}

const uniqueCommands = (ctx) => unique(ctx.own.commands, commandOf);

function checkCommand(ctx, d, isCompared) {
  const at = { file: d.file, line: d.line, value: commandOf(d) };
  const run = scriptOf(d.cmd);
  const isMake = /^make\s/.test(d.cmd);
  if (!run?.sure && !isMake && !isRun(d.cmd, TEST_WORDS) && !isRun(d.cmd, LINT_WORDS)) return item("other-command", at);
  if (d.elsewhere) return item("other-folder", at);
  if (isMake) return checkMake(ctx, d, at, isCompared);
  if (!run) return item("tool-command", at);
  if (NOT_A_NAME.test(run.name) && !packagesOf(ctx, d).some(({ pkg }) => scriptIn(pkg, run.name) !== null)) return item("command-pattern", at);
  if (run.name.includes("...") || !/^[\w:.@+-]+$/.test(run.name)) return item(run.name.includes("/") ? "tool-command" : "command-pattern", at);
  const packages = packagesOf(ctx, d);
  const having = packages.filter(({ pkg }) => scriptIn(pkg, run.name) !== null);
  // A placeholder that npm wrote does not hide the script that works.
  const own = having.find(({ pkg }) => !runsNothing(scriptIn(pkg, run.name))) ?? having[0];
  if (!own && packages.some(({ pkg }) => !pkg)) return []; // checkReading says why a package.json was not read
  const script = own ? scriptIn(own.pkg, run.name) : null;
  const isEmpty = script !== null && runsNothing(script);
  if (script === null && isInNpm(ctx, d, run.name, packages)) return item("tool-command", at);
  if ((script === null || isEmpty) && isOfAnother(ctx, d)) return item("other-repository", at);
  if (d.negated && (script === null || isEmpty)) return item("negated-line", at);
  if (d.later && (script === null || isEmpty)) return item("later-path", at);
  if (script === null && /\s--if-present\b/.test(d.cmd)) return item("optional-path", at);
  if (script !== null) {
    return isEmpty ? item("placeholder-script", at, [seenIn(own.rel, script)]) : found("scripts", run.name);
  }
  const others = packagesWith(ctx, d, run.name);
  // "`npm test` in `skills/run/`" already says where.
  if (saysWhere(d, others)) return item("other-folder", at);
  if (d.moved) return item("other-folder", at);
  if (others.length > 0) {
    const asked = item(packages.length === 0 ? "no-package-json" : "script-in-other-package", at, others);
    if (!isUnderstood(d)) return asked;
    return ctx.isAboutScripts ? onlyIfChanged(asked) : item("runs-elsewhere", at, others);
  }
  if (packages.length === 0) return item("no-package-json", at);
  if ([d.file, ...(d.folders ?? []).map((f) => `${f}/`)].some((f) => EXAMPLE.test(f)) && packages[0].rel === "package.json") return item("no-package-json", at, [seenIn("package.json")]);
  return run.sure ? item("missing-script", at, isCompared() ? closest(packages.map(scriptsIn), run.name) : [seenIn(packages[0].rel)]) : item("tool-command", at);
}

/**
 * In four exams, no reader took "only another folder has it" for a mistake: the
 * text around says which. It is one after a `cd` to the wrong place, and it may
 * be one when the change is about scripts, or in the instructions of one folder.
 */
const isUnderstood = (d) => !d.file.includes("/") && !d.folders;

/** Those that are asked only because the change is about scripts: less than a question. */
const askedForChange = new WeakSet();
function onlyIfChanged(i) {
  askedForChange.add(i);
  return i;
}

/** npm runs these without a script: `start` when there is a server.js, and `restart` when it can start. */
function isInNpm(ctx, d, name, packages) {
  if (!d.cmd.startsWith("npm ")) return false;
  const canStart = () => [...foldersOf(ctx, d), ...packages.map(({ rel }) => path.posix.dirname(rel))].some((folder) => exists(ctx.root, path.posix.join(folder, "server.js")));
  if (name === "restart") return canStart() || packages.some(({ pkg }) => scriptIn(pkg, "start") !== null);
  return name === "env" || (name === "start" && canStart());
}

/** True when the line speaks of the scripts of another project, or of one made from this one. */
const isOfAnother = (ctx, d) =>
  (d.foreign && !(d.owner && exists(ctx.root, d.owner))) || d.madeFromThis || Boolean(d.within && !exists(ctx.root, d.within) && byName(ctx, d.within).length === 0);

/** The Makefiles a declaration may speak of, nearest first. */
function makefilesOf(ctx, d) {
  return foldersOf(ctx, d).flatMap((folder) => {
    if (!ctx.makefilesRead.has(folder)) {
      const rel = makefileIn(ctx.root, folder);
      ctx.makefilesRead.set(folder, rel && { rel, ...readMakefile(ctx.root, rel) });
    }
    return ctx.makefilesRead.get(folder) ?? [];
  });
}

const MAX_MAKEFILES = 10_000_000; // characters, with what they include

/** Other Makefiles of the repository that have this target, up to three. */
function makefilesWith(ctx, d, name) {
  if (!ctx.makefiles) {
    let size = 0;
    ctx.makefiles = filesIn(ctx.root, ".", (f) => /\/(GNUm|[Mm])akefile$/.test(f), 100).flatMap((rel) => {
      if (size > MAX_MAKEFILES) return [];
      const read = { rel, ...readMakefile(ctx.root, rel) };
      size += read.size;
      return read;
    });
  }
  const above = d.folders ? makefilesOf(ctx, { file: d.file }).filter(({ rel }) => !ctx.makefiles.some((m) => m.rel === rel)) : [];
  return [...above, ...ctx.makefiles].filter(({ targets }) => targets.has(name)).slice(0, 3).map(({ rel }) => seenIn(rel, name));
}

/** `make <target>`: a file may still make it in a way that cannot be read, so it is a question at most. */
function checkMake(ctx, d, at, isCompared) {
  const { targets, isElsewhere } = targetsOf(d.cmd);
  if (isElsewhere || targets.length === 0) return item("tool-command", at);
  const files = makefilesOf(ctx, d);
  const missing = targets.filter((name) => !files.some((f) => f.targets.has(name)));
  const there = targets.filter((name) => !missing.includes(name)).map((name) => found("scripts", `make ${name}`));
  if (missing.length === 0) return there;
  const reason = () => {
    if (!missing.every((name) => /^[\w.@+-]+$/.test(name) && !/^[A-Z_]+$/.test(name))) return "command-pattern";
    // "make sure that it works" in a block of text.
    const isKnown = targets.some((name) => isRun(name, TEST_WORDS) || isRun(name, LINT_WORDS));
    if (NOT_TARGETS.has(targets[0]) || targets.slice(1).some((name) => IN_A_SENTENCE.has(name)) || (missing.length > 2 && !isKnown)) return "other-command";
    if (missing.some((name) => files.some((f) => f.globs.some((g) => mayBe(g, name))))) return "make-rule";
    if (foldersOf(ctx, d).flatMap(andAbove).some((folder) => isWritten(ctx.root, folder)) || missing.every((name) => isMadeAnyway(ctx, d, name))) return "make-rule";
    if (d.negated) return "negated-line";
    if (d.later) return "later-path";
    if (isOfAnother(ctx, d)) return "other-repository";
    return d.moved ? "other-folder" : null;
  };
  const why = reason();
  if (why) return [...there, item(why, at)];
  const others = makefilesWith(ctx, d, missing[0]);
  if (saysWhere(d, others)) return [...there, item("other-folder", at)];
  if (others.length > 0 && isUnderstood(d)) {
    return [...there, ctx.isAboutScripts ? onlyIfChanged(item(files.length === 0 ? "no-makefile" : "missing-target", at, others)) : item("runs-elsewhere", at, others)];
  }
  if (files.length === 0) return item("no-makefile", at, others);
  const near = isCompared() ? closest(files.map(({ rel, targets: names }) => ({ rel, names: [...names] })), missing[0]) : [seenIn(files[0].rel)];
  return [...there, item("missing-target", at, others.length > 0 ? others : near)];
}
/** `make run` needs no rule when run.c is there. With a folder called run/, it does nothing. */
const isMadeAnyway = (ctx, d, name) =>
  name.includes(".") ||
  foldersOf(ctx, d).some((folder) => namesIn(ctx.root, folder).some((n) => n.startsWith(`${name}.`) && /\.(c|cc|cpp|C|p|f|F|r|s|S|mod|y|l|o)$/.test(n)));
const IN_A_SENTENCE = new Set(
  "a an and are as at be before but by changes commits edits faster for from green in into is it of on only or pass passes run runs so sure that the then to until when with work works you your".split(" "),
);
const NOT_TARGETS = new Set("sure a an the it this that these your any changes edits one two no small minimal".split(" "));

function checkDeclared(ctx) {
  const declares = (words) => ctx.all.commands.some((d) => isRun(d.cmd, words));
  const items = [];
  if (!declares(TEST_WORDS)) items.push(item("tests-not-declared", {}, findTests(ctx)));
  if (!declares(LINT_WORDS)) items.push(item("linter-not-declared", {}, findLinter(ctx)));
  return items;
}

/** How this repository seems to run its tests, for whoever writes it down. */
function findTests({ root, package: { pkg } }) {
  const scripts = Object.keys(pkg?.scripts ?? {})
    .filter((n) => (n === "test" || n.startsWith("test:")) && !runsNothing(scriptIn(pkg, n) ?? ""))
    .map((n) => seenIn("package.json", n));
  const targets = ["Makefile", "justfile"]
    .filter((f) => /^test\s*:/m.test(readText(root, f).text ?? ""))
    .map((f) => seenIn(f, "test"));
  if (scripts.length + targets.length > 0) return [...scripts, ...targets].slice(0, 5);
  return filesIn(root, ".", (f) => TEST_FILES.some((re) => re.test(f)), 1).map((f) => seenIn(f));
}

function findLinter({ root, package: { pkg } }) {
  if (scriptIn(pkg, "lint") !== null) return [seenIn("package.json", "lint")];
  const file = LINTER_FILES.find((f) => stat(root, f)?.isFile());
  if (file) return [seenIn(file)];
  if (pkg?.eslintConfig) return [seenIn("package.json", "eslintConfig")];
  const tool = readText(root, "pyproject.toml").text?.match(PYPROJECT_LINTERS)?.[1];
  return tool ? [seenIn("pyproject.toml", tool)] : [];
}

// ─── All together ───────────────────────────────────────────────────────────

// ─── What changed ───────────────────────────────────────────────────────────

// They change with almost every commit, and no line about them becomes false.
const LOGS = /(^|\/)(changelog|history|releases?)(\.\w+)?$/i;
const TASK_FILES = { make: ["Makefile", "makefile", "GNUmakefile"], just: ["justfile", "Justfile"] };

/** Lines about what changed that hold no mistake the files can show: only a reader can tell. */
function checkChanged(ctx, answered) {
  const { changed, own } = ctx;
  const again = (code, d, value) =>
    item(code, { file: d.file, line: d.line, value }, [{ file: d.file, line: d.line, value: clip(d.text) }]);
  const isNews = (rel) => changed.files.has(rel) && !LOGS.test(rel) && !ctx.instructions.files.some((f) => f.rel === rel);

  const paths = unique(own.paths, (p) => p.ref).filter((p) => {
    if (p.elsewhere || p.foreign) return false;
    const here = locate(ctx, p);
    if (here) return isNews(here);
    if (p.isShort || p.isEnd) return endingLike(ctx, p).length === 1 && isNews(endingLike(ctx, p)[0]);
    if (!changed.endings.has(p.ref)) return false;
    const alike = byName(ctx, path.posix.basename(p.ref)).filter((rel) => rel.endsWith(`/${p.ref}`));
    return alike.length === 1 && isNews(alike[0]);
  });
  // A list does not say which script changed, so all its lines are one result.
  const commands = uniqueCommands(ctx).flatMap((d) => {
    if (d.elsewhere) return [];
    const [tool] = d.cmd.split(/\s+/);
    const run = scriptOf(d.cmd);
    // The words around it may excuse a script that is not there, but not one that this change removed.
    const lost = run && !answered.has(`${d.file}:${d.line}:${commandOf(d)}`) && removedFrom(ctx, d, run.name);
    if (lost) return [again("runs-changed-script", d, lost)];
    const tasks = foldersOf(ctx, d).flatMap((dir) => (TASK_FILES[tool] ?? []).map((f) => path.posix.join(dir, f)));
    const from = tasks.find((f) => changed.files.has(f)) ?? (run && packagesOf(ctx, d).find(({ pkg }) => scriptIn(pkg, run.name) !== null)?.rel);
    // npm also runs the scripts called pre and post.
    const isSame = run && changed.diff && ![run.name, `pre${run.name}`, `post${run.name}`].some((name) => isOtherScript(ctx, from, name));
    return from && changed.files.has(from) && !isSame ? [again("runs-changed-script", d, from)] : [];
  });
  // Trees and plain text, where a name is not marked as a path.
  const cited = new Set(own.paths.map((p) => `${p.file}:${p.line}:${p.ref}`));
  const removed = (word, file) => {
    const rel = changed.files.has(word) ? word : changed.endings.get(word);
    if (!rel || LOGS.test(rel) || exists(ctx.root, rel) || !/[./]/.test(word)) return false;
    if (placesFor(ctx, { ref: word, file }).some((place) => exists(ctx.root, place))) return false;
    return word.includes("/") || changed.files.has(word) || byName(ctx, word).length === 0;
  };
  const mentions = ctx.instructions.files.flatMap(({ rel: file, text }) =>
    text.split(/\r?\n/).flatMap((line, i) => {
      const words = new Set(line.slice(0, 10_000).split(/[^\p{L}\p{N}_.@+/-]+/u).map((w) => w.replace(/^\.\/|[.:]+$/g, "")));
      return [...words]
        .filter((word) => removed(word, file) && !cited.has(`${file}:${i + 1}:${word}`))
        .map((word) => again("names-removed-file", { file, line: i + 1, text: line.trim() }, word));
    }),
  );
  const sources = new Set(commands.map((c) => c.value));
  return [
    ...commands,
    ...mentions,
    ...paths.map((p) => again(sources.has(p.ref) ? "runs-changed-script" : "cites-changed-file", p, p.ref)),
  ];
}

const FROM_PACKAGE = new Set(["missing-script", "placeholder-script", "script-in-other-package", "no-package-json", "invalid-json"]);

/** True when a result is about something in the change. */
function concerns(ctx, i) {
  const { files, folders, endings } = ctx.changed;
  if (files.has(i.file) || i.code === "no-instructions") return true;
  if (!i.file) return false;
  const said = ctx.saidIn.get(i) ?? { file: i.file };
  if (FROM_PACKAGE.has(i.code)) {
    return foldersOf(ctx, said).some((folder) => {
      if (!said.folders) return files.has(packageIn(folder));
      // npm takes the first one from there up, so those before it are gone.
      const above = andAbove(folder).map(packageIn);
      const first = above.findIndex((rel) => exists(ctx.root, rel));
      return above.slice(0, first < 0 ? undefined : first + 1).some((rel) => files.has(rel));
    });
  }
  if (i.code === "missing-target" || i.code === "no-makefile") {
    const names = foldersOf(ctx, said).flatMap((folder) => TASK_FILES.make.map((name) => path.posix.join(folder, name)));
    return [...names, ...makefilesOf(ctx, said).flatMap((f) => f.files)].some((rel) => files.has(rel));
  }
  if (!i.value) return false;
  // A changed path with something below is a link or a submodule.
  const isBelow = (ref) => ref.split("/").some((_, at, parts) => at > 0 && files.has(parts.slice(0, at).join("/")));
  return placesFor(ctx, { ...said, ref: i.value, isLink: false }).some((ref) => files.has(ref) || folders.has(ref) || isBelow(ref)) || endings.has(i.value);
}

/** The nearest package.json that had this script until the change, when a whole diff says so; else null. */
function removedFrom(ctx, d, name) {
  if (!ctx.changed.diff) return null;
  const all = foldersOf(ctx, d).flatMap(andAbove).map(packageIn);
  const had = all.find((rel) => ctx.changed.files.has(rel) && scriptIn(packageBefore(ctx, rel), name) !== null);
  return had && scriptIn(readPackageJson(ctx.root, had).pkg, name) === null ? had : null;
}

/** package.json as it was before the change, or null when the diff does not let us know. */
function packageBefore(ctx, rel) {
  ctx.packagesBefore ??= new Map();
  if (!ctx.packagesBefore.has(rel)) {
    const text = textBefore(ctx.changed.diff.files.get(rel) ?? { isUnknown: true }, readText(ctx.root, rel).text ?? "");
    ctx.packagesBefore.set(rel, text === null ? null : parsePackage(text));
  }
  return ctx.packagesBefore.get(rel);
}

/** True when the change made this script what it is, or removed it; also when the diff does not let us know. */
function isOtherScript(ctx, rel, name) {
  if (!ctx.changed.files.has(rel)) return false;
  const before = packageBefore(ctx, rel);
  return before === null || scriptIn(before, name) !== scriptIn(ctx.packagesRead.get(rel)?.pkg, name);
}

const RANK = { problem: 2, question: 1 };
const rankOf = (i) => (askedForChange.has(i) ? 0.5 : (RANK[CODES[i.code]?.kind] ?? 0));

/**
 * Tells which results were there before the change: the same checks are run on
 * the repository as it was. Null when the diff is not enough to know how it was.
 */
function beforeThe(changed, root) {
  const { diff } = changed;
  if (!diff) return null;
  const past = new Past(diff);
  startReading(past);
  const worst = new Map();
  const id = (i, line) => JSON.stringify([i.file, line, i.value]);
  for (const i of runChecks(context(root, isAboutScripts(changed)))) {
    if (rankOf(i) > 0) worst.set(id(i, i.line), Math.max(rankOf(i), worst.get(id(i, i.line)) ?? 0));
  }
  startReading();
  // What is on disk is not what the diff left.
  const isOther = [...diff.files].some(([rel, { isGone, isFolder, isLink }]) => !isFolder && !isLink && changed.files.has(rel) && isGone === exists(root, rel));
  if (past.isDoubtful || isOther) return null;
  return (i) => {
    // A link changes when the file that it leads to does.
    const file = i.file && diff.files.get(realPlace(root, i.file) ?? i.file);
    const line = i.line === null || !file ? i.line : lineBefore(file, i.line);
    return (i.line === null || line !== null) && (worst.get(id(i, line)) ?? 0) >= rankOf(i);
  };
}

/** A skill often speaks of any project, so a command that is not here is not a mistake of this one. */
const inSkill = (ctx, i) => (i.code && ctx.instructions.isSkill(i.file) && CODES[i.code].kind !== "not checked" ? { ...i, code: "skill-command", evidence: [] } : i);

/** Every result about the repository, and what was found as stated. */
function runChecks(ctx) {
  const items = checkReading(ctx);
  if (!ctx.instructions.files.some((f) => f.text.trim() && !ctx.instructions.isSkill(f.rel))) return [...items, item("no-instructions", {})];
  const paths = checkPaths(ctx);
  ctx.aboutPaths = new Set(paths);
  return items.concat(paths, checkSpecs(ctx), checkCommands(ctx).map((i) => inSkill(ctx, i)), checkDeclared(ctx));
}

const isAboutScripts = ({ files }) => [...files].some((rel) => /(^|\/)(package\.json|(GNUm|[Mm])akefile|[^/]+\.mk)$/.test(rel));

const NO_FILE = new Set(["no-makefile", "no-package-json"]);

/** How many paths were looked for, how many were left out, and the reason most of them share. */
function countPaths({ aboutPaths, stated, foundElsewhere, asked, notChecked }) {
  const left = notChecked.filter((i) => aboutPaths?.has(i) || PATHS_NOT_READ.has(i.code));
  const reasons = new Map();
  for (const { code } of left) reasons.set(code, (reasons.get(code) ?? 0) + 1);
  const [reason = null] = [...reasons].sort(([, a], [, b]) => b - a)[0] ?? [];
  return { checked: stated.paths + foundElsewhere.length + asked.filter((i) => GROUP_OF[i.code] === "paths").length, leftOut: left.length, reason };
}

/** One result for each fact: the first place, and the others in `also`. */
function grouped(items) {
  const first = new Map();
  for (const i of items) {
    // Many commands and no file for any of them: that is one fact.
    const fact = NO_FILE.has(i.code) ? String(i.evidence[0]?.file) : (i.value ?? `${i.file}:${i.line}`);
    const key = `${i.code}\0${fact}`;
    const same = first.get(key);
    if (!same) first.set(key, i);
    else if (same.file !== i.file || same.line !== i.line) same.also.push({ file: i.file, line: i.line });
  }
  return [...first.values()];
}

/** @returns {{stated: {paths, scripts, specs}, verified?: {paths, scripts, specs}, problems: object[], questions: object[], notChecked: object[], review?: object[], alreadyThere?: object[]}} */
export function inspect(root, changed = null) {
  startReading();
  const ctx = { ...context(root, changed !== null && isAboutScripts(changed)), changed };
  let items = runChecks(ctx);
  const inPlace = items.filter((i) => i.found === "paths" && i.file).map(({ file, line, named, value }) => ({ file, line, value: named, place: value }));
  const count = (what) => new Set(items.filter((i) => i.found === what).map((i) => i.value)).size;
  const stated = { paths: count("paths"), scripts: count("scripts"), specs: count("specs") };
  let before = [];
  if (changed) {
    const all = items.filter((i) => i.code);
    const about = new Set(all.filter((i) => concerns(ctx, i)));
    const answered = new Set(all.filter((i) => rankOf(i) > 0).map((i) => `${i.file}:${i.line}:${i.value}`));
    const again = checkChanged(ctx, answered);
    // Before the change there may have been nothing to read either: that is still the answer.
    const isMistake = (i) => rankOf(i) > 0 && i.code !== "no-instructions";
    const wasThere = all.some(isMistake) ? beforeThe(changed, root) : null;
    const old = new Set(wasThere ? all.filter((i) => isMistake(i) && wasThere(i)) : []);
    before = [...old].filter((i) => about.has(i));
    // When it is known how it was, all that is wrong now and was not then is due to the change.
    const mine = all.filter((i) => !old.has(i) && (about.has(i) || (wasThere && isMistake(i))));
    const others = all.filter((i) => !mine.includes(i));
    // Something is wrong there, even if this change is not the cause: do not count it as fine.
    for (const { code } of others) if (GROUP_OF[code]) stated[GROUP_OF[code]] = 0;
    items = [...mine, ...again];
  }
  const of = (kind) => grouped(items.filter((i) => i.code && CODES[i.code].kind === kind));
  const questions = of("question");
  const foundElsewhere = of("elsewhere");
  // One fact, one result: a spec folder that is asked about is not also "not checked".
  const asked = new Set(questions.map((q) => `${q.file}:${q.line}:${q.value}`));
  const problems = of("problem");
  const notChecked = of("not checked").filter((i) => !asked.has(`${i.file}:${i.line}:${i.value}`));
  return {
    stated, // what the instructions name and is there, also with --changed; the reports print `verified`
    ...(!changed && { verified: stated }),
    problems,
    questions,
    foundElsewhere,
    notChecked,
    found: inPlace,
    ...(!changed && { paths: countPaths({ aboutPaths: ctx.aboutPaths, stated, foundElsewhere, asked: [...problems, ...questions], notChecked }), loaded: alwaysLoaded(root) }),
    ...(changed && { review: of("review") }),
    ...(changed?.diff && { alreadyThere: grouped(before) }),
  };
}
