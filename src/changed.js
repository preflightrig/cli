// What changed, from a list of paths such as `git diff --name-only` prints, or
// from the whole diff, which also says what was there before.
import { insideRepo } from "./files.js";
import { isDiff, readDiff } from "./diff.js";
import { unquote } from "./quotes.js";

const MAX_FOLDERS = 50;

/**
 * @returns {{files: Set<string>, folders: Set<string>, endings: Map<string, string>}} the paths, the folders that
 *          hold them, and every way to cite one by its end or without its extension
 */
export function indexPaths(paths) {
  const files = new Set(paths);
  const folders = new Set();
  const endings = new Map();
  for (const rel of files) {
    const parts = rel.split("/");
    if (parts.length > MAX_FOLDERS) continue;
    for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join("/"));
    for (let i = 0; i < parts.length; i++) {
      const ending = parts.slice(i).join("/");
      if (i > 0) endings.set(ending, rel);
      // `src/db`, as an import writes it.
      const plain = ending.replace(/(?<=[^/])\.\w{1,20}$/, "");
      if (plain !== ending && plain.includes("/")) endings.set(plain, rel);
    }
  }
  return { files, folders, endings };
}

/** The changed paths as `indexPaths` gives them, how many were outside, and the diff when there is one. */
export function readChanged(text) {
  const diff = isDiff(text) ? readDiff(text) : null;
  const names = diff ? [...diff.keys()] : text.includes("\0") ? text.split("\0") : text.split(/\r?\n/).map(unquote);
  const paths = names.map((name) => name.replace(/^\.\//, "")).filter(Boolean);
  const inside = paths.filter(insideRepo);
  return { ...indexPaths(inside), outside: paths.length - inside.length, ...(diff && { diff }) };
}
