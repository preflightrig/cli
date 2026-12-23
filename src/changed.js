// What changed, from a list of paths such as `git diff --name-only` prints.
import { insideRepo } from "./files.js";

const MAX_FOLDERS = 50;

/** Undoes the quotes git puts around unusual names: "a\\303\\261o.js". */
function unquote(line) {
  if (!/^".*"$/.test(line)) return line;
  const bytes = [];
  const body = Buffer.from(line.slice(1, -1), "utf8").toString("latin1");
  const named = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11 };
  for (const [, octal, char, plain] of body.matchAll(/\\([0-7]{3})|\\(.)|([^\\])/gs)) {
    bytes.push(octal ? parseInt(octal, 8) : char ? (named[char] ?? char.charCodeAt(0)) : plain.charCodeAt(0));
  }
  return Buffer.from(bytes).toString("utf8");
}

/**
 * @returns {{files: Set<string>, folders: Set<string>, endings: Map<string, string>, outside: number}}
 *          the changed files, the folders that hold them, and every way to cite one by its end or without its extension
 */
export function readChanged(text) {
  const lines = text.includes("\0") ? text.split("\0") : text.split(/\r?\n/).map(unquote);
  const files = new Set();
  const folders = new Set();
  const endings = new Map();
  let outside = 0;
  for (const line of lines) {
    const rel = line.replace(/^\.\//, "");
    if (!rel) continue;
    if (!insideRepo(rel)) {
      outside++;
      continue;
    }
    files.add(rel);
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
  return { files, folders, endings, outside };
}
