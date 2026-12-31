// What git leaves out of the repository: .gitignore patterns and submodules.
// Patterns are compared piece by piece, never as regular expressions, so a
// hostile file cannot make them slow.
import { posix } from "node:path";
import { readText } from "./files.js";

const MAX_PATTERNS = 500;
const MAX_LENGTH = 1000;

/**
 * Compares a list with a pattern whose stars match any number of items, in
 * time proportional to both. Serves for letters in a name and folders in a path.
 */
function fits(items, pattern, isStar, same) {
  let i = 0;
  let p = 0;
  let star = -1;
  let from = 0;
  while (i < items.length) {
    if (p < pattern.length && isStar(pattern[p])) {
      star = p++;
      from = i;
    } else if (p < pattern.length && same(items[i], pattern[p])) {
      p++;
      i++;
    } else if (star >= 0) {
      p = star + 1;
      i = ++from;
    } else {
      return false;
    }
  }
  while (p < pattern.length && isStar(pattern[p])) p++;
  return p === pattern.length;
}

/** "a[0-9]*" as pieces: a letter, or { star }, { any }, or { ranges, not }. */
function pieces(segment) {
  const out = [];
  for (let i = 0; i < segment.length; i++) {
    const c = segment[i];
    const end = c === "[" ? segment.indexOf("]", i + (/[!^]/.test(segment[i + 1] ?? "") ? 3 : 2)) : -1;
    if (c === "\\") out.push(segment[++i] ?? "\\");
    else if (c === "*") out.push({ star: true });
    else if (c === "?") out.push({ any: true });
    else if (end > 0) {
      const body = segment.slice(i + 1, end);
      const not = /^[!^]/.test(body);
      out.push({ not, ranges: [...body.slice(not ? 1 : 0).matchAll(/(.)-(.)|(.)/gs)].map(([, a, b, one]) => [a ?? one, b ?? one]) });
      i = end;
    } else out.push(c);
  }
  return out;
}

const sameLetter = (c, piece) =>
  piece.ranges ? piece.ranges.some(([a, b]) => c >= a && c <= b) !== piece.not : piece.any === true || piece === c;
const nameFits = (name, segment) => fits(name, segment, (p) => p.star === true, sameLetter);
const pathFits = (parts, segments) => fits(parts, segments, (s) => s === "**", nameFits);

/** One line of a .gitignore, or null when it says nothing. */
function readRule(raw, order) {
  if (raw.length > MAX_LENGTH) return null;
  let line = raw.trimEnd();
  const isAll = /^!?\/?(\*+\/)*\*+\/?$/.test(line); // `/*`: everything, whatever its name
  if (line.endsWith("\\") && line.length < raw.length) line += " "; // "a\\ " ends with a space
  if (!line || line.startsWith("#")) return null;
  const isKept = line.startsWith("!");
  if (isKept) line = line.slice(1);
  const onlyFolders = line.endsWith("/");
  line = line.replace(/\/$/, "");
  if (!line) return null;
  const anchored = line.includes("/");
  line = line.replace(/^\//, "");
  const rule = { order, isKept, onlyFolders, anchored, isAll };
  if (!/[*?[\\]/.test(line)) return { ...rule, literal: line };
  // "a/**" is everything inside a, but not a itself.
  const segments = line.split("/").flatMap((s, i, all) => (s !== "**" || !anchored ? [pieces(s)] : i === all.length - 1 ? ["**", pieces("*")] : ["**"]));
  return { ...rule, segments };
}

/** The rules of a folder: the exact names by name, because there can be thousands. */
function readRules(root, folder) {
  const literals = new Map();
  const patterns = [];
  (readText(root, posix.join(folder, ".gitignore")).text ?? "").split("\n").forEach((raw, order) => {
    const rule = readRule(raw, order);
    if (rule?.segments && patterns.length < MAX_PATTERNS) patterns.push(rule);
    if (!rule?.literal) return;
    const key = rule.anchored ? `/${rule.literal}` : rule.literal;
    if (!literals.has(key)) literals.set(key, []);
    literals.get(key).push(rule);
  });
  return { literals, patterns: patterns.reverse() };
}

/** The last rule about a path, which is the one that counts, or undefined. With `isNamed`, those for everything do not count. */
function lastRule({ literals, patterns }, parts, isFolder, isNamed) {
  const applies = (r) => (isFolder || !r.onlyFolders) && !(isNamed && r.isAll);
  const named = [parts.at(-1), `/${parts.join("/")}`].map((key) => literals.get(key)?.findLast(applies)).filter(Boolean);
  const pattern = patterns.find((r) => applies(r) && (r.anchored ? pathFits(parts, r.segments) : nameFits(parts.at(-1), r.segments[0])));
  return [...named, ...(pattern ? [pattern] : [])].sort((a, b) => b.order - a.order)[0];
}

/**
 * Tells whether git ignores a path, from the .gitignore of its folder and those above.
 * With `isNamed`, only when a rule speaks of it: that the root ignores everything says nothing about one path.
 * With `base`, for a repository in that folder of this one: its rules, and paths from there.
 */
export function gitignored(root, isNamed = false, base = ".") {
  const read = new Map();
  const rulesOf = (folder) => {
    if (!read.has(folder)) read.set(folder, readRules(root, posix.join(base, folder)));
    return read.get(folder);
  };
  const known = new Map();
  // `*` and `!*/` keep every folder: what is left out is a kind of file, and that does speak of it.
  const skipsAll = isNamed && !rulesOf(".").patterns.some((r) => r.isAll && r.isKept);
  const check = (parts, isFolder) => {
    for (let depth = parts.length - 1; depth >= 0; depth--) {
      const rule = lastRule(rulesOf(parts.slice(0, depth).join("/") || "."), parts.slice(depth), isFolder, skipsAll && depth === 0);
      if (rule) return !rule.isKept;
    }
    return false;
  };
  // When a folder is ignored, nothing inside it can be kept.
  const folderIgnored = (parts) => {
    if (parts.length === 0) return false;
    const key = parts.join("/");
    if (!known.has(key)) known.set(key, folderIgnored(parts.slice(0, -1)) || check(parts, true));
    return known.get(key);
  };
  return (rel, isFolder = false) => {
    const parts = rel.split("/");
    return folderIgnored(parts.slice(0, -1)) || check(parts, isFolder);
  };
}

/** Tells whether a path is in a folder that .gitmodules fills from another repository. */
export function inSubmodule(root) {
  const text = readText(root, ".gitmodules").text ?? "";
  const folders = new Set(text.split("\n").flatMap((l) => l.match(/^\s*path\s*=\s*(\S.*)$/)?.[1].trim() ?? []));
  return (rel) => {
    const parts = rel.split("/");
    return parts.some((_, i) => folders.has(parts.slice(0, i + 1).join("/")));
  };
}
