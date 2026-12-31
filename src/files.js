// Read-only file helpers. Nothing here writes, follows a path or a symlink
// out of the repo, or throws on a file it cannot read.
import fs from "node:fs";
import path from "node:path";

export const MAX_FILE_BYTES = 512 * 1024;

// The same paths are asked for many times in a run, and resolving them is slow on Windows.
const realRoots = new Map();
const reals = new Map();
const names = new Map();
const listed = new Map();
const stats = new Map(); // real path -> its fs.Stats
let past = null;

/** Forgets what earlier runs saw. With a Past, all is read as it was before the change. */
export function startReading(before = null) {
  past = before;
  for (const seen of [realRoots, reals, names, listed, stats]) seen.clear();
}

/** A real path of the repo, from its root. */
const relOf = (root, real) => path.relative(realRoot(root), real).split(path.sep).join("/") || ".";
const FOLDER = { isFile: () => false, isDirectory: () => true, size: 0 };
const FILE = { isFile: () => true, isDirectory: () => false, size: 0 };

function namesNow(real) {
  try {
    return fs.readdirSync(real);
  } catch {
    return [];
  }
}
const isNew = (root, rel) => past.isNew(rel, (folder) => namesNow(path.join(realRoot(root), folder)));

/** The names in a folder, given its real path; null when it cannot be read. */
function namesAt(root, real) {
  let here;
  try {
    here = fs.readdirSync(real);
  } catch {
    here = null;
  }
  if (!past) return here;
  const folder = relOf(root, real);
  const removed = [...past.removedFrom(folder).keys()];
  if (!here) return removed.length > 0 ? removed : null;
  return [...new Set([...here.filter((name) => !isNew(root, path.posix.join(folder, name))), ...removed])];
}

/** What a folder holds, sorted, as { name, isFolder, isFile }; the system decides the order, and ours must not depend on it. */
function entriesOf(root, rel) {
  let entries = [];
  try {
    entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true }).map((e) => ({ name: e.name, isFolder: e.isDirectory(), isFile: e.isFile() }));
  } catch {
    // Nothing, unless the change removed it.
  }
  if (past) {
    const removed = past.removedFrom(rel);
    entries = entries.filter(({ name }) => !removed.has(name) && !isNew(root, path.posix.join(rel, name)));
    // Not said to be a file: it may be a link, and `stat` follows it.
    for (const [name, isFolder] of removed) entries.push({ name, isFolder, isFile: false });
  }
  return entries.sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** The real path of root, cached: every read is compared against it. */
function realRoot(root) {
  if (!realRoots.has(root)) realRoots.set(root, fs.realpathSync(root));
  return realRoots.get(root);
}

/**
 * Stats of root/rel, or null when it is absent, unreadable, or its real path
 * (after every symlink is resolved) is outside the repo. Every read goes
 * through here, so a link that leaves the repo is never opened.
 */
export function stat(root, rel) {
  const real = realInside(root, rel);
  try {
    const removed = real && past?.removed(relOf(root, real));
    if (removed) return removed === "folder" ? FOLDER : FILE;
    if (!real) return null;
    if (!stats.has(real)) stats.set(real, fs.statSync(real));
    return stats.get(real);
  } catch {
    return null;
  }
}

/** Where root/rel really is, from the root of the repo, once links are followed; null when it is not there or is outside. */
export function realPlace(root, rel) {
  const real = realInside(root, rel);
  return real && path.relative(realRoot(root), real).split(path.sep).join("/");
}

/** The real path of root/rel if it exists and stays inside the repo, else null. */
function realInside(root, rel) {
  const key = `${root}\0${rel}`;
  if (!reals.has(key)) {
    reals.set(key, null); // a link that comes back here leads nowhere
    reals.set(key, resolveInside(root, rel));
  }
  return reals.get(key);
}

/** False for the root, and for a path that has to be resolved to know its folder. */
const isPlain = (rel) => rel !== "." && !rel.includes("\\") && path.posix.normalize(rel) === rel && !rel.endsWith("/");

/**
 * True when the list of its folder shows that root/rel is not there. Asking the
 * system about each missing path is slow, and a list is read only once.
 * Case is left out: `onDisk` compares it. False when the list cannot tell.
 */
function isUnlisted(root, rel) {
  if (!isPlain(rel)) return false;
  const real = realInside(root, path.posix.dirname(rel));
  if (!real) return false;
  if (!listed.has(real)) {
    const here = namesAt(root, real);
    listed.set(real, here && new Set(here.map(plainName)));
  }
  const here = listed.get(real);
  return here !== null && !here.has(plainName(path.posix.basename(rel)));
}

const plainName = (name) => name.normalize("NFC").toLowerCase();

/** Where a link of the repo leads now, or null when it is not one. */
function linkNow(root, rel) {
  try {
    return past.isLinkNew(rel) ? null : fs.readlinkSync(path.join(realRoot(root), rel));
  } catch {
    return null;
  }
}

/** The real path at the end of a link, as it was before the change; null when it leaves the repo, leads nowhere or goes round. */
function followed(root, rel, target) {
  if (path.isAbsolute(target)) return null;
  const to = path.posix.join(path.posix.dirname(rel), target.split(path.sep).join("/")).replace(/\/$/, "");
  return insideRepo(to) ? realInside(root, to) : null;
}

/** The path with the bytes that the disk has: "é" can be one letter or two, and some systems tell them apart. */
function asSpelled(root, rel) {
  if (!isPlain(rel) || !/[^\x00-\x7f]/.test(rel)) return null; // eslint-disable-line no-control-regex
  const folder = path.posix.dirname(rel);
  const real = realInside(root, folder);
  const name = real && (namesAt(root, real) ?? []).find((n) => sameName(n, path.posix.basename(rel)));
  return name ? path.posix.join(relOf(root, real), name) : null;
}

function resolveInside(root, rel) {
  // Nothing is in a folder that is not there, or that is outside.
  if (isPlain(rel) && rel.includes("/") && !realInside(root, path.posix.dirname(rel))) return null;
  if (isUnlisted(root, rel)) return null;
  if (past && !isPlain(rel) && rel !== "." && insideRepo(rel)) {
    const plain = path.posix.normalize(rel.replaceAll("\\", "/")).replace(/\/$/, "");
    if (plain !== rel) return realInside(root, plain);
  }
  try {
    if (past && rel !== ".") {
      const place = path.posix.join(relOf(root, realInside(root, path.posix.dirname(rel))), path.posix.basename(rel));
      const target = past.linkTo(place) ?? linkNow(root, place);
      if (target !== null) return followed(root, place, target);
      if (past.removed(place)) return path.join(realRoot(root), place);
    }
    const real = fs.realpathSync(path.join(root, rel));
    if (past && isNew(root, relOf(root, real))) return null;
    const fromBase = path.relative(realRoot(root), real);
    const outside = fromBase === ".." || fromBase.startsWith(`..${path.sep}`) || path.isAbsolute(fromBase);
    return outside ? null : real;
  } catch {
    const same = asSpelled(root, rel);
    return same && same !== rel ? realInside(root, same) : null;
  }
}

/**
 * Why root/rel cannot be found: "absent", or "unreadable" when something on the
 * way is there and cannot be followed (a link out of the repo, no permission).
 */
export function whyMissing(root, rel) {
  let at = "";
  for (const part of rel.split("/")) {
    const parent = at;
    at = at ? `${at}/${part}` : part;
    if (realInside(root, at)) continue;
    if (isUnlisted(root, at)) return "absent";
    try {
      const here = fs.lstatSync(path.join(realInside(root, parent), part));
      return here.isSymbolicLink() && !fs.existsSync(path.join(root, at)) ? "absent" : "unreadable";
    } catch (err) {
      return ["ENOENT", "ENOTDIR", "ENAMETOOLONG"].includes(err.code) ? "absent" : "unreadable";
    }
  }
  return "absent";
}

/** A text that is not on disk, cut as if it were. */
function cutText(text) {
  const bytes = Buffer.from(text);
  const isCut = bytes.length > MAX_FILE_BYTES;
  return { text: isCut ? bytes.subarray(0, MAX_FILE_BYTES).toString("utf8") : text, error: null, isCut };
}

/** { text } of a file, isCut when it is over the limit, { text: null } if absent, or { error } with the reason if it cannot be read. */
export function readText(root, rel, limit = MAX_FILE_BYTES) {
  const real = realInside(root, rel);
  const st = real && stat(root, rel);
  if (!st?.isFile()) return { text: null, error: null };
  if (past?.removed(relOf(root, real))) return cutText(past.text(relOf(root, real), null, ""));
  try {
    // Open the vetted real path, not the link the repo names.
    const fd = fs.openSync(real, "r");
    try {
      const buf = Buffer.alloc(Math.min(st.size, limit));
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      const text = buf.subarray(0, n).toString("utf8").replace(/^\uFEFF/, "");
      const isCut = st.size > limit;
      if (past?.isChanged(relOf(root, real))) return cutText(past.text(relOf(root, real), buf.subarray(0, n), text));
      return { text, error: null, isCut };
    } finally {
      fs.closeSync(fd);
    }
  } catch (err) {
    return { text: null, error: err.code ?? err.message };
  }
}

/** The longest path that a system takes. */
export const MAX_PATH = 4096;

/** True when `rel` stays inside the repo once resolved. */
export function insideRepo(rel) {
  const norm = path.posix.normalize(rel.replaceAll("\\", "/"));
  return norm !== ".." && !norm.startsWith("../") && !path.posix.isAbsolute(norm);
}

/** The names in a folder of the repo, sorted; empty when it cannot be read. */
export function namesIn(root, rel) {
  const real = realInside(root, rel);
  if (!real) return [];
  if (!names.has(real)) {
    names.set(real, (namesAt(root, real) ?? []).sort());
  }
  return names.get(real);
}

export const sameName = (a, b) => a === b || a.normalize("NFC") === b.normalize("NFC");

/**
 * root/rel as it is written on disk, or null. Some systems find "README.MD"
 * for README.md and others do not, so names are compared here.
 */
export function onDisk(root, rel) {
  let at = ".";
  for (const part of rel.split("/")) {
    if (part === ".") continue;
    const names = namesIn(root, at);
    const name = names.find((n) => sameName(n, part)) ?? names.find((n) => n.toLowerCase() === part.toLowerCase());
    if (!name) return null;
    at = at === "." ? name : `${at}/${name}`;
  }
  return at;
}

/** True when root/rel is a folder, in any letter case: the same answer on every system. */
export function isFolderInAnyCase(root, rel) {
  const real = stat(root, rel) ? rel : onDisk(root, rel);
  return Boolean(real && stat(root, real)?.isDirectory());
}

/** True when root/rel is there with exactly that name. */
export function exists(root, rel) {
  if (!stat(root, rel)) return false;
  const real = onDisk(root, rel);
  return real === null || sameName(real, rel);
}

/**
 * Files under a folder (recursively), as paths relative to root, that
 * `accept(relPath)` keeps. Unreadable folders are skipped; symlinked folders
 * are not entered (so the walk stays in the repo and cannot loop);
 * node_modules and .git are skipped, and so are the folders that `enter(relPath)`
 * turns down. Stops after `limit` matches.
 */
export function filesIn(root, rel, accept = () => true, limit = Infinity, enter = () => true) {
  if (!stat(root, rel)?.isDirectory()) return [];
  const found = [];
  const pending = [rel];
  while (pending.length > 0 && found.length < limit) {
    const dir = pending.pop();
    for (const entry of entriesOf(root, dir)) {
      const child = dir === "." ? entry.name : `${dir}/${entry.name}`;
      if (entry.isFolder) {
        if (entry.name !== "node_modules" && entry.name !== ".git" && enter(child)) pending.push(child);
      } else if (accept(child) && (entry.isFile || stat(root, child)?.isFile())) {
        found.push(child);
        if (found.length >= limit) break;
      }
    }
  }
  return found;
}

const MAX_INDEXED = 40_000;
const MAX_NESTED = 20;

/** A name without its last extension or its case: Setup.md and setup.txt are alike. */
export const stem = (name) => name.normalize("NFC").replace(/(?<=.)\.\w+$/, "").toLowerCase();

// Made or brought by a tool: a file there is not the one that someone wrote about.
const BROUGHT = new Set(["node_modules", ".git", ".venv", "venv", "site-packages", "__pycache__"]);

/** True for a work copy (`git worktree`): it has the same files as the repository, maybe older. */
const isWorkCopy = (root, dir) => /^gitdir:.*[\\/]worktrees[\\/]/.test(readText(root, path.posix.join(dir, ".git")).text ?? "");

/**
 * Every file and folder of the repo by its stem, nearest first, without what tools bring and work copies.
 * `index.nested` are the folders with a git repository of their own; `index.isCut` is true when there were too many files.
 */
export function indexNames(root) {
  const index = new Map();
  index.nested = [];
  const pending = ["."];
  let seen = 0;
  for (let at = 0; at < pending.length && seen < MAX_INDEXED; at++) {
    const dir = pending[at];
    const entries = entriesOf(root, dir);
    const git = dir !== "." && entries.find((e) => e.name === ".git");
    if (git && !git.isFolder && isWorkCopy(root, dir)) continue;
    if (git && git.isFolder && index.nested.length < MAX_NESTED) index.nested.push(dir);
    for (const entry of entries) {
      if (BROUGHT.has(entry.name)) continue;
      const child = dir === "." ? entry.name : `${dir}/${entry.name}`;
      const key = stem(entry.name);
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(child);
      seen++;
      if (entry.isFolder) pending.push(child);
    }
  }
  index.isCut = seen >= MAX_INDEXED;
  return index;
}
