// Read-only file helpers. Nothing here writes, follows a path or a symlink
// out of the repo, or throws on a file it cannot read.
import fs from "node:fs";
import path from "node:path";

export const MAX_FILE_BYTES = 512 * 1024;

const realRoots = new Map();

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
    return real ? fs.statSync(real) : null;
  } catch {
    return null;
  }
}

/** The real path of root/rel if it exists and stays inside the repo, else null. */
function realInside(root, rel) {
  try {
    const real = fs.realpathSync(path.join(root, rel));
    const fromBase = path.relative(realRoot(root), real);
    const outside = fromBase === ".." || fromBase.startsWith(`..${path.sep}`) || path.isAbsolute(fromBase);
    return outside ? null : real;
  } catch {
    return null;
  }
}

/** { text } of a file, { text: null } if absent, or { error } with the reason if it cannot be read. */
export function readText(root, rel) {
  const real = realInside(root, rel);
  const st = real && stat(root, rel);
  if (!st?.isFile()) return { text: null, error: null };
  try {
    // Open the vetted real path, not the link the repo names.
    const fd = fs.openSync(real, "r");
    try {
      const buf = Buffer.alloc(Math.min(st.size, MAX_FILE_BYTES));
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      return { text: buf.subarray(0, n).toString("utf8").replace(/^\uFEFF/, ""), error: null };
    } finally {
      fs.closeSync(fd);
    }
  } catch (err) {
    return { text: null, error: err.code ?? err.message };
  }
}

/** True when `rel` stays inside the repo once resolved. */
export function insideRepo(rel) {
  const norm = path.posix.normalize(rel.replaceAll("\\", "/"));
  return norm !== ".." && !norm.startsWith("../") && !path.posix.isAbsolute(norm);
}

/**
 * Files under a folder (recursively), as paths relative to root, that
 * `accept(relPath)` keeps. Unreadable folders are skipped; symlinked folders
 * are not entered (so the walk stays in the repo and cannot loop);
 * node_modules and .git are skipped. Stops after `limit` matches.
 */
export function filesIn(root, rel, accept = () => true, limit = Infinity) {
  if (!stat(root, rel)?.isDirectory()) return [];
  const found = [];
  const pending = [rel];
  while (pending.length > 0 && found.length < limit) {
    const dir = pending.pop();
    let entries;
    try {
      entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true });
    } catch {
      continue;
    }
    // The system decides the order; ours must not depend on it.
    entries.sort((a, b) => (a.name < b.name ? -1 : 1));
    for (const entry of entries) {
      const child = dir === "." ? entry.name : `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules" && entry.name !== ".git") pending.push(child);
      } else if (accept(child) && (entry.isFile() || stat(root, child)?.isFile())) {
        found.push(child);
        if (found.length >= limit) break;
      }
    }
  }
  return found;
}
